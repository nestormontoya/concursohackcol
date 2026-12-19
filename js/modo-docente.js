/**
 * ============================================================================
 *  MÓDULO: ModoDocente — contenido del modo 📋 Docente
 * ============================================================================
 *  RESPONSABILIDAD  Herramientas prácticas para docentes y directivos:
 *                     1. 🚦 Hoy en el aula: semáforo del día con datos reales
 *                        (Open-Meteo, NOAA ONI, USGS) y recomendaciones.
 *                     2. 🎮 Juegos y evaluación: contenedor que delega en
 *                        Juegos.galeria() (js/juegos.js, otro módulo).
 *                     3. ⏱️ Simulacro: lista de chequeo Antes/Durante/Después
 *                        (sismo e inundación), cronómetro con registro por
 *                        grupo y gráfica frente a la meta, y ruta de
 *                        evacuación de la institución sobre el mapa.
 *                     4. 📚 Tres secuencias didácticas conectadas con el Plan
 *                        de Área de Ciencias Naturales 2027 (I.E. María
 *                        Auxiliadora, Cartago).
 *                     5. ✅ Rúbrica rápida con la escala institucional.
 *                     6. 🖨️ Impresión limpia (fondo blanco) y CSV.
 *  DEPENDENCIAS     Modos (marco), Datos, App, Avisos, Evacuacion, Juegos,
 *                   Chart.js. Se enlaza con las pestañas Avisos y Evacuar en
 *                   vez de duplicarlas.
 *  PRIVACIDAD       Todo se guarda SOLO en localStorage ('cv360.docente').
 *                   El simulacro registra grupos («8-2»), nunca nombres de
 *                   estudiantes. Sin servicios externos nuevos.
 *  AVISO            Información educativa: no es una alerta oficial.
 * ============================================================================
 */
const ModoDocente = (() => {
  const LS = 'cv360.docente';

  /* ==========================================================================
   * 1. FUNCIONES PURAS (sin DOM; se prueban en Node)
   * ========================================================================== */

  /** Escapa texto para insertarlo en innerHTML. */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  /** Número con coma decimal (es-CO). */
  const num = (x, d = 1) => (x == null || !isFinite(x) ? '—' : Number(x).toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d }));

  /** Redondeo a décimas «hacia arriba en el 5» (4,55 → 4,6), sin errores de coma flotante. */
  const redondear1 = (x) => Math.round(x * 10 + 1e-7) / 10;

  /** Escala institucional (Plan de Área CN 2027, marco.json, Tabla 24). `valor` = valor sugerido al marcar el nivel. */
  const NIVELES = [
    { id: 'superior', nombre: 'Superior', min: 4.6, max: 5.0, valor: 4.8, color: '#2dd4bf' },
    { id: 'alto', nombre: 'Alto', min: 4.0, max: 4.5, valor: 4.3, color: '#60a5fa' },
    { id: 'basico', nombre: 'Básico', min: 3.0, max: 3.9, valor: 3.5, color: '#fbbf24' },
    { id: 'bajo', nombre: 'Bajo', min: 1.0, max: 2.9, valor: 2.0, color: '#ef4444' },
  ];
  /** Desempeño de una nota redondeada a décimas (la escala tiene huecos: 4,5–4,6 y 3,9–4,0). */
  function desempenoDe(nota) {
    if (nota == null || !isFinite(nota)) return null;
    const n = redondear1(nota);
    if (n >= 4.6) return NIVELES[0];
    if (n >= 4.0) return NIVELES[1];
    if (n >= 3.0) return NIVELES[2];
    return NIVELES[3];
  }
  /** Nota de la rúbrica: promedio simple (criterios con igual peso) de los criterios valorados. */
  function notaRubrica(valores) {
    const v = (valores || []).filter((x) => typeof x === 'number' && isFinite(x));
    if (!v.length) return { nota: null, desempeno: null, completos: 0 };
    const nota = redondear1(v.reduce((a, b) => a + b, 0) / v.length);
    return { nota, desempeno: desempenoDe(nota), completos: v.length };
  }
  const limitarNota = (x) => Math.min(5, Math.max(1, redondear1(x)));

  /** Cronómetro: milisegundos → { mmss, decima }. */
  function fmtCrono(ms) {
    const t = Math.max(0, ms);
    return { mmss: `${pad(Math.floor(t / 60000))}:${pad(Math.floor(t / 1000) % 60)}`, decima: Math.floor(t / 100) % 10 };
  }
  /** Segundos → «2 min 05 s» / «48 s». */
  function fmtMinSeg(seg) {
    if (seg == null || !isFinite(seg)) return '—';
    const s = Math.round(seg), m = Math.floor(s / 60);
    return m ? `${m} min ${pad(s % 60)} s` : `${s} s`;
  }
  /** «2:05» → 125 s; «95» o «95,5» → segundos. Devuelve null si no entiende. */
  function parseTiempo(txt) {
    const t = String(txt || '').trim().replace(',', '.');
    let m = t.match(/^(\d{1,3}):([0-5]?\d(?:\.\d)?)$/);
    if (m) return +m[1] * 60 + +m[2];
    m = t.match(/^\d+(?:\.\d+)?$/);
    return m ? +t : null;
  }
  /** Estadísticas del simulacro. registros: [{grupo, n, seg}], metaSeg en segundos. */
  function estadisticasSimulacro(registros, metaSeg) {
    if (!registros?.length) return null;
    const tiempos = registros.map((r) => r.seg);
    const maxSeg = Math.max(...tiempos);
    const estudiantes = registros.reduce((a, r) => a + (Number(r.n) || 0), 0);
    const dentro = registros.filter((r) => r.seg <= metaSeg).length;
    const lento = registros.reduce((a, r) => (r.seg > a.seg ? r : a));
    return {
      grupos: registros.length, estudiantes, maxSeg,
      promSeg: tiempos.reduce((a, b) => a + b, 0) / tiempos.length,
      dentro, pct: Math.round((100 * dentro) / registros.length), lento: lento.grupo,
      flujo: maxSeg > 0 ? estudiantes / (maxSeg / 60) : null,   // estudiantes evacuados por minuto
    };
  }

  /* ---- Semáforo del día ---- */
  const COLOR = { verde: '#22c55e', amarillo: '#fbbf24', rojo: '#ef4444', gris: '#64748b' };
  const ORDEN = { gris: 0, verde: 1, amarillo: 2, rojo: 3 };
  /** Calor (máxima del día, °C). Umbrales ORIENTATIVOS de esta app, no oficiales. */
  function nivelCalor(t) {
    if (t == null || !isFinite(t)) return { nivel: 'gris', texto: 'Sin dato' };
    if (t >= 34) return { nivel: 'rojo', texto: 'Calor fuerte' };
    if (t >= 31) return { nivel: 'amarillo', texto: 'Caluroso' };
    return { nivel: 'verde', texto: 'Normal' };
  }
  /** Índice UV con las categorías de la OMS (bajo 0–2, moderado 3–5, alto 6–7, muy alto 8–10, extremo ≥ 11). */
  function nivelUV(uv) {
    if (uv == null || !isFinite(uv)) return { nivel: 'gris', texto: 'Sin dato' };
    const u = Math.round(uv);
    if (u >= 11) return { nivel: 'rojo', texto: 'Extremo (OMS)' };
    if (u >= 8) return { nivel: 'rojo', texto: 'Muy alto (OMS)' };
    if (u >= 6) return { nivel: 'amarillo', texto: 'Alto (OMS)' };
    if (u >= 3) return { nivel: 'amarillo', texto: 'Moderado (OMS)' };
    return { nivel: 'verde', texto: 'Bajo (OMS)' };
  }
  /** Probabilidad máxima de lluvia del día (%). Umbrales orientativos de esta app. */
  function nivelLluvia(p) {
    if (p == null || !isFinite(p)) return { nivel: 'gris', texto: 'Sin dato' };
    if (p >= 60) return { nivel: 'rojo', texto: 'Lluvia probable' };
    if (p >= 30) return { nivel: 'amarillo', texto: 'Posible lluvia' };
    return { nivel: 'verde', texto: 'Poco probable' };
  }
  /** ONI (NOAA): |ONI| < 0,5 °C neutral; intensidades por convención de uso común (igual que Datos.clasificarOni). */
  function nivelOni(v) {
    if (v == null || !isFinite(v)) return { nivel: 'gris', texto: 'Sin dato', fase: '', intensidad: '' };
    const a = Math.abs(v), fase = a < 0.5 ? 'Neutral' : v > 0 ? 'El Niño' : 'La Niña';
    const intensidad = a >= 2 ? 'muy fuerte' : a >= 1.5 ? 'fuerte' : a >= 1 ? 'moderado' : a >= 0.5 ? 'débil' : '';
    return { nivel: a >= 1.5 ? 'rojo' : a >= 0.5 ? 'amarillo' : 'verde', texto: intensidad ? `${fase} ${intensidad}` : fase, fase, intensidad };
  }
  /** Sismos M≥4 (≤ 200 km) de los últimos 7 días: informativo, no predictivo. */
  function nivelSismos(lista) {
    if (!lista) return { nivel: 'gris', texto: 'Sin dato' };
    if (!lista.length) return { nivel: 'verde', texto: 'Sin sismos M≥4' };
    const max = Math.max(...lista.map((s) => s.mag));
    return { nivel: max >= 6 ? 'rojo' : 'amarillo', texto: `${lista.length} sismo${lista.length > 1 ? 's' : ''} · máx. M ${num(max, 1)}` };
  }
  const peorNivel = (niveles) => niveles.reduce((a, b) => (ORDEN[b] > ORDEN[a] ? b : a), 'gris');

  /**
   * Lee las condiciones del día desde Datos.estado (sin inventar: si falta algo, queda null).
   * @param {object} E      Datos.estado
   * @param {string} hoy    'AAAA-MM-DD' en America/Bogota (daily trae 7 días pasados: el índice 0 NO es hoy)
   * @param {number} ahora  Date.now()
   */
  function leerCondiciones(E, hoy, ahora) {
    const c = E?.clima?.Cartago;
    let clima = null;
    if (c?.daily?.time) {
      const i = c.daily.time.indexOf(hoy);
      if (i >= 0) {
        clima = {
          ahora: c.current?.temperature_2m ?? null, uvAhora: c.current?.uv_index ?? null, humedad: c.current?.relative_humidity_2m ?? null,
          tmax: c.daily.temperature_2m_max?.[i] ?? null, tmin: c.daily.temperature_2m_min?.[i] ?? null,
          uvMax: c.daily.uv_index_max?.[i] ?? null, lluvia: c.daily.precipitation_probability_max?.[i] ?? null,
          lluviaMm: c.daily.precipitation_sum?.[i] ?? null,
        };
      }
    }
    const serie = E?.oni?.serie;
    const oni = serie?.length ? serie[serie.length - 1] : null;
    const sismos7 = E?.sismos?.features
      ? E.sismos.features.map((f) => f.properties).filter((p) => p.tiempo <= ahora && ahora - p.tiempo <= 7 * 864e5).sort((a, b) => b.tiempo - a.tiempo)
      : null;
    return { clima, oni, sismos7 };
  }

  /** Máximo de los valores numéricos presentes; null si no hay ninguno (no convierte «sin dato» en «normal»). */
  const maxDato = (...xs) => { const v = xs.filter((x) => x != null && isFinite(x)); return v.length ? Math.max(...v) : null; };

  /**
   * Semáforo GENERAL de la jornada. Lo decide el tiempo del día (calor y lluvia);
   * sin datos de clima es gris. Para que la luz no quede fija durante meses:
   *   · el UV máximo diario (casi siempre «muy alto» en el trópico) aporta como mucho amarillo;
   *   · El Niño / La Niña (dato trimestral) y los sismos M<6 solo suben de verde a amarillo;
   *   · un sismo M≥6 en los últimos 7 días sí lleva la jornada a rojo (revisión de la sede).
   * Cada tarjeta conserva su propio color.
   */
  function nivelGeneral(clima, calor, uv, lluvia, oni, sis) {
    if (!clima) return 'gris';
    let g = peorNivel([calor.nivel, lluvia.nivel, uv.nivel === 'rojo' ? 'amarillo' : uv.nivel]);
    if (g === 'gris') return 'gris';
    if (g === 'verde' && (oni.nivel === 'amarillo' || oni.nivel === 'rojo' || sis.nivel === 'amarillo')) g = 'amarillo';
    if (sis.nivel === 'rojo') g = 'rojo';
    return g;
  }

  /** Recomendaciones concretas para la jornada según los niveles. */
  function recomendaciones(cond) {
    const r = [];
    const calor = nivelCalor(cond.clima ? maxDato(cond.clima.tmax, cond.clima.ahora) : null);
    const uv = nivelUV(cond.clima ? maxDato(cond.clima.uvMax, cond.clima.uvAhora) : null);
    const lluvia = nivelLluvia(cond.clima?.lluvia);
    const oni = nivelOni(cond.oni?.oni);
    const sis = nivelSismos(cond.sismos7);
    if (calor.nivel === 'rojo') {
      r.push({ icono: '💧', texto: 'Pausas de hidratación frecuentes: que cada estudiante tenga agua a la mano y pueda beber en clase.' });
      r.push({ icono: '🏃', texto: 'Programe la educación física y las salidas a primera hora; evite el ejercicio intenso al sol del mediodía.' });
      r.push({ icono: '🪟', texto: 'Ventile las aulas, permita ropa liviana y esté atento a mareo, dolor de cabeza o agotamiento por calor.' });
    } else if (calor.nivel === 'amarillo') {
      r.push({ icono: '💧', texto: 'Día caluroso: recuerde traer agua y haga pausas de hidratación, sobre todo después del descanso.' });
    }
    if (uv.nivel === 'amarillo' || uv.nivel === 'rojo') {
      r.push({ icono: '🧢', texto: `Índice UV ${uv.texto.toLowerCase()}: sombra, gorra o sombrero, gafas y protector solar; reduzca la exposición cerca del mediodía.` });
    }
    if (lluvia.nivel === 'rojo') {
      r.push({ icono: '☔', texto: 'Probabilidad alta de lluvia: tenga actividades bajo techo y evite salidas cerca de ríos y quebradas.' });
    } else if (lluvia.nivel === 'amarillo') {
      r.push({ icono: '🌦️', texto: 'Puede llover: prepare un plan B bajo techo para las actividades al aire libre.' });
    }
    if (oni.fase === 'El Niño') {
      r.push({ icono: '🌡️', texto: `El Niño ${oni.intensidad}: en la región son más probables los días secos y calurosos. Promueva el ahorro de agua y energía en la sede.` });
    } else if (oni.fase === 'La Niña') {
      r.push({ icono: '🌧️', texto: `La Niña ${oni.intensidad}: son más probables las lluvias. Repase el plan ante inundaciones y deslizamientos.` });
    }
    if (cond.sismos7?.length) {
      r.push({ icono: '🌎', texto: 'Hubo sismos en la región esta semana: buen momento para repasar «agáchate, cúbrete y sujétate» y la ruta de evacuación. Los sismos no se pueden predecir.' });
    }
    if (!r.length) r.push({ icono: '✅', texto: 'Condiciones habituales: jornada normal. Aproveche para repasar con el grupo la ruta de evacuación del salón.' });
    r.push({ icono: '📣', texto: 'Comparta las recomendaciones con las familias (botón «Redactar aviso para acudientes»).' });
    return { r, calor, uv, lluvia, oni, sis, general: nivelGeneral(cond.clima, calor, uv, lluvia, oni, sis) };
  }

  /** Tema del aviso según la condición dominante: 'sismo' | 'lluvia' | 'calor'. */
  function temaAviso(rec) {
    if (!rec) return 'calor';
    if (rec.sis.nivel === 'rojo') return 'sismo';
    if (rec.lluvia.nivel !== 'verde' && rec.lluvia.nivel !== 'gris' && ORDEN[rec.lluvia.nivel] > ORDEN[rec.calor.nivel]) return 'lluvia';
    if (rec.sis.nivel === 'amarillo' && rec.calor.nivel === 'verde' && rec.oni.fase !== 'El Niño') return 'sismo';
    return 'calor';
  }

  /** Episodios con el ONI más extremo (uno por episodio: separa picos con más de 1 año de distancia). signo 1 = El Niño, −1 = La Niña. */
  function picosOni(serie, n = 3, signo = 1) {
    if (!serie?.length) return [];
    const ord = [...serie].sort((a, b) => signo * (b.oni - a.oni));
    const out = [];
    for (const x of ord) {
      if (out.every((y) => Math.abs(y.anio - x.anio) > 1)) out.push(x);
      if (out.length >= n) break;
    }
    return out;
  }

  /* ---- Generador de actividades: azar reproducible ---- */

  /** Generador pseudoaleatorio con semilla (mulberry32): la misma semilla da el mismo taller y la misma clave. */
  function azar(semilla) {
    let a = (semilla >>> 0) || 1;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** Baraja (Fisher-Yates) una copia del arreglo con el generador dado. */
  function barajar(arr, rnd) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  /** Palabra para la cuadrícula: MAYÚSCULAS, sin tildes ni espacios, pero la Ñ se conserva (Ñ ≠ N). */
  function normalizarPalabra(p) {
    return String(p || '').toUpperCase().replace(/Ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'Ñ').replace(/[^A-ZÑ]/g, '');
  }

  /**
   * Temas del generador y de las guías → temas del banco de preguntas (js/banco-preguntas.js).
   * El banco no tiene un tema «vientos»: sus preguntas de presión, viento y brisas están en «clima».
   */
  const TEMAS_ACT = [
    { id: 'sismos', nombre: 'Sismos', icono: '🌎', banco: ['sismos'] },
    { id: 'placas', nombre: 'Placas tectónicas', icono: '🧩', banco: ['tectonica'] },
    { id: 'vientos', nombre: 'Vientos y presión', icono: '🌬️', banco: ['clima'] },
    { id: 'lluvias', nombre: 'Lluvias y ciclo del agua', icono: '🌧️', banco: ['agua', 'clima'] },
    { id: 'climas', nombre: 'Climas, El Niño y La Niña', icono: '🌡️', banco: ['clima', 'enso'] },
    { id: 'riesgo', nombre: 'Gestión del riesgo', icono: '🚨', banco: ['riesgo'] },
    { id: 'todos', nombre: 'Todos los temas', icono: '🌐', banco: null },
  ];
  const temaAct = (id) => TEMAS_ACT.find((t) => t.id === id) || TEMAS_ACT[0];

  /** Preguntas del banco que cumplen tema y nivel ('mixto' = todos los niveles). */
  function filtrarPreguntas(preguntas, temaId, nivel) {
    const t = temaAct(temaId);
    return (preguntas || []).filter((q) => (!t.banco || t.banco.includes(q.tema)) && (nivel === 'mixto' || q.nivel === Number(nivel)));
  }

  /**
   * Taller imprimible: n preguntas sin repetir, con las opciones barajadas y la
   * clave ajustada. Si el nivel pedido no alcanza, completa con otros niveles
   * del mismo tema y lo avisa (ampliado = true). Nunca inventa preguntas.
   */
  function generarTaller(preguntas, temaId, nivel, n, semilla) {
    const rnd = azar(semilla);
    const exactas = barajar(filtrarPreguntas(preguntas, temaId, nivel), rnd);
    let elegidas = exactas.slice(0, n), ampliado = false;
    if (elegidas.length < n && nivel !== 'mixto') {
      const ids = new Set(elegidas.map((q) => q.id));
      const extra = barajar(filtrarPreguntas(preguntas, temaId, 'mixto').filter((q) => !ids.has(q.id)), rnd);
      if (extra.length) { elegidas = elegidas.concat(extra.slice(0, n - elegidas.length)); ampliado = true; }
    }
    const items = elegidas.map((q) => {
      const orden = barajar(q.opciones.map((_, i) => i), rnd);
      return { ...q, opciones: orden.map((i) => q.opciones[i]), correcta: orden.indexOf(q.correcta) };
    });
    return { items, ampliado, disponibles: exactas.length, semilla };
  }

  /** Direcciones de la sopa de letras según el nivel (1: → ↓ · 2: + diagonales · 3: + al revés). */
  const DIRS = {
    1: [[0, 1], [1, 0]],
    2: [[0, 1], [1, 0], [1, 1], [-1, 1]],
    3: [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]],
  };
  /**
   * Sopa de letras. palabras: [{palabra, pista}]. Devuelve { tam, grid (filas de letras),
   * puestas: [{palabra, original, pista, f, c, df, dc}] }. Reproducible con la semilla.
   */
  function generarSopa(palabras, tam, nivel, semilla) {
    const rnd = azar(semilla), dirs = DIRS[nivel] || DIRS[2];
    const grid = Array.from({ length: tam }, () => Array(tam).fill(''));
    const puestas = [];
    const lista = barajar(palabras, rnd).map((p) => ({ ...p, norm: normalizarPalabra(p.palabra) })).filter((p) => p.norm.length >= 3 && p.norm.length <= tam);
    for (const p of lista) {
      if (puestas.length >= 10) break;
      let ok = false;
      for (let intento = 0; intento < 300 && !ok; intento++) {
        const [df, dc] = dirs[Math.floor(rnd() * dirs.length)];
        const f = Math.floor(rnd() * tam), c = Math.floor(rnd() * tam), L = p.norm.length;
        const ff = f + df * (L - 1), cf = c + dc * (L - 1);
        if (ff < 0 || ff >= tam || cf < 0 || cf >= tam) continue;
        let cabe = true;
        for (let k = 0; k < L && cabe; k++) { const x = grid[f + df * k][c + dc * k]; if (x && x !== p.norm[k]) cabe = false; }
        if (!cabe) continue;
        for (let k = 0; k < L; k++) grid[f + df * k][c + dc * k] = p.norm[k];
        puestas.push({ palabra: p.norm, original: p.palabra, pista: p.pista, f, c, df, dc });
        ok = true;
      }
    }
    const ABC = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
    const llenas = grid.map((fila) => fila.map((x) => x || ABC[Math.floor(rnd() * ABC.length)]));
    return { tam, grid: llenas, puestas };
  }

  /**
   * Crucigrama sencillo por cruces (voraz): cada palabra nueva debe cruzar una ya puesta
   * en una letra igual, sin tocar otras palabras de lado. Devuelve celdas en coordenadas
   * normalizadas (desde 0), números y pistas horizontales y verticales.
   */
  function generarCrucigrama(palabras, maxPal, semilla) {
    const rnd = azar(semilla);
    const lista = barajar(palabras, rnd).map((p) => ({ ...p, norm: normalizarPalabra(p.palabra) })).filter((p) => p.norm.length >= 3 && p.norm.length <= 14)
      .sort((a, b) => b.norm.length - a.norm.length);
    const celdas = new Map();                 // "f,c" → letra
    const puestas = [];
    const k = (f, c) => `${f},${c}`;
    const libre = (f, c) => !celdas.has(k(f, c));
    function puede(p, f, c, hor) {
      const L = p.length, df = hor ? 0 : 1, dc = hor ? 1 : 0;
      if (!libre(f - df, c - dc) || !libre(f + df * L, c + dc * L)) return false;   // no se pega a otra por los extremos
      let cruces = 0;
      for (let i = 0; i < L; i++) {
        const ff = f + df * i, cc = c + dc * i, x = celdas.get(k(ff, cc));
        if (x) { if (x !== p[i]) return false; cruces++; continue; }
        // celda nueva: sin vecinos de lado (evita palabras accidentales)
        if (hor && (!libre(ff - 1, cc) || !libre(ff + 1, cc))) return false;
        if (!hor && (!libre(ff, cc - 1) || !libre(ff, cc + 1))) return false;
      }
      return cruces > 0 && cruces < L;
    }
    function poner(p, f, c, hor) {
      for (let i = 0; i < p.norm.length; i++) celdas.set(k(f + (hor ? 0 : i), c + (hor ? i : 0)), p.norm[i]);
      puestas.push({ palabra: p.norm, original: p.palabra, pista: p.pista, f, c, hor });
    }
    if (!lista.length) return { celdas: [], puestas: [], filas: 0, cols: 0 };
    poner(lista[0], 0, 0, true);
    for (const p of lista.slice(1)) {
      if (puestas.length >= maxPal) break;
      const opciones = [];
      for (const q of puestas) {
        for (let i = 0; i < q.palabra.length; i++) {
          for (let j = 0; j < p.norm.length; j++) {
            if (q.palabra[i] !== p.norm[j]) continue;
            const hor = !q.hor;
            const f = q.hor ? q.f - j : q.f + i, c = q.hor ? q.c + i : q.c - j;
            if (puede(p.norm, f, c, hor)) opciones.push([f, c, hor]);
          }
        }
      }
      if (opciones.length) { const [f, c, hor] = opciones[Math.floor(rnd() * opciones.length)]; poner(p, f, c, hor); }
    }
    // Normalizar coordenadas y numerar por posición de lectura
    const fs = [...celdas.keys()].map((x) => +x.split(',')[0]), cs = [...celdas.keys()].map((x) => +x.split(',')[1]);
    const f0 = Math.min(...fs), c0 = Math.min(...cs);
    puestas.forEach((p) => { p.f -= f0; p.c -= c0; });
    const inicios = [...new Set(puestas.map((p) => `${p.f},${p.c}`))].sort((a, b) => { const [fa, ca] = a.split(',').map(Number), [fb, cb] = b.split(',').map(Number); return fa - fb || ca - cb; });
    puestas.forEach((p) => { p.num = inicios.indexOf(`${p.f},${p.c}`) + 1; });
    return {
      filas: Math.max(...fs) - f0 + 1, cols: Math.max(...cs) - c0 + 1,
      celdas: [...celdas.entries()].map(([key, letra]) => { const [f, c] = key.split(',').map(Number); return { f: f - f0, c: c - c0, letra }; }),
      puestas,
    };
  }

  /* ---- Datos de hoy para abrir la clase (sin inventar: si falta, null) ---- */

  /** Distancia hipocentral (km) y tiempos de llegada de las ondas P y S con Vp = 6,0 y Vs = 3,5 km/s (modelo escolar de la app). */
  function llegadaOndas(distKm, profKm, vp = 6.0, vs = 3.5) {
    if (!isFinite(distKm) || !isFinite(profKm)) return null;
    const d = Math.hypot(distKm, profKm);
    return { d, tP: d / vp, tS: d / vs, sp: d / vs - d / vp };
  }
  /** Último sismo del catálogo (mayor tiempo), clima de hoy y último ONI. */
  function datosClase(E, hoy, ahora) {
    const feats = E?.sismos?.features || [];
    let sismo = null;
    feats.forEach((f) => { const p = f.properties; if (p && isFinite(p.tiempo) && p.tiempo <= ahora && (!sismo || p.tiempo > sismo.tiempo)) sismo = p; });
    if (sismo) sismo = { ...sismo, dias: Math.floor((ahora - sismo.tiempo) / 864e5), ondas: llegadaOndas(sismo.dist_km, sismo.prof_km) };
    const cond = leerCondiciones(E, hoy, ahora);
    const cur = E?.clima?.Cartago?.current;
    const clima = cond.clima ? { ...cond.clima, viento: cur?.wind_speed_10m ?? null, rafaga: cur?.wind_gusts_10m ?? null } : null;
    return { sismo, clima, oni: cond.oni ? { ...cond.oni, ...nivelOni(cond.oni.oni) } : null };
  }

  const PURAS = { esc, redondear1, NIVELES, desempenoDe, notaRubrica, limitarNota, fmtCrono, fmtMinSeg, parseTiempo, estadisticasSimulacro, nivelCalor, nivelUV, nivelLluvia, nivelOni, nivelSismos, peorNivel, maxDato, nivelGeneral, leerCondiciones, recomendaciones, temaAviso, picosOni,
    azar, barajar, normalizarPalabra, TEMAS_ACT, filtrarPreguntas, generarTaller, generarSopa, generarCrucigrama, llegadaOndas, datosClase };

  /* ==========================================================================
   * 2. CONTENIDOS
   * ========================================================================== */

  /** Lista de chequeo del simulacro. Recomendaciones generales de gestión del riesgo escolar. */
  const CHEQUEO = {
    sismo: {
      nombre: 'Sismo', icono: '🌎',
      antes: [
        'El Plan Escolar de Gestión del Riesgo está actualizado y socializado con docentes, estudiantes y familias.',
        'Rutas de evacuación y puntos de encuentro señalizados, despejados y conocidos por todos los grupos.',
        'Brigadas conformadas (evacuación, primeros auxilios, prevención de incendios) con funciones claras.',
        'Botiquín, linterna, pito o megáfono y listado de asistencia de cada grupo a la mano.',
        'Estantes, carteleras, televisores y objetos altos anclados o reubicados para que no caigan.',
        'Identificados las y los estudiantes que necesitan apoyo (movilidad reducida, PIAR) y su acompañante.',
        'Señal de alarma acordada y probada: todos saben qué significa.',
        'Familias informadas del protocolo de entrega de estudiantes después de una emergencia.',
      ],
      durante: [
        'Mantener la calma y dar instrucciones cortas y claras.',
        'Agacharse, cubrirse y sujetarse (bajo una mesa firme o junto a un muro interior), lejos de ventanas y objetos que puedan caer.',
        'No salir corriendo mientras tiembla; no usar ascensores.',
        'Cuando pare el movimiento, evacuar por la ruta asignada: sin correr, sin empujar, sin gritar y sin devolverse.',
        'La o el docente sale con el listado del grupo y cierra la fila.',
        'Apoyar a quien lo necesite y, afuera, alejarse de muros, postes y cables.',
      ],
      despues: [
        'En el punto de encuentro, verificar el listado y reportar ausentes o heridos a la brigada.',
        'Prestar primeros auxilios básicos y llamar al 123 si hace falta.',
        'No reingresar a las aulas hasta que la edificación sea revisada; estar atentos a réplicas.',
        'Entregar a cada estudiante solo a su acudiente o a la persona autorizada.',
        'Registrar tiempos y dificultades del simulacro y ajustar el plan escolar.',
      ],
    },
    inundacion: {
      nombre: 'Inundación', icono: '🌊',
      antes: [
        'Saber si la sede o la ruta escolar están en zona de amenaza por inundación o creciente (Alcaldía y Consejo Municipal de Gestión del Riesgo).',
        'Definir un sitio alto y seguro de evacuación y una ruta que no cruce cauces.',
        'Seguir los pronósticos y avisos oficiales (IDEAM y autoridades locales) en temporada de lluvias.',
        'Mantener limpios canales, sumideros y desagües de la sede.',
        'Guardar en alto documentos, equipos y material didáctico.',
        'Acordar con las familias cómo se comunicará una salida anticipada.',
      ],
      durante: [
        'Alejarse de ríos, quebradas y canales; no acercarse a mirar la creciente.',
        'No cruzar calles inundadas a pie ni en vehículo: el agua en movimiento puede arrastrar a una persona aunque parezca poco profunda.',
        'Si es seguro hacerlo, cortar la energía antes de que el agua llegue a tomas y equipos.',
        'Evacuar hacia el sitio alto definido, con el listado del grupo.',
        'Seguir solo las instrucciones de las autoridades y de la brigada escolar.',
      ],
      despues: [
        'No regresar a la sede hasta que las autoridades lo autoricen.',
        'Evitar el contacto con el agua de la inundación: puede estar contaminada.',
        'Revisar la instalación eléctrica antes de volver a conectar la energía.',
        'Limpiar y desinfectar los espacios y reportar los daños.',
        'Evaluar la respuesta y ajustar el plan escolar.',
      ],
    },
  };
  const FASES = [
    { id: 'antes', nombre: 'Antes', icono: '🧭' },
    { id: 'durante', nombre: 'Durante', icono: '⚡' },
    { id: 'despues', nombre: 'Después', icono: '🤝' },
  ];

  /** Criterios de la rúbrica del Plan de Área CN 2027 (iguales de 8.º a 11.º) con un «qué observar» propio de estas actividades. */
  const CRITERIOS = [
    { nombre: 'Uso comprensivo del conocimiento científico', observar: 'Usa los conceptos y ecuaciones de la actividad (ondas, ONI, MRU) con unidades SI correctas.' },
    { nombre: 'Explicación de fenómenos', observar: 'Explica con causas y evidencias lo que observa en los datos o en el simulacro.' },
    { nombre: 'Indagación y experimentación', observar: 'Mide, registra y analiza datos (tiempos, distancias, temperaturas) y verifica sus resultados.' },
    { nombre: 'Conexiones rizomáticas y comunicación', observar: 'Conecta la actividad con su territorio (Cartago, su colegio, su familia) y comunica con claridad.' },
    { nombre: 'Compromiso ambiental y ciudadano (Saber ser)', observar: 'Propone y asume acciones de cuidado, prevención y gestión del riesgo.' },
    { nombre: 'Uso crítico de la tecnología y trabajo colaborativo', observar: 'Usa la app y los datos con criterio (fuentes, límites del modelo) y aporta a su equipo.' },
    { nombre: 'Lectura y comprensión de textos científicos', observar: 'Interpreta textos, tablas y gráficas científicas de la actividad.' },
  ];

  /**
   * Secuencias didácticas. `plan.citas` son transcripciones LITERALES de
   * C:\Archivos\Auxiliadora\Plan_Area_CN_2027_fuentes\data\grado_XX.json.
   * Acciones: educativo | cientifico | evac | lab | obs | crono | rubrica | juegos.
   */
  const SECUENCIAS = [
    {
      id: 'ondas', titulo: 'Sismos y ondas', icono: '🌎', color: '#f97316',
      grado: '8.º (profundización en 11.º)', periodo: 'Período 3 · Física', duracion: '3 sesiones de 55 min',
      proposito: 'Que las y los estudiantes expliquen cómo se propagan las ondas sísmicas P y S, calculen con unidades SI la diferencia de llegada entre ambas y la relacionen con la alerta temprana y la gestión del riesgo en Cartago.',
      pregunta: '¿Por qué un sismo lejano primero se siente como un golpe seco y después como un vaivén más fuerte?',
      momentos: [
        { fase: 'Exploración', icono: '🔍', min: 20, texto: 'Con un resorte largo o una cuerda, dos estudiantes generan ondas longitudinales (empujar) y transversales (sacudir de lado). El grupo describe qué se mueve y qué no: la onda transporta energía, no materia.' },
        { fase: 'Conceptualización con la app', icono: '🧠', min: 50, texto: 'En el modo Científico y en el mapa (capa de epicentros, filtro de magnitud y «Reproducir 1970 → hoy») observan dónde y a qué profundidad ocurren los sismos del norte del Valle. Luego, en 🔬 Ciencia → «Ondas P y S hasta Cartago», eligen un sismo real y simulan la llegada de las ondas (velocidades promedio supuestas: V_P ≈ 6,0 km/s y V_S ≈ 3,5 km/s).', acciones: ['cientifico', 'lab'] },
        { fase: 'Aplicación', icono: '🛠️', min: 55, texto: 'Por equipos calculan t_P, t_S y t_S − t_P para tres sismos del catálogo USGS y, al revés, despejan la distancia a partir de t_S − t_P. Comparan con la distancia del mapa y discuten por qué no coincide exactamente (profundidad, velocidades promedio).' },
        { fase: 'Evaluación', icono: '✅', min: 25, texto: 'Ticket de salida: en cinco líneas, por qué la diferencia S − P permite un aviso de segundos y qué hacer en esos segundos («agáchate, cúbrete y sujétate»). Valoración con la rúbrica rápida o con un juego.', acciones: ['rubrica', 'juegos'] },
      ],
      ejemplo: 'Sismo a d = 100 km: t<sub>P</sub> = 100 km ÷ 6,0 km/s ≈ 16,7 s; t<sub>S</sub> = 100 km ÷ 3,5 km/s ≈ 28,6 s; t<sub>S</sub> − t<sub>P</sub> ≈ 11,9 s.<br>Comprobación inversa: d = 11,9 s × (6,0 × 3,5) ÷ (6,0 − 3,5) km/s ≈ 100 km ✔',
      evidencias: [
        'Representa con un modelo (resorte o dibujo) la diferencia entre ondas longitudinales (P) y transversales (S).',
        'Calcula con unidades SI t_P, t_S y t_S − t_P para sismos reales del catálogo y verifica por el cálculo inverso.',
        'Explica la utilidad de la diferencia S − P en una alerta temprana y la conecta con el protocolo de su colegio.',
      ],
      plan: {
        ref: '8.º · Período 3 · Física',
        citas: [
          { tipo: 'Aprendizaje (8.º, P3, Física)', texto: 'Aprendo que una onda transporta energía sin transportar materia y que las ondas P llegan antes que las S, lo que permite las alertas sísmicas.' },
          { tipo: 'Evidencia (8.º, P3, Física)', texto: 'Calcula con unidades SI la diferencia de llegada entre ondas P y S para una distancia dada y explica su utilidad en una alerta temprana.' },
          { tipo: 'Profundización · DBA 1 de 11.º (P2, Física)', texto: 'Comprende la naturaleza de la propagación del sonido y de la luz como fenómenos ondulatorios (ondas mecánicas y electromagnéticas, respectivamente).' },
        ],
        nota: 'En el plan, el componente de Física de 8.º (P3) no tiene un DBA del MEN asociado (dba_ref vacío): el vínculo es por contenido, aprendizaje y evidencia. El DBA 1 citado es de 11.º, para profundizar.',
      },
      ia: 'Soy docente de ciencias en Cartago. Dame tres ideas sencillas y de bajo costo para enseñar ondas sísmicas P y S a grado 8.º usando datos reales de sismos del norte del Valle.',
    },
    {
      id: 'clima', titulo: 'Clima de Cartago y El Niño', icono: '🌡️', color: '#fbbf24',
      grado: '10.º (alternativa en 8.º)', periodo: 'Período 1 · Ecología y medio ambiente', duracion: '3 sesiones de 55 min',
      proposito: 'Que las y los estudiantes lean datos reales del clima de Cartago y del Índice Oceánico El Niño (ONI), distingan la variabilidad climática (El Niño / La Niña) del cambio climático y propongan acciones de uso racional del agua y la energía en el colegio.',
      pregunta: '¿Por qué algunos años en Cartago hace más calor y llueve menos, y qué tiene que ver el océano Pacífico con eso?',
      momentos: [
        { fase: 'Exploración', icono: '🔍', min: 20, texto: '¿Qué recuerdan del último año muy caluroso o muy lluvioso? Durante la semana registran, a la misma hora, la temperatura del patio y del aula (termómetro o sensor) y la comparan con el pronóstico de la app.' },
        { fase: 'Conceptualización con la app', icono: '🧠', min: 50, texto: 'En 📈 Datos y en el modo Educativo leen el ONI de la NOAA: hay condiciones de El Niño cuando el ONI es ≥ +0,5 °C y de La Niña cuando es ≤ −0,5 °C; un episodio se declara si se mantiene al menos cinco trimestres móviles seguidos. Comparan con el pronóstico de Cartago (Open-Meteo) y el caudal modelado del río (GloFAS).', acciones: ['obs', 'educativo'] },
        { fase: 'Aplicación', icono: '🛠️', min: 55, texto: 'Por equipos identifican en la serie ONI los episodios más intensos (ver los picos del catálogo) y explican, con la matriz energética del país, por qué El Niño afecta el agua y la energía. Diseñan una campaña de ahorro para la sede.', acciones: ['cientifico'] },
        { fase: 'Evaluación', icono: '✅', min: 25, texto: 'Infografía «El Niño en Cartago» con un gráfico de datos reales, la diferencia entre variabilidad y cambio climático y tres acciones con meta medible. Valoración con la rúbrica rápida o con un juego.', acciones: ['rubrica', 'juegos'] },
      ],
      ejemplo: null,   // se calcula con la serie ONI cargada (picosOni)
      evidencias: [
        'Interpreta la serie del ONI e identifica episodios de El Niño y La Niña con el criterio de la NOAA.',
        'Relaciona el pronóstico de temperatura y lluvia de Cartago con la fase actual del ENOS, sin confundirla con el cambio climático.',
        'Propone tres acciones de ahorro de agua y energía para la sede con una meta medible.',
      ],
      plan: {
        ref: '10.º · Período 1 · Ecología y medio ambiente',
        citas: [
          { tipo: 'Contenido (10.º, P1, Ecología)', texto: 'Matriz energética de Colombia y del Valle del Cauca: hidroelectricidad, térmicas, solar y eólica; vulnerabilidad frente al fenómeno de El Niño' },
          { tipo: 'Aprendizaje (10.º, P1, Ecología)', texto: 'Aprendo que la dependencia hidroeléctrica hace vulnerable a Colombia frente a la variabilidad climática.' },
          { tipo: 'Alternativa · Aprendizaje (8.º, P2, Ecología)', texto: 'Aprendo que el cambio climático tiene efectos concretos en el clima y en el riesgo de inundación de Cartago.' },
        ],
        nota: 'Vínculo indirecto con los DBA: el componente de 10.º remite al DBA 2 (conservación de la energía mecánica) y el de 8.º a los DBA 1 y 3 (máquinas térmicas; gases). Ningún enunciado de DBA del plan (6.º a 11.º) menciona el clima ni El Niño, así que la conexión es por contenido y aprendizaje.',
      },
      ia: 'Soy docente en Cartago. Propón tres actividades cortas para que estudiantes de grado 10.º distingan el fenómeno de El Niño del cambio climático usando la serie ONI de la NOAA.',
    },
    {
      id: 'ruta', titulo: 'Ruta de evacuación de mi colegio', icono: '🚸', color: '#2dd4bf',
      grado: '9.º', periodo: 'Período 2 · Física (con Ecología)', duracion: '3 sesiones + simulacro',
      proposito: 'Que las y los estudiantes modelen con el movimiento rectilíneo uniforme (MRU) la evacuación desde su salón hasta el punto de encuentro, midan tiempos reales en un simulacro y propongan mejoras al plan escolar de gestión del riesgo.',
      pregunta: '¿Cuánto tardamos en llegar al punto de encuentro y qué podemos cambiar para llegar más rápido y más seguros?',
      momentos: [
        { fase: 'Exploración', icono: '🔍', min: 30, texto: 'Recorrido por la sede con el plano: salidas, escaleras, cuellos de botella, objetos que pueden caer y punto de encuentro. Miden la distancia salón → punto de encuentro con cinta métrica o contando pasos (calibrando antes la longitud del paso).' },
        { fase: 'Conceptualización con la app', icono: '🧠', min: 45, texto: 'En 🚨 Evacuar simulan la ruta desde la institución hasta un sitio seguro y leen distancia, tiempo y velocidad media. Repasan el MRU: v = Δx/Δt y la gráfica x-t.', acciones: ['evac'] },
        { fase: 'Aplicación (simulacro)', icono: '⏱️', min: 55, texto: 'Simulacro con el cronómetro de este panel: se registra el tiempo de salida de cada grupo. Con la distancia medida calculan la velocidad media de su grupo, construyen la gráfica x-t y comparan con la meta acordada.', acciones: ['crono'] },
        { fase: 'Evaluación', icono: '✅', min: 25, texto: 'Mapa de riesgos de la sede con rutas, tiempos medidos y tres propuestas de mejora para el plan escolar. Valoración con la rúbrica rápida o con un juego.', acciones: ['rubrica', 'juegos'] },
      ],
      ejemplo: 'Punto de encuentro a Δx = 120 m y grupo que camina a v ≈ 1,2 m/s: Δt = 120 m ÷ 1,2 m/s = 100 s (1 min 40 s).<br>Comprobación: 1,2 m/s × 100 s = 120 m ✔. La velocidad real se mide en el simulacro: escaleras y puertas angostas la reducen.',
      evidencias: [
        'Mide la distancia de su ruta y el tiempo del simulacro, y calcula la velocidad media con unidades SI.',
        'Construye e interpreta la gráfica x-t de la evacuación de su grupo.',
        'Propone, con datos, mejoras al plan escolar de gestión del riesgo.',
      ],
      plan: {
        ref: '9.º · Período 2 · Física',
        citas: [
          { tipo: 'DBA 1 (9.º, P2, Física)', texto: 'Comprende que el movimiento de un cuerpo, en un marco de referencia inercial dado, se puede describir con gráficos y predecir por medio de expresiones matemáticas.' },
          { tipo: 'Evidencia (9.º, P2, Física)', texto: 'Calcula con unidades SI el tiempo de evacuación desde su salón hasta el punto de encuentro con la velocidad media medida en el simulacro.' },
        ],
        nota: 'Vínculo directo: el componente de Física de 9.º (P2) incluye la «aplicación a la cinemática de rutas de evacuación» y remite al DBA 1. En el mismo período, Ecología trabaja la gestión del riesgo de desastres (Ley 1523 de 2012).',
      },
      ia: 'Soy docente de física en Cartago. Dame un taller corto de MRU para grado 9.º basado en los tiempos de un simulacro de evacuación escolar, con un ejemplo resuelto y verificado.',
    },
  ];

  /* ==========================================================================
   * 3. ALMACENAMIENTO LOCAL
   * ========================================================================== */
  function leer() { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { return {}; } }
  function guardar(parcial) {
    const e = { ...leer(), ...parcial };
    try { localStorage.setItem(LS, JSON.stringify(e)); } catch (err) { console.warn('No se pudo guardar en este navegador', err); }
    return e;
  }
  const hoyISO = () => (typeof Datos !== 'undefined' ? Datos.hoyISO() : new Date().toISOString().slice(0, 10));
  const fmtMeta = (m) => num(m, m % 1 ? 1 : 0);

  /* ==========================================================================
   * 4. INTERFAZ
   * ========================================================================== */
  function render(cuerpo, ctx) {
    const $ = (s) => cuerpo.querySelector(s);
    const $$ = (s) => [...cuerpo.querySelectorAll(s)];
    const st = leer();

    // Estado vivo del módulo (restaurado de localStorage)
    const estado = {
      escChequeo: CHEQUEO[st.escChequeo] ? st.escChequeo : 'sismo',
      checks: st.checks && typeof st.checks === 'object' ? st.checks : {},
      metaMin: st.metaMin > 0 ? st.metaMin : 3,
      registros: Array.isArray(st.registros) ? st.registros : [],
      crono: { inicio: null, acumulado: 0, corriendo: false, ...(st.crono || {}) },
      inst: st.inst || '',
      escRuta: st.escRuta === 'inundacion' ? 'inundacion' : 'sismo',
      secuencia: SECUENCIAS.some((s) => s.id === st.secuencia) ? st.secuencia : SECUENCIAS[0].id,
      rubrica: { equipo: '', secuencia: SECUENCIAS[0].id, valores: CRITERIOS.map(() => null), ...(st.rubrica || {}) },
      historial: Array.isArray(st.historial) ? st.historial : [],
    };
    if (estado.rubrica.valores?.length !== CRITERIOS.length) estado.rubrica.valores = CRITERIOS.map(() => null);

    // Cada sección es hija DIRECTA de `cuerpo` (el scroll-spy de modos.js lo requiere).
    const seccion = (id, icono, titulo, sub, html) => `
      <section class="do-sec" id="docente-${id}">
        <header class="do-sec-cab"><span class="do-sec-ico" aria-hidden="true">${icono}</span><div><h2>${titulo}</h2><p>${sub}</p></div></header>
        ${html}
      </section>`;

    cuerpo.classList.add('do-raiz');
    cuerpo.innerHTML = `
      <div class="do-intro">
        <div><b>Panel docente</b> · planear, ejecutar y evaluar con datos reales de Cartago.</div>
        <span class="do-privado">🔒 Todo se guarda solo en este navegador. No registre nombres de estudiantes.</span>
      </div>
      ${seccion('hoy', '🚦', 'Hoy en el aula', '<span id="do-fecha"></span> · condiciones del día y recomendaciones para la jornada', `
        <div class="do-hoy">
          <div class="do-semaforo" id="do-semaforo" role="img" aria-label="Semáforo del día">
            <i data-luz="rojo"></i><i data-luz="amarillo"></i><i data-luz="verde"></i>
          </div>
          <div class="do-veredicto">
            <span class="do-veredicto-etq">Semáforo de la jornada</span>
            <b id="do-veredicto">Cargando datos…</b>
            <p id="do-veredicto-txt" class="do-suave"></p>
            <div class="do-botones">
              <button class="btn" id="do-aviso">📣 Redactar aviso para acudientes</button>
              <button class="btn-fantasma" id="do-ia-hoy">✨ Preguntar a VIVA IA</button>
              <button class="btn-fantasma" id="do-refrescar" title="Volver a leer los datos ya cargados">🔄 Actualizar</button>
            </div>
          </div>
        </div>
        <div class="do-inds" id="do-inds"></div>
        <h3 class="do-h3">Recomendaciones para la jornada</h3>
        <ul class="do-recos" id="do-recos"></ul>
        <p class="do-fuentes">Fuentes: Open-Meteo (pronóstico de modelo para Cartago), NOAA CPC (ONI, valor trimestral), USGS (sismos M≥4 a menos de 200 km). Categorías UV de la OMS; los umbrales de calor y lluvia del semáforo son orientativos de esta app.
        <b>Información educativa: no es una alerta oficial.</b> Ante una emergencia llame al 123 y siga al Consejo Municipal de Gestión del Riesgo.</p>
      `)}
      ${seccion('juegos', '🎮', 'Juegos y evaluación', 'Ruleta, ahorcado, escalera del saber y examen tipo ICFES con estadísticas y diploma', `
        <p class="nota do-juegos-nota">Juegos con un banco de unas 200 preguntas de sismos, clima, El Niño, tectónica, agua y gestión del riesgo; el docente elige cuántas preguntas y el nivel.</p>
        <div class="do-juegos" id="do-juegos-galeria"></div>
        <article class="do-tarjeta do-reto">
          <header class="do-tarjeta-cab"><h3>🏆 Reto final del cuaderno «Clima y sismos»</h3></header>
          <p class="nota">Seis preguntas para cerrar el cuaderno del modo Educativo, con explicación de cada respuesta.</p>
          <div id="do-reto"></div>
        </article>
      `)}
      ${seccion('simulacro', '⏱️', 'Simulacro de evacuación', 'Lista de chequeo, cronómetro por grupos y ruta de la institución en el mapa', `
        <article class="do-tarjeta">
          <header class="do-tarjeta-cab">
            <h3>📝 Lista de chequeo</h3>
            <div class="do-seg" id="do-seg-chequeo" role="group" aria-label="Escenario de la lista">
              ${Object.entries(CHEQUEO).map(([k, v]) => `<button data-esc="${k}" aria-pressed="false">${v.icono} ${v.nombre}</button>`).join('')}
            </div>
          </header>
          <div class="do-chequeo" id="do-chequeo"></div>
          <div class="do-botones">
            <button class="btn-fantasma" id="do-imp-chequeo">🖨️ Imprimir lista</button>
            <button class="btn-fantasma" id="do-reset-chequeo">↺ Desmarcar todo</button>
          </div>
          <p class="do-fuentes">Recomendaciones generales de gestión del riesgo escolar. Siga siempre el Plan Escolar de Gestión del Riesgo de su institución y las orientaciones de la UNGRD y del Consejo Municipal de Gestión del Riesgo.</p>
        </article>

        <div class="do-rejilla" id="do-bloque-crono">
          <article class="do-tarjeta do-crono-tarjeta">
            <header class="do-tarjeta-cab"><h3>⏱️ Cronómetro del simulacro</h3>
              <label class="do-meta">Meta <input type="number" id="do-meta" min="0.5" max="30" step="0.5" inputmode="decimal"> min</label>
            </header>
            <div class="do-crono" id="do-crono" data-estado="listo">
              <svg viewBox="0 0 200 200" aria-hidden="true">
                <circle class="do-anillo-fondo" cx="100" cy="100" r="88"></circle>
                <circle class="do-anillo" id="do-anillo" cx="100" cy="100" r="88" pathLength="100"></circle>
              </svg>
              <div class="do-crono-centro">
                <output class="do-crono-dig" id="do-crono-dig" role="timer" aria-live="off">00:00<small>.0</small></output>
                <span class="do-crono-estado" id="do-crono-estado">Listo para iniciar</span>
              </div>
            </div>
            <div class="do-botones do-centro">
              <button class="btn do-grande" id="do-crono-play">▶ Iniciar</button>
              <button class="btn-fantasma do-grande" id="do-crono-reset">↺ Reiniciar</button>
              <button class="btn-fantasma do-grande" id="do-alarma" title="Tono corto de prueba generado en el navegador">🔔 Alarma</button>
            </div>
            <form class="do-registro-form" id="do-form-grupo" autocomplete="off">
              <label>Grupo <input id="do-grupo" maxlength="14" placeholder="Ej.: 8-2" required></label>
              <label>Estudiantes <input id="do-n" type="number" min="1" max="200" inputmode="numeric" placeholder="32" required></label>
              <label>Tiempo <input id="do-tiempo" placeholder="auto o m:ss" title="Vacío = tiempo actual del cronómetro. También puede escribir 2:15"></label>
              <button class="btn" type="submit">⏱️ Marcar salida</button>
            </form>
            <p class="do-fuentes">Solo códigos de grupo («8-2», «Transición A»), nunca nombres de estudiantes. La meta es un ejemplo configurable, no una norma: acuérdela con el plan de su institución.</p>
          </article>
          <article class="do-tarjeta">
            <header class="do-tarjeta-cab"><h3>📊 Resultados por grupo</h3><span class="etq sim">Registro local</span></header>
            <div class="do-kpis" id="do-kpis"></div>
            <div class="do-grafica"><canvas id="do-graf-sim" aria-label="Tiempos de salida por grupo frente a la meta"></canvas></div>
            <div class="do-tabla-envoltura"><table class="do-tabla" id="do-tabla"></table></div>
            <div class="do-botones">
              <button class="btn-fantasma" id="do-csv">⬇️ Exportar CSV</button>
              <button class="btn-fantasma" id="do-imp-registro">🖨️ Imprimir registro</button>
              <button class="btn-fantasma" id="do-borrar-registro">🗑️ Nuevo simulacro</button>
            </div>
          </article>
        </div>

        <article class="do-tarjeta do-ruta">
          <header class="do-tarjeta-cab"><h3>🗺️ Ruta de evacuación de mi institución</h3><span class="etq sim">Simulación educativa</span></header>
          <div class="do-ruta-fila">
            <label class="campo">Institución<select id="do-inst"></select></label>
            <div class="campo">Escenario
              <div class="do-seg" id="do-seg-ruta" role="group" aria-label="Escenario de la ruta">
                <button data-esc="sismo" aria-pressed="false">🌎 Sismo</button><button data-esc="inundacion" aria-pressed="false">🌊 Inundación</button>
              </div>
            </div>
            <button class="btn do-grande" id="do-ruta">🚨 Simular la ruta de mi institución</button>
          </div>
          <p class="do-fuentes">Calcula a pie la ruta hacia el sitio seguro más rápido y la anima sobre el mapa (pestaña 🚨 Evacuar). Los destinos no son oficiales: contraste con el plan escolar y municipal.</p>
        </article>
      `)}
      ${seccion('secuencias', '📚', 'Secuencias didácticas listas', 'Tres propuestas conectadas con la app y con el Plan de Área de Ciencias Naturales 2027 (I.E. María Auxiliadora)', `
        <div class="do-pestanas-sec" id="do-pestanas-sec" role="tablist" aria-label="Secuencias">
          ${SECUENCIAS.map((s) => `<button role="tab" data-sec="${s.id}" style="--c:${s.color}" aria-selected="false"><span aria-hidden="true">${s.icono}</span><b>${s.titulo}</b><small>Grado ${s.grado}</small></button>`).join('')}
        </div>
        <div id="do-secuencia"></div>
      `)}
      ${seccion('rubrica', '✅', 'Rúbrica rápida', 'Escala institucional: Superior 4,6–5,0 · Alto 4,0–4,5 · Básico 3,0–3,9 · Bajo 1,0–2,9', `
        <div class="do-rejilla do-rejilla-rubrica">
          <article class="do-tarjeta">
            <div class="do-rub-cab">
              <label class="campo">Equipo o grupo<input class="campo-txt" id="do-rub-equipo" maxlength="30" placeholder="Ej.: Equipo 3 · 9-2"></label>
              <label class="campo">Actividad<select id="do-rub-sec">${SECUENCIAS.map((s) => `<option value="${s.id}">${s.icono} ${s.titulo}</option>`).join('')}<option value="otra">Otra actividad</option></select></label>
            </div>
            <div class="do-criterios" id="do-criterios"></div>
          </article>
          <article class="do-tarjeta do-resultado">
            <div class="do-medidor" id="do-medidor">
              <svg viewBox="0 0 200 110" aria-hidden="true"><path class="do-medidor-fondo" d="M15 100 A85 85 0 0 1 185 100" pathLength="100"/><path class="do-medidor-arco" id="do-medidor-arco" d="M15 100 A85 85 0 0 1 185 100" pathLength="100"/></svg>
              <div class="do-medidor-centro"><b id="do-nota">—</b><span id="do-desempeno">Marque los criterios</span></div>
            </div>
            <p class="do-suave do-centro-txt" id="do-rub-info" aria-live="polite"></p>
            <div class="do-botones do-centro">
              <button class="btn" id="do-rub-guardar">💾 Guardar en la lista</button>
              <button class="btn-fantasma" id="do-rub-copiar">📋 Copiar</button>
              <button class="btn-fantasma" id="do-rub-imp">🖨️ Imprimir</button>
              <button class="btn-fantasma" id="do-rub-reset">↺ Limpiar</button>
            </div>
            <div class="do-tabla-envoltura"><table class="do-tabla" id="do-historial"></table></div>
            <p class="do-fuentes">Nota = promedio simple de los criterios valorados, redondeado a décimas. Al marcar un nivel se asigna un valor sugerido (Superior 4,8 · Alto 4,3 · Básico 3,5 · Bajo 2,0) que puede ajustar en la casilla. Criterios y escala del Plan de Área CN 2027.</p>
          </article>
        </div>
      `)}
      ${seccion('imprimir', '🖨️', 'Imprimir y exportar', 'Hojas limpias en fondo blanco para llevar al aula o archivar', `
        <div class="do-imp-rejilla">
          ${SECUENCIAS.map((s) => `<button class="do-imp-op" data-imp="sec:${s.id}" style="--c:${s.color}"><span aria-hidden="true">${s.icono}</span><b>Secuencia</b><small>${s.titulo}</small></button>`).join('')}
          <button class="do-imp-op" data-imp="chequeo:sismo" style="--c:#f97316"><span aria-hidden="true">🌎</span><b>Lista de chequeo</b><small>Sismo</small></button>
          <button class="do-imp-op" data-imp="chequeo:inundacion" style="--c:#38bdf8"><span aria-hidden="true">🌊</span><b>Lista de chequeo</b><small>Inundación</small></button>
          <button class="do-imp-op" data-imp="registro" style="--c:#a78bfa"><span aria-hidden="true">⏱️</span><b>Registro</b><small>del simulacro</small></button>
          <button class="do-imp-op" data-imp="rubrica" style="--c:#22c55e"><span aria-hidden="true">✅</span><b>Rúbrica</b><small>con la valoración actual</small></button>
          <button class="do-imp-op" data-imp="csv" style="--c:#2dd4bf"><span aria-hidden="true">⬇️</span><b>CSV</b><small>tiempos del simulacro</small></button>
        </div>
        <p class="do-fuentes">En el diálogo de impresión puede elegir «Guardar como PDF».</p>
      `)}
    `;

    /* ---------------- Navegación hacia otras partes de la app ---------------- */
    const subir = (sel) => document.querySelector(sel)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const irA = {
      educativo: () => document.querySelector('.modo[data-modo="educativo"]')?.click(),
      cientifico: () => document.querySelector('.modo[data-modo="cientifico"]')?.click(),
      evac: () => ctx.verEnMapa(() => App.pestana('evac')),
      lab: () => ctx.verEnMapa(() => App.pestana('lab')),
      obs: () => ctx.verEnMapa(() => App.pestana('obs')),
      crono: () => subir('#do-bloque-crono'),
      rubrica: () => subir('#docente-rubrica'),
      juegos: () => subir('#docente-juegos'),
    };
    const ETQ_ACCION = { educativo: '🎓 Modo Educativo', cientifico: '🔬 Modo Científico', evac: '🚨 Pestaña Evacuar', lab: '🧪 Laboratorio de ondas', obs: '📈 Datos del observatorio', crono: '⏱️ Ir al cronómetro', rubrica: '✅ Ir a la rúbrica', juegos: '🎮 Evaluar con un juego' };
    const preguntarIA = (texto) => ctx.verEnMapa(() => App.preguntar(texto));

    /* ======================= 4.0 JUEGOS (delegado a js/juegos.js) ======================= */
    const galeria = $('#do-juegos-galeria');
    try {
      if (typeof Juegos !== 'undefined' && Juegos.galeria) Juegos.galeria(galeria);
      else galeria.innerHTML = '<p class="nota">Los juegos se están cargando…</p>';
    } catch (e) {
      console.error(e);
      galeria.innerHTML = '<p class="nota">No se pudieron mostrar los juegos.</p>';
    }

    // Reto final del cuaderno: vive en js/modo-educativo.js y se monta aquí (la evaluación va en el panel docente).
    const reto = $('#do-reto');
    if (typeof ModoEducativo !== 'undefined' && ModoEducativo.montarReto) {
      try { ModoEducativo.montarReto(reto); } catch (e) { console.error(e); reto.innerHTML = '<p class="nota">No se pudo mostrar el reto.</p>'; }
    } else reto.closest('.do-reto').hidden = true;

    /* ======================= 4.1 HOY EN EL AULA ======================= */
    let ultimo = null;
    function pintarHoy() {
      const f = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
      $('#do-fecha').textContent = f.charAt(0).toUpperCase() + f.slice(1);   // «Sábado, 19 de diciembre de 2026»
      const cond = leerCondiciones(ctx.datos, hoyISO(), Date.now());
      const rec = recomendaciones(cond);
      ultimo = { cond, rec };
      const c = cond.clima;

      // Semáforo general (la luz encendida es el peor nivel de los indicadores)
      $$('#do-semaforo i').forEach((l) => l.classList.toggle('do-encendida', l.dataset.luz === rec.general));
      const VEREDICTO = {
        verde: ['Jornada normal', 'Las condiciones de hoy no exigen cambios en la jornada.'],
        amarillo: ['Jornada con precauciones', 'Ajuste algunas actividades según las recomendaciones.'],
        rojo: ['Jornada con cuidados especiales', 'Hay al menos una condición exigente: revise las recomendaciones antes de las actividades al aire libre.'],
        gris: ['Sin datos suficientes', 'Todavía no llegan los datos del clima o no hay conexión.'],
      }[rec.general];
      $('#do-semaforo').setAttribute('aria-label', `Semáforo del día: ${VEREDICTO[0]}`);
      $('#do-veredicto').textContent = VEREDICTO[0];
      $('#do-veredicto').style.color = COLOR[rec.general];
      $('#do-veredicto-txt').textContent = VEREDICTO[1];

      // Indicadores
      const tPico = c ? maxDato(c.tmax, c.ahora) : null;
      const uvPico = c ? maxDato(c.uvMax, c.uvAhora) : null;
      const s7 = cond.sismos7;
      const ind = (ico, titulo, nv, valor, detalle, fuente) => `
        <article class="do-ind" style="--c:${COLOR[nv.nivel]}">
          <div class="do-ind-cab"><span aria-hidden="true">${ico}</span>${titulo}<i class="do-punto" aria-hidden="true"></i></div>
          <b class="do-ind-valor">${valor}</b>
          <span class="do-ind-etq">${esc(nv.texto)}</span>
          <small>${detalle}</small>
          <span class="do-ind-fuente">${fuente}</span>
        </article>`;
      const sinClima = 'Sin conexión o cargando';
      $('#do-inds').innerHTML = [
        ind('🌡️', 'Calor', rec.calor, tPico != null ? `${num(tPico, 0)} °C` : '—', c ? `Máx. hoy ${num(c.tmax, 0)} °C · ahora ${num(c.ahora, 0)} °C${c.humedad != null ? ` · HR ${num(c.humedad, 0)} %` : ''}` : sinClima, 'Open-Meteo · pronóstico'),
        ind('☀️', 'Índice UV', rec.uv, uvPico != null ? num(uvPico, 0) : '—', c ? `Máx. hoy ${num(c.uvMax, 0)} · ahora ${num(c.uvAhora, 0)}` : sinClima, 'Open-Meteo · categorías OMS'),
        ind('🌧️', 'Lluvia', rec.lluvia, c && c.lluvia != null ? `${num(c.lluvia, 0)} %` : '—', c ? `Probabilidad máx. hoy${c.lluviaMm != null ? ` · ${num(c.lluviaMm, 1)} mm previstos` : ''}` : sinClima, 'Open-Meteo · pronóstico'),
        ind('🌊', 'El Niño / La Niña', rec.oni, cond.oni ? `${cond.oni.oni > 0 ? '+' : ''}${num(cond.oni.oni, 2)} °C` : '—', cond.oni ? `ONI del trimestre ${esc(cond.oni.temporada)} ${cond.oni.anio} (último publicado)` : 'Sin datos', 'NOAA CPC · trimestral'),
        ind('🌎', 'Sismos · 7 días', rec.sis, s7 ? String(s7.length) : '—', s7?.length ? `Último: M ${num(s7[0].mag, 1)} · ${esc(s7[0].lugar || '')} · ${new Date(s7[0].tiempo).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' })}` : 'M≥4 a menos de 200 km de Cartago', 'USGS · informativo'),
      ].join('');
      $('#do-recos').innerHTML = rec.r.map((x) => `<li><span aria-hidden="true">${x.icono}</span>${esc(x.texto)}</li>`).join('');
    }
    pintarHoy();
    ctx.alVolverDatos(() => pintarHoy());   // el clima y el río llegan después (asíncronos)
    $('#do-refrescar').onclick = () => { pintarHoy(); ctx.toast('🔄 Datos del día actualizados'); };
    $('#do-aviso').onclick = () => {
      const tema = temaAviso(ultimo?.rec);
      ctx.verEnMapa(() => {
        if (typeof Avisos !== 'undefined' && Avisos.preparar) {
          Avisos.preparar({ institucion: estado.inst, audiencia: 'acudientes', tema }, false);
          const txt = document.getElementById('txtAviso');
          if (txt && !txt.value.trim()) document.getElementById('btnPlantilla')?.click();   // plantilla con los datos de hoy; no pisa un borrador
        } else App.pestana('avisos');
      });
    };
    $('#do-ia-hoy').onclick = () => {
      const c = ultimo?.cond?.clima, o = ultimo?.cond?.oni;
      const datos = [c ? `máxima ${num(c.tmax, 0)} °C, UV máximo ${num(c.uvMax, 0)}, probabilidad de lluvia ${num(c.lluvia, 0)} %` : null, o ? `ONI ${num(o.oni, 2)} (${o.temporada} ${o.anio})` : null].filter(Boolean).join('; ');
      preguntarIA(`Soy docente en Cartago. Con los datos de hoy (${datos || 'los que tengas'}), ¿qué recomendaciones concretas das para la jornada escolar y las actividades al aire libre?`);
    };

    /* ======================= 4.2 LISTA DE CHEQUEO ======================= */
    function pintarChequeo() {
      const e = estado.escChequeo, d = CHEQUEO[e];
      $$('#do-seg-chequeo button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.esc === e)));
      $('#do-chequeo').innerHTML = FASES.map((f) => {
        const items = d[f.id];
        const hechos = items.filter((_, i) => estado.checks[`${e}-${f.id}-${i}`]).length;
        return `
          <div class="do-fase" data-fase="${f.id}">
            <div class="do-fase-cab"><b>${f.icono} ${f.nombre}</b><span>${hechos}/${items.length}</span></div>
            <div class="do-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${hechos}" aria-label="Avance ${f.nombre}"><i style="width:${(100 * hechos) / items.length}%"></i></div>
            <ul>${items.map((t, i) => {
              const k = `${e}-${f.id}-${i}`;
              return `<li><label class="do-check"><input type="checkbox" data-k="${k}" ${estado.checks[k] ? 'checked' : ''}><span>${esc(t)}</span></label></li>`;
            }).join('')}</ul>
          </div>`;
      }).join('');
    }
    $('#do-seg-chequeo').onclick = (ev) => {
      const b = ev.target.closest('button[data-esc]'); if (!b) return;
      estado.escChequeo = b.dataset.esc; guardar({ escChequeo: estado.escChequeo }); pintarChequeo();
    };
    $('#do-chequeo').onchange = (ev) => {
      const k = ev.target.dataset?.k; if (!k) return;
      if (ev.target.checked) estado.checks[k] = true; else delete estado.checks[k];
      guardar({ checks: estado.checks }); pintarChequeo();
      cuerpo.querySelector(`input[data-k="${k}"]`)?.focus();
    };
    $('#do-reset-chequeo').onclick = () => {
      const e = estado.escChequeo;
      Object.keys(estado.checks).forEach((k) => { if (k.startsWith(`${e}-`)) delete estado.checks[k]; });
      guardar({ checks: estado.checks }); pintarChequeo();
    };
    pintarChequeo();

    /* ======================= 4.3 CRONÓMETRO ======================= */
    const crono = estado.crono;
    // El tiempo SIEMPRE se calcula con Date.now(): sigue siendo exacto si se minimiza el modo o se bloquea la pantalla.
    const tCrono = () => crono.acumulado + (crono.corriendo && crono.inicio ? Date.now() - crono.inicio : 0);
    const metaSeg = () => estado.metaMin * 60;
    let ultimoTexto = '';
    function pintarCrono() {
      const t = tCrono(), f = fmtCrono(t), frac = t / (metaSeg() * 1000);
      $('#do-crono-dig').innerHTML = `${f.mmss}<small>.${f.decima}</small>`;
      $('#do-anillo').style.strokeDashoffset = String(100 - Math.min(1, frac) * 100);
      const est = !crono.corriendo && t === 0 ? 'listo' : frac > 1 ? 'excede' : frac > 0.8 ? 'alerta' : 'ok';
      $('#do-crono').dataset.estado = est;
      let txt;
      if (est === 'listo') txt = `Meta: ${fmtMeta(estado.metaMin)} min`;
      else if (est === 'excede') txt = `+${fmtMinSeg(t / 1000 - metaSeg())} sobre la meta`;
      else txt = `Faltan ${fmtMinSeg(metaSeg() - t / 1000)} para la meta`;
      if (!crono.corriendo && t > 0) txt = `⏸ En pausa · ${txt}`;
      if (txt !== ultimoTexto) { $('#do-crono-estado').textContent = txt; ultimoTexto = txt; }
      $('#do-crono-play').textContent = crono.corriendo ? '⏸ Pausar' : t > 0 ? '▶ Reanudar' : '▶ Iniciar';
    }
    const guardarCrono = () => guardar({ crono });
    $('#do-crono-play').onclick = () => {
      if (crono.corriendo) { crono.acumulado += Date.now() - crono.inicio; crono.corriendo = false; crono.inicio = null; }
      else { crono.inicio = Date.now(); crono.corriendo = true; }
      guardarCrono(); pintarCrono();
    };
    $('#do-crono-reset').onclick = () => {
      if (tCrono() > 0 && !confirm('¿Reiniciar el cronómetro a 00:00? El registro de grupos se conserva.')) return;
      Object.assign(crono, { inicio: null, acumulado: 0, corriendo: false }); guardarCrono(); pintarCrono();
    };
    $('#do-meta').value = estado.metaMin;
    $('#do-meta').onchange = (ev) => {
      const v = parseFloat(String(ev.target.value).replace(',', '.'));
      if (!(v >= 0.5 && v <= 30)) { ev.target.value = estado.metaMin; return ctx.toast('La meta debe estar entre 0,5 y 30 minutos.'); }
      estado.metaMin = v; guardar({ metaMin: v }); pintarCrono(); pintarRegistro();
    };
    ctx.animar(() => { if (crono.corriendo) pintarCrono(); });
    pintarCrono();

    /** Tono de alarma corto (Web Audio, sin archivos externos). */
    $('#do-alarma').onclick = () => {
      try {
        const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC();
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'square'; o.connect(g); g.connect(ac.destination);
        const t0 = ac.currentTime;
        for (let i = 0; i < 6; i++) o.frequency.setValueAtTime(i % 2 ? 660 : 880, t0 + i * 0.25);
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.05);
        g.gain.setValueAtTime(0.18, t0 + 1.4); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);
        o.start(t0); o.stop(t0 + 1.6); o.onended = () => ac.close();
      } catch { ctx.toast('Este navegador no permite reproducir el tono.'); }
    };

    /* ---- Registro por grupo ---- */
    $('#do-form-grupo').onsubmit = (ev) => {
      ev.preventDefault();
      const grupo = $('#do-grupo').value.trim().slice(0, 14);
      const n = parseInt($('#do-n').value, 10);
      const manual = $('#do-tiempo').value.trim();
      let seg = manual ? parseTiempo(manual) : tCrono() / 1000;
      if (!grupo) return ctx.toast('Escriba el código del grupo (p. ej. 8-2).');
      if (!(n > 0)) return ctx.toast('Escriba el número de estudiantes del grupo.');
      if (seg == null) return ctx.toast('Tiempo no válido: use m:ss (p. ej. 2:15) o segundos.');
      if (!(seg > 0)) return ctx.toast('Inicie el cronómetro o escriba el tiempo de salida.');
      // Advertencia de privacidad: «Palabra Palabra» puede ser un nombre de persona.
      if (/^[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,}\s+[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,}$/.test(grupo) && !/^(grupo|grado|sexto|s[eé]ptimo|octavo|noveno|d[eé]cimo|once|transici[oó]n|primero|segundo|tercero|cuarto|quinto)\b/i.test(grupo)) {
        ctx.toast('🔒 Recuerde: registre el código del grupo, no nombres de estudiantes.', 4500);
      }
      seg = Math.round(seg * 10) / 10;
      estado.registros.push({ grupo, n, seg });
      guardar({ registros: estado.registros });
      $('#do-grupo').value = ''; $('#do-n').value = ''; $('#do-tiempo').value = '';
      $('#do-grupo').focus();
      pintarRegistro();
      ctx.toast(`✅ ${grupo}: ${fmtMinSeg(seg)} ${seg <= metaSeg() ? '(dentro de la meta)' : '(supera la meta)'}`);
    };
    function pintarRegistro() {
      const regs = estado.registros, meta = metaSeg(), s = estadisticasSimulacro(regs, meta);
      const kpi = (v, t) => `<div class="do-kpi"><b>${v}</b><small>${t}</small></div>`;
      $('#do-kpis').innerHTML = s
        ? kpi(s.grupos, 'grupos') + kpi(s.estudiantes, 'estudiantes') + kpi(fmtMinSeg(s.maxSeg), 'tiempo total') + kpi(fmtMinSeg(s.promSeg), 'promedio') + kpi(`${s.pct} %`, 'grupos en la meta') + kpi(s.flujo ? num(s.flujo, 0) : '—', 'estudiantes / min')
        : '<p class="do-suave">Aún no hay grupos registrados. Inicie el cronómetro y marque la salida de cada grupo al llegar al punto de encuentro.</p>';
      $('#do-tabla').innerHTML = regs.length ? `
        <thead><tr><th>#</th><th>Grupo</th><th>Estudiantes</th><th>Tiempo</th><th>Meta</th><th><span class="do-oculto">Quitar</span></th></tr></thead>
        <tbody>${regs.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.grupo)}</td><td>${r.n}</td><td>${fmtMinSeg(r.seg)}</td>
          <td>${r.seg <= meta ? '<span class="do-ok">✅ Cumple</span>' : '<span class="do-no">⚠️ Supera</span>'}</td>
          <td><button class="do-quitar" data-i="${i}" aria-label="Quitar ${esc(r.grupo)}">✕</button></td></tr>`).join('')}</tbody>` : '';
      // Gráfica: barras por grupo + línea de la meta (dataset de línea constante; sin plugins).
      const lienzo = $('#do-graf-sim');
      lienzo.parentElement.hidden = !regs.length;
      if (!regs.length) { const ch = typeof Chart !== 'undefined' && Chart.getChart(lienzo); if (ch) ch.destroy(); return; }
      const etiquetas = regs.map((r) => r.grupo), mins = regs.map((r) => +(r.seg / 60).toFixed(2));
      ctx.grafica(lienzo, {
        type: 'bar',
        data: {
          labels: etiquetas,
          datasets: [
            { type: 'bar', label: 'Tiempo de salida (min)', data: mins, borderRadius: 6, backgroundColor: regs.map((r) => (r.seg <= meta ? 'rgba(34,197,94,0.75)' : 'rgba(239,68,68,0.75)')) },
            { type: 'line', label: `Meta (${fmtMeta(estado.metaMin)} min)`, data: etiquetas.map(() => estado.metaMin), borderColor: '#fbbf24', borderDash: [6, 4], borderWidth: 2, pointRadius: etiquetas.length < 2 ? 4 : 0, fill: false },
          ],
        },
        options: {
          scales: { y: { beginAtZero: true, title: { display: true, text: 'minutos' } }, x: {} },
          plugins: { tooltip: { callbacks: { label: (c) => (c.datasetIndex === 0 ? `${fmtMinSeg(regs[c.dataIndex].seg)} · ${regs[c.dataIndex].n} estudiantes` : `Meta: ${fmtMeta(estado.metaMin)} min`) } } },
        },
      });
    }
    $('#do-tabla').onclick = (ev) => {
      const b = ev.target.closest('.do-quitar'); if (!b) return;
      estado.registros.splice(+b.dataset.i, 1); guardar({ registros: estado.registros }); pintarRegistro();
    };
    $('#do-borrar-registro').onclick = () => {
      if (!estado.registros.length) return;
      if (!confirm('¿Borrar el registro de grupos y reiniciar el cronómetro para un nuevo simulacro? Exporte o imprima antes si lo necesita.')) return;
      estado.registros = []; Object.assign(crono, { inicio: null, acumulado: 0, corriendo: false });
      guardar({ registros: [], crono }); pintarRegistro(); pintarCrono();
    };
    /** CSV con «;» y BOM (abre bien en Excel con configuración regional de Colombia). Archivo generado localmente. */
    function exportarCSV() {
      if (!estado.registros.length) return ctx.toast('No hay grupos registrados para exportar.');
      const meta = metaSeg();
      const filas = [['grupo', 'estudiantes', 'tiempo_s', 'tiempo', 'cumple_meta', 'meta_min'],
        ...estado.registros.map((r) => [r.grupo, r.n, String(r.seg).replace('.', ','), fmtMinSeg(r.seg), r.seg <= meta ? 'sí' : 'no', String(estado.metaMin).replace('.', ',')])];
      const csv = '\uFEFF' + filas.map((f) => f.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      a.download = `simulacro_${hoyISO()}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    $('#do-csv').onclick = exportarCSV;
    pintarRegistro();

    /* ======================= 4.4 RUTA DE LA INSTITUCIÓN ======================= */
    function llenarInstituciones() {
      const feats = ctx.datos?.instituciones?.features || [];
      const grupos = {};
      feats.forEach((f) => { const n = f.properties.nivel || 'Otras'; (grupos[n] = grupos[n] || []).push(f.properties.nombre); });
      $('#do-inst').innerHTML = '<option value="">— Elegir colegio o universidad —</option>' + Object.entries(grupos).map(([nivel, nombres]) =>
        `<optgroup label="${esc(nivel)}">${nombres.sort((a, b) => a.localeCompare(b, 'es')).map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</optgroup>`).join('');
      $('#do-inst').value = estado.inst;
      if ($('#do-inst').value !== estado.inst) $('#do-inst').value = '';
    }
    llenarInstituciones();
    ctx.alVolverDatos(() => { if ($('#do-inst').options.length <= 1) llenarInstituciones(); });
    $('#do-inst').onchange = (ev) => { estado.inst = ev.target.value; guardar({ inst: estado.inst }); };
    const pintarSegRuta = () => $$('#do-seg-ruta button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.esc === estado.escRuta)));
    $('#do-seg-ruta').onclick = (ev) => { const b = ev.target.closest('button[data-esc]'); if (!b) return; estado.escRuta = b.dataset.esc; guardar({ escRuta: estado.escRuta }); pintarSegRuta(); };
    pintarSegRuta();
    $('#do-ruta').onclick = () => {
      const nombre = estado.inst;
      if (!nombre) return ctx.toast('Elija primero una institución.');
      if (typeof Evacuacion === 'undefined') return ctx.toast('El simulador de evacuación no está disponible.');
      const escenario = estado.escRuta;
      ctx.verEnMapa(() => {
        const ok = Evacuacion.origenDesdeInstitucion(nombre);
        if (!ok) return ctx.toast(`No encontré «${nombre}» en el mapa.`);
        // origenDesdeInstitucion busca por coincidencia parcial: avisar si eligió otra institución.
        if (ok !== nombre) ctx.toast(`Partida: «${ok}» (la coincidencia más cercana a «${nombre}»).`, 4500);
        Evacuacion.configurar({ modo: 'pie', destino: 'seguro' });   // no heredar un carro o un destino de una simulación anterior
        Promise.resolve().then(() => Evacuacion.simular(escenario)).catch((e) => ctx.toast(`❌ No se pudo simular la ruta: ${e?.message || 'sin conexión'}`, 4500));
      });
    };

    /* ======================= 4.5 SECUENCIAS ======================= */
    function ejemploClima() {
      const serie = ctx.datos?.oni?.serie;
      if (!serie?.length) return 'Cuando cargue la serie ONI aparecerán aquí los episodios más intensos del catálogo.';
      const fila = (x) => `${esc(x.temporada)} ${x.anio}: ${x.oni > 0 ? '+' : ''}${num(x.oni, 2)} °C`;
      const ninos = picosOni(serie, 3, 1), ninas = picosOni(serie, 2, -1), u = serie[serie.length - 1];
      return `Picos de El Niño en la serie (${serie[0].anio}–${u.anio}): ${ninos.map(fila).join(' · ')}.<br>Picos de La Niña: ${ninas.map(fila).join(' · ')}.<br>Último valor publicado: ${fila(u)} → ${esc(nivelOni(u.oni).texto)}.<br><small>Trimestres móviles: p. ej. SON = septiembre–octubre–noviembre. Fuente: NOAA CPC (archivo de la app).</small>`;
    }
    const tituloEjemplo = (s) => (s.id === 'clima' ? 'Datos reales para la clase' : 'Ejemplo resuelto y verificado');
    function htmlSecuencia(s) {
      const total = s.momentos.reduce((a, m) => a + m.min, 0);
      return `
        <article class="do-secuencia" style="--c:${s.color}">
          <header class="do-secuencia-cab">
            <span class="do-secuencia-ico" aria-hidden="true">${s.icono}</span>
            <div><h3>${s.titulo}</h3>
              <div class="do-chips"><span>🎓 Grado ${s.grado}</span><span>🗓️ ${s.periodo}</span><span>⏳ ${s.duracion}</span></div></div>
          </header>
          <p class="do-proposito"><b>Propósito.</b> ${esc(s.proposito)}</p>
          <blockquote class="do-pregunta">❓ ${esc(s.pregunta)}</blockquote>
          <div class="do-sec-cuerpo">
            <ol class="do-momentos">
              ${s.momentos.map((m) => `
                <li>
                  <div class="do-momento-cab"><span aria-hidden="true">${m.icono}</span><b>${m.fase}</b><small>${m.min} min</small></div>
                  <div class="do-momento-barra" aria-hidden="true"><i style="width:${(100 * m.min) / total}%"></i></div>
                  <p>${esc(m.texto)}</p>
                  ${m.acciones ? `<div class="do-botones">${m.acciones.map((a) => `<button class="btn-fantasma do-mini" data-ir="${a}">${ETQ_ACCION[a]}</button>`).join('')}</div>` : ''}
                </li>`).join('')}
            </ol>
            <div class="do-sec-lado">
              <div class="do-caja do-ejemplo"><b>🧮 ${tituloEjemplo(s)}</b><p>${s.ejemplo || ejemploClima()}</p></div>
              <div class="do-caja"><b>📌 Evidencias de aprendizaje</b><ul>${s.evidencias.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>
              <div class="do-caja do-plan"><b>🔗 Plan de Área CN 2027 · ${esc(s.plan.ref)}</b>
                ${s.plan.citas.map((c) => `<p><small>${esc(c.tipo)}</small>«${esc(c.texto)}»</p>`).join('')}
                <p class="do-plan-nota">${esc(s.plan.nota)}</p></div>
            </div>
          </div>
          <div class="do-botones">
            <button class="btn" data-imp="sec:${s.id}">🖨️ Imprimir secuencia</button>
            <button class="btn-fantasma" data-ir="juegos">🎮 Evaluar con un juego</button>
            <button class="btn-fantasma" data-ir="rubrica">✅ Evaluar con la rúbrica</button>
            <button class="btn-fantasma" data-ia="${s.id}">✨ Ideas con VIVA IA</button>
          </div>
        </article>`;
    }
    function pintarSecuencia() {
      const s = SECUENCIAS.find((x) => x.id === estado.secuencia) || SECUENCIAS[0];
      $$('#do-pestanas-sec button').forEach((b) => { const on = b.dataset.sec === s.id; b.setAttribute('aria-selected', String(on)); b.classList.toggle('do-activo', on); });
      $('#do-secuencia').innerHTML = htmlSecuencia(s);
    }
    $('#do-pestanas-sec').onclick = (ev) => {
      const b = ev.target.closest('button[data-sec]'); if (!b) return;
      estado.secuencia = b.dataset.sec; guardar({ secuencia: estado.secuencia }); pintarSecuencia();
    };
    pintarSecuencia();

    // Delegación: botones «ir a», «IA» e «imprimir» de todo el modo (no interfiere con la galería de juegos).
    cuerpo.addEventListener('click', (ev) => {
      if (ev.target.closest('#do-juegos-galeria')) return;
      const ir = ev.target.closest('[data-ir]');
      if (ir && irA[ir.dataset.ir]) { irA[ir.dataset.ir](); return; }
      const ia = ev.target.closest('[data-ia]');
      if (ia) { const s = SECUENCIAS.find((x) => x.id === ia.dataset.ia); if (s) preguntarIA(s.ia); return; }
      const imp = ev.target.closest('[data-imp]');
      if (imp) imprimirOpcion(imp.dataset.imp);
    });

    /* ======================= 4.6 RÚBRICA ======================= */
    const R = estado.rubrica;
    $('#do-rub-equipo').value = R.equipo || '';
    $('#do-rub-sec').value = R.secuencia || SECUENCIAS[0].id;
    $('#do-criterios').innerHTML = CRITERIOS.map((c, i) => `
      <div class="do-criterio" data-i="${i}">
        <div class="do-criterio-txt"><b>${i + 1}. ${c.nombre}</b><small>${c.observar}</small></div>
        <div class="do-niveles" role="group" aria-label="Nivel en ${c.nombre}">
          ${NIVELES.map((n) => `<button data-nivel="${n.id}" style="--c:${n.color}" aria-pressed="false" title="${n.nombre} (${num(n.min)}–${num(n.max)})">${n.nombre}</button>`).join('')}
          <input type="number" min="1" max="5" step="0.1" inputmode="decimal" aria-label="Valor de ${c.nombre}" placeholder="—">
        </div>
      </div>`).join('');
    const guardarRub = () => guardar({ rubrica: R });
    function pintarRubrica() {
      $$('.do-criterio').forEach((fila) => {
        const v = R.valores[+fila.dataset.i], nv = v == null ? null : desempenoDe(v);
        fila.querySelectorAll('button[data-nivel]').forEach((b) => b.setAttribute('aria-pressed', String(!!nv && b.dataset.nivel === nv.id)));
        const inp = fila.querySelector('input');
        if (document.activeElement !== inp) inp.value = v == null ? '' : v.toFixed(1);
      });
      const res = notaRubrica(R.valores);
      const arco = $('#do-medidor-arco');
      arco.style.strokeDashoffset = String(100 - (res.nota ? ((res.nota - 1) / 4) * 100 : 0));
      arco.style.stroke = res.desempeno ? res.desempeno.color : 'transparent';
      $('#do-nota').textContent = res.nota == null ? '—' : num(res.nota, 1);
      $('#do-desempeno').textContent = res.desempeno ? `Desempeño ${res.desempeno.nombre}` : 'Marque los criterios';
      $('#do-desempeno').style.color = res.desempeno ? res.desempeno.color : '';
      $('#do-rub-info').textContent = `${res.completos} de ${CRITERIOS.length} criterios valorados${res.completos && res.completos < CRITERIOS.length ? ' (la nota promedia solo los valorados)' : ''}.`;
      pintarHistorial();
    }
    $('#do-criterios').onclick = (ev) => {
      const b = ev.target.closest('button[data-nivel]'); if (!b) return;
      const i = +b.closest('.do-criterio').dataset.i, n = NIVELES.find((x) => x.id === b.dataset.nivel);
      R.valores[i] = b.getAttribute('aria-pressed') === 'true' ? null : n.valor;   // segundo clic en el mismo nivel = desmarcar
      guardarRub(); pintarRubrica();
    };
    $('#do-criterios').onchange = (ev) => {
      if (ev.target.tagName !== 'INPUT') return;
      const i = +ev.target.closest('.do-criterio').dataset.i, v = parseFloat(String(ev.target.value).replace(',', '.'));
      R.valores[i] = isFinite(v) ? limitarNota(v) : null;
      ev.target.value = R.valores[i] == null ? '' : R.valores[i].toFixed(1);
      guardarRub(); pintarRubrica();
    };
    $('#do-rub-equipo').oninput = (ev) => { R.equipo = ev.target.value.slice(0, 30); guardarRub(); };
    $('#do-rub-sec').onchange = (ev) => { R.secuencia = ev.target.value; guardarRub(); };
    $('#do-rub-reset').onclick = () => { R.valores = CRITERIOS.map(() => null); R.equipo = ''; $('#do-rub-equipo').value = ''; guardarRub(); pintarRubrica(); };
    const nombreActividad = (id) => SECUENCIAS.find((s) => s.id === id)?.titulo || 'Otra actividad';
    function textoRubrica() {
      const res = notaRubrica(R.valores);
      return [`Rúbrica · ${nombreActividad(R.secuencia)}${R.equipo ? ` · ${R.equipo}` : ''}`,
        ...CRITERIOS.map((c, i) => `${i + 1}. ${c.nombre}: ${R.valores[i] == null ? 'sin valorar' : `${num(R.valores[i], 1)} (${desempenoDe(R.valores[i]).nombre})`}`),
        `Nota: ${res.nota == null ? '—' : num(res.nota, 1)} · Desempeño ${res.desempeno?.nombre || '—'}`].join('\n');
    }
    $('#do-rub-copiar').onclick = async () => {
      try { await navigator.clipboard.writeText(textoRubrica()); ctx.toast('📋 Resultado copiado'); } catch { ctx.toast('No se pudo copiar en este navegador.'); }
    };
    $('#do-rub-guardar').onclick = () => {
      const res = notaRubrica(R.valores);
      if (res.nota == null) return ctx.toast('Valore al menos un criterio.');
      estado.historial.unshift({ equipo: R.equipo || 'Sin nombre', actividad: nombreActividad(R.secuencia), nota: res.nota, desempeno: res.desempeno.nombre, completos: res.completos, fecha: hoyISO() });
      estado.historial = estado.historial.slice(0, 60);
      guardar({ historial: estado.historial }); pintarHistorial();
      ctx.toast(`💾 Guardado: ${num(res.nota, 1)} · ${res.desempeno.nombre}`);
    };
    function pintarHistorial() {
      const h = estado.historial;
      $('#do-historial').innerHTML = h.length ? `
        <caption>Valoraciones guardadas en este navegador</caption>
        <thead><tr><th>Equipo</th><th>Actividad</th><th>Nota</th><th>Desempeño</th><th><span class="do-oculto">Quitar</span></th></tr></thead>
        <tbody>${h.map((x, i) => `<tr><td>${esc(x.equipo)}</td><td>${esc(x.actividad)}</td><td><b>${num(x.nota, 1)}</b></td><td>${esc(x.desempeno)}</td><td><button class="do-quitar" data-h="${i}" aria-label="Quitar">✕</button></td></tr>`).join('')}</tbody>` : '';
    }
    $('#do-historial').onclick = (ev) => {
      const b = ev.target.closest('.do-quitar'); if (!b) return;
      estado.historial.splice(+b.dataset.h, 1); guardar({ historial: estado.historial }); pintarHistorial();
    };
    $('#do-rub-imp').onclick = () => imprimirOpcion('rubrica');
    pintarRubrica();

    /* ======================= 4.7 IMPRESIÓN ======================= */
    $('#do-imp-chequeo').onclick = () => imprimirOpcion(`chequeo:${estado.escChequeo}`);
    $('#do-imp-registro').onclick = () => imprimirOpcion('registro');

    function imprimirOpcion(op) {
      const [tipo, arg] = op.split(':');
      if (tipo === 'csv') return exportarCSV();
      if (tipo === 'sec') {
        const s = SECUENCIAS.find((x) => x.id === arg); if (!s) return;
        return imprimir(`Secuencia didáctica: ${s.titulo}`, `
          <p class="do-imp-meta">Grado ${esc(s.grado)} · ${esc(s.periodo)} · ${esc(s.duracion)}</p>
          <p><b>Propósito.</b> ${esc(s.proposito)}</p>
          <p><b>Pregunta problematizadora.</b> ${esc(s.pregunta)}</p>
          <h2>Momentos</h2>
          <ol>${s.momentos.map((m) => `<li><b>${m.fase} (${m.min} min).</b> ${esc(m.texto)}</li>`).join('')}</ol>
          <h2>${tituloEjemplo(s)}</h2>
          <p>${s.ejemplo || ejemploClima()}</p>
          <h2>Evidencias de aprendizaje</h2>
          <ul>${s.evidencias.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
          <h2>Conexión con el Plan de Área de Ciencias Naturales 2027 (I.E. María Auxiliadora)</h2>
          <p class="do-imp-meta">${esc(s.plan.ref)}</p>
          ${s.plan.citas.map((c) => `<p><i>${esc(c.tipo)}:</i> «${esc(c.texto)}»</p>`).join('')}
          <p class="do-imp-nota">${esc(s.plan.nota)}</p>
          <h2>Valoración</h2>
          <p>Rúbrica institucional de 7 criterios (${CRITERIOS.map((c) => c.nombre).join('; ')}). Escala: Superior 4,6–5,0 · Alto 4,0–4,5 · Básico 3,0–3,9 · Bajo 1,0–2,9.</p>`);
      }
      if (tipo === 'chequeo') {
        const e = CHEQUEO[arg] ? arg : 'sismo', d = CHEQUEO[e];
        return imprimir(`Lista de chequeo del simulacro: ${d.nombre}`, `
          <p class="do-imp-meta">Institución: ${esc(estado.inst) || '______________________________'} · Fecha: ____________ · Responsable: ____________________</p>
          ${FASES.map((f) => `<h2>${f.nombre}</h2><ul class="do-imp-check">${d[f.id].map((t, i) => `<li>${estado.checks[`${e}-${f.id}-${i}`] ? '☑' : '☐'} ${esc(t)}</li>`).join('')}</ul>`).join('')}
          <p class="do-imp-nota">Recomendaciones generales. Siga el Plan Escolar de Gestión del Riesgo de su institución y las orientaciones de la UNGRD y del Consejo Municipal de Gestión del Riesgo. Emergencias: 123.</p>`);
      }
      if (tipo === 'registro') {
        const regs = estado.registros, meta = metaSeg(), s = estadisticasSimulacro(regs, meta);
        if (!s) return ctx.toast('No hay grupos registrados para imprimir.');
        return imprimir('Registro del simulacro de evacuación', `
          <p class="do-imp-meta">Institución: ${esc(estado.inst) || '______________________________'} · Fecha: ${hoyISO()} · Meta: ${fmtMeta(estado.metaMin)} min</p>
          <table><thead><tr><th>#</th><th>Grupo</th><th>Estudiantes</th><th>Tiempo</th><th>Meta</th></tr></thead>
          <tbody>${regs.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.grupo)}</td><td>${r.n}</td><td>${fmtMinSeg(r.seg)}</td><td>${r.seg <= meta ? 'Cumple' : 'Supera'}</td></tr>`).join('')}</tbody></table>
          <p><b>Resumen:</b> ${s.grupos} grupos · ${s.estudiantes} estudiantes · tiempo total ${fmtMinSeg(s.maxSeg)} · promedio ${fmtMinSeg(s.promSeg)} · ${s.pct} % de los grupos dentro de la meta · grupo más lento: ${esc(s.lento)}.</p>
          <h2>Observaciones y acciones de mejora</h2><div class="do-imp-lineas"></div>`);
      }
      if (tipo === 'rubrica') {
        const res = notaRubrica(R.valores);
        return imprimir(`Rúbrica: ${nombreActividad(R.secuencia)}`, `
          <p class="do-imp-meta">Equipo o grupo: ${esc(R.equipo) || '____________________'} · Fecha: ${hoyISO()}</p>
          <table><thead><tr><th>Criterio</th><th>Qué observar</th><th>Valor</th><th>Nivel</th></tr></thead>
          <tbody>${CRITERIOS.map((c, i) => `<tr><td>${esc(c.nombre)}</td><td>${esc(c.observar)}</td><td>${R.valores[i] == null ? '' : num(R.valores[i], 1)}</td><td>${R.valores[i] == null ? '☐ S ☐ A ☐ Bs ☐ Bj' : desempenoDe(R.valores[i]).nombre}</td></tr>`).join('')}</tbody></table>
          <p class="do-imp-total">Nota: <b>${res.nota == null ? '____' : num(res.nota, 1)}</b> · Desempeño: <b>${res.desempeno?.nombre || '__________'}</b></p>
          <p class="do-imp-nota">Escala institucional: Superior 4,6–5,0 · Alto 4,0–4,5 · Básico 3,0–3,9 · Bajo 1,0–2,9. Nota = promedio de los criterios valorados, redondeado a décimas.</p>`);
      }
    }
  }

  /**
   * Imprime una hoja limpia: el contenido se pone en un contenedor colgado de
   * <body> y la clase `do-imprimiendo` en <html> activa las reglas @media print
   * de css/modo-docente.css (no afecta la impresión de otros modos).
   */
  function imprimir(titulo, html) {
    let hoja = document.getElementById('do-hoja-impresion');
    if (!hoja) { hoja = document.createElement('div'); hoja.id = 'do-hoja-impresion'; hoja.className = 'do-hoja-impresion'; document.body.appendChild(hoja); }
    const fecha = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
    hoja.innerHTML = `
      <header class="do-imp-cab"><span><b>Cartago Viva 360 IA</b> · Panel docente</span><span>${fecha}</span></header>
      <h1>${esc(titulo)}</h1>
      ${html}
      <footer class="do-imp-pie">Material educativo de Cartago Viva 360 IA. No es una alerta oficial. Emergencias: 123.</footer>`;
    const raiz = document.documentElement;
    raiz.classList.add('do-imprimiendo');
    const fin = () => { raiz.classList.remove('do-imprimiendo'); window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    setTimeout(() => window.print(), 60);
  }

  return { render, PURAS, SECUENCIAS, CHEQUEO, CRITERIOS };
})();

/* ---- Registro en el marco de modos (navegador) y exportación para pruebas (Node) ---- */
if (typeof Modos !== 'undefined') {
  Modos.registrar({
    id: 'docente',
    titulo: 'Panel docente',
    subtitulo: 'Hoy en el aula · juegos · simulacros · secuencias · evaluación',
    icono: '📋',
    secciones: [
      { id: 'hoy', titulo: 'Hoy en el aula', icono: '🚦' },
      { id: 'juegos', titulo: 'Juegos y evaluación', icono: '🎮' },
      { id: 'simulacro', titulo: 'Simulacro', icono: '⏱️' },
      { id: 'secuencias', titulo: 'Secuencias', icono: '📚' },
      { id: 'rubrica', titulo: 'Rúbrica', icono: '✅' },
      { id: 'imprimir', titulo: 'Imprimir', icono: '🖨️' },
    ],
    render: (cuerpo, ctx) => ModoDocente.render(cuerpo, ctx),
  });
}
if (typeof module !== 'undefined' && module.exports) module.exports = ModoDocente;
