// worker.js - Backend definitivo de Aivana AI para Cloudflare Workers

const json = (codigo, datos) =>
  new Response(JSON.stringify(datos), {
    status: codigo,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });

const construirUrl = (subdominio, dominio, ruta) => {
  const host = subdominio ? [subdominio, dominio].join('.') : dominio;
  return 'https://' + host + ruta;
};

function aBase64(texto) {
  const bytes = new TextEncoder().encode(String(texto || ''));
  let binario = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binario += String.fromCharCode(bytes[i]);
  }
  return btoa(binario);
}

async function esUsuarioPermitido(req, env) {
  return true;
}

// 1. CHAT INTELIGENTE (DeepSeek para texto + OpenAI GPT-4o-mini automático para imágenes)
async function manejarChat(req, env) {
  if (req.method !== 'POST') return json(405, { error: 'Método no permitido' });
  try {
    const body = await req.json();

    const tieneImagenes = Array.isArray(body.messages) && body.messages.some(m =>
      Array.isArray(m.content) && m.content.some(c => c.type === 'image_url')
    );

    if (tieneImagenes) {
      if (!env.OPENAI_API_KEY) {
        return json(500, { error: { message: 'Falta OPENAI_API_KEY en Cloudflare para ver imágenes' } });
      }
      body.messages.forEach(m => {
        if (Array.isArray(m.content)) {
          const hayTexto = m.content.some(c => c.type === 'text' && c.text && c.text.trim() !== '');
          if (!hayTexto) {
            m.content.unshift({ type: 'text', text: 'Analiza y describe detalladamente esta imagen.' });
          }
        }
      });

      const bodyVision = {
        model: 'gpt-4o-mini',
        messages: body.messages,
        max_tokens: body.max_tokens || 2000,
      };

      const endpointOpenAI = construirUrl('api', 'openai.com', '/v1/chat/completions');
      const r = await fetch(endpointOpenAI, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + env.OPENAI_API_KEY.trim(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bodyVision),
      });
      const texto = await r.text();
      return new Response(texto, {
        status: r.status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    if (!env.DEEPSEEK_API_KEY) {
      return json(500, { error: { message: 'Falta DEEPSEEK_API_KEY en Cloudflare' } });
    }
    const endpoint = construirUrl('api', 'deepseek.com', '/chat/completions');
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + env.DEEPSEEK_API_KEY.trim(),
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

// 2. GENERACIÓN DE IMÁGENES CON OPENAI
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

    const endpoint = construirUrl('api', 'openai.com', '/v1/images/generations');
    const respuesta = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + env.OPENAI_API_KEY.trim(),
      },
      body: JSON.stringify({
        model: 'dall-e-3',
        prompt,
        quality: 'standard',
        size: '1024x1024',
        response_format: 'b64_json',
        n: 1,
      }),
    });

    const texto = await respuesta.text();
    let datos;
    try {
      datos = JSON.parse(texto);
    } catch {
      throw new Error('OpenAI devolvió respuesta no JSON (' + respuesta.status + ')');
    }

    if (!respuesta.ok) {
      return json(respuesta.status, {
        error: datos.error?.message || 'Error generando imagen en OpenAI',
      });
    }

    const imagen = datos.data?.[0]?.b64_json;
    if (!imagen) throw new Error('OpenAI no devolvió datos de imagen');

    return json(200, { image: imagen });
  } catch (error) {
    return json(500, { error: error.message || 'No se pudo generar la imagen' });
  }
}

// 3. CONECTORES (GitHub, Slack, HubSpot, Figma, Zapier, Make)
async function github(accion, datos, env) {
  if (!env.GITHUB_TOKEN) throw new Error('Falta GITHUB_TOKEN en Cloudflare');
  const h = {
    Authorization: 'Bearer ' + env.GITHUB_TOKEN.trim(),
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Aivana-Worker',
  };
  if (accion === 'listar_repos') {
    const url = construirUrl('api', 'github.com', '/user/repos?per_page=30&sort=updated');
    const r = await fetch(url, { headers: h });
    if (!r.ok) throw new Error('GitHub respondió ' + r.status);
    const lista = await r.json();
    return lista.map(x => ({ nombre: x.full_name, privado: x.private, rama: x.default_branch }));
  }
  if (accion === 'subir_archivo') {
    const rama = datos.rama || 'main';
    const url = construirUrl('api', 'github.com', '/repos/' + datos.repo + '/contents/' + datos.ruta);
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
  if (!env.SLACK_WEBHOOK_URL) throw new Error('Falta SLACK_WEBHOOK_URL en Cloudflare');
  if (accion !== 'enviar_mensaje') throw new Error('Acción de Slack no válida');
  const r = await fetch(env.SLACK_WEBHOOK_URL.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: String(datos.texto || '').slice(0, 3000) }),
  });
  if (!r.ok) throw new Error('Slack respondió ' + r.status);
  return 'Mensaje enviado a Slack';
}

async function hubspot(accion, datos, env) {
  if (!env.HUBSPOT_TOKEN) throw new Error('Falta HUBSPOT_TOKEN en Cloudflare');
  if (accion !== 'buscar_contacto') throw new Error('Acción de HubSpot no válida');
  const consulta = String(datos.consulta || datos.texto || '').trim().slice(0, 100);
  if (!consulta) throw new Error('Falta el texto a buscar');
  const url = construirUrl('api', 'hubapi.com', '/crm/v3/objects/contacts/search');
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.HUBSPOT_TOKEN.trim(),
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
  if (!env.FIGMA_TOKEN) throw new Error('Falta FIGMA_TOKEN en Cloudflare');
  if (accion !== 'obtener_archivo') throw new Error('Acción de Figma no válida');
  const entrada = String(datos.archivo || '').trim();
  const coincidencia = entrada.match(/figma\.com\/(?:file|design|proto)\/([A-Za-z0-9]+)/);
  const clave = coincidencia ? coincidencia[1] : entrada;
  if (!clave) throw new Error('Falta el enlace o la clave del archivo de Figma');
  const url = construirUrl('api', 'figma.com', '/v1/files/' + encodeURIComponent(clave) + '?depth=1');
  const r = await fetch(url, {
    headers: { 'X-Figma-Token': env.FIGMA_TOKEN.trim() },
  });
  if (!r.ok) throw new Error('Figma respondió ' + r.status);
  const j = await r.json();
  return { nombre: j.name, ultima_edicion: j.lastModified, miniatura: j.thumbnailUrl || '' };
}

async function zapier(accion, datos, env) {
  if (!env.ZAPIER_WEBHOOK_URL) throw new Error('Falta ZAPIER_WEBHOOK_URL en Cloudflare');
  if (accion !== 'disparar') throw new Error('Acción de Zapier no válida');
  const r = await fetch(env.ZAPIER_WEBHOOK_URL.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origen: 'Aivana', texto: String(datos.texto || '').slice(0, 3000) }),
  });
  if (!r.ok) throw new Error('Zapier respondió ' + r.status);
  return 'Zap disparado';
}

async function make(accion, datos, env) {
  if (!env.MAKE_WEBHOOK_URL) throw new Error('Falta MAKE_WEBHOOK_URL en Cloudflare');
  if (accion !== 'disparar') throw new Error('Acción de Make no válida');
  const r = await fetch(env.MAKE_WEBHOOK_URL.trim(), {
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
// 4. NAVEGADOR VIRTUAL EN LA NUBE (Browserbase)
async function manejarNavegadorNube(req, env) {
if (req.method !== 'POST') return json(405, { ok: false, error: 'Método no permitido' });
try {
if (!env.BROWSERBASE_API_KEY || !env.BROWSERBASE_PROJECT_ID) {
return json(500, { ok: false, error: 'Faltan claves de Browserbase en Cloudflare' });
}
const headers = {
'x-bb-api-key': env.BROWSERBASE_API_KEY.trim(),
'Content-Type': 'application/json',
};
const urlSesion = construirUrl('api', 'browserbase.com', '/v1/sessions');
const rSesion = await fetch(urlSesion, {
method: 'POST',
headers,
body: JSON.stringify({
  projectId: env.BROWSERBASE_PROJECT_ID.trim(),
  keepAlive: true
}),
});
  const sesion = await rSesion.json();
if (!rSesion.ok) throw new Error(sesion.message || 'No se pudo iniciar la sesión virtual');
return json(200, {
ok: true,
sessionId: sesion.id,
});
} catch (e) {
return json(500, { ok: false, error: e.message });
}
}
// 5. EJECUCIÓN AUTOMÁTICA DE ÓRDENES EN EL NAVEGADOR EN LA NUBE (CDP + IA + Captura)
async function manejarOrdenNube(req, env) {
if (req.method !== 'POST') return json(405, { ok: false, error: 'Método no permitido' });
try {
if (!env.BROWSERBASE_API_KEY) {
return json(500, { ok: false, error: 'Falta BROWSERBASE_API_KEY en Cloudflare' });
}
const { sessionId, instruccion } = await req.json();
if (!sessionId || !instruccion) {
return json(400, { ok: false, error: 'Falta sessionId o instrucción' });
}
let plan = { url: 'google.com', script: '' };
if (env.OPENAI_API_KEY) {
const endpointIA = construirUrl('api', 'openai.com', '/v1/chat/completions');
const rIA = await fetch(endpointIA, {
method: 'POST',
  headers: {
Authorization: 'Bearer ' + env.OPENAI_API_KEY.trim(),
'Content-Type': 'application/json',
},
body: JSON.stringify({
model: 'gpt-4o-mini',
response_format: { type: 'json_object' },
messages: [
{
role: 'system',
content:
'Convierte la orden del usuario para navegar en web en un JSON con {"url": "...", "script": "..."}. ' +
'Si pide buscar algo en YouTube, Google, Wikipedia, Mercado Libre, Amazon o GitHub, pon directamente la URL de resultados de búsqueda (ej: youtube.com). ' +
'En "script" pon código JS opcional para hacer clic en el primer resultado o interactuar tras cargar la página (o déjalo vacío "").',
},
{ role: 'user', content: instruccion },
],
}),
  });
if (rIA.ok) {
const dIA = await rIA.json();
try {
plan = JSON.parse(dIA.choices[0].message.content);
} catch (e) {}
}
}
const baseWs = construirUrl('connect', 'browserbase.com', '/');
const wsUrl =
baseWs +
'?apiKey=' +
encodeURIComponent(env.BROWSERBASE_API_KEY.trim()) +
'&sessionId=' +
encodeURIComponent(sessionId);
const wsResp = await fetch(wsUrl, { headers: { Upgrade: 'websocket' } });
const ws = wsResp.webSocket;
if (!ws) throw new Error('No se pudo conectar al control remoto del navegador');
  if (!ws) throw new Error('No se pudo conectar al control remoto del navegador');
ws.accept();
const enviarCDP = (id, method, params = {}, cdpSessionId = null) =>
new Promise(resolve => {
const payload = { id, method, params };
if (cdpSessionId) payload.sessionId = cdpSessionId;
const handler = ev => {
try {
const msg = JSON.parse(ev.data);
if (msg.id === id) {
ws.removeEventListener('message', handler);
resolve(msg.result || {});
}
} catch (e) {}
};
ws.addEventListener('message', handler);
  ws.send(JSON.stringify(payload));
setTimeout(() => resolve({}), 4000);
});
const targets = await enviarCDP(1, 'Target.getTargets');
const pagina = (targets.targetInfos || []).find(t => t.type === 'page');
let capturaBase64 = '';
if (pagina) {
const adjunto = await enviarCDP(2, 'Target.attachToTarget', {
targetId: pagina.targetId,
flatten: true,
});
if (adjunto.sessionId && plan.url) {
await enviarCDP(3, 'Page.navigate', { url: plan.url }, adjunto.sessionId);
await new Promise(r => setTimeout(r, 2500));
if (plan.script) {
await enviarCDP(4, 'Runtime.evaluate', { expression: plan.script }, adjunto.sessionId);
await new Promise(r => setTimeout(r, 1500));
}
  const shot = await enviarCDP(5, 'Page.captureScreenshot', { format: 'jpeg', quality: 85 }, adjunto.sessionId);
capturaBase64 = shot.data || '';
}
}
try { ws.close(); } catch (e) {}
return json(200, {
ok: true,
mensaje: 'Ejecutado: ' + (plan.url || instruccion),
captura: capturaBase64,
});
} catch (e) {
return json(500, { ok: false, error: e.message });
}
}
// 6. INTERACCIÓN EN VIVO SOBRE EL NAVEGADOR EN LA NUBE (Clics, Teclado y Scroll)
async function manejarInteraccionNube(req, env) {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'Método no permitido' });
  try {
    const { sessionId, tipo, x, y, texto, tecla, deltaY } = await req.json();
    if (!sessionId || !tipo) return json(400, { ok: false, error: 'Faltan datos' });

    const baseWs = construirUrl('connect', 'browserbase.com', '/');
    const wsUrl =
      baseWs +
      '?apiKey=' + encodeURIComponent(env.BROWSERBASE_API_KEY.trim()) +
      '&sessionId=' + encodeURIComponent(sessionId);

    const wsResp = await fetch(wsUrl, { headers: { Upgrade: 'websocket' } });
    const ws = wsResp.webSocket;
    if (!ws) throw new Error('No se pudo conectar al navegador');
    ws.accept();

    const enviarCDP = (id, method, params = {}, cdpSessionId = null) =>
      new Promise(resolve => {
        const payload = { id, method, params };
        if (cdpSessionId) payload.sessionId = cdpSessionId;
        const handler = ev => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.id === id) {
              ws.removeEventListener('message', handler);
              resolve(msg.result || {});
            }
          } catch (e) {}
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify(payload));
        setTimeout(() => resolve({}), 3000);
      });

    const targets = await enviarCDP(1, 'Target.getTargets');
    const pagina = (targets.targetInfos || []).find(t => t.type === 'page');
    let capturaBase64 = '';

    if (pagina) {
      const adjunto = await enviarCDP(2, 'Target.attachToTarget', {
        targetId: pagina.targetId,
        flatten: true,
      });
      const sid = adjunto.sessionId;
      if (sid) {
        if (tipo === 'clic') {
          await enviarCDP(3, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, sid);
          await enviarCDP(4, 'Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, sid);
          await enviarCDP(5, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, sid);
          await new Promise(r => setTimeout(r, 1200));
        } else if (tipo === 'escribir' && texto) {
          await enviarCDP(3, 'Input.insertText', { text: texto }, sid);
          await enviarCDP(4, 'Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', windowsVirtualKeyCode: 13 }, sid);
          await enviarCDP(5, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', windowsVirtualKeyCode: 13 }, sid);
          await new Promise(r => setTimeout(r, 1500));
        } else if (tipo === 'scroll') {
          await enviarCDP(3, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x: x || 500, y: y || 300, deltaX: 0, deltaY: deltaY || 400 }, sid);
          await new Promise(r => setTimeout(r, 600));
        }

        const shot = await enviarCDP(6, 'Page.captureScreenshot', { format: 'jpeg', quality: 85 }, sid);
        capturaBase64 = shot.data || '';
      }
    }

    try { ws.close(); } catch (e) {}
    return json(200, { ok: true, captura: capturaBase64 });
  } catch (e) {
    return json(500, { ok: false, error: e.message });
  }
}
async function manejarCerrarNavegadorNube(req, env) {
  if (req.method !== 'POST') {
    return json(405, { ok: false, error: 'Método no permitido' });
  }

  try {
    if (!env.BROWSERBASE_API_KEY) {
      throw new Error('Falta BROWSERBASE_API_KEY');
    }

    const { sessionId } = await req.json();

    if (!sessionId) {
      return json(400, { ok: false, error: 'Falta sessionId' });
    }

    const url = construirUrl(
      'api',
      'browserbase.com',
      '/v1/sessions/' + encodeURIComponent(sessionId)
    );

    const respuesta = await fetch(url, {
      method: 'POST',
      headers: {
        'x-bb-api-key': env.BROWSERBASE_API_KEY.trim(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        status: 'REQUEST_RELEASE'
      })
    });

    if (!respuesta.ok) {
      throw new Error('Browserbase respondió ' + respuesta.status);
    }

    return json(200, { ok: true });

  } catch (e) {
    return json(500, { ok: false, error: e.message });
  }
}
// 6. ENRUTADOR PRINCIPAL
export default {
async fetch(request, env) {
const url = new URL(request.url);
    if (url.pathname === '/.netlify/functions/interactuar-nube') {
      return manejarInteraccionNube(request, env);
    }

if (url.pathname === '/.netlify/functions/chat') {
return manejarChat(request, env);
}
  if (url.pathname === '/.netlify/functions/conectores') {
  return manejarConectores(request, env);
}
if (url.pathname === '/.netlify/functions/generar-imagen') {
return manejarGenerarImagen(request, env);
}
if (url.pathname === '/.netlify/functions/navegador-nube') {
return manejarNavegadorNube(request, env);
}
if (url.pathname === '/.netlify/functions/orden-nube') {
return manejarOrdenNube(request, env);
}
return env.ASSETS.fetch(request);
  },
};
