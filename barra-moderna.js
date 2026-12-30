// barra-moderna.js
(function () {
  'use strict';

const SVG_CERRAR = `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="3"/>
    <path d="M9 3v18"/>
  </svg>`;


const SVG_ABRIR = `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="3"/>
    <path d="M15 3v18"/>
  </svg>`;

  const SVG_LAPIZ = `
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 20h9"></path>
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
    </svg>`;

  const SVG_FLECHA = `
    <svg class="av-flecha" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="6 9 12 15 18 9"></polyline>
    </svg>`;

  function aplicarEstiloBarra() {
    const sidebar = document.getElementById('sidebar') || document.querySelector('aside');
    if (!sidebar || sidebar.dataset.avListo) return;
    sidebar.dataset.avListo = '1';

    // 1. Cabecera con título "Aivana AI" + icono para cerrar la barra
    const titulo = Array.from(sidebar.querySelectorAll('h1, h2, div, span')).find(
      el => el.children.length === 0 && el.textContent.trim() === 'Aivana AI'
    );

    if (titulo) {
      const topRow = document.createElement('div');
      topRow.className = 'av-sidebar-top';
      titulo.parentNode.insertBefore(topRow, titulo);
      topRow.appendChild(titulo);
// Botón para CERRAR (dentro de la barra, arriba)
const btnCerrarBarra = document.createElement('button');
btnCerrarBarra.type = 'button';
btnCerrarBarra.className = 'av-btn-icon';
btnCerrarBarra.title = 'Cerrar barra lateral';
btnCerrarBarra.innerHTML = SVG_CERRAR;
topRow.appendChild(btnCerrarBarra);

// Botón flotante para ABRIR (cuando está cerrada)
const btnReabrir = document.createElement('button');
btnReabrir.type = 'button';
btnReabrir.id = 'av-reabrir-sidebar';
btnReabrir.title = 'Abrir barra lateral';
btnReabrir.innerHTML = SVG_ABRIR;
document.body.appendChild(btnReabrir);
      const alternarSidebar = () => {
        sidebar.classList.toggle('barra-plegada');
        btnReabrir.style.display = sidebar.classList.contains('barra-plegada') ? 'flex' : 'none';
      };

      btnCerrarBarra.addEventListener('click', alternarSidebar);
      btnReabrir.addEventListener('click', alternarSidebar);
    }

    // 2. Botón superior destacado "Nueva conversación" (vinculado a tu botón original de nuevo chat)
    const btnNuevoViejo =
      document.getElementById('nuevo-chat') ||
      document.getElementById('btn-nuevo-chat') ||
      Array.from(sidebar.querySelectorAll('button')).find(b =>
        (b.title || b.ariaLabel || '').toLowerCase().includes('nuevo')
      );

    const btnNuevoDestacado = document.createElement('button');
    btnNuevoDestacado.type = 'button';
    btnNuevoDestacado.className = 'av-btn-nuevo-destacado';
    btnNuevoDestacado.innerHTML = `${SVG_LAPIZ}<span>Nueva conversación</span>`;
    btnNuevoDestacado.addEventListener('click', () => {
      if (btnNuevoViejo) btnNuevoViejo.click();
      else location.reload();
    });

    const topRow = sidebar.querySelector('.av-sidebar-top');
    if (topRow) topRow.after(btnNuevoDestacado);
    else sidebar.prepend(btnNuevoDestacado);

    // 3. Convertir sección "conversaciones" en "Recientes ⌄" para cerrar/plegar los chats
    const etiquetaConv = Array.from(sidebar.querySelectorAll('*')).find(
      el => el.children.length === 0 && el.textContent.trim().toLowerCase() === 'conversaciones'
    );

    if (etiquetaConv) {
      const filaConv = etiquetaConv.parentElement;
      const contenedorLista =
        document.getElementById('lista-conversaciones') ||
        document.getElementById('historial-chats') ||
        filaConv.nextElementSibling;

      // Ocultar el icono viejo de nuevo chat si estaba junto a "conversaciones"
      if (btnNuevoViejo && filaConv.contains(btnNuevoViejo)) {
        btnNuevoViejo.style.display = 'none';
      }

      const btnRecientes = document.createElement('button');
      btnRecientes.type = 'button';
      btnRecientes.className = 'av-btn-recientes';
      btnRecientes.title = 'Mostrar u ocultar conversaciones';
      btnRecientes.innerHTML = `<span>Recientes</span>${SVG_FLECHA}`;

      filaConv.replaceWith(btnRecientes);

      if (contenedorLista) {
        btnRecientes.addEventListener('click', () => {
          btnRecientes.classList.toggle('cerrado');
          contenedorLista.classList.toggle('av-conversaciones-cerradas');
        });
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', aplicarEstiloBarra);
  } else {
    aplicarEstiloBarra();
  }
})();

// Asegura que el botón de CERRAR exista y se vea
(function () {
  const sidebar = document.querySelector('aside.barra') || document.getElementById('sidebar');
  if (!sidebar) return;

  // Evita duplicados
  if (sidebar.querySelector('.btn-cerrar-sidebar')) return;

  const titulo = sidebar.querySelector('#titulo-del-asidebar') || sidebar.querySelector('h2');
  if (!titulo) return;

  // Contenedor del header
  let top = sidebar.querySelector('.av-sidebar-top');
  if (!top) {
    top = document.createElement('div');
    top.className = 'av-sidebar-top';
    top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:8px 10px 12px;';
    titulo.parentNode.insertBefore(top, titulo);
    top.appendChild(titulo);
  }

  // Botón CERRAR
  const btnCerrar = document.createElement('button');
  btnCerrar.type = 'button';
  btnCerrar.className = 'av-btn-icon btn-cerrar-sidebar';
  btnCerrar.title = 'Cerrar barra';
  btnCerrar.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3"/>
      <path d="M9 3v18"/>
    </svg>`;
  top.appendChild(btnCerrar);

  // Botón ABRIR (el flotante que ya existe)
  const btnAbrir = document.getElementById('av-reabrir-sidebar');
  if (btnAbrir) {
    btnAbrir.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="3"/>
        <path d="M15 3v18"/>
      </svg>`;
  }

  // Lógica de abrir/cerrar
  const alternar = () => {
    sidebar.classList.toggle('barra-plegada');
    document.body.classList.toggle('sidebar-oculta');
    if (btnAbrir) {
      btnAbrir.style.display = sidebar.classList.contains('barra-plegada') ? 'flex' : 'none';
    }
  };

  btnCerrar.addEventListener('click', alternar);
  if (btnAbrir) btnAbrir.addEventListener('click', alternar);
})();
