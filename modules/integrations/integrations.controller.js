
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

    boton.addEventListener('click', abrir);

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
