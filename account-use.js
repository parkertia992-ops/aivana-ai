(function () {
  'use strict';

  const sb = window.aivanaSupabase;

  const contenedor = document.getElementById('cuenta-usuario');
  const boton = document.getElementById('cuenta-usuario-boton');
  const menu = document.getElementById('cuenta-usuario-menu');
  const avatar = document.getElementById('cuenta-usuario-avatar');
  const nombre = document.getElementById('cuenta-usuario-nombre');
  const correo = document.getElementById('cuenta-usuario-correo');
  const nombreMenu = document.getElementById('cuenta-menu-nombre');
  const correoMenu = document.getElementById('cuenta-menu-correo');
  const avatarMenu = document.getElementById('cuenta-menu-avatar');
  const cerrarSesion = document.getElementById('cuenta-cerrar-sesion');
  const estado = document.getElementById('cuenta-estado');

  if (!sb || !contenedor || !boton || !menu) {
    console.error('[Aivana Cuenta] No se pudo inicializar el menú de cuenta.');
    return;
  }

  function obtenerIniciales(texto) {
    const partes = String(texto || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    if (!partes.length) return 'A';

    return partes
      .slice(0, 2)
      .map(parte => parte.charAt(0).toUpperCase())
      .join('');
  }

  function configurarAvatar(elemento, imagen, texto) {
    elemento.replaceChildren();

    if (imagen) {
      const foto = document.createElement('img');

      foto.src = imagen;
      foto.alt = '';
      foto.referrerPolicy = 'no-referrer';

      foto.addEventListener('error', () => {
        elemento.textContent = obtenerIniciales(texto);
      }, { once: true });

      elemento.appendChild(foto);
      return;
    }

    elemento.textContent = obtenerIniciales(texto);
  }

  function mostrarUsuario(user) {
    const metadata = user.user_metadata || {};

    const nombreUsuario =
      metadata.full_name ||
      metadata.name ||
      metadata.display_name ||
      user.email?.split('@')[0] ||
      'Usuario de Aivana';

    const emailUsuario = user.email || 'Correo no disponible';

    const imagen =
      metadata.avatar_url ||
      metadata.picture ||
      metadata.photo_url ||
      '';

    nombre.textContent = nombreUsuario;
    correo.textContent = emailUsuario;

    nombreMenu.textContent = nombreUsuario;
    correoMenu.textContent = emailUsuario;

    configurarAvatar(avatar, imagen, nombreUsuario);
    configurarAvatar(avatarMenu, imagen, nombreUsuario);
  }

  function abrirMenu() {
    menu.hidden = false;
    boton.setAttribute('aria-expanded', 'true');
  }

  function cerrarMenu() {
    menu.hidden = true;
    boton.setAttribute('aria-expanded', 'false');
  }

  function alternarMenu() {
    if (menu.hidden) {
      abrirMenu();
    } else {
      cerrarMenu();
    }
  }

  async function cargarSesion() {
    try {
      const { data, error } = await sb.auth.getSession();

      if (error) throw error;

      if (!data.session?.user) {
        window.location.replace('/');
        return;
      }

      mostrarUsuario(data.session.user);
      contenedor.hidden = false;
    } catch (error) {
      console.error('[Aivana Cuenta] Error al cargar la sesión:', error);
      estado.textContent = 'No se pudo cargar la cuenta.';
      contenedor.hidden = false;
    }
  }

  boton.addEventListener('click', alternarMenu);

  document.addEventListener('click', evento => {
    if (!contenedor.contains(evento.target)) {
      cerrarMenu();
    }
  });

  document.addEventListener('keydown', evento => {
    if (evento.key === 'Escape') {
      cerrarMenu();
    }
  });

  cerrarSesion.addEventListener('click', async () => {
    cerrarSesion.disabled = true;
    cerrarSesion.textContent = 'Cerrando sesión…';
    estado.textContent = '';

    try {
      const { error } = await sb.auth.signOut();

      if (error) throw error;

      window.location.replace('/');
    } catch (error) {
      console.error('[Aivana Cuenta] Error al cerrar sesión:', error);

      estado.textContent = 'No se pudo cerrar la sesión. Inténtalo de nuevo.';
      cerrarSesion.disabled = false;
      cerrarSesion.textContent = 'Cerrar sesión';
    }
  });

  sb.auth.onAuthStateChange((evento, session) => {
    if (evento === 'SIGNED_OUT' || !session) {
      window.location.replace('/');
      return;
    }

    if (session.user) {
      mostrarUsuario(session.user);
    }
  });

  cargarSesion();
})();
