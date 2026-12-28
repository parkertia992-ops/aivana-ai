// use-computer-auto.js - Lanza los agentes al pulsar "Siguiente paso"
(function () {
  'use strict';

  function activarAgentes(callbackListo) {
    // Dispara el aviso limpio ("¿Quieres abrir Activar agentes?")
    window.location.href = 'aivana://start';

    // Comprueba cada segundo si servidor.py ya respondió en http://127.0.0
    let intentos = 0;
    const timer = setInterval(async () => {
      intentos++;
      if (intentos > 30) {
        clearInterval(timer);
        return;
      }
      try {
        const r = await fetch('http://127.0.0');
        if (r.ok) {
          clearInterval(timer);
          if (typeof callbackListo === 'function') callbackListo();
        }
      } catch (e) {
        // Esperando a que aceptes el aviso del navegador...
      }
    }, 1000);
  }

  // Intercepta el clic en "Siguiente paso" dentro de Use computer
  document.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const texto = btn.textContent.trim().toLowerCase();
    if (texto.includes('siguiente paso')) {
      // Primero verificamos si ya está encendido el servidor local
      fetch('http://127.0.0')
        .then(r => {
          if (!r.ok) throw new Error('Apagado');
        })
        .catch(() => {
          // Si está apagado, lanza el aviso del navegador y reintenta el clic solo al encender
          e.preventDefault();
          e.stopImmediatePropagation();
          activarAgentes(() => {
            btn.click();
          });
        });
    }
  }, true);
})();
