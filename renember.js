(() => {
  "use strict";

  const STORAGE = "aivana_conversaciones";

  const estilos = document.createElement("style");

  estilos.textContent = `
    .av-renombrar-fondo {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(0, 0, 0, .42);
      opacity: 0;
      visibility: hidden;
      transition: opacity .2s ease, visibility .2s ease;
    }

    .av-renombrar-fondo.abierto {
      opacity: 1;
      visibility: visible;
    }

    .av-renombrar-modal {
      width: min(100%, 420px);
      padding: 25px;
      border-radius: 15px;
      background: #fff;
      color: #18181b;
      box-shadow: 0 18px 60px rgba(0,0,0,.2);
      transform: translateY(12px) scale(.97);
      transition: transform .2s ease;
    }

    .av-renombrar-fondo.abierto .av-renombrar-modal {
      transform: translateY(0) scale(1);
    }

    .av-renombrar-modal h2 {
      margin: 0 0 9px;
      font-size: 19px;
      font-weight: 600;
    }

    .av-renombrar-modal p {
      margin: 0 0 17px;
      color: #71717a;
      font-size: 13px;
    }

    .av-renombrar-input {
      width: 100%;
      height: 43px;
      padding: 0 12px;
      border: 1px solid #d4d4d8;
      border-radius: 8px;
      outline: none;
      background: #fff;
      color: #18181b;
      font-size: 14px;
      box-sizing: border-box;
    }

    .av-renombrar-input:focus {
      border-color: #a1a1aa;
    }

    .av-renombrar-acciones {
      display: flex;
      justify-content: flex-end;
      gap: 9px;
      margin-top: 19px;
    }

    .av-renombrar-acciones button {
      min-height: 37px;
      padding: 0 16px;
      border: 0;
      border-radius: 7px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
    }

    .av-renombrar-aceptar {
      background: #27272a;
      color: white;
    }

    .av-renombrar-cancelar {
      background: #dc2626;
      color: white;
    }

    .av-renombrar-acciones button:disabled {
      opacity: .5;
      cursor: not-allowed;
    }

    .item-conv .item-conv-renombrar {
      opacity: 0;
      color: #71717a;
      font-size: 17px;
    }

    .item-conv:hover .item-conv-renombrar,
    .item-conv:focus-within .item-conv-renombrar {
      opacity: 1;
    }

    @media (hover: none) {
      .item-conv .item-conv-renombrar {
        opacity: 1;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .av-renombrar-fondo,
      .av-renombrar-modal {
        transition: none;
      }
    }
  `;

  document.head.appendChild(estilos);

  const fondo = document.createElement("div");
  fondo.className = "av-renombrar-fondo";

  fondo.innerHTML = `
    <section class="av-renombrar-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="av-renombrar-titulo">

      <h2 id="av-renombrar-titulo">
        Cambiar nombre del chat
      </h2>

      <p>¿Qué nombre le quieres poner al nuevo chat?</p>

      <input
        class="av-renombrar-input"
        type="text"
        maxlength="80"
        placeholder="Escribe el nuevo nombre..."
        autocomplete="off"
      >

      <div class="av-renombrar-acciones">
        <button type="button" class="av-renombrar-aceptar">
          Aceptar
        </button>

        <button type="button" class="av-renombrar-cancelar">
          Cancelar
        </button>
      </div>
    </section>
  `;

  document.body.appendChild(fondo);

  const input = fondo.querySelector(".av-renombrar-input");
  const aceptar = fondo.querySelector(".av-renombrar-aceptar");
  const cancelar = fondo.querySelector(".av-renombrar-cancelar");

  let chatId = null;

  function leerConversaciones() {
    try {
      const datos = JSON.parse(
        localStorage.getItem(STORAGE) || "[]"
      );

      return Array.isArray(datos) ? datos : [];
    } catch {
      return [];
    }
  }

  function cerrar() {
    fondo.classList.remove("abierto");
    chatId = null;

    setTimeout(() => {
      if (!fondo.classList.contains("abierto")) {
        fondo.style.display = "none";
      }
    }, 220);
  }

  function abrir(id, nombreActual) {
    chatId = String(id);

    input.value = nombreActual || "";
    fondo.style.display = "flex";

    requestAnimationFrame(() => {
      fondo.classList.add("abierto");
      input.focus();
      input.select();
    });
  }

  function guardarNombre() {
    if (!chatId) return;

    const nombre = input.value.trim();

    if (!nombre) {
      input.focus();
      return;
    }

    const conversaciones = leerConversaciones();

    const conversacion = conversaciones.find(
      c => String(c.id) === chatId
    );

    if (!conversacion) {
      alert("No se encontró esta conversación.");
      cerrar();
      return;
    }

    conversacion.titulo = nombre;

    localStorage.setItem(
      STORAGE,
      JSON.stringify(conversaciones)
    );

    window.dispatchEvent(
      new CustomEvent("aivana-sync")
    );

    cerrar();
  }

  document.addEventListener("click", event => {
    const boton = event.target.closest(
      "[data-renombrar-chat]"
    );

    if (!boton) return;

    event.preventDefault();
    event.stopPropagation();

    const id = boton.dataset.renombrarChat;

    const conversacion = leerConversaciones().find(
      c => String(c.id) === String(id)
    );

    if (!conversacion) return;

    abrir(id, conversacion.titulo);
  });

  aceptar.addEventListener("click", guardarNombre);
  cancelar.addEventListener("click", cerrar);

  fondo.addEventListener("click", event => {
    if (event.target === fondo) cerrar();
  });

  input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      guardarNombre();
    }

    if (event.key === "Escape") {
      cerrar();
    }
  });

})();
