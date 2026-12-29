// use-computer-nube.js - Ejecución automática de los PASOS de Use computer en la nube
(function () {
  'use strict';

  let sesionActualId = null;

  function mostrarVisorNube(liveUrl, sessionId, textoPaso) {
    sesionActualId = sessionId;
    let modal = document.getElementById('av-visor-nube');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'av-visor-nube';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:9950;background:rgba(0,0,0,0.78);' +
        'display:flex;align-items:center;justify-content:center;padding:18px;';
      modal.innerHTML = `
        <div style="width:100%;max-width:1080px;height:84vh;background:#18181b;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;border:1px solid #3f3f46;box-shadow:0 20px 50px rgba(0,0,0,0.5);">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:#27272a;color:#fff;font-size:13.5px;">
            <div style="display:flex;align-items:center;gap:10px;overflow:hidden;">
              <span style="width:9px;height:9px;border-radius:50%;background:#22c55e;flex-shrink:0;"></span>
              <strong style="white-space:nowrap;">Aivana Cloud</strong>
              <span id="av-estado-nube" style="color:#a1a1aa;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></span>
            </div>
            <div style="display:flex;gap:8px;flex-shrink:0;">
              <button id="av-minimizar-nube" style="background:#3f3f46;color:#fff;border:none;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12.5px;">Volver a pasos</button>
              <button id="av-cerrar-nube" style="background:#ef4444;color:#fff;border:none;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12.5px;font-weight:500;">Cerrar sesión</button>
            </div>
          </div>
          <iframe id="av-iframe-nube" src="" style="flex:1;width:100%;border:none;background:#fff;" allow="clipboard-read; clipboard-write"></iframe>
        </div>`;
      document.body.appendChild(modal);

      document.getElementById('av-minimizar-nube').onclick = () => {
        modal.style.display = 'none';
      };

      document.getElementById('av-cerrar-nube').onclick = () => {
        document.getElementById('av-iframe-nube').src = 'about:blank';
        sesionActualId = null;
        modal.style.display = 'none';
      };
    }

    const iframe = document.getElementById('av-iframe-nube');
    if (liveUrl && iframe.src !== liveUrl) iframe.src = liveUrl;
    document.getElementById('av-estado-nube').textContent = textoPaso || 'Ejecutando orden...';
    modal.style.display = 'flex';
  }

  // Busca el primer paso "Pendiente" dentro del modal de Use computer
  function obtenerSiguientePasoPendiente() {
    const nodosPendientes = Array.from(document.querySelectorAll('*')).filter(
      el => el.children.length === 0 && el.textContent.trim() === 'Pendiente'
    );
    if (!nodosPendientes.length) return null;

    const nodoEstado = nodosPendientes[0];
    const contenedorPaso = nodoEstado.parentElement;
    // Extrae el texto del paso limpiando "1. ", "Pendiente" y "Quitar"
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
        // 1. Si aún no hay sesión abierta en la nube, la crea primero
        if (!sesionActualId) {
          const r = await fetch('/.netlify/functions/navegador-nube', { method: 'POST' });
          const datos = await r.json();
          if (!r.ok || !datos.ok) throw new Error(datos.error || 'Error iniciando nube');
          mostrarVisorNube(datos.liveUrl, datos.sessionId, 'Ejecutando: ' + paso.orden);
        } else {
          mostrarVisorNube(null, sesionActualId, 'Ejecutando: ' + paso.orden);
        }

        // 2. Envía la orden exacta de tu lista para que la IA la ejecute en vivo
        const rOrden = await fetch('/.netlify/functions/orden-nube', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: sesionActualId, instruccion: paso.orden }),
        });
        const resOrden = await rOrden.json();
        if (!rOrden.ok || !resOrden.ok) throw new Error(resOrden.error || 'No se pudo ejecutar el paso');

        // 3. Marca el paso como Completado en tu lista y actualiza el estado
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
