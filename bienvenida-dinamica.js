
(() => {
  const chat = document.getElementById("chat");
  const entrada = document.querySelector(".entrada");

  if (!chat || !entrada) return;

  function actualizarBienvenida() {
    if (chat.children.length > 0) return;

    const rect = entrada.getBoundingClientRect();

    const posicion = Math.max(24, rect.top - 18);

    document.body.style.setProperty(
      "--av-bienvenida-top",
      `${posicion}px`
    );
  }

  const observador = new ResizeObserver(actualizarBienvenida);

  observador.observe(entrada);

  window.addEventListener("resize", actualizarBienvenida);
  window.addEventListener("orientationchange", actualizarBienvenida);

  actualizarBienvenida();
})();
