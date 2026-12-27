(function () {
  const PANTALLAS_PROYECTOS = ['pb-bento', 'pb-pantalla', 'vista-proyectos'];
  const BOTONES_VOLVER = '#pb-b-volver, #pb-p-volver, #pro-volver';
  const SELECTORES_ABRIR = '#boton-proyectos, #pb-b-nuevo, #pb-p-nuevo, .pb-card, .pb-chat';
  const CLASE_BLOQUEO = 'pb-bloqueado';

  // Chat de proyecto cuya pantalla acabas de cerrar. Esc no la vuelve a abrir mientras sigas en ese chat.
  let chatCerrado = null;

  const $ = (id) => document.getElementById(id);

  function leerActual() {
    return localStorage.getItem('aivana_actual');
  }

  function proyectoDelChatActual() {
    const actual = leerActual();
    if (!actual) return null;
    let lista = [];
    try { lista = JSON.parse(localStorage.getItem('aivana_proyectos')) || []; } catch (e) {}
    return lista.find((p) => (p.convs || []).includes(actual)) || null;
  }

  function proyectosAbiertos() {
    const pantalla = PANTALLAS_PROYECTOS.some((id) => {
      const el = $(id);
      return !!el && el.classList.contains('abierta');
    });
    return pantalla || document.body.classList.contains('pb-bento-on');
  }

  function hayAlgoAbierto() {
    const s = $('selector-modo');
    return proyectosAbiertos()
      || document.body.classList.contains('biblioteca-abierta')
      || document.body.classList.contains('menu-abierto')
      || (!!s && s.classList.contains('abierto'));
  }

  function bloquear() { document.body.classList.add(CLASE_BLOQUEO); }
  function desbloquear() { document.body.classList.remove(CLASE_BLOQUEO); }

  function cerrarTodo() {
    PANTALLAS_PROYECTOS.forEach((id) => {
      const el = $(id);
      if (el) el.classList.remove('abierta');
    });
    document.body.classList.remove('pb-bento-on', 'biblioteca-abierta', 'menu-abierto');
    const s = $('selector-modo');
    if (s) s.classList.remove('abierto');
    bloquear();
  }

  // Cierra y, si había una pantalla de proyecto abierta, recuerda el chat para no reabrirla solo.
  function cerrarDesdeUsuario() {
    const eraProyecto = proyectosAbiertos();
    const actual = leerActual();
    cerrarTodo();
    if (eraProyecto) chatCerrado = actual;
  }

  // Flechas volver: cierran todo y dejan en el chat.
  window.addEventListener('click', (e) => {
    const btn = e.target.closest(BOTONES_VOLVER);
    if (!btn) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    cerrarDesdeUsuario();
  }, true);

  // Tocar Proyectos, una tarjeta, un chat o "+ Nuevo" desbloquea la reapertura.
  document.addEventListener('click', (e) => {
    if (e.target.closest(SELECTORES_ABRIR)) {
      desbloquear();
      chatCerrado = null;
    }
  }, true);

  // Esc.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;

    // El visor de imagen lo cierra su propio código.
    const visor = $('visor-imagen');
    if (visor && visor.classList.contains('abierto')) return;

    if (hayAlgoAbierto()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cerrarDesdeUsuario();
      return;
    }

    // Nada abierto: si el chat actual es de un proyecto, abrir su pantalla (una vez).
    const actual = leerActual();
    const p = proyectoDelChatActual();
    if (!p || !actual || actual === chatCerrado) return;
    if (typeof window.pbAbrirProyecto !== 'function') return;

    e.preventDefault();
    e.stopImmediatePropagation();
    desbloquear();
    window.pbAbrirProyecto(p.id);
  }, true);
})();