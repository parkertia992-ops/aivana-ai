
(function () {
  "use strict";

  function comprobarImagen(url, tiempoMaximo = 9000) {
    return new Promise(resolve => {
      if (typeof url !== "string" || !url.trim()) {
        resolve(false);
        return;
      }

      const imagen = new Image();
      let finalizado = false;

      const terminar = resultado => {
        if (finalizado) return;
        finalizado = true;
        clearTimeout(temporizador);
        resolve(resultado);
      };

      const temporizador = setTimeout(() => {
        terminar(false);
      }, tiempoMaximo);

      imagen.onload = () => {
        terminar(
          imagen.naturalWidth > 0 &&
          imagen.naturalHeight > 0
        );
      };

      imagen.onerror = () => terminar(false);
      imagen.referrerPolicy = "no-referrer";
      imagen.src = url;
    });
  }

  async function filtrar(visuales) {
    if (!Array.isArray(visuales)) return [];

    const candidatos = visuales
      .filter(visual =>
        visual &&
        (visual.type === "image" || visual.type === "video") &&
        typeof visual.image === "string" &&
        typeof visual.link === "string"
      )
      .slice(0, 8);

    const resultados = await Promise.all(
      candidatos.map(async visual => ({
        visual,
        disponible: await comprobarImagen(visual.image)
      }))
    );

    return resultados
      .filter(resultado => resultado.disponible)
      .map(resultado => resultado.visual);
  }

  window.AivanaFiltroVisual = {
    comprobarImagen,
    filtrar
  };
})();
