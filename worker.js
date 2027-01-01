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


function desdeBase64(valor) {
  const binario = atob(valor);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) {
    bytes[i] = binario.charCodeAt(i);
  }
  return bytes;
}

function aBase64Bytes(bytes) {
  let binario = '';
  for (let i = 0; i < bytes.length; i++) {
    binario += String.fromCharCode(bytes[i]);
  }
  return btoa(binario);
}

async function esUsuarioPermitido(req, env) {
  const auth = req.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';

  if (!token) return null;

  const variablesSupabaseFaltantes = [];

if (
  typeof env.SUPABASE_URL !== 'string' ||
  !env.SUPABASE_URL.trim()
) {
  variablesSupabaseFaltantes.push('SUPABASE_URL');
}

if (
  typeof env.SUPABASE_ANON_KEY !== 'string' ||
  !env.SUPABASE_ANON_KEY.trim()
) {
  variablesSupabaseFaltantes.push('SUPABASE_ANON_KEY');
}

if (variablesSupabaseFaltantes.length > 0) {
  throw new Error(
    'Cloudflare no está entregando estas variables al Worker: ' +
    variablesSupabaseFaltantes.join(', ')
  );
}
  const respuesta = await fetch(
    env.SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/user',
    {
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + token
      }
    }
  );

  if (!respuesta.ok) return null;

  const usuario = await respuesta.json();

  return usuario?.id ? { id: usuario.id, token } : null;
}

async function cifrarCredenciales(credenciales, env) {
  const clave = desdeBase64(env.AIVANA_CREDENTIALS_KEY || '');

  if (clave.length !== 32) {
    throw new Error('La clave de cifrado debe contener 32 bytes');
  }

  const cryptoKey = await crypto.subtle.importKey(
    'raw', clave, 'AES-GCM', false, ['encrypt']
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plano = new TextEncoder().encode(JSON.stringify(credenciales));

  const cifrado = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    plano
  );

  return JSON.stringify({
    iv: aBase64Bytes(iv),
    data: aBase64Bytes(new Uint8Array(cifrado))
  });
}

async function descifrarCredenciales(texto, env) {
  const clave = desdeBase64(env.AIVANA_CREDENTIALS_KEY || '');

  if (clave.length !== 32) {
    throw new Error('La clave de cifrado debe contener 32 bytes');
  }

  const paquete = JSON.parse(texto);

  const cryptoKey = await crypto.subtle.importKey(
    'raw', clave, 'AES-GCM', false, ['decrypt']
  );

  const plano = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: desdeBase64(paquete.iv) },
    cryptoKey,
    desdeBase64(paquete.data)
  );

  return JSON.parse(new TextDecoder().decode(plano));
}

async function consultarConexion(usuario, provider, env) {
  const base = env.SUPABASE_URL.replace(/\/$/, '');

  const url = base +
    '/rest/v1/aivana_user_connections?select=credentials_ciphertext' +
    '&user_id=eq.' + encodeURIComponent(usuario.id) +
    '&provider=eq.' + encodeURIComponent(provider) +
    '&limit=1';

  const respuesta = await fetch(url, {
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: 'Bearer ' + usuario.token
    }
  });

  if (!respuesta.ok) {
    throw new Error('No se pudo consultar la conexión de ' + provider);
  }

  const filas = await respuesta.json();

  if (!filas.length) return null;

  return descifrarCredenciales(
    filas[0].credentials_ciphertext,
    env
  );
}

async function obtenerCredencialesGoogle(usuario, env) {
  const credenciales = await consultarConexion(
    usuario,
    'google',
    env
  );

  if (!credenciales) {
    throw new Error('Primero conecta tu cuenta de Google.');
  }

  const ahora = Math.floor(Date.now() / 1000);
  const expiracion = Number(credenciales.expires_at || 0);

  // Reutilizar el token mientras tenga más de 2 minutos de validez.
  if (
    credenciales.access_token &&
    expiracion > ahora + 120
  ) {
    return credenciales;
  }

  if (!credenciales.refresh_token) {
    throw new Error(
      'La conexión de Google necesita autorización nuevamente.'
    );
  }

  const respuesta = await fetch(
    'https://oauth2.googleapis.com/token',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        refresh_token: credenciales.refresh_token,
        grant_type: 'refresh_token'
      })
    }
  );

  const datos = await respuesta.json();

  if (!respuesta.ok || !datos.access_token) {
    throw new Error(
      'Google no pudo renovar el acceso. Es posible que debas reconectar tu cuenta.'
    );
  }

  const actualizadas = {
    ...credenciales,
    access_token: String(datos.access_token),
    expires_at: String(
      ahora + Number(datos.expires_in || 3600)
    ),
    token_type: String(
      datos.token_type || credenciales.token_type || 'Bearer'
    ),
    scope: String(datos.scope || credenciales.scope || '')
  };

  await guardarConexion(
    usuario,
    'google',
    actualizadas,
    env
  );

  return actualizadas;
}

async function guardarConexion(usuario, provider, credenciales, env) {
  if (!credenciales || typeof credenciales !== 'object' ||
      Array.isArray(credenciales)) {
    throw new Error('Credenciales inválidas');
  }

  const valores = Object.values(credenciales);

  if (!valores.length ||
      valores.some(v => typeof v !== 'string' || !v.trim())) {
    throw new Error('Hay credenciales vacías o inválidas');
  }

  const cifrado = await cifrarCredenciales(credenciales, env);

  const respuesta = await fetch(
    env.SUPABASE_URL.replace(/\/$/, '') +
    '/rest/v1/aivana_user_connections?on_conflict=user_id,provider',
    {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + usuario.token,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify({
        user_id: usuario.id,
        provider,
        credentials_ciphertext: cifrado,
        metadata: {},
        updated_at: new Date().toISOString()
      })
    }
  );

  if (!respuesta.ok) {
    throw new Error(
      'No se pudo guardar la conexión: ' + respuesta.status
    );
  }

  return 'Conexión guardada de forma segura';
}

const GOOGLE_REDIRECT_URI =
  'https://aivana-ai.parkertia992.workers.dev/oauth/google/callback';

const GOOGLE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/contacts'
];

function bytesABase64Url(bytes) {
  return aBase64Bytes(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function sha256Hex(texto) {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(texto)
  );

  return Array.from(new Uint8Array(hash))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Base64Url(texto) {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(texto)
  );

  return bytesABase64Url(new Uint8Array(hash));
}

function redirigirGoogle(req, resultado) {
  const destino = new URL('/', req.url);
  destino.searchParams.set('google_oauth', resultado);

  return Response.redirect(destino.toString(), 302);
}

async function iniciarOAuthGoogle(req, env) {
  if (req.method !== 'POST') {
    return json(405, {
      ok: false,
      error: 'Método no permitido'
    });
  }

  try {
    const usuario = await esUsuarioPermitido(req, env);

    if (!usuario) {
      return json(401, {
        ok: false,
        error: 'Inicia sesión para conectar Google'
      });
    }

    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return json(500, {
        ok: false,
        error: 'Faltan las credenciales OAuth de Google'
      });
    }

    if (!env.AIVANA_DB) {
      return json(500, {
        ok: false,
        error: 'El binding D1 AIVANA_DB no está configurado'
      });
    }

    if (!env.AIVANA_CREDENTIALS_KEY) {
      return json(500, {
        ok: false,
        error: 'Falta la clave de cifrado'
      });
    }

    const state = bytesABase64Url(
      crypto.getRandomValues(new Uint8Array(32))
    );

    const verifier = bytesABase64Url(
      crypto.getRandomValues(new Uint8Array(32))
    );

    const challenge = await sha256Base64Url(verifier);
    const stateHash = await sha256Hex(state);

    const tokenCifrado = await cifrarCredenciales(
      { token: usuario.token },
      env
    );

    const verifierCifrado = await cifrarCredenciales(
      { verifier },
      env
    );

    const ahora = Math.floor(Date.now() / 1000);
    const expiracion = ahora + 600;

    await env.AIVANA_DB.prepare(
      `DELETE FROM google_oauth_states
       WHERE expires_at <= ?`
    ).bind(ahora).run();

    const insercion = await env.AIVANA_DB.prepare(
      `INSERT INTO google_oauth_states (
        state_hash,
        user_id,
        supabase_token_ciphertext,
        code_verifier_ciphertext,
        expires_at,
        consumed_at,
        created_at
      ) VALUES (?, ?, ?, ?, ?, NULL, ?)`
    ).bind(
      stateHash,
      usuario.id,
      tokenCifrado,
      verifierCifrado,
      expiracion,
      ahora
    ).run();

    if (!insercion.success) {
      throw new Error('No se pudo guardar el estado OAuth');
    }

    const autorizacion = new URL(
      'https://accounts.google.com/o/oauth2/v2/auth'
    );

    autorizacion.searchParams.set(
      'client_id',
      env.GOOGLE_CLIENT_ID
    );

    autorizacion.searchParams.set(
      'redirect_uri',
      GOOGLE_REDIRECT_URI
    );

    autorizacion.searchParams.set('response_type', 'code');

    autorizacion.searchParams.set(
      'scope',
      GOOGLE_SCOPES.join(' ')
    );

    autorizacion.searchParams.set('access_type', 'offline');
    autorizacion.searchParams.set('include_granted_scopes', 'true');
    autorizacion.searchParams.set('prompt', 'select_account consent');

    autorizacion.searchParams.set('state', state);
    autorizacion.searchParams.set('code_challenge', challenge);
    autorizacion.searchParams.set('code_challenge_method', 'S256');

    return json(200, {
      ok: true,
      authorization_url: autorizacion.toString()
    });

  } catch (error) {
    return json(500, {
      ok: false,
      error: error.message || 'No se pudo iniciar OAuth de Google'
    });
  }
}

async function completarOAuthGoogle(req, env) {
  if (req.method !== 'GET') {
    return json(405, {
      ok: false,
      error: 'Método no permitido'
    });
  }

  try {
    if (!env.AIVANA_DB) {
      throw new Error('No está disponible la base D1');
    }

    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      throw new Error('Faltan las credenciales OAuth de Google');
    }

    const url = new URL(req.url);

    const codigo = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const errorGoogle = url.searchParams.get('error');

    if (errorGoogle) {
      return redirigirGoogle(req, 'cancelled');
    }

    if (!codigo || !state || state.length > 512) {
      return redirigirGoogle(req, 'invalid');
    }

    const stateHash = await sha256Hex(state);
    const ahora = Math.floor(Date.now() / 1000);

    const consumo = await env.AIVANA_DB.prepare(
      `UPDATE google_oauth_states
       SET consumed_at = ?
       WHERE state_hash = ?
         AND consumed_at IS NULL
         AND expires_at > ?
       RETURNING user_id,
                 supabase_token_ciphertext,
                 code_verifier_ciphertext`
    ).bind(
      ahora,
      stateHash,
      ahora
    ).all();

    const fila = consumo.results?.[0];

    if (!fila) {
      return redirigirGoogle(req, 'invalid');
    }

    const sesion = await descifrarCredenciales(
      fila.supabase_token_ciphertext,
      env
    );

    const pkce = await descifrarCredenciales(
      fila.code_verifier_ciphertext,
      env
    );

    if (!sesion.token || !pkce.verifier) {
      throw new Error('No se pudo recuperar la sesión temporal');
    }

    const usuario = {
      id: fila.user_id,
      token: sesion.token
    };

    const respuestaGoogle = await fetch(
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
          code: codigo,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: GOOGLE_REDIRECT_URI,
          grant_type: 'authorization_code',
          code_verifier: pkce.verifier
        })
      }
    );

    const datosGoogle = await respuestaGoogle.json();

    if (!respuestaGoogle.ok) {
      throw new Error(
        'Google rechazó el intercambio OAuth: ' +
        (datosGoogle.error_description || datosGoogle.error || 'Error desconocido')
      );
    }

    if (!datosGoogle.access_token) {
      throw new Error('Google no devolvió un access token');
    }

    const anteriores = await consultarConexion(
      usuario,
      'google',
      env
    );

    const refreshToken =
      datosGoogle.refresh_token ||
      anteriores?.refresh_token;

    if (!refreshToken) {
      throw new Error(
        'Google no devolvió un refresh token. Debes volver a autorizar el acceso.'
      );
    }

    const credenciales = {
      access_token: String(datosGoogle.access_token),
      refresh_token: String(refreshToken),
      expires_at: String(
        ahora + Number(datosGoogle.expires_in || 3600)
      ),
      token_type: String(datosGoogle.token_type || 'Bearer'),
      scope: String(datosGoogle.scope || anteriores?.scope || '')
    };

    await guardarConexion(
      usuario,
      'google',
      credenciales,
      env
    );

    return redirigirGoogle(req, 'success');

    } catch (error) {
    console.error('[OAuth Google] Error al completar conexión:', {
      name: error?.name || 'Error',
      message: error?.message || 'Error desconocido'
    });

    return redirigirGoogle(req, 'error');
  }
}
async function manejarRegistrarArchivo(req) {
  if (req.method !== 'POST') {
    return json(405, {
      ok: false,
      error: 'Método no permitido'
    });
  }

  return json(200, {
    ok: true,
    registrado: true
  });
}
async function manejarTranscribirAudio(req, env) {
  if (req.method !== 'POST') {
    return json(405, {
      error: { message: 'Método no permitido.' }
    });
  }

  if (!env.GROQ_API_KEY || !env.GROQ_API_KEY.trim()) {
    return json(500, {
      error: { message: 'Falta GROQ_API_KEY en Cloudflare.' }
    });
  }

  const contentType = req.headers.get('Content-Type') || '';

  if (!contentType.toLowerCase().startsWith('multipart/form-data;')) {
    return json(415, {
      error: { message: 'El audio debe enviarse como multipart/form-data.' }
    });
  }

  const contentLength = Number(req.headers.get('Content-Length') || 0);

  if (contentLength > 25 * 1024 * 1024) {
    return json(413, {
      error: { message: 'El archivo de audio supera el límite permitido.' }
    });
  }

  try {
    const respuesta = await fetch(
      'https://api.groq.com/openai/v1/audio/transcriptions',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + env.GROQ_API_KEY.trim(),
          'Content-Type': contentType
        },
        body: req.body
      }
    );

    const resultado = await respuesta.text();

    return new Response(resultado, {
      status: respuesta.status,
      headers: {
        'Content-Type':
          respuesta.headers.get('Content-Type') ||
          'application/json; charset=utf-8'
      }
    });

  } catch (error) {
    console.error('[Transcripción Groq]', error);

    return json(502, {
      error: {
        message: 'No se pudo conectar con el servicio de transcripción.'
      }
    });
  }
}
// 1. CHAT INTELIGENTE (DeepSeek para texto + OpenAI GPT-4o-mini automático para imágenes)
async function manejarChat(req, env) {
  if (req.method !== 'POST') return json(405, { error: 'Método no permitido' });
  try {
    const body = await req.json();
    if (body && body.luna_puente === true) return manejarLuna(body, env);

  
    if (!env.GROQ_API_KEY) {
  return json(500, {
    error: { message: 'Falta GROQ_API_KEY en Cloudflare' }
  });
}

// Conversación normal → gpt-6-luna (OpenAI). Matemáticas → 120b (Groq).
if (body.model === 'gpt-6-luna') {
  if (!env.OPENAI_API_KEY) {
    return json(500, { error: { message: 'Falta OPENAI_API_KEY en Cloudflare' } });
  }
  const endpointOpenAI = construirUrl('api', 'openai.com', '/v1/chat/completions');
  const r = await fetch(endpointOpenAI, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.OPENAI_API_KEY.trim(),
      'Content-Type': 'application/json',
    },
   body: JSON.stringify({
  model: 'gpt-6-luna',
  messages: body.messages,
  max_completion_tokens: body.max_completion_tokens || body.max_tokens || 4000,
}),
  });
  const texto = await r.text();
  return new Response(texto, {
    status: r.status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

const endpoint = 'https://api.groq.com/openai/v1/chat/completions';

const modeloPedido = body.model === 'openai/gpt-oss-20b'
  ? 'openai/gpt-oss-20b'
  : 'openai/gpt-oss-120b';
body.model = modeloPedido;
body.reasoning_effort =
  body.reasoning_effort === 'high' ? 'high' : 'medium';
body.include_reasoning = false;

const r = await fetch(endpoint, {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + env.GROQ_API_KEY.trim(),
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
    model: 'gpt-image-2.5-sunburst',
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
      throw new Error('OpenAI devolvió respuesta no JSON (' + respuesta.status + ')');
    }

    if (!respuesta.ok) {
  return json(respuesta.status, {
    error: datos.error?.message || 'Error generando imagen en OpenAI',
    code: datos.error?.code || null,
    type: datos.error?.type || null,
    request_id:
      respuesta.headers.get('x-request-id') ||
      datos._request_id ||
      null
  });
}

    const imagen = datos.data?.[0]?.b64_json;
    if (!imagen) throw new Error('OpenAI no devolvió datos de imagen');

    return json(200, { image: imagen });
  } catch (error) {
    return json(500, { error: error.message || 'No se pudo generar la imagen' });
  }
}

// 3. EDICIÓN DE IMÁGENES CON OPENAI
async function manejarEditarImagen(req, env) {
  if (req.method !== 'POST') {
    return json(405, { error: 'Método no permitido' });
  }

  try {
    if (!env.OPENAI_API_KEY) {
      return json(500, { error: 'Falta OPENAI_API_KEY en Cloudflare' });
    }

    const { image, prompt } = await req.json();

    if (typeof prompt !== 'string' || !prompt.trim()) {
      return json(400, { error: 'Falta la instrucción para editar la imagen' });
    }

    if (prompt.length > 2000) {
      return json(400, { error: 'La instrucción es demasiado larga' });
    }

    if (typeof image !== 'string' || image.length > 12000000) {
      return json(400, { error: 'La imagen de referencia no es válida o es demasiado grande' });
    }

    const coincidencia = image.match(
      /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+=*)$/
    );

    if (!coincidencia) {
      return json(400, {
        error: 'La imagen debe ser PNG, JPEG o WebP en formato base64'
      });
    }

    const mime = coincidencia[1];
    const base64 = coincidencia[2];

    let binario;

    try {
      binario = atob(base64);
    } catch {
      return json(400, {
        error: 'La imagen de referencia contiene datos base64 inválidos'
      });
    }

    const bytes = new Uint8Array(binario.length);

    for (let i = 0; i < binario.length; i++) {
      bytes[i] = binario.charCodeAt(i);
    }

    const extension =
      mime === 'image/png' ? 'png' :
      mime === 'image/webp' ? 'webp' : 'jpg';

    const formulario = new FormData();

    formulario.append('model', 'gpt-image-2.5-sunburst');

    formulario.append(
      'image',
      new Blob([bytes], { type: mime }),
      'referencia.' + extension
    );

    formulario.append('prompt', prompt.trim());
    formulario.append('quality', 'medium');
    formulario.append('size', '1024x1024');
    formulario.append('n', '1');

    const respuesta = await fetch(
      construirUrl('api', 'openai.com', '/v1/images/edits'),
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + env.OPENAI_API_KEY.trim()
        },
        body: formulario
      }
    );

    const texto = await respuesta.text();

    let datos;

    try {
      datos = JSON.parse(texto);
    } catch {
      throw new Error(
        'OpenAI devolvió una respuesta no JSON (' + respuesta.status + ')'
      );
    }

    if (!respuesta.ok) {
      return json(respuesta.status, {
        error: datos.error?.message ||
          'Error editando la imagen en OpenAI'
      });
    }

    const imagenEditada = datos.data?.[0]?.b64_json;

    if (!imagenEditada) {
      throw new Error('OpenAI no devolvió la imagen editada');
    }

    return json(200, { image: imagenEditada });

  } catch (error) {
    console.error('[Edición de imagen]', error);

    return json(500, {
      error: error.message || 'No se pudo editar la imagen'
    });
  }
}

// 4. CONECTORES (GitHub, Slack, HubSpot, Figma, Zapier, Make)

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


async function googleGmail(accion, datos, credenciales) {
  if (accion !== 'buscar_mensajes') {
    throw new Error('Acción de Gmail no válida');
  }

  const consulta = String(datos.consulta || '').trim().slice(0, 500);

  if (!consulta) {
    throw new Error('Escribe qué correos quieres buscar.');
  }

  const limiteSolicitado = Number(datos.limite || 10);
  const limite = Number.isFinite(limiteSolicitado)
    ? Math.min(20, Math.max(1, Math.floor(limiteSolicitado)))
    : 10;

  const token = String(credenciales.access_token || '').trim();

  if (!token) {
    throw new Error('No hay un token de acceso válido para Gmail.');
  }

  const parametros = new URLSearchParams({
    q: consulta,
    maxResults: String(limite)
  });

  const respuestaLista = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages?' + parametros,
    {
      headers: {
        Authorization: 'Bearer ' + token
      }
    }
  );

  const textoLista = await respuestaLista.text();
  let lista;

  try {
    lista = JSON.parse(textoLista);
  } catch {
    throw new Error('Gmail devolvió una respuesta inválida.');
  }

  if (!respuestaLista.ok) {
    throw new Error(
      lista.error?.message || 'Gmail respondió con error ' + respuestaLista.status
    );
  }

  const mensajes = lista.messages || [];

  const resultados = await Promise.all(
    mensajes.map(async mensaje => {
      const respuestaMensaje = await fetch(
        'https://gmail.googleapis.com/gmail/v1/users/me/messages/' +
          encodeURIComponent(mensaje.id) +
          '?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date',
        {
          headers: {
            Authorization: 'Bearer ' + token
          }
        }
      );

      const textoMensaje = await respuestaMensaje.text();
      let detalle;

      try {
        detalle = JSON.parse(textoMensaje);
      } catch {
        throw new Error('Gmail devolvió datos inválidos al consultar un correo.');
      }

      if (!respuestaMensaje.ok) {
        throw new Error(
          detalle.error?.message ||
          'No se pudo consultar un correo de Gmail.'
        );
      }

      const cabeceras = detalle.payload?.headers || [];

      function obtenerCabecera(nombre) {
        const encontrada = cabeceras.find(
          h => String(h.name || '').toLowerCase() === nombre.toLowerCase()
        );

        return encontrada ? String(encontrada.value || '') : '';
      }

      return {
        id: detalle.id || mensaje.id,
        threadId: detalle.threadId || mensaje.threadId || '',
        remitente: obtenerCabecera('From'),
        destinatario: obtenerCabecera('To'),
        asunto: obtenerCabecera('Subject'),
        fecha: obtenerCabecera('Date'),
        fragmento: String(detalle.snippet || '').slice(0, 500),
        etiquetas: Array.isArray(detalle.labelIds)
          ? detalle.labelIds
          : []
      };
    })
  );

  return {
    total: resultados.length,
    hayMas: !!lista.nextPageToken,
    correos: resultados
  };
}

async function manejarConectores(req, env) {
  if (req.method !== 'POST') {
    return json(405, {
      ok: false,
      error: 'Método no permitido'
    });
  }

  try {
    const usuario = await esUsuarioPermitido(req, env);

    if (!usuario) {
      return json(401, {
        ok: false,
        error: 'Inicia sesión para utilizar los conectores'
      });
    }

    const { servicio, accion, datos } = await req.json();
    const d = datos || {};

    const proveedores = [
      'google',
      'github',
      'slack',
      'hubspot',
      'figma',
      'zapier',
      'make'
    ];

    if (servicio === 'estado') {
      const resultado = {};

      for (const provider of proveedores) {
        resultado[provider] =
          !!(await consultarConexion(usuario, provider, env));
      }

      return json(200, { ok: true, resultado });
    }

    if (!proveedores.includes(servicio)) {
      return json(400, {
        ok: false,
        error: 'Servicio no válido'
      });
    }

    if (accion === 'guardar') {
      const resultado = await guardarConexion(
        usuario,
        servicio,
        d.credenciales,
        env
      );

      return json(200, { ok: true, resultado });
    }

const credenciales = servicio === 'google'
  ? await obtenerCredencialesGoogle(usuario, env)
  : await consultarConexion(usuario, servicio, env);

     if (!credenciales) {
      return json(409, {
        ok: false,
        error: 'Primero conecta tu propia cuenta de ' + servicio
      });
    }

    let resultado;

    if (servicio === 'google') {
      if (accion === 'buscar_mensajes') {
        resultado = await googleGmail(
          accion,
          d,
          credenciales
        );
      } else {
        return json(400, {
          ok: false,
          error: 'Acción de Google no válida: ' + accion
        });
      }

      return json(200, {
        ok: true,
        resultado
      });
    }
    const entornoUsuario = {
      ...env,
      GITHUB_TOKEN: servicio === 'github' ? credenciales.token : undefined,
      SLACK_WEBHOOK_URL: servicio === 'slack' ? credenciales.webhook_url : undefined,
      HUBSPOT_TOKEN: servicio === 'hubspot' ? credenciales.token : undefined,
      FIGMA_TOKEN: servicio === 'figma' ? credenciales.token : undefined,
      ZAPIER_WEBHOOK_URL: servicio === 'zapier' ? credenciales.webhook_url : undefined,
      MAKE_WEBHOOK_URL: servicio === 'make' ? credenciales.webhook_url : undefined
    };

    if (servicio === 'github') {
      resultado = await github(accion, d, entornoUsuario);
    } else if (servicio === 'slack') {
      resultado = await slack(accion, d, entornoUsuario);
    } else if (servicio === 'hubspot') {
      resultado = await hubspot(accion, d, entornoUsuario);
    } else if (servicio === 'figma') {
      resultado = await figma(accion, d, entornoUsuario);
    } else if (servicio === 'zapier') {
      resultado = await zapier(accion, d, entornoUsuario);
    } else if (servicio === 'make') {
      resultado = await make(accion, d, entornoUsuario);
    }

    return json(200, { ok: true, resultado });

  } catch (e) {
    return json(500, {
      ok: false,
      error: e.message || 'Error interno de conectores'
    });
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

async function buscarSerper(consulta, env) {
  if (!env.SERPER_API_KEY) {
    throw new Error("Falta configurar SERPER_API_KEY en Cloudflare.");
  }

  const respuesta = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: {
      "X-API-KEY": env.SERPER_API_KEY.trim(),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      q: consulta,
      gl: "ec",
      hl: "es",
      num: 5
    })
  });

  if (!respuesta.ok) {
    throw new Error(`Serper respondió HTTP ${respuesta.status}.`);
  }

  return respuesta.json();
}


async function buscarSerperVisuales(consulta, tipo, env) {
  try {
    const respuesta = await fetch(
      `https://google.serper.dev/${tipo}`,
      {
        method: "POST",
        headers: {
          "X-API-KEY": env.SERPER_API_KEY.trim(),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          q: consulta,
          gl: "ec",
          hl: "es",
          num: 6
        })
      }
    );

    if (!respuesta.ok) return [];

    const datos = await respuesta.json();

    const lista = tipo === "images"
      ? (datos.images || [])
      : (datos.videos || datos.organic || []);

    return lista.map(item => {
      const imagen = item.imageUrl ||
        item.thumbnailUrl ||
        item.thumbnail ||
        "";

      const enlace = item.link || item.url || "";

      if (
        !imagen.startsWith("https://") &&
        !imagen.startsWith("http://")
      ) return null;

      if (
        !enlace.startsWith("https://") &&
        !enlace.startsWith("http://")
      ) return null;

      return {
        type: tipo === "images" ? "image" : "video",
        title: String(item.title || "Contenido relacionado").slice(0, 180),
        image: imagen,
        link: enlace,
        source: String(item.source || item.channel || "").slice(0, 100)
      };
    }).filter(Boolean).slice(0, 4);

  } catch (error) {
    console.warn(`[Aivana] No se pudieron obtener ${tipo}:`, error);
    return [];
  }
}
async function manejarImagenesProyectos(req, env) {
  if (req.method !== "POST") {
    return json(405, { error: "Método no permitido" });
  }

  try {
    if (!env.SERPER_API_KEY) {
      throw new Error("Falta configurar SERPER_API_KEY en Cloudflare.");
    }

    const { nombre, descripcion } = await req.json();

    if (
      typeof nombre !== "string" ||
      !nombre.trim() ||
      nombre.length > 150 ||
      (descripcion && typeof descripcion !== "string")
    ) {
      return json(400, { error: "Datos del proyecto inválidos." });
    }

    const consulta = [
      nombre.trim(),
      (descripcion || "").trim().slice(0, 200),
      "fotografía"
    ].filter(Boolean).join(" ");

    const respuesta = await fetch(
      "https://google.serper.dev/images",
      {
        method: "POST",
        headers: {
          "X-API-KEY": env.SERPER_API_KEY.trim(),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          q: consulta,
          gl: "es",
          hl: "es",
          num: 20
        })
      }
    );

    if (!respuesta.ok) {
      throw new Error("Serper respondió HTTP " + respuesta.status);
    }

    const datos = await respuesta.json();

    const imagenes = (datos.images || [])
      .filter(imagen =>
        typeof imagen.imageUrl === "string" &&
        imagen.imageUrl.startsWith("https://") &&
        (imagen.imageWidth || 0) >= 700
      )
      .sort((a, b) =>
        Math.abs((a.imageWidth || 0) - 1200) -
        Math.abs((b.imageWidth || 0) - 1200)
      )
      .map(imagen => imagen.imageUrl);

    return json(200, {
      ok: true,
      images: [...new Set(imagenes)].slice(0, 6)
    });

  } catch (error) {
    console.error("[Imágenes de proyectos]", error);

    return json(500, {
      ok: false,
      error: error.message || "No se pudieron buscar imágenes."
    });
  }
}
async function manejarBuscarWeb(req, env) {
  if (req.method !== "POST") {
    return json(405, { error: "Método no permitido" });
  }

  try {
    const { consulta } = await req.json();

    if (
      !consulta ||
      typeof consulta !== "string" ||
      consulta.length > 500
    ) {
      return json(400, { error: "Consulta inválida." });
    }

    if (!env.SERPER_API_KEY) {
      throw new Error("Falta configurar SERPER_API_KEY en Cloudflare.");
    }

    const [datos, imagenes, videos] = await Promise.all([
      buscarSerper(consulta, env),
      buscarSerperVisuales(consulta, "images", env),
      buscarSerperVisuales(consulta, "videos", env)
    ]);

    const resultados = (datos.organic || []).map(r => ({
      title: r.title || "",
      link: r.link || "",
      snippet: r.snippet || ""
    }));

    const visuales = [...imagenes, ...videos];

    return json(200, {
      ok: true,
      results: resultados,
      visuals: visuales
    });

  } catch (error) {
    return json(500, {
      ok: false,
      error: error.message
    });
  }
}


async function manejarInvestigacionAvanzada(req, env) {
  if (req.method !== "POST") {
    return json(405, { error: "Método no permitido" });
  }

  try {
    if (!env.SERPER_API_KEY) {
      return json(500, {
        ok: false,
        error: "Falta SERPER_API_KEY en Cloudflare."
      });
    }

if (!env.GROQ_API_KEY) {
  return json(500, {
    ok: false,
    error: "Falta GROQ_API_KEY en Cloudflare."
  });
}

    const { question } = await req.json();

    if (
      typeof question !== "string" ||
      question.trim().length < 3 ||
      question.length > 500
    ) {
      return json(400, {
        ok: false,
        error: "La pregunta debe tener entre 3 y 500 caracteres."
      });
    }

    const pregunta = question.trim();

    const endpoint = "https://api.groq.com/openai/v1/chat/completions";

const headersGroq = {
  Authorization: "Bearer " + env.GROQ_API_KEY.trim(),
  "Content-Type": "application/json"
};

const modelo = "openai/gpt-oss-120b";
    // Primera etapa: diseñar las búsquedas.
   const planRespuesta = await fetch(endpoint, {
  method: "POST",
  headers: headersGroq,
  body: JSON.stringify({
       model: modelo,
        temperature: 0.2,
reasoning_effort: "low",
include_reasoning: false,
max_completion_tokens: 600,
response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `Eres un planificador de investigaciones.
Divide la pregunta en cuatro búsquedas web complementarias.
Cada búsqueda debe investigar un aspecto distinto.
Incluye fuentes oficiales, datos, estudios o perspectivas cuando
sean relevantes.
Devuelve exclusivamente JSON válido con esta estructura:
{"queries":["búsqueda 1","búsqueda 2","búsqueda 3","búsqueda 4"]}`
          },
          {
            role: "user",
            content: pregunta
          }
        ]
      })
    });

    const planRespuestaTexto = await planRespuesta.text();

    let planDatos = {};

    try {
      planDatos = JSON.parse(planRespuestaTexto);
    } catch {
      planDatos = {};
    }

    if (!planRespuesta.ok) {
      const errorGroq =
  planDatos.error?.message ||
  planDatos.message ||
  planRespuestaTexto ||
  "Groq no proporcionó detalles.";

      throw new Error(
        `Groq falló al diseñar el plan. HTTP ${planRespuesta.status}: ${String(errorGroq).slice(0, 700)}`
      );
    }

    const planTexto =
      planDatos.choices?.[0]?.message?.content || "";

    let consultas = [];

    try {
      const coincidencia = planTexto.match(/\{[\s\S]*\}/);
      if (coincidencia) {
        const plan = JSON.parse(coincidencia[0]);
        consultas = Array.isArray(plan.queries) ? plan.queries : [];
      }
    } catch {
      consultas = [];
    }

    consultas = consultas
      .filter(q => typeof q === "string" && q.trim())
      .map(q => q.trim().slice(0, 300))
      .slice(0, 4);

    // La pregunta original siempre se investiga también.
    consultas.unshift(pregunta);

    consultas = [...new Set(consultas)].slice(0, 5);

    // Segunda etapa: realizar las búsquedas en paralelo.
    const resultados = await Promise.all(
      consultas.map(q => buscarSerper(q, env))
    );

    // Eliminar resultados duplicados.
    const mapaFuentes = new Map();

    for (const resultado of resultados) {
      for (const fuente of resultado.organic || []) {
        if (!fuente.link) continue;

        try {
          const url = new URL(fuente.link);

          if (!["http:", "https:"].includes(url.protocol)) continue;

          const clave = url.href.replace(/#.*$/, "");

          if (!mapaFuentes.has(clave)) {
            mapaFuentes.set(clave, {
              title: String(fuente.title || "Fuente").slice(0, 250),
              link: url.href,
              domain: url.hostname,
              snippet: String(fuente.snippet || "").slice(0, 1000)
            });
          }
        } catch {
          continue;
        }
      }
    }

    const sources = Array.from(mapaFuentes.values()).slice(0, 20);

    if (!sources.length) {
      return json(502, {
        ok: false,
        error: "Serper no encontró fuentes suficientes para investigar."
      });
    }

    // Tercera etapa: analizar y redactar el informe.
    const contexto = sources.map((s, i) =>
      `[${i + 1}]
Título: ${s.title}
Dominio: ${s.domain}
URL: ${s.link}
Fragmento: ${s.snippet}`
    ).join("\n\n");

    const informeRespuesta = await fetch(endpoint, {
      method: "POST",
   headers: headersGroq,
      body: JSON.stringify({
       model: modelo,
        temperature: 0.25,
reasoning_effort: "medium",
include_reasoning: false,
max_completion_tokens: 5000,
        messages: [
          {
            role: "system",
            content: `Eres el investigador principal de Aivana AI.
Redacta un informe de investigación riguroso, claro y bien organizado.

Reglas:
- Responde en español.
- Comienza con un resumen ejecutivo.
- Organiza el informe por secciones y subtemas.
- Compara los hallazgos de distintas fuentes.
- Señala coincidencias, diferencias y contradicciones.
- Distingue hechos comprobados de interpretaciones.
- No inventes cifras, fechas, autores ni conclusiones.
- Cada afirmación factual importante debe incluir citas
  como [1], [2] o [3].
- Usa exclusivamente la información proporcionada.
- Los fragmentos de búsqueda no equivalen a haber leído
  el artículo completo. No afirmes que has leído páginas
  completas cuando solo tienes sus fragmentos.
  - Utiliza numeración Markdown normal (1. 2. 3.).
- Nunca utilices emojis numéricos como 1️⃣ 2️⃣ 3️⃣.
- No utilices emojis como marcadores de listas.
- Los emojis solo están permitidos cuando el usuario los solicita explícitamente.
- Si la información disponible es insuficiente, dilo.
- Termina con conclusiones y limitaciones de la investigación.`
          },
          {
            role: "user",
            content: `PREGUNTA DE INVESTIGACIÓN:
${pregunta}

RESULTADOS REUNIDOS:
${contexto}

Redacta el informe utilizando las referencias numéricas.`
          }
        ]
      })
    });

 const informeRespuestaTexto = await informeRespuesta.text();

let informeDatos = {};

try {
  informeDatos = JSON.parse(informeRespuestaTexto);
} catch {
  informeDatos = {};
}

if (!informeRespuesta.ok) {
  const errorGroq =
    informeDatos.error?.message ||
    informeDatos.message ||
    informeRespuestaTexto ||
    "Groq no proporcionó detalles.";

  throw new Error(
    `Groq falló al redactar el informe. HTTP ${informeRespuesta.status}: ${String(errorGroq).slice(0, 700)}`
  );
}

const report = informeDatos.choices?.[0]?.message?.content;

    if (!report) {
      throw new Error("El modelo no devolvió un informe.");
    }

    return json(200, {
      ok: true,
      report,
      queries: consultas,
      sources
    });

  } catch (error) {
    return json(500, {
      ok: false,
      error: error.message || "Error interno de investigación."
    });
  }
}

async function manejarRealtimeSession(req, env) {
  if (req.method !== "POST") {
    return json(405, {
      error: "Método no permitido."
    });
  }

  try {
    const usuario = await esUsuarioPermitido(req, env);

    if (!usuario) {
      return json(401, {
        error: "Tu sesión ha caducado. Inicia sesión nuevamente."
      });
    }

    if (!env.OPENAI_API_KEY) {
      return json(500, {
        error: "Falta configurar OPENAI_API_KEY en Cloudflare."
      });
    }

    const respuesta = await fetch(
      "https://api.openai.com/v1/realtime/client_secrets",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.OPENAI_API_KEY.trim(),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          expires_after: {
            anchor: "created_at",
            seconds: 60
          },
          session: {
            type: "realtime",
            model: "gpt-realtime-2.1-mini",
        instructions: "Tu única función es reproducir en voz alta el texto que recibas. Lee exclusivamente el contenido proporcionado, de forma natural y fiel. No respondas preguntas, no mantengas conversaciones, no añadas saludos, introducciones, comentarios, explicaciones ni despedidas. No hagas preguntas al usuario. Cuando termines de leer el texto, termina la respuesta inmediatamente.",
audio: {
  output: {
    voice: "marin"
  }
}
          }
        })
      }
    );

    const datos = await respuesta.json().catch(() => ({}));

    if (!respuesta.ok) {
      console.error(
        "[Aivana Realtime] OpenAI:",
        respuesta.status,
        datos
      );

      return json(respuesta.status, {
        error: datos.error?.message ||
          "OpenAI no pudo crear la sesión de voz."
      });
    }

    if (!datos.value) {
      return json(502, {
        error: "OpenAI no devolvió la credencial temporal."
      });
    }

    return json(200, {
      value: datos.value,
      expires_at: datos.expires_at
    });

  } catch (error) {
    console.error("[Aivana Realtime] Error:", error);

    return json(500, {
      error: error.message ||
        "No se pudo iniciar el servicio de voz."
    });
  }
}

async function reservarCuota(usuario, env, featureCode) {
  const respuesta = await fetch(
    env.SUPABASE_URL.replace(/\/$/, '') +
      '/rest/v1/rpc/aivana_reservar_uso',
    {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + usuario.token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        p_feature_code: featureCode,
        p_amount: 1
      })
    }
  );

  const datos = await respuesta.json().catch(() => ({}));

  if (!respuesta.ok) {
    console.error('[Aivana cuotas] Error reservando uso:', {
      featureCode,
      status: respuesta.status,
      datos
    });

    throw new Error('No se pudo verificar tu cuota de uso.');
  }

  return datos;
}

async function finalizarCuota(usuario, env, reservationId, accion) {
  if (!reservationId) return;

  const nombreFuncion =
    accion === 'confirmar'
      ? 'aivana_confirmar_uso'
      : 'aivana_liberar_uso';

  const respuesta = await fetch(
    env.SUPABASE_URL.replace(/\/$/, '') +
      '/rest/v1/rpc/' + nombreFuncion,
    {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + usuario.token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        p_reservation_id: reservationId
      })
    }
  );

  if (!respuesta.ok) {
    const detalle = await respuesta.text();
    console.error('[Aivana cuotas] No se pudo finalizar la reserva:', {
      accion,
      status: respuesta.status,
      detalle
    });
  }
}

async function ejecutarConCuota(usuario, env, featureCode, ejecutar) {
  let reserva;

  try {
    reserva = await reservarCuota(usuario, env, featureCode);
  } catch (error) {
    return json(503, {
      ok: false,
      code: 'QUOTA_CHECK_FAILED',
      error: error.message
    });
  }

  if (reserva.ok !== true) {
    return json(429, {
      ok: false,
      code: 'QUOTA_EXCEEDED',
      error: 'Has agotado el límite disponible para esta función.',
      quota: {
        feature_code: featureCode,
        limit: reserva.limit,
        used: reserva.used,
        remaining: reserva.remaining,
        resets_at: reserva.resets_at
      }
    });
  }

  const reservationId = reserva.reservation_id;

  try {
    const respuesta = await ejecutar();

    if (respuesta.ok) {
      await finalizarCuota(
        usuario,
        env,
        reservationId,
        'confirmar'
      );
    } else {
      await finalizarCuota(
        usuario,
        env,
        reservationId,
        'liberar'
      );
    }

    return respuesta;
  } catch (error) {
    await finalizarCuota(
      usuario,
      env,
      reservationId,
      'liberar'
    );

    throw error;
  }
}


export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const ruta = url.pathname;

    const rutasPrivadas = ruta.startsWith('/.netlify/functions/');

    let usuario = null;

    if (rutasPrivadas) {
      try {
        usuario = await esUsuarioPermitido(request, env);

        if (!usuario) {
          return json(401, {
            ok: false,
            autenticado: false,
            error: 'Debes iniciar sesión para utilizar Aivana.'
          });
        }
      } catch (error) {
        console.error('[Autenticación Worker]', error);

        return json(500, {
          ok: false,
          autenticado: false,
          error: 'No se pudo verificar tu sesión.'
        });
      }
    }

    if (ruta === '/api/realtime-session') {
      return manejarRealtimeSession(request, env);
    }

    if (ruta === '/oauth/google/start') {
      return iniciarOAuthGoogle(request, env);
    }

    if (ruta === '/oauth/google/callback') {
      return completarOAuthGoogle(request, env);
    }

    const rutasConCuota = {
      '/.netlify/functions/chat': {
        feature: 'chat',
        handler: () => manejarChat(request, env)
      },

      '/.netlify/functions/buscar-web': {
        feature: 'web_search',
        handler: () => manejarBuscarWeb(request, env)
      },

      '/.netlify/functions/investigacion-avanzada': {
        feature: 'advanced_research',
        handler: () => manejarInvestigacionAvanzada(request, env)
      },

      '/.netlify/functions/generar-imagen': {
        feature: 'image_generation',
        handler: () => manejarGenerarImagen(request, env)
      },

      '/.netlify/functions/editar-imagen': {
        feature: 'image_edit',
        handler: () => manejarEditarImagen(request, env)
      },

      '/.netlify/functions/transcribir-audio': {
        feature: 'audio_transcription',
        handler: () => manejarTranscribirAudio(request, env)
      },
'/.netlify/functions/registrar-archivo': {
  feature: 'files_processed',
  handler: () => manejarRegistrarArchivo(request)
},
      '/.netlify/functions/conectores': {
        feature: 'connectors',
        handler: () => manejarConectores(request, env)
      },

      '/.netlify/functions/navegador-nube': {
        feature: 'cloud_browser',
        handler: () => manejarNavegadorNube(request, env)
      },

      '/.netlify/functions/orden-nube': {
        feature: 'cloud_browser',
        handler: () => manejarOrdenNube(request, env)
      },

      '/.netlify/functions/interactuar-nube': {
        feature: 'cloud_browser',
        handler: () => manejarInteraccionNube(request, env)
      },
'/.netlify/functions/cerrar-navegador-nube': {
  handler: () => manejarCerrarNavegadorNube(request, env)
},
      '/.netlify/functions/imagenes-proyectos': {
        feature: 'image_generation',
        handler: () => manejarImagenesProyectos(request, env)
      }
    };

    const rutaConfigurada = rutasConCuota[ruta];

    if (rutaConfigurada) {
      return ejecutarConCuota(
        usuario,
        env,
        rutaConfigurada.feature,
        rutaConfigurada.handler
      );
    }

    return env.ASSETS.fetch(request);
  }
};
