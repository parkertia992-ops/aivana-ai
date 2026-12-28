// worker.js
const json = (codigo, datos) =>
  new Response(JSON.stringify(datos), {
    status: codigo,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });

function aBase64(texto) {
  const bytes = new TextEncoder().encode(String(texto || ''));
  let binario = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binario += String.fromCharCode(bytes[i]);
  }
  return btoa(binario);
}

async function esUsuarioPermitido(req, env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new Error('Faltan SUPABASE_URL o SUPABASE_ANON_KEY en Cloudflare');
  }
  const correo = (env.MI_CORREO || '').trim().toLowerCase();
  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;

  const baseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
  const r = await fetch(baseUrl + '/auth/v1/user', {
    headers: { Authorization: auth, apikey: env.SUPABASE_ANON_KEY },
  });
  if (!r.ok) return false;
  const u = await r.json();
  return (u.email || '').trim().toLowerCase() === correo;
}

async function manejarChat(req, env) {
  if (req.method !== 'POST') return json(405, { error: 'Método no permitido' });
  try {
    if (!env.DEEPSEEK_API_KEY) {
      return json(500, { error: { message: 'Falta DEEPSEEK_API_KEY en Cloudflare' } });
    }
    const body = await req.json();
    const endpoint = 'https://' + 'api.' + 'https://deepseek.com';
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + env.DEEPSEEK_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const texto = await r.text();
    return new Response(texto, {
      status: r.status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  } catch (e) {
    return json(500, { error: { message: e.message } });
  }
}

async function manejarGenerarImagen(req, env) {
  if (req.method !== 'POST') return json(405, { error: 'Método no permitido' });
  try {
    if (!env.OPENAI_API_KEY) {
      return json(500, { error: 'Falta OPENAI_API_KEY en Cloudflare' });
    }
    const { prompt } = await req.json();

    if (!prompt || typeof prompt !== 'string') {
      return json(400, { error: 'Falta la descripción de la imagen' });
    }
    if (prompt.length > 2000) {
      return json(400, { error: 'La descripción es demasiado larga' });
    }

    const endpoint = 'https://' + 'api.' + 'https://openai.com';
    const respuesta = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + env.OPENAI_API_KEY,
      },
      body: JSON.stringify({
        model: 'gpt-image-1',
        prompt,
        quality: 'medium',
        size: '1024x1024',
        n: 1,
      }),
    });

    const texto = await respuesta.text();
    let datos;
    try {
      datos = JSON.parse(texto);
    } catch {
      throw new Error('OpenAI devolvió respuesta no JSON: ' + respuesta.status);
    }

    if (!respuesta.ok) {
      return json(respuesta.status, {
        error: datos.error?.message || 'Error generando imagen',
      });
    }

    const imagen = datos.data?.[0]?.b64_json;
    if (!imagen) throw new Error('OpenAI no devolvió una imagen');

    return json(200, { image: imagen });
  } catch (error) {
    return json(500, { error: error.message || 'No se pudo generar la imagen' });
  }
}

async function github(accion, datos, env) {
  const base = 'https://' + 'api.' + 'github.com';
  const h = {
    Authorization: 'Bearer ' + env.GITHUB_TOKEN,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Aivana-Worker',
  };
  if (accion === 'listar_repos') {
    const r = await fetch(base + '/user/repos?per_page=30&sort=updated', { headers: h });
    if (!r.ok) throw new Error('GitHub respondió ' + r.status);
    const lista = await r.json();
    return lista.map(x => ({ nombre: x.full_name, privado: x.private, rama: x.default_branch }));
  }
  if (accion === 'subir_archivo') {
    const rama = datos.rama || 'main';
    const url = base + '/repos/' + datos.repo + '/contents/' + datos.ruta;
    const existente = await fetch(url + '?ref=' + rama, { headers: h });
    let sha;
    if (existente.ok) sha = (await existente.json()).sha;
    const r = await fetch(url, {
      method: 'PUT',
      headers: { ...h, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: datos.mensaje || 'Actualizado desde Aivana',
        content: aBase64(datos.contenido),
        branch: rama,
        ...(sha ? { sha } : {}),
      }),
    });
    if (!r.ok) throw new Error('GitHub no pudo guardar: ' + r.status);
    return 'Archivo guardado en ' + datos.repo + '/' + datos.ruta;
  }
  throw new Error('Acción de GitHub no válida');
}

async function slack(accion, datos, env) {
  if (accion !== 'enviar_mensaje') throw new Error('Acción de Slack no válida');
  const r = await fetch(env.SLACK_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: String(datos.texto || '').slice(0, 3000) }),
  });
  if (!r.ok) throw new Error('Slack respondió ' + r.status);
  return 'Mensaje enviado a Slack';
}

async function hubspot(accion, datos, env) {
  if (accion !== 'buscar_contacto') throw new Error('Acción de HubSpot no válida');
  const consulta = String(datos.consulta || datos.texto || '').trim().slice(0, 100);
  if (!consulta) throw new Error('Falta el texto a buscar');
  const endpoint = 'https://' + 'api.' + 'https://hubapi.com';
  const r = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.HUBSPOT_TOKEN,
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

async function figma(accion, datos, env) {
  if (accion !== 'obtener_archivo') throw new Error('Acción de Figma no válida');
  const entrada = String(datos.archivo || '').trim();
  const coincidencia = entrada.match(/figma\.com\/(?:file|design|proto)\/([A-Za-z0-9]+)/);
  const clave = coincidencia ? coincidencia[1] : entrada;
  if (!clave) throw new Error('Falta el enlace o la clave del archivo de Figma');
  const endpoint = 'https://' + 'api.' + 'https://figma.com' + encodeURIComponent(clave) + '?depth=1';
  const r = await fetch(endpoint, {
    headers: { 'X-Figma-Token': env.FIGMA_TOKEN },
  });
  if (!r.ok) throw new Error('Figma respondió ' + r.status);
  const j = await r.json();
  return { nombre: j.name, ultima_edicion: j.lastModified, miniatura: j.thumbnailUrl || '' };
}

async function zapier(accion, datos, env) {
  if (accion !== 'disparar') throw new Error('Acción de Zapier no válida');
  const r = await fetch(env.ZAPIER_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origen: 'Aivana', texto: String(datos.texto || '').slice(0, 3000) }),
  });
  if (!r.ok) throw new Error('Zapier respondió ' + r.status);
  return 'Zap disparado';
}

async function make(accion, datos, env) {
  if (accion !== 'disparar') throw new Error('Acción de Make no válida');
  const r = await fetch(env.MAKE_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origen: 'Aivana', texto: String(datos.texto || '').slice(0, 3000) }),
  });
  if (!r.ok) throw new Error('Make respondió ' + r.status);
  return 'Escenario de Make disparado';
}

async function manejarConectores(req, env) {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'Método no permitido' });
  try {
    if (!(await esUsuarioPermitido(req, env))) {
      return json(401, { ok: false, error: 'Esta cuenta no tiene conectores' });
    }
    const { servicio, accion, datos } = await req.json();
    if (servicio === 'estado') {
      return json(200, {
        ok: true,
        resultado: {
          github: !!env.GITHUB_TOKEN,
          slack: !!env.SLACK_WEBHOOK_URL,
          hubspot: !!env.HUBSPOT_TOKEN,
          figma: !!env.FIGMA_TOKEN,
          zapier: !!env.ZAPIER_WEBHOOK_URL,
          make: !!env.MAKE_WEBHOOK_URL,
        },
      });
    }
    const d = datos || {};
    let resultado;
    if (servicio === 'github') resultado = await github(accion, d, env);
    else if (servicio === 'slack') resultado = await slack(accion, d, env);
    else if (servicio === 'hubspot') resultado = await hubspot(accion, d, env);
    else if (servicio === 'figma') resultado = await figma(accion, d, env);
    else if (servicio === 'zapier') resultado = await zapier(accion, d, env);
    else if (servicio === 'make') resultado = await make(accion, d, env);
    else return json(400, { ok: false, error: 'Servicio no válido' });
    return json(200, { ok: true, resultado });
  } catch (e) {
    return json(500, { ok: false, error: e.message });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/.netlify/functions/conectores') {
      return manejarConectores(request, env);
    }
    if (url.pathname === '/.netlify/functions/chat') {
      return manejarChat(request, env);
    }
    if (url.pathname === '/.netlify/functions/generar-imagen') {
      return manejarGenerarImagen(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
