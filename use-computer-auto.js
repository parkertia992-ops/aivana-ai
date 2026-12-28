// use-computer-auto.js - Lanza los agentes al pulsar "Siguiente paso"
(function () {
  'use strict';

  const PUERTOS =;

  function activarAgentes(callbackListo) {
    // Dispara el aviso limpio ("¿Quieres abrir Activar agentes?") sin mostrar rutas
    window.location.href = 'aivana://start';

    // Espera en segundo plano a que servidor.py arranque en local
    let intentos = 0;
    const timer = setInterval(async () => {
      intentos++;
      if (intentos > 30) {
        clearInterval(timer);
        return;
      }
      for (const puerto of PUERTOS) {
        try {
          const r = await fetch(`http://127.0.0.1:${puerto}/estado`);
          if (r.ok) {
            clearInterval(timer);
            if (typeof callbackListo === 'function') callbackListo();
            return;
          }
        } catch (e) {
          // Esperando a que aceptes el aviso del navegador...
        }
      }
    }, 1000);
  }

  // Detecta el clic en "Siguiente paso" dentro de Use computer
  document.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const texto = btn.textContent.trim().toLowerCase();
    if (texto.includes('siguiente paso') || texto.includes('activar agente') || texto.includes('conectar pc')) {
      activarAgentes(() => {
        const btnVerificar = Array.from(document.querySelectorAll('button')).find(b =>
          b.textContent.toLowerCase().includes('verificar') || b.textContent.toLowerCase().includes('comprobar')
        );
        if (btnVerificar) btnVerificar.click();
      });
    }
  }, true);
})();
