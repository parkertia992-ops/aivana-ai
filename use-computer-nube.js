// use-computer-nube.js - Visor limpio con captura en tiempo real de la IA
(function () {
  'use strict';

  let sesionActualId = null;
async function obtenerHeadersNube(incluirJson = true) {
  const sesion = await window.aivanaSupabase?.auth?.getSession();
  const token = sesion?.data?.session?.access_token;

  if (!token) {
    throw new Error('Tu sesión ha caducado. Inicia sesión nuevamente.');
  }

  const headers = {
    Authorization: 'Bearer ' + token
  };

  if (incluirJson) {
    headers['Content-Type'] = 'application/json';
  }

  return headers;
}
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

  function mostrarVisorNube(sessionId, textoPaso) {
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
          <div style="flex:1;width:100%;overflow:auto;background:#09090b;display:flex;align-items:center;justify-content:center;padding:10px;">
            <img id="av-pantalla-nube" src="" alt="Vista del navegador en la nube" style="max-width:100%;max-height:100%;object-fit:contain;border-radius:8px;display:none;" />
            <span id="av-cargando-nube" style="color:#a1a1aa;font-size:14px;">Ejecutando acción en el navegador virtual...</span>
          </div>
        </div>`;
      document.body.appendChild(modal);

      document.getElementById('av-minimizar-nube').onclick = () => {
        modal.style.display = 'none';
        alternarModalOriginal(true);
      };

    document.getElementById('av-cerrar-nube').onclick = async () => {
  const sessionId = sesionActualId;

  sesionActualId = null;
  modal.style.display = 'none';
  alternarModalOriginal(true);

  if (!sessionId) return;

  try {
    const respuesta = await fetch(
      '/.netlify/functions/cerrar-navegador-nube',
      {
        method: 'POST',
      headers: await obtenerHeadersNube(),
        body: JSON.stringify({ sessionId })
      }
    );

    const datos = await respuesta.json();

    if (!respuesta.ok || !datos.ok) {
      console.error('Error liberando Browserbase:', datos.error);
    }

  } catch (error) {
    console.error('Error cerrando sesión:', error);
  }
};
    }
      const imgEl = document.getElementById('av-pantalla-nube');
      imgEl.style.cursor = 'pointer';

      // Clic directo sobre cualquier elemento de la pantalla remota
      imgEl.onclick = async ev => {
        if (!sesionActualId) return;
        const rect = imgEl.getBoundingClientRect();
        // Escalar coordenadas al tamaño real del viewport remoto (1280x720 o naturalWidth/Height)
        const scaleX = (imgEl.naturalWidth || 1280) / rect.width;
        const scaleY = (imgEl.naturalHeight || 720) / rect.height;
        const x = Math.round((ev.clientX - rect.left) * scaleX);
        const y = Math.round((ev.clientY - rect.top) * scaleY);

        document.getElementById('av-estado-nube').textContent = 'Haciendo clic...';
     const r = await fetch('/.netlify/functions/interactuar-nube', {
  method: 'POST',
  headers: await obtenerHeadersNube(),
  body: JSON.stringify({
    sessionId: sesionActualId,
    tipo: 'clic',
    x,
    y
  })
});
        const d = await r.json();
        if (d.ok && d.captura) imgEl.src = 'data:image/jpeg;base64,' + d.captura;
        document.getElementById('av-estado-nube').textContent = 'Listo';
      };

      // Scroll con la rueda del ratón
      let scrollTimer = null;
      imgEl.onwheel = ev => {
        ev.preventDefault();
        if (!sesionActualId) return;
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(async () => {
          const r = await fetch('/.netlify/functions/interactuar-nube', {
  method: 'POST',
  headers: await obtenerHeadersNube(),
  body: JSON.stringify({
    sessionId: sesionActualId,
    tipo: 'scroll',
    deltaY: ev.deltaY
  })
});
          const d = await r.json();
          if (d.ok && d.captura) imgEl.src = 'data:image/jpeg;base64,' + d.captura;
        }, 250);
      };

    const img = document.getElementById('av-pantalla-nube');
    const txtCargando = document.getElementById('av-cargando-nube');
    if (img) img.style.display = 'none';
    if (txtCargando) {
      txtCargando.textContent = 'Ejecutando en la nube: ' + textoPaso + '...';
      txtCargando.style.display = 'block';
    }
    document.getElementById('av-estado-nube').textContent = 'Ejecutando: ' + textoPaso;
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
        if (!sesionActualId) {
        const r = await fetch('/.netlify/functions/navegador-nube', {
  method: 'POST',
  headers: await obtenerHeadersNube(false)
});
          const datos = await r.json();
          if (!r.ok || !datos.ok) throw new Error(datos.error || 'Error iniciando nube');
          mostrarVisorNube(datos.sessionId, paso.orden);
        } else {
          mostrarVisorNube(sesionActualId, paso.orden);
        }

       const rOrden = await fetch('/.netlify/functions/orden-nube', {
  method: 'POST',
  headers: await obtenerHeadersNube(),
  body: JSON.stringify({
    sessionId: sesionActualId,
    instruccion: paso.orden
  })
});
        const resOrden = await rOrden.json();
        if (!rOrden.ok || !resOrden.ok) throw new Error(resOrden.error || 'No se pudo ejecutar el paso');

        if (resOrden.captura) {
          const img = document.getElementById('av-pantalla-nube');
          const txtCargando = document.getElementById('av-cargando-nube');
          if (img) {
            img.src = 'data:image/jpeg;base64,' + resOrden.captura;
            img.style.display = 'block';
          }
          if (txtCargando) txtCargando.style.display = 'none';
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
