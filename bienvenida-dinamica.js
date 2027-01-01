(() => {
  const chat = document.getElementById("chat");
  const entrada = document.querySelector(".entrada");
  const acciones = document.querySelector(".acciones-rapidas");
  const topbar = document.querySelector(".topbar");

  if (!chat || !entrada) return;

  function actualizarBienvenida() {
    if (chat.children.length > 0) return;

    const rectEntrada = entrada.getBoundingClientRect();

    // En escritorio se conserva el posicionamiento actual.
    if (window.innerWidth > 768) {
      document.body.style.setProperty(
        "--av-bienvenida-top",
        `${Math.max(24, rectEntrada.top - 18)}px`
      );
      return;
    }

    const viewport = window.visualViewport;
    const inicioVisible = viewport
      ? viewport.offsetTop
      : 0;

    const finalVisible = viewport
      ? viewport.offsetTop + viewport.height
      : window.innerHeight;

    const rectTopbar = topbar
      ? topbar.getBoundingClientRect()
      : { bottom: 60 };

    const inicio = Math.max(
      rectTopbar.bottom + 18,
      inicioVisible + 12
    );

    const final = Math.min(
      rectEntrada.top - 18,
      finalVisible - 12
    );

    const espacio = Math.max(120, final - inicio);

    // El mensaje queda en la zona central-inferior del espacio disponible.
    const posicionMensaje = inicio + espacio * 0.45;

    document.body.style.setProperty(
      "--av-bienvenida-top",
      `${posicionMensaje}px`
    );
document.body.style.setProperty(
  "--av-entrada-top",
  `${rectEntrada.top}px`
);
    if (acciones) {
      const alturaAcciones = acciones.getBoundingClientRect().height;

      const posicionAcciones = Math.max(
        inicio,
        posicionMensaje - alturaAcciones - 20
      );

      document.body.style.setProperty(
        "--av-acciones-top",
        `${posicionAcciones}px`
      );
    }
  }

  const observador = new ResizeObserver(actualizarBienvenida);

  observador.observe(entrada);

  if (topbar) observador.observe(topbar);
  if (acciones) observador.observe(acciones);

  window.addEventListener("resize", actualizarBienvenida);
  window.addEventListener("orientationchange", actualizarBienvenida);

  if (window.visualViewport) {
    window.visualViewport.addEventListener(
      "resize",
      actualizarBienvenida
    );

    window.visualViewport.addEventListener(
      "scroll",
      actualizarBienvenida
    );
  }

  actualizarBienvenida();
})();
