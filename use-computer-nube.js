// use-computer-nube.js - Pantalla virtual en la nube sin descargas
(function () {
  'use strict';

  function mostrarVisorNube(liveUrl) {
    let modal = document.getElementById('av-visor-nube');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'av-visor-nube';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:9900;background:rgba(0,0,0,0.75);' +
        'display:flex;align-items:center;justify-content:center;padding:20px;';
      modal.innerHTML = `
        <div style="width:100%;max-width:1050px;height:82vh;background:#18181b;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;border:1px solid #3f3f46;">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:#27272a;color:#fff;font-size:14px;">
            <span>Navegador Virtual en la Nube (Aivana Cloud)</span>
            <button id="av-cerrar-nube" style="background:#ef4444;color:#fff;border:none;padding:6px 12px;border-radius:8px;cursor:pointer;font-weight:500;">Cerrar sesión</button>
          </div>
          <iframe id="av-iframe-nube" src="" style="flex:1;width:100%;border:none;background:#fff;" allow="clipboard-read; clipboard-write"></iframe>
        </div>`;
      document.body.appendChild(modal);
      document.getElementById('av-cerrar-nube').onclick = () => {
        document.getElementById('av-iframe-nube').src = 'about:blank';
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
        mostrarVisorNube(datos.liveUrl);
      } catch (err) {
        alert('No se pudo abrir el navegador virtual: ' + err.message);
      } finally {
        btn.textContent = textoOriginal;
        btn.disabled = false;
      }
    }
  }, true);
})();
