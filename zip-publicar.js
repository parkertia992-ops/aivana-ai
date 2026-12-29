
(function () {
  'use strict';

  let avisoActual = null;
  let temporizador = null;


function mostrarAdjunto(nombre, tamano) {
  let contenedor = document.getElementById('av-adjuntos-preview');

  const inputChat = document.querySelector(
    '#input-pregunta, textarea, input[type="text"]'
  );

  if (!inputChat) return;

  if (!contenedor) {
    contenedor = document.createElement('div');
    contenedor.id = 'av-adjuntos-preview';
    contenedor.style.cssText =
      'display:flex;flex-wrap:wrap;gap:8px;padding:8px 12px;' +
      'max-width:760px;margin:0 auto 6px auto;';

    inputChat.parentElement.parentElement.insertBefore(
      contenedor,
      inputChat.parentElement
    );
  }

  const anterior = contenedor.querySelector('[data-zip-adjunto="true"]');
  if (anterior) anterior.remove();

  const chip = document.createElement('div');
  chip.dataset.zipAdjunto = 'true';
  chip.style.cssText =
    'display:flex;align-items:center;gap:8px;' +
    'background:#e4e4e7;color:#18181b;' +
    'padding:6px 10px;border-radius:10px;' +
    'font-size:12.5px;font-weight:500;';

  const icono = document.createElement('span');
  icono.textContent = 'ZIP';
  icono.style.cssText =
    'font-size:10px;font-weight:700;background:#27272a;' +
    'color:white;padding:5px;border-radius:5px;';

  const texto = document.createElement('span');
  texto.textContent =
    nombre + ' · ' + (tamano / 1048576).toFixed(2) + ' MB';

  const quitar = document.createElement('button');
  quitar.type = 'button';
  quitar.textContent = '×';
  quitar.style.cssText =
    'background:none;border:none;font-size:17px;' +
    'cursor:pointer;color:#52525b;padding:0 2px;';

  quitar.addEventListener('click', () => {
    window.aivanaZipActual = null;
    window.aivanaZipInfo = null;
    chip.remove();
  });

  chip.append(icono, texto, quitar);
  contenedor.appendChild(chip);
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

mostrarAdjunto(archivo.name, archivo.size);

input.value = '';
  }, true);

})();
