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
     btnRecientes.innerHTML = `
    <svg class="av-icon-recientes" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/>
    <path d="M3 3v5h5"/>
    <path d="M12 7v5l3 2"/>
  </svg>
  <span>Recientes</span>
  ${SVG_FLECHA}
`;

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

(function () {
  const sidebar = document.querySelector('aside.barra');
  const btnCerrar = document.getElementById('btn-cerrar-sidebar');
  const btnAbrir = document.getElementById('av-reabrir-sidebar');

  if (!sidebar || !btnCerrar || sidebar.dataset.avToggleListo) return;

  sidebar.dataset.avToggleListo = '1';

  const alternar = () => {
    const compacta = document.body.classList.toggle('sidebar-oculta');

    sidebar.classList.toggle('barra-plegada', compacta);
    btnCerrar.setAttribute('aria-expanded', String(!compacta));

    if (btnAbrir) {
      btnAbrir.setAttribute('aria-expanded', String(compacta));
    }
  };

  btnCerrar.addEventListener('click', alternar);

  if (btnAbrir) {
    btnAbrir.addEventListener('click', alternar);
  }
})();
