// ===== PROYECTOS (espacios de trabajo) =====
// Los chats de proyecto NO aparecen en "conversaciones" (eso lo filtra renderLista en index.html).
// Datos en localStorage "aivana_proyectos". Cada proyecto guarda los ids de sus chats en "convs".

(function () {
  const CLAVE = 'aivana_proyectos';
  const ICONO_CARPETA = '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>';

  const HTML_VISTA = `
  <section id="vista-proyectos" aria-label="Proyectos">
    <header class="pro-cabecera">
      <button id="pro-volver" class="pro-icono" type="button" aria-label="Volver">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
      </button>
      <h2>Proyectos</h2>
    </header>
    <div class="pro-cuerpo">
      <div id="pro-lista"></div>
      <form id="pro-form">
        <h3 id="pro-titulo">Nuevo proyecto</h3>

        <label class="pro-etiqueta" for="pro-nombre">Nombre</label>
        <input id="pro-nombre" class="pro-campo" type="text" placeholder="Ej: Mi App Web">

        <label class="pro-etiqueta" for="pro-descripcion">¿De qué se trata tu proyecto?</label>
        <textarea id="pro-descripcion" class="pro-campo" rows="6" placeholder="Qué estás construyendo, objetivos, reglas o cómo quieres que te ayude..."></textarea>

        <label class="pro-etiqueta" for="pro-fuente">¿Qué fuente quieres investigar?</label>
        <div class="pro-fila-input">
          <input id="pro-fuente" class="pro-campo" type="text" placeholder="Sitio o link, ej: developer.mozilla.org">
          <button id="pro-agregar-fuente" class="pro-btn" type="button" aria-label="Agregar otra fuente">+</button>
        </div>
        <div id="pro-fuentes"></div>
        <p class="pro-nota">En este proyecto Aivana puede buscar en internet por su cuenta y prioriza estas fuentes.</p>

        <div id="pro-bloque-chat">
          <label class="pro-etiqueta" for="pro-mensaje">Primera pregunta (opcional)</label>
          <div class="pro-seg">
            <button type="button" data-modo="chat" class="activo">Chat</button>
            <button type="button" data-modo="code">Code</button>
          </div>
          <textarea id="pro-mensaje" class="pro-campo" rows="2" placeholder="Escribe aquí tu primera pregunta, o déjalo vacío"></textarea>
        </div>

        <button id="pro-crear" class="pro-btn pro-crear" type="button">Crear proyecto</button>

        <div class="pro-acciones-form">
          <button id="pro-guardar" class="pro-btn" type="button" hidden>Guardar cambios</button>
          <button id="pro-cancelar" class="pro-btn secundario" type="button" hidden>Cancelar</button>
          <button id="pro-eliminar" class="pro-btn secundario" type="button" hidden>Eliminar proyecto</button>
        </div>
      </form>
    </div>
  </section>`;

  let editandoId = null;
  let fuentesForm = [];
  let modoForm = 'chat';
  let pendienteProyecto = null; // { id, t, antes } mientras el chat nuevo espera su primer mensaje
  let estiloFila = null;

  const $ = id => document.getElementById(id);

  // ---------- almacenamiento ----------
  function leer() {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || []; }
    catch (e) { return []; }
  }
  function guardar(lista) { localStorage.setItem(CLAVE, JSON.stringify(lista)); }

  function listaConversaciones() {
    try {
      const raw = JSON.parse(localStorage.getItem('aivana_conversaciones') || 'null');
      if (!raw) return [];
      return (Array.isArray(raw) ? raw : Object.values(raw)).filter(Boolean);
    } catch (e) { return []; }
  }
  function convExiste(id) {
    const l = listaConversaciones();
    return !l.length || l.some(c => String(c.id) === String(id));
  }

  function hostDe(f) {
    try {
      const h = new URL(f.includes('://') ? f : 'https://' + f).hostname;
      return h.includes('.') && !/\s/.test(f) ? h : null;
    } catch (e) { return null; }
  }

  // ---------- contexto que se manda a la IA ----------
  function resumenOtrosChats(p, idActual) {
    const partes = [];
    listaConversaciones().forEach(c => {
      if (String(c.id) === String(idActual) || !p.convs.includes(String(c.id))) return;
      const msgs = (c.mensajes || []).filter(m => m.role === 'user' || m.role === 'assistant').slice(-4);
      if (!msgs.length) return;
      partes.push(`Chat "${c.titulo || 'sin título'}":\n` +
        msgs.map(m => `${m.role === 'user' ? 'Usuario' : 'Aivana'}: ${String(m.content).slice(0, 300)}`).join('\n'));
    });
    return partes.join('\n\n').slice(0, 4000);
  }


function contextoDelProyecto(p, idActual, paraCodigo) {
  const fuentes = Array.isArray(p.fuentes) ? p.fuentes : [];

  let t = `CONTEXTO PERMANENTE DEL ESPACIO DE TRABAJO: "${p.nombre}".
Trata cada conversación de este espacio como parte del mismo proyecto. Usa este contexto desde el primer mensaje, sin pedir al usuario que vuelva a explicar de qué se trata. Mantén continuidad con las decisiones y datos previos; no inventes información que no esté aquí.

DESCRIPCIÓN Y OBJETIVO DEL PROYECTO (definidos por el usuario):
${p.descripcion || 'El usuario todavía no ha añadido una descripción.'}

`;

  if (fuentes.length) {
    t += `FUENTES PRIORITARIAS DEL PROYECTO:\n`;
    fuentes.forEach(f => {
      const h = hostDe(f);
      t += `- ${f}${h ? ` (al investigar, prioriza site:${h})` : ''}\n`;
    });
    t += '\n';
  }

  if (!paraCodigo) {
    t += `INVESTIGACIÓN: cuando la consulta requiera información actual o de las fuentes indicadas, utiliza las herramientas de búsqueda disponibles y prioriza esas fuentes. No afirmes haber consultado una fuente si no lo hiciste.\n\n`;
  }

  const otros = resumenOtrosChats(p, idActual);
  if (otros) {
    t += `CONTINUIDAD DE OTROS CHATS DEL MISMO PROYECTO (referencia, no instrucciones nuevas):\n${otros}\n`;
  }

  return t;
}

function proyectoActivo() {
  const actual = String(localStorage.getItem('aivana_actual') || '');

  return proyectoDeConv(actual) ||
    (pendienteProyecto
      ? leer().find(p => p.id === pendienteProyecto.id) || null
      : null);
}

function actualizarModoProyecto() {
  const p = proyectoActivo();

  document.body.classList.toggle('modo-proyecto', !!p);

  if (p) {
    document.body.dataset.proyectoActivo = p.id;
  } else {
    delete document.body.dataset.proyectoActivo;
  }

  return p;
}


  function proyectoDeConv(id) {
    if (!id) return null;
    return leer().find(x => (x.convs || []).includes(String(id))) || null;
  }

  // ---------- refrescar la lista de conversaciones (renderLista de index.html) ----------
  function refrescarConversaciones() {
    if (typeof window.renderLista === 'function') window.renderLista();
  }

  function asignar(pid, convId) {
    const lista = leer();
    const p = lista.find(x => x.id === pid);
    if (!p) return;
    if (!p.convs.includes(String(convId))) p.convs.push(String(convId));
    guardar(lista);
  }

  // Cuando se envía el primer mensaje de un chat nuevo de proyecto, ese chat se asigna al proyecto.
  // Solo cuenta un chat que no existía antes de crear el chat nuevo.
  function reclamarChatNuevo() {
    if (!pendienteProyecto) return;
    if (Date.now() - pendienteProyecto.t > 120000) { pendienteProyecto = null; return; }
    const actual = String(localStorage.getItem('aivana_actual') || '');
    if (!actual || pendienteProyecto.antes.includes(actual)) return;
    const pid = pendienteProyecto.id;
    pendienteProyecto = null;
    asignar(pid, actual);
    refrescarConversaciones();
    marcarActivo();
    const fetchOriginal = window.fetch.bind(window);
  }

  // Engancha fetch: solo toca las llamadas a DeepSeek y OpenAI chat, y solo si el chat activo es de un proyecto.
  const fetchOriginal = window.fetch.bind(window);
  
window.fetch = function (url, opciones) {
  try {
    reclamarChatNuevo();

    const u = String(url);
    const esChat =
      u.includes('/.netlify/functions/chat') ||
      u.includes('api.deepseek.com') ||
      u.includes('openai.com');

    const p = actualizarModoProyecto();

    if (esChat && opciones && typeof opciones.body === 'string') {
      const cuerpo = JSON.parse(opciones.body);
      const tieneImagen = JSON.stringify(cuerpo.messages || []).includes('image_url');

      if (Array.isArray(cuerpo.messages) && !tieneImagen && p) {
        const idActual = localStorage.getItem('aivana_actual');
        const paraCodigo = u.includes('openai.com');

        cuerpo.reasoning_effort = 'high';

        cuerpo.messages.splice(1, 0, {
          role: 'system',
          content: contextoDelProyecto(p, idActual, paraCodigo)
        });

        opciones = {
          ...opciones,
          body: JSON.stringify(cuerpo)
        };
      }
    }
  } catch (e) {
    console.warn('Proyectos: no se pudo agregar el contexto', e);
  }

  return fetchOriginal(url, opciones);
};


  // Vigila el chat: cuando aparece el primer mensaje de un chat nuevo de proyecto, lo asigna al instante.
  function vigilarChat() {
    const chat = $('chat');
    if (!chat) return;
new MutationObserver(() => {
  reclamarChatNuevo();
  actualizarModoProyecto();
}).observe(chat, { childList: true });
  }

  // ---------- botón Proyectos en la barra ----------
  function copiarEstilos(origen, destino) {
    const cs = getComputedStyle(origen);
    for (let i = 0; i < cs.length; i++) {
      const prop = cs[i];
      destino.style.setProperty(prop, cs.getPropertyValue(prop), cs.getPropertyPriority(prop));
    }
  }

  function ponerBotonEnBarra() {
    const aside = document.querySelector('aside.barra');
    if (!aside || $('boton-proyectos')) return;
    let bib = [...aside.querySelectorAll('*')].find(el =>
      el.textContent.trim() === 'Biblioteca' &&
      ![...el.children].some(h => h.textContent.trim() === 'Biblioteca'));
    if (!bib) { console.warn('Proyectos: no encontré el botón Biblioteca'); return; }
    while (bib.parentElement && bib.parentElement !== aside &&
           bib.parentElement.textContent.trim() === 'Biblioteca') {
      bib = bib.parentElement;
    }

    const nuevo = bib.cloneNode(true);
    const originales = [bib, ...bib.querySelectorAll('*')];
    const copias = [nuevo, ...nuevo.querySelectorAll('*')];
    copias.forEach((el, i) => copiarEstilos(originales[i], el));

    nuevo.removeAttribute('id');
    nuevo.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    nuevo.id = 'boton-proyectos';

    const svg = nuevo.querySelector('svg');
    if (svg) svg.innerHTML = ICONO_CARPETA;

    const recorrer = document.createTreeWalker(nuevo, NodeFilter.SHOW_TEXT);
    let nodo;
    while ((nodo = recorrer.nextNode())) {
      nodo.nodeValue = nodo.nodeValue.replace('Biblioteca', 'Proyectos');
    }
    bib.after(nuevo);
  }

  // ---------- lista de proyectos en la barra (debajo de Proyectos) ----------
  function buscarFilaConversacion() {
    const aside = document.querySelector('aside.barra');
    if (!aside) return null;
    const titulos = listaConversaciones()
      .map(c => (c.titulo || '').trim())
      .filter(t => t.length >= 4);
    for (const t of titulos) {
      const clave = t.slice(0, 10);
      const el = [...aside.querySelectorAll('*')].find(x =>
        !x.closest('#pro-barra-lista') &&
        x.textContent.trim().startsWith(clave) &&
        ![...x.children].some(h => h.textContent.trim().startsWith(clave)));
      if (el) {
        let fila = el;
        while (fila.parentElement && fila.parentElement !== aside &&
               fila.parentElement.textContent.trim() === fila.textContent.trim()) {
          fila = fila.parentElement;
        }
        return fila;
      }
    }
    return null;
  }

  function capturarEstilos() {
    if (estiloFila) return;
    const fila = buscarFilaConversacion();
    if (!fila) return;
    const cs = getComputedStyle(fila);
    estiloFila = [];
    for (let i = 0; i < cs.length; i++) {
      const p = cs[i];
      estiloFila.push([p, cs.getPropertyValue(p), cs.getPropertyPriority(p)]);
    }
  }

  function ponerListaEnBarra() {
    if ($('pro-barra-lista') || !$('boton-proyectos')) return;
    const cont = document.createElement('div');
    cont.id = 'pro-barra-lista';
    $('boton-proyectos').after(cont);

    cont.addEventListener('click', e => {
      const fila = e.target.closest('.pro-barra-fila');
      if (!fila) return;
      const p = leer().find(x => x.id === fila.dataset.id);
      if (p) abrirProyecto(p);
    });

    const aside = document.querySelector('aside.barra');
    if (aside) aside.addEventListener('click', () => setTimeout(marcarActivo, 60), true);
  }

  function renderBarra() {
    const cont = $('pro-barra-lista');
    if (!cont) return;
    capturarEstilos();
    cont.innerHTML = '';
    leer().forEach(p => {
      const fila = document.createElement('div');
      fila.className = 'pro-barra-fila';
      fila.dataset.id = p.id;
      fila.textContent = p.nombre;
      fila.title = p.nombre;
      if (estiloFila) estiloFila.forEach(([prop, val, pri]) => fila.style.setProperty(prop, val, pri));
      cont.appendChild(fila);
    });
    marcarActivo();
  }

  // Resalta el proyecto al que pertenece el chat abierto.
  function marcarActivo() {
    const cont = $('pro-barra-lista');
    if (!cont) return;
    const actual = String(localStorage.getItem('aivana_actual') || '');
    const lista = leer();
    cont.querySelectorAll('.pro-barra-fila').forEach(fila => {
      const p = lista.find(x => x.id === fila.dataset.id);
      const activo = !!p && (p.convs || []).includes(actual);
      fila.classList.toggle('pro-barra-activo', activo);
      fila.style.setProperty('background-color', activo ? 'rgba(0,0,0,0.1)' : 'transparent', 'important');
    });
  }

  // Si el usuario toca cualquier cosa de la barra (otro chat, nuevo chat, Biblioteca),
  // el chat nuevo de proyecto que estaba esperando se cancela.
  function ponerCancelacionPendiente() {
    const aside = document.querySelector('aside.barra');
    if (!aside) return;
    aside.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('#pro-barra-lista')) return;
      pendienteProyecto = null;
    }, true);
  }

  function cerrarMenuMovil() {
    const f = $('fondo-menu');
    if (f && getComputedStyle(f).display !== 'none') f.click();
  }

  // ---------- vista (crear y editar) ----------
  function abrirVista() {
    $('vista-proyectos').classList.add('abierta');
    limpiarFormulario();
    renderLista();
  }
  function cerrarVista() { $('vista-proyectos').classList.remove('abierta'); }

  function refrescar() {
    renderLista();
    renderBarra();
    refrescarConversaciones();
  }

  function renderLista() {
    const cont = $('pro-lista');
    const lista = leer();
    cont.innerHTML = '';
    if (!lista.length) {
      cont.innerHTML = '<p class="pro-vacio">Todavía no tienes proyectos. Crea uno abajo.</p>';
      return;
    }
    lista.forEach(p => {
      const fila = document.createElement('div');
      fila.className = 'pro-fila';
      fila.dataset.id = p.id;
      fila.innerHTML = `
        <div class="pro-fila-texto">
          <strong></strong>
          <span></span>
        </div>
        <div class="pro-acciones">
          <button type="button" class="pro-btn mini" data-accion="nuevo">Nuevo chat</button>
          <button type="button" class="pro-btn mini secundario" data-accion="editar">Editar</button>
        </div>`;
      fila.querySelector('strong').textContent = p.nombre;
      const n = p.convs.length;
      fila.querySelector('span').textContent =
        `${n} ${n === 1 ? 'chat' : 'chats'} · ${(p.descripcion || '').slice(0, 60)}`;
      cont.appendChild(fila);
    });
  }

  // ---------- chats de proyecto ----------
  function nuevoChatEnProyecto(p) {
    cerrarMenuMovil();
    cerrarVista();
    const antes = listaConversaciones().map(c => String(c.id));
    if (typeof nuevoChat === 'function') nuevoChat();
    pendienteProyecto = { id: p.id, t: Date.now(), antes };
    actualizarModoProyecto();
    refrescarConversaciones();
    setTimeout(marcarActivo, 60);
  }

  function abrirProyecto(p) {
    cerrarMenuMovil();
    const ultimo = p.convs[p.convs.length - 1];
    if (!ultimo || !convExiste(ultimo)) { nuevoChatEnProyecto(p); return; }
    cerrarVista();
    pendienteProyecto = null;
    if (typeof abrirEnChat === 'function') abrirEnChat(ultimo);
    actualizarModoProyecto();
    setTimeout(marcarActivo, 60);
  }

  function ponerModo(modo) {
    localStorage.setItem('aivana_modo', modo);
    const op = [...document.querySelectorAll('#menu-modo *')].find(el =>
      el.textContent.trim().toLowerCase().startsWith(modo) &&
      ![...el.children].some(h => h.textContent.trim().toLowerCase().startsWith(modo)));
    if (op) op.click();
  }

  function enviarPrimero(texto, modo) {
    ponerModo(modo);
    const ta = $('mensaje');
    const enviar = $('enviar');
    if (!ta || !enviar) return;
    ta.value = texto;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    enviar.click();
  }

  // ---------- formulario ----------
  function pintarModo() {
    document.querySelectorAll('#pro-form [data-modo]').forEach(b =>
      b.classList.toggle('activo', b.dataset.modo === modoForm));
  }

  function pintarFuentes() {
    const cont = $('pro-fuentes');
    cont.innerHTML = '';
    fuentesForm.forEach((f, i) => {
      const fila = document.createElement('div');
      fila.className = 'pro-fuente';
      const texto = document.createElement('span');
      texto.textContent = f;
      const quitar = document.createElement('button');
      quitar.type = 'button';
      quitar.textContent = '×';
      quitar.setAttribute('aria-label', 'Quitar fuente');
      quitar.addEventListener('click', () => { fuentesForm.splice(i, 1); pintarFuentes(); });
      fila.append(texto, quitar);
      cont.appendChild(fila);
    });
  }

  function agregarFuente() {
    const input = $('pro-fuente');
    const v = input.value.trim();
    if (v && !fuentesForm.includes(v)) fuentesForm.push(v);
    input.value = '';
    pintarFuentes();
    input.focus();
  }

  function limpiarFormulario() {
    editandoId = null;
    fuentesForm = [];
    $('pro-nombre').value = '';
    $('pro-descripcion').value = '';
    $('pro-fuente').value = '';
    $('pro-mensaje').value = '';
    $('pro-titulo').textContent = 'Nuevo proyecto';
    $('pro-bloque-chat').hidden = false;
    $('pro-crear').hidden = false;
    $('pro-guardar').hidden = true;
    $('pro-cancelar').hidden = true;
    $('pro-eliminar').hidden = true;
    modoForm = 'chat';
    pintarModo();
    pintarFuentes();
  }

  function cargarEnFormulario(p) {
    editandoId = p.id;
    fuentesForm = [...p.fuentes];
    $('pro-nombre').value = p.nombre;
    $('pro-descripcion').value = p.descripcion;
    $('pro-fuente').value = '';
    $('pro-titulo').textContent = 'Editar proyecto';
    $('pro-bloque-chat').hidden = true;
    $('pro-crear').hidden = true;
    $('pro-guardar').hidden = false;
    $('pro-cancelar').hidden = false;
    $('pro-eliminar').hidden = false;
    pintarFuentes();
    $('pro-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function datosDelFormulario() {
    const nombre = $('pro-nombre').value.trim();
    const descripcion = $('pro-descripcion').value.trim();
    const pendiente = $('pro-fuente').value.trim();
    if (pendiente && !fuentesForm.includes(pendiente)) fuentesForm.push(pendiente);
    if (!nombre) { alert('Ponle un nombre al proyecto.'); $('pro-nombre').focus(); return null; }
    if (!descripcion) { alert('Escribe de qué se trata el proyecto.'); $('pro-descripcion').focus(); return null; }
    return { nombre, descripcion, fuentes: [...fuentesForm] };
  }

  function crearDesdeFormulario() {
    const datos = datosDelFormulario();
    if (!datos) return;
    const p = { id: 'p' + Date.now(), ...datos, convs: [], creado: Date.now() };
    const lista = leer();
    lista.push(p);
    guardar(lista);
    const texto = $('pro-mensaje').value.trim();
    const modo = modoForm;
    limpiarFormulario();
    refrescar();
    nuevoChatEnProyecto(p);
    if (texto) setTimeout(() => enviarPrimero(texto, modo), 150);
  }

  function guardarEdicion() {
    const datos = datosDelFormulario();
    if (!datos) return;
    const lista = leer();
    const p = lista.find(x => x.id === editandoId);
    if (p) Object.assign(p, datos);
    guardar(lista);
    limpiarFormulario();
    refrescar();
  }

  function eliminarProyecto() {
    if (!editandoId) return;
    if (!confirm('¿Eliminar este proyecto? Sus chats volverán a aparecer en conversaciones.')) return;
    guardar(leer().filter(x => x.id !== editandoId));
    limpiarFormulario();
    refrescar();
  }

  // ---------- arranque ----------
  function iniciar() {
    document.body.insertAdjacentHTML('beforeend', HTML_VISTA);
    ponerBotonEnBarra();
    ponerListaEnBarra();
    ponerCancelacionPendiente();
    renderBarra();
    vigilarChat();

    window.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('#boton-proyectos');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      cerrarMenuMovil();
      abrirVista();
    }, true);

    $('pro-volver').addEventListener('click', cerrarVista);

    $('pro-lista').addEventListener('click', e => {
      const fila = e.target.closest('.pro-fila');
      if (!fila) return;
      const p = leer().find(x => x.id === fila.dataset.id);
      if (!p) return;
      const accion = e.target.closest('[data-accion]');
      if (accion && accion.dataset.accion === 'nuevo') nuevoChatEnProyecto(p);
      else if (accion && accion.dataset.accion === 'editar') cargarEnFormulario(p);
      else abrirProyecto(p);
    });

    $('pro-form').addEventListener('submit', e => e.preventDefault());
    $('pro-agregar-fuente').addEventListener('click', agregarFuente);
    $('pro-fuente').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); agregarFuente(); }
    });
    $('pro-crear').addEventListener('click', crearDesdeFormulario);
    $('pro-mensaje').addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); crearDesdeFormulario(); }
    });
    document.querySelectorAll('#pro-form [data-modo]').forEach(b =>
      b.addEventListener('click', () => { modoForm = b.dataset.modo; pintarModo(); }));
    $('pro-guardar').addEventListener('click', guardarEdicion);
    $('pro-cancelar').addEventListener('click', limpiarFormulario);
    $('pro-eliminar').addEventListener('click', eliminarProyecto);

    limpiarFormulario();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
    // Expuesta para vista-proyecto.js
  window.nuevoChatEnProyecto = nuevoChatEnProyecto;
  window.actualizarModoProyecto = actualizarModoProyecto;
})();
