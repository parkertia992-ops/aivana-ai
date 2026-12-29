(function () {
   const URL_CHAT = '/.netlify/functions/chat';
  const MODELO_CHAT = 'openai/gpt-oss-120b';
  const NOMBRE_BUSCAR = 'buscar_web';
  const MAX_VUELTAS = 5;

  const K = {
    notas: 'aivana_notas',
    tareas: 'aivana_tareas',
    eventos: 'aivana_eventos',
    memoria: 'aivana_memoria'
  };
  const MAX_NOTAS = 300;
  const MAX_TAREAS = 300;
  const MAX_EVENTOS = 300;
  const MAX_MEMORIA = 200;

  // ---------- Utilidades ----------

  function leer(clave, defecto) {
    try {
      const v = JSON.parse(localStorage.getItem(clave));
      return v === null || v === undefined ? defecto : v;
    } catch (e) {
      return defecto;
    }
  }

  function guardar(clave, valor) {
    localStorage.setItem(clave, JSON.stringify(valor));
  }

  function sinAcentos(t) {
    return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function texto(a, clave, max) {
    const v = String(a[clave] ?? '').trim();
    if (!v) throw new Error('Falta el dato "' + clave + '".');
    return v.slice(0, max || 1000);
  }

  function numero(a, clave) {
    const v = a[clave];
    const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v);
    if (!Number.isFinite(n)) throw new Error('"' + clave + '" debe ser un número.');
    return n;
  }

  function indice(a, lista) {
    const n = Math.trunc(numero(a, 'numero'));
    if (n < 1 || n > lista.length) {
      throw new Error('No existe el número ' + n + '. Hay ' + lista.length + ' en total.');
    }
    return n - 1;
  }

  function aISO(d) {
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  function fechaValida(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }

  function aFechaUTC(s) {
    if (!fechaValida(s)) throw new Error('La fecha "' + s + '" no es válida. Usa el formato AAAA-MM-DD.');
    const [y, m, d] = String(s).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }

  // Número aleatorio de 0 a n-1 sin sesgo, con crypto
  function azar(n) {
    const r = new Uint32Array(1);
    const limite = Math.floor(0x100000000 / n) * n;
    do {
      crypto.getRandomValues(r);
    } while (r[0] >= limite);
    return r[0] % n;
  }

  function herramienta(nombre, descripcion, propiedades, requeridas, ejecutar) {
    return {
      nombre: nombre,
      descripcion: descripcion,
      parametros: { type: 'object', properties: propiedades, required: requeridas },
      ejecutar: ejecutar
    };
  }
  const S = d => ({ type: 'string', description: d });
  const N = d => ({ type: 'number', description: d });
  const B = d => ({ type: 'boolean', description: d });
  const E = (d, valores) => ({ type: 'string', description: d, enum: valores });

  // ---------- Calculadora segura (sin eval) ----------

  const FUNCIONES_MAT = {
    sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan,
    log: Math.log10, ln: Math.log, exp: Math.exp, floor: Math.floor, ceil: Math.ceil,
    round: Math.round, min: Math.min, max: Math.max
  };
  const CONSTANTES_MAT = { pi: Math.PI, e: Math.E };

  function calcular(expresion) {
    const s = String(expresion).replace(/\s+/g, '').replace(/\*\*/g, '^')
      .replace(/×/g, '*').replace(/÷/g, '/');
    if (!s) throw new Error('La expresión está vacía.');
    const tokens = s.match(/\d+(\.\d+)?|[a-z]+|[-+*/%^(),]/gi);
    if (!tokens || tokens.join('') !== s) throw new Error('La expresión tiene caracteres no válidos.');

    let i = 0;
    const mira = () => tokens[i];
    const toma = () => tokens[i++];

    function expr() {
      let v = termino();
      while (mira() === '+' || mira() === '-') {
        const op = toma();
        const r = termino();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    function termino() {
      let v = factor();
      while (mira() === '*' || mira() === '/' || mira() === '%') {
        const op = toma();
        const r = factor();
        v = op === '*' ? v * r : op === '/' ? v / r : v % r;
      }
      return v;
    }
    function factor() {
      if (mira() === '-') { toma(); return -factor(); }
      if (mira() === '+') { toma(); return factor(); }
      return potencia();
    }
    function potencia() {
      const base = primario();
      if (mira() === '^') { toma(); return Math.pow(base, factor()); }
      return base;
    }
    function primario() {
      const t = toma();
      if (t === undefined) throw new Error('La expresión está incompleta.');
      if (/^\d/.test(t)) return Number(t);
      if (t === '(') {
        const v = expr();
        if (toma() !== ')') throw new Error('Falta cerrar un paréntesis.');
        return v;
      }
      if (/^[a-z]+$/i.test(t)) {
        const nombre = t.toLowerCase();
        if (mira() === '(') {
          toma();
          const args = [];
          if (mira() !== ')') {
            args.push(expr());
            while (mira() === ',') { toma(); args.push(expr()); }
          }
          if (toma() !== ')') throw new Error('Falta cerrar un paréntesis en ' + nombre + '.');
          if (!Object.prototype.hasOwnProperty.call(FUNCIONES_MAT, nombre)) {
            throw new Error('No conozco la función "' + nombre + '".');
          }
          return FUNCIONES_MAT[nombre](...args);
        }
        if (Object.prototype.hasOwnProperty.call(CONSTANTES_MAT, nombre)) return CONSTANTES_MAT[nombre];
        throw new Error('No conozco "' + t + '".');
      }
      throw new Error('Hay un símbolo mal puesto cerca de "' + t + '".');
    }

    const v = expr();
    if (i < tokens.length) throw new Error('Sobra algo al final: "' + tokens[i] + '".');
    if (!Number.isFinite(v)) throw new Error('El resultado no es un número válido (¿división entre cero?).');
    return Number(v.toPrecision(12));
  }

  // ---------- Conversión de unidades ----------

  const GRUPOS_UNIDADES = {
    longitud: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 },
    masa: { kg: 1, g: 0.001, mg: 0.000001, lb: 0.45359237, oz: 0.028349523125, t: 1000 },
    volumen: { l: 1, ml: 0.001, m3: 1000, gal: 3.785411784, floz: 0.0295735295625 },
    datos: { b: 1, kb: 1024, mb: 1048576, gb: 1073741824, tb: 1099511627776 },
    temperatura: { c: true, f: true, k: true }
  };

  const ALIAS_UNIDADES = {
    metro: 'm', metros: 'm', kilometro: 'km', kilometros: 'km', centimetro: 'cm', centimetros: 'cm',
    milimetro: 'mm', milimetros: 'mm', milla: 'mi', millas: 'mi', pulgada: 'in', pulgadas: 'in',
    pie: 'ft', pies: 'ft', yarda: 'yd', yardas: 'yd',
    kilogramo: 'kg', kilogramos: 'kg', gramo: 'g', gramos: 'g', libra: 'lb', libras: 'lb',
    onza: 'oz', onzas: 'oz', tonelada: 't', toneladas: 't',
    litro: 'l', litros: 'l', mililitro: 'ml', mililitros: 'ml', galon: 'gal', galones: 'gal',
    celsius: 'c', centigrados: 'c', fahrenheit: 'f', kelvin: 'k',
    byte: 'b', bytes: 'b', kilobyte: 'kb', kilobytes: 'kb', megabyte: 'mb', megabytes: 'mb',
    gigabyte: 'gb', gigabytes: 'gb', terabyte: 'tb', terabytes: 'tb'
  };

  function buscarUnidad(nombre) {
    const n = sinAcentos(nombre).trim();
    const codigo = ALIAS_UNIDADES[n] || n;
    for (const grupo of Object.keys(GRUPOS_UNIDADES)) {
      if (Object.prototype.hasOwnProperty.call(GRUPOS_UNIDADES[grupo], codigo)) {
        return { grupo: grupo, codigo: codigo };
      }
    }
    throw new Error('No conozco la unidad "' + nombre + '".');
  }

  function aCelsius(v, u) {
    if (u === 'c') return v;
    if (u === 'f') return (v - 32) * 5 / 9;
    return v - 273.15;
  }

  function deCelsius(v, u) {
    if (u === 'c') return v;
    if (u === 'f') return v * 9 / 5 + 32;
    return v + 273.15;
  }

  function convertirUnidades(valor, desde, hacia) {
    const o = buscarUnidad(desde);
    const d = buscarUnidad(hacia);
    if (o.grupo !== d.grupo) {
      throw new Error('No se puede convertir ' + desde + ' a ' + hacia + ' porque son de tipos distintos.');
    }
    if (o.grupo === 'temperatura') return deCelsius(aCelsius(valor, o.codigo), d.codigo);
    const enBase = valor * GRUPOS_UNIDADES[o.grupo][o.codigo];
    return enBase / GRUPOS_UNIDADES[d.grupo][d.codigo];
  }

  // ---------- Estadística ----------

  function estadisticas(entrada) {
    const nums = String(entrada).split(/[\s,;]+/).filter(Boolean).map(Number);
    if (!nums.length) throw new Error('No encontré números.');
    if (nums.some(n => !Number.isFinite(n))) throw new Error('Hay valores que no son números.');
    if (nums.length > 1000) throw new Error('El máximo es 1000 números.');
    const n = nums.length;
    const suma = nums.reduce((x, y) => x + y, 0);
    const media = suma / n;
    const orden = [...nums].sort((x, y) => x - y);
    const mediana = n % 2 ? orden[(n - 1) / 2] : (orden[n / 2 - 1] + orden[n / 2]) / 2;
    const varianza = nums.reduce((x, y) => x + (y - media) ** 2, 0) / n;
    const r = v => Number(v.toPrecision(8));
    return [
      'Cantidad: ' + n,
      'Suma: ' + r(suma),
      'Media: ' + r(media),
      'Mediana: ' + r(mediana),
      'Mínimo: ' + orden[0],
      'Máximo: ' + orden[n - 1],
      'Desviación estándar: ' + r(Math.sqrt(varianza))
    ].join('\n');
  }

  // ---------- Texto ----------

  function contarTexto(t) {
    const palabras = t.split(/\s+/).filter(Boolean).length;
    const caracteres = [...t].length;
    const sinEspacios = t.replace(/\s/g, '').length;
    const lineas = t.split('\n').length;
    const parrafos = t.split(/\n\s*\n/).filter(p => p.trim()).length;
    const oraciones = (t.match(/[.!?…]+(\s|$)/g) || []).length;
    const minutos = palabras / 200;
    return [
      'Palabras: ' + palabras,
      'Caracteres (con espacios): ' + caracteres,
      'Caracteres (sin espacios): ' + sinEspacios,
      'Oraciones aprox.: ' + oraciones,
      'Párrafos: ' + parrafos,
      'Líneas: ' + lineas,
      'Lectura aprox.: ' + (minutos < 1 ? 'menos de 1 minuto' : Math.round(minutos) + ' min')
    ].join('\n');
  }

  function transformar(t, modo) {
    switch (modo) {
      case 'mayusculas': return t.toUpperCase();
      case 'minusculas': return t.toLowerCase();
      case 'titulo': return t.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, s, l) => s + l.toUpperCase());
      case 'oracion': return t.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (m, s, l) => s + l.toUpperCase());
      case 'sin_acentos': return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      case 'limpiar_espacios': return t.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      case 'invertir': return [...t].reverse().join('');
      default: throw new Error('Modo no válido: ' + modo);
    }
  }

  // ---------- Definiciones de plugins ----------

  const PLUGINS = [

    {
      nombre: 'Notas',
      herramientas: [
        herramienta('guardar_nota',
          'Guarda una nota del usuario. Úsala cuando pida guardar, anotar o apuntar algo.',
          { texto: S('Contenido de la nota') }, ['texto'],
          a => {
            const l = leer(K.notas, []);
            if (l.length >= MAX_NOTAS) throw new Error('Ya hay ' + MAX_NOTAS + ' notas. Hay que borrar alguna.');
            l.push({ texto: texto(a, 'texto', 1000), fecha: new Date().toISOString() });
            guardar(K.notas, l);
            return 'Nota guardada. Total de notas: ' + l.length + '.';
          }),
        herramienta('leer_notas',
          'Muestra todas las notas guardadas. Úsala cuando pregunte qué notas tiene.',
          {}, [],
          () => {
            const l = leer(K.notas, []);
            if (!l.length) return 'No hay notas guardadas.';
            return l.map((n, i) => (i + 1) + '. ' + n.texto + ' (' + String(n.fecha || '').slice(0, 10) + ')').join('\n');
          }),
        herramienta('buscar_notas',
          'Busca notas que contengan una palabra o frase.',
          { consulta: S('Palabra o frase a buscar') }, ['consulta'],
          a => {
            const q = sinAcentos(texto(a, 'consulta', 200));
            const hits = leer(K.notas, []).map((n, i) => ({ n: n, i: i }))
              .filter(x => sinAcentos(x.n.texto).includes(q));
            if (!hits.length) return 'No encontré notas con "' + q + '".';
            return hits.map(x => (x.i + 1) + '. ' + x.n.texto).join('\n');
          }),
        herramienta('borrar_nota',
          'Borra una nota por su número. Antes usa leer_notas para saber el número.',
          { numero: N('Número de la nota') }, ['numero'],
          a => {
            const l = leer(K.notas, []);
            const [b] = l.splice(indice(a, l), 1);
            guardar(K.notas, l);
            return 'Nota borrada: "' + b.texto + '".';
          })
      ]
    },

    {
      nombre: 'Tareas',
      herramientas: [
        herramienta('agregar_tarea',
          'Agrega una tarea pendiente a la lista del usuario.',
          { texto: S('Descripción de la tarea') }, ['texto'],
          a => {
            const l = leer(K.tareas, []);
            if (l.length >= MAX_TAREAS) throw new Error('La lista ya tiene ' + MAX_TAREAS + ' tareas.');
            l.push({ texto: texto(a, 'texto', 300), hecha: false, creada: new Date().toISOString() });
            guardar(K.tareas, l);
            return 'Tarea agregada. Pendientes: ' + l.filter(t => !t.hecha).length + '.';
          }),
        herramienta('listar_tareas',
          'Muestra las tareas. Puede filtrar por pendientes, hechas o todas.',
          { estado: E('Qué tareas mostrar', ['pendientes', 'hechas', 'todas']) }, [],
          a => {
            const estado = a.estado || 'todas';
            const l = leer(K.tareas, []);
            const filas = l.map((t, i) => ({ t: t, n: i + 1 }))
              .filter(x => estado === 'todas' || (estado === 'hechas') === x.t.hecha);
            if (!filas.length) return 'No hay tareas ' + (estado === 'todas' ? '' : estado + ' ') + 'para mostrar.';
            return filas.map(x => x.n + '. [' + (x.t.hecha ? 'x' : ' ') + '] ' + x.t.texto).join('\n');
          }),
        herramienta('completar_tarea',
          'Marca una tarea como hecha por su número. Antes usa listar_tareas.',
          { numero: N('Número de la tarea') }, ['numero'],
          a => {
            const l = leer(K.tareas, []);
            const t = l[indice(a, l)];
            t.hecha = true;
            guardar(K.tareas, l);
            return 'Tarea completada: "' + t.texto + '".';
          }),
        herramienta('borrar_tarea',
          'Borra una tarea por su número. Antes usa listar_tareas.',
          { numero: N('Número de la tarea') }, ['numero'],
          a => {
            const l = leer(K.tareas, []);
            const [t] = l.splice(indice(a, l), 1);
            guardar(K.tareas, l);
            return 'Tarea borrada: "' + t.texto + '".';
          })
      ]
    },

    {
      nombre: 'Calendario',
      herramientas: [
        herramienta('guardar_evento',
          'Guarda un evento en el calendario del usuario. La fecha va en formato AAAA-MM-DD y la hora en HH:MM (24 horas).',
          { titulo: S('Título del evento'), fecha: S('Fecha AAAA-MM-DD'), hora: S('Hora HH:MM (opcional)') },
          ['titulo', 'fecha'],
          a => {
            const titulo = texto(a, 'titulo', 200);
            const fecha = texto(a, 'fecha', 10);
            if (!fechaValida(fecha)) throw new Error('La fecha debe tener formato AAAA-MM-DD.');
            const hora = a.hora ? String(a.hora).trim() : '';
            if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new Error('La hora debe tener formato HH:MM.');
            const l = leer(K.eventos, []);
            if (l.length >= MAX_EVENTOS) throw new Error('El calendario ya tiene ' + MAX_EVENTOS + ' eventos.');
            l.push({ titulo: titulo, fecha: fecha, hora: hora });
            guardar(K.eventos, l);
            return 'Evento guardado: ' + titulo + ' el ' + fecha + (hora ? ' a las ' + hora : '') + '.';
          }),
        herramienta('listar_eventos',
          'Muestra los eventos de los próximos días, desde hoy.',
          { dias: N('Cuántos días hacia adelante (1 a 365). Por defecto 7') }, [],
          a => {
            const dias = a.dias === undefined ? 7 : Math.trunc(numero(a, 'dias'));
            if (dias < 1 || dias > 365) throw new Error('Los días deben estar entre 1 y 365.');
            const hoy = aISO(new Date());
            const limite = aISO(new Date(Date.now() + dias * 86400000));
            const lista = leer(K.eventos, [])
              .filter(e => e.fecha >= hoy && e.fecha <= limite)
              .sort((x, y) => (x.fecha + (x.hora || '')).localeCompare(y.fecha + (y.hora || '')));
            if (!lista.length) return 'No hay eventos en los próximos ' + dias + ' días.';
            return lista.map(e => e.fecha + (e.hora ? ' ' + e.hora : '') + ' · ' + e.titulo).join('\n');
          }),
        herramienta('borrar_evento',
          'Borra el primer evento cuyo título coincida con el texto dado.',
          { titulo: S('Parte del título del evento') }, ['titulo'],
          a => {
            const q = sinAcentos(texto(a, 'titulo', 200));
            const l = leer(K.eventos, []);
            const i = l.findIndex(e => sinAcentos(e.titulo).includes(q));
            if (i < 0) return 'No encontré un evento con "' + q + '".';
            const [b] = l.splice(i, 1);
            guardar(K.eventos, l);
            return 'Evento borrado: ' + b.titulo + ' (' + b.fecha + ').';
          })
      ]
    },

    {
      nombre: 'Fecha y hora',
      herramientas: [
        herramienta('fecha_hora_actual',
          'Dice la fecha y hora actuales. Úsala antes de cualquier cálculo que dependa de hoy. Puede usar otra zona horaria con nombre IANA, por ejemplo America/Mexico_City o Europe/Madrid.',
          { zona: S('Zona horaria IANA (opcional)') }, [],
          a => {
            const zona = a.zona ? String(a.zona).trim() : undefined;
            let fmt;
            try {
              fmt = new Intl.DateTimeFormat('es-MX', { timeZone: zona, dateStyle: 'full', timeStyle: 'medium' });
            } catch (e) {
              throw new Error('Zona horaria no válida: ' + zona);
            }
            return fmt.format(new Date()) + (zona ? ' (' + zona + ')' : '');
          }),
        herramienta('dias_entre_fechas',
          'Calcula cuántos días hay entre dos fechas. Las fechas van en formato AAAA-MM-DD.',
          { desde: S('Fecha inicial AAAA-MM-DD'), hasta: S('Fecha final AAAA-MM-DD') }, ['desde', 'hasta'],
          a => {
            const d1 = aFechaUTC(texto(a, 'desde', 10));
            const d2 = aFechaUTC(texto(a, 'hasta', 10));
            const dias = Math.round((d2 - d1) / 86400000);
            if (!dias) return 'Es el mismo día.';
            const n = Math.abs(dias);
            return n + (n === 1 ? ' día' : ' días') + (dias > 0 ? ' después' : ' antes') +
              ' (de ' + a.desde + ' a ' + a.hasta + ').';
          }),
        herramienta('sumar_dias',
          'Suma o resta días a una fecha y dice qué día de la semana cae. Formato AAAA-MM-DD.',
          { fecha: S('Fecha base AAAA-MM-DD'), dias: N('Días a sumar (negativo para restar)') }, ['fecha', 'dias'],
          a => {
            const base = aFechaUTC(texto(a, 'fecha', 10));
            const dias = Math.trunc(numero(a, 'dias'));
            if (Math.abs(dias) > 36500) throw new Error('El máximo es 36500 días.');
            const d = new Date(base + dias * 86400000);
            const legible = d.toLocaleDateString('es-MX', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
            });
            return legible + ' (' + d.toISOString().slice(0, 10) + ')';
          })
      ]
    },

    {
      nombre: 'Matemáticas',
      herramientas: [
        herramienta('calcular',
          'Calcula una expresión matemática. Acepta + - * / % ^, paréntesis, y funciones sqrt, abs, sin, cos, tan, log, ln, exp, floor, ceil, round, min, max. Constantes pi y e. Ejemplo: (2+3)^2*sqrt(16).',
          { expresion: S('Expresión a calcular') }, ['expresion'],
          a => 'Resultado: ' + calcular(texto(a, 'expresion', 300))),
        herramienta('convertir_unidades',
          'Convierte una cantidad entre unidades. Sirve para longitud, masa, volumen, temperatura y datos (bytes, KB, MB, GB, TB). Ejemplo: 5 millas a kilómetros.',
          { valor: N('Cantidad a convertir'), desde: S('Unidad de origen'), hacia: S('Unidad de destino') },
          ['valor', 'desde', 'hacia'],
          a => {
            const v = numero(a, 'valor');
            const res = convertirUnidades(v, texto(a, 'desde', 30), texto(a, 'hacia', 30));
            return v + ' ' + a.desde + ' = ' + Number(res.toPrecision(10)) + ' ' + a.hacia;
          }),
        herramienta('estadisticas',
          'Calcula suma, media, mediana, mínimo, máximo y desviación estándar de una lista de números separados por comas o espacios.',
          { numeros: S('Lista de números, por ejemplo 4, 8, 15, 16, 23') }, ['numeros'],
          a => estadisticas(texto(a, 'numeros', 10000)))
      ]
    },

    {
      nombre: 'Texto',
      herramientas: [
        herramienta('contar_texto',
          'Cuenta palabras, caracteres, oraciones, párrafos y calcula el tiempo de lectura de un texto.',
          { texto: S('Texto a contar') }, ['texto'],
          a => contarTexto(texto(a, 'texto', 20000))),
        herramienta('transformar_texto',
          'Cambia un texto: mayusculas, minusculas, titulo, oracion, sin_acentos, limpiar_espacios o invertir.',
          {
            texto: S('Texto a transformar'),
            modo: E('Tipo de cambio', ['mayusculas', 'minusculas', 'titulo', 'oracion', 'sin_acentos', 'limpiar_espacios', 'invertir'])
          },
          ['texto', 'modo'],
          a => transformar(texto(a, 'texto', 20000), a.modo)),
        herramienta('base64_texto',
          'Codifica un texto a Base64 o lo decodifica desde Base64.',
          {
            texto: S('Texto a codificar o decodificar'),
            accion: E('Qué hacer', ['codificar', 'decodificar'])
          },
          ['texto', 'accion'],
          a => {
            const t = texto(a, 'texto', 20000);
            if (a.accion === 'decodificar') {
              try {
                const bytes = Uint8Array.from(atob(t), c => c.charCodeAt(0));
                return new TextDecoder().decode(bytes);
              } catch (e) {
                throw new Error('Ese texto no es Base64 válido.');
              }
            }
            const bytes = new TextEncoder().encode(t);
            let bin = '';
            bytes.forEach(b => { bin += String.fromCharCode(b); });
            return btoa(bin);
          }),
        herramienta('hash_texto',
          'Calcula el hash SHA-256 de un texto (huella digital para verificar que no cambió).',
          { texto: S('Texto a procesar') }, ['texto'],
          async a => {
            const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto(a, 'texto', 20000)));
            return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
          }),
        herramienta('formatear_json',
          'Revisa si un JSON es válido y lo devuelve bien sangrado. Si tiene errores, dice dónde está el problema.',
          { texto: S('JSON a revisar') }, ['texto'],
          a => {
            const t = texto(a, 'texto', 20000);
            try {
              return JSON.stringify(JSON.parse(t), null, 2);
            } catch (e) {
              throw new Error('El JSON no es válido: ' + e.message);
            }
          })
      ]
    },

    {
      nombre: 'Generadores',
      herramientas: [
        herramienta('generar_contrasena',
          'Genera una contraseña segura. Longitud de 8 a 64 caracteres.',
          { longitud: N('Cantidad de caracteres. Por defecto 16'), simbolos: B('Incluir símbolos. Por defecto sí') }, [],
          a => {
            const len = Math.min(Math.max(Math.trunc(Number(a.longitud) || 16), 8), 64);
            const simbolos = String(a.simbolos) !== 'false';
            const chars = 'abcdefghijkmnopqrstuvwxyz' + 'ABCDEFGHJKLMNPQRSTUVWXYZ' + '23456789' +
              (simbolos ? '!@#$%&*+-=?' : '');
            let out = '';
            for (let i = 0; i < len; i++) out += chars[azar(chars.length)];
            return out;
          }),
        herramienta('generar_uuid',
          'Genera un identificador único (UUID v4).',
          {}, [],
          () => crypto.randomUUID()),
        herramienta('lanzar_dados',
          'Lanza uno o varios dados y dice los resultados y el total.',
          { caras: N('Caras del dado, de 2 a 1000. Por defecto 6'), cantidad: N('Cuántos dados, de 1 a 50. Por defecto 1') },
          [],
          a => {
            const caras = a.caras === undefined ? 6 : Math.trunc(numero(a, 'caras'));
            const cantidad = a.cantidad === undefined ? 1 : Math.trunc(numero(a, 'cantidad'));
            if (caras < 2 || caras > 1000) throw new Error('Las caras deben estar entre 2 y 1000.');
            if (cantidad < 1 || cantidad > 50) throw new Error('Puedes lanzar de 1 a 50 dados.');
            const res = Array.from({ length: cantidad }, () => azar(caras) + 1);
            const total = res.reduce((x, y) => x + y, 0);
            return 'Resultados: ' + res.join(', ') + '. Total: ' + total + '.';
          }),
        herramienta('elegir_al_azar',
          'Elige una opción al azar de una lista separada por comas.',
          { opciones: S('Opciones separadas por comas, por ejemplo pizza, tacos, sushi') }, ['opciones'],
          a => {
            const ops = texto(a, 'opciones', 2000).split(',').map(s => s.trim()).filter(Boolean);
            if (ops.length < 2) throw new Error('Escribe al menos dos opciones separadas por comas.');
            return 'Elegida: ' + ops[azar(ops.length)] + ' (de: ' + ops.join(', ') + ').';
          }),
        herramienta('numero_aleatorio',
          'Elige un número entero al azar entre un mínimo y un máximo, ambos incluidos.',
          { minimo: N('Número mínimo'), maximo: N('Número máximo') }, ['minimo', 'maximo'],
          a => {
            const min = Math.trunc(numero(a, 'minimo'));
            const max = Math.trunc(numero(a, 'maximo'));
            if (max < min) throw new Error('El máximo debe ser mayor o igual que el mínimo.');
            if (max - min > 1e9) throw new Error('El rango es demasiado grande.');
            return 'Número: ' + (min + azar(max - min + 1));
          })
      ]
    },

    {
      nombre: 'Memoria',
      herramientas: [
        herramienta('recordar_dato',
          'Guarda un dato personal del usuario para recordarlo después, por ejemplo su nombre o sus gustos. Úsala cuando diga "recuerda que...".',
          { clave: S('Nombre corto del dato, por ejemplo nombre o color_favorito'), valor: S('Lo que hay que recordar') },
          ['clave', 'valor'],
          a => {
            const clave = texto(a, 'clave', 60).toLowerCase().replace(/\s+/g, '_');
            const m = leer(K.memoria, {});
            if (!(clave in m) && Object.keys(m).length >= MAX_MEMORIA) {
              throw new Error('La memoria ya tiene ' + MAX_MEMORIA + ' datos.');
            }
            m[clave] = texto(a, 'valor', 500);
            guardar(K.memoria, m);
            return 'Guardado: ' + clave + ' = ' + m[clave] + '.';
          }),
        herramienta('consultar_memoria',
          'Consulta un dato guardado con recordar_dato. Si no se indica clave, muestra todos.',
          { clave: S('Clave a consultar (opcional)') }, [],
          a => {
            const m = leer(K.memoria, {});
            const claves = Object.keys(m);
            if (!claves.length) return 'No hay datos guardados.';
            if (!a.clave) return claves.map(c => c + ': ' + m[c]).join('\n');
            const clave = String(a.clave).trim().toLowerCase().replace(/\s+/g, '_');
            if (!Object.prototype.hasOwnProperty.call(m, clave)) return 'No tengo nada guardado con la clave "' + clave + '".';
            return clave + ': ' + m[clave];
          }),
        herramienta('olvidar_dato',
          'Borra un dato guardado con recordar_dato.',
          { clave: S('Clave a borrar') }, ['clave'],
          a => {
            const clave = texto(a, 'clave', 60).toLowerCase().replace(/\s+/g, '_');
            const m = leer(K.memoria, {});
            if (!Object.prototype.hasOwnProperty.call(m, clave)) return 'No tengo nada guardado con la clave "' + clave + '".';
            delete m[clave];
            guardar(K.memoria, m);
            return 'Olvidado: ' + clave + '.';
          })
      ]
    }
  ];

  const TODAS = PLUGINS.reduce((acc, p) => acc.concat(p.herramientas), []);
  const MAPA = {};
  TODAS.forEach(h => { MAPA[h.nombre] = h; });
  const DEFINICIONES = TODAS.map(h => ({
    type: 'function',
    function: { name: h.nombre, description: h.descripcion, parameters: h.parametros }
  }));

  async function ejecutar(nombre, argumentos) {
    const h = Object.prototype.hasOwnProperty.call(MAPA, nombre) ? MAPA[nombre] : null;
    if (!h) return 'Herramienta desconocida: ' + nombre;
    let a;
    try {
      a = JSON.parse(argumentos || '{}');
    } catch (e) {
      return 'Error: los argumentos no son JSON válido.';
    }
    try {
      return String(await h.ejecutar(a));
    } catch (e) {
      return 'Error: ' + (e && e.message ? e.message : e);
    }
  }

  // ---------- Conexión con el chat (DeepSeek) ----------

  const fetchOriginal = window.fetch.bind(window);

  function esChatConBuscar(url, body) {
    return url === URL_CHAT &&
      body.model === MODELO_CHAT &&
      !body.stream &&
      Array.isArray(body.tools) &&
      body.tools.some(t => t.function && t.function.name === NOMBRE_BUSCAR);
  }
  function esNuestra(c) {
    return !!(c && c.function && Object.prototype.hasOwnProperty.call(MAPA, c.function.name));
  }

  window.fetch = async function (url, opts) {
    opts = opts || {};
    if (typeof url !== 'string' || typeof opts.body !== 'string') return fetchOriginal(url, opts);

    let body;
    try {
      body = JSON.parse(opts.body);
    } catch (e) {
      return fetchOriginal(url, opts);
    }
    if (!body || !esChatConBuscar(url, body)) return fetchOriginal(url, opts);

    body.tools = [...body.tools, ...DEFINICIONES];

    for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
      const r = await fetchOriginal(url, { ...opts, body: JSON.stringify(body) });
      if (!r.ok) return r;

      const data = await r.clone().json();
      const msg = data.choices && data.choices[0] && data.choices[0].message;
      const llamadas = (msg && msg.tool_calls) || [];
      const nuestras = llamadas.filter(esNuestra);
      if (!nuestras.length) return r;

      body.messages.push(msg);
      for (const c of nuestras) {
        body.messages.push({
          role: 'tool',
          tool_call_id: c.id,
          content: await ejecutar(c.function.name, c.function.arguments)
        });
      }

      // Si el modelo también pidió buscar_web, la app la ejecuta: le devolvemos solo esas llamadas
      const ajenas = llamadas.filter(c => !esNuestra(c));
      if (ajenas.length) {
        data.choices[0].message.tool_calls = ajenas;
        return new Response(JSON.stringify(data), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    throw new Error('Se usaron demasiadas herramientas en una sola respuesta.');
  };

  window.aivanaPlugins = {
    plugins: PLUGINS.map(p => ({ nombre: p.nombre, herramientas: p.herramientas.map(h => h.nombre) })),
    ejecutar: ejecutar
  };
})();
