
(function () {
  'use strict';

  let avisoActual = null;
  let temporizador = null;

  function mostrarAviso(nombre) {
    if (avisoActual) {
      clearTimeout(temporizador);
      avisoActual.remove();
    }

    const aviso = document.createElement('span');

    aviso.textContent = `Zip listo: ${nombre}. Pídele a Aivana que lo publique.`;
    aviso.setAttribute('role', 'status');
    aviso.setAttribute('aria-live', 'polite');

    aviso.style.cssText = `
      position: fixed;
      left: 50%;
      bottom: 110px;
      transform: translateX(-50%);
      z-index: 9500;
      max-width: 90vw;
      padding: 10px 14px;
      border-radius: 12px;
      background: #18181b;
      color: #ffffff;
      font-size: 13px;
      text-align: center;
      opacity: 0;
      transition: opacity .25s ease;
      pointer-events: none;
    `;

    document.body.appendChild(aviso);
    avisoActual = aviso;

    requestAnimationFrame(() => {
      aviso.style.opacity = '1';
    });

    temporizador = setTimeout(() => {
      aviso.style.opacity = '0';

      setTimeout(() => {
        aviso.remove();

        if (avisoActual === aviso) {
          avisoActual = null;
        }
      }, 250);
    }, 4500);
  }

  document.addEventListener('change', function (e) {
    const input = e.target;

    if (!(input instanceof HTMLInputElement)) return;
    if (input.type !== 'file') return;

    const archivo = input.files?.[0];

    if (!archivo || !/\.zip$/i.test(archivo.name)) return;

  e.stopImmediatePropagation();

window.aivanaZipActual = archivo;

window.aivanaZipInfo = {
  nombre: archivo.name,
  tamano: archivo.size,
  tipo: 'application/zip'
};

mostrarAviso(archivo.name);

input.value = '';
  }, true);

})();
