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
  const r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/search', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.HUBSPOT_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: String(datos.texto || ''),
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
        },
      });
    }
    let resultado;
    if (servicio === 'github') resultado = await github(accion, datos || {});
    else if (servicio === 'slack') resultado = await slack(accion, datos || {});
    else if (servicio === 'hubspot') resultado = await hubspot(accion, datos || {});
    else return json(400, { ok: false, error: 'Servicio no válido' });
    return json(200, { ok: true, resultado });
  } catch (e) {
    return json(500, { ok: false, error: e.message });
  }
};
