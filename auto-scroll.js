(function () {
  let ultimaAccion = 0;

  // Marca que el usuario acaba de enviar algo (clic en la barra o Enter).
  function marcarEnvio() {
    ultimaAccion = Date.now();
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('.entrada')) marcarEnvio();
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) marcarEnvio();
  }, true);

  // Cuando aparece un mensaje nuevo en el chat justo después de enviar, baja suavemente hasta él.
  const observer = new MutationObserver((mutaciones) => {
    if (Date.now() - ultimaAccion > 3000) return;

    let ultimo = null;
    mutaciones.forEach((m) => {
      m.addedNodes.forEach((nodo) => {
        if (nodo.nodeType === 1 && nodo.closest && nodo.closest('#chat')) {
          ultimo = nodo;
        }
      });
    });

    if (ultimo) {
      requestAnimationFrame(() => {
        ultimo.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
})();