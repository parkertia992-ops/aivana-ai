// use-computer-nube.js - Ejecución automática sin superposición ni cartel de desconexión
(function () {
  'use strict';

  let sesionActualId = null;

  function alternarModalOriginal(mostrar) {
    const tituloUse = Array.from(document.querySelectorAll('h1, h2, h3, div')).find(
      el => el.children.length === 0 && el.textContent.trim() === 'Use computer'
    );
    if (!tituloUse) return;
    let fondoModal = tituloUse.parentElement;
    while (fondoModal && fondoModal !== document.body) {
      const style = window.getComputedStyle(fondoModal);
      if (style.position === 'fixed') {
        fondoModal.style.visibility = mostrar ? 'visible' : 'hidden';
        fondoModal.style.pointerEvents = mostrar ? 'auto' : 'none';
        break;
      }
      fondoModal = fondoModal.parentElement;
    }
  }

  function mostrarVisorNube(liveUrl, sessionId, textoPaso) {
    sesionActualId = sessionId;
    alternarModalOriginal(false);

    let modal = document.getElementById('av-visor-nube');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'av-visor-nube';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,0.82);' +
        'display:flex;align-items:center;justify-content:center;padding:18px;';
      modal.innerHTML = `
        <div style="width:100%;max-width:1080px;height:86vh;background:#18181b;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;border:1px solid #3f3f46;box-shadow:0 24px 60px rgba(0,0,0,0.65);">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:11px 16px;background:#27272a;color:#fff;font-size:13.5px;">
            <div style="display:flex;align-items:center;gap:10px;overflow:hidden;">
              <span style="width:9px;height:9px;border-radius:50%;background:#22c55e;flex-shrink:0;"></span>
              <strong style="white-space:nowrap;">Aivana Cloud</strong>
              <span id="av-estado-nube" style="color:#d4d4d8;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></span>
            </div>
            <div style="display:flex;gap:8px;flex-shrink:0;">
              <button id="av-minimizar-nube" style="background:#3f3f46;color:#fff;border:none;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12.5px;">Volver a pasos</button>
              <button id="av-cerrar-nube" style="background:#ef4444;color:#fff;border:none;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12.5px;font-weight:500;">Cerrar sesión</button>
            </div>
          </div>
       <div style="flex:1;width:100%;overflow:auto;background:#09090b;display:flex;align-items:center;justify-content:center;">
  <img id="av-pantalla-nube" src="" alt="Vista del navegador en la nube" style="max-width:100%;max-height:100%;object-fit:contain;display:none;" />
  <span id="av-cargando-nube" style="color:#a1a1aa;font-size:14px;">Ejecutando acción en el navegador virtual...</span>
</div>

      document.body.appendChild(modal);

      document.getElementById('av-minimizar-nube').onclick = () => {
        modal.style.display = 'none';
        alternarModalOriginal(true);
      };

      document.getElementById('av-cerrar-nube').onclick = () => {
        document.getElementById('av-iframe-nube').src = 'about:blank';
        sesionActualId = null;
        modal.style.display = 'none';
        alternarModalOriginal(true);
      };
    }

    const iframe = document.getElementById('av-iframe-nube');
    if (liveUrl) iframe.src = liveUrl;
    document.getElementById('av-estado-nube').textContent = textoPaso || 'Ejecutando orden...';
    modal.style.display = 'flex';
  }

  function obtenerSiguientePasoPendiente() {
    const nodosPendientes = Array.from(document.querySelectorAll('*')).filter(
      el => el.children.length === 0 && el.textContent.trim() === 'Pendiente'
    );
    if (!nodosPendientes.length) return null;

    const nodoEstado = nodosPendientes[0];
    const contenedorPaso = nodoEstado.parentElement;
    const textoCompleto = contenedorPaso ? contenedorPaso.innerText : '';
    const lineaOrden = textoCompleto
      .split('\n')
      .map(l => l.trim())
      .find(l => l && l !== 'Pendiente' && l !== 'Quitar');

    const ordenLimpia = (lineaOrden || '').replace(/^\d+\.\s*/, '').trim();
    return { orden: ordenLimpia, nodoEstado };
  }

  document.addEventListener('click', async e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const texto = btn.textContent.trim().toLowerCase();

    if (texto.includes('siguiente paso')) {
      e.preventDefault();
      e.stopImmediatePropagation();

      const paso = obtenerSiguientePasoPendiente();
      if (!paso || !paso.orden) {
        alert('Agrega o elige una orden de la lista primero.');
        return;
      }

      const textoOriginal = btn.textContent;
      btn.textContent = 'Ejecutando paso...';
      btn.disabled = true;

      try {
        // 1. Crear sesión y cargar su liveUrl inicial
        if (!sesionActualId) {
          const r = await fetch('/.netlify/functions/navegador-nube', { method: 'POST' });
          const datos = await r.json();
          if (!r.ok || !datos.ok) throw new Error(datos.error || 'Error iniciando nube');
          mostrarVisorNube(datos.liveUrl, datos.sessionId, 'Ejecutando en la nube: ' + paso.orden);
        } else {
          mostrarVisorNube(null, sesionActualId, 'Ejecutando en la nube: ' + paso.orden);
        }

        // 2. El Worker navega y ejecuta la orden en la nube
        const rOrden = await fetch('/.netlify/functions/orden-nube', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: sesionActualId, instruccion: paso.orden }),
        });
              if (resOrden.captura) {
        const img = document.getElementById('av-pantalla-nube');
        const txtCargando = document.getElementById('av-cargando-nube');
        if (img) {
          img.src = 'data:image/jpeg;base64,' + resOrden.captura;
          img.style.display = 'block';
        }
        if (txtCargando) txtCargando.style.display = 'none';
      }


        // 3. Forzar reconexión limpia del visor para quitar "WebSocket disconnected"
        if (resOrden.liveUrl) {
          const viejoIframe = document.getElementById('av-iframe-nube');
          if (viejoIframe) {
            const nuevoIframe = viejoIframe.cloneNode(false);
            nuevoIframe.src = resOrden.liveUrl;
            viejoIframe.replaceWith(nuevoIframe);
          }
        }

        paso.nodoEstado.textContent = 'Completado';
        paso.nodoEstado.style.color = '#16a34a';
        const estadoEl = document.getElementById('av-estado-nube');
        if (estadoEl) estadoEl.textContent = 'Completado: ' + paso.orden;
      } catch (err) {
        const estadoEl = document.getElementById('av-estado-nube');
        if (estadoEl) estadoEl.textContent = 'Error: ' + err.message;
        alert('No se pudo ejecutar el paso: ' + err.message);
      } finally {
        btn.textContent = textoOriginal;
        btn.disabled = false;
      }
    }
  }, true);
})();
