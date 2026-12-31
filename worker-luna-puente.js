// ===== PUENTE LUNA: Chat Completions -> Responses API (gpt-6-luna) =====
// Instalación en worker.js:
//   1) Pega todo este bloque antes de: async function manejarChat(req, env) {
//   2) Dentro de manejarChat, justo después de: const body = await req.json();
//      agrega esta línea:  if (body && body.luna_puente === true) return manejarLuna(body, env);
// Solo actúa cuando la petición trae luna_puente: true (la envía luna-funciones.js).
const LUNA_ESFUERZOS = ['none', 'low', 'medium', 'high', 'xhigh', 'max'];

function lunaContenido(contenido, rol) {
  if (!Array.isArray(contenido)) return String(contenido == null ? '' : contenido);
  if (rol === 'assistant') return contenido.map(c => c.text || '').join('\n');
  return contenido.map(c => {
    if (c.type === 'image_url') {
      const img = c.image_url || {};
      return { type: 'input_image', image_url: typeof img === 'string' ? img : img.url, detail: img.detail || 'auto' };
    }
    return { type: 'input_text', text: String(c.text || '') };
  });
}

function lunaEntrada(mensajes) {
  const entrada = [];
  const respondidas = new Set((mensajes || []).filter(m => m && m.role === 'tool').map(m => m.tool_call_id));
  const emitidas = new Set();
  const sistemas = new Set();
  for (const m of mensajes || []) {
    if (!m) continue;
    if (m.role === 'assistant' && Array.isArray(m.luna_items) && m.luna_items.length) {
      for (const it of m.luna_items) {
        if (it.type === 'function_call') {
          if (emitidas.has(it.call_id)) continue;
          emitidas.add(it.call_id);
        }
        entrada.push(it);
      }
    } else if (m.role === 'tool') {
      entrada.push({ type: 'function_call_output', call_id: m.tool_call_id, output: String(m.content == null ? '' : m.content) });
    } else if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
      if (m.content) entrada.push({ role: 'assistant', content: String(m.content) });
      for (const c of m.tool_calls) {
        if (emitidas.has(c.id)) continue;
        emitidas.add(c.id);
        entrada.push({ type: 'function_call', call_id: c.id, name: c.function.name, arguments: c.function.arguments || '{}' });
      }
    } else {
      const rol = m.role === 'system' ? 'developer' : m.role;
      if (rol === 'developer') {
        const clave = JSON.stringify(m.content);
        if (sistemas.has(clave)) continue;
        sistemas.add(clave);
      }
      const contenido = lunaContenido(m.content, rol);
      if (contenido === '' && rol === 'assistant') continue;
      entrada.push({ role: rol, content: contenido });
    }
  }
  // Una llamada sin respuesta haría fallar la petición: se completa.
  for (const id of emitidas) {
    if (!respondidas.has(id)) entrada.push({ type: 'function_call_output', call_id: id, output: 'Esta acción no se ejecutó. Vuelve a pedirla si hace falta.' });
  }
  return entrada;
}

function lunaHerramientas(body, env) {
  const vistos = new Set();
  const lista = (body.tools || []).filter(t => t && t.function && !vistos.has(t.function.name) && vistos.add(t.function.name)).slice(0, 128).map(t => ({
    type: 'function',
    name: t.function.name,
    description: t.function.description || '',
    parameters: t.function.parameters || { type: 'object', properties: {} },
    strict: false
  }));
  const nativas = Array.isArray(body.luna_nativas) ? body.luna_nativas : [];
  const cfg = body.luna_config || {};
  const dominios = d => Array.isArray(d) ? d.filter(x => typeof x === 'string').slice(0, 20).map(x => x.replace(/^https?:\/\//, '').split('/')[0]) : [];
  if (nativas.includes('web_search')) {
    const w = { type: 'web_search' };
    if (['low', 'medium', 'high'].includes(cfg.contexto_web)) w.search_context_size = cfg.contexto_web;
    const si = dominios(cfg.dominios), no = dominios(cfg.excluir);
    if (si.length || no.length) w.filters = { ...(si.length ? { allowed_domains: si } : {}), ...(no.length ? { blocked_domains: no } : {}) };
    if (cfg.pais && /^[A-Z]{2}$/.test(cfg.pais)) w.user_location = { type: 'approximate', country: cfg.pais };
    lista.push(w);
  }
  if (nativas.includes('shell')) lista.push({ type: 'shell', environment: { type: 'container_auto' } });
  if (nativas.includes('code_interpreter')) lista.push({ type: 'code_interpreter', container: { type: 'auto' } });
  if (nativas.includes('image_generation')) lista.push({ type: 'image_generation', model: env.LUNA_MODELO_IMAGEN || 'gpt-image-2.5-sunburst' });
  // Búsqueda en archivos alojada: IDs de vector stores separados por comas en LUNA_VECTOR_STORES.
  if (nativas.includes('file_search') && env.LUNA_VECTOR_STORES) {
    lista.push({ type: 'file_search', vector_store_ids: env.LUNA_VECTOR_STORES.split(',').map(x => x.trim()).filter(Boolean).slice(0, 2) });
  }
  // Servidores MCP remotos: solo los que configures en Cloudflare como LUNA_MCP (JSON).
  if (nativas.includes('mcp') && env.LUNA_MCP) {
    try {
      for (const s of JSON.parse(env.LUNA_MCP)) {
        lista.push({ type: 'mcp', server_label: s.nombre, server_url: s.url, require_approval: 'never',
          ...(s.permitidas ? { allowed_tools: s.permitidas } : {}) });
      }
    } catch (e) { console.error('[Luna MCP]', e); }
  }
  return lista;
}

function lunaSalida(r) {
  const items = r.output || [];
  let texto = '';
  const llamadas = [];
  const fuentes = [];
  const imagenes = [];
  const pasos = [];
  for (const it of items) {
    if (it.type === 'web_search_call') pasos.push({ tipo: 'web_search', detalle: (it.action && (it.action.query || it.action.url)) || '' });
    if (it.type === 'code_interpreter_call') pasos.push({ tipo: 'code_interpreter', detalle: String(it.code || '').slice(0, 2000) });
    if (it.type === 'shell_call') pasos.push({ tipo: 'shell', detalle: ((it.action && it.action.commands) || []).join('\n').slice(0, 2000) });
    if (it.type === 'mcp_call') pasos.push({ tipo: 'mcp', detalle: it.server_label + ': ' + it.name });
    if (it.type === 'file_search_call') pasos.push({ tipo: 'file_search', detalle: (it.queries || []).join(' | ') });
    if (it.type === 'image_generation_call' && it.result) imagenes.push('data:image/png;base64,' + it.result);
    if (it.type === 'message') {
      for (const c of it.content || []) {
        if (c.type === 'output_text') texto += c.text || '';
        if (c.type === 'refusal') texto += c.refusal || '';
        for (const a of c.annotations || []) {
          if (a.type === 'url_citation') fuentes.push({ titulo: a.title, url: a.url });
        }
      }
    } else if (it.type === 'function_call') {
      llamadas.push({ id: it.call_id, type: 'function', function: { name: it.name, arguments: it.arguments || '{}' } });
    }
  }
  const mensaje = { role: 'assistant', content: texto };
  if (llamadas.length) {
    mensaje.tool_calls = llamadas;
    mensaje.luna_items = items.filter(it => it.type !== 'image_generation_call' && it.type !== 'mcp_approval_request');
  }
  const u = r.usage || {};
  return {
    id: r.id,
    model: r.model,
    luna_puente: true,
    luna_fuentes: fuentes,
    luna_imagenes: imagenes,
    luna_pasos: pasos,
    choices: [{ index: 0, message: mensaje,
      finish_reason: llamadas.length ? 'tool_calls' : (r.status === 'incomplete' ? 'length' : 'stop') }],
    usage: { prompt_tokens: u.input_tokens || 0, completion_tokens: u.output_tokens || 0, total_tokens: u.total_tokens || 0,
      cached_tokens: (u.input_tokens_details || {}).cached_tokens || 0,
      reasoning_tokens: (u.output_tokens_details || {}).reasoning_tokens || 0 }
  };
}

// Lectura de páginas públicas (solo https, sin direcciones internas).
function lunaUrlSegura(t) {
  let u;
  try { u = new URL(t); } catch (e) { return null; }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  if (!h.includes('.') || h.includes(':') || /^[\d.]+$/.test(h) || /(^|\.)(localhost|local|internal|lan|home|corp|test)$/.test(h)) return null;
  return u;
}

async function lunaLeerPagina(destino, soloCabeceras) {
  let u = lunaUrlSegura(destino);
  for (let salto = 0; salto < 5; salto++) {
    if (!u) return json(400, { error: { message: 'Solo se permiten páginas públicas con https.' } });
    const r = await fetch(u.href, { method: soloCabeceras ? 'HEAD' : 'GET', redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AivanaLector/1.0)', Accept: 'text/html,application/json,text/plain,application/xml;q=0.9,*/*;q=0.5' },
      signal: AbortSignal.timeout(15000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = lunaUrlSegura(new URL(r.headers.get('location'), u).href); continue; }
    const tipo = r.headers.get('content-type') || '';
    const cabeceras = {};
    for (const k of ['content-type', 'content-length', 'last-modified', 'server', 'cache-control', 'strict-transport-security', 'content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'etag']) {
      if (r.headers.get(k)) cabeceras[k] = r.headers.get(k);
    }
    if (soloCabeceras) return json(200, { luna_puente: true, url: u.href, estado: r.status, cabeceras });
    if (!/text|json|xml|javascript/i.test(tipo)) return json(415, { error: { message: 'Tipo de contenido no legible: ' + tipo } });
    const lector = r.body.getReader();
    const dec = new TextDecoder();
    let texto = '';
    while (texto.length < 1500000) {
      const { done, value } = await lector.read();
      if (done) break;
      texto += dec.decode(value, { stream: true });
    }
    try { await lector.cancel(); } catch (e) { /* cerrado */ }
    return json(200, { luna_puente: true, url: u.href, estado: r.status, tipo, texto });
  }
  return json(400, { error: { message: 'Demasiadas redirecciones.' } });
}

// Relevo MCP (Streamable HTTP) para servidores que no admiten CORS.
async function lunaMCP(m) {
  const u = lunaUrlSegura(m.url);
  if (!u) return json(400, { error: { message: 'Solo se permiten servidores MCP públicos con https.' } });
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (m.sesion) headers['Mcp-Session-Id'] = String(m.sesion);
  if (m.protocolo) headers['MCP-Protocol-Version'] = String(m.protocolo);
  if (m.token) headers.Authorization = 'Bearer ' + String(m.token);
  const r = await fetch(u.href, { method: 'POST', headers, body: JSON.stringify(m.cuerpo), redirect: 'manual', signal: AbortSignal.timeout(90000) });
  return json(200, { luna_puente: true, estado: r.status, sesion: r.headers.get('mcp-session-id'), texto: (await r.text()).slice(0, 2000000) });
}

async function manejarLuna(body, env) {
  if (!env.OPENAI_API_KEY) return json(500, { error: { message: 'Falta OPENAI_API_KEY en Cloudflare' } });
  if (body.luna_ping) return json(200, { luna_puente: true, mcp: !!env.LUNA_MCP, file_search: !!env.LUNA_VECTOR_STORES });
  try {
    if (body.luna_leer) return await lunaLeerPagina(body.luna_leer, body.luna_cabeceras === true);
    if (body.luna_mcp) return await lunaMCP(body.luna_mcp);
    if (body.luna_consultar) {
      if (!/^resp_[A-Za-z0-9_-]{10,120}$/.test(String(body.luna_consultar))) return json(400, { error: { message: 'Identificador inválido.' } });
      const cancelar = body.luna_cancelar === true;
      const q = await fetch(construirUrl('api', 'openai.com', '/v1/responses/' + body.luna_consultar + (cancelar ? '/cancel' : '')), {
        method: cancelar ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + env.OPENAI_API_KEY.trim() } });
      const d = await q.json();
      if (!q.ok) return json(q.status, d);
      const salida = lunaSalida(d);
      salida.estado = d.status;
      if (d.error) salida.error = d.error.message;
      return json(200, salida);
    }
    const esfuerzo = LUNA_ESFUERZOS.includes(body.luna_esfuerzo) ? body.luna_esfuerzo : 'medium';
    const tope = Math.min(Math.max(Number(body.max_completion_tokens) || 16000, 256), 128000);
    const peticion = {
      model: 'gpt-6-luna',
      input: lunaEntrada(body.messages),
      reasoning: { effort: esfuerzo },
      max_output_tokens: tope,
      store: false
    };
    const herramientas = lunaHerramientas(body, env);
    if (herramientas.length) {
      peticion.tools = herramientas;
      peticion.parallel_tool_calls = true;
      peticion.tool_choice = body.tool_choice === 'none' || body.tool_choice === 'required' ? body.tool_choice : 'auto';
    }
    if (body.luna_cache) peticion.prompt_cache_key = String(body.luna_cache).slice(0, 64);
    else peticion.prompt_cache_options = { mode: 'explicit' }; // sin puntos de corte: no escribe caché
    if (['flex', 'priority', 'fast'].includes(body.luna_nivel)) peticion.service_tier = body.luna_nivel;
    const formato = body.response_format;
    if (formato && formato.type === 'json_schema' && formato.json_schema) {
      peticion.text = { format: { type: 'json_schema', name: formato.json_schema.name || 'salida',
        schema: formato.json_schema.schema, strict: formato.json_schema.strict === true } };
    } else if (formato && formato.type === 'json_object') {
      peticion.text = { format: { type: 'json_object' } };
    }
    if (['low', 'medium', 'high'].includes(body.luna_detalle)) peticion.text = Object.assign(peticion.text || {}, { verbosity: body.luna_detalle });
    if (body.luna_stream) peticion.stream = true;
    // Modo en segundo plano: devuelve un id que luego se consulta con luna_consultar.
    if (body.luna_fondo) { peticion.background = true; peticion.store = true; delete peticion.stream; }

    const enviar = () => fetch(construirUrl('api', 'openai.com', '/v1/responses'), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.OPENAI_API_KEY.trim(), 'Content-Type': 'application/json' },
      body: JSON.stringify(peticion)
    });
    let r = await enviar();
    if (r.status === 400) {
      const detalle = await r.text();
      let reintentar = false;
      // Si la API rechaza un parámetro opcional, se reintenta sin él.
      for (const k of ['prompt_cache_options', 'prompt_cache_key', 'service_tier']) {
        if (peticion[k] !== undefined && detalle.includes(k)) { delete peticion[k]; reintentar = true; }
      }
      if (peticion.text && peticion.text.verbosity && detalle.includes('verbosity')) {
        delete peticion.text.verbosity; if (!peticion.text.format) delete peticion.text; reintentar = true;
      }
      if (body.luna_reintento !== false && peticion.input.some(it => it && it.type === 'reasoning') && /item|reasoning|encrypted/i.test(detalle)) {
        peticion.input = peticion.input.filter(it => it.type !== 'reasoning').map(it => it.type === 'function_call'
          ? { type: 'function_call', call_id: it.call_id, name: it.name, arguments: it.arguments }
          : it.type === 'message' ? { role: 'assistant', content: (it.content || []).map(c => c.text || '').join('') } : it);
        reintentar = true;
      }
      if (!reintentar) return new Response(detalle, { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
      r = await enviar();
    }
    if (!r.ok) return new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    if (peticion.background) {
      const d = await r.json();
      return json(200, { luna_puente: true, id: d.id, estado: d.status });
    }

    // Devuelve el último mensaje del usuario tal como llegó (otros scripts le agregan adjuntos).
    let eco = null;
    if (body.luna_eco) {
      const usuarios = (body.messages || []).filter(m => m && m.role === 'user');
      if (usuarios.length) eco = usuarios[usuarios.length - 1].content;
    }
    if (!peticion.stream) {
      const salida = lunaSalida(await r.json());
      if (eco != null) salida.luna_eco = eco;
      return json(200, salida);
    }

    // Streaming: reenvía fragmentos de texto y al final la respuesta convertida.
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    let resto = '';
    const procesar = (bloque, ctrl) => {
      const linea = bloque.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('');
      if (!linea || linea === '[DONE]') return;
      let ev;
      try { ev = JSON.parse(linea); } catch (e) { return; }
      let out = null;
      if (ev.type === 'response.output_text.delta') out = { delta: ev.delta };
      else if (ev.type === 'response.completed' || ev.type === 'response.incomplete') {
        out = { final: lunaSalida(ev.response) };
        if (eco != null) out.final.luna_eco = eco;
      } else if (ev.type === 'response.failed' || ev.type === 'error') {
        out = { error: (ev.response && ev.response.error && ev.response.error.message) || ev.message || 'Falló la respuesta' };
      }
      if (out) ctrl.enqueue(enc.encode(JSON.stringify(out) + '\n'));
    };
    const flujo = r.body.pipeThrough(new TransformStream({
      transform(trozo, ctrl) {
        resto += dec.decode(trozo, { stream: true }).replace(/\r/g, '');
        const partes = resto.split('\n\n');
        resto = partes.pop();
        partes.forEach(p => procesar(p, ctrl));
      },
      flush(ctrl) { if (resto.trim()) procesar(resto, ctrl); }
    }));
    return new Response(flujo, { status: 200, headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache' } });
  } catch (e) {
    return json(500, { error: { message: e.message } });
  }
}
// ===== FIN PUENTE LUNA =====

