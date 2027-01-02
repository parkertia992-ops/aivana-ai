
(() => {
  "use strict";

  const CHAT = document.getElementById("chat");
  const INPUT = document.getElementById("mensaje");
  const STORAGE = "aivana_conversaciones";
  const ACTUAL = "aivana_actual";
  const REENVIO = "aivana_interaccion_reenviar";

  if (!CHAT || !INPUT) return;

  const css = document.createElement("style");

css.textContent = `
  #chat .burbuja {
    position: relative;
  }

  #chat .aivana-acciones {
    display: flex;
    align-items: center;
    gap: 6px;
    align-self: stretch;
    margin-top: -55px;
    margin-bottom: -45px;
    padding: 0 5px;
    position: relative;
    z-index: 2;
  }

  #chat .burbuja.usuario + .aivana-acciones {
    justify-content: flex-end;
  }

#chat .burbuja.ia + .aivana-acciones {
  justify-content: flex-start;
  padding-left: 36px;
}
  #chat .aivana-accion {
    width: 27px;
    height: 25px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: #858585;
    cursor: pointer;
  }

  #chat .aivana-accion:hover {
    background: rgba(127,127,127,.15);
    color: #444;
  }

  #chat .aivana-accion svg {
    width: 15px;
    height: 15px;
  }

  #chat .burbuja.aivana-citado {
    background: #D1D5DB !important;
    color: #202124 !important;
    outline: 2px solid rgba(100,100,100,.25);
    outline-offset: 2px;
  }

  #aivana-cita {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 8px;
  padding: 9px 12px;
  border-left: 3px solid #888;
  border-radius: 7px;
  background: rgba(127,127,127,.12);
  color: inherit;
  font-size: 12px;
}

  #aivana-cita div {
    flex: 1;
    min-width: 0;
  }

  #aivana-cita span {
    display: block;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  #aivana-cita button {
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
    font-size: 18px;
  }

  @media (max-width: 768px) {
    #chat .aivana-acciones {
      margin-top: -11px;
      margin-bottom: -1px;
    }
  }
`;

document.head.appendChild(css);
  const iconos = {
  editar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4"/><path d="M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20Z"/></svg>',
  copiar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
  responder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 17-5-5 5-5"/><path d="M4 12h10a6 6 0 0 1 6 6v1"/></svg>',
  escuchar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10v4"/><path d="M7 6v12"/><path d="M11 3v18"/><path d="M15 7v10"/><path d="M19 10v4"/></svg>'
};

  let cita = null;
  let toque = null;

  function obtenerConversaciones() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE) || "[]");
    } catch {
      return [];
    }
  }

  function obtenerDatos(burbuja) {
    const burbujas = [...CHAT.querySelectorAll(":scope > .burbuja")];
    const indice = burbujas.indexOf(burbuja);
    const id = localStorage.getItem(ACTUAL);
    const conversaciones = obtenerConversaciones();
    const conv = conversaciones.find(c => c.id === id);

    if (!conv || indice < 0 || !conv.mensajes[indice]) return null;

    return {
      indice,
      id,
      conv,
      mensaje: conv.mensajes[indice]
    };
  }

  function textoMensaje(mensaje) {
    return String(
      mensaje.content || mensaje.prompt || "Imagen"
    ).trim();
  }

  function crearBoton(tipo, titulo) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "aivana-accion";
    boton.title = titulo;
    boton.setAttribute("aria-label", titulo);
    boton.dataset.accion = tipo;
    boton.innerHTML = iconos[tipo];
    return boton;
  }

function agregarAcciones(burbuja) {
  if (burbuja.dataset.aivanaAcciones) return;

  const datos = obtenerDatos(burbuja);
  if (!datos) return;

  burbuja.dataset.aivanaAcciones = "1";

  const acciones = document.createElement("div");
  acciones.className = "aivana-acciones";

  if (
    datos.mensaje.role === "user" &&
    !(datos.mensaje.archivos || []).length
  ) {
    acciones.appendChild(
      crearBoton("editar", "Editar mensaje")
    );
  }

  const esImagen = Boolean(
    (datos.mensaje.archivos || []).some(archivo =>
      String(archivo.type || archivo.mimeType || "")
        .startsWith("image/")
    )
  ) || Boolean(
    datos.mensaje.image ||
    datos.mensaje.imageUrl ||
    datos.mensaje.imagen
  );

  if (!esImagen) {
    acciones.appendChild(
      crearBoton("copiar", "Copiar mensaje")
    );

    acciones.appendChild(
      crearBoton("responder", "Responder")
    );
  }

  // Las acciones quedan fuera de la burbuja.
  burbuja.insertAdjacentElement("afterend", acciones);
}
  function instalarAcciones() {
    CHAT.querySelectorAll(":scope > .burbuja")
      .forEach(agregarAcciones);
  }

  function mostrarCita(burbuja) {
    const datos = obtenerDatos(burbuja);
    if (!datos) return;

    cita = {
      role: datos.mensaje.role,
      content: textoMensaje(datos.mensaje)
    };

    document.getElementById("aivana-cita")?.remove();

    const entrada = document.querySelector(".entrada");
    if (!entrada?.parentNode) return;

    const vista = document.createElement("div");
    vista.id = "aivana-cita";

    vista.innerHTML = `
      <div>
        <strong></strong>
        <span></span>
      </div>
      <button type="button" aria-label="Cancelar">×</button>
    `;

    vista.querySelector("strong").textContent =
      cita.role === "user"
        ? "Respondiendo a tu mensaje"
      : "Respondiendo a este mensaje";

    vista.querySelector("span").textContent =
      cita.content.slice(0, 220);

    vista.querySelector("button").onclick = limpiarCita;

    entrada.parentNode.insertBefore(vista, entrada);
    INPUT.focus();
  }

  function limpiarCita() {
    cita = null;
    document.getElementById("aivana-cita")?.remove();
  }

  function incluirCita() {
    if (!cita) return;

    const prefijo =
`[Responde específicamente a este mensaje anterior: "${cita.content.slice(0, 5000)}"]\n\n`;

    INPUT.value = prefijo + INPUT.value;
    INPUT.dispatchEvent(new Event("input", { bubbles: true }));

    limpiarCita();
  }

  async function copiarMensaje(burbuja) {
    const datos = obtenerDatos(burbuja);
    if (!datos) return;

    const texto = textoMensaje(datos.mensaje);

    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      const auxiliar = document.createElement("textarea");
      auxiliar.value = texto;
      auxiliar.style.position = "fixed";
      auxiliar.style.opacity = "0";

      document.body.appendChild(auxiliar);
      auxiliar.select();

      try {
        document.execCommand("copy");
      } finally {
        auxiliar.remove();
      }
    }
  }

  function editarMensaje(burbuja) {
    if (CHAT.querySelector(".burbuja.cargando")) {
      alert("Espera a que termine la respuesta.");
      return;
    }

    const datos = obtenerDatos(burbuja);
    if (!datos || datos.mensaje.role !== "user") return;

    if ((datos.mensaje.archivos || []).length) {
      alert("Este mensaje contiene archivos y no se puede editar.");
      return;
    }

    const nuevo = prompt(
      "Edita tu mensaje:",
      datos.mensaje.content || ""
    );

    if (nuevo === null) return;

    const texto = nuevo.trim();
    if (!texto) return;

    const conversaciones = obtenerConversaciones();
    const conv = conversaciones.find(c => c.id === datos.id);

    if (!conv) return;

    // Elimina el mensaje seleccionado y todo lo posterior.
    conv.mensajes.splice(datos.indice);

    localStorage.setItem(
      STORAGE,
      JSON.stringify(conversaciones)
    );

    // Se recuperará y enviará después de recargar el chat.
    sessionStorage.setItem(
      REENVIO,
      JSON.stringify({
        id: datos.id,
        texto
      })
    );

    location.reload();
  }

  document.addEventListener("click", event => {
    const boton = event.target.closest(
      "#chat .aivana-accion"
    );

    if (!boton) return;

const acciones = boton.closest(".aivana-acciones");
const burbuja = acciones?.previousElementSibling;

if (!burbuja?.classList.contains("burbuja")) return;

    switch (boton.dataset.accion) {
      case "editar":
        editarMensaje(burbuja);
        break;

      case "copiar":
        copiarMensaje(burbuja);
        break;

      case "responder":
        mostrarCita(burbuja);
        break;
    }
  });

  // Añade el contexto citado antes de que el envío existente se ejecute.
  document.addEventListener("click", event => {
    if (event.target.closest("#enviar")) {
      incluirCita();
    }
  }, true);

  document.addEventListener("keydown", event => {
    if (
      event.target.id === "mensaje" &&
      event.key === "Enter" &&
      !event.shiftKey
    ) {
      incluirCita();
    }
  }, true);

    // Responder mediante un deslizamiento rápido y marcado hacia la derecha.
  CHAT.addEventListener("touchstart", event => {
    const objetivo = event.target;
    const burbuja = objetivo.closest(".burbuja");

    if (
      !burbuja ||
      objetivo.closest("button") ||
      objetivo.closest("img, picture, figure, .caja-imagen")
    ) {
      toque = null;
      return;
    }

    toque = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
      inicio: performance.now(),
      burbuja
    };
  }, { passive: true });

  CHAT.addEventListener("touchend", event => {
    if (!toque) return;

    const dx = event.changedTouches[0].clientX - toque.x;
    const dy = event.changedTouches[0].clientY - toque.y;
    const duracion = performance.now() - toque.inicio;
    const velocidad = dx / Math.max(duracion, 1);

    if (
      dx >= 90 &&
      Math.abs(dy) < 40 &&
      duracion <= 350 &&
      velocidad >= 0.55
    ) {
      mostrarCita(toque.burbuja);
    }

    toque = null;
  }, { passive: true });

  CHAT.addEventListener("touchcancel", () => {
    toque = null;
  }, { passive: true });
  // Observa las burbujas nuevas y vuelve a comprobar los mensajes
  // cuando Aivana termina de generar una respuesta.
  new MutationObserver(instalarAcciones).observe(CHAT, {
    childList: true,
    subtree: true
  });

  instalarAcciones();

  const comprobador = setInterval(instalarAcciones, 500);
  setTimeout(() => clearInterval(comprobador), 15000);

  // Recupera y vuelve a enviar un mensaje editado.
  window.addEventListener("load", () => {
    const pendiente = sessionStorage.getItem(REENVIO);
    if (!pendiente) return;

    sessionStorage.removeItem(REENVIO);

    try {
      const datos = JSON.parse(pendiente);

      if (localStorage.getItem(ACTUAL) !== datos.id) return;

      setTimeout(() => {
        INPUT.value = datos.texto;
        INPUT.dispatchEvent(
          new Event("input", { bubbles: true })
        );

        document.getElementById("enviar")?.click();
      }, 500);

    } catch (error) {
      console.error(
        "Error recuperando el mensaje editado:",
        error
      );
    }
  });
})();
