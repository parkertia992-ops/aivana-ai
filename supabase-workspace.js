
(function () {
  'use strict';

  const sb = window.aivanaSupabase;
  const TABLA = 'aivana_workspaces';

 const CLAVES = [
  'aivana_conversaciones',
  'aivana_actual',
  'aivana_proyectos',
  'aivana_modo',
  'aivana_pensar',
  'aivana_notas',
  'aivana_tareas',
  'aivana_eventos',
  'aivana_memoria'
];

  const MARCA_USUARIO = 'aivana_workspace_local_uid';

  let usuarioId = null;
  let listo = false;
  let inicializando = null;
  let temporizador = null;
  let sincronizando = false;
  let pendiente = false;

  const bloqueo = document.createElement('div');
  bloqueo.id = 'aivana-workspace-lock';
  bloqueo.textContent = 'Preparando tu espacio de trabajo…';

  bloqueo.style.cssText = `
    position:fixed;
    inset:0;
    z-index:9998;
    display:flex;
    align-items:center;
    justify-content:center;
    padding:24px;
    background:#fff;
    color:#27272a;
    font:500 15px Inter,Arial,sans-serif;
    text-align:center;
  `;

  document.body.appendChild(bloqueo);

  function mostrarBloqueo(texto) {
    bloqueo.textContent = texto;
    bloqueo.style.display = 'flex';
  }

  function ocultarBloqueo() {
    bloqueo.style.display = 'none';
  }

  function leerDatosLocales() {
    const datos = {};

    for (const clave of CLAVES) {
      const valor = localStorage.getItem(clave);

      if (valor === null) continue;

      try {
        datos[clave] = JSON.parse(valor);
      } catch {
        datos[clave] = valor;
      }
    }

    return datos;
  }

  function tieneDatosLocales() {
    return CLAVES.some(clave => {
      const valor = localStorage.getItem(clave);

      return valor !== null &&
        valor !== '' &&
        valor !== '[]' &&
        valor !== '{}';
    });
  }
function limpiarDatosLocales() {
  clearTimeout(temporizador);

  for (const clave of CLAVES) {
    localStorage.removeItem(clave);
  }
}
  function aplicarDatos(datos) {
    for (const clave of CLAVES) {
      if (!Object.prototype.hasOwnProperty.call(datos || {}, clave)) {
        localStorage.removeItem(clave);
        continue;
      }

      const valor = datos[clave];

      localStorage.setItem(
        clave,
        typeof valor === 'string'
          ? valor
          : JSON.stringify(valor)
      );
    }
  }

  function datosLocalesCoinciden(datos) {
    const locales = leerDatosLocales();

    return CLAVES.every(clave =>
      JSON.stringify(locales[clave] ?? null) ===
      JSON.stringify(datos?.[clave] ?? null)
    );
  }

  async function guardarRemoto(datos) {
    if (!usuarioId) {
      throw new Error('No hay una sesión activa.');
    }

    const { error } = await sb
      .from(TABLA)
      .upsert({
        user_id: usuarioId,
        data: datos,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id'
      });

    if (error) throw error;
  }

  async function sincronizar() {
    if (!listo || !usuarioId) return;

    if (sincronizando) {
      pendiente = true;
      return;
    }

    sincronizando = true;

    try {
      await guardarRemoto(leerDatosLocales());
    } catch (error) {
      console.error(
        '[Aivana Workspace] Error de sincronización:',
        error
      );
    } finally {
      sincronizando = false;

      if (pendiente) {
        pendiente = false;
        programarSync();
      }
    }
  }

  function programarSync() {
    if (!listo || !usuarioId) return;

    clearTimeout(temporizador);

    temporizador = setTimeout(sincronizar, 1200);
  }

  function instalarCapturaDeCambios() {
    const setOriginal = Storage.prototype.setItem;
    const removeOriginal = Storage.prototype.removeItem;

    Storage.prototype.setItem = function (clave, valor) {
      const resultado = setOriginal.call(this, clave, valor);

      if (
        this === localStorage &&
        CLAVES.includes(String(clave))
      ) {
        programarSync();
      }

      return resultado;
    };

    Storage.prototype.removeItem = function (clave) {
      const resultado = removeOriginal.call(this, clave);

      if (
        this === localStorage &&
        CLAVES.includes(String(clave))
      ) {
        programarSync();
      }

      return resultado;
    };
  }
function aplicarYRefrescar(datos) {
  if (!datos || datosLocalesCoinciden(datos)) return;
  aplicarDatos(datos);
  // Avisa a la app para que recargue la conversación
  window.dispatchEvent(new CustomEvent("aivana-sync"));
}

function suscribirRealtime() {
  if (!usuarioId || !sb) return;
  sb.channel("workspace-" + usuarioId)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: TABLA,
        filter: "user_id=eq." + usuarioId
      },
      (payload) => {
        const datos = payload.new && payload.new.data;
        if (datos) aplicarYRefrescar(datos);
      }
    )
    .subscribe();
}
  async function iniciar(session) {
    const user = session?.user;

if (!user) {
  usuarioId = null;
  listo = false;
  clearTimeout(temporizador);

  if (localStorage.getItem(MARCA_USUARIO)) {
    limpiarDatosLocales();
    localStorage.removeItem(MARCA_USUARIO);
  }

  mostrarBloqueo('Inicia sesión para cargar tu espacio de trabajo.');
  return;
}
    if (listo && usuarioId === user.id) return;
    if (inicializando) return inicializando;

    inicializando = (async () => {
     const usuarioAnterior = localStorage.getItem(MARCA_USUARIO);

if (usuarioAnterior && usuarioAnterior !== user.id) {
  limpiarDatosLocales();
}

usuarioId = user.id;
listo = false;

mostrarBloqueo(
  'Cargando tus conversaciones y proyectos…'
);
      const { data: fila, error } = await sb
        .from(TABLA)
        .select('data')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) throw error;


      if (fila) {
        const datosRemotos =
          fila.data && typeof fila.data === 'object'
            ? fila.data
            : {};

        const necesitaRecargar =
          !datosLocalesCoinciden(datosRemotos);

        aplicarDatos(datosRemotos);

        localStorage.setItem(MARCA_USUARIO, user.id);

        if (necesitaRecargar) {
          window.location.reload();
          return;
        }
      } else {
        let datosIniciales = {};

        if (!usuarioAnterior && tieneDatosLocales()) {
          const importar = window.confirm(
            'Encontramos conversaciones y proyectos guardados en este navegador. ¿Quieres importarlos a esta cuenta de Aivana?'
          );

          if (importar) {
            datosIniciales = leerDatosLocales();
          }
        } else if (usuarioAnterior === user.id) {
          datosIniciales = leerDatosLocales();
        }

        if (
          usuarioAnterior &&
          usuarioAnterior !== user.id
        ) {
          for (const clave of CLAVES) {
            localStorage.removeItem(clave);
          }
        }

        await guardarRemoto(datosIniciales);

        const necesitaRecargar =
          !datosLocalesCoinciden(datosIniciales);

        aplicarDatos(datosIniciales);

        localStorage.setItem(MARCA_USUARIO, user.id);

        if (necesitaRecargar) {
          window.location.reload();
          return;
        }
      }

      listo = true;
      suscribirRealtime();
      instalarCapturaDeCambios();
      ocultarBloqueo();

      window.dispatchEvent(
        new CustomEvent('aivana:workspace-ready', {
          detail: { userId: user.id }
        })
      );
    })();

    try {
      await inicializando;
    } catch (error) {
      console.error(
        '[Aivana Workspace] Error al cargar:',
        error
      );

      mostrarBloqueo(
        'No se pudo cargar tu espacio. Comprueba que ejecutaste el SQL de Supabase y recarga la página. Detalle: ' +
        (error.message || 'Error desconocido')
      );
    } finally {
      inicializando = null;
    }
  }

  if (!sb) {
    mostrarBloqueo(
      'No se pudo iniciar Supabase. Recarga la página.'
    );

    console.error(
      '[Aivana Workspace] No existe window.aivanaSupabase.'
    );

    return;
  }

  sb.auth.getSession().then(({ data, error }) => {
    if (error) {
      console.error(error);
      mostrarBloqueo('No se pudo comprobar tu sesión.');
      return;
    }

    iniciar(data.session);
  });

  sb.auth.onAuthStateChange((evento, session) => {
    if (evento === 'SIGNED_OUT') {
      usuarioId = null;
      listo = false;

          mostrarBloqueo(
        'Cerraste sesión. Inicia sesión para continuar.'
      );

      // Descarta cualquier carga pendiente de la cuenta anterior.
      window.location.reload();
      return;
    }

    if (
      evento === 'SIGNED_IN' ||
      evento === 'TOKEN_REFRESHED' ||
      evento === 'INITIAL_SESSION'
    ) {
      iniciar(session);
    }
  });

  window.aivanaWorkspace = {
    get userId() {
      return usuarioId;
    },

    get ready() {
      return listo;
    },

    sync: sincronizar,

    keys: CLAVES.slice()
  };
})();
