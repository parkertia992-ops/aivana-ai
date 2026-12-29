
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
      description: 'Envía un correo desde la cuenta Gmail conectada. Úsala solamente cuando el usuario haya pedido expresamente enviar un correo y estén disponibles el destinatario, el asunto y el mensaje. No inventes datos.',
      parameters: {
        type: 'object',
        properties: {
          para: {
            type: 'string',
            description: 'Dirección de correo del destinatario.'
          },
          asunto: {
            type: 'string',
            description: 'Asunto del correo.'
          },
          mensaje: {
            type: 'string',
            description: 'Contenido completo del correo.'
          }
        },
        required: ['para', 'asunto', 'mensaje']
      }
    }
  };

  function obtenerTextoUsuario(mensajes) {
    const ultimo = Array.isArray(mensajes)
      ? mensajes.filter(m => m && m.role === 'user').slice(-1)[0]
      : null;

    if (typeof ultimo?.content === 'string') {
      return ultimo.content;
    }

    if (Array.isArray(ultimo?.content)) {
      return ultimo.content
        .filter(p => p && p.type === 'text')
        .map(p => p.text || '')
        .join('\n');
    }

    return '';
  }

  function solicitaEnviarCorreo(texto) {
    const normalizado = String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    const accion =
      /\b(envi\w*|mand\w*|remit\w*|reenvi\w*)\b/.test(normalizado);

    const canal =
      /\b(correo|email|e-mail|gmail|mail)\b/.test(normalizado) ||
      /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(normalizado);

    return accion && canal;
  }

  function googleConectado() {
    try {
      const sesion = JSON.parse(
        localStorage.getItem(CLAVE_TOKEN) || 'null'
      );

      return !!(
        sesion &&
        sesion.token &&
        Number(sesion.expira) > Date.now()
      );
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
      const url = typeof input === 'string'
        ? input
        : input?.url || '';

      ruta = new URL(url, window.location.href).pathname;
    } catch {
      return fetchAnterior.call(this, input, init);
    }

    if (ruta !== URL_CHAT) {
      return fetchAnterior.call(this, input, init);
    }

    let cuerpo;

    try {
      cuerpo = JSON.parse(init.body);
    } catch {
      return fetchAnterior.call(this, input, init);
    }

    if (
      cuerpo.model !== MODELO_CHAT ||
      cuerpo.stream ||
      !Array.isArray(cuerpo.messages)
    ) {
      return fetchAnterior.call(this, input, init);
    }

    const texto = obtenerTextoUsuario(cuerpo.messages);

    if (!solicitaEnviarCorreo(texto)) {
      return fetchAnterior.call(this, input, init);
    }

    const conectado = googleConectado();

    const instrucciones = conectado
      ? 'El usuario está solicitando enviar un correo. No respondas que careces de esa capacidad. Usa gmail_enviar cuando tengas destinatario, asunto y contenido. Si falta cualquiera de esos datos, pregunta únicamente por lo que falta. No inventes direcciones, asuntos ni contenido. No envíes el correo si el usuario solo está redactándolo o hablando sobre correo; debe existir una solicitud explícita de envío. Por ahora esta herramienta envía texto, no archivos adjuntos.'
      : 'El usuario solicita enviar un correo, pero Gmail no está conectado o la autorización venció. Indícale que conecte Gmail desde Plugins antes de poder enviarlo. No afirmes que lo enviaste.';

    if (conectado) {
      if (!Array.isArray(cuerpo.tools)) {
        cuerpo.tools = [];
      }

      const yaExiste = cuerpo.tools.some(t =>
        t?.function?.name === 'gmail_enviar'
      );

      if (!yaExiste) {
        cuerpo.tools.push(HERRAMIENTA_GMAIL);
      }
    }

    cuerpo.messages.unshift({
      role: 'system',
      content: instrucciones
    });

    const nuevasOpciones = Object.assign({}, init, {
      body: JSON.stringify(cuerpo)
    });

    return fetchAnterior.call(this, input, nuevasOpciones);
  };

  console.info('[Correo Workspace] Integración de Gmail cargada.');
})();
