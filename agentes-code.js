// ===== AGENTES DE CÓDIGO (gpt-6-luna): planificador, programador y revisor =====
(function () {
  const MAX_ARCHIVOS_PLAN = 10;
  const pedirCodigoDirecto = window.pedirCodigo; // el modo Code actual, por si el plan falla


  const PROMPT_PLANIFICADOR = `Eres el agente planificador de un equipo de programación. No escribes código.
Decide qué archivos hay que crear o modificar para cumplir la petición del usuario.
Responde solo con una línea por archivo, con este formato exacto:
ARCHIVO: ruta/nombre.ext | qué debe contener y qué hace
Máximo ${MAX_ARCHIVOS_PLAN} archivos. Sin texto extra.`;


  const PROMPT_PROGRAMADOR = `Eres el agente programador de un equipo. Escribes UN archivo completo según el plan.
Usa el plan y los archivos ya escritos para que nombres, funciones, ids y rutas coincidan entre archivos.
Responde solo con:
### ARCHIVO: ruta/nombre.ext
seguido de un bloque de código con el archivo completo.
No escribas nada más.`;


  const PROMPT_REVISOR = `Eres el agente revisor de un equipo de programación. Recibes los archivos de un proyecto.
Busca errores: sintaxis, nombres o ids que no coinciden entre archivos, rutas de archivos mal escritas, funciones que faltan.
Si todo está bien, responde solo: OK
Si hay errores, devuelve solo los archivos corregidos COMPLETOS con este formato:
### ARCHIVO: ruta/nombre.ext
seguido de un bloque de código. No escribas explicaciones fuera de los archivos.`;


  // Llama a gpt-6-luna con los mensajes de la conversación y una instrucción extra
  async function llamarAgente(base, avisar, aviso, extra = null, tokens = 16000) {
    avisar(aviso);
    const mensajes = extra ? [...base, { role: "user", content: extra }] : base;
    const res = await fetch(VISION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${VISION_KEY}`
      },
      body: JSON.stringify({
        model: VISION_MODELO,
        reasoning_effort: "low",
        max_completion_tokens: tokens,
        messages: mensajes
      })
    });
    if (!res.ok) {
      console.error("Agente de código:", await res.text());
      throw new Error(`OpenAI respondió HTTP ${res.status}. Revisa la consola (F12).`);
    }
    const data = await res.json();
    if (data.choices[0].finish_reason === "length") {
      throw new Error("un agente se quedó sin espacio para responder. Pide algo más chico.");
    }
    return data.choices[0].message.content || "";
  }


  // Historial de la conversación con un mensaje de sistema propio para cada agente
  function contextoAgente(conv, sistema) {
    const mensajes = mensajesParaAPI(conv);
    mensajes[0] = {
      role: "system",
      content: sistema + (conv.repo ? "\n\n" + conv.repo.texto : "")
    };
    return mensajes;
  }


  // Envuelve el contenido en un bloque que no se rompa aunque el código tenga ```
  function cercarCodigo(contenido) {
    const largo = Math.max(3, ...((contenido.match(/`+/g) || []).map(x => x.length + 1)));
    const cerca = "`".repeat(largo);
    return cerca + "\n" + contenido + "\n" + cerca;
  }


  const limpiarRuta = s => s.replace(/^\.?\/+/, "").trim();


  async function pedirCodigoConAgentes(conv, avisar) {
    // 1) Planificador: decide los archivos
    const textoPlan = await llamarAgente(
      contextoAgente(conv, PROMPT_PLANIFICADOR),
      avisar,
      "Agente 1/3: planificando…"
    );
    const plan = textoPlan.split("\n")
      .map(l => l.match(/ARCHIVO:\s*([^|]+?)\s*\|\s*(.+)$/i))
      .filter(Boolean)
      .map(m => ({ ruta: limpiarRuta(m[1].replace(/[`*]/g, "")), proposito: m[2].trim() }))
      .slice(0, MAX_ARCHIVOS_PLAN);


    if (!plan.length) return pedirCodigoDirecto(conv, avisar);


    const resumenPlan = plan.map(p => `- ${p.ruta}: ${p.proposito}`).join("\n");


    // 2) Programador: escribe cada archivo, viendo los anteriores
    const escritos = [];
    for (let i = 0; i < plan.length; i++) {
      const f = plan[i];
      const ya = escritos.length
        ? "ARCHIVOS YA ESCRITOS:\n" + escritos.map(a => `===== ${a.ruta} =====\n${a.contenido}`).join("\n\n")
        : "Aún no hay archivos escritos.";


      const texto = await llamarAgente(
        contextoAgente(conv, PROMPT_PROGRAMADOR),
        avisar,
        `Agente 2/3: escribiendo ${f.ruta} (${i + 1}/${plan.length})…`,
        `PLAN COMPLETO:\n${resumenPlan}\n\nARCHIVO A ESCRIBIR AHORA: ${f.ruta} — ${f.proposito}\n\n${ya}`
      );


      const extraidos = extraerArchivos(texto);
      if (!extraidos.length) throw new Error(`el programador no devolvió ${f.ruta}.`);
      escritos.push({ ruta: f.ruta, contenido: extraidos[0].contenido });
    }


    // 3) Revisor: corrige errores entre archivos
    const todos = escritos.map(a => `===== ${a.ruta} =====\n${a.contenido}\n===== FIN DE ${a.ruta} =====`).join("\n\n");
    const revision = await llamarAgente(
      contextoAgente(conv, PROMPT_REVISOR),
      avisar,
      "Agente 3/3: revisando…",
      `ARCHIVOS DEL PROYECTO:\n\n${todos}`
    );


    if (revision.trim() !== "OK") {
      extraerArchivos(revision).forEach(c => {
        const destino = escritos.find(e => e.ruta === limpiarRuta(c.nombre));
        if (destino) destino.contenido = c.contenido;
      });
    }


    // Salida en el mismo formato que el modo Code: tarjetas de archivo
    return escritos
      .map(a => `### ARCHIVO: ${a.ruta}\n${cercarCodigo(a.contenido)}`)
      .join("\n\n");
  }


  window.pedirCodigo = pedirCodigoConAgentes;
})();