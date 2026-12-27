(function () {
  'use strict';

  const fetchAnterior = window.fetch;
  const AGENTE_WEB = 'http://127.0.0.1:8765';
  const USE_COMPUTER = 'http://127.0.0.1:8766';

  const MAX_APERTURAS_POR_HORA = 30;
  const MAX_LARGO_URL = 500;
  const MAX_LARGO_ORDEN = 10000;
  const CLAVE_APERTURAS = 'aivana_aperturas';
  const CLAVE_LOG = 'aivana_acciones_log';

  const DOMINIOS_PERMITIDOS = [
    'google.com', 'bing.com', 'duckduckgo.com', 'wikipedia.org', 'rae.es',
    'wordreference.com', 'britannica.com', 'khanacademy.org', 'deepl.com',
    'youtube.com', 'youtu.be', 'spotify.com', 'soundcloud.com', 'deezer.com',
    'music.apple.com', 'twitch.tv', 'vimeo.com',
    'imdb.com', 'netflix.com', 'crunchyroll.com', 'filmaffinity.com',
    'openstreetmap.org', 'waze.com', 'accuweather.com', 'weather.com', 'windy.com',
    'bbc.com', 'bbc.co.uk', 'cnn.com', 'elpais.com', 'eluniversal.com.mx',
    'milenio.com', 'reuters.com', 'apnews.com',
    'espn.com', 'marca.com', 'as.com',
    'amazon.com', 'amazon.com.mx', 'mercadolibre.com', 'mercadolibre.com.mx',
    'walmart.com.mx', 'liverpool.com.mx', 'ebay.com', 'aliexpress.com',
    'booking.com', 'tripadvisor.com', 'airbnb.com', 'rappi.com.mx',
    'goodreads.com', 'allrecipes.com',
    'github.com', 'stackoverflow.com', 'developer.mozilla.org', 'docs.python.org',
    'w3schools.com', 'npmjs.com', 'pypi.org', 'python.org', 'medium.com',
    'reddit.com', 'pinterest.com', 'tiktok.com'
  ];

  // ===== UTILIDADES =====
  function respuesta(estado, datos) {
    return new Response(JSON.stringify(datos), {
      status: estado,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  function leerLista(clave) {
    try {
      const v = JSON.parse(localStorage.getItem(clave));
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }

  function registrar(linea) {
    const lista = leerLista(CLAVE_LOG);
    lista.push(new Date().toLocaleString('es') + '  ' + linea);
    localStorage.setItem(CLAVE_LOG, JSON.stringify(lista.slice(-200)));
  }

  // ===== DETECTAR SI EL AGENTE DE LA PC ESTÁ ENCENDIDO =====
  // Si el servidor de la PC responde, se usa. Si no hay nadie escuchando (celular), se usa esta versión JS.
  const cache = {};
  async function pcDisponible(base) {
    const ahora = Date.now();
    if (cache[base] && ahora - cache[base].t < 30000) return cache[base].ok;
    let ok = false;
    const c = new AbortController();
    const timer = setTimeout(() => c.abort(), 1000);
    try {
      await fetchAnterior(base + '/ping', { signal: c.signal });
      ok = true;
    } catch (e) {
      ok = false;
    } finally {
      clearTimeout(timer);
    }
    cache[base] = { ok, t: ahora };
    return ok;
  }

  // ===== VALIDACIÓN DE PÁGINAS (igual que servidor.py) =====
  function validarUrl(url) {
    if (typeof url !== 'string' || !url.trim()) throw new Error('Falta la dirección de la página');
    url = url.trim();
    if (url.length > MAX_LARGO_URL) throw new Error('La dirección es demasiado larga');
    if (/[\s<>"'\x00-\x1f\x7f]/.test(url)) throw new Error('La dirección tiene caracteres no permitidos');

    let p;
    try { p = new URL(url); } catch (e) { throw new Error('Esa dirección no es válida'); }

    if (p.protocol !== 'https:') throw new Error('Solo se abren páginas https');
    if (p.username || p.password) throw new Error('Esa dirección no es válida');
    if (p.port && p.port !== '443') throw new Error('Esa dirección no es válida');

    const host = p.hostname.toLowerCase();
    if (!host) throw new Error('Esa dirección no es válida');
    if (host.startsWith('[') || /^[\d.]+$/.test(host)) throw new Error('No se abren direcciones IP');
    if (!DOMINIOS_PERMITIDOS.some(d => host === d || host.endsWith('.' + d))) {
      throw new Error('Ese sitio no está en la lista permitida');
    }
    return p.href;
  }

  function revisarLimite() {
    const ahora = Date.now();
    const lista = leerLista(CLAVE_APERTURAS).filter(t => ahora - t < 3600000);
    if (lista.length >= MAX_APERTURAS_POR_HORA) {
      throw new Error('Llegué al límite de aperturas por hora. Espera un rato.');
    }
    lista.push(ahora);
    localStorage.setItem(CLAVE_APERTURAS, JSON.stringify(lista));
  }

  // ===== ABRIR PÁGINA =====
  // El navegador del celular puede bloquear la ventana nueva si no vino de un toque.
  // Por eso siempre muestra un enlace para abrirla a mano.
  function mostrarEnlace(url) {
    let t = document.getElementById('ag-celular-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'ag-celular-toast';
      t.style.cssText = 'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9500;' +
        'background:#111;color:#fff;padding:10px 14px;border-radius:12px;font-size:13px;' +
        'max-width:90vw;box-shadow:0 4px 16px rgba(0,0,0,.2);';
      document.body.appendChild(t);
    }
    t.replaceChildren();
    const txt = document.createElement('span');
    txt.textContent = 'Página lista: ';
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'Abrir';
    a.style.cssText = 'color:#8ab4ff;margin-left:6px;font-weight:600;';
    t.append(txt, a);
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.remove(), 15000);
  }

  function abrirPagina(url) {
    window.open(url, '_blank', 'noopener');
    mostrarEnlace(url);
  }

  function accionLocal(cuerpo) {
    if (typeof cuerpo === 'string' && cuerpo.length > MAX_LARGO_ORDEN) {
      return respuesta(400, { ok: false, error: 'La orden es demasiado grande' });
    }
    let datos;
    try {
      datos = JSON.parse(typeof cuerpo === 'string' ? cuerpo : '{}') || {};
    } catch (e) {
      return respuesta(400, { ok: false, error: 'La orden llegó mal formada' });
    }
    try {
      if (datos.herramienta !== 'abrir_pagina') throw new Error('Esa acción no está permitida');
      const url = validarUrl((datos.argumentos || {}).url);
      revisarLimite();
      abrirPagina(url);
      registrar('abrir_pagina -> ' + url);
      return respuesta(200, { ok: true, url: url });
    } catch (e) {
      return respuesta(400, { ok: false, error: e.message || 'No pude completar la acción' });
    }
  }

  // ===== INTERCEPTOR =====
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';

    if (url === AGENTE_WEB + '/ping' || url === AGENTE_WEB + '/accion') {
      if (await pcDisponible(AGENTE_WEB)) return fetchAnterior.call(this, input, init);
      if (url.endsWith('/ping')) return respuesta(200, { ok: true, origen: 'este dispositivo' });
      return accionLocal(init && init.body);
    }

    if (url.startsWith(USE_COMPUTER)) {
      if (await pcDisponible(USE_COMPUTER)) return fetchAnterior.call(this, input, init);
      return respuesta(200, {
        ok: false,
        error: 'Use computer necesita que la PC tenga Aivana encendida con iniciar-aivana.bat. En el celular no puede controlar el mouse.'
      });
    }

    return fetchAnterior.call(this, input, init);
  };
})();