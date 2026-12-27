import base64
import io
import json
import os
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pyautogui
import pyperclip


pyautogui.FAILSAFE = True   # mover el mouse a la esquina superior izquierda detiene todo
pyautogui.PAUSE = 0.3


HOST = "127.0.0.1"
PUERTO = 8766
ORIGENES_PERMITIDOS = {
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "https://aivana-pr.netlify.app",
}
MODELO = "gpt-6-luna"
URL_RESPUESTAS = "https://api.openai.com/v1/responses"
MAX_PASOS = 20
LOG = "acciones.log"
candado = threading.Lock()


TECLAS = {
    "CTRL": "ctrl", "CONTROL": "ctrl", "ALT": "alt", "SHIFT": "shift",
    "SUPER": "win", "META": "win", "ENTER": "enter", "RETURN": "enter",
    "ESC": "esc", "ESCAPE": "esc", "TAB": "tab", "SPACE": "space",
    "BACKSPACE": "backspace", "DELETE": "delete", "HOME": "home", "END": "end",
    "PAGEUP": "pageup", "PAGEDOWN": "pagedown",
    "UP": "up", "DOWN": "down", "LEFT": "left", "RIGHT": "right",
    "ARROWUP": "up", "ARROWDOWN": "down", "ARROWLEFT": "left", "ARROWRIGHT": "right",
}


def herramientas():
    return [{"type": "computer"}]


def registrar(linea):
    print(linea)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(datetime.now().strftime("%Y-%m-%d %H:%M:%S") + "  " + linea + "\n")


def _clave():
    k = os.environ.get("OPENAI_API_KEY")
    if not k:
        raise RuntimeError("Falta la variable OPENAI_API_KEY en esta terminal.")
    return k


def _llamar(cuerpo):
    req = urllib.request.Request(
        URL_RESPUESTAS,
        data=json.dumps(cuerpo).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + _clave()},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detalle = e.read().decode("utf-8", "replace")
        registrar("Error de OpenAI " + str(e.code) + ": " + detalle[:800])
        raise RuntimeError("OpenAI devolvió error " + str(e.code) + ": " + detalle[:300])


def _captura():
    img = pyautogui.screenshot()
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def _tecla(k):
    k = str(k).strip()
    return TECLAS.get(k.upper(), k.lower())


def _ejecutar(a):
    t = a.get("type")

    if t == "click":
        boton = a.get("button", "left")
        if boton == "wheel":
            boton = "middle"
        if boton not in ("left", "middle", "right"):
            boton = "left"
        pyautogui.click(a["x"], a["y"], button=boton)

    elif t == "double_click":
        pyautogui.doubleClick(a["x"], a["y"])

    elif t == "move":
        pyautogui.moveTo(a["x"], a["y"])

    elif t == "scroll":
        pyautogui.moveTo(a["x"], a["y"])
        if a.get("scroll_y"):
            pyautogui.scroll(-int(a["scroll_y"]))   # si baja al revés, quita el signo menos
        if a.get("scroll_x"):
            pyautogui.hscroll(int(a["scroll_x"]))

    elif t == "type":
        pyperclip.copy(str(a.get("text", "")))
        pyautogui.hotkey("ctrl", "v")
        time.sleep(0.2)

    elif t == "keypress":
        teclas = [_tecla(k) for k in a.get("keys", [])]
        if len(teclas) == 1:
            pyautogui.press(teclas[0])
        elif teclas:
            pyautogui.hotkey(*teclas)

    elif t == "drag":
        puntos = a.get("path", [])
        if puntos:
            pyautogui.moveTo(puntos[0]["x"], puntos[0]["y"])
            pyautogui.mouseDown()
            for p in puntos[1:]:
                pyautogui.moveTo(p["x"], p["y"], duration=0.2)
            pyautogui.mouseUp()

    elif t == "wait":
        time.sleep(2)

    # "screenshot" no hace nada: la captura se manda después de cada acción


def _texto(respuesta):
    partes = []
    for item in respuesta.get("output", []):
        if item.get("type") == "message":
            for c in item.get("content", []):
                if c.get("type") == "output_text":
                    partes.append(c.get("text", ""))
    return "\n".join(partes).strip()


def ejecutar_orden(orden):
    registrar("ORDEN: " + orden)
    captura = _captura()
    cuerpo = {
        "model": MODELO,
        "tools": herramientas(),
        "truncation": "auto",
        "input": [{
            "role": "user",
            "content": [
                {"type": "input_text", "text": orden + "\n\nDebes usar la herramienta computer para hacer lo que pide. "
                                                      "No respondas solo con texto antes de ejecutar las acciones. "
                                                      "Al final responde en una frase qué hiciste."},
                {"type": "input_image", "image_url": captura, "detail": "original"},
            ],
        }],
    }
    respuesta = _llamar(cuerpo)

    for n in range(1, MAX_PASOS + 1):
        llamadas = [i for i in respuesta.get("output", []) if i.get("type") == "computer_call"]
        if not llamadas:
            if n == 1:
                registrar("Sin computer_call. Salida del modelo: " +
                          json.dumps(respuesta.get("output", []), ensure_ascii=False)[:1500])
            resultado = _texto(respuesta) or "Listo."
            registrar("RESULTADO: " + resultado)
            return resultado

        llamada = llamadas[0]
        if llamada.get("pending_safety_checks"):
            aviso = "El modelo pidió confirmación y se detuvo: " + json.dumps(
                llamada["pending_safety_checks"], ensure_ascii=False)[:300]
            registrar(aviso)
            raise RuntimeError(aviso)

        registrar("Llamada cruda: " + json.dumps(llamada, ensure_ascii=False)[:1500])
        acciones = llamada.get("actions")
        if acciones is None:
            acciones = [llamada["action"]] if llamada.get("action") else []

        for accion in acciones:
            registrar("Paso " + str(n) + ": " + json.dumps(accion, ensure_ascii=False))
            try:
                _ejecutar(accion)
            except pyautogui.FailSafeException:
                registrar("Detenido: el mouse llegó a la esquina.")
                raise RuntimeError("Detenido: moviste el mouse a la esquina de la pantalla.")
            time.sleep(0.5)
        time.sleep(1)

        cuerpo = {
            "model": MODELO,
            "tools": herramientas(),
            "truncation": "auto",
            "previous_response_id": respuesta["id"],
            "input": [{
                "type": "computer_call_output",
                "call_id": llamada["call_id"],
                "output": {
                    "type": "computer_screenshot",
                    "image_url": _captura(),
                    "detail": "original",
                },
            }],
        }
        respuesta = _llamar(cuerpo)

    raise RuntimeError("Se llegó al límite de " + str(MAX_PASOS) + " acciones.")


    def _cors(self):
        o = self.headers.get("Origin", "")
        if o in ORIGENES_PERMITIDOS:
            self.send_header("Access-Control-Allow-Origin", o)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")

    def _responder(self, codigo, datos):
        try:
            cuerpo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
            self.send_response(codigo)
            self._cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(cuerpo)))
            self.end_headers()
            self.wfile.write(cuerpo)
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            registrar("La web cerró la conexión antes de recibir la respuesta.")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        if self.path != "/computer":
            self.send_error(404)
            return
        if self.headers.get("Origin", "") not in ORIGENES_PERMITIDOS:
            self.send_error(403)
            return
        largo = int(self.headers.get("Content-Length", "0"))
        datos = json.loads(self.rfile.read(largo).decode("utf-8") or "{}")
        orden = str(datos.get("orden", "")).strip()[:2000]
        if not orden:
            self._responder(400, {"ok": False, "error": "La orden está vacía."})
            return
        if not candado.acquire(blocking=False):
            self._responder(409, {"ok": False, "error": "Ya hay una orden en curso."})
            return
        try:
            resultado = ejecutar_orden(orden)
            self._responder(200, {"ok": True, "resultado": resultado})
        except Exception as e:
            self._responder(200, {"ok": False, "error": str(e)})
        finally:
            candado.release()
    def do_GET(self):
        if self.path == "/estado":
            self._responder(200, {"ok": True, "agente": "computer_use"})
        else:
            self._responder(404, {"ok": False, "error": "No encontrado"})
    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print("Use computer escuchando en " + HOST + ":" + str(PUERTO))
    ThreadingHTTPServer((HOST, PUERTO), Manejador).serve_forever()
