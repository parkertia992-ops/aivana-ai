// use-computer-auto.js - Lanza los agentes al pulsar "Siguiente paso"
(function () {
  'use strict';

  const urlLocal = () => 'http://' + ['127', '0', '0', '1'].join('.') + ':' + '8766' + '/ping';
  let agenteEncendido = false;

  // Comprueba silenciosamente al abrir la página si ya estaba encendido
  fetch(urlLocal()).then(r => { if (r.ok) agenteEncendido = true; }).catch(() => {});

  function activarAgentes(callbackListo) {
    // Dispara inmediatamente el aviso nativo del navegador ("¿Quieres abrir Activar agentes?")
    window.location.href = 'aivana://start';

    let intentos = 0;
    const timer = setInterval(async () => {
      intentos++;
      if (intentos > 30) {
        clearInterval(timer);
        return;
      }
      try {
        const r = await fetch(urlLocal());
        if (r.ok) {
          clearInterval(timer);
          agenteEncendido = true;
          if (typeof callbackListo === 'function') callbackListo();
        }
      } catch (e) {
        // Esperando a que aceptes el aviso de Chrome...
      }
    }, 1000);
  }

  // Intercepta el clic de forma inmediata (síncrona) antes que use-computer.js
  document.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const texto = btn.textContent.trim().toLowerCase();
    if (texto.includes('siguiente paso') && !agenteEncendido) {
      e.preventDefault();
      e.stopImmediatePropagation();
      activarAgentes(() => {
        btn.click();
      });
    }
  }, true);
})();
