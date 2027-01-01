
(() => {
  "use strict";

  const CHAT = document.getElementById("chat");

  if (!CHAT) return;

  const MODEL = "gpt-realtime-2.1-mini";
  const SESSION_ENDPOINT = "/.netlify/functions/realtime-session";

  const ICONS = {
    microphone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.8c0-.8.9-1.3 1.6-.9l11 7.1a1.2 1.2 0 0 1 0 2L8.6 20.1A1.1 1.1 0 0 1 7 19.2z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>'
  };

  let peer = null;
  let channel = null;
  let microphone = null;
  let audio = null;
  let panel = null;
  let status = null;
  let activeButton = null;
  let paused = false;
  let connecting = false;
  let responseText = "";
  let currentResponse = false;

  function crearBoton(className, title, content) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = className;
    button.title = title;
    button.setAttribute("aria-label", title);
    button.innerHTML = content;

    return button;
  }

  function actualizarEstado(texto) {
    if (status) status.textContent = texto;
  }

  function enviarEvento(evento) {
    if (!channel || channel.readyState !== "open") return false;

    channel.send(JSON.stringify(evento));
    return true;
  }

  function crearPanel() {
    panel?.remove();

    panel = document.createElement("div");
    panel.className = "aivana-voice-panel";
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", "Controles de voz");

    status = document.createElement("span");
    status.className = "aivana-voice-status";
    status.textContent = "Conectando…";

    const indicator = document.createElement("span");
    indicator.className = "aivana-voice-indicator";
    indicator.setAttribute("aria-hidden", "true");

    const pauseButton = crearBoton(
      "aivana-voice-control",
      "Pausar voz",
      ICONS.pause
    );

    const closeButton = crearBoton(
      "aivana-voice-close",
      "Cerrar voz",
      ICONS.close
    );

    panel.append(indicator, status, pauseButton, closeButton);
    document.body.appendChild(panel);

    pauseButton.addEventListener("click", alternarPausa);
    closeButton.addEventListener("click", cerrarSesion);

    return status;
  }

  function alternarPausa() {
    if (!channel || channel.readyState !== "open") return;

    const button = panel?.querySelector(".aivana-voice-control");

    if (!button) return;

    if (!paused) {
      paused = true;

      if (currentResponse) {
        enviarEvento({ type: "response.cancel" });
      }

      if (microphone) {
        microphone.getAudioTracks().forEach(track => {
          track.enabled = false;
        });
      }

      button.innerHTML = ICONS.play;
      button.title = "Reanudar voz";
      button.setAttribute("aria-label", "Reanudar voz");

      panel.classList.add("is-paused");
      panel.classList.remove("is-speaking");

      actualizarEstado("En pausa");
      return;
    }

    paused = false;

    if (microphone) {
      microphone.getAudioTracks().forEach(track => {
        track.enabled = true;
      });
    }

    button.innerHTML = ICONS.pause;
    button.title = "Pausar voz";
    button.setAttribute("aria-label", "Pausar voz");

    panel.classList.remove("is-paused");

    if (responseText.trim()) {
      enviarEvento({
        type: "conversation.item.create",
        item: {
          type: "message",
          role: "user",
          content: [{
            type: "input_text",
            text: "Continúa leyendo la respuesta anterior desde donde se interrumpió. No repitas lo que ya has leído."
          }]
        }
      });

      enviarEvento({ type: "response.create" });
      actualizarEstado("Reanudando…");
    } else {
      actualizarEstado("Puedes hablar con Aivana");
    }
  }

  function cerrarSesion() {
    if (channel) {
      try {
        channel.close();
      } catch {}
    }

    if (peer) {
      try {
        peer.close();
      } catch {}
    }

    if (microphone) {
      microphone.getTracks().forEach(track => track.stop());
    }

    if (audio) {
      audio.pause();
      audio.srcObject = null;
    }

    channel = null;
    peer = null;
    microphone = null;
    audio = null;

    panel?.remove();
    panel = null;
    status = null;

    if (activeButton) {
      activeButton.classList.remove("is-active");
      activeButton = null;
    }

    paused = false;
    connecting = false;
    responseText = "";
    currentResponse = false;
  }

  async function obtenerCredencial() {
    const supabase = window.aivanaSupabase;

    if (!supabase?.auth?.getSession) {
      throw new Error("No se pudo comprobar tu sesión.");
    }

    const { data, error } = await supabase.auth.getSession();

    if (error || !data?.session?.access_token) {
      throw new Error("Tu sesión caducó. Inicia sesión nuevamente.");
    }

    const response = await fetch(SESSION_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + data.session.access_token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ model: MODEL })
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || !result.value) {
      throw new Error(
        result.error || "No se pudo obtener la credencial de voz."
      );
    }

    return result.value;
  }

  function configurarEventos() {
    channel.addEventListener("open", () => {
      if (!responseText.trim()) return;

      enviarEvento({
        type: "conversation.item.create",
        item: {
          type: "message",
          role: "user",
          content: [{
            type: "input_text",
            text: "Lee en voz alta, de forma natural y completa, la siguiente respuesta de Aivana. No la resumas ni añadas introducciones. Después permite que el usuario converse contigo: " + responseText.slice(0, 12000)
          }]
        }
      });

      enviarEvento({ type: "response.create" });

      currentResponse = true;
      actualizarEstado("Aivana está hablando");
      panel?.classList.add("is-speaking");
    });

    channel.addEventListener("message", event => {
      let data;

      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }

      switch (data.type) {
        case "response.created":
          currentResponse = true;
          if (!paused) {
            actualizarEstado("Aivana está hablando");
            panel?.classList.add("is-speaking");
          }
          break;

        case "response.audio_transcript.delta":
          if (data.delta) {
            responseText += data.delta;
          }
          break;

        case "response.audio_transcript.done":
          if (data.transcript) {
            responseText = data.transcript;
          }
          break;

        case "response.done":
          currentResponse = false;

          if (!paused) {
            actualizarEstado("Puedes hablar con Aivana");
            panel?.classList.remove("is-speaking");
          }
          break;

        case "input_audio_buffer.speech_started":
          if (!paused) {
            actualizarEstado("Te estoy escuchando");
            panel?.classList.remove("is-speaking");
          }
          break;

        case "input_audio_buffer.speech_stopped":
          if (!paused) {
            actualizarEstado("Procesando tu mensaje");
          }
          break;

        case "error":
          console.error("[Aivana Realtime]", data.error);
          actualizarEstado(
            data.error?.message || "Error en la sesión de voz"
          );
          break;
      }
    });
  }

  async function iniciarSesion(texto, button) {
    if (connecting) return;

    if (peer) cerrarSesion();

    connecting = true;
    responseText = texto;
    activeButton = button;

    button.classList.add("is-active");

    crearPanel();

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Tu navegador no permite acceder al micrófono."
        );
      }

      const token = await obtenerCredencial();

      microphone = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      peer = new RTCPeerConnection();

      audio = document.createElement("audio");
      audio.autoplay = true;
      audio.playsInline = true;

      peer.addEventListener("track", event => {
        audio.srcObject = event.streams[0];

        audio.play().catch(() => {
          actualizarEstado("Pulsa reanudar para escuchar");
        });
      });

      microphone.getTracks().forEach(track => {
        peer.addTrack(track, microphone);
      });

      channel = peer.createDataChannel("aivana-realtime-events");

      configurarEventos();

      peer.addEventListener("connectionstatechange", () => {
        if (!peer) return;

        if (peer.connectionState === "failed") {
          actualizarEstado("No se pudo conectar");
        }

        if (peer.connectionState === "disconnected") {
          actualizarEstado("Conexión interrumpida");
        }
      });

      const offer = await peer.createOffer();

      await peer.setLocalDescription(offer);

      const response = await fetch(
        "https://api.openai.com/v1/realtime/calls",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/sdp"
          },
          body: offer.sdp
        }
      );

      if (!response.ok) {
        const detail = await response.text();

        throw new Error(
          "Realtime rechazó la conexión (HTTP " +
          response.status +
          "): " +
          detail.slice(0, 300)
        );
      }

      const answer = await response.text();

      await peer.setRemoteDescription({
        type: "answer",
        sdp: answer
      });

      connecting = false;
    } catch (error) {
      console.error("[Aivana Realtime]", error);

      cerrarSesion();

      window.alert(
        error.message || "No se pudo iniciar la sesión de voz."
      );
    }
  }

  function instalarBoton(acciones) {
    if (acciones.querySelector('[data-accion="voz"]')) return;

    const burbuja = acciones.previousElementSibling;

    if (
      !burbuja?.classList.contains("burbuja") ||
      !burbuja.classList.contains("ia")
    ) {
      return;
    }

    const texto = (
      burbuja.innerText ||
      burbuja.textContent ||
      ""
    ).trim();

    if (!texto) return;

    const button = crearBoton(
      "aivana-accion aivana-voice-trigger",
      "Escuchar respuesta",
      ICONS.microphone
    );

    button.dataset.accion = "voz";

    button.addEventListener("click", () => {
      iniciarSesion(texto, button);
    });

    acciones.appendChild(button);
  }

  function revisarAcciones() {
    CHAT.querySelectorAll(".aivana-acciones").forEach(
      instalarBoton
    );
  }

  function detenerAlEnviar() {
    const input = document.getElementById("mensaje");

    if (!input) return;

    document.addEventListener("click", event => {
      if (
        event.target.closest("#enviar") &&
        input.value.trim()
      ) {
        cerrarSesion();
      }
    }, true);

    input.addEventListener("keydown", event => {
      if (
        event.key === "Enter" &&
        !event.shiftKey &&
        input.value.trim()
      ) {
        cerrarSesion();
      }
    }, true);
  }

  new MutationObserver(revisarAcciones).observe(CHAT, {
    childList: true,
    subtree: true
  });

  revisarAcciones();
  detenerAlEnviar();

  window.addEventListener("beforeunload", cerrarSesion);

  window.aivanaRealtimeVoice = {
    close: cerrarSesion,
    get active() {
      return Boolean(peer);
    }
  };
})();
