// proyectos-barra.js
// Botón Proyectos: bento con todos los proyectos (imagen de Serper) y "+ Nuevo" abajo.
// Al tocar un proyecto: su pantalla con sus chats y "+ Nuevo" (chat dentro del proyecto).
(function () {
  const CLAVE_PROYECTOS = 'aivana_proyectos';
  const CLAVE_CONVS = 'aivana_conversaciones';
  const CLAVE_IMAGENES = 'aivana_proyecto_imagenes';
  const CLASE_BENTO = 'pb-bento-on';

  let proyectoAbierto = null;
  let permitirOriginal = false;
  let firmaUltima = '';
  const buscando = new Set();
  const fallidos = new Set();

  // Clic en "Proyectos" y en la barra.
  // Se registra en window, en captura, al cargar este script (antes que proyectos.js),
  // así este listener corre primero y el de la vista vieja no se ejecuta.
window.addEventListener('click', (e) => {
  if (permitirOriginal) return;
  const t = e.target;
  if (!(t instanceof Element)) return;

  if (t.closest('#boton-proyectos')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    abrirPanelProyectos();
    return;
  }

  if (t.closest('aside.barra')) {
    cerrarPanelProyectos();
    cerrarBento();
    cerrarPantalla();
  }
}, true);

  const RUTA_CARPETA = 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z';

  function svg(tam, ruta) {
    return '<svg viewBox="0 0 24 24" width="' + tam + '" height="' + tam + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ruta + '</svg>';
  }
  function iconoCarpeta(tam) {
    return svg(tam, '<path d="' + RUTA_CARPETA + '"/>');
  }
  const ICONO_MAS = svg(18, '<path d="M5 12h14"/><path d="M12 5v14"/>');
  const ICONO_FLECHA = svg(20, '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>');
  // ===== PANEL DE BIENVENIDA DE PROYECTOS =====

function cerrarPanelProyectos(alAbrirProyectos = false) {
  const panel = document.getElementById('pb-panel-bienvenida');
  if (!panel) {
    if (alAbrirProyectos) abrirBento();
    return;
  }

  if (panel.dataset.cerrando === '1') return;
  panel.dataset.cerrando = '1';
  panel.classList.add('pb-panel-saliendo');

  setTimeout(() => {
    panel.remove();

    if (alAbrirProyectos) {
      abrirBento();
    }
  }, 220);
}

function abrirPanelProyectos() {
  document.getElementById('pb-panel-bienvenida')?.remove();

  const panel = document.createElement('section');
  panel.id = 'pb-panel-bienvenida';

  panel.innerHTML = `
    <button
      type="button"
      class="pb-panel-cerrar"
      aria-label="Cerrar panel"
      title="Cerrar"
    >
      <svg viewBox="0 0 24 24" width="21" height="21"
        fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round">
        <path d="m18 6-12 12M6 6l12 12"/>
      </svg>
    </button>

    <div class="pb-panel-encabezado">
      <h2>Crear proyecto</h2>
      <p>Organiza tus ideas y trabaja con Aivana en un espacio propio.</p>
    </div>

    <div class="pb-panel-recuadro">
      <div class="pb-panel-flujo">

        <div class="pb-panel-elemento pb-panel-aivana">
          <img
            src="assets/logo/aivana-logo-128.png"
            alt="Aivana"
          >
        </div>

        <div class="pb-panel-flecha">
          <svg viewBox="0 0 48 24" fill="none"
            stroke="currentColor" stroke-width="1.7"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 12h39"/>
            <path d="m34 5 8 7-8 7"/>
          </svg>
        </div>

        <div class="pb-panel-elemento pb-panel-carpeta">
          <svg viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="1.6"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>
          </svg>
        </div>

      </div>
    </div>

    <button type="button" class="pb-panel-crear">
      Crear proyecto
    </button>
  `;

  document.body.appendChild(panel);

  panel.querySelector('.pb-panel-cerrar')
    .addEventListener('click', () => {
      cerrarPanelProyectos(true);
    });

  panel.querySelector('.pb-panel-crear')
    .addEventListener('click', () => {
      cerrarPanelProyectos(false);

      setTimeout(() => {
        nuevoProyecto();
      }, 230);
    });
}

  function leer(clave, porDefecto) {
    try {
      const v = JSON.parse(localStorage.getItem(clave));
      return v == null ? porDefecto : v;
    } catch (e) {
      return porDefecto;
    }
  }
  function leerProyectos() { return leer(CLAVE_PROYECTOS, []); }
  function leerConvs() { return leer(CLAVE_CONVS, []); }
  function leerImagenes() { return leer(CLAVE_IMAGENES, {}); }
  function guardarImagenes(mapa) { localStorage.setItem(CLAVE_IMAGENES, JSON.stringify(mapa)); }

  function proyectoPorId(id) {
    return leerProyectos().find(p => String(p.id) === String(id));
  }
  function tituloDe(c) {
    return c.titulo || c.title || c.nombre || c.texto || 'Chat sin título';
  }
  function textoFuente(f) {
    if (typeof f === 'string') return f;
    return f.url || f.valor || f.texto || f.nombre || '';
  }
  function cerrarMenuMovil() {
    const fondo = document.getElementById('fondo-menu');
    if (fondo && getComputedStyle(fondo).display !== 'none') fondo.click();
  }

  // ---------- Imágenes de cada proyecto (Serper) ----------
  function urlsDeImagen(json) {
    const items = Array.isArray(json.images) ? json.images : [];
    const buenas = items
      .filter(i => typeof i.imageUrl === 'string' && i.imageUrl.startsWith('https://') && (i.imageWidth || 0) >= 700)
      .sort((a, b) => Math.abs((a.imageWidth || 0) - 1200) - Math.abs((b.imageWidth || 0) - 1200));
    return [...new Set(buenas.map(i => i.imageUrl))].slice(0, 6);
  }

  function consultaDe(p) {
    const base = [p.nombre, p.descripcion].filter(Boolean).join(' ').slice(0, 100);
    return base + ' fotografía';
  }

  async function buscarImagenes(p) {
  const respuesta = await fetch(
    '/.netlify/functions/imagenes-proyectos',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        nombre: p.nombre,
        descripcion: p.descripcion || ''
      })
    }
  );

  const datos = await respuesta.json();

  if (!respuesta.ok || !datos.ok) {
    throw new Error(
      datos.error || 'No se pudieron obtener imágenes del proyecto.'
    );
  }

  const mapa = leerImagenes();

  mapa[String(p.id)] = Array.isArray(datos.images)
    ? datos.images
    : [];

  guardarImagenes(mapa);
}

  function revisarImagenes() {
  const mapa = leerImagenes();

  leerProyectos().forEach(p => {
    const id = String(p.id);

    if (
      Array.isArray(mapa[id]) ||
      buscando.has(id) ||
      fallidos.has(id)
    ) {
      return;
    }

    buscando.add(id);

    buscarImagenes(p)
      .then(() => {
        if (bento.classList.contains('abierta')) {
          pintarBento();
        }

        if (String(proyectoAbierto) === id) {
          const actualizado = proyectoPorId(id);

          if (actualizado) {
            ponerImagen(
              document.getElementById('pb-p-banner'),
              actualizado,
              true
            );
          }
        }
      })
      .catch(err => {
        fallidos.add(id);
        console.error('[Aivana] Imagen del proyecto:', err);
      })
      .finally(() => {
        buscando.delete(id);
      });
  });
}

  // Pone la imagen en el contenedor. Si una URL falla, prueba la siguiente.
  // modoBanner: si no hay imagen, oculta el contenedor en vez de mostrar el icono.
  function ponerImagen(cont, p, modoBanner) {
    const urls = leerImagenes()[String(p.id)] || [];
    cont.innerHTML = '';
    cont.classList.remove('sin');
    cont.style.display = '';

    const sinImagen = () => {
      if (modoBanner) {
        cont.style.display = 'none';
        return;
      }
      cont.classList.add('sin');
      cont.innerHTML = iconoCarpeta(40);
    };

    if (!urls.length) return sinImagen();

    let i = 0;
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => {
      i++;
      if (i < urls.length) img.src = urls[i];
      else sinImagen();
    };
    img.src = urls[0];
    cont.appendChild(img);
  }

  // ---------- Bento de proyectos ----------
  const bento = document.createElement('section');
  bento.id = 'pb-bento';
  bento.innerHTML = `
    <div class="pb-cab">
      <button type="button" class="pb-volver" id="pb-b-volver" aria-label="Volver">${ICONO_FLECHA}</button>
      <h2>Proyectos</h2>
    </div>
    <div class="pb-cuerpo">
      <div id="pb-grid" class="pb-grid"></div>
    </div>
    <div class="pb-pie">
      <button type="button" class="pb-nuevo" id="pb-b-nuevo">${ICONO_MAS}<span>Nuevo</span></button>
    </div>
  `;
  document.body.appendChild(bento);

  function firma() {
    const mapa = leerImagenes();
    return JSON.stringify(leerProyectos().map(p => {
      const imgs = mapa[String(p.id)];
      return [String(p.id), p.nombre, (p.convs || []).length, Array.isArray(imgs) ? imgs.length : -1];
    }));
  }

  function pintarBento() {
    const grid = document.getElementById('pb-grid');
    grid.innerHTML = '';
    const proyectos = leerProyectos();

    if (!proyectos.length) {
      const vacio = document.createElement('p');
      vacio.className = 'pb-vacio';
      vacio.textContent = 'Todavía no tienes proyectos. Toca "+ Nuevo" abajo para crear uno.';
      grid.appendChild(vacio);
    }

    proyectos.forEach(p => {
      const n = (p.convs || []).length;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'pb-card';

      const img = document.createElement('div');
      img.className = 'pb-img';
      ponerImagen(img, p, false);

      const texto = document.createElement('div');
      texto.className = 'pb-texto';
      const titulo = document.createElement('strong');
      titulo.textContent = p.nombre || 'Proyecto';
      const cuenta = document.createElement('span');
      cuenta.textContent = n + (n === 1 ? ' chat' : ' chats');
      texto.append(titulo, cuenta);

      card.append(img, texto);
      card.addEventListener('click', () => abrirPantalla(p.id));
      grid.appendChild(card);
    });

    firmaUltima = firma();
  }

  function abrirBento() {
    cerrarPantalla();
    pintarBento();
    document.body.classList.add(CLASE_BENTO);
    bento.classList.add('abierta');
    cerrarMenuMovil();
  }

  function cerrarBento() {
    bento.classList.remove('abierta');
    document.body.classList.remove(CLASE_BENTO);
  }

  function nuevoProyecto() {
  cerrarBento();

  const vista = document.getElementById('vista-proyectos');

  if (vista) {
    void vista.offsetWidth;
  }

  const original = document.getElementById('boton-proyectos');

  permitirOriginal = true;

  try {
    if (original) {
      original.click();
    }
  } finally {
    permitirOriginal = false;
  }
}

  // ---------- Pantalla del proyecto (sus chats) ----------
  const pantalla = document.createElement('section');
  pantalla.id = 'pb-pantalla';
  pantalla.innerHTML = `
    <div class="pb-cab">
      <button type="button" class="pb-volver" id="pb-p-volver" aria-label="Volver">${ICONO_FLECHA}</button>
      <h2 id="pb-p-nombre"></h2>
    </div>
    <div class="pb-cuerpo">
      <div id="pb-p-banner" class="pb-banner"></div>
      <p id="pb-p-desc"></p>
      <div id="pb-p-fuentes"></div>
      <h4 class="pb-etiqueta">Chats del proyecto</h4>
      <div id="pb-p-lista"></div>
    </div>
    <div class="pb-pie">
      <button type="button" class="pb-nuevo" id="pb-p-nuevo">${ICONO_MAS}<span>Nuevo</span></button>
    </div>
  `;
  document.body.appendChild(pantalla);

  function pintarPantalla(p) {
    ponerImagen(document.getElementById('pb-p-banner'), p, true);
    document.getElementById('pb-p-nombre').textContent = p.nombre || 'Proyecto';
    document.getElementById('pb-p-desc').textContent = p.descripcion || '';

    const fuentes = document.getElementById('pb-p-fuentes');
    fuentes.innerHTML = '';
    (p.fuentes || []).forEach(f => {
      const t = textoFuente(f);
      if (!t) return;
      const chip = document.createElement('span');
      chip.className = 'pb-fuente';
      chip.textContent = t;
      fuentes.appendChild(chip);
    });

    const lista = document.getElementById('pb-p-lista');
    lista.innerHTML = '';
    const ids = new Set((p.convs || []).map(String));
    const chats = leerConvs().filter(c => ids.has(String(c.id)));

    if (!chats.length) {
      const vacio = document.createElement('p');
      vacio.className = 'pb-vacio-chats';
      vacio.textContent = 'Todavía no hay chats. Toca "+ Nuevo" para empezar uno.';
      lista.appendChild(vacio);
      return;
    }

    const activo = typeof actualId !== 'undefined' ? String(actualId) : '';
    chats.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pb-chat' + (String(c.id) === activo ? ' pb-chat-activo' : '');
      b.textContent = tituloDe(c);
      b.addEventListener('click', () => abrirChat(c.id));
      lista.appendChild(b);
    });
  }

  function abrirPantalla(id) {
    const p = proyectoPorId(id);
    if (!p) return;
    proyectoAbierto = String(p.id);
    cerrarBento();
    pintarPantalla(p);
    pantalla.classList.add('abierta');
    cerrarMenuMovil();
  }

  function cerrarPantalla() {
    pantalla.classList.remove('abierta');
  }

  function abrirChat(id) {
    cerrarPantalla();
    cerrarBento();
    try {
      actualId = id;
      guardar();
      mostrarConversacion();
      if (typeof window.actualizarModoProyecto === 'function') {
  window.actualizarModoProyecto();
}
    } catch (e) {
      console.error('No se pudo abrir el chat:', e);
    }
  }

  function nuevoChatEnProyecto() {
    const p = proyectoPorId(proyectoAbierto);
    if (!p) return;
    cerrarPantalla();
    cerrarBento();
    if (typeof window.nuevoChatEnProyecto === 'function') {
      window.nuevoChatEnProyecto(p);
    } else {
      console.error('Falta window.nuevoChatEnProyecto en proyectos.js');
    }
  }

  document.getElementById('pb-b-volver').addEventListener('click', cerrarBento);
  document.getElementById('pb-b-nuevo').addEventListener('click', nuevoProyecto);
  document.getElementById('pb-p-volver').addEventListener('click', () => {
    cerrarPantalla();
    abrirBento();
  });
  document.getElementById('pb-p-nuevo').addEventListener('click', nuevoChatEnProyecto);

  // Al crear un proyecto sin primera pregunta, se abre su pantalla
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!(t instanceof Element) || !t.closest('#pro-crear')) return;
    const mensaje = document.getElementById('pro-mensaje');
    if (mensaje && mensaje.value.trim()) return;

    const antes = new Set(leerProyectos().map(p => String(p.id)));
    let intentos = 0;
    const timer = setInterval(() => {
      intentos++;
      const nuevo = leerProyectos().find(p => !antes.has(String(p.id)));
      if (nuevo) {
        clearInterval(timer);
        abrirPantalla(nuevo.id);
      } else if (intentos > 20) {
        clearInterval(timer);
      }
    }, 150);
  }, true);

  // Cada 1.5 s: busca imágenes para proyectos que no tengan y refresca el bento si cambió algo
  function tick() {
    revisarImagenes();
    if (bento.classList.contains('abierta') && firma() !== firmaUltima) {
      pintarBento();
    }
  }
  setInterval(tick, 1500);
  tick();
    window.pbAbrirProyecto = abrirPantalla;
})();
