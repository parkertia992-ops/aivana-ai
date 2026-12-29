
(() => {
  const entrada = document.querySelector(".entrada");
  const botonMas = document.getElementById("adjuntar");
  const selectorArchivos = document.getElementById("selector-archivos");
  const selectorModo = document.getElementById("selector-modo");
  const botonPensar = document.getElementById("boton-pensar");
  const microfono = document.getElementById("microfono");
  const mensaje = document.getElementById("mensaje");

  if (!entrada || !botonMas || !selectorArchivos || !mensaje) return;

  const ICONOS = {
    archivo: `<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg>`,
    biblioteca: `<svg viewBox="0 0 24 24"><path d="M4 5h16v15H4z"/><path d="M8 3v4M16 3v4M4 10h16"/></svg>`,
    imagen: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`,
    web: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></svg>`,
    investigacion: `<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3M11 7v8M7 11h8"/></svg>`,
    dibujo: `<svg viewBox="0 0 24 24"><path d="m3 17.25 11.06-11.06a2.12 2.12 0 0 1 3 3L6 20.25 3 21z"/><path d="m14 6 4 4"/></svg>`,
    cerebro: `<svg viewBox="0 0 24 24"><path d="M12 4a4 4 0 0 0-7 2 4 4 0 0 0-1 7 4 4 0 0 0 3 6h5z"/><path d="M12 4a4 4 0 0 1 7 2 4 4 0 0 1 1 7 4 4 0 0 1-3 6h-5z"/><path d="M8 8v2M7 14h2M16 8v2M15 14h2M12 4v16"/></svg>`,
    github: `<svg viewBox="0 0 24 24"><path d="M9 19c-4 1.5-4-2.5-6-3m12 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 19 4.77 5.07 5.07 0 0 0 18.91 1S17.73.65 15 2.48a13.38 13.38 0 0 0-7 0C5.27.65 4.09 1 4.09 1A5.07 5.07 0 0 0 4 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 8 18.13V22"/></svg>`
  };

  const envoltura = document.createElement("div");
  envoltura.className = "composer-plus-wrap";

  botonMas.parentNode.insertBefore(envoltura, botonMas);
  envoltura.appendChild(botonMas);

  botonMas.classList.add("composer-plus");

  const menu = document.createElement("div");
  menu.id = "menu-herramientas";
  menu.className = "menu-herramientas";

  menu.innerHTML = `
    <div class="herramientas-titulo">Herramientas</div>

    <button type="button" data-action="files">
      ${ICONOS.archivo}
      <span><strong>Añadir fotos y archivos</strong><small>Sube archivos desde tu dispositivo</small></span>
    </button>

    <button type="button" data-action="library">
      ${ICONOS.biblioteca}
      <span><strong>Abrir biblioteca</strong><small>Explora tus archivos e imágenes guardados</small></span>
    </button>

    <div class="herramientas-separador"></div>

    <button type="button" data-action="image">
      ${ICONOS.imagen}
      <span><strong>Crear una imagen</strong><small>Genera una imagen con una descripción</small></span>
    </button>

    <button type="button" data-action="web">
      ${ICONOS.web}
      <span><strong>Búsqueda web</strong><small>Busca información en Internet</small></span>
    </button>

    <button type="button" data-action="research" disabled title="Función todavía no implementada">
      ${ICONOS.investigacion}
      <span><strong>Investigación avanzada</strong><small>Próximamente</small></span>
    </button>

    <button type="button" data-action="draw" disabled title="Función todavía no implementada">
      ${ICONOS.dibujo}
      <span><strong>Dibujar</strong><small>Próximamente</small></span>
    </button>

    <button type="button" data-action="reasoning">
      ${ICONOS.cerebro}
      <span><strong>Razonamiento</strong><small>Activa respuestas detalladas</small></span>
    </button>

    <button type="button" data-action="github">
      ${ICONOS.github}
      <span><strong>GitHub</strong><small>Trabaja con un repositorio</small></span>
    </button>
  `;

  envoltura.appendChild(menu);

  const funciones = document.createElement("div");
  funciones.id = "funciones-activas";
  funciones.className = "funciones-activas";

  envoltura.insertAdjacentElement("afterend", funciones);

  if (selectorModo) funciones.appendChild(selectorModo);
  if (botonPensar) funciones.appendChild(botonPensar);

  const accionesActivas = new Map();

  function cerrarMenu() {
    menu.classList.remove("abierto");
    botonMas.setAttribute("aria-expanded", "false");
  }

  function crearFuncionActiva(id, nombre, icono) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "funcion-activa";
    chip.dataset.activeTool = id;
    chip.innerHTML = `${icono}<span>${nombre}</span><span class="funcion-x">×</span>`;

    chip.addEventListener("click", () => {
      desactivarFuncion(id);
    });

    funciones.appendChild(chip);
    accionesActivas.set(id, chip);
  }

  function desactivarFuncion(id) {
    const chip = accionesActivas.get(id);
    if (chip) chip.remove();

    accionesActivas.delete(id);

    if (id === "image") window.aivanaImagenActiva = false;
    if (id === "web") window.aivanaBuscarActivo = false;

    if (id === "github") {
      mensaje.placeholder = "Escribe tu pregunta...";
    }
  }

  function activarFuncion(id) {
    if (accionesActivas.has(id)) {
      desactivarFuncion(id);
      return;
    }

    const datos = {
      image: ["Crear imagen", ICONOS.imagen],
      web: ["Búsqueda web", ICONOS.web],
      github: ["GitHub", ICONOS.github]
    };

    if (!datos[id]) return;

    crearFuncionActiva(id, datos[id][0], datos[id][1]);

    if (id === "image") {
      window.aivanaImagenActiva = true;
      mensaje.placeholder = "Describe la imagen que quieres crear...";
    }

    if (id === "web") {
      window.aivanaBuscarActivo = true;
      mensaje.placeholder = "¿Qué quieres buscar en Internet?";
    }

    if (id === "github") {
      mensaje.placeholder = "Pega el enlace de tu repositorio de GitHub...";
    }

    mensaje.focus();
  }

  menu.addEventListener("click", event => {
    const boton = event.target.closest("[data-action]");
    if (!boton || boton.disabled) return;

    const accion = boton.dataset.action;

    cerrarMenu();

    if (accion === "files") {
      selectorArchivos.click();
      return;
    }

    if (accion === "library") {
      if (typeof abrirBiblioteca === "function") {
        abrirBiblioteca();
      }
      return;
    }

    if (accion === "reasoning") {
      if (botonPensar) botonPensar.click();
      return;
    }

    activarFuncion(accion);
  });

  document.addEventListener("click", event => {
    if (!envoltura.contains(event.target)) cerrarMenu();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") cerrarMenu();
  });

  if (microfono) {
    microfono.title = "Dictar por voz";
  }
})();
