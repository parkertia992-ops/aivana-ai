(function () {
  'use strict';

  const URL_DEEPSEEK = 'https://api.deepseek.com/chat/completions';
  const fetchAnterior = window.fetch;

  const CLAVES = {
    github: 'aivana_github_token',
    slack: 'aivana_slack_webhook',
    hubspot: 'aivana_hubspot_token',
    dropbox: 'aivana_dropbox'
  };

  const NOMBRE_A_SERVICIO = { 'GitHub': 'github', 'Slack': 'slack', 'HubSpot': 'hubspot', 'Dropbox': 'dropbox' };

  const $ = id => document.getElementById(id);

  // ===== LECTURA DE DATOS GUARDADOS =====
  function leerTexto(clave) {
    const raw = (localStorage.getItem(clave) || '').trim();
    try {
      const j = JSON.parse(raw);
      if (typeof j === 'string') return j.trim();
    } catch (e) { /* texto plano */ }
    return raw;
  }

  function leerJSON(clave) {
    try { return JSON.parse(localStorage.getItem(clave)) || null; } catch (e) { return null; }
  }

  const conectado = {
    github: () => !!leerTexto(CLAVES.github),
    slack: () => !!leerTexto(CLAVES.slack),
    hubspot: () => !!leerTexto(CLAVES.hubspot),
    dropbox: () => { const d = leerJSON(CLAVES.dropbox); return !!(d && d.refresh); }
  };

  function exigir(servicio, nombre) {
    if (!conectado[servicio]()) throw new Error(nombre + ' no está conectado. Conéctalo en Plugins.');
  }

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

  // ===== DROPBOX (PKCE: no necesita secreto) =====
  function base64url(bytes) {
    let s = '';
    bytes.forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function dropboxIniciarConexion(appKey) {
    const verificador = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificador));
    sessionStorage.setItem('aivana_dbx_verificador', verificador);
    sessionStorage.setItem('aivana_dbx_app', appKey);
    location.href = 'https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({
      client_id: appKey,
      response_type: 'code',
      code_challenge: base64url(new Uint8Array(hash)),
      code_challenge_method: 'S256',
      token_access_type: 'offline',
      redirect_uri: location.origin + '/'
    });
  }

  async function dropboxTerminarConexion() {
    const q = new URLSearchParams(location.search);
    if (!q.has('code') && !q.has('error')) return;
    history.replaceState({}, '', location.pathname);

    const verificador = sessionStorage.getItem('aivana_dbx_verificador');
    const appKey = sessionStorage.getItem('aivana_dbx_app');
    sessionStorage.removeItem('aivana_dbx_verificador');
    sessionStorage.removeItem('aivana_dbx_app');

    if (q.has('error')) { avisoConector('Dropbox no autorizó la conexión.'); return; }
    if (!verificador || !appKey) {
      avisoConector('No encontré los datos de Dropbox. Intenta conectar otra vez desde Plugins.');
      return;
    }
    try {
      const r = await fetchAnterior('https://api.dropboxapi.com/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: q.get('code'),
          grant_type: 'authorization_code',
          client_id: appKey,
          code_verifier: verificador,
          redirect_uri: location.origin + '/'
        })
      });
      if (!r.ok) throw new Error('Dropbox rechazó el código (' + r.status + ').');
      const j = await r.json();
      localStorage.setItem(CLAVES.dropbox, JSON.stringify({
        appKey,
        access: j.access_token,
        refresh: j.refresh_token,
        expira: Date.now() + (j.expires_in || 14400) * 1000 - 60000
      }));
      avisoConector('Dropbox conectado.');
    } catch (e) {
      avisoConector(e.message || 'No se pudo conectar con Dropbox.');
    }
    refrescarPills();
  }

  async function dropboxToken() {
    const d = leerJSON(CLAVES.dropbox);
    if (!d || !d.refresh) throw new Error('Dropbox no está conectado. Conéctalo en Plugins.');
    if (d.access && Date.now() < d.expira) return d.access;

    const r = await fetchAnterior('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: d.refresh, client_id: d.appKey })
    });
    if (!r.ok) {
      localStorage.removeItem(CLAVES.dropbox);
      throw new Error('La conexión con Dropbox venció. Reconéctala en Plugins.');
    }
    const j = await r.json();
    const nuevo = Object.assign({}, d, {
      access: j.access_token,
      expira: Date.now() + (j.expires_in || 14400) * 1000 - 60000
    });
    localStorage.setItem(CLAVES.dropbox, JSON.stringify(nuevo));
    return nuevo.access;
  }

  // ===== SLACK =====
  async function slackEnviar(a) {
    exigir('slack', 'Slack');
    const url = leerTexto(CLAVES.slack);
    const texto = String(a.texto || '').slice(0, 3000);
    if (!texto) throw new Error('El mensaje está vacío.');
    // no-cors: el navegador no puede leer la respuesta de Slack, así que no confirma la entrega.
    await fetchAnterior(url, { method: 'POST', mode: 'no-cors', body: JSON.stringify({ text: texto }) });
    return { enviado: true, aviso: 'No puedo confirmar la entrega desde el navegador. Revisa el canal de Slack.' };
  }

  // ===== GITHUB =====
  async function githubListar() {
    exigir('github', 'GitHub');
    const r = await fetchAnterior('https://api.github.com/user/repos?per_page=20&sort=updated', {
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + leerTexto(CLAVES.github) }
    });
    if (r.status === 401) throw new Error('El token de GitHub venció. Reconéctalo en Plugins.');
    if (!r.ok) throw new Error('GitHub respondió con error ' + r.status + '.');
    const lista = await r.json();
    return { repos: lista.map(x => ({ nombre: x.full_name, privado: x.private, actualizado: x.updated_at })) };
  }

  // ===== HUBSPOT =====
  async function hubspotBuscar(a) {
    exigir('hubspot', 'HubSpot');
    const consulta = String(a.consulta || '').trim().slice(0, 100);
    if (!consulta) throw new Error('Necesito un nombre, correo o empresa para buscar.');
    const r = await fetchAnterior('https://api.hubapi.com/crm/v3/objects/contacts/search', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + leerTexto(CLAVES.hubspot), 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: consulta, properties: ['firstname', 'lastname', 'email', 'phone', 'company'], limit: 5 })
    });
    if (r.status === 401) throw new Error('El token de HubSpot no es válido. Reconéctalo en Plugins.');
    if (r.status === 403) throw new Error('Falta el permiso de contactos en la app privada de HubSpot.');
    if (!r.ok) throw new Error('HubSpot respondió con error ' + r.status + '.');
    const j = await r.json();
    return {
      contactos: (j.results || []).map(c => {
        const p = c.properties || {};
        return {
          nombre: [p.firstname, p.lastname].filter(Boolean).join(' '),
          correo: p.email || '',
          telefono: p.phone || '',
          empresa: p.company || ''
        };
      })
    };
  }

  // ===== DROPBOX =====
  async function dropboxBuscar(a) {
    exigir('dropbox', 'Dropbox');
    const consulta = String(a.consulta || '').trim().slice(0, 200);
    if (!consulta) throw new Error('Necesito el nombre del archivo.');
    const token = await dropboxToken();
    const r = await fetchAnterior('https://api.dropboxapi.com/2/files/search_v2', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: consulta, options: { max_results: 10 } })
    });
    if (!r.ok) throw new Error('Dropbox respondió con error ' + r.status + '.');
    const j = await r.json();
    return {
      archivos: (j.matches || []).map(m => {
        const md = (m.metadata && m.metadata.metadata) || m.metadata || {};
        return { nombre: md.name || '', ruta: md.path_display || '', tipo: md['.tag'] || '' };
      })
    };
  }

  // ===== HERRAMIENTAS PARA LA IA =====
  const T = d => ({ type: 'string', description: d });
  function fn(nombre, descripcion, propiedades, requeridas) {
    return { type: 'function', function: { name: nombre, description: descripcion, parameters: { type: 'object', properties: propiedades, required: requeridas } } };
  }

  const HERRAMIENTAS = [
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
      servicio: 'dropbox',
      def: fn('dropbox_buscar',
        'Busca archivos en Dropbox del usuario por nombre.',
        { consulta: T('Parte del nombre del archivo') }, ['consulta']),
      ejecutar: dropboxBuscar
    }
  ];

  // ===== PUENTE CON DEEPSEEK =====
  // Este wrapper debe ir al final de la lista de scripts.
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url !== URL_DEEPSEEK || !init || typeof init.body !== 'string') return fetchAnterior(input, init);

    let cuerpo;
    try { cuerpo = JSON.parse(init.body); } catch (e) { return fetchAnterior(input, init); }

    const aplica =
      cuerpo.model === 'deepseek-chat' &&
      !cuerpo.stream &&
      Array.isArray(cuerpo.messages) &&
      Array.isArray(cuerpo.tools) &&
      cuerpo.tools.some(t => t.function && t.function.name === 'buscar_web');
    if (!aplica) return fetchAnterior(input, init);

    const activas = HERRAMIENTAS.filter(h => conectado[h.servicio]());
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

  // ===== DEFINICIÓN DE CADA SERVICIO (pasos y acciones del modal) =====
  const SERVICIOS = {
    github: {
      titulo: 'GitHub',
      pasos: [
        'Entra a GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens.',
        'Pulsa Generate new token. En Repository access elige All repositories o solo los que quieras.',
        'En Repository permissions busca Contents y ponlo en Read and write.',
        'Copia el token y pégalo aquí. Se guarda una sola vez en este navegador.'
      ],
      etiqueta: 'Token de GitHub',
      async guardar(v) {
        const r = await fetchAnterior('https://api.github.com/user', {
          headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + v }
        });
        if (r.status === 401) throw new Error('GitHub no reconoce ese token.');
        if (!r.ok) throw new Error('GitHub respondió con error ' + r.status + '.');
        const j = await r.json();
        localStorage.setItem(CLAVES.github, v);
        return 'GitHub conectado como ' + j.login + '.';
      },
      desconectar() { localStorage.removeItem(CLAVES.github); }
    },

    slack: {
      titulo: 'Slack',
      pasos: [
        'Entra a api.slack.com/apps → Create New App → From scratch. Elige tu espacio de trabajo.',
        'En el menú izquierdo abre Incoming Webhooks y activa el interruptor.',
        'Pulsa Add New Webhook to Workspace y elige el canal donde llegarán los mensajes.',
        'Copia la URL (empieza con https://hooks.slack.com/services/) y pégala aquí.',
        'Nota: el webhook solo envía mensajes a ese canal. No puede leer mensajes.'
      ],
      etiqueta: 'URL del webhook de Slack',
      async guardar(v) {
        if (!/^https:\/\/hooks\.slack\.com\/services\//.test(v)) {
          throw new Error('La URL debe empezar con https://hooks.slack.com/services/');
        }
        localStorage.setItem(CLAVES.slack, v);
        await slackEnviar({ texto: 'Aivana quedó conectada a este canal.' });
        return 'Webhook guardado. Revisa tu canal de Slack: debería llegar un mensaje de prueba.';
      },
      desconectar() { localStorage.removeItem(CLAVES.slack); }
    },

    hubspot: {
      titulo: 'HubSpot',
      pasos: [
        'Entra a HubSpot → Settings (el engranaje) → Integrations → Private Apps.',
        'Pulsa Create a private app. En Scopes marca crm.objects.contacts.read.',
        'Termina de crearla y copia el Access token. Empieza con pat-.',
        'Pégalo aquí.'
      ],
      etiqueta: 'Access token de HubSpot',
      async guardar(v) {
        const r = await fetchAnterior('https://api.hubapi.com/crm/v3/objects/contacts?limit=1', {
          headers: { Authorization: 'Bearer ' + v }
        });
        if (r.status === 401) throw new Error('HubSpot no reconoce ese token.');
        if (r.status === 403) throw new Error('El token no tiene el permiso crm.objects.contacts.read.');
        if (!r.ok) throw new Error('HubSpot respondió con error ' + r.status + '.');
        localStorage.setItem(CLAVES.hubspot, v);
        return 'HubSpot conectado.';
      },
      desconectar() { localStorage.removeItem(CLAVES.hubspot); }
    },

    dropbox: {
      titulo: 'Dropbox',
      pasos: [
        'Entra a dropbox.com/developers/apps → Create app.',
        'Elige Scoped access y Full Dropbox. Ponle un nombre cualquiera.',
        'En Permissions marca files.metadata.read y files.content.read, y pulsa Submit.',
        'En Settings → Redirect URIs agrega exactamente http://127.0.0.1:5500/ y pulsa Add. Si usas Netlify, agrega también tu URL con / al final.',
        'Copia la App key de la pestaña Settings y pégala aquí. Te llevará a Dropbox para autorizar.'
      ],
      etiqueta: 'App key de Dropbox',
      campoInicial: () => (leerJSON(CLAVES.dropbox) || {}).appKey || '',
      async guardar(v) {
        if (!/^[a-z0-9]{10,}$/i.test(v)) throw new Error('La App key solo tiene letras y números.');
        await dropboxIniciarConexion(v);
        return 'Te estoy llevando a Dropbox para autorizar…';
      },
      desconectar() { localStorage.removeItem(CLAVES.dropbox); }
    }
  };

  // ===== MODAL =====
  let servicioActual = null;

  function construirModal() {
    const fondo = document.createElement('div');
    fondo.id = 'cx-fondo';
    fondo.hidden = true;
    fondo.innerHTML = `
      <div class="cx-caja" role="dialog" aria-modal="true">
        <div class="cx-cab"><span id="cx-titulo"></span><button type="button" id="cx-cerrar" aria-label="Cerrar">✕</button></div>
        <ol class="cx-pasos" id="cx-pasos"></ol>
        <label class="cx-etiqueta" id="cx-etiqueta" for="cx-campo"></label>
        <input id="cx-campo" class="cx-campo" autocomplete="off" spellcheck="false">
        <div id="cx-msg" class="cx-msg"></div>
        <div class="cx-acciones">
          <button type="button" class="cx-sec" id="cx-desconectar" hidden>Desconectar</button>
          <button type="button" class="cx-pri" id="cx-guardar">Conectar</button>
        </div>
      </div>`;
    document.body.appendChild(fondo);

    $('cx-cerrar').addEventListener('click', cerrarModal);
    $('cx-guardar').addEventListener('click', guardarModal);
    $('cx-desconectar').addEventListener('click', desconectarModal);
    fondo.addEventListener('click', e => { if (e.target === fondo) cerrarModal(); });
  }

  function abrirModal(clave) {
    const s = SERVICIOS[clave];
    const ya = conectado[clave]();
    servicioActual = clave;

    $('cx-titulo').textContent = s.titulo;
    const lista = $('cx-pasos');
    lista.replaceChildren();
    s.pasos.forEach(p => {
      const li = document.createElement('li');
      li.textContent = p;
      lista.appendChild(li);
    });
    $('cx-etiqueta').textContent = s.etiqueta;
    $('cx-campo').value = s.campoInicial ? s.campoInicial() : '';
    $('cx-msg').textContent = ya ? 'Ya está conectado. Puedes cambiar el dato o desconectarlo.' : '';
    $('cx-desconectar').hidden = !ya;
    $('cx-guardar').disabled = false;
    $('cx-guardar').textContent = ya ? 'Actualizar' : 'Conectar';
    $('cx-fondo').hidden = false;
    $('cx-campo').focus();
  }

  function cerrarModal() {
    $('cx-fondo').hidden = true;
    servicioActual = null;
    refrescarPills();
  }

  async function guardarModal() {
    const valor = $('cx-campo').value.trim();
    if (!valor) {
      $('cx-msg').textContent = 'Pega el dato que pide arriba.';
      return;
    }
    const btn = $('cx-guardar');
    btn.disabled = true;
    $('cx-msg').textContent = 'Conectando…';
    const clave = servicioActual;
    try {
      const texto = await SERVICIOS[clave].guardar(valor);
      $('cx-msg').textContent = texto;
      refrescarPills();
      setTimeout(() => { if (servicioActual === clave) cerrarModal(); }, 3500);
    } catch (e) {
      $('cx-msg').textContent = e.message || 'No se pudo conectar.';
    }
    btn.disabled = false;
  }

  function desconectarModal() {
    SERVICIOS[servicioActual].desconectar();
    $('cx-msg').textContent = 'Desconectado.';
    $('cx-desconectar').hidden = true;
    $('cx-guardar').textContent = 'Conectar';
    refrescarPills();
  }

  // ===== TARJETAS DEL PANEL =====
  function refrescarPills() {
    document.querySelectorAll('#pl-grid .pl-card').forEach(card => {
      const clave = NOMBRE_A_SERVICIO[card.querySelector('.pl-nombre')?.textContent.trim()];
      if (!clave) return;
      const pill = card.querySelector('.pl-estado');
      if (!pill) return;
      const ok = conectado[clave]();
      pill.textContent = ok ? 'Conectado' : 'Sin conectar';
      pill.classList.toggle('pl-activo', ok);
    });
  }

  // Captura antes que el listener de la tarjeta: abre el modal en lugar de "Próximamente".
  document.addEventListener('click', e => {
    const card = e.target.closest && e.target.closest('#pl-grid .pl-card');
    if (!card) return;
    const clave = NOMBRE_A_SERVICIO[card.querySelector('.pl-nombre')?.textContent.trim()];
    if (!clave) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    abrirModal(clave);
  }, true);

  function iniciar() {
    construirModal();

    const grid = document.getElementById('pl-grid');
    if (grid) new MutationObserver(refrescarPills).observe(grid, { childList: true });

    document.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('#abrir-plugins')) setTimeout(refrescarPills, 60);
    });

    refrescarPills();
    dropboxTerminarConexion();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();