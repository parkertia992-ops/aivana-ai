(function () {
  'use strict';
  const URL_DEEPSEEK = 'https://api.deepseek.com/chat/completions';
  const URL_CONECTORES = '/.netlify/functions/conectores';
  const fetchAnterior = window.fetch;
  const NOMBRE_A_SERVICIO = { 'GitHub': 'github', 'Slack': 'slack', 'HubSpot': 'hubspot', 'Figma': 'figma', 'Zapier': 'zapier', 'Make': 'make' };
  let estado = { github: false, slack: false, hubspot: false, figma: false, zapier: false, make: false };

  // ===== AVISO FLOTANTE =====
  function avisoConector(texto) {
    let t = document.getElementById('cx-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'cx-toast';
      t.style.cssText = 'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9700;' +
        'background:#111;color:#fff;padding:10px 14px;border-radius:12px;font-size:13px;max-width:90vw;';
      document.body.appendChild(t);
    }
    t.textContent = texto;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.remove(), 6000);
  }

  // ===== LLAMADA A LA FUNCIÓN DE NETLIFY (con la sesión de Supabase) =====
  async function llamarConector(servicio, accion, datos) {
    const sb = window.aivanaSupabase;
    const sesion = sb ? (await sb.auth.getSession()).data.session : null;
    if (!sesion) throw new Error('Inicia sesión para usar los conectores.');
    const r = await fetchAnterior(URL_CONECTORES, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sesion.access_token },
      body: JSON.stringify({ servicio, accion, datos })
    });
    let j = null;
    try { j = await r.json(); } catch (e) { /* respuesta sin JSON */ }
    if (r.status === 401) throw new Error('Esta cuenta no tiene conectores.');
    if (!r.ok || !j || !j.ok) throw new Error((j && j.error) || 'El conector respondió con error ' + r.status + '.');
    return j.resultado;
  }

  async function refrescarEstado() {
    try {
      estado = Object.assign({ github: false, slack: false, hubspot: false, figma: false, zapier: false, make: false }, await llamarConector('estado'));
    } catch (e) {
      estado = { github: false, slack: false, hubspot: false, figma: false, zapier: false, make: false };
    }
    refrescarPills();
  }

  // ===== ACCIONES =====
  async function githubListar() {
    return llamarConector('github', 'listar_repos', {});
  }

  async function slackEnviar(a) {
    const texto = String(a.texto || '').slice(0, 3000);
    if (!texto) throw new Error('El mensaje está vacío.');
    return llamarConector('slack', 'enviar_mensaje', { texto });
  }

  async function hubspotBuscar(a) {
    const consulta = String(a.consulta || '').trim().slice(0, 100);
    if (!consulta) throw new Error('Necesito un nombre, correo o empresa para buscar.');
    return llamarConector('hubspot', 'buscar_contacto', { consulta });
  }

  async function figmaObtener(a) {
    const archivo = String(a.archivo || '').trim().slice(0, 300);
    if (!archivo) throw new Error('Necesito el enlace del archivo de Figma.');
    return llamarConector('figma', 'obtener_archivo', { archivo });
  }

  async function zapierDisparar(a) {
    const texto = String(a.texto || '').slice(0, 3000);
    if (!texto) throw new Error('Falta el texto para Zapier.');
    return llamarConector('zapier', 'disparar', { texto });
  }

  async function makeDisparar(a) {
    const texto = String(a.texto || '').slice(0, 3000);
    if (!texto) throw new Error('Falta el texto para Make.');
    return llamarConector('make', 'disparar', { texto });
  }

  // ===== HERRAMIENTAS PARA LA IA =====
  const T = d => ({ type: 'string', description: d });
  function fn(nombre, descripcion, propiedades, requeridas) {
    return { type: 'function', function: { name: nombre, description: descripcion, parameters: { type: 'object', properties: propiedades, required: requeridas } } };
  }
  const HERRAMIENTAS = [
    {
      servicio: 'github',
      def: fn('github_listar_repos',
        'Muestra los repositorios de GitHub del usuario. Úsala cuando pregunte qué repos tiene o qué ha subido.',
        {}, []),
      ejecutar: githubListar
    },
    {
      servicio: 'slack',
      def: fn('slack_enviar_mensaje',
        'Envía un mensaje al canal de Slack configurado. Úsala SOLO cuando el usuario confirme el texto exacto que quiere enviar.',
        { texto: T('Texto del mensaje') }, ['texto']),
      ejecutar: slackEnviar
    },
    {
      servicio: 'hubspot',
      def: fn('hubspot_buscar_contacto',
        'Busca contactos del CRM de HubSpot por nombre, correo o empresa.',
        { consulta: T('Nombre, correo o empresa a buscar') }, ['consulta']),
      ejecutar: hubspotBuscar
    },
    {
      servicio: 'figma',
      def: fn('figma_obtener_archivo',
        'Obtiene el nombre y la última edición de un archivo de Figma. Úsala cuando el usuario pegue un enlace de Figma o pida info de un diseño.',
        { archivo: T('Enlace completo del archivo de Figma o su clave') }, ['archivo']),
      ejecutar: figmaObtener
    },
    {
      servicio: 'zapier',
      def: fn('zapier_disparar',
        'Dispara el Zap de Zapier configurado con un texto. Úsala SOLO cuando el usuario confirme que quiere enviarlo.',
        { texto: T('Texto a enviar al Zap') }, ['texto']),
      ejecutar: zapierDisparar
    },
    {
      servicio: 'make',
      def: fn('make_disparar',
        'Dispara el escenario de Make configurado con un texto. Úsala SOLO cuando el usuario confirme que quiere enviarlo.',
        { texto: T('Texto a enviar al escenario') }, ['texto']),
      ejecutar: makeDisparar
    }
  ];

  // ===== PUENTE CON DEEPSEEK =====
  // Este wrapper debe ir al final de la lista de scripts.
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url !== URL_DEEPSEEK || !init || typeof init.body !== 'string') return fetchAnterior(input, init);
    let cuerpo;
    try { cuerpo = JSON.parse(init.body); } catch (e) { return fetchAnterior(input, init); }
    const aplica =
      cuerpo.model === 'deepseek-chat' &&
      !cuerpo.stream &&
      Array.isArray(cuerpo.messages) &&
      Array.isArray(cuerpo.tools) &&
      cuerpo.tools.some(t => t.function && t.function.name === 'buscar_web');
    if (!aplica) return fetchAnterior(input, init);
    await refrescarEstado();
    const activas = HERRAMIENTAS.filter(h => estado[h.servicio]);
    if (!activas.length) return fetchAnterior(input, init);
    const nombres = cuerpo.tools.map(t => t.function && t.function.name);
    cuerpo.tools = cuerpo.tools.concat(activas.map(h => h.def).filter(d => !nombres.includes(d.function.name)));
    const mapa = {};
    activas.forEach(h => { mapa[h.def.function.name] = h.ejecutar; });
    for (let vuelta = 0; vuelta < 5; vuelta++) {
      const resp = await fetchAnterior(input, Object.assign({}, init, { body: JSON.stringify(cuerpo) }));
      if (!resp.ok) return resp;
      let data = null;
      try { data = await resp.clone().json(); } catch (e) { return resp; }
      const msg = data?.choices?.[0]?.message;
      const llamadas = msg?.tool_calls || [];
      const sonNuestras = llamadas.some(c => mapa[c.function?.name]);
      if (!sonNuestras) return resp;
      cuerpo.messages.push({ role: 'assistant', content: msg.content || '', tool_calls: llamadas });
      for (const c of llamadas) {
        const nombre = c.function?.name;
        let resultado;
        if (mapa[nombre]) {
          try {
            const args = JSON.parse(c.function.arguments || '{}');
            resultado = { ok: true, datos: await mapa[nombre](args) };
          } catch (e) {
            resultado = { ok: false, error: e.message || 'Error desconocido' };
          }
        } else {
          resultado = { ok: false, error: 'Esta acción se hace en otro paso. Vuelve a pedirla.' };
        }
        cuerpo.messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(resultado) });
      }
    }
    return new Response(JSON.stringify({
      choices: [{ message: { role: 'assistant', content: 'Ya hice demasiados pasos con estas herramientas. Dime qué quieres que haga ahora.' } }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  // ===== TARJETAS DEL PANEL =====
  function refrescarPills() {
    document.querySelectorAll('#pl-grid .pl-card').forEach(card => {
      const clave = NOMBRE_A_SERVICIO[card.querySelector('.pl-nombre')?.textContent.trim()];
      if (!clave) return;
      const pill = card.querySelector('.pl-estado');
      if (!pill) return;
      const ok = !!estado[clave];
      pill.textContent = ok ? 'Conectado' : 'Sin conectar';
      pill.classList.toggle('pl-activo', ok);
    });
  }

  // Captura antes que el listener de la tarjeta: muestra estado en lugar de "Próximamente".
  document.addEventListener('click', e => {
    const card = e.target.closest && e.target.closest('#pl-grid .pl-card');
    if (!card) return;
    const clave = NOMBRE_A_SERVICIO[card.querySelector('.pl-nombre')?.textContent.trim()];
    if (!clave) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    avisoConector(estado[clave]
      ? 'Conectado. Puedes pedirle cosas a Aivana.'
      : 'No conectado. Se activa solo con tu cuenta.');
  }, true);

  function iniciar() {
    const grid = document.getElementById('pl-grid');
    if (grid) new MutationObserver(refrescarPills).observe(grid, { childList: true });
    document.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('#abrir-plugins')) setTimeout(refrescarEstado, 60);
    });
    refrescarEstado();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
