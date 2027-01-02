(function () {
  'use strict';

  // ===== CONFIGURACIÓN =====
  // Pega aquí tu Client ID de Google (termina en .apps.googleusercontent.com)
  const GOOGLE_CLIENT_ID = '1057034085972-ohds4n9hc53mpkmdll6pv12cffvf5cuo.apps.googleusercontent.com';

  const CLAVE_TOKEN = 'aivana_google_token';
  const URL_CHAT = '/.netlify/functions/chat';
  const MODELO_CHAT = 'openai/gpt-oss-120b';
  const CDN_ICONOS = 'https://cdn.jsdelivr.net/npm/simple-icons@11/icons/';
  const fetchOriginal = window.fetch;

  const SCOPES = [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/contacts.readonly',
    'https://www.googleapis.com/auth/spreadsheets.readonly'
  ];

  // ===== CATÁLOGO DEL PANEL =====
  const CATALOGO = [
    { id: 'gmail', nombre: 'Gmail', grupo: 'google', color: '#EA4335', icono: 'gmail', desc: 'Lee, busca y envía correos', grande: true },
    { id: 'drive', nombre: 'Google Drive', grupo: 'google', color: '#1FA463', icono: 'googledrive', desc: 'Busca y crea documentos' },
    { id: 'calendar', nombre: 'Google Calendar', grupo: 'google', color: '#4285F4', icono: 'googlecalendar', desc: 'Ve y crea eventos' },
    { id: 'sheets', nombre: 'Google Sheets', grupo: 'google', color: '#0F9D58', icono: 'googlesheets', desc: 'Lee hojas de cálculo' },
    { id: 'tasks', nombre: 'Google Tareas', grupo: 'google', color: '#1A73E8', letra: 'T', desc: 'Lista y agrega tareas' },
    { id: 'contacts', nombre: 'Google Contactos', grupo: 'google', color: '#F9AB00', letra: 'C', desc: 'Busca tus contactos' },
    { nombre: 'GitHub', grupo: 'otros', color: '#181717', icono: 'github', desc: 'Repos y edición', github: true },
    { nombre: 'Slack', grupo: 'otros', color: '#4A154B', icono: 'slack', desc: 'Mensajes de tu equipo' },
    { nombre: 'Dropbox', grupo: 'otros', color: '#0061FF', icono: 'dropbox', desc: 'Archivos en la nube' },
    { nombre: 'HubSpot', grupo: 'otros', color: '#FF7A59', icono: 'hubspot', desc: 'CRM y ventas' },
    { nombre: 'Figma', grupo: 'otros', color: '#F24E1E', icono: 'figma', desc: 'Diseños' },
    { nombre: 'Outlook', grupo: 'otros', color: '#0078D4', icono: 'microsoftoutlook', desc: 'Correo de Microsoft' },
    { nombre: 'Canva', grupo: 'otros', color: '#00C4CC', icono: 'canva', desc: 'Diseño gráfico' },
    { nombre: 'Power BI', grupo: 'otros', color: '#E0A800', icono: 'powerbi', desc: 'Reportes y datos' },
    { nombre: 'Firebase', grupo: 'otros', color: '#FFA000', icono: 'firebase', desc: 'Base de datos' },
    { nombre: 'Zapier', grupo: 'otros', color: '#FF4A00', icono: 'zapier', desc: 'Automatizaciones' },
    { nombre: 'Make', grupo: 'otros', color: '#6D00CC', icono: 'make', desc: 'Automatizaciones' },
    { nombre: 'QuickBooks', grupo: 'otros', color: '#2CA01C', icono: 'quickbooks', desc: 'Contabilidad' },
    { nombre: 'Mailchimp', grupo: 'otros', color: '#FFE01B', icono: 'mailchimp', desc: 'Correo masivo' },
    { nombre: 'Grammarly', grupo: 'otros', color: '#15C39A', icono: 'grammarly', desc: 'Revisión de texto' },
    { nombre: 'ChatGPT', grupo: 'otros', color: '#10A37F', icono: 'openai', desc: 'IA de OpenAI' }
  ];

const DETALLES = {
  'Gmail': {
    para: 'Gmail se conecta a tu correo para que puedas pedirle cosas a Aivana con tus propias palabras. No tienes que abrir la bandeja, buscar el hilo ni copiar y pegar. Le dices qué necesitas y ella lo busca, lo lee o lo envía.',
    funciones: [
      'Buscar correos por persona, asunto o fecha',
      'Leer el contenido de un mensaje sin salir del chat',
      'Enviar correos redactados con lo que le dictas',
      'Responder un hilo que ya existe'
    ],
    mas: 'Sirve para el día a día: “búscame lo que me mandó el banco”, “respóndele a Carlos que sí puedo”, “¿qué correos nuevos tengo de trabajo?”. Aivana usa tu cuenta real, así que lo que envía sale de ti. No inventa direcciones ni manda nada sin que se lo pidas.'
  },
  'Google Drive': {
    para: 'Drive te deja buscar y crear documentos sin salir de la conversación. Si tienes un archivo perdido entre carpetas, se lo describes y ella lo encuentra. Si necesitas un doc nuevo con notas o un resumen, lo crea directo en tu Drive.',
    funciones: [
      'Buscar archivos por nombre o contenido',
      'Crear documentos de texto con lo que le pidas',
      'Subir un ZIP de un repositorio cuando lo necesites'
    ],
    mas: 'Es útil cuando estás en medio de algo y no quieres cambiar de pestaña. “Búscame el contrato de marzo”, “crea un doc con estas ideas”, “súbeme este proyecto a Drive”. Todo queda en tu cuenta, con tu nombre, listo para abrirlo después.'
  },
  'Google Calendar': {
    para: 'Calendar muestra tus eventos y te deja crear otros desde el chat. Preguntas qué tienes hoy o esta semana y te lo dice. Si quieres agendar algo, le das fecha, hora y con quién, y lo pone en tu calendario.',
    funciones: [
      'Listar lo que tienes hoy, mañana o esta semana',
      'Crear un evento con fecha, hora y descripción',
      'Revisar si tienes algo a una hora concreta'
    ],
    mas: 'Evita abrir la app solo para mirar. “¿Qué tengo el viernes?”, “agéndame llamada con Luis a las 4”, “¿estoy libre mañana a las 10?”. El evento queda guardado como si lo hubieras creado tú.'
  },
  'Google Sheets': {
    para: 'Sheets lee tus hojas de cálculo para que no tengas que abrirlas y buscar a mano. Le pides un dato, un resumen o una fila y te lo trae. Sirve para ventas, inventarios, listas o cualquier tabla que ya tengas.',
    funciones: [
      'Leer filas o columnas de una hoja',
      'Buscar un valor concreto',
      'Resumir números o listas'
    ],
    mas: 'Cuando la hoja es larga, preguntar es más rápido que desplazarse. “¿Cuánto vendimos en mayo?”, “búscame el cliente Pérez”, “resúmeme los gastos de la hoja”. Aivana lee lo que hay, no inventa cifras.'
  },
  'Google Tareas': {
    para: 'Tareas lista lo que tienes pendiente y te deja agregar cosas nuevas sin abrir la app. Le dices qué hay que hacer y lo anota. Si quieres ver qué te falta, te lo muestra.',
    funciones: [
      'Ver tareas pendientes',
      'Agregar una tarea con tus palabras',
      'Marcar una como hecha'
    ],
    mas: 'Para lo rápido del día. “Agrégame pagar la luz”, “¿qué tareas tengo?”, “marca como hecha la de llamar al taller”. Queda en tu lista real de Google, no en una nota suelta del chat.'
  }
};
  
  // ===== UTILIDADES =====
  const pad = n => String(n).padStart(2, '0');
  const aFechaTexto = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const aHoraLocal = d => `${aFechaTexto(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
  const esFecha = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const base64Utf8 = s => {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin);
  };
  const base64Url = s => base64Utf8(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const limpiar = (v, max = 2000) => String(v ?? '').slice(0, max);

  // ===== TOKEN =====
  function leerToken() {
    try { return JSON.parse(localStorage.getItem(CLAVE_TOKEN)); } catch (e) { return null; }
  }
  function tokenVigente() {
    const t = leerToken();
    return t && t.token && Date.now() < t.expira ? t.token : null;
  }
  const googleConectado = () => !!tokenVigente();
// ===== SELECCIÓN INDIVIDUAL DE SERVICIOS =====

const CLAVE_SERVICIOS_ACTIVOS = 'aivana_google_servicios_seleccionados';

function leerServiciosSeleccionados() {
  try {
    const datos = JSON.parse(
      localStorage.getItem(CLAVE_SERVICIOS_ACTIVOS) || '[]'
    );

    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

function servicioSeleccionado(id) {
  return leerServiciosSeleccionados().includes(id);
}

function alternarServicioSeleccionado(id) {
  const seleccionados = leerServiciosSeleccionados();
  const posicion = seleccionados.indexOf(id);

  if (posicion >= 0) {
    seleccionados.splice(posicion, 1);
  } else {
    seleccionados.push(id);
  }

  localStorage.setItem(
    CLAVE_SERVICIOS_ACTIVOS,
    JSON.stringify(seleccionados)
  );

  return posicion < 0;
}
  let avisoEl = null;
  function avisar(texto) {
    const el = document.getElementById('pl-aviso');
    if (el) el.textContent = texto;
  }

  function conectarGoogle() {
    if (!window.google || !google.accounts || !google.accounts.oauth2) {
      avisar('Google todavía no cargó. Espera un segundo y vuelve a intentar.');
      return;
    }
    if (GOOGLE_CLIENT_ID.startsWith('PEGA_AQUI')) {
      avisar('Falta pegar el Client ID de Google en google-plugins.js.');
      return;
    }
    const cliente = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPES.join(' '),
      callback: (r) => {
        if (!r || r.error) { avisar('No se pudo conectar con Google.'); return; }
        localStorage.setItem(CLAVE_TOKEN, JSON.stringify({
          token: r.access_token,
          expira: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000
        }));
        avisar('Google conectado. Ya puedes pedirme cosas de tu cuenta.');
        pintar();
      },
      error_callback: () => avisar('Se cerró la ventana de Google sin conectar.')
    });
    cliente.requestAccessToken();
  }

  function desconectarGoogle() {
    const t = tokenVigente();
    if (t && window.google && google.accounts && google.accounts.oauth2) {
      google.accounts.oauth2.revoke(t, () => {});
    }
    localStorage.removeItem(CLAVE_TOKEN);
    avisar('Google desconectado.');
    pintar();
  }

  // ===== LLAMADAS A GOOGLE =====
  async function gfetch(url, opciones = {}) {
    const token = tokenVigente();
    if (!token) throw new Error('Google no está conectado. Conéctalo en Plugins.');
    const cabeceras = Object.assign({ Authorization: 'Bearer ' + token }, opciones.headers || {});
    const resp = await fetchOriginal(url, Object.assign({}, opciones, { headers: cabeceras }));
    if (resp.status === 401) {
      localStorage.removeItem(CLAVE_TOKEN);
      throw new Error('La conexión con Google venció. Vuelve a conectarla en Plugins.');
    }
    if (resp.status === 403) throw new Error('Google no permite esta acción. Revisa que la API esté activada y que diste permiso.');
    if (resp.status === 404) throw new Error('No encontré ese elemento en Google.');
    if (!resp.ok) throw new Error('Google respondió con error ' + resp.status + '. Intenta de nuevo.');
    return resp.status === 204 ? null : resp.json();
  }

  // ===== FUNCIONES DE CADA SERVICIO =====
  async function gmailBuscar(a) {
    const n = Math.min(Math.max(Number(a.cantidad) || 5, 1), 10);
    const lista = await gfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${n}&q=${encodeURIComponent(limpiar(a.consulta, 300))}`);
    const correos = [];
    for (const m of (lista.messages || [])) {
      const d = await gfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`);
      const h = Object.fromEntries((d.payload?.headers || []).map(x => [x.name.toLowerCase(), x.value]));
      correos.push({ de: h.from || '', asunto: h.subject || '(sin asunto)', fecha: h.date || '', resumen: d.snippet || '' });
    }
    return { total: correos.length, correos };
  }


async function gmailEnviar(a) {
  const para = limpiar(a.para, 200).trim();
  const asunto = limpiar(a.asunto, 200);
  const mensaje = limpiar(a.mensaje, 20000);

  if (!para || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para)) {
    throw new Error("El correo del destinatario no es válido.");
  }

let nombres = Array.isArray(a.archivos)
  ? [...new Set(
      a.archivos
        .map(x => String(x).trim())
        .filter(Boolean)
    )]
  : [];

if (
  nombres.length === 0 &&
  typeof window.aivanaListarArchivosParaCorreo === "function"
) {
  nombres = window.aivanaListarArchivosParaCorreo();
}

if (nombres.length > 5) {
  throw new Error("Puedes adjuntar un máximo de 5 archivos.");
}

const archivosAdjuntos = [];

for (const nombre of nombres) {
  if (typeof window.aivanaObtenerArchivoParaCorreo !== "function") {
    throw new Error("No está disponible el recuperador de archivos.");
  }

  const archivo = window.aivanaObtenerArchivoParaCorreo(nombre);

  if (!(archivo instanceof File)) {
    throw new Error(`No pude recuperar el archivo original "${nombre}".`);
  }

  if (archivo.size > 10 * 1024 * 1024) {
    throw new Error(`"${archivo.name}" supera el máximo de 10 MB.`);
  }

  archivosAdjuntos.push(archivo);
}
  const codificarBytes = bytes => {
    let binario = "";
    const bloque = 0x8000;

    for (let i = 0; i < bytes.length; i += bloque) {
      binario += String.fromCharCode(...bytes.subarray(i, i + bloque));
    }

    return btoa(binario);
  };

  const codificarNombre = nombre =>
    encodeURIComponent(nombre).replace(/'/g, "%27");

  const limite = "aivana_" + Date.now();

  const partes = [
    `To: ${para}`,
    `Subject: =?UTF-8?B?${base64Utf8(asunto)}?=`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${limite}"`,
    "",
    `--${limite}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    base64Utf8(mensaje)
  ];

  let total = 0;

for (const archivo of archivosAdjuntos) {


    if (archivo.size > 10 * 1024 * 1024) {
      throw new Error(`"${archivo.name}" supera el máximo de 10 MB.`);
    }

    total += archivo.size;

    if (total > 20 * 1024 * 1024) {
      throw new Error("Los adjuntos superan el máximo conjunto de 20 MB.");
    }

    const bytes = new Uint8Array(await archivo.arrayBuffer());
    const contenido = codificarBytes(bytes);

    partes.push(
      `--${limite}`,
      `Content-Type: ${archivo.type || "application/octet-stream"}; name*=UTF-8''${codificarNombre(archivo.name)}`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename*=UTF-8''${codificarNombre(archivo.name)}`,
      "",
      contenido
    );
  }

  partes.push(`--${limite}--`);

  const correo = partes.join("\r\n");

  await gfetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw: base64Url(correo) })
    }
  );

  return {
    enviado: true,
    para,
    asunto,
    adjuntos: nombres
  };
}


  async function driveBuscar(a) {
    const termino = limpiar(a.consulta, 200).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const q = `name contains '${termino}' and trashed = false`;
    const d = await gfetch(`https://www.googleapis.com/drive/v3/files?pageSize=10&fields=files(id,name,mimeType,modifiedTime,webViewLink)&q=${encodeURIComponent(q)}`);
    return { archivos: (d.files || []).map(f => ({ nombre: f.name, tipo: f.mimeType, modificado: f.modifiedTime, enlace: f.webViewLink })) };
  }

  async function driveCrearDocumento(a) {
    const limite = 'aivana' + Date.now();
    const meta = { name: limpiar(a.nombre, 200) || 'Documento de Aivana', mimeType: 'application/vnd.google-apps.document' };
    const cuerpo =
      `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
      `--${limite}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${limpiar(a.contenido, 50000)}\r\n--${limite}--`;
    const d = await gfetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink', {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${limite}` },
      body: cuerpo
    });
    return { creado: true, nombre: d.name, enlace: d.webViewLink };
  }
async function driveCrearDocumentoDesdeArchivo(a) {
  const archivo = limpiar(a.archivo, 500);

  if (!archivo) {
    throw new Error("No se indicó el nombre del archivo.");
  }

  if (typeof window.aivanaObtenerContenidoArchivo !== "function") {
    throw new Error("No está disponible el acceso al historial de archivos.");
  }

  const contenido = window.aivanaObtenerContenidoArchivo(archivo);

  if (typeof contenido !== "string" || !contenido.length) {
    throw new Error(
      `No encontré "${archivo}" en los archivos adjuntos ni en el repositorio del chat.`
    );
  }

  return driveCrearDocumento({
    nombre: a.nombre || archivo,
    contenido
  });
}
  async function driveSubirRepositorioZip(a) {
  if (typeof window.aivanaSubirRepositorioZip !== "function") {
    throw new Error("El sistema de transferencia ZIP todavía no está disponible.");
  }

  return window.aivanaSubirRepositorioZip(a || {});
}
  async function driveSubirZipAdjunto(a = {}) {
  const archivo = window.aivanaZipActual;

  if (!(archivo instanceof File) || !/\.zip$/i.test(archivo.name)) {
    throw new Error("No hay ningún ZIP adjunto disponible.");
  }

  const token = tokenVigente();

  if (!token) {
    throw new Error("Conecta Google Drive desde Plugins antes de publicar el ZIP.");
  }

  const nombre = String(a.nombre ?? '').trim().slice(0, 200) || archivo.name;
  const nombreFinal = /\.zip$/i.test(nombre) ? nombre : nombre + ".zip";

  const limite = "aivana_zip_" + Date.now();

  const metadata = {
    name: nombreFinal,
    mimeType: "application/zip"
  };

  const cuerpo = new Blob([
    `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
    JSON.stringify(metadata),
    `\r\n--${limite}\r\nContent-Type: application/zip\r\n\r\n`,
    archivo,
    `\r\n--${limite}--`
  ]);

  const respuesta = await fetchOriginal(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "multipart/related; boundary=" + limite
      },
      body: cuerpo
    }
  );

  if (!respuesta.ok) {
    throw new Error("Google Drive rechazó el ZIP. HTTP " + respuesta.status);
  }

  const resultado = await respuesta.json();

  return {
    publicado: true,
    nombre: resultado.name,
    enlace: resultado.webViewLink
  };
}

  window.aivanaPublicarZipEnDrive = driveSubirZipAdjunto;
  async function calendarioListar(a) {
    const n = Math.min(Math.max(Number(a.dias) || 7, 1), 60);
    const q = new URLSearchParams({
      timeMin: new Date().toISOString(),
      timeMax: new Date(Date.now() + n * 86400000).toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '25'
    });
    const d = await gfetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`);
    return {
      eventos: (d.items || []).map(e => ({
        titulo: e.summary || '(sin título)',
        inicio: e.start?.dateTime || e.start?.date || '',
        fin: e.end?.dateTime || e.end?.date || '',
        lugar: e.location || ''
      }))
    };
  }

  async function calendarioCrear(a) {
    if (!esFecha(a.fecha)) throw new Error('La fecha debe tener formato AAAA-MM-DD.');
    const zona = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    let inicio, fin;
    if (/^\d{2}:\d{2}$/.test(String(a.hora || ''))) {
      const ini = new Date(`${a.fecha}T${a.hora}:00`);
      const dur = Math.min(Math.max(Number(a.duracion_minutos) || 60, 5), 1440);
      const fi = new Date(ini.getTime() + dur * 60000);
      inicio = { dateTime: aHoraLocal(ini), timeZone: zona };
      fin = { dateTime: aHoraLocal(fi), timeZone: zona };
    } else {
      const ini = new Date(`${a.fecha}T00:00:00`);
      inicio = { date: a.fecha };
      fin = { date: aFechaTexto(new Date(ini.getTime() + 86400000)) };
    }
    const d = await gfetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary: limpiar(a.titulo, 200), description: limpiar(a.descripcion, 2000), start: inicio, end: fin })
    });
    return { creado: true, titulo: d.summary, inicio: d.start?.dateTime || d.start?.date };
  }

  async function tareasListar() {
    const d = await gfetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=false&maxResults=50');
    return { pendientes: (d.items || []).map(t => ({ titulo: t.title, fecha: t.due || '' })) };
  }

  async function tareasAgregar(a) {
    const d = await gfetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: limpiar(a.titulo, 300) })
    });
    return { agregada: true, titulo: d.title };
  }

  async function contactosBuscar(a) {
    const q = new URLSearchParams({ query: limpiar(a.nombre, 100), readMask: 'names,emailAddresses,phoneNumbers', pageSize: '10' });
    const d = await gfetch(`https://people.googleapis.com/v1/people:searchContacts?${q}`);
    return {
      contactos: (d.results || []).map(r => ({
        nombre: r.person?.names?.[0]?.displayName || '',
        correos: (r.person?.emailAddresses || []).map(e => e.value),
        telefonos: (r.person?.phoneNumbers || []).map(p => p.value)
      }))
    };
  }

  async function hojasLeer(a) {
    const entrada = String(a.hoja || '').trim();
    const m = entrada.match(/\/d\/([a-zA-Z0-9-_]+)/);
    const id = m ? m[1] : entrada;
    if (!id) throw new Error('Necesito el enlace o el ID de la hoja.');
    const rango = a.rango ? String(a.rango) : 'A1:Z50';
    const d = await gfetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(rango)}`);
    return { filas: d.values || [] };
  }

  // ===== DEFINICIONES DE HERRAMIENTAS PARA LA IA =====
  const HERRAMIENTAS = [];
  function herramienta(nombre, descripcion, propiedades, requeridas, ejecutar) {
    HERRAMIENTAS.push({
      def: { type: 'function', function: { name: nombre, description: descripcion, parameters: { type: 'object', properties: propiedades, required: requeridas } } },
      ejecutar
    });
  }
  const T = d => ({ type: 'string', description: d });
  const N = d => ({ type: 'number', description: d });

  herramienta('gmail_buscar',
    'Busca correos en el Gmail del usuario. Úsala cuando pida ver, buscar, revisar o contar correos. La consulta usa la sintaxis de Gmail: "from:juan", "is:unread", "subject:factura", "after:2026/01/01".',
    { consulta: T('Texto de búsqueda. Puede ir vacío para ver los más recientes.'), cantidad: N('Cuántos correos mostrar, de 1 a 10. Por defecto 5.') },
    [], gmailBuscar);


herramienta(
  'gmail_enviar',
  'Envía correos desde Gmail. Si el usuario solicita enviar un archivo adjunto y no especifica su nombre en los argumentos, recupera automáticamente el último archivo adjuntado en la conversación. Incluye siempre los archivos solicitados en el parámetro archivos. Antes de enviar, confirma destinatario, asunto, mensaje y archivos.',
  {
    para: T('Correo del destinatario'),
    asunto: T('Asunto del correo'),
    mensaje: T('Contenido del correo'),
    archivos: {
      type: 'array',
      items: {
        type: 'string'
      },
      description: 'Nombres exactos de los archivos que se adjuntarán. Opcional.'
    }
  },
  ['para', 'asunto', 'mensaje'],
  gmailEnviar
);


  herramienta('drive_buscar',
    'Busca archivos en Google Drive del usuario por nombre.',
    { consulta: T('Parte del nombre del archivo') },
    ['consulta'], driveBuscar);

herramienta(
  'drive_crear_documento_texto',
  'Crea un Documento de Google en Drive con texto nuevo redactado por la IA. Úsala únicamente para documentos creados desde cero. Nunca la uses para copiar archivos existentes.',
  {
    nombre: T('Nombre del documento'),
    contenido: T('Texto del documento generado por la IA')
  },
  ['nombre', 'contenido'],
  driveCrearDocumento
);

herramienta(
  'drive_crear_documento_desde_archivo',
  'Crea un Documento de Google copiando un archivo que ya existe en el historial del chat o en el repositorio de GitHub cargado. IMPORTANTE: nunca copies el contenido del archivo en los argumentos. Envía únicamente su nombre y deja que el sistema recupere el contenido original.',
  {
    nombre: T('Nombre del documento que se creará en Drive'),
    archivo: T('Nombre exacto del archivo que se debe recuperar del historial o repositorio')
  },
  ['archivo'],
  driveCrearDocumentoDesdeArchivo
);

  herramienta('calendario_listar',
    'Muestra los próximos eventos del calendario del usuario. Úsala cuando pregunte qué tiene, qué sigue o su agenda.',
    { dias: N('Cuántos días hacia adelante, de 1 a 60. Por defecto 7.') },
    [], calendarioListar);

  herramienta('calendario_crear_evento',
    'Crea un evento en Google Calendar. Si el usuario no dice la fecha, pregúntala antes. Sin hora, el evento es de día completo.',
    {
      titulo: T('Título del evento'),
      fecha: T('Fecha en formato AAAA-MM-DD'),
      hora: T('Hora en formato HH:MM (24 horas). Opcional.'),
      duracion_minutos: N('Duración en minutos. Por defecto 60.'),
      descripcion: T('Descripción opcional')
    },
    ['titulo', 'fecha'], calendarioCrear);

  herramienta('tareas_listar',
    'Muestra las tareas pendientes de Google Tareas del usuario.',
    {}, [], tareasListar);

  herramienta('tareas_agregar',
    'Agrega una tarea a Google Tareas del usuario.',
    { titulo: T('Texto de la tarea') },
    ['titulo'], tareasAgregar);

  herramienta('contactos_buscar',
    'Busca un contacto del usuario por nombre y devuelve su correo y teléfono.',
    { nombre: T('Nombre o parte del nombre') },
    ['nombre'], contactosBuscar);

  herramienta('hojas_leer',
    'Lee filas de una hoja de Google Sheets. Acepta el enlace completo o solo el ID.',
    { hoja: T('Enlace o ID de la hoja de cálculo'), rango: T('Rango, por ejemplo A1:D20. Opcional.') },
    ['hoja'], hojasLeer);

  const DEFINICIONES = HERRAMIENTAS.map(h => h.def);
  const MAPA = {};
  HERRAMIENTAS.forEach(h => { MAPA[h.def.function.name] = h.ejecutar; });

  // ===== PUENTE CON DEEPSEEK =====
  // Se instala después de intencion-plugins.js, así que es el wrapper más externo.
 window.fetch = async function (input, init) {
    const url = typeof input === 'string'
      ? input
      : (input && input.url) || '';

    let ruta = url;

    try {
      ruta = new URL(url, window.location.href).pathname;
    } catch {}

    if (
      (url !== URL_CHAT && ruta !== URL_CHAT) ||
      !init ||
      typeof init.body !== 'string'
    ) {
      return fetchOriginal(input, init);
    }

    let cuerpo;

    try {
      cuerpo = JSON.parse(init.body);
    } catch {
      return fetchOriginal(input, init);
    }

    
// Detectar transferencia de repositorios desde GitHub.
const mensajes = Array.isArray(cuerpo.messages)
  ? cuerpo.messages
  : [];

const ultimoMensaje = mensajes
  .filter(m => m.role === "user")
  .slice(-1)[0];

const textoSolicitud = typeof ultimoMensaje?.content === "string"
  ? ultimoMensaje.content
  : "";

const solicitaZipDrive =
  /\b(?:drive|google\s*drive)\b/i.test(textoSolicitud) &&
  /\b(?:zip|repositorio|proyecto|c[oó]digo|archivos)\b/i.test(textoSolicitud) &&
  /\b(?:sube|subir|manda|mandar|env[ií]a|enviar|guarda|guardar|pasa|pasar|exporta|exportar)\b/i.test(textoSolicitud);

if (Array.isArray(cuerpo.tools) && solicitaZipDrive) {
  cuerpo.tools = cuerpo.tools.filter(t =>
    ![
      "drive_crear_documento",
      "drive_crear_documento_texto",
      "drive_crear_documento_desde_archivo",
      "drive_subir_zip_adjunto"
    ].includes(t.function?.name)
  );

  const herramientaZip = DEFINICIONES.find(d =>
    d.function.name === "drive_subir_repositorio_zip"
  );

  if (herramientaZip) {
    cuerpo.tools.push(herramientaZip);
  }

  cuerpo.messages.unshift({
    role: "system",
    content:
      "El usuario solicita transferir el repositorio a Google Drive como ZIP. " +
      "Utiliza exclusivamente drive_subir_repositorio_zip. " +
      "No leas ni analices el código. " +
      "No envíes código ni contenido de archivos como argumentos. " +
      "La transferencia se realiza directamente desde GitHub."
  });
}
// Bloqueo global de la herramienta antigua.
if (Array.isArray(cuerpo.tools)) {
  cuerpo.tools = cuerpo.tools.filter(
    t => t.function?.name !== 'drive_crear_documento'
  );
}

// Si Google no está conectado, enviar la solicitud ya depurada.
if (!googleConectado()) {

      return fetchOriginal(
        input,
        Object.assign({}, init, {
          body: JSON.stringify(cuerpo)
        })
      );
    }

        const aplica =
      cuerpo.model === MODELO_CHAT &&
      !cuerpo.stream &&
      Array.isArray(cuerpo.messages) &&
      Array.isArray(cuerpo.tools);
    if (!aplica) return fetchOriginal(input, init);




    for (let vuelta = 0; vuelta < 5; vuelta++) {
    let resp = await fetchOriginal(
  input,
  Object.assign({}, init, { body: JSON.stringify(cuerpo) })
);


if (!resp.ok) return resp;
      let data = null;
      try { data = await resp.clone().json(); } catch (e) { return resp; }

      const msg = data?.choices?.[0]?.message;
      const llamadas = msg?.tool_calls || [];
      const sonNuestras = llamadas.some(c => MAPA[c.function?.name]);
      if (!sonNuestras) return resp;

      cuerpo.messages.push({ role: 'assistant', content: msg.content || '', tool_calls: llamadas });

      for (const c of llamadas) {
        const nombre = c.function?.name;
        let resultado;
        if (MAPA[nombre]) {
          try {
            const args = JSON.parse(c.function.arguments || '{}');
            resultado = { ok: true, datos: await MAPA[nombre](args) };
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
      choices: [{ message: { role: 'assistant', content: 'Ya hice demasiados pasos con Google. Dime qué quieres que haga ahora.' } }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  // ===== PANEL DE PLUGINS =====
  const ICONO_PLUG = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>';

  function logo(p) {
    const caja = document.createElement('div');
    caja.className = 'pl-logo';
    const letra = document.createElement('span');
    letra.className = 'pl-letra';
    letra.textContent = p.letra || p.nombre.charAt(0);
    caja.appendChild(letra);
    if (p.icono) {
      const url = CDN_ICONOS + p.icono + '.svg';
      const prueba = new Image();
      prueba.onload = () => {
        const s = document.createElement('span');
        s.className = 'pl-icono';
        s.style.webkitMaskImage = `url("${url}")`;
        s.style.maskImage = `url("${url}")`;
        caja.replaceChildren(s);
      };
      prueba.src = url;
    }
    return caja;
  }

  function estado(p) {
  if (p.grupo === 'google') {
    const activo = servicioSeleccionado(p.id);

    return activo
      ? ['Seleccionado', true]
      : ['Disponible', false];
  }

  if (p.github && localStorage.getItem('aivana_github_token')) {
    return ['Conectado', true];
  }

  return ['Próximamente', false];
}
function mostrarDetalle(p, det) {
  const anterior = document.getElementById('pl-detalle-modal');

  if (anterior) anterior.remove();

  const modal = document.createElement('div');
  modal.id = 'pl-detalle-modal';

  modal.style.cssText = `
    position:fixed;
    inset:0;
    z-index:9999;
    background:rgba(0,0,0,.55);
    display:flex;
    align-items:center;
    justify-content:center;
    padding:16px;
  `;

  const caja = document.createElement('div');

  caja.style.cssText = `
    background:#111;
    color:#fff;
    border-radius:16px;
    max-width:520px;
    width:100%;
    max-height:85vh;
    overflow:auto;
    padding:20px 22px;
    box-shadow:0 12px 40px rgba(0,0,0,.4);
  `;

  caja.innerHTML =
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">' +
      '<h3 style="margin:0;font-size:1.25rem">' + p.nombre + '</h3>' +
      '<button type="button" id="pl-detalle-cerrar" style="background:none;border:0;color:#aaa;font-size:1.4rem;cursor:pointer">✕</button>' +
    '</div>' +
    '<p style="line-height:1.5;margin:0 0 14px">' + det.para + '</p>' +
    '<strong style="display:block;margin-bottom:6px">Qué puedes hacer</strong>' +
    '<ul style="margin:0 0 14px;padding-left:20px;line-height:1.45">' +
      det.funciones.map(function(f) {
        return '<li>' + f + '</li>';
      }).join('') +
    '</ul>' +
    '<p style="line-height:1.5;margin:0;color:#ccc">' + det.mas + '</p>';

  modal.appendChild(caja);
  document.body.appendChild(modal);

  function cerrar() {
    modal.remove();
  }

  modal.addEventListener('click', function(e) {
    if (e.target === modal) cerrar();
  });

  caja.querySelector('#pl-detalle-cerrar')
    .addEventListener('click', cerrar);

  function onEsc(e) {
    if (e.key === 'Escape') {
      cerrar();
      document.removeEventListener('keydown', onEsc);
    }
  }

  document.addEventListener('keydown', onEsc);
}

  function cerrar() {
    modal.remove();
  }

  modal.addEventListener('click', function(e) {
    if (e.target === modal) cerrar();
  });

  const btnCerrar = caja.querySelector('#pl-detalle-cerrar');
  if (btnCerrar) btnCerrar.addEventListener('click', cerrar);

  const btnCon = caja.querySelector('#pl-detalle-conectar');
  if (btnCon) {
    btnCon.addEventListener('click', function() {
      cerrar();
      conectarGoogle();
    });
  }

  function onEsc(e) {
    if (e.key === 'Escape') {
      cerrar();
      document.removeEventListener('keydown', onEsc);
    }
  }
  document.addEventListener('keydown', onEsc);
}
function tarjeta(p) {
  const contenedor = document.createElement('div');
  contenedor.className = 'pl-card-wrap';

  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pl-card' + (p.grande ? ' pl-grande' : '');
  b.style.setProperty('--c', p.color);

  const info = document.createElement('div');
  info.className = 'pl-info';

  const nombre = document.createElement('div');
  nombre.className = 'pl-nombre';
  nombre.textContent = p.nombre;

  const desc = document.createElement('div');
  desc.className = 'pl-desc';
  desc.textContent = p.desc;

  const [texto, activo] = estado(p);

  const pill = document.createElement('span');
  pill.className = 'pl-estado' + (activo ? ' pl-activo' : '');
  pill.textContent = texto;

  info.append(nombre, desc, pill);
  b.append(logo(p), info);

  b.addEventListener('click', function(e) {
    e.preventDefault();
    e.stopPropagation();

    const det = DETALLES[p.nombre];

    if (det) {
      mostrarDetalle(p, det);
      return;
    }

    if (p.grupo === 'google') {
      avisar(
        servicioSeleccionado(p.id)
          ? p.nombre + ' está seleccionado. La autorización real se configurará después.'
          : 'Pulsa el botón + para seleccionar ' + p.nombre + '.'
      );

    } else if (p.github) {
      avisar('GitHub ya funciona desde Proyectos.');

    } else {
      avisar(p.nombre + ' llega en una siguiente etapa.');
    }
  });

  contenedor.appendChild(b);

  // Botón individual de selección para Google Workspace.
  if (p.grupo === 'google') {
    const seleccionado = servicioSeleccionado(p.id);

    const mas = document.createElement('button');
    mas.type = 'button';
    mas.className = 'pl-card-mas';

    mas.classList.toggle('pl-card-mas-activo', seleccionado);

    mas.textContent = seleccionado ? '✓' : '+';

    mas.setAttribute(
      'aria-label',
      seleccionado
        ? 'Quitar selección de ' + p.nombre
        : 'Seleccionar ' + p.nombre
    );

    mas.title = seleccionado
      ? 'Quitar selección'
      : 'Seleccionar solamente ' + p.nombre;

    mas.addEventListener('click', function(e) {
      e.preventDefault();
      e.stopPropagation();

      const activo = alternarServicioSeleccionado(p.id);

      avisar(
        activo
          ? p.nombre + ' seleccionado.'
          : p.nombre + ' eliminado de la selección.'
      );

      pintar();
    });

    contenedor.appendChild(mas);
  }

  return contenedor;
}
function mostrarPanelConexion() {
  const anterior = document.getElementById('pl-panel-conexion');
  if (anterior) anterior.remove();

  const panel = document.createElement('div');
  panel.id = 'pl-panel-conexion';

  const encabezado = document.createElement('div');
  encabezado.className = 'pl-panel-encabezado';

  const logo = document.createElement('img');
  logo.src = 'assets/logo/aivana-logo-128.png';
  logo.alt = 'Aivana';
  logo.className = 'pl-panel-logo';

  const titulo = document.createElement('h2');
  titulo.className = 'pl-panel-titulo';
  titulo.textContent = '¿Quieres que Aivana se conecte a tu Google Workspace?';

  encabezado.append(logo, titulo);
  panel.appendChild(encabezado);

  const recuadro = document.createElement('div');
  recuadro.className = 'pl-panel-recuadro';

  const usuario = document.createElement('div');
  usuario.className = 'pl-panel-icono-usuario';
  usuario.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="8" r="4"></circle>
      <path d="M4 21a8 8 0 0 1 16 0"></path>
    </svg>
  `;

  recuadro.appendChild(usuario);

const serviciosGoogle = [
  { nombre: 'Gmail', icono: 'gmail', color: '#EA4335', posicion: 'gmail' },
  { nombre: 'Google Drive', icono: 'googledrive', color: '#1FA463', posicion: 'drive' },
  { nombre: 'Google Calendar', icono: 'googlecalendar', color: '#4285F4', posicion: 'calendar' },
  { nombre: 'Google Sheets', icono: 'googlesheets', color: '#0F9D58', posicion: 'sheets' },
  { nombre: 'Google Tareas', icono: null, color: '#1A73E8', posicion: 'tasks', letra: 'T' },
  { nombre: 'Google Contactos', icono: null, color: '#F9AB00', posicion: 'contacts', letra: 'C' }
];

serviciosGoogle.forEach(servicio => {
  const elemento = document.createElement('div');
  elemento.className = 'pl-panel-servicio pl-panel-servicio-' + servicio.posicion;
  elemento.setAttribute('aria-label', servicio.nombre);
  elemento.title = servicio.nombre;
  elemento.style.setProperty('--servicio-color', servicio.color);

  if (servicio.icono) {
    const icono = document.createElement('span');
    icono.className = 'pl-panel-servicio-icono';

    const url = CDN_ICONOS + servicio.icono + '.svg';

    icono.style.maskImage = `url("${url}")`;
    icono.style.webkitMaskImage = `url("${url}")`;

    elemento.appendChild(icono);
  } else {
    const letra = document.createElement('span');
    letra.className = 'pl-panel-servicio-letra';
    letra.textContent = servicio.letra;
    elemento.appendChild(letra);
  }

  recuadro.appendChild(elemento);
});
  window.aivanaSupabase.auth.getSession().then(({ data, error }) => {
  if (error) return;

  const metadata = data.session?.user?.user_metadata || {};

  const imagen =
    metadata.avatar_url ||
    metadata.picture ||
    metadata.photo_url ||
    '';

  if (!imagen) return;

  const foto = document.createElement('img');
  foto.src = imagen;
  foto.alt = '';
  foto.referrerPolicy = 'no-referrer';

  foto.addEventListener('error', () => {
    foto.remove();
  }, { once: true });

  usuario.replaceChildren(foto);
});
 panel.appendChild(recuadro);

const botonGoogle = document.createElement('button');
botonGoogle.type = 'button';
botonGoogle.className = 'pl-panel-boton-google';
botonGoogle.textContent = 'Conectar con Google';

botonGoogle.addEventListener('click', async () => {
  if (typeof window.aivanaIniciarConexionGoogle !== 'function') {
    botonGoogle.textContent = 'Conexión no disponible';
    botonGoogle.disabled = true;
    return;
  }

  botonGoogle.disabled = true;
  botonGoogle.textContent = 'Conectando...';

  try {
    await window.aivanaIniciarConexionGoogle();
  } catch (error) {
    botonGoogle.disabled = false;
    botonGoogle.textContent = 'Conectar con Google';

    let aviso = panel.querySelector('.pl-panel-error');

    if (!aviso) {
      aviso = document.createElement('p');
      aviso.className = 'pl-panel-error';
      panel.appendChild(aviso);
    }

    aviso.textContent = error.message || 'No se pudo iniciar la conexión.';
  }
});

panel.appendChild(botonGoogle);
document.body.appendChild(panel);
}
function encabezado(grupo) {
  const div = document.createElement('div');
  div.className = 'pl-seccion';

  const titulo = document.createElement('div');
  titulo.className = 'pl-seccion-titulo';

  titulo.textContent =
    grupo === 'google'
      ? 'Google Workspace'
      : 'Más herramientas';

  div.appendChild(titulo);

  return div;
}

function pintar() {
  const grid = document.getElementById('pl-grid');

  if (!grid) return;

  grid.replaceChildren();

  // Columna izquierda: Google Workspace.
  const columnaGoogle = document.createElement('section');
  columnaGoogle.className = 'pl-columna pl-columna-google';

  // Columna derecha: integraciones futuras.
  const columnaOtras = document.createElement('section');
  columnaOtras.className = 'pl-columna pl-columna-otras';

  columnaGoogle.appendChild(encabezado('google'));
  columnaOtras.appendChild(encabezado('otros'));

  CATALOGO.forEach(p => {
    const elemento = tarjeta(p);

    if (p.grupo === 'google') {
      columnaGoogle.appendChild(elemento);
    } else {
      columnaOtras.appendChild(elemento);
    }
  });

  grid.append(columnaGoogle, columnaOtras);
}

window.AivanaGooglePlugins = {
  render: pintar,
  connect: conectarGoogle,
  disconnect: desconectarGoogle,
  isConnected: googleConectado,

  getSelectedServices: () => leerServiciosSeleccionados(),

  isServiceSelected: (id) => servicioSeleccionado(id)
};
})();

