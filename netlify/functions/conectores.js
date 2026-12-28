// netlify/functions/conectores.js
const CORREO = (process.env.MI_CORREO || '').toLowerCase();
async function esUsuarioPermitido(req) {
  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  const r = await fetch(process.env.SUPABASE_URL + '/auth/v1/user', {
    headers: { Authorization: auth, apikey: process.env.SUPABASE_ANON_KEY },
  });
  if (!r.ok) return false;
  const u = await r.json();
  return (u.email || '').toLowerCase() === CORREO;
}
const json = (codigo, datos) =>
  new Response(JSON.stringify(datos), {
    status: codigo,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
async function github(accion, datos) {
  const h = {
    Authorization: 'Bearer ' + process.env.GITHUB_TOKEN,
    Accept: 'application/vnd.github+json',
  };
  if (accion === 'listar_repos') {
    const r = await fetch('https://api.github.com/user/repos?per_page=30&sort=updated', { headers: h });
    if (!r.ok) throw new Error('GitHub respondió ' + r.status);
    const lista = await r.json();
    return lista.map(x => ({ nombre: x.full_name, privado: x.private, rama: x.default_branch }));
  }
  if (accion === 'subir_archivo') {
    // datos: { repo: "usuario/repo", ruta: "carpeta/archivo.txt", contenido: "texto", mensaje, rama }
    const rama = datos.rama || 'main';
    const url = 'https://api.github.com/repos/' + datos.repo + '/contents/' + datos.ruta;
    const existente = await fetch(url + '?ref=' + rama, { headers: h });
    let sha;
    if (existente.ok) sha = (await existente.json()).sha;
    const r = await fetch(url, {
      method: 'PUT',
      headers: { ...h, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: datos.mensaje || 'Actualizado desde Aivana',
        content: Buffer.from(String(datos.contenido || ''), 'utf-8').toString('base64'),
        branch: rama,
        ...(sha ? { sha } : {}),
      }),
    });
    if (!r.ok) throw new Error('GitHub no pudo guardar: ' + r.status);
    return 'Archivo guardado en ' + datos.repo + '/' + datos.ruta;
  }
  throw new Error('Acción de GitHub no válida');
}
async function slack(accion, datos) {
  if (accion !== 'enviar_mensaje') throw new Error('Acción de Slack no válida');
  const r = await fetch(process.env.SLACK_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: String(datos.texto || '').slice(0, 3000) }),
  });
  if (!r.ok) throw new Error('Slack respondió ' + r.status);
  return 'Mensaje enviado a Slack';
}
async function hubspot(accion, datos) {
  if (accion !== 'buscar_contacto') throw new Error('Acción de HubSpot no válida');
  const consulta = String(datos.consulta || datos.texto || '').trim().slice(0, 100);
  if (!consulta) throw new Error('Falta el texto a buscar');
  const r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/search', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.HUBSPOT_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: consulta,
      properties: ['firstname', 'lastname', 'email', 'phone'],
      limit: 5,
    }),
  });
  if (!r.ok) throw new Error('HubSpot respondió ' + r.status);
  const j = await r.json();
  return (j.results || []).map(c => ({
    nombre: [c.properties.firstname, c.properties.lastname].filter(Boolean).join(' '),
    email: c.properties.email,
    telefono: c.properties.phone,
  }));
}
async function figma(accion, datos) {
  if (accion !== 'obtener_archivo') throw new Error('Acción de Figma no válida');
  // Acepta el enlace completo de Figma o solo la clave del archivo
  const entrada = String(datos.archivo || '').trim();
  const coincidencia = entrada.match(/figma\.com\/(?:file|design|proto)\/([A-Za-z0-9]+)/);
  const clave = coincidencia ? coincidencia[1] : entrada;
  if (!clave) throw new Error('Falta el enlace o la clave del archivo de Figma');
  const r = await fetch('https://api.figma.com/v1/files/' + encodeURIComponent(clave) + '?depth=1', {
    headers: { 'X-Figma-Token': process.env.FIGMA_TOKEN },
  });
  if (!r.ok) throw new Error('Figma respondió ' + r.status);
  const j = await r.json();
  return { nombre: j.name, ultima_edicion: j.lastModified, miniatura: j.thumbnailUrl || '' };
}
async function zapier(accion, datos) {
  if (accion !== 'disparar') throw new Error('Acción de Zapier no válida');
  const r = await fetch(process.env.ZAPIER_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origen: 'Aivana', texto: String(datos.texto || '').slice(0, 3000) }),
  });
  if (!r.ok) throw new Error('Zapier respondió ' + r.status);
  return 'Zap disparado';
}
async function make(accion, datos) {
  if (accion !== 'disparar') throw new Error('Acción de Make no válida');
  const r = await fetch(process.env.MAKE_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origen: 'Aivana', texto: String(datos.texto || '').slice(0, 3000) }),
  });
  if (!r.ok) throw new Error('Make respondió ' + r.status);
  return 'Escenario de Make disparado';
}
export default async (req) => {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'Método no permitido' });
  if (!(await esUsuarioPermitido(req))) return json(401, { ok: false, error: 'Esta cuenta no tiene conectores' });
  try {
    const { servicio, accion, datos } = await req.json();
    if (servicio === 'estado') {
      return json(200, {
        ok: true,
        resultado: {
          github: !!process.env.GITHUB_TOKEN,
          slack: !!process.env.SLACK_WEBHOOK_URL,
          hubspot: !!process.env.HUBSPOT_TOKEN,
          figma: !!process.env.FIGMA_TOKEN,
          zapier: !!process.env.ZAPIER_WEBHOOK_URL,
          make: !!process.env.MAKE_WEBHOOK_URL,
        },
      });
    }
    const d = datos || {};
    let resultado;
    if (servicio === 'github') resultado = await github(accion, d);
    else if (servicio === 'slack') resultado = await slack(accion, d);
    else if (servicio === 'hubspot') resultado = await hubspot(accion, d);
    else if (servicio === 'figma') resultado = await figma(accion, d);
    else if (servicio === 'zapier') resultado = await zapier(accion, d);
    else if (servicio === 'make') resultado = await make(accion, d);
    else return json(400, { ok: false, error: 'Servicio no válido' });
    return json(200, { ok: true, resultado });
  } catch (e) {
    return json(500, { ok: false, error: e.message });
  }
};
