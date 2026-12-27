import ipaddress
import json
import logging
import re
import time
import webbrowser
from collections import deque
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse

HOST = "127.0.0.1"
PUERTO = 8765
ORIGENES_PERMITIDOS = {
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "https://aivana-pr.netlify.app",
}

DOMINIOS_PERMITIDOS = {
    # Buscadores y referencia
    "google.com", "bing.com", "duckduckgo.com", "wikipedia.org", "rae.es",
    "wordreference.com", "britannica.com", "khanacademy.org", "deepl.com",

    # Video, música y podcasts
    "youtube.com", "youtu.be", "spotify.com", "soundcloud.com", "deezer.com",
    "music.apple.com", "twitch.tv", "vimeo.com",

    # Cine y series
    "imdb.com", "netflix.com", "crunchyroll.com", "filmaffinity.com",

    # Mapas y clima
    "openstreetmap.org", "waze.com", "accuweather.com", "weather.com", "windy.com",

    # Noticias
    "bbc.com", "bbc.co.uk", "cnn.com", "elpais.com", "eluniversal.com.mx",
    "milenio.com", "reuters.com", "apnews.com",

    # Deportes
    "espn.com", "marca.com", "as.com",

    # Compras
    "amazon.com", "amazon.com.mx", "mercadolibre.com", "mercadolibre.com.mx",
    "walmart.com.mx", "liverpool.com.mx", "ebay.com", "aliexpress.com",

    # Viajes y comida
    "booking.com", "tripadvisor.com", "airbnb.com", "rappi.com.mx",

    # Libros y recetas
    "goodreads.com", "allrecipes.com",

    # Programación y documentación
    "github.com", "stackoverflow.com", "developer.mozilla.org", "docs.python.org",
    "w3schools.com", "npmjs.com", "pypi.org", "python.org", "medium.com",

    # Comunidades
    "reddit.com", "pinterest.com", "tiktok.com",
}

MAX_APERTURAS_POR_HORA = 30
MAX_LARGO_URL = 500
MAX_LARGO_ORDEN = 10000

logging.basicConfig(
    filename="acciones.log",
    level=logging.INFO,
    format="%(asctime)s %(message)s",
    encoding="utf-8",
)

aperturas = deque()


def _es_ip(host):
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        return False


def validar_url(url):
    if not isinstance(url, str) or not url.strip():
        raise ValueError("Falta la dirección de la página")
    url = url.strip()
    if len(url) > MAX_LARGO_URL:
        raise ValueError("La dirección es demasiado larga")
    if re.search(r"[\s<>\"'\x00-\x1f\x7f]", url):
        raise ValueError("La dirección tiene caracteres no permitidos")

    p = urlparse(url)
    if p.scheme != "https":
        raise ValueError("Solo se abren páginas https")
    if p.username or p.password:
        raise ValueError("Esa dirección no es válida")
    try:
        puerto = p.port
    except ValueError:
        raise ValueError("Esa dirección no es válida")
    if puerto not in (None, 443):
        raise ValueError("Esa dirección no es válida")

    host = (p.hostname or "").lower()
    if not host:
        raise ValueError("Esa dirección no es válida")
    if _es_ip(host):
        raise ValueError("No se abren direcciones IP")
    if not any(host == d or host.endswith("." + d) for d in DOMINIOS_PERMITIDOS):
        raise ValueError("Ese sitio no está en la lista permitida")
    return url


def revisar_limite():
    ahora = time.time()
    while aperturas and ahora - aperturas[0] > 3600:
        aperturas.popleft()
    if len(aperturas) >= MAX_APERTURAS_POR_HORA:
        raise ValueError("Llegué al límite de aperturas por hora. Espera un rato.")
    aperturas.append(ahora)


class Handler(BaseHTTPRequestHandler):
    def _cabeceras(self, codigo=200):
        origen = self.headers.get("Origin", "")
        self.send_response(codigo)
        if origen in ORIGENES_PERMITIDOS:
            self.send_header("Access-Control-Allow-Origin", origen)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()

    def _responder(self, codigo, datos):
        self._cabeceras(codigo)
        self.wfile.write(json.dumps(datos, ensure_ascii=False).encode("utf-8"))

    def do_OPTIONS(self):
        self._cabeceras(204)

    def do_GET(self):
        if self.path == "/ping":
            self._responder(200, {"ok": True})
        else:
            self._responder(404, {"ok": False, "error": "No encontrado"})

        def do_POST(self):
                if self.headers.get("Origin", "") not in ORIGENES_PERMITIDOS:
                 return self._responder(403, {"ok": False, "error": "Origen no permitido"})
        
        if self.path != "/accion":
            return self._responder(404, {"ok": False, "error": "No encontrado"})
        try:
            largo = int(self.headers.get("Content-Length", 0))
            if largo > MAX_LARGO_ORDEN:
                raise ValueError("La orden es demasiado grande")
            datos = json.loads(self.rfile.read(largo) or b"{}")
            if datos.get("herramienta") != "abrir_pagina":
                raise ValueError("Esa acción no está permitida")
            argumentos = datos.get("argumentos") or {}
            url = validar_url(argumentos.get("url"))
            revisar_limite()
            webbrowser.open(url)
            logging.info("abrir_pagina -> %s", url)
            self._responder(200, {"ok": True, "url": url})
        except json.JSONDecodeError:
            self._responder(400, {"ok": False, "error": "La orden llegó mal formada"})
        except ValueError as e:
            self._responder(400, {"ok": False, "error": str(e)})
        except Exception:
            logging.exception("Error en acción")
            self._responder(500, {"ok": False, "error": "No pude completar la acción"})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"Servidor de Aivana escuchando en http://{HOST}:{PUERTO}")
    print("Para cerrarlo, presiona Ctrl+C.")
    HTTPServer((HOST, PUERTO), Handler).serve_forever()
