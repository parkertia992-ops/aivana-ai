
(function () {
  'use strict';

  const SELECTOR_ZIP = () => {
    const archivo = window.aivanaZipActual;

    return archivo instanceof File &&
      /\.zip$/i.test(archivo.name)
      ? archivo
      : null;
  };

  let publicando = false;

  // Detecta distintas formas naturales de solicitar una transferencia.
  function solicitaTransferencia(texto) {
    const mensaje = String(texto || '')
      .normalize('NFC')
      .toLowerCase()
      .trim();

    const acciones =
      /(public|publí|sub|carg|mand|mánd|envi|enví|compart|compárt|guard|guárd|pas|pás|pon|met|transfer|upload|send|share|save)/i;

    const destinos =
      /(drive|nube|google|archivo|zip|documento|carpeta|cuenta|guardar|publicar|compartir)/i;

    // También permite órdenes breves como "hazlo", "dale" o "sí".
    const ordenCorta =
      /^(hazlo|dale|sí|si|adelante|procede|va|ok|okay|listo|de una)[.! ]*$/i;

    return acciones.test(mensaje) ||
      ordenCorta.test(mensaje) ||
      destinos.test(mensaje);
  }

  function mostrarMensaje(texto, enlace) {
    const chat = document.getElementById('chat');
    if (!chat) return;

    const burbuja = document.createElement('div');
    burbuja.className = 'burbuja ia';
    burbuja.textContent = texto;

    if (enlace) {
      const a = document.createElement('a');
      a.href = enlace;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = 'Abrir archivo en Google Drive';
      a.style.display = 'block';
      a.style.marginTop = '8px';
      burbuja.appendChild(a);
    }

    chat.appendChild(burbuja);
    chat.scrollTop = chat.scrollHeight;
  }

  function mostrarEstado(texto) {
    const anterior = document.getElementById('zip-workspace-estado');

    if (anterior) anterior.remove();

    const estado = document.createElement('div');
    estado.id = 'zip-workspace-estado';
    estado.textContent = texto;

    estado.style.cssText =
      'position:fixed;left:50%;bottom:110px;' +
      'transform:translateX(-50%);z-index:99999;' +
      'background:#27272a;color:white;padding:11px 16px;' +
      'border-radius:12px;font-size:13px;' +
      'max-width:90vw;text-align:center;';

    document.body.appendChild(estado);
    return estado;
  }

  async function publicar() {
    if (publicando) return;

    const archivo = SELECTOR_ZIP();

    if (!archivo) return;

    publicando = true;

    const estado = mostrarEstado('Preparando publicación...');

    try {
      if (typeof window.aivanaPublicarZipEnDrive !== 'function') {
        throw new Error(
          'La conexión con Google Drive todavía no está disponible. Recarga la página.'
        );
      }

      const resultado = await window.aivanaPublicarZipEnDrive({});

      if (!resultado || !resultado.publicado) {
        throw new Error('Google Drive no confirmó la publicación.');
      }

      estado.remove();

      mostrarMensaje(
        'El archivo ' + resultado.nombre +
        ' se publicó correctamente en Google Drive.',
        resultado.enlace
      );

      window.aivanaZipActual = null;
      window.aivanaZipInfo = null;

      const chip = document.querySelector(
        '[data-zip-adjunto="true"]'
      );

      if (chip) chip.remove();

      const entrada = document.getElementById('mensaje');
      if (entrada) entrada.value = '';

    } catch (error) {
      estado.remove();

      mostrarMensaje(
        'No pude publicar el ZIP: ' +
        (error.message || 'Error desconocido.')
      );

      console.error('[ZIP Workspace]', error);

    } finally {
      publicando = false;
    }
  }

  function interceptar(evento) {
    if (publicando) {
      evento.preventDefault();
      evento.stopImmediatePropagation();
      return;
    }

    const archivo = SELECTOR_ZIP();
    if (!archivo) return;

    const entrada = document.getElementById('mensaje');
    if (!entrada) return;

    if (!solicitaTransferencia(entrada.value)) return;

    evento.preventDefault();
    evento.stopImmediatePropagation();

    publicar();
  }

  // Captura el envío por botón.
  document.addEventListener('click', function (e) {
    const boton = e.target.closest('#enviar');

    if (!boton) return;

    interceptar(e);
  }, true);

  // Captura el envío mediante Enter.
  document.addEventListener('keydown', function (e) {
    if (
      e.target.id !== 'mensaje' ||
      e.key !== 'Enter' ||
      e.shiftKey
    ) return;

    interceptar(e);
  }, true);

  console.info('[ZIP Workspace] Sistema independiente iniciado.');

})();
