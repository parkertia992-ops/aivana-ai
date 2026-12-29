(function () {
  'use strict';

  const URL_DEEPSEEK = 'https://api.deepseek.com/chat/completions';
  const fetchAnterior = window.fetch;
  const CLAVE_GOOGLE = 'aivana_google_token';
  const CLAVE_GITHUB = 'aivana_github_token';

  const MAX_ZIP_MB = 50;
  const MAX_ARCHIVOS = 80;
  const MAX_ARCHIVO_MB = 5;

  // Archivos que nunca se suben: dependencias, control de versiones y secretos.
  const IGNORAR = /(^|\/)(node_modules|\.git|__MACOSX)(\/|$)|(^|\/)\.env(\.|$)|\.pem$|\.key$|id_rsa/i;

  let zipActual = null; // { nombre, tamano, original, entradas: [{ruta, entrada}], omitidos }

  // ===== CARGAR EL ZIP =====
  async function cargarZip(file) {
    if (!/\.zip$/i.test(file.name)) throw new Error('Solo acepto archivos .zip');
    if (file.size > MAX_ZIP_MB * 1024 * 1024) throw new Error('El .zip pasa de ' + MAX_ZIP_MB + ' MB');
    if (!window.JSZip) throw new Error('No cargó el lector de .zip. Recarga la página con Ctrl+F5.');

    const zip = await window.JSZip.loadAsync(file);
    const rutas = Object.keys(zip.files).filter(r => !zip.files[r].dir);

    // Si todo está dentro de una sola carpeta raíz, se quita para no duplicarla.
    const primeros = new Set(rutas.map(r => r.split('/')[0]));
    const raiz = primeros.size === 1 && rutas.every(r => r.includes('/')) ? [...primeros][0] + '/' : '';

    const entradas = [];
    const omitidos = [];
    for (const r of rutas) {
      const ruta = raiz ? r.slice(raiz.length) : r;
      if (!ruta) continue;
      if (/(^|\/)\.\.(\/|$)/.test(ruta) || ruta.startsWith('/') || IGNORAR.test(ruta)) {
        omitidos.push(ruta);
        continue;
      }
      entradas.push({ ruta, entrada: zip.files[r] });
    }
    if (!entradas.length) throw new Error('El .zip no tiene archivos utilizables');

    zipActual = { nombre: file.name, tamano: file.size, original: file, entradas, omitidos };
    return zipActual;
  }

  function exigirZip() {
    if (!zipActual) throw new Error('Todavía no hay un .zip cargado. Súbelo desde Plugins → Cargar .zip.');
    return zipActual;
  }

  // ===== GOOGLE =====
  function tokenGoogle() {
    try {
      const t = JSON.parse(localStorage.getItem(CLAVE_GOOGLE));
      if (t && t.token && Date.now() < t.expira) return t.token;
    } catch (e) { /* sin token */ }
    throw new Error('Google no está conectado o la conexión venció. Conéctalo en Plugins.');
  }

  async function driveSubirZip(a) {
    const z = exigirZip();
    const token = tokenGoogle();

    let nombre = String(a.nombre || z.nombre).trim().slice(0, 200) || z.nombre;
    if (!/\.zip$/i.test(nombre)) nombre += '.zip';

    const limite = 'aivanazip' + Date.now();
    const meta = { name: nombre, mimeType: 'application/zip' };
    const cuerpo = new Blob([
      `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
      `--${limite}\r\nContent-Type: application/zip\r\n\r\n`,
      z.original,
      `\r\n--${limite}--`
    ]);

    const resp = await fetchAnterior(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
      {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': `multipart/related; boundary=${limite}` },
        body: cuerpo
      }
    );
    if (resp.status === 401) {
      localStorage.removeItem(CLAVE_GOOGLE);
      throw new Error('La conexión con Google venció. Reconéctala en Plugins.');
    }
    if (resp.status === 403) throw new Error('Google no permite subir a Drive. Revisa que la Drive API esté activada y que diste permiso.');
    if (!resp.ok) throw new Error('Drive respondió con error ' + resp.status + '.');

    const d = await resp.json();
    return { subido: true, nombre: d.name, enlace: d.webViewLink };
  }
async function driveSubirRepositorioZip(a = {}) {
  const datos = window.aivanaObtenerDatosRepo?.();

  if (!datos?.nombre) {
    throw new Error("No hay un repositorio de GitHub cargado en esta conversación.");
  }

  const repo = String(datos.nombre).trim();
  const rama = String(datos.rama || "main").trim();

  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    throw new Error("El nombre del repositorio no es válido.");
  }

  const tokenGH = tokenGithub();
  const tokenDrive = tokenGoogle();

  const url =
    "https://api.github.com/repos/" +
    repo.split("/").map(encodeURIComponent).join("/") +
    "/zipball/" +
    encodeURIComponent(rama);

  const descarga = await fetchAnterior(url, {
    method: "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + tokenGH,
      "X-GitHub-Api-Version": "2022-11-28"
    }
  });

  if (!descarga.ok) {
    throw new Error(
      "GitHub no pudo entregar el ZIP. HTTP " + descarga.status
    );
  }

  const archivoZip = await descarga.blob();

  if (!archivoZip.size) {
    throw new Error("GitHub devolvió un ZIP vacío.");
  }

  if (archivoZip.size > MAX_ZIP_MB * 1024 * 1024) {
    throw new Error(
      "El ZIP supera el límite de " + MAX_ZIP_MB + " MB."
    );
  }

  const nombreRepo = repo.split("/")[1];
  const nombre = String(a.nombre || nombreRepo + ".zip")
    .trim()
    .slice(0, 200);

  const limite = "aivana_repo_" + Date.now();

  const metadata = {
    name: /\.zip$/i.test(nombre) ? nombre : nombre + ".zip",
    mimeType: "application/zip"
  };

  const cuerpo = new Blob([
    `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
    JSON.stringify(metadata),
    `\r\n--${limite}\r\nContent-Type: application/zip\r\n\r\n`,
    archivoZip,
    `\r\n--${limite}--`
  ]);

  const subida = await fetchAnterior(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + tokenDrive,
        "Content-Type": "multipart/related; boundary=" + limite
      },
      body: cuerpo
    }
  );

  if (subida.status === 401) {
    localStorage.removeItem(CLAVE_GOOGLE);
    throw new Error("La conexión con Google venció. Reconéctala.");
  }

  if (subida.status === 403) {
    throw new Error("Google Drive rechazó la subida. Revisa los permisos.");
  }

  if (!subida.ok) {
    throw new Error("Google Drive respondió HTTP " + subida.status + ".");
  }

  const resultado = await subida.json();

  return {
    subido: true,
    repositorio: repo,
    nombre: resultado.name,
    tamano: archivoZip.size,
    enlace: resultado.webViewLink
  };
}

window.aivanaSubirRepositorioZip = driveSubirRepositorioZip;
  // ===== GITHUB =====
  function tokenGithub() {
    let t = localStorage.getItem(CLAVE_GITHUB) || '';
    try {
      const j = JSON.parse(t);
      if (typeof j === 'string') t = j;
      else if (j && j.token) t = j.token;
    } catch (e) { /* token en texto plano */ }
    t = String(t).trim();
    if (!t) throw new Error('No hay token de GitHub guardado. Guárdalo primero desde Aivana, en la parte de GitHub.');
    return t;
  }

  async function github(ruta, opciones = {}) {
    const resp = await fetchAnterior('https://api.github.com' + ruta, {
      method: opciones.method || 'GET',
      body: opciones.body,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + tokenGithub(),
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      }
    });
    if (!resp.ok) {
      const mensajes = {
        401: 'El token de GitHub no es válido o ya venció.',
        403: 'El token no tiene permiso para escribir en ese repositorio.',
        404: 'No encontré el repositorio o tu token no tiene acceso.',
        409: 'GitHub rechazó el cambio por conflicto. Intenta de nuevo.',
        422: 'GitHub rechazó los datos del cambio. Revisa la rama.'
      };
      throw new Error(mensajes[resp.status] || ('GitHub respondió con error ' + resp.status + '.'));
    }
    return resp.json();
  }

  async function githubSubirZip(a) {
    const z = exigirZip();

    const repo = String(a.repo || '').trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
      throw new Error('Necesito el repositorio en formato dueño/nombre, por ejemplo usuario/mi-repo.');
    }

    const carpeta = String(a.carpeta || '').trim().replace(/^\/+|\/+$/g, '');
    if (carpeta.includes('..')) throw new Error('La carpeta no es válida.');
    if (z.entradas.length > MAX_ARCHIVOS) {
      throw new Error('El .zip tiene ' + z.entradas.length + ' archivos. El máximo es ' + MAX_ARCHIVOS + '.');
    }

    const info = await github('/repos/' + repo);
    const rama = String(a.rama || info.default_branch || 'main').trim();
    const ramaSegura = rama.split('/').map(encodeURIComponent).join('/');
    const mensaje = String(a.mensaje || 'Subido desde Aivana').slice(0, 200);

    // Un solo commit: primero se crean los blobs, luego el árbol, luego el commit, y al final se mueve la rama.
    const ref = await github('/repos/' + repo + '/git/ref/heads/' + ramaSegura);
    const commitBase = ref.object.sha;
    const commitActual = await github('/repos/' + repo + '/git/commits/' + commitBase);
    const arbolBase = commitActual.tree.sha;

    const arbol = [];
    const saltados = [];
    for (const e of z.entradas) {
      const base64 = await e.entrada.async('base64');
      if (base64.length * 0.75 > MAX_ARCHIVO_MB * 1024 * 1024) {
        saltados.push(e.ruta);
        continue;
      }
      const blob = await github('/repos/' + repo + '/git/blobs', {
        method: 'POST',
        body: JSON.stringify({ content: base64, encoding: 'base64' })
      });
      arbol.push({ path: carpeta ? carpeta + '/' + e.ruta : e.ruta, mode: '100644', type: 'blob', sha: blob.sha });
    }
    if (!arbol.length) throw new Error('No quedó ningún archivo para subir.');

    const nuevoArbol = await github('/repos/' + repo + '/git/trees', {
      method: 'POST',
      body: JSON.stringify({ base_tree: arbolBase, tree: arbol })
    });
    const nuevoCommit = await github('/repos/' + repo + '/git/commits', {
      method: 'POST',
      body: JSON.stringify({ message: mensaje, tree: nuevoArbol.sha, parents: [commitBase] })
    });
    await github('/repos/' + repo + '/git/refs/heads/' + ramaSegura, {
      method: 'PATCH',
      body: JSON.stringify({ sha: nuevoCommit.sha })
    });

    return {
      subido: true,
      repo,
      rama,
      archivos: arbol.length,
      saltados: saltados.slice(0, 10),
      commit: nuevoCommit.sha.slice(0, 7),
      enlace: 'https://github.com/' + repo + '/tree/' + rama + (carpeta ? '/' + carpeta : '')
    };
  }

  // ===== HERRAMIENTAS PARA LA IA =====
  const T = d => ({ type: 'string', description: d });
  function fn(nombre, descripcion, propiedades, requeridas) {
    return { type: 'function', function: { name: nombre, description: descripcion, parameters: { type: 'object', properties: propiedades, required: requeridas } } };
  }

  const DEFS = [
    {
      def: fn('zip_ver_contenido',
        'Muestra qué archivos tiene el .zip que el usuario cargó. Úsala si pregunta qué trae el zip o antes de publicarlo si no sabes qué hay dentro.',
        {}, []),
      ejecutar: async () => {
        const z = exigirZip();
        return {
          nombre: z.nombre,
          archivos: z.entradas.length,
          rutas: z.entradas.slice(0, 200).map(e => e.ruta),
          omitidos_por_seguridad: z.omitidos.slice(0, 20)
        };
      }
    },
    {
      def: fn('github_subir_zip',
        'Publica el .zip cargado en un repositorio de GitHub del usuario, en un solo commit. Úsala cuando pida subir, publicar o guardar el zip en GitHub. Si el usuario no dijo el repositorio, pregúntalo antes.',
        {
          repo: T('Repositorio en formato dueño/nombre, por ejemplo usuario/mi-repo'),
          carpeta: T('Carpeta dentro del repositorio. Vacío = raíz del repositorio.'),
          rama: T('Rama donde se sube. Vacío = la rama principal.'),
          mensaje: T('Mensaje del commit. Opcional.')
        },
        ['repo']),
      ejecutar: githubSubirZip
    },
    {
      def: fn('drive_subir_zip',
        'Sube el .zip cargado a Google Drive del usuario, tal como está. Úsala cuando pida subir, guardar o publicar el zip en Drive.',
        { nombre: T('Nombre del archivo en Drive. Opcional.') },
        []),
      ejecutar: driveSubirZip
    }
  ];

  const MAPA = {};
  DEFS.forEach(d => { MAPA[d.def.function.name] = d.ejecutar; });

  // ===== PUENTE CON DEEPSEEK =====
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url !== URL_DEEPSEEK || !init || typeof init.body !== 'string' || !zipActual) {
      return fetchAnterior(input, init);
    }

    let cuerpo;
    try { cuerpo = JSON.parse(init.body); } catch (e) { return fetchAnterior(input, init); }

    const aplica =
      cuerpo.model === 'deepseek-chat' &&
      !cuerpo.stream &&
      Array.isArray(cuerpo.messages) &&
      Array.isArray(cuerpo.tools) &&
      cuerpo.tools.some(t => t.function && t.function.name === 'buscar_web');
    if (!aplica) return fetchAnterior(input, init);

    const nombres = cuerpo.tools.map(t => t.function && t.function.name);
    cuerpo.tools = cuerpo.tools.concat(DEFS.map(d => d.def).filter(d => !nombres.includes(d.function.name)));

    // Aviso de contexto: la IA sabe que hay un zip cargado, sin recibir su contenido.
    cuerpo.messages.splice(Math.max(cuerpo.messages.length - 1, 0), 0, {
      role: 'system',
      content: 'El usuario cargó un archivo .zip llamado "' + zipActual.nombre + '" con ' + zipActual.entradas.length +
        ' archivos. Si pide publicarlo, usa github_subir_zip (GitHub) o drive_subir_zip (Google Drive). Si no dice dónde, pregúntale.'
    });

    for (let vuelta = 0; vuelta < 5; vuelta++) {
      const resp = await fetchAnterior(input, Object.assign({}, init, { body: JSON.stringify(cuerpo) }));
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
      choices: [{ message: { role: 'assistant', content: 'Ya hice demasiados pasos con el .zip. Dime qué quieres que haga ahora.' } }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

 
  // ===== ZIP DESDE EL CLIP DEL CHAT =====
  function avisoZip(texto) {
    let t = document.getElementById('zp-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'zp-toast';
      t.style.cssText = 'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9500;' +
        'background:#111;color:#fff;padding:10px 14px;border-radius:12px;font-size:13px;max-width:90vw;';
      document.body.appendChild(t);
    }
    t.textContent = texto;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.remove(), 6000);
  }

  // Captura en fase de captura: si el archivo es .zip, lo toma aquí y evita el aviso de "tipo no soportado".
  // Los demás archivos siguen su camino normal.
  document.addEventListener('change', async (e) => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'file') return;
    const file = input.files && input.files[0];
    if (!file || !/\.zip$/i.test(file.name)) return;

    e.stopImmediatePropagation();
    try {
      const z = await cargarZip(file);
      const estado = document.getElementById('zp-estado');
      if (estado) estado.textContent = 'Cargado: ' + z.nombre + ' (' + z.entradas.length + ' archivos). Pídele a Aivana que lo publique.';
      const quitar = document.getElementById('zp-quitar');
      if (quitar) quitar.hidden = false;
      avisoZip('Zip listo: ' + z.nombre + '. Pídele a Aivana que lo publique.');
    } catch (err) {
      avisoZip(err.message || 'No pude leer el .zip.');
    }
    input.value = '';
  }, true);
 
})();
