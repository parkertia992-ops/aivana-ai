
(function () {
  const SUPABASE_URL = 'https://vhplflzkstyemnfozssn.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_ugCHRODfdtVzh3PXmFIZVw_af4DS-ah';

  const sb = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      auth: {
        persistSession: true,
        storage: window.sessionStorage,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );

  const boton = document.getElementById('login-google');
  const mensaje = document.getElementById('login-msg');

  let redirigiendo = false;

  function abrirAplicacion() {
    if (redirigiendo) return;

    redirigiendo = true;
    window.location.replace('/app.html');
  }

  async function iniciar() {
    try {
      const { data, error } = await sb.auth.getSession();

      if (error) throw error;

      if (data.session) {
        abrirAplicacion();
        return;
      }

      boton.disabled = false;
      mensaje.textContent = '';

      sb.auth.onAuthStateChange((evento, session) => {
        if (session && (
          evento === 'SIGNED_IN' ||
          evento === 'INITIAL_SESSION'
        )) {
          abrirAplicacion();
        }
      });

    } catch (error) {
      console.error('[Aivana Login]', error);
      mensaje.textContent = 'No se pudo comprobar tu sesión. Recarga la página.';
      boton.disabled = true;
    }
  }

  boton.addEventListener('click', async () => {
    boton.disabled = true;
    mensaje.textContent = 'Abriendo Google...';

    try {
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + '/',
          queryParams: {
            prompt: 'select_account'
          }
        }
      });

      if (error) throw error;

    } catch (error) {
      console.error('[Aivana Login]', error);
      mensaje.textContent = 'No se pudo iniciar sesión: ' + error.message;
      boton.disabled = false;
    }
  });

  iniciar();
})();
