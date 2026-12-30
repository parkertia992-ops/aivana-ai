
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
