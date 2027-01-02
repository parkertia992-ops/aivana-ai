
(function () {
  'use strict';

  const VIEW_URL = '/modules/integrations/integrations.view.html';
  const PANEL_ID = 'pl-pantalla';

  let cargando = false;
  let cargado = false;

  async function cargarVista() {
    if (cargado || cargando) return;

    cargando = true;

    try {
      const respuesta = await fetch(VIEW_URL);

      if (!respuesta.ok) {
        throw new Error('No se pudo cargar la interfaz de integraciones.');
      }

      const html = await respuesta.text();
      const plantilla = document.createElement('template');

      plantilla.innerHTML = html.trim();

      const panel = plantilla.content.querySelector('#' + PANEL_ID);

      if (!panel) {
        throw new Error('La estructura de integraciones no es válida.');
      }

      if (!document.getElementById(PANEL_ID)) {
        document.body.appendChild(panel);
      }

      const botonCerrar = document.getElementById('pl-cerrar');

      if (botonCerrar) {
        botonCerrar.addEventListener('click', cerrar);
      }

      cargado = true;
    } catch (error) {
      console.error('[Integrations]', error);
      throw error;
    } finally {
      cargando = false;
    }
  }

  async function abrir() {
    try {
      await cargarVista();

      const panel = document.getElementById(PANEL_ID);

      if (!panel) return;

      if (typeof window.AivanaGooglePlugins?.render === 'function') {
        window.AivanaGooglePlugins.render();
      }

      panel.classList.add('pl-abierta');
    } catch (error) {
      console.error('[Integrations]', error);
    }
  }

  function cerrar() {
    const panel = document.getElementById(PANEL_ID);

    if (panel) {
      panel.classList.remove('pl-abierta');
    }

    const aviso = document.getElementById('pl-aviso');

    if (aviso) {
      aviso.textContent = '';
    }
  }
// ============================================
// PANEL DE BIENVENIDA DE PLUGINS
// ============================================

function cerrarBienvenidaPlugins() {
  const panel = document.getElementById('pl-panel-bienvenida-plugins');
  if (!panel || panel.dataset.cerrando === '1') return;

  panel.dataset.cerrando = '1';
  panel.classList.add('pl-plugins-saliendo');

  setTimeout(() => {
    panel.remove();
    abrir();
  }, 220);
}

function abrirPanelBienvenidaPlugins() {
  document.getElementById('pl-panel-bienvenida-plugins')?.remove();

  const panel = document.createElement('section');
  panel.id = 'pl-panel-bienvenida-plugins';

  panel.innerHTML = `
    <button
      type="button"
      class="pl-plugins-cerrar"
      aria-label="Cerrar panel"
      title="Cerrar"
    >
      <svg viewBox="0 0 24 24" width="21" height="21"
        fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round">
        <path d="m18 6-12 12M6 6l12 12"/>
      </svg>
    </button>

    <div class="pl-plugins-encabezado">
      <h2>Conectar Aivana con Plugins</h2>
      <p>Amplía las capacidades de Aivana con herramientas e integraciones.</p>
    </div>

    <div class="pl-plugins-recuadro">

      <div class="pl-plugins-composicion">

        <div class="pl-plugins-nodo pl-plugins-nodo-uno">
          <svg viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2v5"/>
            <path d="M12 17v5"/>
            <path d="M2 12h5"/>
            <path d="M17 12h5"/>
            <rect x="7" y="7" width="10" height="10" rx="3"/>
          </svg>
        </div>

        <div class="pl-plugins-linea pl-plugins-linea-uno"></div>
        <div class="pl-plugins-linea pl-plugins-linea-dos"></div>
        <div class="pl-plugins-linea pl-plugins-linea-tres"></div>

        <div class="pl-plugins-modulo pl-plugins-modulo-uno">
          <svg viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="7" height="7" rx="2"/>
            <rect x="14" y="3" width="7" height="7" rx="2"/>
            <rect x="3" y="14" width="7" height="7" rx="2"/>
            <rect x="14" y="14" width="7" height="7" rx="2"/>
          </svg>
        </div>

        <div class="pl-plugins-modulo pl-plugins-modulo-dos">
          <svg viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 3v18"/>
            <path d="M3 12h18"/>
            <circle cx="12" cy="12" r="9"/>
          </svg>
        </div>

        <div class="pl-plugins-modulo pl-plugins-modulo-tres">
          <svg viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/>
            <path d="M4 12H2m20 0h-2M12 4V2m0 20v-2"/>
            <path d="m5 5 1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/>
          </svg>
        </div>

      </div>

    </div>

    <button type="button" class="pl-plugins-boton">
      Explorar plugins
    </button>
  `;

  document.body.appendChild(panel);

  panel.querySelector('.pl-plugins-cerrar')
    .addEventListener('click', cerrarBienvenidaPlugins);

  panel.querySelector('.pl-plugins-boton')
    .addEventListener('click', cerrarBienvenidaPlugins);
}
  function instalarBoton() {
    if (document.getElementById('abrir-plugins')) return true;

    const origen =
      document.getElementById('abrir-use-computer') ||
      document.getElementById('boton-proyectos');

    if (!origen || !origen.parentNode) return false;

    const boton = origen.cloneNode(true);

    boton.removeAttribute('id');
    boton.id = 'abrir-plugins';

    const textos = document.createTreeWalker(
      boton,
      NodeFilter.SHOW_TEXT
    );

    let nodo;

    while ((nodo = textos.nextNode())) {
      if (nodo.nodeValue.trim()) {
        nodo.nodeValue = 'Plugins';
        break;
      }
    }

    boton.addEventListener('click', abrirPanelBienvenidaPlugins);

    origen.parentNode.insertBefore(boton, origen.nextSibling);

    return true;
  }

  document.addEventListener('keydown', function (evento) {
    if (evento.key !== 'Escape') return;

    const panel = document.getElementById(PANEL_ID);

    if (panel && panel.classList.contains('pl-abierta')) {
      evento.preventDefault();
      cerrar();
    }
  });

  function iniciar() {
    if (!instalarBoton()) {
      const intervalo = setInterval(function () {
        if (instalarBoton()) {
          clearInterval(intervalo);
        }
      }, 500);

      setTimeout(function () {
        clearInterval(intervalo);
      }, 10000);
    }
  }

  window.AivanaIntegrations = {
    open: abrir,
    close: cerrar,
    load: cargarVista
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
