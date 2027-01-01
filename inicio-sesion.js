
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

  const botonGoogle = document.getElementById('login-google');
  const formulario = document.getElementById('login-form');
  const botonLogin = document.getElementById('login-submit');
  const email = document.getElementById('login-email');
  const password = document.getElementById('login-password');
  const mensaje = document.getElementById('login-msg');

  let redirigiendo = false;

  function mostrarMensaje(texto, esError = false) {
    mensaje.textContent = texto;
    mensaje.classList.toggle('error', esError);
  }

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

      botonGoogle.disabled = false;
      botonLogin.disabled = false;
      mostrarMensaje('');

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
      mostrarMensaje('No se pudo comprobar tu sesión. Recarga la página.', true);
      botonGoogle.disabled = true;
      botonLogin.disabled = true;
    }
  }

  botonGoogle.addEventListener('click', async () => {
    botonGoogle.disabled = true;
    botonLogin.disabled = true;
    mostrarMensaje('Abriendo Google...');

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
      console.error('[Aivana Login Google]', error);
      mostrarMensaje('No se pudo iniciar sesión con Google. Inténtalo nuevamente.', true);
      botonGoogle.disabled = false;
      botonLogin.disabled = false;
    }
  });

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();

    const correo = email.value.trim();
    const clave = password.value;

    if (!correo || !clave) {
      mostrarMensaje('Escribe tu correo y contraseña.', true);
      return;
    }

    botonGoogle.disabled = true;
    botonLogin.disabled = true;
    mostrarMensaje('Verificando tus credenciales...');

    try {
      const { error } = await sb.auth.signInWithPassword({
        email: correo,
        password: clave
      });

      if (error) throw error;

    } catch (error) {
      console.error('[Aivana Login Email]', error);
      mostrarMensaje('No se pudo iniciar sesión. Comprueba tu correo y contraseña.', true);
      botonGoogle.disabled = false;
      botonLogin.disabled = false;
    }
  });

  iniciar();
})();
