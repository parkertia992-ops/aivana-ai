
const SUPABASE_URL = "https://vhplflzkstyemnfozssn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ugCHRODfdtVzh3PXmFIZVw_af4DS-ah";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export async function onRequestPost({ request, env }) {
  const authorization = request.headers.get("Authorization") || "";

  if (!authorization.startsWith("Bearer ")) {
    return json({ error: "Debes iniciar sesión para utilizar la voz." }, 401);
  }

  if (!env.OPENAI_API_KEY) {
    return json({ error: "Falta configurar OPENAI_API_KEY en Cloudflare." }, 500);
  }

  try {
    const accessToken = authorization.slice(7).trim();

    if (!accessToken) {
      return json({ error: "La sesión no es válida." }, 401);
    }

    const userResponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
      method: "GET",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: "Bearer " + accessToken
      }
    });

    if (!userResponse.ok) {
      return json({ error: "Tu sesión ha caducado. Inicia sesión nuevamente." }, 401);
    }

    const user = await userResponse.json();

    if (!user?.id) {
      return json({ error: "No se pudo verificar tu cuenta." }, 401);
    }

    const openaiResponse = await fetch(
      "https://api.openai.com/v1/realtime/client_secrets",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.OPENAI_API_KEY,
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

    const openaiData = await openaiResponse.json().catch(() => ({}));

    if (!openaiResponse.ok) {
      console.error("[Realtime Session] OpenAI:", openaiResponse.status, openaiData);
      return json({
        error: openaiData.error?.message || "OpenAI no pudo crear la sesión de voz."
      }, openaiResponse.status);
    }

    if (!openaiData.value) {
      console.error("[Realtime Session] OpenAI no devolvió value:", openaiData);
      return json({ error: "OpenAI no devolvió la credencial temporal de voz." }, 502);
    }

    return json({
      value: openaiData.value,
      expires_at: openaiData.expires_at
    });
  } catch (error) {
    console.error("[Realtime Session] Error:", error);
    return json({ error: "No se pudo iniciar el servicio de voz." }, 500);
  }
}

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Allow": "POST, OPTIONS",
        "Cache-Control": "no-store"
      }
    });
  }

  if (context.request.method !== "POST") {
    return json({ error: "Método no permitido." }, 405);
  }

  return onRequestPost(context);
}
