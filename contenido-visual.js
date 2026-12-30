
(function () {
  "use strict";

  function urlSegura(valor) {
    try {
      const url = new URL(valor);

      if (!["https:", "http:"].includes(url.protocol)) {
        return "";
      }

      return url.href;
    } catch {
      return "";
    }
  }

  function crearTarjeta(visual) {
    const enlace = urlSegura(visual.link);
    const imagen = urlSegura(visual.image);

    if (!enlace || !imagen) return null;

    const tarjeta = document.createElement("a");
    tarjeta.className = "av-visual-card";
    tarjeta.href = enlace;
    tarjeta.target = "_blank";
    tarjeta.rel = "noopener noreferrer";

    const portada = document.createElement("div");
    portada.className = "av-visual-cover";

    const img = document.createElement("img");
    img.src = imagen;
    img.alt = String(visual.title || "Contenido visual");
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";

    img.addEventListener("error", () => {
      tarjeta.remove();
    });

    portada.appendChild(img);

    if (visual.type === "video") {
      const reproduccion = document.createElement("span");
      reproduccion.className = "av-visual-play";
      reproduccion.setAttribute("aria-label", "Abrir vídeo");
      reproduccion.textContent = "▶";
      portada.appendChild(reproduccion);
    }

tarjeta.appendChild(portada);

    return tarjeta;
  }



  async function render(elemento, visuales) {
    if (
      !elemento ||
      !Array.isArray(visuales) ||
      !window.AivanaFiltroVisual
    ) return;

    // Comprobar las imágenes antes de crear cualquier tarjeta.
    const validos = await window.AivanaFiltroVisual.filtrar(visuales);

    // Si el usuario cambió de conversación durante la comprobación,
    // no insertar imágenes en un mensaje que ya no está visible.
    if (!elemento.isConnected || !validos.length) return;

    const bloque = document.createElement("section");
    bloque.className = "av-visual-section";

    const encabezado = document.createElement("div");
    encabezado.className = "av-visual-heading";
    encabezado.textContent = "Contenido relacionado";

    const lista = document.createElement("div");
    lista.className = "av-visual-list";

    validos.forEach(visual => {
      const tarjeta = crearTarjeta(visual);

      if (tarjeta) {
        lista.appendChild(tarjeta);
      }
    });

    if (!lista.children.length) return;

    bloque.append(encabezado, lista);

    const parrafos = Array.from(elemento.children)
      .filter(n => n.tagName === "P");

    if (parrafos.length >= 2) {
      parrafos[1].after(bloque);
    } else {
      const encabezadoSeccion = Array.from(elemento.children)
        .find(n => ["H2", "H3"].includes(n.tagName));

      if (encabezadoSeccion) {
        encabezadoSeccion.after(bloque);
      } else {
        elemento.appendChild(bloque);
      }
    }
  }

  window.AivanaContenidoVisual = {
    render
  };
})();
