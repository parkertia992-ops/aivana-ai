(function () {
  const URL_PUENTE = 'http://127.0.0.1:8766/computer';

  window.aivanaComputerUse = async function (orden) {
    let r;
    try {
      r = await fetch(URL_PUENTE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orden: orden })
      });
    } catch (e) {
      throw new Error('No se pudo conectar con computer_use.py. ¿Está corriendo en la PC?');
    }
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || 'El agente de PC no respondió.');
    return d.resultado;
  };
})();