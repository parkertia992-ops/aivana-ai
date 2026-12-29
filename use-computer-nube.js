// use-computer-nube.js - Visor en la nube con control automático de IA
(function () {
  'use strict';

  let sesionActualId = null;

  async function enviarOrdenIA(instruccion, estadoEl, btnEl) {
    if (!sesionActualId || !instruccion.trim()) return;
    const textoPrevio = btnEl ? btnEl.textContent : '';
    if (btnEl) {
      btnEl.textContent = 'Ejecutando...';
      btnEl.disabled = true;
    }
    if (estadoEl) estadoEl.textContent = 'La IA está operando en el navegador...';

    try {
      const r = await fetch('/.netlify/functions/orden-nube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sesionActualId, instruccion: instruccion.trim() }),
      });
      const datos = await r.json();
      if (!r.ok || !datos.ok) throw new Error(datos.error || 'Error ejecutando orden');
      if (estadoEl) estadoEl.textContent = 'Listo: ' + datos.mensaje;
    } catch (err) {
      if (estadoEl) estadoEl.textContent = 'Aviso: ' + err.message;
    } finally {
      if (btnEl) {
        btnEl.textContent = textoPrevio || 'Ejecutar';
        btnEl.disabled = false;
      }
    }
  }

  function mostrarVisorNube(liveUrl, sessionId) {
    sesionActualId = sessionId;
    let modal = document.getElementById('av-visor-nube');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'av-visor-nube';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:9900;background:rgba(0,0,0,0.78);' +
        'display:flex;align-items:center;justify-content:center;padding:18px;';
      modal.innerHTML = `
        <div style="width:100%;max-width:1080px;height:86vh;background:#18181b;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;border:1px solid #3f3f46;box-shadow:0 20px 50px rgba(0,0,0,0.5);">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:#27272a;color:#fff;font-size:13.5px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="width:9px;height:9px;border-radius:50%;background:#22c55e;display:inline-block;"></span>
              <strong>Aivana Cloud Browser</strong>
              <span id="av-estado-nube" style="color:#a1a1aa;font-size:12px;margin-left:8px;">Listo para recibir órdenes</span>
            </div>
            <button id="av-cerrar-nube" style="background:#ef4444;color:#fff;border:none;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12.5px;font-weight:500;">Cerrar sesión</button>
          </div>
          <iframe id="av-iframe-nube" src="" style="flex:1;width:100%;border:none;background:#fff;" allow="clipboard-read; clipboard-write"></iframe>
          <div style="display:flex;gap:8px;padding:10px 14px;background:#27272a;border-top:1px solid #3f3f46;">
            <input id="av-orden-nube-input" type="text" placeholder="Ej: Abre google.com y busca noticias de inteligencia artificial..." style="flex:1;background:#18181b;color:#fff;border:1px solid #52525b;border-radius:10px;padding:9px 12px;font-size:13.5px;outline:none;">
            <button id="av-orden-nube-btn" style="background:#3b82f6;color:#fff;border:none;padding:0 18px;border-radius:10px;font-weight:600;font-size:13.5px;cursor:pointer;">Ejecutar IA</button>
          </div>
        </div>`;
      document.body.appendChild(modal);

      const inputOrden = document.getElementById('av-orden-nube-input');
      const btnEjecutar = document.getElementById('av-orden-nube-btn');
      const estadoEl = document.getElementById('av-estado-nube');

      btnEjecutar.onclick = () => {
        const txt = inputOrden.value;
        inputOrden.value = '';
        enviarOrdenIA(txt, estadoEl, btnEjecutar);
      };

      inputOrden.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          btnEjecutar.click();
        }
      });

      document.getElementById('av-cerrar-nube').onclick = () => {
        document.getElementById('av-iframe-nube').src = 'about:blank';
        sesionActualId = null;
        modal.style.display = 'none';
      };
    }
    document.getElementById('av-iframe-nube').src = liveUrl;
    modal.style.display = 'flex';
  }

  document.addEventListener('click', async e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const texto = btn.textContent.trim().toLowerCase();
    if (texto.includes('siguiente paso')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const textoOriginal = btn.textContent;
      btn.textContent = 'Iniciando navegador en la nube...';
      btn.disabled = true;

      try {
        const r = await fetch('/.netlify/functions/navegador-nube', { method: 'POST' });
        const datos = await r.json();
        if (!r.ok || !datos.ok) throw new Error(datos.error || 'Error iniciando nube');
        mostrarVisorNube(datos.liveUrl, datos.sessionId);
      } catch (err) {
        alert('No se pudo abrir el navegador virtual: ' + err.message);
      } finally {
        btn.textContent = textoOriginal;
        btn.disabled = false;
      }
    }
  }, true);
})();
