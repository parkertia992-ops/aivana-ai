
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

  window.aivanaSupabase = sb;
const fetchOriginal = window.fetch.bind(window);

window.fetch = async function (input, init = {}) {
  const url = new URL(
    input instanceof Request ? input.url : input,
    window.location.href
  );

  const esRutaPrivada =
    url.origin === window.location.origin &&
    url.pathname.startsWith('/.netlify/functions/');

  if (!esRutaPrivada) {
    return fetchOriginal(input, init);
  }

  const { data, error } = await sb.auth.getSession();

  if (error || !data.session) {
    window.location.replace('/');
    throw new Error('Sesión requerida para utilizar Aivana.');
  }

  const headers = new Headers(
    init.headers ||
    (input instanceof Request ? input.headers : undefined)
  );

  headers.set(
    'Authorization',
    'Bearer ' + data.session.access_token
  );

  return fetchOriginal(input, {
    ...init,
    headers
  });
};
  async function protegerAplicacion() {
    try {
      const { data, error } = await sb.auth.getSession();

      if (error) throw error;

      if (!data.session) {
        window.location.replace('/');
        return;
      }

      document.documentElement.classList.add(
        'aivana-sesion-validada'
      );

      sb.auth.onAuthStateChange((evento, session) => {
        if (evento === 'SIGNED_OUT' || !session) {
          window.location.replace('/');
        }
      });

    } catch (error) {
      console.error('[Aivana Protección]', error);
      window.location.replace('/');
    }
  }

  protegerAplicacion();
})();
