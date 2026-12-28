// voz-microfono.js - Dictado por voz en tiempo real para Aivana AI
(function () {
  'use strict';

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let reconocimiento = null;
  let escuchando = false;

  function iniciarMicrofono() {
    const inputChat = document.querySelector('#input-pregunta, textarea, input[type="text"]');
    if (!inputChat) return;

    // Localizar el botón del micrófono en la barra inferior (segundo botón junto al clip)
    const barra = inputChat.closest('form') || inputChat.parentElement;
    const botones = Array.from(barra.querySelectorAll('button'));
    const btnMic =
      document.getElementById('btn-microfono') ||
      document.getElementById('btn-voz') ||
      botones.find(b => (b.title || b.ariaLabel || '').toLowerCase().includes('voz') || (b.title || '').toLowerCase().includes('mic')) ||
      botones[1]; // En tu barra es el segundo icono, justo después del clip

    if (!btnMic) return;

    if (!SpeechRecognition) {
      btnMic.addEventListener('click', e => {
        e.preventDefault();
        alert('Tu navegador no soporta dictado por voz nativo. Usa Google Chrome o Microsoft Edge.');
      }, true);
      return;
    }

    reconocimiento = new SpeechRecognition();
    reconocimiento.lang = 'es-ES';
    reconocimiento.continuous = true;
    reconocimiento.interimResults = true;

    let textoBase = '';

    reconocimiento.onstart = () => {
      escuchando = true;
      textoBase = inputChat.value.trim();
      btnMic.style.color = '#ef4444';
      btnMic.style.background = '#fee2e2';
      btnMic.style.borderRadius = '8px';
      btnMic.title = 'Escuchando... Haz clic para detener';
    };

    reconocimiento.onresult = event => {
      let transcrito = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcrito += event.results[i][0].transcript;
      }
      inputChat.value = (textoBase ? textoBase + ' ' : '') + transcrito;
      inputChat.dispatchEvent(new Event('input', { bubbles: true }));
    };

    reconocimiento.onerror = event => {
      console.error('Error de micrófono:', event.error);
      if (event.error === 'not-allowed') {
        alert('Permiso de micrófono denegado. Actívalo en el icono del candado junto a la URL arriba a la izquierda.');
      }
      detener();
    };

    reconocimiento.onend = () => {
      if (escuchando) detener();
    };

    function detener() {
      escuchando = false;
      try { reconocimiento.stop(); } catch (e) {}
      btnMic.style.color = '';
      btnMic.style.background = '';
      btnMic.title = 'Hablar por micrófono';
    }

    // Interceptar clic en el botón del micrófono
    btnMic.addEventListener('click', e => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (escuchando) {
        detener();
      } else {
        try {
          reconocimiento.start();
        } catch (err) {
          detener();
        }
      }
    }, true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarMicrofono);
  else iniciarMicrofono();
})();
