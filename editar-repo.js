// ===== EDICIÓN DE REPOS CON gpt-6-luna Y SUBIDA A GITHUB =====

// Opcional: si pegas tu token aquí, Aivana nunca te lo vuelve a pedir.
// Déjalo vacío para usar el que guardaste en el botón del token.
const TOKEN_GITHUB_FIJO = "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";

(function () {
  const estilo = document.createElement("style");
  estilo.textContent = `
    .barra-github { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; }
    .barra-github .estado-github { margin: 0; font-size: 14px; color: #333; }
    .barra-github .fila-github { display: flex; gap: 8px; }
    .barra-github button {
      padding: 8px 14px; border-radius: 10px; border: none;
      background: #111; color: #fff; font: inherit; font-size: 14px; cursor: pointer;
    }
    .barra-github button.secundario { background: #fff; color: #111; border: 1px solid #bbb; }
    .barra-github button:disabled { background: #888; cursor: default; }
    .barra-github .estado-github small { color: #666; }
  `;
  document.head.appendChild(estilo);
})();

const PATRON_CAMBIO_REPO = /\b(agrega|agrégale|agregale|añade|anade|cambia|cambiale|quita|quítale|quitale|pon|ponle|modifica|corrige|arregla|edita|elimina|borra|mejora)\b/i;

const PROMPT_EDICION = `Eres un asistente de programación que edita un repositorio de GitHub.
El usuario pide un cambio. Responde solo con los archivos que hay que modificar, cada uno COMPLETO, con este formato exacto:

### ARCHIVO: ruta/nombre.ext
seguido de un bloque de código con el contenido completo del archivo ya modificado.

Reglas:
- No incluyas archivos que no cambien.
- Conserva el resto del código igual. Cambia solo lo que pide el usuario.
- Si el archivo contiene tres comillas invertidas, usa cuatro para abrir y cerrar el bloque.
- No escribas texto fuera de los archivos.
- Si el cambio no se puede hacer con los archivos del repositorio, dilo en una frase y no inventes archivos.`;

// Nombres de archivo que aparecen en el mensaje (style.css, src/app.js...)
function archivosMencionados(texto) {
  const nombres = new Set();
  (texto.match(/[\w.\/-]+\.[a-z0-9]{1,6}\b/gi) || []).forEach(n => {
    nombres.add(n.replace(/^\.?\/+/, ""));
  });
  return [...nombres];
}


// Descarga el contenido COMPLETO de los archivos que el usuario nombró
async function archivosCompletos(conv) {
  const datos = datosRepoDe(conv);
  const ultimo = conv.mensajes[conv.mensajes.length - 1];
  if (!datos || !ultimo || !conv.repo) return [];


  const lineas = conv.repo.texto.split("\n").map(l => l.trim()).filter(l => l && !l.includes("====="));
  const completos = [];


  for (const nombre of archivosMencionados(ultimo.content.replace(/https?:\/\/\S+/g, " "))) {
    const ruta = lineas.find(l => l === nombre || l.endsWith("/" + nombre));
    if (!ruta) continue;


    const url = `https://raw.githubusercontent.com/${datos.owner}/${datos.repo}/${encodeURIComponent(datos.rama)}/${ruta.split("/").map(encodeURIComponent).join("/")}`;
    const r = await fetch(url);
    if (!r.ok) continue;


    const texto = await r.text();
    if (texto.length > 120000) throw new Error(`${ruta} es demasiado grande para editarlo con un solo mensaje.`);
    completos.push({ ruta, texto });
  }
  return completos;
}


async function pedirEdicionRepo(conv, avisar) {
  const mensajes = mensajesParaAPI(conv);


  avisar("Leyendo archivos a modificar…");
  const completos = await archivosCompletos(conv);


  let sistema = PROMPT_EDICION + (conv.repo ? "\n\n" + conv.repo.texto : "");
  if (completos.length) {
    sistema += "\n\nARCHIVOS COMPLETOS A MODIFICAR (usa estas versiones, no las recortadas del repositorio):";
    sistema += completos.map(c => `\n\n===== ${c.ruta} =====\n${c.texto}\n===== FIN DE ${c.ruta} =====`).join("");
  }
  mensajes[0] = { role: "system", content: sistema };


  avisar("Editando archivos…");
  const res = await fetch(VISION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${VISION_KEY}`
    },
    body: JSON.stringify({
      model: VISION_MODELO,
      reasoning_effort: "low",
      max_completion_tokens: 16000,
      messages: mensajes
    })
  });
  if (!res.ok) {
    console.error("Edición de repo:", await res.text());
    throw new Error(`OpenAI respondió HTTP ${res.status}. Revisa la consola (F12).`);
  }


  const data = await res.json();
  if (data.choices[0].finish_reason === "length") {
    throw new Error("el cambio es muy grande para una sola respuesta. Pide un cambio más chico o nombra el archivo a editar.");
  }
  return data.choices[0].message.content || "";
}

// ---------- Subida a GitHub ----------

// Token guardado en el navegador o, si lo pusiste, el fijo de arriba
function tokenActual() {
  const guardado = window.aivanaTokenGithub ? window.aivanaTokenGithub() : "";
  return guardado || TOKEN_GITHUB_FIJO;
}

function datosRepoDe(conv) {
  const m = conv.repo && conv.repo.texto.match(/REPOSITORIO DE GITHUB: ([\w.-]+)\/([\w.-]+) \(rama ([^)]+)\)/);
  if (!m) return null;
  return { owner: m[1], repo: m[2], rama: m[3] };
}

function utf8ABase64(texto) {
  const bytes = new TextEncoder().encode(texto);
  let bin = "";
  bytes.forEach(b => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function apiGitHub(url, opciones = {}) {
  return fetch(url, {
    ...opciones,
    headers: {
      "Accept": "application/vnd.github+json",
      "Authorization": `Bearer ${tokenActual()}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(opciones.body ? { "Content-Type": "application/json" } : {})
    }
  });
}

function errorGitHub(status, ruta) {
  if (status === 401) return "el token no es válido o caducó.";
  if (status === 403) return "el token no tiene permiso para escribir en este repo (en Permissions → Contents debe estar en Read and write).";
  if (status === 404) return "no encontré el repo o no tienes acceso a él.";
  if (status === 409) return `hubo un conflicto en ${ruta}. Vuelve a pegar el link del repo y pide el cambio otra vez.`;
  return `GitHub respondió HTTP ${status} en ${ruta}.`;
}

async function subirArchivo(datos, archivo, mensajeCommit) {
  const { owner, repo, rama } = datos;
  const nombre = archivo.nombre.replace(/^\.?\/+/, "");
  const ruta = nombre.split("/").map(encodeURIComponent).join("/");
  const base = `https://api.github.com/repos/${owner}/${repo}/contents/${ruta}`;

  // Si el archivo ya existe, GitHub necesita su sha actual para reemplazarlo
  let sha = null;
  const actual = await apiGitHub(`${base}?ref=${encodeURIComponent(rama)}`);
  if (actual.ok) {
    sha = (await actual.json()).sha;
  } else if (actual.status !== 404) {
    throw new Error(errorGitHub(actual.status, nombre));
  }

  const cuerpo = {
    message: mensajeCommit,
    content: utf8ABase64(archivo.contenido),
    branch: rama
  };
  if (sha) cuerpo.sha = sha;

  const res = await apiGitHub(base, { method: "PUT", body: JSON.stringify(cuerpo) });
  if (!res.ok) throw new Error(errorGitHub(res.status, nombre));
  return sha ? "modificado" : "creado";
}

// Pregunta en el chat con Aceptar / Cancelar. Un solo clic, sin cuadros del navegador.
function agregarBotonGithub(burbuja, archivos, conv, pregunta) {
  if (!archivos.length) return;
  const datos = datosRepoDe(conv);
  if (!datos) return;

  const nombres = archivos.map(a => a.nombre.replace(/^\.?\/+/, ""));

  const barra = document.createElement("div");
  barra.className = "barra-github";

  const estado = document.createElement("p");
  estado.className = "estado-github";
  estado.textContent = `¿Puedo modificar ${nombres.length} archivo(s) en ${datos.owner}/${datos.repo} (rama ${datos.rama})?`;
  const detalle = document.createElement("small");
  detalle.textContent = " " + nombres.join(", ");
  estado.append(detalle);

  const fila = document.createElement("div");
  fila.className = "fila-github";

  const aceptar = document.createElement("button");
  aceptar.type = "button";
  aceptar.textContent = "Aceptar";

  const cancelar = document.createElement("button");
  cancelar.type = "button";
  cancelar.className = "secundario";
  cancelar.textContent = "Cancelar";

  cancelar.addEventListener("click", () => barra.remove());

  aceptar.addEventListener("click", async () => {
    if (!tokenActual()) {
      // Primera vez sin token: se abre el cuadro para pegarlo una sola vez
      if (window.aivanaAbrirTokenGithub) window.aivanaAbrirTokenGithub();
      return;
    }

    const mensajeCommit = "Aivana: " + pregunta.replace(/\s+/g, " ").slice(0, 72);
    aceptar.disabled = true;
    cancelar.hidden = true;
    const hechos = [];

    try {
      for (let i = 0; i < archivos.length; i++) {
        const a = archivos[i];
        aceptar.textContent = `Subiendo ${i + 1}/${archivos.length}…`;
        const resultado = await subirArchivo(datos, a, mensajeCommit);
        hechos.push(`${nombres[i]} (${resultado})`);
        estado.firstChild.textContent = "Listo: " + hechos.join(", ");
      }
      aceptar.textContent = "Subido ✓";
      estado.firstChild.textContent = `Listo en ${datos.owner}/${datos.repo} (rama ${datos.rama}): `;
      detalle.textContent = hechos.join(", ");
    } catch (e) {
      console.error(e);
      aceptar.disabled = false;
      aceptar.textContent = "Reintentar";
      cancelar.hidden = false;
      estado.firstChild.textContent = (hechos.length ? "Subidos antes del error: " + hechos.join(", ") + ". " : "") + "Error: " + e.message;
      detalle.textContent = "";
    }
  });

  fila.append(aceptar, cancelar);
  barra.append(estado, fila);
  burbuja.append(barra);
}