(function () {
  'use strict';
  const URL_CHAT = '/.netlify/functions/chat';
  const URL_CONECTORES = '/.netlify/functions/conectores';
  const fetchAnterior = window.fetch;
const NOMBRE_A_SERVICIO = {
  'Google': 'google',
  'Google Workspace': 'google',
  'Gmail': 'google',
  'Google Drive': 'google',
  'Google Calendar': 'google',
  'Google Sheets': 'google',
  'Google Tareas': 'google',
  'Google Contactos': 'google',
  'GitHub': 'github',
  'Slack': 'slack',
  'HubSpot': 'hubspot',
  'Figma': 'figma',
  'Zapier': 'zapier',
  'Make': 'make'
};
let estado = {
  google: false,
  github: false,
  slack: false,
  hubspot: false,
  figma: false,
  zapier: false,
  make: false
};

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

  // ===== LLAMADA AL WORKER (con la sesión de Supabase) =====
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
    if (r.status === 401) {
  throw new Error('Tu sesión de Aivana no es válida. Vuelve a iniciar sesión.');
}
    if (!r.ok || !j || !j.ok) throw new Error((j && j.error) || 'El conector respondió con error ' + r.status + '.');
    return j.resultado;
  }
async function iniciarConexionGoogle() {
  const sb = window.aivanaSupabase;
  const sesion = sb
    ? (await sb.auth.getSession()).data.session
    : null;

  if (!sesion) {
    throw new Error('Inicia sesión para conectar Google.');
  }

  const boton = await fetchAnterior('/oauth/google/start', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + sesion.access_token
    }
  });

  let respuesta;

  try {
    respuesta = await boton.json();
  } catch {
    throw new Error('El servidor devolvió una respuesta inválida.');
  }

   if (!boton.ok || !respuesta.ok || !respuesta.authorization_url) {
    throw new Error(
      respuesta.error || 'No se pudo iniciar la conexión de Google.'
    );
  }

  window.location.assign(respuesta.authorization_url);
}

window.aivanaIniciarConexionGoogle = iniciarConexionGoogle;
  async function refrescarEstado() {
    try {
    estado = Object.assign({
  google: false,
  github: false,
  slack: false,
  hubspot: false,
  figma: false,
  zapier: false,
  make: false
}, await llamarConector('estado'));
    } catch (e) {
    estado = {
  google: false,
  github: false,
  slack: false,
  hubspot: false,
  figma: false,
  zapier: false,
  make: false
};
    }
    refrescarPills();
  }

  // ===== ACCIONES =====
  async function githubListar() {
    return llamarConector('github', 'listar_repos', {});
  }
  async function googleGmailBuscar(a) {
    const consulta = String(a.consulta || '').trim().slice(0, 500);

    if (!consulta) {
      throw new Error('Necesito una consulta para buscar correos.');
    }

    const limite = Number(a.limite || 10);

    return llamarConector('google', 'buscar_mensajes', {
      consulta,
      limite: Number.isFinite(limite)
        ? Math.min(20, Math.max(1, Math.floor(limite)))
        : 10
    });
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
      servicio: 'google',
      def: fn(
        'google_gmail_buscar',
        'Busca correos en la cuenta de Gmail que el usuario conectó. Puede buscar por remitente, destinatario, asunto, palabras, fechas y etiquetas usando los operadores de búsqueda de Gmail. Es una operación de solo lectura.',
        {
          consulta: T('Consulta de búsqueda de Gmail. Ejemplos: from:persona@gmail.com, subject:factura, newer_than:7d'),
          limite: {
            type: 'integer',
            description: 'Cantidad máxima de correos que se devolverán, entre 1 y 20.'
          }
        },
        ['consulta']
      ),
      ejecutar: googleGmailBuscar
    },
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

  // ===== PUENTE CON EL CHAT =====
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!url.endsWith(URL_CHAT) || !init || typeof init.body !== 'string') return fetchAnterior(input, init);
    let cuerpo;
    try { cuerpo = JSON.parse(init.body); } catch (e) { return fetchAnterior(input, init); }
const aplica =
  cuerpo.model === 'openai/gpt-oss-120b' &&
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
  
  // ===== GUÍAS VISUALES Y FORMULARIOS DE CONEXIÓN =====
  const CAMPOS_CONEXION = {
    github: {
      nombre: 'GitHub',
      campo: 'token',
      etiqueta: 'Fine-grained Personal Access Token',
      ayuda: 'Pega el token que acabas de generar en GitHub.',
      guia: [
        ['Abre los ajustes de GitHub', 'Inicia sesión en GitHub. Pulsa tu foto de perfil, selecciona Settings y después Developer settings en el menú lateral.', 'https://d33v4339jhl8k0.cloudfront.net/docs/assets/60813b66068dbf2f44468566/images/66c490f76eb51e63b8f9f2a0/file-uY7xOz0oFw.png', 'https://docs.github.com/es/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens'],
        ['Entra en Fine-grained tokens', 'En Personal access tokens, selecciona Fine-grained tokens y pulsa Generate new token. Escribe Aivana como nombre y elige una fecha de expiración.', 'https://pkbullock.com/images/2024/github-fine-grained-token.png', 'https://docs.github.com/es/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens'],
        ['Selecciona tus repositorios y permisos', 'En Resource owner selecciona tu cuenta. En Repository access elige Only select repositories y marca los repositorios que quieras conectar. En Repository permissions, configura Contents como Read and write. Metadata debe tener acceso de lectura.', 'https://docs.digitsec.com/hc/article_attachments/49963159966356', 'https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens'],
        ['Genera y copia el token', 'Pulsa Generate token. Copia el valor generado y vuelve a Aivana. Pégalo en el formulario. No lo publiques ni lo compartas.', 'https://pkbullock.com/images/2024/github-fine-grained-token.png', 'https://docs.github.com/es/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens']
      ]
    },
    slack: {
      nombre: 'Slack',
      campo: 'webhook_url',
      etiqueta: 'Webhook URL',
      ayuda: 'Pega la URL del webhook que Slack generó.',
      guia: [
        ['Crea una aplicación', 'Abre api.slack.com/apps e inicia sesión. Pulsa Create New App, selecciona From scratch, escribe Aivana como nombre y elige tu workspace.', 'https://i.gyazo.com/db59f9d095704092ad15a0ef5bb22c0d.png', 'https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/'],
        ['Activa Incoming Webhooks', 'En el panel de tu aplicación, busca Incoming Webhooks y activa Activate Incoming Webhooks.', 'https://www.svix.com/resources/assets/images/activate-incoming-webhooks-fde26d021dccbea090886ad4c8724368.png', 'https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/'],
        ['Autoriza el canal', 'Pulsa Add New Webhook to Workspace. Selecciona el canal donde quieres recibir mensajes y pulsa Authorize. Si es privado, primero debes pertenecer al canal.', 'https://i.gyazo.com/db59f9d095704092ad15a0ef5bb22c0d.png', 'https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/'],
        ['Copia la URL', 'Busca Webhook URLs for Your Workspace. Pulsa Copy junto a la URL recién creada y pégala en Aivana. Esa URL permite publicar en el canal elegido: mantenla privada.', 'https://i.gyazo.com/db59f9d095704092ad15a0ef5bb22c0d.png', 'https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/']
      ]
    },
    hubspot: {
      nombre: 'HubSpot',
      campo: 'token',
      etiqueta: 'Service Key',
      ayuda: 'Pega tu Service Key. Si ya tienes una Private App antigua, también puedes utilizar su token.',
      guia: [
        ['Abre Service Keys', 'En HubSpot entra en Development > Keys > Service keys. También puedes encontrarlo desde Settings > Integrations > Service Keys. Necesitas permisos de Super Admin o Developer tools access.', 'https://www.hubspot.com/hubfs/Knowledge_Base_2023-24-25/service-keys/create-a-new-account-service-key.png', 'https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/account-service-keys'],
        ['Crea una clave', 'Pulsa Create service key. Escribe un nombre como Aivana y después pulsa Add new scope para elegir los permisos.', 'https://www.hubspot.com/hubfs/Knowledge_Base_2023-24-25/service-keys/create-service-key-confirmation-page.png', 'https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/account-service-keys'],
        ['Selecciona el permiso necesario', 'Busca crm.objects.contacts.read y activa ese permiso de lectura. Es el que necesita Aivana para buscar contactos. Pulsa Update y revisa los permisos seleccionados.', 'https://www.hubspot.com/hubfs/Knowledge_Base_2023-24-25/service-keys/create-service-key-confirmation-page.png', 'https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/account-service-keys'],
        ['Copia tu Service Key', 'Pulsa Create y confirma. Abre la clave que acabas de crear. Pulsa Show si está oculta y después Copy. Vuelve a Aivana y pega el valor completo, sin añadir Bearer.', 'https://www.hubspot.com/hubfs/Knowledge_Base_2023-24-25/service-keys/create-service-key-confirmation-page.png', 'https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/account-service-keys']
      ]
    },
    figma: {
      nombre: 'Figma',
      campo: 'token',
      etiqueta: 'Personal Access Token',
      ayuda: 'Pega el token personal generado en Figma.',
      guia: [
        ['Abre los ajustes de Figma', 'Inicia sesión en Figma. En el explorador de archivos, abre el menú de tu cuenta, en la esquina superior izquierda, y selecciona Settings.', 'https://i-blog.csdnimg.cn/img_convert/dbf56b75f21722e504979859252dd570.png', 'https://help.figma.com/hc/en-us/articles/8085703771159-Manage-personal-access-tokens'],
        ['Entra en Security', 'Selecciona la pestaña Security y desplázate hasta la sección Personal access tokens.', 'https://i-blog.csdnimg.cn/img_convert/dbf56b75f21722e504979859252dd570.png', 'https://help.figma.com/hc/en-us/articles/8085703771159-Manage-personal-access-tokens'],
        ['Genera un token', 'Pulsa Generate new token. Escribe Aivana como nombre y configura los permisos de lectura de archivos necesarios para consultar archivos mediante la API.', 'https://i-blog.csdnimg.cn/img_convert/dbf56b75f21722e504979859252dd570.png', 'https://developers.figma.com/docs/rest-api/personal-access-tokens/'],
        ['Copia el token', 'Genera el token y copia el valor. Figma solo lo muestra al generarlo; si pierdes ese valor, tendrás que generar otro. Pégalo en Aivana.', 'https://i-blog.csdnimg.cn/img_convert/dbf56b75f21722e504979859252dd570.png', 'https://help.figma.com/hc/en-us/articles/8085703771159-Manage-personal-access-tokens']
      ]
    },
    zapier: {
      nombre: 'Zapier',
      campo: 'webhook_url',
      etiqueta: 'Webhook URL',
      ayuda: 'Pega la URL Catch Hook generada por Zapier.',
      guia: [
        ['Crea un Zap', 'Inicia sesión en Zapier y pulsa Create > Zaps. En el editor, selecciona el bloque Trigger.', 'https://images.ctfassets.net/lzny33ho1g45/7ie03kMaRbtYLvRZaluC7k/f7eb28abf31fa46673f604e38cb41d9a/18.png', 'https://help.zapier.com/hc/en-us/articles/8496083355661-How-to-get-started-with-Webhooks-by-Zapier'],
        ['Selecciona Webhooks by Zapier', 'Busca Webhooks by Zapier y selecciónalo como aplicación del disparador. En Trigger event selecciona Catch Hook y pulsa Continue.', 'https://images.ctfassets.net/lzny33ho1g45/7ie03kMaRbtYLvRZaluC7k/f7eb28abf31fa46673f604e38cb41d9a/18.png', 'https://help.zapier.com/hc/en-us/articles/8496083355661-How-to-get-started-with-Webhooks-by-Zapier'],
        ['Copia tu Catch Hook', 'Continúa hasta la pestaña Test. Allí aparecerá Your webhook URL. Pulsa Copy y vuelve a Aivana para pegarla. Atención: Webhooks by Zapier requiere un plan de pago según la documentación actual.', 'https://images.ctfassets.net/lzny33ho1g45/7ie03kMaRbtYLvRZaluC7k/f7eb28abf31fa46673f604e38cb41d9a/18.png', 'https://help.zapier.com/hc/en-us/articles/8496083355661-How-to-get-started-with-Webhooks-by-Zapier'],
        ['Configura y activa el Zap', 'Después de guardar la URL en Aivana, añade las acciones que quieres ejecutar cuando llegue un mensaje. Prueba el flujo y publica o activa el Zap.', 'https://images.ctfassets.net/lzny33ho1g45/7ie03kMaRbtYLvRZaluC7k/f7eb28abf31fa46673f604e38cb41d9a/18.png', 'https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Classic-Zaps-from-webhooks']
      ]
    },
    make: {
      nombre: 'Make',
      campo: 'webhook_url',
      etiqueta: 'Webhook URL',
      ayuda: 'Pega la URL del Custom Webhook generado por Make.',
      guia: [
        ['Crea un escenario', 'Inicia sesión en Make. Abre Scenarios y pulsa Create a new scenario para entrar al editor visual.', 'https://help.sally.io/assets/images/integration-make-1-82a2e9601b1d1567908a3fc8c9026c91.png', 'https://help.make.com/webhooks'],
        ['Añade Webhooks', 'Pulsa el botón + para añadir el primer módulo. Busca Webhooks y selecciona Custom webhook, dentro de los disparadores instantáneos.', 'https://help.sally.io/assets/images/integration-make-1-82a2e9601b1d1567908a3fc8c9026c91.png', 'https://help.make.com/webhooks'],
        ['Genera la URL', 'En el campo Webhook pulsa Add. Escribe un nombre como Aivana y pulsa Save. Make generará una dirección única para recibir datos.', 'https://cdn.prod.website-files.com/61ce83c2baf02f7d69a41a81/64ba3a11a6007c4cfeb2cf19_iuCGDWiZeaOKwnEBe11O7YSHw_sq83CyjU3xU_i_6IrMohC3a4rOcnyUpWmCqHGBXf9LEyYBn2_GD-RjQKV-Mi-vEHHB6mw9Sy7u2nWtflC7ScewfKyDb1W3unJzqRabjEZ1-lq1geQ.png', 'https://apps.make.com/gateway'],
        ['Copia y activa', 'Copia la URL generada y pégala en Aivana. Después configura los módulos que recibirán los datos y activa el escenario. Mantén la URL privada.', 'https://miro.medium.com/v2/resize%3Afit%3A1400/1%2AuEWSKBe1R0mIwoVKX2o_Sw.png', 'https://help.make.com/webhooks']
      ]
    }
  };

  function cerrarFormularioConexion() {
    document.getElementById('cx-modal-conexion')?.remove();
  }

  function botonConexion(texto, fondo, color) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = texto;
    b.style.cssText = 'padding:10px 15px;border:1px solid #e4e4e7;border-radius:9px;background:' + fondo + ';color:' + color + ';cursor:pointer;font-size:13px;font-weight:600;';
    return b;
  }

  function abrirFormularioConexion(servicio) {
    const config = CAMPOS_CONEXION[servicio];
    if (!config) return;
    cerrarFormularioConexion();

    let paso = 0;
    const overlay = document.createElement('div');
    overlay.id = 'cx-modal-conexion';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9800;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.72);';

    const panel = document.createElement('section');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.style.cssText = 'width:100%;max-width:760px;max-height:92vh;overflow:auto;background:#fff;color:#18181b;border-radius:17px;padding:22px;box-sizing:border-box;box-shadow:0 24px 70px rgba(0,0,0,.35);';

    const cabecera = document.createElement('div');
    cabecera.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;';
    const titulo = document.createElement('strong');
    titulo.textContent = 'Conectar ' + config.nombre;
    titulo.style.cssText = 'font-size:20px;';
    const cerrar = botonConexion('×', '#fff', '#52525b');
    cerrar.style.fontSize = '22px';
    cerrar.addEventListener('click', cerrarFormularioConexion);
    cabecera.append(titulo, cerrar);

    const intro = document.createElement('p');
    intro.textContent = 'Sigue las instrucciones y observa la captura de cada paso. Al terminar podrás pegar el requisito directamente en Aivana.';
    intro.style.cssText = 'font-size:13px;line-height:1.55;color:#71717a;margin:0 0 16px;';

    const barra = document.createElement('div');
    barra.style.cssText = 'height:4px;background:#e4e4e7;border-radius:99px;overflow:hidden;margin-bottom:8px;';
    const relleno = document.createElement('div');
    relleno.style.cssText = 'height:100%;background:#52525b;width:25%;transition:width .2s;';
    barra.appendChild(relleno);

    const contador = document.createElement('div');
    contador.style.cssText = 'font-size:12px;color:#71717a;margin-bottom:12px;';

    const marco = document.createElement('div');
    marco.style.cssText = 'width:100%;height:clamp(190px,38vw,350px);display:flex;align-items:center;justify-content:center;overflow:hidden;border:1px solid #e4e4e7;border-radius:12px;background:#f4f4f5;margin-bottom:16px;';
    const imagen = document.createElement('img');
    imagen.style.cssText = 'width:100%;height:100%;object-fit:contain;';
    imagen.onerror = () => {
      imagen.style.display = 'none';
      textoImagen.textContent = 'La captura no está disponible. Puedes seguir las instrucciones y abrir la documentación oficial.';
    };
    const textoImagen = document.createElement('div');
    textoImagen.style.cssText = 'display:none;padding:20px;text-align:center;font-size:13px;color:#71717a;';
    marco.append(imagen, textoImagen);

    const subtitulo = document.createElement('h3');
    subtitulo.style.cssText = 'font-size:17px;margin:0 0 8px;';
    const descripcion = document.createElement('p');
    descripcion.style.cssText = 'font-size:14px;line-height:1.65;color:#52525b;margin:0 0 12px;';
    const fuente = document.createElement('a');
    fuente.textContent = 'Consultar documentación oficial ↗';
    fuente.target = '_blank';
    fuente.rel = 'noopener noreferrer';
    fuente.style.cssText = 'display:inline-block;color:#3f3f46;font-size:12px;font-weight:600;text-decoration:underline;margin-bottom:16px;';

    const seguridad = document.createElement('div');
    seguridad.textContent = 'Seguridad: tu token o URL es privado. Pégalo únicamente en Aivana. Nunca lo publiques ni lo compartas en capturas o mensajes.';
    seguridad.style.cssText = 'padding:11px 12px;border-radius:10px;background:#f4f4f5;color:#52525b;font-size:12px;line-height:1.5;margin-bottom:18px;';

    const acciones = document.createElement('div');
    acciones.style.cssText = 'display:flex;justify-content:space-between;gap:9px;flex-wrap:wrap;';
    const cancelar = botonConexion('Cancelar', '#fff', '#71717a');
    const anterior = botonConexion('Anterior', '#fff', '#3f3f46');
    const siguiente = botonConexion('Siguiente', '#18181b', '#fff');
    cancelar.addEventListener('click', cerrarFormularioConexion);
    anterior.addEventListener('click', () => {
      if (paso > 0) {
        paso--;
        pintarPaso();
      }
    });
    siguiente.addEventListener('click', () => {
      if (paso < config.guia.length - 1) {
        paso++;
        pintarPaso();
      } else {
        cerrarFormularioConexion();
        abrirFormularioCredencial(servicio);
      }
    });
    acciones.append(cancelar, anterior, siguiente);

    function pintarPaso() {
      const actual = config.guia[paso];
      contador.textContent = 'Paso ' + (paso + 1) + ' de ' + config.guia.length;
      relleno.style.width = ((paso + 1) / config.guia.length * 100) + '%';
      imagen.style.display = 'block';
      textoImagen.style.display = 'none';
      imagen.src = actual[2];
      imagen.alt = 'Captura de referencia: ' + actual[0];
      subtitulo.textContent = actual[0];
      descripcion.textContent = actual[1];
      fuente.href = actual[3];
      anterior.disabled = paso === 0;
      anterior.style.opacity = paso === 0 ? '.45' : '1';
      siguiente.textContent = paso === config.guia.length - 1 ? 'Ya tengo el requisito' : 'Siguiente';
    }

    panel.append(cabecera, intro, barra, contador, marco, subtitulo, descripcion, fuente, seguridad, acciones);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => {
      if (e.target === overlay) cerrarFormularioConexion();
    });
    pintarPaso();
  }

  function abrirFormularioCredencial(servicio) {
    const config = CAMPOS_CONEXION[servicio];
    if (!config) return;
    cerrarFormularioConexion();

    const overlay = document.createElement('div');
    overlay.id = 'cx-modal-conexion';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9800;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.65);';

    const panel = document.createElement('div');
    panel.style.cssText = 'width:100%;max-width:440px;background:#fff;color:#18181b;border-radius:16px;padding:22px;box-sizing:border-box;box-shadow:0 20px 60px rgba(0,0,0,.25);';

    const titulo = document.createElement('div');
    titulo.textContent = 'Guardar conexión de ' + config.nombre;
    titulo.style.cssText = 'font-size:19px;font-weight:650;margin-bottom:8px;';

    const descripcion = document.createElement('div');
    descripcion.textContent = config.ayuda;
    descripcion.style.cssText = 'font-size:13px;color:#71717a;line-height:1.5;margin-bottom:18px;';

    const formulario = document.createElement('form');
    const etiqueta = document.createElement('label');
    etiqueta.textContent = config.etiqueta;
    etiqueta.style.cssText = 'display:block;font-size:13px;font-weight:600;margin-bottom:8px;';

    const entrada = document.createElement('input');
    entrada.type = 'password';
    entrada.name = 'credencial';
    entrada.autocomplete = 'off';
    entrada.required = true;
    entrada.placeholder = 'Pega aquí tu requisito';
    entrada.style.cssText = 'width:100%;height:44px;box-sizing:border-box;padding:0 12px;border:1px solid #d4d4d8;border-radius:9px;background:#fafafa;color:#18181b;font-size:14px;outline:none;margin-bottom:16px;';

    const acciones = document.createElement('div');
    acciones.style.cssText = 'display:flex;justify-content:space-between;gap:9px;flex-wrap:wrap;';
    const volver = botonConexion('Volver a la guía', '#fff', '#3f3f46');
    volver.addEventListener('click', () => abrirFormularioConexion(servicio));
    const guardar = botonConexion('Guardar conexión', '#18181b', '#fff');
    guardar.type = 'submit';
    acciones.append(volver, guardar);
    formulario.append(etiqueta, entrada, acciones);
    panel.append(titulo, descripcion, formulario);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    overlay.addEventListener('click', e => {
      if (e.target === overlay) cerrarFormularioConexion();
    });

    formulario.addEventListener('submit', async e => {
      e.preventDefault();
      const valor = entrada.value.trim();
      if (!valor) {
        avisoConector('Introduce una credencial válida.');
        return;
      }

      guardar.disabled = true;
      guardar.textContent = 'Guardando...';
      try {
        const credenciales = { [config.campo]: valor };
        await llamarConector(servicio, 'guardar', { credenciales });
        entrada.value = '';
        cerrarFormularioConexion();
        await refrescarEstado();
        avisoConector(config.nombre + ' conectado correctamente.');
      } catch (error) {
        guardar.disabled = false;
        guardar.textContent = 'Guardar conexión';
        avisoConector(error.message || 'No se pudo guardar la conexión.');
      }
    });
    entrada.focus();
  }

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

   document.addEventListener('click', e => {
    const card = e.target.closest && e.target.closest('#pl-grid .pl-card');
    if (!card) return;

    const clave = NOMBRE_A_SERVICIO[
      card.querySelector('.pl-nombre')?.textContent.trim()
    ];

if (!clave) return;

e.stopImmediatePropagation();
e.preventDefault();

if (clave === 'google') {
  iniciarConexionGoogle().catch(error => {
    avisoConector(error.message || 'No se pudo conectar Google.');
  });
  return;
}

abrirFormularioConexion(clave);
  }, true);
  function iniciar() {
    const urlActual = new URL(window.location.href);
const resultadoGoogle = urlActual.searchParams.get('google_oauth');

if (resultadoGoogle) {
  urlActual.searchParams.delete('google_oauth');

  history.replaceState(
    {},
    document.title,
    urlActual.pathname + urlActual.search + urlActual.hash
  );

  const mensajes = {
    success: 'Google Workspace conectado correctamente.',
    cancelled: 'Cancelaste la conexión con Google.',
    invalid: 'La autorización expiró o no es válida. Inténtalo nuevamente.',
    error: 'No se pudo completar la conexión con Google.'
  };

  avisoConector(
    mensajes[resultadoGoogle] || 'Resultado de conexión desconocido.'
  );
}
    const grid = document.getElementById('pl-grid');
    if (grid) new MutationObserver(refrescarPills).observe(grid, { childList: true });
    document.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('#abrir-plugins')) setTimeout(refrescarEstado, 60);
    });
    setTimeout(refrescarEstado, 1500);
    refrescarEstado();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
