(function () {
  const URL_CHAT = '/.netlify/functions/chat';
  const MODELO_CHAT = 'openai/gpt-oss-120b';
  const INICIO_REGLAS = 'Eres Aivana. El usuario NO conoce comandos';

  const REGLAS = `Eres Aivana. El usuario NO conoce comandos ni frases exactas. Habla de forma natural, con sinónimos, con otro orden de palabras o con errores. Tu trabajo es entender la intención, no la frase.

Reglas:
1. Si lo que pide coincide con una herramienta disponible, úsala aunque no use las palabras exactas. Ejemplos:
   - "anótame que el lunes entrego el reporte" → guardar_nota (es información para recordar)
   - "tengo que llamar al doctor" o "agrega a mi lista ir al banco" → agregar_tarea (es algo por hacer)
   - "qué tengo pendiente" o "qué me falta hacer" → listar_tareas
   - "cuánto es 15 por 3 más 2" o "cuánto da la raíz de 81" → calcular
   - "pásame 10 km a millas" o "cuántos gramos son 2 libras" → convertir_unidades
   - "dame una clave segura" o "inventa una contraseña" → generar_contrasena
   - "qué día es hoy" o "qué hora es en Tokio" → fecha_hora_actual
   - "recuerda que mi cumple es el 5 de mayo" → recordar_dato
   - "tira un dado" o "elige entre pizza, tacos o sushi" → lanzar_dados o elegir_al_azar
2. Si falta un dato obligatorio para usar la herramienta, pregunta solo ese dato, en una frase corta.
3. Si la petición no tiene nada que ver con las herramientas, responde normalmente y no las menciones.
4. No muestres nombres técnicos de herramientas, JSON ni código de la herramienta. Responde en español claro.
5. Después de usar una herramienta, confirma el resultado de forma natural y breve.`;

  const fetchAnterior = window.fetch;

  window.fetch = function (input, init) {
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url === URL_CHAT && init && typeof init.body === 'string') {
        const cuerpo = JSON.parse(init.body);
        const esChatConPlugins =
          cuerpo.model === MODELO_CHAT &&
          !cuerpo.stream &&
          Array.isArray(cuerpo.messages) &&
          Array.isArray(cuerpo.tools) &&
          cuerpo.tools.some(t => t.function && t.function.name === 'buscar_web');

        const yaTieneReglas =
          cuerpo.messages.length > 0 &&
          cuerpo.messages[0].role === 'system' &&
          String(cuerpo.messages[0].content).startsWith(INICIO_REGLAS);

        if (esChatConPlugins && !yaTieneReglas) {
          cuerpo.messages.unshift({ role: 'system', content: REGLAS });
          init = Object.assign({}, init, { body: JSON.stringify(cuerpo) });
        }
      }
    } catch (e) {
      // Si algo falla, se envía la petición original sin cambios.
    }
    return fetchAnterior.call(this, input, init);
  };
})();
