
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
  <div class="menu-lista">
    <button type="button" data-action="files">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
      <span>Subir un archivo</span>
    </button>
    <button type="button" data-action="mas">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4"/></svg>
      <span>Habilidades</span>
      <svg class="flecha" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="9 18 15 12 9 6"/></svg>
    </button>
    <button type="button" data-action="plugins">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      <span>Agregar conector</span>
    </button>
   <button type="button" data-action="library">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h16v15H4z"/><path d="M8 3v4M16 3v4M4 10h16"/></svg>
  <span>Biblioteca</span>
  <svg class="flecha" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="9 18 15 12 9 6"/></svg>
</button>
  </div>
<div class="herramientas-mas" hidden>
  <button type="button" data-action="image">
    <svg class="accion-flecha" viewBox="0 0 24 24" fill="none"
         stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 4c8 0 12 4 12 12v3"/>
      <path d="m11 15 4 4 4-4"/>
    </svg>
    ${ICONOS.imagen}
    <span>Crear una imagen</span>
  </button>

  <button type="button" data-action="vision">
    <svg class="accion-flecha" viewBox="0 0 24 24" fill="none"
         stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 4c8 0 12 4 12 12v3"/>
      <path d="m11 15 4 4 4-4"/>
    </svg>
    ${ICONOS.imagen}
    <span>Analizar una imagen</span>
  </button>

  <button type="button" data-action="research">
    <svg class="accion-flecha" viewBox="0 0 24 24" fill="none"
         stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 4c8 0 12 4 12 12v3"/>
      <path d="m11 15 4 4 4-4"/>
    </svg>
    ${ICONOS.investigacion}
    <span>Investigación profunda</span>
  </button>
</div>
`;

const PLUGINS_INTERNOS = [
  ["Notas", "Guardar y consultar notas", "N", "guardar nota"],
  ["Tareas", "Organizar pendientes", "T", "muéstrame mis tareas"],
  ["Calendario", "Guardar y consultar eventos", "C", "muéstrame mis próximos eventos"],
  ["Fecha y hora", "Fechas y cálculos de tiempo", "⌚", "¿qué fecha y hora es?"],
  ["Matemáticas", "Cálculos y conversiones", "∑", "ayúdame con un cálculo"],
  ["Texto", "Analizar y transformar textos", "Aa", "analiza este texto"],
  ["Generadores", "Crear UUID y valores aleatorios", "✦", "genera un UUID"],
  ["Memoria", "Guardar y consultar datos", "M", "¿qué recuerdas de mí?"]
];

const PLUGINS_EXTERNOS = [
  ["Gmail", "gmail", "Correo electrónico"],
  ["Google Drive", "googledrive", "Archivos y documentos"],
  ["Google Calendar", "googlecalendar", "Calendario"],
  ["Google Sheets", "googlesheets", "Hojas de cálculo"],
  ["Google Tareas", "googletasks", "Tareas de Google"],
  ["Google Contactos", "googlecontacts", "Contactos"],
  ["GitHub", "github", "Repositorios y código"],
  ["Slack", "slack", "Mensajes de equipo"],
  ["Dropbox", "dropbox", "Almacenamiento en la nube"],
  ["HubSpot", "hubspot", "CRM y ventas"],
  ["Figma", "figma", "Diseño de interfaces"],
  ["Outlook", "microsoftoutlook", "Correo de Microsoft"],
  ["Canva", "canva", "Diseño gráfico"],
  ["Power BI", "powerbi", "Análisis de datos"],
  ["Firebase", "firebase", "Servicios de desarrollo"],
  ["Zapier", "zapier", "Automatizaciones"],
  ["Make", "make", "Automatizaciones"],
  ["QuickBooks", "quickbooks", "Contabilidad"],
  ["Mailchimp", "mailchimp", "Marketing por correo"],
  ["Grammarly", "grammarly", "Corrección de textos"],
  ["ChatGPT", "openai", "Herramientas de OpenAI"]
];

function crearPluginMini(nombre, descripcion, logo, tipo, prompt) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "plugin-mini";
  b.title = descripcion;

  const marca = document.createElement("span");
  marca.className = "plugin-mini-logo";

  if (tipo === "externo") {
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.src = "https://cdn.jsdelivr.net/npm/simple-icons@11/icons/" + logo + ".svg";
    img.onerror = () => {
      marca.textContent = nombre.slice(0, 1);
    };
    marca.appendChild(img);
  } else {
    marca.textContent = logo;
  }

  const texto = document.createElement("span");
  texto.className = "plugin-mini-texto";

  const titulo = document.createElement("strong");
  titulo.textContent = nombre;

  const detalle = document.createElement("small");
  detalle.textContent = descripcion;

  texto.append(titulo, detalle);
  b.append(marca, texto);

  b.addEventListener("click", () => {
    cerrarMenu();

    if (tipo === "externo") {
      const abrirPlugins = document.getElementById("abrir-plugins");

      if (abrirPlugins) abrirPlugins.click();
      return;
    }

    mensaje.value = prompt;
    mensaje.focus();
    mensaje.dispatchEvent(new Event("input", { bubbles: true }));
  });

  return b;
}

const internos = menu.querySelector("#plugins-internos");
const externos = menu.querySelector("#plugins-externos");

if (internos) {
  PLUGINS_INTERNOS.forEach(p => {
    internos.appendChild(
      crearPluginMini(p[0], p[1], p[2], "interno", p[3])
    );
  });
}

if (externos) {
  PLUGINS_EXTERNOS.forEach(p => {
    externos.appendChild(
      crearPluginMini(p[0], p[2], p[1], "externo")
    );
  });
}

 
document.body.appendChild(menu);

  botonMas.type = "button";
  botonMas.setAttribute("aria-haspopup", "true");
  botonMas.setAttribute("aria-expanded", "false");
  botonMas.setAttribute("aria-controls", "menu-herramientas");

  botonMas.addEventListener("click", event => {
    event.preventDefault();
    event.stopImmediatePropagation();

    const estaAbierto = menu.classList.contains("abierto");

    cerrarMenu();

    if (!estaAbierto) {
      menu.classList.add("abierto");
      botonMas.setAttribute("aria-expanded", "true");
      posicionarMenu();
    }
  }, true);



  const funciones = document.createElement("div");

  funciones.id = "funciones-activas";
  funciones.className = "funciones-activas";

  envoltura.insertAdjacentElement("afterend", funciones);

  if (selectorModo) funciones.appendChild(selectorModo);

const botonWebActivo = document.createElement("button");
botonWebActivo.type = "button";
botonWebActivo.id = "boton-web-activo";
botonWebActivo.setAttribute("aria-label", "Buscar en la web");
botonWebActivo.title = "Buscar en la web";
botonWebActivo.innerHTML = `${ICONOS.web}<span>Buscar en la web</span>`;
botonWebActivo.hidden = false;

const botonEnviar = document.getElementById("enviar");

if (botonEnviar) {
  botonEnviar.insertAdjacentElement("beforebegin", botonWebActivo);
}

if (botonPensar && botonEnviar) {
  botonEnviar.insertAdjacentElement("afterend", botonPensar);
}
  const accionesActivas = new Map();
const accionesRapidas = document.createElement("div");
accionesRapidas.id = "acciones-rapidas";
accionesRapidas.className = "acciones-rapidas";

accionesRapidas.innerHTML = `
  <button type="button" data-action="image">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 4c8 0 12 4 12 12v3"/>
      <path d="m11 15 4 4 4-4"/>
    </svg>
    ${ICONOS.imagen}
    <span>Crear una imagen</span>
  </button>

  <button type="button" data-action="vision">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 4c8 0 12 4 12 12v3"/>
      <path d="m11 15 4 4 4-4"/>
    </svg>
    ${ICONOS.imagen}
    <span>Analizar una imagen</span>
  </button>

  <button type="button" data-action="research">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 4c8 0 12 4 12 12v3"/>
      <path d="m11 15 4 4 4-4"/>
    </svg>
    ${ICONOS.investigacion}
    <span>Investigación profunda</span>
  </button>
`;

entrada.insertAdjacentElement("afterend", accionesRapidas);

accionesRapidas.addEventListener("click", event => {
  const boton = event.target.closest("[data-action]");
  if (!boton || boton.disabled) return;

  activarFuncion(boton.dataset.action);
});
function posicionarMenu() {
  const rect = botonMas.getBoundingClientRect();
  menu.style.position = "fixed";
  menu.style.left = Math.max(8, rect.left) + "px";
  menu.style.bottom = (window.innerHeight - rect.top + 8) + "px";
  menu.style.top = "auto";
  menu.style.right = "auto";
  menu.style.transform = "none";
  menu.style.width = "auto";
  menu.style.maxWidth = "220px";
  menu.style.maxHeight = "60vh";
  menu.style.overflowY = "auto";
}
  
  function cerrarMenu() {
  menu.classList.remove("abierto");
  botonMas.setAttribute("aria-expanded", "false");
}

menu.addEventListener("transitionend", event => {
  if (
    event.target !== menu ||
    event.propertyName !== "opacity" ||
    menu.classList.contains("abierto")
  ) {
    return;
  }

  menu.style.transform = "";
  menu.style.right = "";
  menu.style.top = "";
  menu.style.left = "";
  menu.style.width = "";
  menu.style.maxHeight = "";
  menu.style.position = "";
  menu.style.bottom = "";
  menu.style.boxSizing = "";
});

  const etiquetaHerramienta = document.createElement("div");
etiquetaHerramienta.className = "herramienta-activa-chip";
etiquetaHerramienta.hidden = true;

funciones.insertBefore(
  etiquetaHerramienta,
  selectorModo || null
);

function mostrarEtiquetaHerramienta(id) {
  const datos = {
    image: ["Crear imagen", ICONOS.imagen],
    vision: ["Analizar imagen", ICONOS.imagen],
    research: ["Investigación profunda", ICONOS.investigacion]
  };

  const dato = datos[id];
  if (!dato) return;

  etiquetaHerramienta.innerHTML = `
    ${dato[1]}
    <span>${dato[0]}</span>
    <button type="button" aria-label="Quitar herramienta">
      <svg viewBox="0 0 24 24" fill="none"
           stroke="currentColor" stroke-width="2"
           stroke-linecap="round">
        <path d="m6 6 12 12M18 6 6 18"/>
      </svg>
    </button>
  `;

  etiquetaHerramienta.hidden = false;

  etiquetaHerramienta.querySelector("button").onclick = () => {
    desactivarFuncion(id);
  };
}
function crearFuncionActiva(id) {
  const boton =
  accionesRapidas.querySelector(`[data-action="${id}"]`) ||
  menu.querySelector(`[data-action="${id}"]`);
  if (!boton) return;

  boton.classList.add("seleccionada");
  boton.setAttribute("aria-pressed", "true");

  accionesActivas.set(id, boton);
  mostrarEtiquetaHerramienta(id);
}

function desactivarFuncion(id) {
  const boton = accionesActivas.get(id);

  if (boton) {
    boton.classList.remove("seleccionada");
    boton.setAttribute("aria-pressed", "false");
  }

  accionesActivas.delete(id);

  if (id === "research") {
    window.aivanaInvestigacionActiva = false;
  }

  if (id === "image") {
    window.aivanaImagenActiva = false;
  }

  if (id === "vision") {
    window.aivanaAnalizarImagenActiva = false;
  }

  etiquetaHerramienta.classList.remove("visible");
setTimeout(() => {
  if (etiquetaHerramienta.hidden) return; 
  etiquetaHerramienta.hidden = true;
  etiquetaHerramienta.replaceChildren();
}, 280);
etiquetaHerramienta.hidden = false; 
  mensaje.placeholder = "Escribe tu pregunta...";
}
window.aivanaDesactivarFuncion = desactivarFuncion;
function activarFuncion(id) {
  // Si pulsa la herramienta que ya está activa, la desactiva.
  if (accionesActivas.has(id)) {
    desactivarFuncion(id);
    return;
  }

  // Desactiva cualquier herramienta anterior.
  for (const herramientaActiva of [...accionesActivas.keys()]) {
    desactivarFuncion(herramientaActiva);
  }

const datos = {
  image: ["Crear imagen", ICONOS.imagen],
  vision: ["Analizar imagen", ICONOS.imagen],
  web: ["Búsqueda web", ICONOS.web],
  research: ["Investigación profunda", ICONOS.investigacion],
  github: ["GitHub", ICONOS.github]
};

  if (!datos[id]) return;

  crearFuncionActiva(id);

  if (id === "image") {
    window.aivanaImagenActiva = true;
    mensaje.placeholder = "Describe la imagen que quieres crear...";
  }
if (id === "vision") {
  window.aivanaAnalizarImagenActiva = true;
  mensaje.placeholder = "Adjunta una imagen para analizarla...";
}
if (id === "web") {
  window.aivanaBuscarActivo = true;
  botonWebActivo.classList.add("activo");
  mensaje.placeholder = "¿Qué quieres buscar en Internet?";
}
  if (id === "research") {
    window.aivanaInvestigacionActiva = true;
    mensaje.placeholder = "¿Qué quieres investigar a fondo?";
  }

  if (id === "github") {
    mensaje.placeholder = "Pega el enlace de tu repositorio de GitHub...";
  }

  mensaje.focus();
}
botonWebActivo.addEventListener("click", () => {
  activarFuncion("web");
});
  menu.addEventListener("click", event => {
    const boton = event.target.closest("[data-action]");
    if (!boton || boton.disabled) return;

    const accion = boton.dataset.action;

if (accion === "mas") {
  event.preventDefault();
  event.stopPropagation();
  const mas = menu.querySelector(".herramientas-mas");
  if (mas) {
    mas.classList.toggle("abierto");
    mas.hidden = !mas.classList.contains("abierto");
  }
  return;
}

    if (accion === "files") {
      selectorArchivos.click();
      return;
    }

if (accion === "library") {
  event.preventDefault();

  cerrarMenu();

  if (typeof abrirBiblioteca === "function") {
    abrirBiblioteca();
  }

  return;
}
    
 if (accion === "reasoning") {
  if (botonPensar) botonPensar.click();
  return;
}

if (accion === "plugins") {
  const abrirPlugins = document.getElementById("abrir-plugins");
  if (abrirPlugins) abrirPlugins.click();
  return;
}

if (accion === "new-chat") {
  if (typeof window.aivanaNuevoChat === "function") {
    window.aivanaNuevoChat();
  } else {
    const nuevoChat = document.getElementById("nuevo-chat");
    if (nuevoChat) nuevoChat.click();
  }

  return;
}

activarFuncion(accion);
  });

document.addEventListener("click", event => {
  if (
    !envoltura.contains(event.target) &&
    !menu.contains(event.target)
  ) {
    cerrarMenu();
  }
});
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") cerrarMenu();
  });

  if (microfono) {
    microfono.title = "Dictar por voz";
  }
})();
