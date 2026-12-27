(function () {
  const ICONO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8E8E93" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2.5"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line><line x1="9" y1="7.5" x2="15" y2="7.5"></line><line x1="9" y1="10" x2="15" y2="10"></line><line x1="9" y1="12.5" x2="15" y2="12.5"></line></svg>';

  const EJEMPLOS = [
    'Abre YouTube y busca espresso Sabrina Carpenter',
    'Abre Wikipedia y busca la historia de Python',
    'Abre Google y busca el clima en Puebla',
    'Abre GitHub y entra a tu repositorio',
    'Abre Mercado Libre y busca audífonos'
  ];

  const ESTADOS = { pendiente: 'Pendiente', ejecutando: 'Ejecutando…', hecho: 'Hecho', error: 'Error' };
  const MAX_PASOS = 20;

  let cola = [];
  let abierto = false;
  let ocupado = false;

  const st = document.createElement('style');
  st.textContent = `
    #abrir-use-computer{display:flex;align-items:center;gap:10px;cursor:pointer}
    #abrir-use-computer svg{flex-shrink:0}
    #uc-fondo{position:fixed;inset:0;background:rgba(0,0,0,.35);display:none;align-items:center;justify-content:center;z-index:10000;padding:16px;box-sizing:border-box}
    #uc-fondo.uc-on{display:flex}
    #uc-caja{background:#fff;color:#111;width:min(560px,100%);max-height:86vh;overflow-y:auto;border-radius:18px;padding:20px;box-sizing:border-box;font-family:Inter,Lato,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.2)}
    #uc-caja::-webkit-scrollbar{width:6px}
    #uc-caja::-webkit-scrollbar-thumb{background:rgba(60,60,67,.3);border-radius:999px}
    .uc-cabecera{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
    .uc-cabecera h3{margin:0;font-size:20px;font-weight:700}
    .uc-x{background:none;border:none;font-size:26px;line-height:1;cursor:pointer;color:#111;padding:0 4px}
    .uc-intro{margin:0 0 14px;font-size:14px;color:#555;line-height:1.4}
    #uc-caja h4{margin:14px 0 8px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#8e8e93}
    .uc-ejemplos{display:flex;flex-direction:column;gap:6px}
    .uc-ejemplos button{text-align:left;background:#fff;border:1px solid #111;border-radius:10px;padding:8px 10px;font-size:14px;cursor:pointer;color:#111}
    .uc-ejemplos button:hover{background:#111;color:#fff}
    .uc-form{display:flex;gap:8px;margin-top:8px}
    #uc-input{flex:1;min-width:0;border:2px solid #111;border-radius:10px;padding:9px 12px;font-size:15px;outline:none;color:#111}
    .uc-btn{border:1px solid #111;background:#fff;color:#111;border-radius:10px;padding:9px 14px;font-size:14px;cursor:pointer}
    .uc-btn.uc-pri{background:#111;color:#fff}
    .uc-btn:disabled{opacity:.4;cursor:default}
    #uc-lista{margin:0;padding-left:22px;display:flex;flex-direction:column;gap:10px}
    .uc-paso{font-size:14px}
    .uc-texto{display:block;word-break:break-word}
    .uc-estado{display:block;font-size:12px;color:#8e8e93}
    .uc-paso.uc-hecho .uc-estado{color:#111}
    .uc-paso.uc-error .uc-estado{color:#111;font-weight:700}
    .uc-detalle{display:block;font-size:12px;color:#555}
    .uc-quitar{margin-top:4px;background:none;border:none;padding:0;font-size:12px;color:#111;text-decoration:underline;cursor:pointer}
    .uc-vacio{font-size:14px;color:#8e8e93;margin:6px 0}
    .uc-pie{display:flex;justify-content:space-between;gap:8px;margin-top:16px}
  `;
  document.head.appendChild(st);

  const fondo = document.createElement('div');
  fondo.id = 'uc-fondo';
  const caja = document.createElement('div');
  caja.id = 'uc-caja';
  fondo.appendChild(caja);
  document.body.appendChild(fondo);

  const cabecera = document.createElement('div');
  cabecera.className = 'uc-cabecera';
  const titulo = document.createElement('h3');
  titulo.textContent = 'Use computer';
  const btnCerrar = document.createElement('button');
  btnCerrar.className = 'uc-x';
  btnCerrar.textContent = '×';
  btnCerrar.title = 'Cerrar';
  cabecera.append(titulo, btnCerrar);

  const intro = document.createElement('p');
  intro.className = 'uc-intro';
  intro.textContent = 'Escribe una orden o elige una de la lista. Los pasos se ejecutan uno por uno, en el orden en que aparecen. Solo sitios permitidos y con límite de pasos.';

  const hEjemplos = document.createElement('h4');
  hEjemplos.textContent = 'Órdenes de ejemplo';
  const divEjemplos = document.createElement('div');
  divEjemplos.className = 'uc-ejemplos';
  EJEMPLOS.forEach(t => {
    const b = document.createElement('button');
    b.textContent = t;
    b.addEventListener('click', () => agregar(t));
    divEjemplos.appendChild(b);
  });

  const form = document.createElement('form');
  form.className = 'uc-form';
  const input = document.createElement('input');
  input.id = 'uc-input';
  input.type = 'text';
  input.placeholder = 'Escribe una orden…';
  input.autocomplete = 'off';
  const btnAgregar = document.createElement('button');
  btnAgregar.type = 'submit';
  btnAgregar.className = 'uc-btn';
  btnAgregar.textContent = 'Agregar';
  form.append(input, btnAgregar);
  form.addEventListener('submit', e => {
    e.preventDefault();
    agregar(input.value);
    input.value = '';
    input.focus();
  });

  const hPasos = document.createElement('h4');
  hPasos.textContent = 'Pasos';
  const vacio = document.createElement('p');
  vacio.className = 'uc-vacio';
  vacio.textContent = 'Todavía no hay pasos.';
  const lista = document.createElement('ol');
  lista.id = 'uc-lista';

  const pie = document.createElement('div');
  pie.className = 'uc-pie';
  const btnLimpiar = document.createElement('button');
  btnLimpiar.className = 'uc-btn';
  btnLimpiar.textContent = 'Limpiar';
  const btnSiguiente = document.createElement('button');
  btnSiguiente.className = 'uc-btn uc-pri';
  btnSiguiente.textContent = 'Siguiente paso';
  pie.append(btnLimpiar, btnSiguiente);

  caja.append(cabecera, intro, hEjemplos, divEjemplos, form, hPasos, vacio, lista, pie);

  function render() {
    lista.innerHTML = '';
    vacio.style.display = cola.length ? 'none' : 'block';
    cola.forEach((p, i) => {
      const li = document.createElement('li');
      li.className = 'uc-paso uc-' + p.estado;

      const texto = document.createElement('span');
      texto.className = 'uc-texto';
      texto.textContent = p.texto;
      const estado = document.createElement('span');
      estado.className = 'uc-estado';
      estado.textContent = ESTADOS[p.estado];
      li.append(texto, estado);

      if (p.detalle) {
        const det = document.createElement('span');
        det.className = 'uc-detalle';
        det.textContent = p.detalle;
        li.appendChild(det);
      }

      if (p.estado === 'pendiente') {
        const q = document.createElement('button');
        q.className = 'uc-quitar';
        q.textContent = 'Quitar';
        q.addEventListener('click', () => {
          cola.splice(i, 1);
          render();
        });
        li.appendChild(q);
      }

      lista.appendChild(li);
    });
    btnSiguiente.disabled = ocupado || !cola.some(p => p.estado === 'pendiente');
    btnLimpiar.disabled = ocupado;
  }

  function agregar(t) {
    const texto = String(t || '').trim();
    if (!texto) return;
    if (cola.length >= MAX_PASOS) return;
    cola.push({ texto, estado: 'pendiente', detalle: '' });
    render();
  }

  async function ejecutarSiguiente() {
    if (ocupado) return;
    const paso = cola.find(p => p.estado === 'pendiente');
    if (!paso) return;

    if (typeof window.aivanaComputerUse !== 'function') {
      paso.estado = 'error';
      paso.detalle = 'Todavía no está conectado a computer use de gpt-6-luna.';
      render();
      return;
    }

    ocupado = true;
    paso.estado = 'ejecutando';
    paso.detalle = '';
    render();
    try {
      await window.aivanaComputerUse(paso.texto);
      paso.estado = 'hecho';
    } catch (e) {
      paso.estado = 'error';
      paso.detalle = (e && e.message) || 'El paso falló.';
    }
    ocupado = false;
    render();
  }

  function abrir() {
    abierto = true;
    fondo.classList.add('uc-on');
  }

  function cerrar() {
    abierto = false;
    fondo.classList.remove('uc-on');
  }

  btnCerrar.addEventListener('click', cerrar);
  fondo.addEventListener('click', e => { if (e.target === fondo) cerrar(); });
  btnLimpiar.addEventListener('click', () => {
    if (ocupado) return;
    cola = [];
    render();
  });
  btnSiguiente.addEventListener('click', ejecutarSiguiente);

  window.addEventListener('keydown', e => {
    if (abierto && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cerrar();
    }
  }, true);

  const ref = document.getElementById('boton-proyectos') || document.getElementById('abrir-biblioteca');
  const boton = document.createElement('div');
  boton.id = 'abrir-use-computer';
  boton.className = ref ? ref.className : '';
  boton.innerHTML = ICONO + '<span>Use computer</span>';
  boton.addEventListener('click', abrir);
  if (ref) {
    ref.parentNode.insertBefore(boton, ref.nextSibling);
  } else {
    const barra = document.querySelector('aside.barra');
    if (barra) barra.appendChild(boton);
  }

  render();
})();