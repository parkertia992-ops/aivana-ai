// lector-archivos.js - Lector universal para Aivana AI
(function () {
  'use strict';

  let archivosPendientes = []; // { nombre, tipo, base64Imagen, textoExtraido }

  const cdnUrl = (ruta) => 'https://' + ['cdnjs', 'cloudflare', 'com'].join('.') + ruta;

  function cargarScript(url) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${url}"]`)) return resolve();
      const s = document.createElement('script');
      s.src = url;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  async function leerComoArrayBuffer(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsArrayBuffer(file);
    });
  }

  async function leerComoDataURL(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
  }

  async function leerComoTexto(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsText(file);
    });
  }

  async function procesarArchivo(file) {
    const nombre = file.name;
    const ext = nombre.split('.').pop().toLowerCase();

        // Los ZIP se gestionan exclusivamente desde zip-publicar.js.
    if (ext === 'zip') {
      return null;
    }

    // No admitir archivos de código como documentos adjuntos.
    const extensionesCodigo = new Set([
      'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs',
      'py', 'java', 'kt', 'go', 'rs', 'c', 'h',
      'cpp', 'hpp', 'cs', 'php', 'rb', 'swift',
      'dart', 'lua', 'sh', 'bat', 'ps1',
      'html', 'css', 'scss', 'vue', 'svelte',
      'json', 'yml', 'yaml', 'toml', 'xml',
      'sql', 'ipynb'
    ]);

    if (extensionesCodigo.has(ext)) {
      throw new Error('Este tipo de archivo de código no se admite como adjunto.');
    }

    // 1. IMÁGENES (JPG, PNG, WEBP, GIF, BMP)
    if (file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
      const dataUrl = await leerComoDataURL(file);
      return { nombre, tipo: 'imagen', base64Imagen: dataUrl };
    }

    // 2. PDF
    if (ext === 'pdf') {
      await cargarScript(cdnUrl('/ajax/libs/pdf.js/3.11.174/pdf.min.js'));
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = cdnUrl('/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js');
      const buf = await leerComoArrayBuffer(file);
      const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
      let texto = '';
      const maxPaginas = Math.min(pdf.numPages, 30);
      for (let i = 1; i <= maxPaginas; i++) {
        const pag = await pdf.getPage(i);
        const content = await pag.getTextContent();
        texto += `\n--- Página ${i} ---\n` + content.items.map(it => it.str).join(' ');
      }
      return {
        nombre,
        tipo: 'documento',
        textoExtraido: texto.trim() || '[PDF escaneado o sin capa de texto seleccionable]'
      };
    }

    // 3. WORD (.docx)
    if (ext === 'docx') {
      await cargarScript(cdnUrl('/ajax/libs/jszip/3.10.1/jszip.min.js'));
      const buf = await leerComoArrayBuffer(file);
      const zip = await window.JSZip.loadAsync(buf);
      const docXml = await zip.file('word/document.xml')?.async('string');
      if (!docXml) return { nombre, tipo: 'documento', textoExtraido: '[Documento Word vacío]' };
      const parser = new DOMParser();
      const xml = parser.parseFromString(docXml, 'text/xml');
      const parrafos = Array.from(xml.getElementsByTagName('w:p')).map(p =>
        Array.from(p.getElementsByTagName('w:t')).map(t => t.textContent).join('')
      );
      return { nombre, tipo: 'documento', textoExtraido: parrafos.join('\n').trim() };
    }

    // 4. POWERPOINT (.pptx)
    if (ext === 'pptx') {
      await cargarScript(cdnUrl('/ajax/libs/jszip/3.10.1/jszip.min.js'));
      const buf = await leerComoArrayBuffer(file);
      const zip = await window.JSZip.loadAsync(buf);
      const slides = Object.keys(zip.files)
        .filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      let salida = [];
      const parser = new DOMParser();
      for (let i = 0; i < slides.length; i++) {
        const xmlStr = await zip.file(slides[i]).async('string');
        const xml = parser.parseFromString(xmlStr, 'text/xml');
        const textos = Array.from(xml.getElementsByTagName('a:t')).map(t => t.textContent).join(' ');
        salida.push(`Diapositiva ${i + 1}: ${textos}`);
      }
      return { nombre, tipo: 'documento', textoExtraido: salida.join('\n').trim() || '[Presentación sin texto]' };
    }

    // 5. EXCEL (.xlsx, .xls, .ods)
    if (['xlsx', 'xls', 'ods'].includes(ext)) {
      await cargarScript(cdnUrl('/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'));
      const buf = await leerComoArrayBuffer(file);
      const wb = window.XLSX.read(buf, { type: 'array' });
      let hojas = [];
      wb.SheetNames.forEach(sheetName => {
        const csv = window.XLSX.utils.sheet_to_csv(wb.Sheets[sheetName]);
        hojas.push(`--- Hoja: ${sheetName} ---\n${csv}`);
      });
      return { nombre, tipo: 'documento', textoExtraido: hojas.join('\n\n').trim() };
    }

    // 6. ARCHIVOS COMPRIMIDOS (.zip)
    if (ext === 'zip') {
      await cargarScript(cdnUrl('/ajax/libs/jszip/3.10.1/jszip.min.js'));
      const buf = await leerComoArrayBuffer(file);
      const zip = await window.JSZip.loadAsync(buf);
      const entradas = Object.keys(zip.files).filter(k => !zip.files[k].dir);
      let contenidoZip = [`Contenido del ZIP (${entradas.length} archivos):`];
      for (const ruta of entradas.slice(0, 25)) {
        const subExt = ruta.split('.').pop().toLowerCase();
        if (['txt', 'md', 'js', 'ts', 'html', 'css', 'json', 'py', 'csv', 'xml', 'sql', 'bat', 'sh'].includes(subExt)) {
          const txt = await zip.file(ruta).async('string');
          contenidoZip.push(`\n=== Archivo: ${ruta} ===\n${txt.slice(0, 8000)}`);
        } else {
          contenidoZip.push(`- ${ruta} (archivo binario)`);
        }
      }
      return { nombre, tipo: 'documento', textoExtraido: contenidoZip.join('\n') };
    }

    // 7. TEXTO PLANO, CÓDIGO, CSV, JSON O CUALQUIER OTRO ARCHIVO
    const textoPlano = await leerComoTexto(file);
    return {
      nombre,
      tipo: 'documento',
      textoExtraido: textoPlano.slice(0, 40000) || '[Archivo sin contenido de texto]'
    };
  }
function renderizarChips() {
  let contenedor = document.getElementById('av-adjuntos-preview');

  const inputChat = document.querySelector(
    '#input-pregunta, textarea, input[type="text"]'
  );

  if (!inputChat) return;

const compositor = document.querySelector(".entrada");

if (!compositor) return;

if (!contenedor) {
  contenedor = document.createElement("div");
  contenedor.id = "av-adjuntos-preview";
}

if (contenedor.parentElement !== compositor) {
  compositor.prepend(contenedor);
}

  contenedor.style.cssText = `
  display: flex;
  flex: 0 0 100%;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 10px;
  order: -1;
  width: 100%;
  max-width: none;
  height: auto;
  min-height: 0;
  max-height: 120px;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 10px 12px 2px;
  margin: 0;
  box-sizing: border-box;
`;

  contenedor.innerHTML = '';

  archivosPendientes.forEach((item, idx) => {
    const esImagen = item.tipo === 'imagen';

    const chip = document.createElement('div');

    chip.style.cssText = esImagen
      ? `
        position: relative;
        display: block;
        flex: 0 0 112px;
        width: 112px;
        min-width: 112px;
        max-width: 112px;
        height: 84px;
        min-height: 84px;
        max-height: 84px;
        align-self: flex-start;
        overflow: hidden;
        border-radius: 10px;
        border: 1px solid #414246;
        background: #292a2d;
        box-sizing: border-box;
      `
      : `
        position: relative;
        display: flex;
        flex: 0 1 auto;
        align-items: center;
        gap: 8px;
        min-height: 38px;
        max-width: 240px;
        padding: 7px 10px;
        border-radius: 9px;
        border: 1px solid #414246;
        background: #292a2d;
        color: #e4e4e7;
        box-sizing: border-box;
        font-size: 12px;
      `;

    if (esImagen) {
      const img = document.createElement('img');

      img.src = item.base64Imagen;
      img.alt = item.nombre;

      img.style.cssText = `
        display: block;
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        border-radius: 9px;
        background: #202124;
      `;

      chip.appendChild(img);
    } else {
      const label = document.createElement('span');

      label.textContent = item.nombre;
      label.style.cssText = `
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      `;

      chip.appendChild(label);
    }

    const btnX = document.createElement('button');

    btnX.type = 'button';
    btnX.textContent = '×';
    btnX.title = 'Quitar archivo';
    btnX.setAttribute('aria-label', `Quitar ${item.nombre}`);

    btnX.style.cssText = `
      position: absolute;
      top: 5px;
      right: 5px;
      z-index: 5;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 23px;
      height: 23px;
      padding: 0;
      border: 1px solid rgba(255,255,255,.2);
      border-radius: 50%;
      background: rgba(20,20,22,.85);
      color: white;
      font-size: 17px;
      line-height: 1;
      cursor: pointer;
    `;

    btnX.onclick = () => {
      archivosPendientes.splice(idx, 1);
      renderizarChips();
    };

    chip.appendChild(btnX);
    contenedor.appendChild(chip);
  });

  contenedor.style.display = archivosPendientes.length ? 'flex' : 'none';
}

  function iniciarLector() {
    const nuestroInput = document.createElement('input');
    nuestroInput.type = 'file';
    nuestroInput.multiple = true;
    nuestroInput.style.display = 'none';
    document.body.appendChild(nuestroInput);

    nuestroInput.addEventListener('change', async e => {
      const files = Array.from(e.target.files || []);
      for (const f of files) {
        try {
const procesado = await procesarArchivo(f);

if (!procesado) continue;

const sesion = await window.aivanaSupabase?.auth?.getSession();
const token = sesion?.data?.session?.access_token;

if (!token) {
  throw new Error('Tu sesión ha caducado. Inicia sesión nuevamente.');
}

const registro = await fetch(
  '/.netlify/functions/registrar-archivo',
  {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token
    }
  }
);

const datosRegistro = await registro.json().catch(() => ({}));

if (!registro.ok || !datosRegistro.ok) {
  if (registro.status === 429 && datosRegistro.quota) {
    const errorCuota = new Error(
      'Has agotado tu cuota de procesamiento de archivos.'
    );

    errorCuota.status = 429;
    errorCuota.quota = datosRegistro.quota;

    throw errorCuota;
  }

  throw new Error(
    datosRegistro.error || 'No se pudo registrar el procesamiento del archivo.'
  );
}

archivosPendientes.push(procesado);
} catch (err) {
  if (err.status === 429 && err.quota) {
    if (typeof mostrarAvisoCuota === 'function') {
      mostrarAvisoCuota(err.quota);
    } else {
      alert(err.message);
    }
  } else {
    alert('No se pudo leer ' + f.name + ': ' + err.message);
  }
}
}
renderizarChips();
nuestroInput.value = '';
});
    document.addEventListener('click', e => {


  if (e.target.closest('#aivana-modal-renombrar')) {
    return;
  }

  const esClip = e.target.closest(
    'button[id*="clip"], button[id*="archivo"], label[for*="archivo"], input[type="file"]:not(#selector-archivos)'
  );

  const btnBarraInferior = e.target.closest(
    'form button, .barra-inferior button, #barra-chat button'
  );

  const esPrimerBotonBarra =
    btnBarraInferior &&
    btnBarraInferior === btnBarraInferior.parentElement.querySelector('button');

  if (
    (esClip || esPrimerBotonBarra) &&
    e.target !== nuestroInput
  ) {
    e.preventDefault();
    e.stopImmediatePropagation();
    nuestroInput.click();
  }
}, true);
const inputChat = document.querySelector('#input-pregunta, textarea, input[type="text"]');
const btnEnviar = document.querySelector('#btn-enviar, button[type="submit"]');
if (inputChat && btnEnviar) {
btnEnviar.addEventListener('click', () => {
if (!inputChat.value.trim() && archivosPendientes.length > 0) {
inputChat.value = 'Analiza los archivos adjuntos.';
}
}, true);
  inputChat.addEventListener('keydown', e => {
if (e.key === 'Enter' && !e.shiftKey && !inputChat.value.trim() && archivosPendientes.length > 0) {
inputChat.value = 'Analiza los archivos adjuntos.';
}
}, true);
}
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarLector);
else iniciarLector();
})();
