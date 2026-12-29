// login-supabase.js
(function () {
  const SUPABASE_URL = 'https://vhplflzkstyemnfozssn.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_ugCHRODfdtVzh3PXmFIZVw_af4DS-ah';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    storage: window.sessionStorage,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
  window.aivanaSupabase = sb;
  const pantalla = document.createElement('div');
  pantalla.id = 'login-pantalla';
  pantalla.innerHTML = `
    <div class="login-caja">
      <div class="login-marca">Aivana AI</div>
      <p class="login-texto">Inicia sesión para continuar.</p>
      <button id="login-google" class="login-boton" type="button">Continuar con Google</button>
      <p id="login-msg" class="login-msg"></p>
    </div>`;
  document.body.appendChild(pantalla);
  const msg = document.getElementById('login-msg');
  mostrarLogin('');
  function mostrarLogin(texto) {
    pantalla.style.display = 'flex';
    msg.textContent = texto || '';
  }
  function ocultarLogin() {
    pantalla.style.display = 'none';
  }
 function revisar(session) {
  if (!session || !session.user) {
    mostrarLogin('');
    return;
  }

  ocultarLogin();
}
  document.getElementById('login-google').addEventListener('click', async () => {
    msg.textContent = 'Abriendo Google…';
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin + '/',
        queryParams: { prompt: 'select_account' }
      }
    });
    if (error) msg.textContent = 'No se pudo iniciar sesión: ' + error.message;
  });
  sb.auth.onAuthStateChange((_evento, session) => revisar(session));
})();
