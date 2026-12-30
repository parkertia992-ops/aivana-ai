
(function () {
  "use strict";

  const mensajesIgnorables = [
    /ResizeObserver loop completed with undelivered notifications/i,
    /ResizeObserver loop limit exceeded/i
  ];

  const originalWarn = console.warn.bind(console);
  const originalError = console.error.bind(console);

  function esRuido(mensaje) {
    return mensajesIgnorables.some(patron => patron.test(mensaje));
  }

  function obtenerMensaje(args) {
    return args.map(item => {
      if (typeof item === "string") return item;

      if (item instanceof Error) {
        return item.message + " " + (item.stack || "");
      }

      return "";
    }).join(" ");
  }

  console.warn = function (...args) {
    if (esRuido(obtenerMensaje(args))) return;
    originalWarn(...args);
  };

  console.error = function (...args) {
    if (esRuido(obtenerMensaje(args))) return;
    originalError(...args);
  };

  window.addEventListener("unhandledrejection", function (event) {
    const error = event.reason;
    const mensaje = String(error?.message || error || "");

    if (
      error?.name === "AbortError" &&
      /abort|cancel/i.test(mensaje)
    ) {
      event.preventDefault();
    }
  });

})();
