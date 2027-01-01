
window.pedirInvestigacionAvanzada = async function (pregunta, avisar = () => {}) {
  const consulta = String(pregunta || "").trim();

  if (!consulta) {
    throw new Error("Escribe una pregunta para investigar.");
  }

  avisar("Preparando el plan de investigación...");

  const respuesta = await fetch(
    "/.netlify/functions/investigacion-avanzada",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: consulta })
    }
  );

  const datos = await respuesta.json().catch(() => ({}));

 headers: {
  "Content-Type": "application/json",
  "Authorization": `Bearer ${await obtenerTokenSesionAivana()}`
},
  if (!respuesta.ok || !datos.ok) {
  throw crearErrorApi(
    respuesta,
    datos,
      datos.error || `Error de investigación: HTTP ${respuesta.status}`
    );
  }

  avisar("Organizando y contrastando las fuentes...");

  const busquedas = (datos.queries || [])
    .map((q, i) => `${i + 1}. ${q}`);

  const fuentes = (datos.sources || [])
    .map((fuente, i) =>
      `${i + 1}. [${fuente.title || fuente.domain || "Fuente"}](${fuente.link})`
    );

  let salida = datos.report || "No se pudo generar el informe.";

  if (busquedas.length) {
    salida += `\n\n---\n\n### Líneas de investigación\n${busquedas.join("\n")}`;
  }

  if (fuentes.length) {
    salida += `\n\n### Fuentes consultadas\n${fuentes.join("\n")}`;
  }

  return salida;
};
