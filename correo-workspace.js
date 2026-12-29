
(function () {
  'use strict';

  const URL_CHAT = '/.netlify/functions/chat';
  const MODELO_CHAT = 'openai/gpt-oss-120b';
  const CLAVE_TOKEN = 'aivana_google_token';
  const fetchAnterior = window.fetch;

  const HERRAMIENTA_GMAIL = {
    type: 'function',
    function: {
      name: 'gmail_enviar',
      description: 'Envía un correo desde Gmail. Úsala únicamente cuando el usuario pida expresamente enviarlo y estén disponibles destinatario, asunto y mensaje. No inventes datos.',
      parameters: {
        type: 'object',
        properties: {
          para: { type: 'string', description: 'Dirección de correo del destinatario.' },
          asunto: { type: 'string', description: 'Asunto del correo.' },
          mensaje: { type: 'string', description: 'Contenido completo del correo.' }
        },
        required: ['para', 'asunto', 'mensaje']
      }
    }
  };

  function textoUltimoUsuario(mensajes) {
    const ultimo = Array.isArray(mensajes)
      ? mensajes.filter(m => m && m.role === 'user').slice(-1)[0]
      : null;

    if (typeof ultimo?.content === 'string') return ultimo.content;

    if (Array.isArray(ultimo?.content)) {
      return ultimo.content
        .filter(p => p && p.type === 'text')
        .map(p => p.text || '')
        .join(' ');
    }

    return '';
  }

  function solicitaEnviarCorreo(texto) {
    const t = String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    const accion = /\b(enviar|envia|envíe|mandar|manda|mande|remitir|remite|reenviar|reenvia)\b/.test(t);
    const canal = /\b(correo|email|e-mail|gmail|mail)\b/.test(t) ||
      /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(t);

    return accion && canal;
  }

  function googleConectado() {
    try {
      const sesion = JSON.parse(localStorage.getItem(CLAVE_TOKEN) || 'null');
      return !!(sesion && sesion.token && Number(sesion.expira) > Date.now());
    } catch {
      return false;
    }
  }

  window.fetch = async function (input, init) {
    if (!init || typeof init.body !== 'string') {
      return fetchAnterior.call(this, input, init);
    }

    let ruta = '';
    try {
      const url = typeof input === 'string' ? input : input?.url || '';
      ruta = new URL(url, window.location.href).pathname;
    } catch {
      return fetchAnterior.call(this, input, init);
    }

    if (ruta !== URL_CHAT) return fetchAnterior.call(this, input, init);

    let cuerpo;
    try {
      cuerpo = JSON.parse(init.body);
    } catch {
      return fetchAnterior.call(this, input, init);
    }

    if (cuerpo.model !== MODELO_CHAT || cuerpo.stream || !Array.isArray(cuerpo.messages)) {
      return fetchAnterior.call(this, input, init);
    }

    const texto = textoUltimoUsuario(cuerpo.messages);
    const conectado = googleConectado();

    if (conectado) {
      if (!Array.isArray(cuerpo.tools)) cuerpo.tools = [];

      const indice = cuerpo.tools.findIndex(t => t?.function?.name === 'gmail_enviar');

      if (indice === -1) {
        cuerpo.tools.push(HERRAMIENTA_GMAIL);
      } else {
        cuerpo.tools[indice] = HERRAMIENTA_GMAIL;
      }
    }

    if (solicitaEnviarCorreo(texto)) {
      cuerpo.messages.unshift({
        role: 'system',
        content: conectado
          ? 'El usuario pidió enviar un correo. Si falta destinatario, asunto o mensaje, pregunta solo por los datos faltantes. Cuando los tres estén disponibles, ejecuta gmail_enviar. No respondas que no puedes enviar correos. No inventes datos y no afirmes que fue enviado hasta recibir el resultado de la herramienta. Esta herramienta envía texto, no adjuntos.'
          : 'El usuario pidió enviar un correo, pero Gmail no está conectado o la autorización venció. Indícale que conecte Gmail desde Plugins. No afirmes que lo enviaste.'
      });
    }

    return fetchAnterior.call(this, input, Object.assign({}, init, {
      body: JSON.stringify(cuerpo)
    }));
  };

  console.info('[Correo Workspace] Gmail disponible:', googleConectado());
})();
