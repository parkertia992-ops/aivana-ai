// razonamiento-modo.js
// 1) Mete Chat y Code dentro del menú +.
// 2) Oculta el selector de modo de la barra.
// 3) Pone un selector de nivel de razonamiento (Bajo / Medio / Alto) en su lugar.
// Groq GPT-OSS 120B solo acepta: low, medium, high.
(() => {
  const NIVELES = [
    { id: "low", etiqueta: "Bajo", titulo: "Razonamiento bajo: respuestas rápidas" },
    { id: "medium", etiqueta: "Medio", titulo: "Razonamiento medio: equilibrio" },
    { id: "high", etiqueta: "Alto", titulo: "Razonamiento alto: piensa más, tarda más" }
  ];

  const estilo = document.createElement("style");
  estilo.textContent = `
    /* Ocultar el selector Chat/Code de la barra */
    #selector-modo { display: none !important; }

    /* Selector de nivel de razonamiento */
    #selector-razonamiento {
      grid-area: modo;
      display: flex;
      align-items: center;
      justify-self: start;
      position: relative;
    }
    #boton-razonamiento {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 36px;
      padding: 0 12px;
      border: 1px solid #414246;
      border-radius: 10px;
      background: transparent;
      color: #e5e5e5;
      font: inherit;
      font-size: 13px;
      cursor: pointer;
      white-space: nowrap;
    }
    #boton-razonamiento:hover { background: #303135; }
    #menu-razonamiento {
      display: none;
      position: absolute;
      bottom: calc(100% + 6px);
      left: 0;
      min-width: 140px;
      padding: 6px;
      border: 1px solid #414246;
      border-radius: 12px;
      background: #292a2d;
      z-index: 80;
    }
    #selector-razonamiento.abierto #menu-razonamiento { display: flex; flex-direction: column; gap: 2px; }
    #menu-razonamiento button {
      text-align: left;
      padding: 8px 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: #e5e5e5;
      font: inherit;
      font-size: 13px;
      cursor: pointer;
    }
    #menu-razonamiento button:hover { background: #303135; }
    #menu-razonamiento button.activo { background: #3a3b3f; }

    /* Tarjetas de modo dentro del menú + */
    .herramientas-atajos button[data-action="modo-chat"],
    .herramientas-atajos button[data-action="modo-code"] {
      border: 1px solid #414246;
    }
    .herramientas-atajos button[data-action="modo-chat"].seleccionada,
    .herramientas-atajos button[data-action="modo-code"].seleccionada {
      border-color: #8ab4f8;
    }
  `;
  document.head.appendChild(estilo);

  // Nivel actual
  let nivel = localStorage.getItem("aivana_razonamiento") || "medium";
  if (!NIVELES.some(n => n.id === nivel)) nivel = "medium";
  window.nivelRazonamiento = nivel;

  function etiqueta(id) {
    return (NIVELES.find(n => n.id === id) || NIVELES[1]).etiqueta;
  }

  // Crear el selector en la barra
  function crearSelector() {
    if (document.getElementById("selector-razonamiento")) return;
    const caja = document.createElement("div");
    caja.id = "selector-razonamiento";
    caja.innerHTML = `
      <button id="boton-razonamiento" type="button" aria-haspopup="true" aria-expanded="false">
        <span id="etiqueta-razonamiento">${etiqueta(nivel)}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>
      <div id="menu-razonamiento">
        ${NIVELES.map(n => `<button type="button" data-nivel="${n.id}">${n.etiqueta}</button>`).join("")}
      </div>
    `;
    const entrada = document.querySelector(".entrada");
    if (entrada) entrada.appendChild(caja);

    const boton = caja.querySelector("#boton-razonamiento");
    const menu = caja.querySelector("#menu-razonamiento");

    function pintar() {
      caja.querySelector("#etiqueta-razonamiento").textContent = etiqueta(nivel);
      boton.title = (NIVELES.find(n => n.id === nivel) || {}).titulo || "";
      menu.querySelectorAll("button").forEach(b => b.classList.toggle("activo", b.dataset.nivel === nivel));
    }

    boton.addEventListener("click", e => {
      e.stopPropagation();
      caja.classList.toggle("abierto");
      boton.setAttribute("aria-expanded", caja.classList.contains("abierto"));
    });

    menu.addEventListener("click", e => {
      const b = e.target.closest("[data-nivel]");
      if (!b) return;
      nivel = b.dataset.nivel;
      window.nivelRazonamiento = nivel;
      localStorage.setItem("aivana_razonamiento", nivel);
      pintar();
      caja.classList.remove("abierto");
    });

    document.addEventListener("click", e => {
      if (!caja.contains(e.target)) caja.classList.remove("abierto");
    });

    pintar();
  }

  // Añadir Chat y Code al menú +
  function añadirModosAlMenu() {
    const menu = document.getElementById("menu-herramientas");
    const atajos = menu?.querySelector(".herramientas-atajos");
    if (!atajos || atajos.querySelector("[data-action='modo-chat']")) return;

    const html = `
      <button type="button" data-action="modo-chat">
        <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        <span><strong>Chat</strong><small>Conversar con Aivana</small></span>
      </button>
      <button type="button" data-action="modo-code">
        <svg viewBox="0 0 24 24"><path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/></svg>
        <span><strong>Code</strong><small>Generar archivos y código</small></span>
      </button>
    `;
    atajos.insertAdjacentHTML("afterbegin", html);

    function marcarActivo() {
      const actual = localStorage.getItem("aivana_modo") || "chat";
      atajos.querySelector("[data-action='modo-chat']")?.classList.toggle("seleccionada", actual === "chat");
      atajos.querySelector("[data-action='modo-code']")?.classList.toggle("seleccionada", actual === "code");
    }
    marcarActivo();

    atajos.addEventListener("click", e => {
      const b = e.target.closest("[data-action='modo-chat'], [data-action='modo-code']");
      if (!b) return;
      const m = b.dataset.action === "modo-code" ? "code" : "chat";
   
      document.querySelector(`.opcion-modo[data-modo="${m}"]`)?.click();
      marcarActivo();
    });
  }

  const fetchOriginal = window.fetch.bind(window);
  window.fetch = function (input, init = {}) {
    try {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      if (url === "/.netlify/functions/chat" && init.body && typeof init.body === "string") {
        const cuerpo = JSON.parse(init.body);
        if (cuerpo && !cuerpo.stream) {
          cuerpo.reasoning_effort = window.nivelRazonamiento || "medium";
          init = Object.assign({}, init, { body: JSON.stringify(cuerpo) });
        }
      }
    } catch {}
    return fetchOriginal(input, init);
  };

  function iniciar() {
    crearSelector();
    añadirModosAlMenu();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else {
    iniciar();
  }

  setTimeout(añadirModosAlMenu, 300);
})();
