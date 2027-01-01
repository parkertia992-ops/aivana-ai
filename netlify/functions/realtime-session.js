
exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({
        error: "Método no permitido."
      })
    };
  }

  try {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_ANON_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    if (!supabaseUrl || !supabaseKey || !openaiKey) {
      console.error("[Realtime Session] Faltan variables de entorno.");

      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({
          error: "La configuración del servicio de voz está incompleta."
        })
      };
    }

    const authorization = event.headers?.authorization ||
      event.headers?.Authorization;

    if (
      !authorization ||
      !authorization.startsWith("Bearer ")
    ) {
      return {
        statusCode: 401,
        headers,
        body: JSON.stringify({
          error: "Debes iniciar sesión para utilizar la voz."
        })
      };
    }

    const accessToken = authorization.slice(7).trim();

    if (!accessToken) {
      return {
        statusCode: 401,
        headers,
        body: JSON.stringify({
          error: "La sesión no es válida."
        })
      };
    }

    const userResponse = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/auth/v1/user`,
      {
        method: "GET",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${accessToken}`
        }
      }
    );

    if (!userResponse.ok) {
      return {
        statusCode: 401,
        headers,
        body: JSON.stringify({
          error: "Tu sesión ha caducado. Inicia sesión nuevamente."
        })
      };
    }

    const user = await userResponse.json();

    if (!user?.id) {
      return {
        statusCode: 401,
        headers,
        body: JSON.stringify({
          error: "No se pudo verificar tu cuenta."
        })
      };
    }

    const openaiResponse = await fetch(
      "https://api.openai.com/v1/realtime/client_secrets",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          expires_after: {
            anchor: "created_at",
            seconds: 60
          },
          session: {
            type: "realtime",
            model: "gpt-realtime-2.1-mini",
            instructions: "Eres Aivana, un asistente de inteligencia artificial que conversa en español de forma natural, clara y precisa. Responde de manera concisa cuando el usuario hable por voz. Si recibes una instrucción para leer una respuesta escrita, léela completa y fielmente, sin resumirla ni añadir información. Mantén el contexto de la conversación durante la sesión.",
            audio: {
              input: {
                turn_detection: {
                  type: "server_vad",
                  create_response: true,
                  interrupt_response: true
                }
              },
              output: {
                voice: "marin"
              }
            }
          }
        })
      }
    );

    const openaiData = await openaiResponse.json();

    if (!openaiResponse.ok) {
      console.error(
        "[Realtime Session] OpenAI:",
        openaiResponse.status,
        openaiData
      );

      return {
        statusCode: openaiResponse.status,
        headers,
        body: JSON.stringify({
          error: openaiData.error?.message ||
            "OpenAI no pudo crear la sesión de voz."
        })
      };
    }

    if (!openaiData.value) {
      console.error(
        "[Realtime Session] No se recibió una credencial temporal."
      );

      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({
          error: "OpenAI no devolvió la credencial de voz."
        })
      };
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        value: openaiData.value,
        expires_at: openaiData.expires_at
      })
    };

  } catch (error) {
    console.error("[Realtime Session] Error:", error);

    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: "No se pudo iniciar el servicio de voz."
      })
    };
  }
};
