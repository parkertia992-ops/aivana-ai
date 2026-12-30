
(function () {
  "use strict";

  function obtenerTexto(error) {
    if (!error) return "";
    if (typeof error === "string") return error;

    return [
      error.message,
      error.stack,
      error.cause?.message
    ].filter(Boolean).join(" ");
  }

  function traducir(error, contexto = "general") {
    const detalle = obtenerTexto(error);
    const texto = detalle.toLowerCase();

    // Las claves y configuraciones internas nunca se muestran.
    if (
      /api.?key|apikey|authorization|unauthorized|invalid.?api.?key|401|403|credential|token inválido|missing.*key|falta.*key|no está configurad/.test(texto)
    ) {
      return "Este servicio no está disponible en este momento. Inténtalo más tarde.";
    }

    if (
      /429|rate.?limit|too many requests|quota|límite de uso/.test(texto)
    ) {
      return "El servicio está recibiendo muchas solicitudes. Espera un momento e inténtalo de nuevo.";
    }

    if (
      /failed to fetch|networkerror|network request|fetch failed|timeout|timed out|connection|conexión/.test(texto)
    ) {
      return "Parece que hubo un problema de conexión. Comprueba tu internet e inténtalo nuevamente.";
    }

    if (
      contexto === "busqueda" ||
      /serper|buscar-web|búsqueda|busqueda|search/.test(texto)
    ) {
      return "No pude completar la búsqueda en este momento. Inténtalo de nuevo.";
    }

    if (
      contexto === "imagen" ||
      /image|imagen|openai|generar imagen|editar imagen/.test(texto)
    ) {
      return "No pude procesar la imagen esta vez. Inténtalo nuevamente.";
    }

    if (
      contexto === "archivo" ||
      /pdf|archivo|documento|file|formato/.test(texto)
    ) {
      return "No pude procesar ese archivo. Comprueba que sea válido e inténtalo otra vez.";
    }

    if (
      /groq|openai|supabase|cloudflare|http \d{3}|internal server error/.test(texto)
    ) {
      return "Estamos teniendo un problema temporal con el servicio. Inténtalo nuevamente.";
    }

    return "Algo no salió como esperábamos. Inténtalo de nuevo.";
  }

  function registrar(error, contexto = "general") {
    console.error(
      "[Aivana][" + contexto + "] Error técnico:",
      error
    );

    return traducir(error, contexto);
  }

  window.AivanaErrores = {
    traducir,
    registrar
  };
})();
