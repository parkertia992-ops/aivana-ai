(function () {
  const URL_AGENTE = 'http://127.0.0.1:8765/accion';
  const DISPARADOR = 'metete';
  const MAX_RONDAS = 3;

  const TOOL_PAGINA = {
    type: 'function',
    function: {
      name: 'abrir_pagina',
      description: 'Abre en el navegador de la PC del usuario una página https. Úsala solo cuando el usuario empiece su orden con "métete" y pida ir a un sitio o buscar algo en él. Escribe la URL completa, sin espacios (en las búsquedas usa + en lugar de espacios). Formatos: YouTube https://www.youtube.com/results?search_query=TEXTO. Google https://www.google.com/search?q=TEXTO. Wikipedia https://es.wikipedia.org/w/index.php?search=TEXTO. Spotify https://open.spotify.com/search/TEXTO. GitHub https://github.com/search?q=TEXTO. Amazon https://www.amazon.com.mx/s?k=TEXTO. Mercado Libre https://listado.mercadolibre.com.mx/TEXTO. RAE https://dle.rae.es/TEXTO. DuckDuckGo https://duckduckgo.com/?q=TEXTO. Clima https://www.accuweather.com. Si el sitio no está en esta lista, no llames la herramienta y dile al usuario que ese sitio no está permitido.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Dirección https completa de la página a abrir.' }
        },
        required: ['url']
      }
    }
  };

  const INSTRUCCION = {
    role: 'system',
    content: 'El usuario empezó su orden con "métete". Debe abrir una página en su PC: llama a la herramienta abrir_pagina con la URL https completa. Si el sitio no está en la lista permitida, no llames la herramienta y dile al usuario que ese sitio no está permitido. Al terminar, confirma en una frase qué abriste.'
  };

  const origFetch = window.fetch;

  function normalizar(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  function esOrdenPC(cuerpo) {
    const ultimo = [...cuerpo.messages].reverse().find((m) => m.role === 'user');
    return !!ultimo && typeof ultimo.content === 'string' && normalizar(ultimo.content).startsWith(DISPARADOR);
  }

  async function ejecutarEnPC(args) {
    try {
      const r = await origFetch(URL_AGENTE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          herramienta: 'abrir_pagina',
          argumentos: { url: args.url || '' }
        })
      });
      return await r.json();
    } catch (e) {
      return { ok: false, error: 'La PC no responde. Revisa que servidor.py esté abierto.' };
    }
  }

  window.fetch = async function (url, init) {
    const esDeepSeek = String(url).includes('api.deepseek.com')
      && init && typeof init.body === 'string';
    if (!esDeepSeek) return origFetch.apply(this, arguments);

    let cuerpo;
    try { cuerpo = JSON.parse(init.body); } catch (e) { return origFetch.apply(this, arguments); }
    if (cuerpo.stream || cuerpo.model === 'deepseek-reasoner' || !Array.isArray(cuerpo.messages)) {
      return origFetch.apply(this, arguments);
    }
    if (!esOrdenPC(cuerpo)) return origFetch.apply(this, arguments);

    const idx = cuerpo.messages.map((m) => m.role).lastIndexOf('user');
    cuerpo.messages = [
      ...cuerpo.messages.slice(0, idx),
      INSTRUCCION,
      ...cuerpo.messages.slice(idx)
    ];
    cuerpo.tools = [
      ...(cuerpo.tools || []).filter((t) => !(t.function && t.function.name === 'abrir_pagina')),
      TOOL_PAGINA
    ];

    let respuesta = await origFetch(url, { ...init, body: JSON.stringify(cuerpo) });

    for (let ronda = 0; ronda < MAX_RONDAS; ronda++) {
      let datos;
      try { datos = await respuesta.clone().json(); } catch (e) { return respuesta; }

      const msg = datos.choices && datos.choices[0] && datos.choices[0].message;
      const llamadas = msg && msg.tool_calls;
      if (!llamadas || !llamadas.length) return respuesta;
      if (!llamadas.every((c) => c.function && c.function.name === 'abrir_pagina')) return respuesta;

      const resultados = [];
      for (const c of llamadas) {
        let args = {};
        try { args = JSON.parse(c.function.arguments || '{}'); } catch (e) {}
        const r = await ejecutarEnPC(args);
        resultados.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(r) });
      }

      cuerpo.messages = [...cuerpo.messages, msg, ...resultados];
      respuesta = await origFetch(url, { ...init, body: JSON.stringify(cuerpo) });
    }
    return respuesta;
  };
})();