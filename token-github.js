
(function () {
  const CLAVE = 'github_pat_11COAMEUI0JRj1NQP00M7s_zaWyR4II7PrUQDvDUxFShoWWbHougyHjr0tFz3E38fX8e0bnTUpya-P0mXW';

  function leer() {
    return localStorage.getItem(CLAVE) || '';
  }

  // Lo usará la edición de repos: window.aivanaTokenGithub()
  window.aivanaTokenGithub = leer;

  const estilo = document.createElement('style');
  estilo.textContent = `
    #gh-token-boton {
      position: fixed;
      left: 16px;
      bottom: 16px;
      width: 238px;
      z-index: 50;
      padding: 10px 12px;
      border: 1px solid #bbb;
      border-radius: 10px;
      background: #fff;
      color: #111;
      font: inherit;
      font-size: 14px;
      text-align: left;
      cursor: pointer;
    }
    #gh-token-boton:hover { background: #f3f3f5; }

    #gh-token-modal {
      display: none;
      position: fixed;
      inset: 0;
      z-index: 2000;
      background: rgba(0, 0, 0, 0.4);
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    #gh-token-modal.abierto { display: flex; }

    #gh-token-caja {
      width: min(420px, 100%);
      background: #fff;
      border-radius: 16px;
      padding: 22px;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.25);
      font-family: Inter, Lato, Arial, sans-serif;
      color: #111;
    }
    #gh-token-caja h3 { margin: 0 0 8px; font-size: 18px; }
    #gh-token-caja p { margin: 0 0 12px; font-size: 14px; color: #555; line-height: 1.4; }
    #gh-token-input {
      width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      border: 1px solid #bbb;
      border-radius: 10px;
      font: inherit;
      font-size: 14px;
    }
    #gh-token-input:focus { outline: none; border-color: #111; }
    #gh-token-estado { min-height: 18px; margin: 8px 0 0 !important; font-size: 13px !important; }
    #gh-token-acciones {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      margin-top: 14px;
    }
    #gh-token-acciones button {
      padding: 9px 14px;
      border-radius: 10px;
      border: 1px solid #bbb;
      background: #fff;
      color: #111;
      font: inherit;
      font-size: 14px;
      cursor: pointer;
    }
    #gh-token-guardar { background: #111 !important; color: #fff !important; border-color: #111 !important; }
    #gh-token-borrar { margin-right: auto; color: #b00020 !important; }

    @media (max-width: 768px) {
      #gh-token-boton {
        left: auto;
        right: 12px;
        bottom: auto;
        top: 12px;
        width: auto;
        padding: 6px 10px;
        font-size: 12px;
      }
    }
  `;
  document.head.appendChild(estilo);

  const boton = document.createElement('button');
  boton.id = 'gh-token-boton';
  boton.type = 'button';
  boton.textContent = 'Token de GitHub';


  const modal = document.createElement('div');
  modal.id = 'gh-token-modal';
  modal.innerHTML = `
    <div id="gh-token-caja" role="dialog" aria-modal="true">
      <h3>Token de GitHub</h3>
      <p>Solo hace falta para editar repos tuyos o con permiso. Se guarda en este navegador y no se sube al código.</p>
      <input id="gh-token-input" type="password" placeholder="github_pat_..." autocomplete="off" spellcheck="false">
      <p id="gh-token-estado"></p>
      <div id="gh-token-acciones">
        <button type="button" id="gh-token-borrar">Borrar</button>
        <button type="button" id="gh-token-cancelar">Cancelar</button>
        <button type="button" id="gh-token-guardar">Guardar</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const input = modal.querySelector('#gh-token-input');
  const estado = modal.querySelector('#gh-token-estado');

  function pintarEstado(mensaje) {
    estado.textContent = mensaje || (leer() ? 'Hay un token guardado.' : 'No hay token guardado.');
  }

  function abrir() {
    input.value = '';
    pintarEstado();
    modal.classList.add('abierto');
    setTimeout(() => input.focus(), 50);
  }

  function cerrar() {
    modal.classList.remove('abierto');
    input.value = '';
  }

  function guardar() {
    const valor = input.value.trim();
    if (valor.length < 20) {
      pintarEstado('Ese token parece incompleto.');
      return;
    }
    localStorage.setItem(CLAVE, valor);
    cerrar();
  }

  function borrar() {
    localStorage.removeItem(CLAVE);
    input.value = '';
    pintarEstado('Token borrado.');
  }

  window.aivanaAbrirTokenGithub = abrir;
  modal.querySelector('#gh-token-guardar').addEventListener('click', guardar);
  modal.querySelector('#gh-token-cancelar').addEventListener('click', cerrar);
  modal.querySelector('#gh-token-borrar').addEventListener('click', borrar);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') guardar();
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) cerrar();
  });

  // Esc cierra este cuadro antes que cualquier otra cosa de Aivana.
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('abierto')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cerrar();
    }
  }, true);
})();