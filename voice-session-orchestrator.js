
(function () {
  "use strict";

  const CONFIG = {
    composer: ".entrada",
    input: "#mensaje",
    chatEndpoint: "/.netlify/functions/chat",
    transcriptionEndpoint: "/.netlify/functions/transcribir-audio",
    transcriptionModel: "whisper-large-v3-turbo",
    responseModel: "gpt-6-luna",
    language: "es"
  };

  if (window.aivanaVoiceSession) return;

  let stream = null;
  let recorder = null;
  let chunks = [];
  let active = false;
  let processing = false;
  let speaking = false;
  let sessionId = 0;
  let utterance = null;
  let overlay = null;
  let trigger = null;
  let status = null;
  let inputElement = null;
  let audioContext = null;
let analyser = null;
let monitorFrame = null;
let speechStartedAt = 0;
let lastVoiceAt = 0;
let recordingPromise = null;
let callTimer = null;
const CALL_LIMIT_MS = 20 * 60 * 1000;
const MAX_AUDIO_DURATION_MS = 120 * 1000;
const VAD_THRESHOLD = 0.025;
const VAD_SILENCE_MS = 850;
const VAD_MIN_SPEECH_MS = 280;

  const style = document.createElement("style");

  style.textContent = `
.av-call-trigger {
  position: relative;
  flex: 0 0 36px;
  grid-area: enviar !important;
  justify-self: center;
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  margin-left: 3px;
  padding: 0;
  border: 0;
  border-radius: 50%;
   color: #ffffff;
  background: #4ECDC4;
  box-shadow: none;
  cursor: pointer;
  z-index: 30;
  transition: opacity .2s ease, transform .2s ease, visibility .2s ease;
}

.av-call-trigger svg {
  width: 20px;
  height: 20px;
}

.av-call-trigger.av-hidden {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: scale(.86);
}

    .av-call-screen {
      position: fixed;
      inset: 0;
      z-index: 10020;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      color: #f7f9ff;
      background:
        radial-gradient(ellipse at 50% 38%, rgba(28,91,150,.30), transparent 48%),
        linear-gradient(155deg, #071321 0%, #0b1d35 52%, #08111f 100%);
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: opacity .24s ease, visibility .24s ease;
      font-family: inherit;
    }

    .av-call-screen.av-open {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
    }

    .av-call-close {
      position: absolute;
      top: max(20px, env(safe-area-inset-top));
      right: 20px;
      width: 43px;
      height: 43px;
      display: grid;
      place-items: center;
      border: 1px solid rgba(255,255,255,.12);
      border-radius: 50%;
      color: #fff;
      background: rgba(255,255,255,.08);
      cursor: pointer;
    }

    .av-call-close svg {
      width: 19px;
      height: 19px;
    }

    .av-call-core {
      position: relative;
      width: 174px;
      height: 174px;
      display: grid;
      place-items: center;
      border: 1px solid rgba(255,255,255,.16);
      border-radius: 50%;
      background: radial-gradient(circle at 35% 28%, #fff 0%, #e8f3ff 35%, #c9dced 72%, #a9c5dd 100%);
      box-shadow: 0 0 55px rgba(126,192,255,.16), inset 0 0 24px rgba(255,255,255,.7);
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
      transition: transform .25s ease, box-shadow .25s ease;
    }

    .av-call-core::before,
    .av-call-core::after {
      content: "";
      position: absolute;
      inset: -13px;
      border: 1px solid rgba(211,235,255,.28);
      border-radius: 50%;
      opacity: 0;
      transform: scale(.84);
      pointer-events: none;
    }

    .av-call-cloud {
      position: absolute;
      inset: 0;
      overflow: hidden;
      border-radius: 50%;
      pointer-events: none;
    }

    .av-call-cloud::before,
    .av-call-cloud::after {
      content: "";
      position: absolute;
      width: 118px;
      height: 54px;
      left: 28px;
      top: 62px;
      border-radius: 50%;
      background: rgba(126,174,211,.28);
      filter: blur(13px);
      transform: translate(-13px,8px) rotate(-18deg);
      animation: avCloudDrift 5.8s ease-in-out infinite alternate;
    }

    .av-call-cloud::after {
      width: 94px;
      height: 48px;
      left: 58px;
      top: 39px;
      background: rgba(255,255,255,.85);
      filter: blur(15px);
      animation-duration: 7.2s;
      animation-direction: alternate-reverse;
    }

    .av-call-wave {
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      width: 64px;
      height: 48px;
    }

    .av-call-wave i {
      display: block;
      width: 5px;
      height: 15px;
      border-radius: 8px;
      background: #52718d;
      opacity: .72;
      transform: scaleY(.65);
    }

    .av-call-screen.av-listening .av-call-core::before {
      opacity: 1;
      animation: avCallPulse 1.65s ease-out infinite;
    }

    .av-call-screen.av-speaking .av-call-core {
      transform: scale(1.075);
      box-shadow: 0 0 85px rgba(135,204,255,.32), inset 0 0 24px rgba(255,255,255,.7);
    }

    .av-call-screen.av-speaking .av-call-core::before,
    .av-call-screen.av-speaking .av-call-core::after {
      opacity: 1;
      animation: avCallPulse 1.15s ease-out infinite;
    }

    .av-call-screen.av-speaking .av-call-core::after {
      animation-delay: .55s;
    }

    .av-call-screen.av-speaking .av-call-wave i {
      animation: avWave .72s ease-in-out infinite alternate;
    }

    .av-call-screen.av-speaking .av-call-wave i:nth-child(2n) {
      animation-delay: .18s;
    }

    .av-call-screen.av-speaking .av-call-wave i:nth-child(3n) {
      animation-delay: .36s;
    }

    .av-call-screen.av-listening .av-call-wave i {
      animation: avWave .95s ease-in-out infinite alternate;
    }

    .av-call-screen.av-listening .av-call-wave i:nth-child(2n) {
      animation-delay: .2s;
    }

    .av-call-status {
      margin-top: 34px;
      min-height: 22px;
      color: rgba(235,244,255,.82);
      font-size: 14px;
      font-weight: 500;
      letter-spacing: .02em;
      text-align: center;
      max-width: calc(100% - 40px);
    }

    .av-call-hint {
      position: absolute;
      bottom: max(34px, env(safe-area-inset-bottom));
      color: rgba(219,231,245,.45);
      font-size: 12px;
      text-align: center;
    }

    @keyframes avCallPulse {
      0% {
        opacity: .55;
        transform: scale(.88);
      }
      100% {
        opacity: 0;
        transform: scale(1.35);
      }
    }

    @keyframes avWave {
      from {
        transform: scaleY(.55);
      }
      to {
        transform: scaleY(1.7);
      }
    }

    @keyframes avCloudDrift {
      from {
        transform: translate(-12px,9px) rotate(-18deg);
      }
      to {
        transform: translate(15px,-7px) rotate(15deg);
      }
    }

    @media (max-width: 600px) {
      .av-call-core {
        width: 156px;
        height: 156px;
      }

      .av-call-close {
        right: 16px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .av-call-screen *,
      .av-call-trigger {
        animation: none !important;
        transition: none !important;
      }
    }
  `;

  document.head.appendChild(style);

  function setStatus(value) {
    if (status) status.textContent = value;
  }

  function setMode(value) {
    if (!overlay) return;

    overlay.classList.toggle("av-listening", value === "listening");
    overlay.classList.toggle("av-speaking", value === "speaking");
  }

function stopTracks() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
  }

  stream = null;
  recorder = null;
  chunks = [];

  if (monitorFrame !== null) {
    cancelAnimationFrame(monitorFrame);
  }

  monitorFrame = null;

  if (audioContext) {
    audioContext.close().catch(() => {});
    audioContext = null;
    analyser = null;
  }
}

  function stopSpeech() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    utterance = null;
    speaking = false;
  }

  function closeSession() {
    if (callTimer !== null) {
  clearTimeout(callTimer);
  callTimer = null;
}
    sessionId++;
    active = false;
    processing = false;

    stopTracks();
    stopSpeech();

    overlay?.classList.remove("av-open", "av-listening", "av-speaking");

    if (trigger) {
      trigger.classList.toggle("av-hidden", Boolean(inputElement?.value.length));
      trigger.disabled = false;
    }
  }
function showTimeLimitNotice() {
  document.getElementById("av-call-limit-notice")?.remove();

  const backdrop = document.createElement("div");
  backdrop.id = "av-call-limit-notice";
  backdrop.style.cssText = `
    position: fixed;
    inset: 0;
    z-index: 10050;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    background: rgba(20,20,24,.58);
  `;

  const panel = document.createElement("div");
  panel.style.cssText = `
    width: min(420px, 100%);
    padding: 24px;
    border-radius: 16px;
    background: #e4e4e7;
    color: #27272a;
    box-shadow: 0 18px 60px rgba(0,0,0,.25);
    font-family: Inter, Arial, sans-serif;
    text-align: center;
  `;

  const message = document.createElement("p");
  message.textContent = "Lo siento, pero se acabaron tus 20 minutos de llamada.";
  message.style.cssText = "margin:0;font-size:15px;line-height:1.5;";

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Entendido";
  button.style.cssText = `
    margin-top: 20px;
    padding: 9px 16px;
    border: 0;
    border-radius: 8px;
    background: #3f3f46;
    color: white;
    cursor: pointer;
  `;

  button.addEventListener("click", () => backdrop.remove());

  panel.append(message, button);
  backdrop.appendChild(panel);
  document.body.appendChild(backdrop);
}
  function createInterface() {
    if (overlay) return;

    overlay = document.createElement("section");
    overlay.className = "av-call-screen";
    overlay.setAttribute("aria-label", "Llamada de voz con Aivana");

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "av-call-close";
    closeButton.setAttribute("aria-label", "Finalizar llamada");
    closeButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>';

    const orb = document.createElement("button");
    orb.type = "button";
    orb.className = "av-call-core";
    orb.setAttribute("aria-label", "Iniciar o finalizar grabación");
    orb.innerHTML = '<span class="av-call-cloud"></span><span class="av-call-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';

    status = document.createElement("div");
    status.className = "av-call-status";
    status.textContent = "Pulsa el círculo para hablar";

    const hint = document.createElement("div");
    hint.className = "av-call-hint";
    hint.textContent = "Aivana Voice";

    overlay.append(closeButton, orb, status, hint);
    document.body.appendChild(overlay);

    closeButton.addEventListener("click", closeSession);

    
  }

  async function getToken() {
    const supabase = window.aivanaSupabase;

    if (!supabase?.auth?.getSession) {
      throw new Error("No está disponible la sesión de Aivana.");
    }

    const { data, error } = await supabase.auth.getSession();

    if (error || !data?.session?.access_token) {
      throw new Error("Tu sesión caducó. Vuelve a iniciar sesión.");
    }

    return data.session.access_token;
  }

 async function beginRecording() {
  if (recordingPromise || stream) return recordingPromise;

  recordingPromise = (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      if (!active) {
        stopTracks();
        return;
      }

      audioContext = new (
        window.AudioContext || window.webkitAudioContext
      )();

      await audioContext.resume();

      const source = audioContext.createMediaStreamSource(stream);

      analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;

      source.connect(analyser);

      setMode("listening");
      setStatus("Te escucho…");

      monitorVoice();
    } catch (error) {
      stopTracks();

      setStatus(
        error.name === "NotAllowedError"
          ? "Necesitas permitir el micrófono"
          : "No se pudo activar el micrófono"
      );

      console.error("[Aivana Voice]", error);
    } finally {
      recordingPromise = null;
    }
  })();

  return recordingPromise;
}
  function monitorVoice() {
  if (!active || !analyser) return;

  const samples = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(samples);

  let sum = 0;

  for (let i = 0; i < samples.length; i++) {
    const value = (samples[i] - 128) / 128;
    sum += value * value;
  }

  const volume = Math.sqrt(sum / samples.length);
  const now = performance.now();
if (
  recorder &&
  recorder.state === "recording" &&
  now - speechStartedAt >= MAX_AUDIO_DURATION_MS
) {
  finishUtteranceRecording();
  monitorFrame = requestAnimationFrame(monitorVoice);
  return;
}
  if (volume >= VAD_THRESHOLD) {
    lastVoiceAt = now;

    if (!recorder && !processing) {
      if (speaking) {
        stopSpeech();
      }

      startUtteranceRecording(now);
    }
  } else if (
    recorder &&
    recorder.state === "recording" &&
    now - lastVoiceAt >= VAD_SILENCE_MS
  ) {
    finishUtteranceRecording();
  }

  monitorFrame = requestAnimationFrame(monitorVoice);
}

function startUtteranceRecording(now) {
  if (!stream || recorder || processing || !active) return;

  chunks = [];
  speechStartedAt = now;

  const types = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4"
  ];

  const mime = types.find(type =>
    MediaRecorder.isTypeSupported(type)
  );

  try {
    recorder = mime
      ? new MediaRecorder(stream, { mimeType: mime })
      : new MediaRecorder(stream);

    recorder.addEventListener("dataavailable", event => {
      if (event.data?.size) {
        chunks.push(event.data);
      }
    });

    recorder.addEventListener("stop", processRecording, {
      once: true
    });

    recorder.start(250);

    setMode("listening");
    setStatus("Te estoy escuchando…");
  } catch (error) {
    recorder = null;
    console.error("[Aivana Voice]", error);
  }
}

function finishUtteranceRecording() {
  if (!recorder || recorder.state !== "recording") return;

  if (performance.now() - speechStartedAt < VAD_MIN_SPEECH_MS) {
    recorder.stop();
    return;
  }

  recorder.stop();

  setMode("");
  setStatus("Procesando lo que dijiste…");
}
  async function processRecording() {
    const current = sessionId;

    processing = true;
    setMode("");
    setStatus("Transcribiendo tu voz…");

    const mime = chunks[0]?.type || "audio/webm";
    const extension = mime.includes("mp4") ? "m4a" : "webm";
   const blob = new Blob(chunks, { type: mime });

chunks = [];
recorder = null;

    if (!blob.size) {
      processing = false;
      if (error.status === 429 && error.quota) {
  if (typeof mostrarAvisoCuota === "function") {
    mostrarAvisoCuota(error.quota);
  }

  setStatus("Has agotado tu cuota de transcripción de audio.");
  console.warn("[Aivana Voice] Cuota de audio agotada:", error.quota);
  return;
}
      setStatus("No se detectó audio. Inténtalo otra vez.");
      return;
    }

    try {
      const token = await getToken();

      const form = new FormData();
      form.append("file", blob, "aivana-call." + extension);
      form.append("model", CONFIG.transcriptionModel);
      form.append("language", CONFIG.language);
      form.append("response_format", "json");

      const transcriptionResponse = await fetch(
        CONFIG.transcriptionEndpoint,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token
          },
          body: form
        }
      );

      const transcription = await transcriptionResponse.json().catch(() => ({}));

    if (!transcriptionResponse.ok) {
  const error = new Error(
    transcription.error?.message ||
    transcription.error ||
    "No se pudo transcribir el audio."
  );

  error.status = transcriptionResponse.status;
  error.code = transcription.code || null;
  error.quota = transcription.quota || null;

  throw error;
}

      const text = (transcription.text || "").trim();

  if (!text) {
  processing = false;
  setStatus("Te escucho…");
  return;
}

      if (current !== sessionId || !active) return;

      setStatus("Aivana está pensando…");

      const response = await fetch(CONFIG.chatEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token
        },
        body: JSON.stringify({
          model: CONFIG.responseModel,
          messages: [
            {
              role: "system",
              content: "Eres Aivana. Conversa en español de forma natural, clara y breve. Estás en una llamada de voz: responde como en una conversación hablada, sin Markdown, listas ni formato visual. No digas que eres una llamada ni describas acciones que no realizas."
            },
            {
              role: "user",
              content: text
            }
          ]
        })
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.error?.message ||
          result.error ||
          "No se pudo obtener una respuesta de Aivana."
        );
      }

      const answer = (
        result.choices?.[0]?.message?.content || ""
      ).trim();

      if (!answer) {
        throw new Error("Aivana no devolvió una respuesta.");
      }

      if (current !== sessionId || !active) return;

      processing = false;
      speak(answer);
    } catch (error) {
      if (current !== sessionId || !active) return;

      processing = false;
      setStatus(error.message || "Ocurrió un error durante la llamada.");

      console.error("[Aivana Voice]", error);
    }
  }

  function speak(text) {
    if (
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      setStatus("Este dispositivo no ofrece síntesis de voz compatible.");
      return;
    }

    stopSpeech();

    utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "es-ES";
    utterance.rate = 1;
    utterance.pitch = 1;

    utterance.onstart = () => {
      speaking = true;
      setMode("speaking");
      setStatus("Aivana está hablando…");
    };

   utterance.onerror = () => {
  speaking = false;
  setMode("listening");
  setStatus("Te escucho…");
  utterance = null;
};
    utterance.onerror = () => {
      speaking = false;
      setMode("");
      setStatus("No se pudo reproducir la respuesta.");
      utterance = null;
    };

    window.speechSynthesis.speak(utterance);
  }

 function openSession() {
  if (active) return;

  active = true;
  processing = false;
  sessionId++;

  trigger.classList.add("av-hidden");

  createInterface();
  overlay.classList.add("av-open");

 setStatus("Conectando micrófono…");
beginRecording();

const current = sessionId;

callTimer = setTimeout(() => {
  if (!active || current !== sessionId) return;

  closeSession();
  showTimeLimitNotice();
}, CALL_LIMIT_MS);
}
  function install() {
    const composer = document.querySelector(CONFIG.composer);
    const input = document.querySelector(CONFIG.input);

    if (!composer || !input) return false;

    inputElement = input;

    if (getComputedStyle(composer).position === "static") {
      composer.style.position = "relative";
    }

    trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "av-call-trigger";
    trigger.setAttribute("aria-label", "Iniciar llamada de voz");
    trigger.title = "Llamada de voz";
    trigger.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10v4M7 6v12M11 3v18M15 7v10M19 10v4"/></svg>';

    const sendButton = composer.querySelector("#enviar");

if (sendButton) {
  sendButton.insertAdjacentElement("afterend", trigger);
}

function updateComposerButtons() {
  const hasText = input.value.trim().length > 0;

  trigger.classList.toggle("av-hidden", hasText || active);

  if (sendButton) {
    sendButton.style.display = hasText ? "" : "none";
  }
}

trigger.addEventListener("click", openSession);

input.addEventListener("input", updateComposerButtons);

updateComposerButtons();

    return true;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", install, { once: true });
  } else {
    install();
  }

  window.aivanaVoiceSession = {
    close: closeSession,
    get active() {
      return active;
    },
    get processing() {
      return processing;
    },
    get speaking() {
      return speaking;
    }
  };

  window.addEventListener("pagehide", closeSession);
})();
