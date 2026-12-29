exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({
        error: "Método no permitido"
      })
    };
  }

  try {
    const { prompt } = JSON.parse(event.body || "{}");

    if (!prompt || typeof prompt !== "string") {
      return {
        statusCode: 400,
        body: JSON.stringify({
          error: "Falta la descripción de la imagen"
        })
      };
    }

    if (prompt.length > 2000) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          error: "La descripción es demasiado larga"
        })
      };
    }

    const respuesta = await fetch(
      "https://api.openai.com/v1/images/generations",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: "gpt-image-2.5-sunburst",
          prompt,
          quality: "medium",
          size: "1024x1024",
          n: 1
        })
      }
    );

    const datos = await respuesta.json();

    if (!respuesta.ok) {
      console.error("Error OpenAI:", respuesta.status, datos);

      return {
        statusCode: respuesta.status,
        body: JSON.stringify({
          error: datos.error?.message || "Error generando imagen"
        })
      };
    }

    const imagen = datos.data?.[0]?.b64_json;

    if (!imagen) {
      throw new Error("OpenAI no devolvió una imagen");
    }

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        image: imagen
      })
    };

  } catch (error) {
    console.error("Error en generar-imagen:", error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        error: "No se pudo generar la imagen"
      })
    };
  }
};
