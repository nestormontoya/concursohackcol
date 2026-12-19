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
 *                     7. 💬 Datos de hoy para abrir la clase (último sismo,
 *                        tiempo de hoy y ONI, cada uno con una pregunta).
 *                     8. 🧑‍🏫 Guías de clase de 5 temas con citas LITERALES del
 *                        Plan de Área CN 2027, tablero, ideas previas,
 *                        experimento casero y secuencia con minutos.
 *                     9. 📽️ Proyector (pantalla completa con respaldo, ← →,
 *                        PageUp/PageDown, deslizamiento táctil, Esc).
 *                    10. 📝 Generador de talleres, sopas y crucigramas con el
 *                        banco de preguntas; clave en página aparte.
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
   * 2b. GUÍAS DE CLASE (5 temas)
   *     Las citas del Plan de Área CN 2027 (I.E. María Auxiliadora) son
   *     LITERALES: se extrajeron con un script de los JSON de
   *     Plan_Area_CN_2027_fuentes/data/grado_XX.json (campo, grado y período
   *     exactos). Si un tema no aparece como aprendizaje, la guía lo dice.
   * ========================================================================== */
  const CITAS_PLAN = {
    sismos: [
      {"grado": 8, "periodo": 3, "componente": "Física", "campo": "aprendizajes", "texto": "Aprendo que una onda transporta energía sin transportar materia y que las ondas P llegan antes que las S, lo que permite las alertas sísmicas."},
      {"grado": 8, "periodo": 3, "componente": "Física", "campo": "contenidos", "texto": "Ondas sísmicas P, S y superficiales; lección del sismo del 10 de agosto de 2026"},
      {"grado": 8, "periodo": 3, "componente": "Física", "campo": "evidencias", "texto": "Calcula con unidades SI la diferencia de llegada entre ondas P y S para una distancia dada y explica su utilidad en una alerta temprana."},
      {"grado": 10, "periodo": 3, "componente": "Ecología y medio ambiente", "campo": "aprendizajes", "texto": "Aprendo que hoy no es posible predecir la fecha exacta de un terremoto y que la preparación es la mejor respuesta."},
      {"grado": 3, "periodo": 3, "componente": "Ecología y medio ambiente", "campo": "aprendizajes", "texto": "Aprendo que conocer los riesgos de crecientes y sismos y tener un plan familiar me ayuda a protegerme."},
    ],
    placas: [
      {"grado": 10, "periodo": 3, "componente": "Ecología y medio ambiente", "campo": "contenidos", "texto": "Sismicidad del Eje Cafetero y del norte del Valle: placas tectónicas, fallas, magnitud y escalas; lecciones del terremoto del 10-08-2026"},
      {"grado": 10, "periodo": 3, "componente": "Ecología y medio ambiente", "campo": "aprendizajes", "texto": "Aprendo que hoy no es posible predecir la fecha exacta de un terremoto y que la preparación es la mejor respuesta."},
      {"grado": 10, "periodo": 3, "componente": "Ecología y medio ambiente", "campo": "evidencias", "texto": "Produce una pieza de comunicación que desmiente un mito sísmico viral con evidencia del Servicio Geológico Colombiano."},
    ],
    vientos: [
      {"grado": 8, "periodo": 1, "componente": "Física", "campo": "contenidos", "texto": "Presión: P = F/A, unidad pascal (1 Pa = 1 N/m²) y presión atmosférica"},
      {"grado": 2, "periodo": 2, "componente": "Entorno físico: energía y fuerzas (Física)", "campo": "contenidos", "texto": "Barquitos que flotan y se mueven con el viento o al soplar"},
      {"grado": 7, "periodo": 2, "componente": "Física", "campo": "competencias", "texto": "Explicar fenómenos térmicos cotidianos (enfriamiento de bebidas, brisa del río, aislamiento de un termo) mediante los mecanismos de transferencia de calor."},
    ],
    lluvias: [
      {"grado": 3, "periodo": 2, "componente": "Ecología y medio ambiente", "campo": "aprendizajes", "texto": "Aprendo que el agua se mueve en un ciclo impulsado por el calor del Sol y que el río La Vieja recoge agua de lluvia de muchas montañas."},
      {"grado": 7, "periodo": 2, "componente": "Ecología y medio ambiente", "campo": "contenidos", "texto": "Ciclo del agua: evaporación, transpiración, condensación, precipitación, escorrentía e infiltración; papel de los bosques"},
      {"grado": 7, "periodo": 2, "componente": "Ecología y medio ambiente", "campo": "evidencias", "texto": "Elabora un terrario cerrado y registra durante tres semanas los procesos del ciclo del agua que ocurren en él."},
      {"grado": 5, "periodo": 1, "componente": "Entorno físico: energía y fuerzas (Física)", "campo": "contenidos", "texto": "Movimientos de rotación y traslación de la Tierra; inclinación del eje y por qué en Colombia hay épocas de lluvia y sequía y no cuatro estaciones"},
    ],
    climas: [
      {"grado": 8, "periodo": 2, "componente": "Ecología y medio ambiente", "campo": "aprendizajes", "texto": "Aprendo que el cambio climático tiene efectos concretos en el clima y en el riesgo de inundación de Cartago."},
      {"grado": 8, "periodo": 2, "componente": "Ecología y medio ambiente", "campo": "contenidos", "texto": "Cambio climático en el Valle del Cauca: olas de calor, lluvias extremas y crecientes del río Cauca"},
      {"grado": 10, "periodo": 1, "componente": "Ecología y medio ambiente", "campo": "contenidos", "texto": "Matriz energética de Colombia y del Valle del Cauca: hidroelectricidad, térmicas, solar y eólica; vulnerabilidad frente al fenómeno de El Niño"},
      {"grado": 8, "periodo": 2, "componente": "Ecología y medio ambiente", "campo": "evidencias", "texto": "Construye y compara dos frascos-invernadero (aire y aire con CO₂ de bicarbonato y vinagre) midiendo temperatura con sensor, y discute las limitaciones del modelo (convección suprimida, distinta capacidad calorífica del gas, escala del frasco frente a la atmósfera)."},
      {"grado": 9, "periodo": 3, "componente": "Ecología y medio ambiente", "campo": "aprendizajes", "texto": "Aprendo que la mitigación y la adaptación al cambio climático requieren decisiones individuales y políticas públicas locales."},
      {"grado": 11, "periodo": 2, "componente": "Ecología y medio ambiente", "campo": "aprendizajes", "texto": "Aprendo que la radiación electromagnética que llega del Sol y la que emite la Tierra explican el balance energético del planeta y el calentamiento global."},
    ],
  };
  const CAMPO_TXT = { aprendizajes: 'Aprendizaje', contenidos: 'Contenido', evidencias: 'Evidencia de aprendizaje', competencias: 'Competencia' };
  const refCita = (c) => `Plan de Área CN 2027, grado ${c.grado}.º, período ${c.periodo}`;

  const GUIAS = [
    {
      id: 'sismos', titulo: 'Sismos', icono: '🌎', color: '#f97316', grado: 'Sugerido: 8.º (Física, P3); 3.º y 10.º con adaptación', dato: 'sismo', ilus: 'foco',
      pregunta: '¿Por qué un sismo primero se siente como un golpe seco y después como un vaivén más fuerte?',
      idea: 'Un sismo es energía que se libera cuando las rocas se rompen y se deslizan. Esa energía viaja en ondas.',
      notaPlan: 'El tema aparece de forma explícita como aprendizaje en 8.º (P3, Física), 10.º (P3) y 3.º (P3).',
      tablero: [
        { titulo: 'Foco y epicentro', ilus: 'foco', explica: 'El foco (hipocentro) es el punto bajo tierra donde se rompe la roca. El epicentro es el punto de la superficie justo encima del foco.', compara: 'Una bombilla debajo de una mesa de vidrio: la bombilla es el foco; la mancha de luz en la mesa, justo encima, es el epicentro.' },
        { titulo: 'Ondas P y S', ilus: 'ondas', explica: 'Las ondas P empujan y estiran la roca (como un resorte) y son las más rápidas: unos 6 km/s en la corteza. Las ondas S sacuden de lado (como una cuerda), van a unos 3,5 km/s y no atraviesan líquidos.', compara: 'Relámpago y trueno: primero se ve el rayo y después llega el trueno. Cuanto más tarda el trueno, más lejos cayó el rayo. Con las ondas P y S pasa igual.' },
        { titulo: 'Magnitud e intensidad', ilus: 'magnitud', explica: 'La magnitud mide la energía liberada: es un solo número por sismo. La intensidad describe los efectos en cada lugar y cambia según la distancia, el suelo y las construcciones. Un grado más de magnitud es unas 32 veces más energía.', compara: 'Un bombillo de 100 W tiene una potencia fija (magnitud), pero la luz que le llega a cada persona depende de qué tan lejos esté (intensidad).' },
        { titulo: 'No se pueden predecir, sí prepararse', ilus: 'agacharse', explica: 'Nadie puede anunciar la fecha, el lugar y la magnitud exactos de un sismo. Sí se sabe qué regiones tienen más amenaza: el Eje Cafetero y el norte del Valle están en zona de amenaza sísmica alta según el reglamento NSR-10. Durante el sismo: agacharse, cubrirse y sujetarse; evacuar cuando pare.', compara: 'Es como saber que en abril llueve mucho en Cartago sin saber a qué hora caerá el aguacero: no sabemos cuándo, pero sí llevamos sombrilla.' },
      ],
      ideas: [
        { mito: 'Los sismos se pueden predecir, o hay un «clima de terremoto» (calor, calma).', realidad: 'No existe método para predecir fecha y lugar exactos, y los sismos no dependen del clima. Lo que funciona es la preparación (plan familiar, simulacros).' },
        { mito: 'Una magnitud 6 es el doble de una magnitud 3.', realidad: 'La escala es logarítmica: cada unidad son unas 32 veces más energía. De 3 a 6 son unas 32 × 32 × 32 ≈ 32 000 veces más energía.' },
        { mito: 'Al temblar hay que salir corriendo o pararse bajo el marco de la puerta.', realidad: 'Correr durante el movimiento causa caídas y golpes. Agáchese, cúbrase y sujétese junto a un mueble firme; evacúe por la ruta señalizada cuando termine.' },
        { mito: 'Donde más daño hay es siempre en el epicentro.', realidad: 'El daño depende también de la profundidad, del tipo de suelo (los suelos blandos amplifican) y de la calidad de las construcciones.' },
      ],
      experimento: {
        titulo: 'Gelatina sísmica: suelo blando y edificios',
        materiales: ['Gelatina sin sabor preparada en una bandeja o molde (el «suelo blando»)', 'Palillos de dientes y masmelos pequeños (los «edificios»)', 'Una tabla o bandeja vacía (el «suelo firme»)', 'Cronómetro del celular'],
        pasos: ['Por equipos, construyan dos edificios del mismo tamaño: uno solo con palillos verticales y otro con palillos en diagonal (refuerzos).', 'Pongan ambos sobre la gelatina y sacudan la bandeja de lado: primero suave, luego fuerte, durante 10 s.', 'Repitan sobre la bandeja sin gelatina (suelo firme) con la misma sacudida.', 'Anoten qué edificio se inclinó o cayó y en qué suelo se movió más.'],
        observa: 'La gelatina amplifica y alarga el movimiento, como los suelos blandos; los refuerzos diagonales mantienen la forma. Por eso las normas de construcción exigen estudios de suelo y estructuras reforzadas.',
        seguridad: 'Actividad sin riesgo. No se comen los materiales después de manipularlos.',
      },
      momentos: [
        { fase: 'Inicio', min: 10, texto: 'Proyecte el último sismo cercano (sección «Datos de hoy») y pregunte: ¿alguien lo sintió?, ¿qué se siente primero? Recoja ideas previas en el tablero sin corregirlas todavía.' },
        { fase: 'Desarrollo', min: 35, texto: 'Explique foco, epicentro y ondas P y S con el resorte y la cuerda (15 min). Experimento de la gelatina por equipos (15 min). Calculen juntos el tiempo entre la onda P y la S para el sismo del día (5 min).' },
        { fase: 'Cierre', min: 10, texto: 'Revisen las ideas previas del inicio: ¿cuáles cambiaron? Ticket de salida: «¿qué hago en los primeros segundos de un sismo y por qué?».' },
      ],
      cierre: '¿Qué harías en los primeros 10 segundos de un sismo en el salón? Explícalo con lo que aprendiste de las ondas P y S.',
    },
    {
      id: 'placas', titulo: 'Placas tectónicas', icono: '🧩', color: '#a78bfa', grado: 'Sugerido: 10.º (P3, Ecología y medio ambiente)', dato: 'sismo', ilus: 'subduccion',
      pregunta: '¿Por qué en Colombia hay volcanes y tiembla tanto, mientras en otros países casi nunca?',
      idea: 'La capa externa de la Tierra está partida en placas que se mueven unos centímetros por año. En sus bordes nacen los sismos, los volcanes y las cordilleras.',
      notaPlan: 'En el Plan de Área las placas tectónicas aparecen como CONTENIDO de 10.º (P3), no como un aprendizaje propio. La estructura interna de la Tierra, la subducción y los volcanes no aparecen en ningún texto de los JSON del plan (búsqueda en grado_01 a grado_11). Esta guía amplía ese contenido.',
      tablero: [
        { titulo: 'Las capas de la Tierra', ilus: 'capas', explica: 'Corteza (delgada: de 5 a 70 km), manto (roca sólida muy caliente que fluye muy despacio), núcleo externo líquido y núcleo interno sólido, ambos de hierro y níquel. El radio de la Tierra es de unos 6 371 km.', compara: 'Un aguacate: la cáscara es la corteza, la pulpa es el manto y la semilla es el núcleo. La cáscara es finísima comparada con todo lo demás.' },
        { titulo: 'Bordes de placa', ilus: 'bordes', explica: 'Las placas chocan (borde convergente), se separan (divergente) o se deslizan de lado (transformante). Se mueven pocos centímetros por año, más o menos lo que crecen las uñas.', compara: 'Galletas sobre arequipe: si las empuja una contra otra se montan o se arrugan; si las separa, aparece el arequipe (el magma); si las desliza de lado, se raspan los bordes.' },
        { titulo: 'Nazca se hunde bajo Suramérica', ilus: 'subduccion', explica: 'La placa oceánica de Nazca, más densa, se hunde bajo la placa Suramericana (subducción). Al hundirse produce sismos profundos: bajo el Eje Cafetero muchos ocurren a unos 100–150 km de profundidad.', compara: 'Una tabla que se mete debajo de un tapete: el tapete se arruga (las cordilleras) y la tabla roza al bajar (los sismos).' },
        { titulo: 'Los volcanes de Colombia', ilus: 'volcan', explica: 'La placa que se hunde libera agua que ayuda a fundir el manto; ese magma sube y forma volcanes como los de la cordillera Central (Nevado del Ruiz, Santa Isabel, Machín, Puracé) y Galeras, en Nariño. El Servicio Geológico Colombiano los vigila.', compara: 'Como una olla a presión: el gas y el magma se acumulan y buscan salida por los puntos débiles.' },
      ],
      ideas: [
        { mito: 'Las placas flotan sobre un mar de lava líquida.', realidad: 'El manto es roca sólida que fluye muy lentamente, como la plastilina tibia. El magma solo se forma en lugares concretos, sobre todo en los bordes de placa.' },
        { mito: 'Los continentes siempre han estado donde están.', realidad: 'Se mueven sin parar: hace unos 200 millones de años formaban un solo supercontinente, Pangea.' },
        { mito: 'El centro de la Tierra es de lava.', realidad: 'El núcleo es de hierro y níquel: el externo es líquido y el interno sólido por la enorme presión.' },
        { mito: 'Los volcanes pueden aparecer en cualquier parte.', realidad: 'La mayoría está en bordes de placa (como el «Cinturón de Fuego del Pacífico», donde está Colombia) o sobre puntos calientes.' },
      ],
      experimento: {
        titulo: 'Tectónica de galletas',
        materiales: ['Galletas rectangulares delgadas (tipo wafer o de soda)', 'Arequipe o crema espesa en un plato', 'Un vaso con agua', 'Cuchara'],
        pasos: ['Extiendan una capa gruesa de arequipe en el plato: es el manto.', 'Borde divergente: pongan dos galletas juntas y sepárenlas despacio. ¿Qué sale entre ellas?', 'Borde transformante: deslícenlas de lado, una contra otra. ¿Qué pasa con los bordes?', 'Subducción: mojen el borde de una galleta (placa oceánica, más pesada) y empújenla contra la otra hasta que se meta debajo.', 'Borde convergente: empujen dos galletas secas una contra otra. ¿Se arrugan o se montan?'],
        observa: 'Divergente: aflora el «magma». Transformante: los bordes se rompen (como en una falla). Subducción: la galleta mojada se hunde. Convergente: se levanta un relieve (las cordilleras).',
        seguridad: 'Pregunte por alergias (lactosa, gluten) antes de elegir los materiales.',
      },
      momentos: [
        { fase: 'Inicio', min: 10, texto: 'Muestre el mapa de sismos de la app y pregunte: ¿por qué los puntos forman líneas y no están repartidos al azar? Proyecte el último sismo cercano y su profundidad.' },
        { fase: 'Desarrollo', min: 35, texto: 'Capas de la Tierra con el aguacate (10 min). Tectónica de galletas por equipos (15 min). En el tablero, perfil de la subducción de Nazca y ubicación de los volcanes de la cordillera Central (10 min).' },
        { fase: 'Cierre', min: 10, texto: 'Cada equipo escribe una pieza corta que desmienta un mito sísmico o volcánico con evidencia del Servicio Geológico Colombiano.' },
      ],
      cierre: 'Dibuja el perfil de Colombia de oeste a este: océano Pacífico, placa de Nazca, cordilleras y un volcán. Señala dónde ocurren los sismos profundos.',
    },
    {
      id: 'vientos', titulo: 'Vientos', icono: '🌬️', color: '#38bdf8', grado: 'Sugerido: 8.º (Física, P1: presión) y primaria con adaptación', dato: 'clima', ilus: 'presion',
      pregunta: '¿De dónde sale el viento y por qué no sopla igual a todas las horas del día?',
      idea: 'El aire pesa y empuja. El viento es aire que se mueve desde donde hay más presión hacia donde hay menos, y el Sol es quien crea esas diferencias.',
      notaPlan: 'En el Plan de Área no hay un aprendizaje sobre el viento: aparecen como CONTENIDO la presión atmosférica (8.º, P1, Física) y los barquitos movidos por el viento (2.º, P2), y la «brisa del río» en una COMPETENCIA de 7.º (P2, Física). Los alisios, las brisas de valle y montaña y los vendavales no aparecen en ningún texto de los JSON del plan; esta guía los amplía. En el generador de actividades, las preguntas de este tema salen del tema «clima» del banco.',
      tablero: [
        { titulo: 'El aire pesa: presión atmosférica', ilus: 'presion', explica: 'Sobre nosotros hay una columna de aire de muchos kilómetros que empuja en todas las direcciones. Al nivel del mar la presión es de unos 1 013 hPa; en Cartago, a unos 917 m de altura, es de unos 910 hPa porque hay menos aire encima.', compara: 'Una pila de colchones: el de abajo está más aplastado que el de arriba. Nosotros vivimos en el fondo de un «océano de aire».' },
        { titulo: 'El viento va de alta a baja presión', ilus: 'altabaja', explica: 'Donde el Sol calienta más, el aire se dilata, pesa menos y sube: queda una zona de baja presión. El aire de alrededor, de mayor presión, corre a llenar ese espacio. Eso es el viento.', compara: 'Un globo que se desinfla: el aire sale de donde está apretado (alta presión) hacia afuera, donde hay menos presión.' },
        { titulo: 'Brisas del valle del Cauca', ilus: 'brisa', explica: 'De día el Sol calienta las laderas de las cordilleras y el aire sube por ellas (brisa de valle). De noche las laderas se enfrían y el aire frío baja (brisa de montaña). Cartago está en el valle entre las cordilleras Occidental y Central.', compara: 'El humo de una vela o el aire sobre una estufa encendida: el aire caliente siempre sube.' },
        { titulo: 'Alisios y vendavales', ilus: 'alisios', explica: 'Cerca del ecuador el aire caliente sube y deja una franja de baja presión (zona de convergencia intertropical). Los vientos alisios soplan hacia ella desde el noreste y el sureste. Los vendavales son vientos fuertes y repentinos que bajan de las nubes de tormenta y pueden levantar techos.', compara: 'Una aspiradora en el ecuador que «chupa» aire de ambos lados; la rotación de la Tierra hace que ese aire llegue en diagonal.' },
      ],
      ideas: [
        { mito: 'El aire no pesa ni hace fuerza.', realidad: 'El aire tiene masa: un metro cúbico de aire en Cartago tiene algo más de 1 kg. La presión atmosférica es capaz de sostener el agua de un vaso tapado con una cartulina.' },
        { mito: 'El aire caliente pesa más y por eso se queda abajo.', realidad: 'El aire caliente es menos denso y sube; el frío es más denso y baja. Así funcionan los globos de papel y las brisas.' },
        { mito: 'El viento lo producen los árboles al moverse.', realidad: 'Los árboles se mueven porque el viento los empuja. El viento nace de diferencias de presión causadas por el calentamiento desigual del Sol.' },
        { mito: 'El viento sopla desde el lugar más caliente.', realidad: 'Cerca del suelo el aire va hacia la zona caliente, porque allí hay baja presión: de día la brisa marina va del mar hacia la tierra.' },
      ],
      experimento: {
        titulo: 'Anemómetro casero y el vaso que no se riega',
        materiales: ['4 vasos desechables pequeños y 2 pitillos', 'Un lápiz con borrador y un alfiler o chinche', 'Cinta, marcador y cronómetro', 'Un vaso con agua y una cartulina (para la presión)'],
        pasos: ['Crucen los pitillos en X y péguenlos; peguen un vaso en cada punta, todos mirando en el mismo sentido. Marquen uno con color.', 'Claven el centro de la cruz en el borrador del lápiz con el alfiler, de modo que gire libre.', 'En el patio, cuenten cuántas vueltas da el vaso marcado en 30 s a las 7 a. m., a mediodía y en la tarde. Hagan una tabla.', 'Presión: llenen el vaso de agua hasta el borde, tápenlo con la cartulina, inviértanlo sobre un balde y suelten la cartulina.'],
        observa: 'Más vueltas por minuto = más viento; comparen las horas del día con sus propios datos. La cartulina no cae: el aire empuja hacia arriba con más fuerza que el peso del agua.',
        seguridad: 'El alfiler lo manipula el docente. Haga la prueba del vaso sobre un balde.',
      },
      momentos: [
        { fase: 'Inicio', min: 10, texto: 'Proyecte el tiempo de hoy (viento y ráfagas de Open-Meteo) y pregunte: ¿de dónde sale el viento?, ¿por qué no sopla igual a toda hora? Haga la prueba del vaso invertido como «truco de magia».' },
        { fase: 'Desarrollo', min: 35, texto: 'Presión atmosférica y la pila de colchones (10 min). De alta a baja presión con el globo (5 min). Construcción del anemómetro por equipos (15 min). Brisas del valle en el tablero (5 min).' },
        { fase: 'Cierre', min: 10, texto: 'Cada equipo predice a qué hora del día habrá más brisa y planea las mediciones de la semana con su anemómetro para comprobarlo.' },
      ],
      cierre: 'Explica con un dibujo y flechas por qué de día el aire sube por las laderas de la cordillera y de noche baja.',
    },
    {
      id: 'lluvias', titulo: 'Lluvias', icono: '🌧️', color: '#60a5fa', grado: 'Sugerido: 3.º (P2), 5.º (P1) y 7.º (P2)', dato: 'clima', ilus: 'ciclo',
      pregunta: 'Si el vapor de agua es invisible, ¿de qué están hechas las nubes que vemos?',
      idea: 'El agua da vueltas sin perderse: el Sol la evapora, el aire frío la condensa en gotitas que forman nubes, y cuando las gotas crecen, cae como lluvia.',
      notaPlan: 'El ciclo del agua aparece como aprendizaje en 3.º (P2) y como contenido en 7.º (P2); las épocas de lluvia y sequía de Colombia, como contenido en 5.º (P1). Los tipos de nubes no aparecen en ningún texto de los JSON del plan.',
      tablero: [
        { titulo: 'El ciclo del agua', ilus: 'ciclo', explica: 'Evaporación (el Sol calienta mares, ríos y suelos), transpiración de las plantas, condensación (el vapor se enfría y forma gotitas), precipitación, escorrentía (el agua corre hacia el río La Vieja y el Cauca) e infiltración (se mete en el suelo).', compara: 'Una olla con tapa en la estufa: el agua se evapora, se condensa en la tapa fría y las gotas vuelven a caer. Es una «lluvia» de cocina.' },
        { titulo: 'Las nubes son gotitas, no vapor', ilus: 'nube', explica: 'El vapor de agua es invisible. Una nube está hecha de millones de gotitas de unos 0,01 mm (o de cristales de hielo) que se forman alrededor de partículas de polvo. Para llover, una gotita debe crecer hasta 1 o 2 mm: un millón de veces más volumen.', compara: 'El espejo del baño después de una ducha caliente: el vapor invisible choca con el vidrio frío y aparecen gotitas. Una nube es eso mismo, pero en el aire.' },
        { titulo: 'Tipos de nubes y de lluvia', ilus: 'tiposnube', explica: 'Cúmulos: «motas de algodón» de buen tiempo. Cumulonimbos: torres enormes que traen aguaceros, rayos y a veces granizo. Estratos: capa gris que da llovizna. Cirros: plumas altas de hielo. La lluvia puede ser convectiva (el calor hace subir el aire) u orográfica (el aire choca con la montaña y sube).', compara: 'Una nube que crece hacia arriba es como una olla que hierve: burbujas de aire caliente que suben y suben.' },
        { titulo: 'Las temporadas de lluvia en Cartago', ilus: 'temporadas', explica: 'En Colombia no hay cuatro estaciones. En la región andina, y en Cartago, hay dos temporadas de lluvias (alrededor de marzo–mayo y octubre–noviembre; en Palmasola el mes más lluvioso es abril) y dos más secas, porque la franja de nubes del ecuador (la zona de convergencia intertropical) pasa dos veces al año sobre el país.', compara: 'Como un aspersor que va y viene sobre un jardín: en cada ida y vuelta moja dos veces el mismo punto.' },
      ],
      ideas: [
        { mito: 'Las nubes son vapor de agua (o humo, o algodón).', realidad: 'El vapor es invisible; las nubes son gotitas líquidas o cristales de hielo muy pequeños que flotan.' },
        { mito: 'Cuando el agua se evapora, desaparece.', realidad: 'Cambia de estado: el agua sigue existiendo como vapor en el aire y vuelve a caer. La masa se conserva.' },
        { mito: 'Las gotas de lluvia tienen forma de lágrima.', realidad: 'Las gotas pequeñas son esferas; las grandes se achatan por abajo al caer, como un pan de hamburguesa.' },
        { mito: 'En Colombia hay invierno y verano como en otros países.', realidad: 'Lo que llamamos «invierno» y «verano» son temporadas de lluvia y secas; la temperatura casi no cambia en el año.' },
      ],
      experimento: {
        titulo: 'Nube en una botella',
        materiales: ['Botella plástica transparente de 1,5 a 3 L con tapa', 'Un poco de agua tibia (unos 2 dedos)', 'Fósforos (solo el docente)', 'Fondo oscuro (cartulina negra) para ver mejor'],
        pasos: ['Ponga el agua tibia en la botella, tápela y agítela para humedecer el aire de adentro.', 'El docente enciende un fósforo, lo apaga y mete el humo en la botella; tape rápido (el humo aporta las partículas donde se forman las gotitas).', 'Apriete la botella con fuerza durante unos segundos y suelte de golpe: aparece una niebla.', 'Vuelva a apretar: la nube desaparece. Repitan varias veces y anoten qué pasa.'],
        observa: 'Al soltar, el aire se expande y se enfría, y el vapor se condensa en gotitas sobre el humo: se forma una nube. Al apretar, el aire se calienta un poco y las gotitas se evaporan otra vez.',
        seguridad: 'El fósforo lo maneja solo el docente, lejos del cabello y la ropa. No use alcohol ni aerosoles.',
      },
      momentos: [
        { fase: 'Inicio', min: 10, texto: 'Proyecte la probabilidad de lluvia de hoy y pregunte: si el vapor de agua es invisible, ¿de qué están hechas las nubes? Dibujen en parejas el «viaje de una gota» antes de explicar.' },
        { fase: 'Desarrollo', min: 35, texto: 'Ciclo del agua con la olla tapada (10 min). Nube en una botella, demostración y luego por equipos (15 min). Tipos de nubes: salgan al patio a identificar las del día (10 min).' },
        { fase: 'Cierre', min: 10, texto: 'Corrijan su dibujo inicial del «viaje de una gota» y agreguen el río La Vieja y la planta de potabilización.' },
      ],
      cierre: 'Dibuja el viaje de una gota de agua desde el río La Vieja hasta la llave de tu casa, pasando por una nube.',
    },
    {
      id: 'climas', titulo: 'Climas', icono: '🌡️', color: '#fbbf24', grado: 'Sugerido: 8.º (P2), 10.º (P1) y 11.º (P2)', dato: 'oni', ilus: 'pisos',
      pregunta: 'Si hoy hace frío en Cartago, ¿eso demuestra que el planeta no se está calentando?',
      idea: 'El tiempo es lo que pasa hoy; el clima es el promedio de muchos años. El relieve, el océano Pacífico y los gases de efecto invernadero cambian el clima de Cartago.',
      notaPlan: 'El cambio climático aparece como aprendizaje en 8.º (P2), 9.º (P3) y 11.º (P2), y el experimento de los frascos-invernadero es una evidencia de 8.º (P2); El Niño aparece como contenido en 10.º (P1). Los pisos térmicos no aparecen en ningún texto de los JSON del plan.',
      tablero: [
        { titulo: 'Tiempo no es lo mismo que clima', ilus: 'tiempoclima', explica: 'El tiempo atmosférico es el estado del aire hoy o esta semana (lluvia, calor, viento). El clima es el promedio y la variación de ese tiempo durante unos 30 años; el IDEAM publica las «normales climatológicas» 1991–2020.', compara: 'El tiempo es el ánimo de una persona en un día; el clima es su personalidad.' },
        { titulo: 'Pisos térmicos', ilus: 'pisos', explica: 'Al subir una montaña la temperatura baja unos 6 °C por cada 1 000 m. Por eso en Colombia hay pisos térmicos: cálido (por debajo de unos 1 000 m), templado, frío, páramo y nival (rangos aproximados). Cartago, a unos 917 m, está en el piso cálido; Manizales, a más de 2 000 m, es mucho más fresca.', compara: 'Subir de Cartago a Manizales es como abrir la nevera: cada piso que sube, un poco más de frío.' },
        { titulo: 'El Niño y La Niña', ilus: 'nino', explica: 'El Niño es el calentamiento anormal del agua del océano Pacífico ecuatorial; La Niña, el enfriamiento. La NOAA los mide con el índice ONI: +0,5 °C o más durante 5 trimestres seguidos es El Niño. En la región andina de Colombia, El Niño suele traer menos lluvia y más calor; La Niña, más lluvias, crecientes y deslizamientos.', compara: 'Como correr la olla grande de fogón: el calor del Pacífico cambia de lugar y con él se mueven las lluvias.' },
        { titulo: 'Cambio climático documentado', ilus: 'invernadero', explica: 'Los gases de efecto invernadero (CO₂, metano) retienen parte del calor que la Tierra emite. Según el IPCC, la temperatura global ya subió alrededor de 1,1 °C (2011-2020 frente a 1850-1900, IPCC AR6), y los nevados colombianos han perdido la mayor parte de su área glaciar (IDEAM).', compara: 'Una cobija: no produce calor, pero impide que el calor del cuerpo se escape. Más gases = cobija más gruesa.' },
      ],
      ideas: [
        { mito: 'Tiempo y clima son lo mismo.', realidad: 'Un día frío es tiempo; el clima se mide con promedios de 30 años. Un día frío no desmiente el calentamiento global.' },
        { mito: 'El Niño es una tormenta o un huracán.', realidad: 'Es un patrón del océano y la atmósfera que dura meses y cambia las lluvias de muchos países.' },
        { mito: 'El agujero de la capa de ozono causa el calentamiento global.', realidad: 'Son problemas distintos: el ozono nos protege de la radiación ultravioleta; el calentamiento lo causan los gases de efecto invernadero.' },
        { mito: 'En Colombia hay cuatro estaciones.', realidad: 'Por estar en el trópico tenemos temporadas de lluvia y secas; la temperatura depende sobre todo de la altura (pisos térmicos).' },
      ],
      experimento: {
        titulo: 'Efecto invernadero en dos frascos',
        materiales: ['Dos frascos de vidrio iguales', 'Dos termómetros (o un sensor del celular, si hay)', 'Papel plástico de cocina y una banda de caucho', 'Sol directo o una lámpara de luz cálida'],
        pasos: ['Ponga un termómetro en cada frasco y anote la temperatura inicial.', 'Tape uno con el plástico y la banda; deje el otro destapado.', 'Ponga los dos al Sol (o a la misma distancia de la lámpara).', 'Anoten la temperatura cada 2 minutos durante 20 minutos y hagan una gráfica.'],
        observa: 'El frasco tapado suele calentarse más porque el plástico atrapa el aire caliente. Discuta los límites del modelo: el frasco sobre todo impide que el aire caliente se escape; en la atmósfera real los gases absorben y reemiten radiación infrarroja.',
        seguridad: 'No toque el vidrio caliente; no use lámparas halógenas muy calientes.',
      },
      momentos: [
        { fase: 'Inicio', min: 10, texto: 'Proyecte el estado de El Niño (último ONI publicado) y la temperatura de hoy. Pregunte: «si hoy hace frío, ¿no hay calentamiento global?». Voten y guarden el resultado.' },
        { fase: 'Desarrollo', min: 35, texto: 'Tiempo y clima con el ánimo y la personalidad (5 min). Pisos térmicos con el perfil de la cordillera (10 min). Experimento de los frascos, con lecturas cada 2 min mientras explica El Niño con la serie ONI de la app (20 min).' },
        { fase: 'Cierre', min: 10, texto: 'Repitan la votación del inicio y comparen. Ticket de salida: una acción de adaptación y una de mitigación para Cartago.' },
      ],
      cierre: 'Explica a tu familia, en tres frases, la diferencia entre tiempo y clima y qué es El Niño.',
    },
  ];

  /* ---- Ilustraciones SVG sencillas (guías y proyector) ---- */
  const svg = (cont, vb = '0 0 400 260') => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" font-family="Inter, Segoe UI, sans-serif">${cont}</svg>`;
  const flecha = (x1, y1, x2, y2, c = '#fbbf24', w = 4) => {
    const a = Math.atan2(y2 - y1, x2 - x1), L = 12;
    const p1 = [x2 - L * Math.cos(a - 0.45), y2 - L * Math.sin(a - 0.45)], p2 = [x2 - L * Math.cos(a + 0.45), y2 - L * Math.sin(a + 0.45)];
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/><polygon points="${x2},${y2} ${p1.map((v) => v.toFixed(1)).join(',')} ${p2.map((v) => v.toFixed(1)).join(',')}" fill="${c}"/>`;
  };
  const txt = (x, y, t, c = '#e2e8f0', s = 15, anc = 'middle', w = 600) => `<text x="${x}" y="${y}" fill="${c}" font-size="${s}" text-anchor="${anc}" font-weight="${w}">${t}</text>`;
  const nubeP = (x, y, s = 1, c = '#cbd5e1') => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}"><circle cx="0" cy="0" r="22"/><circle cx="24" cy="-10" r="26"/><circle cx="50" cy="2" r="20"/><rect x="0" y="0" width="50" height="20"/></g>`;
  const ILUS = {
    foco: () => svg(`<rect width="400" height="80" fill="#0c4a6e"/><rect y="80" width="400" height="180" fill="#78350f"/><path d="M0 80 H400" stroke="#a3e635" stroke-width="4"/>
      ${[30, 60, 90].map((r) => `<circle cx="200" cy="190" r="${r}" fill="none" stroke="#fde68a" stroke-opacity="${(1 - r / 120).toFixed(2)}" stroke-width="3" stroke-dasharray="6 6"/>`).join('')}
      <polygon points="200,176 205,186 216,188 207,195 210,206 200,200 190,206 193,195 184,188 195,186" fill="#ef4444"/>
      <line x1="200" y1="176" x2="200" y2="84" stroke="#fff" stroke-width="2" stroke-dasharray="5 5"/><circle cx="200" cy="80" r="8" fill="#fbbf24"/>
      ${txt(200, 52, 'Epicentro (superficie)', '#fde68a', 17)}${txt(300, 245, 'Foco o hipocentro', '#fecaca', 17)}`),
    ondas: () => svg(`${txt(20, 36, 'Onda P · empuja y estira · ≈ 6 km/s', '#7dd3fc', 16, 'start')}
      ${Array.from({ length: 24 }, (_, i) => { const x = (24 + i * 14 + 5 * Math.sin(i / 1.6)).toFixed(1); return `<line x1="${x}" y1="52" x2="${x}" y2="102" stroke="#38bdf8" stroke-width="3"/>`; }).join('')}
      ${flecha(300, 122, 380, 122, '#38bdf8', 3)}
      ${txt(20, 160, 'Onda S · sacude de lado · ≈ 3,5 km/s', '#fca5a5', 16, 'start')}
      <path d="M20 212 ${Array.from({ length: 36 }, (_, i) => `L${20 + i * 10} ${(212 - 28 * Math.sin(i / 2.2)).toFixed(1)}`).join(' ')}" fill="none" stroke="#f87171" stroke-width="4"/>`),
    magnitud: () => svg(`${[4, 5, 6, 7].map((m, i) => { const h = [10, 28, 70, 160][i]; return `<rect x="${40 + i * 90}" y="${225 - h}" width="60" height="${h}" rx="6" fill="#f97316" fill-opacity="${(0.45 + i * 0.18).toFixed(2)}"/>${txt(70 + i * 90, 248, `M ${m}`, '#e2e8f0', 16)}`; }).join('')}
      ${txt(200, 26, 'Cada grado: ≈ 32 veces más energía', '#fde68a', 17)}${txt(200, 48, '(barras: esquema, no a escala)', '#94a3b8', 12, 'middle', 400)}`),
    agacharse: () => svg(`<rect x="90" y="96" width="220" height="16" rx="4" fill="#a16207"/><rect x="104" y="112" width="12" height="110" fill="#a16207"/><rect x="284" y="112" width="12" height="110" fill="#a16207"/>
      <circle cx="190" cy="150" r="16" fill="#fde68a"/><path d="M190 166 Q210 190 236 196 L236 222 M200 180 L176 212 L160 222 M196 176 L220 132 L240 120" stroke="#fde68a" stroke-width="9" fill="none" stroke-linecap="round"/>
      <line x1="0" y1="224" x2="400" y2="224" stroke="#64748b" stroke-width="4"/>${txt(200, 40, 'Agáchate · Cúbrete · Sujétate', '#86efac', 20)}${txt(200, 64, 'evacúa cuando pare el movimiento', '#cbd5e1', 14, 'middle', 400)}`),
    capas: () => svg(`<circle cx="170" cy="135" r="115" fill="#92400e"/><circle cx="170" cy="135" r="107" fill="#ea580c"/><circle cx="170" cy="135" r="62" fill="#facc15"/><circle cx="170" cy="135" r="32" fill="#fef9c3"/>
      ${txt(300, 34, 'Corteza', '#fcd34d', 14, 'start')}<line x1="296" y1="30" x2="252" y2="52" stroke="#fcd34d"/>
      ${txt(300, 100, 'Manto', '#fdba74', 14, 'start')}<line x1="296" y1="96" x2="262" y2="104" stroke="#fdba74"/>
      ${txt(300, 176, 'Núcleo externo', '#fde047', 14, 'start')}<line x1="296" y1="172" x2="222" y2="160" stroke="#fde047"/>
      ${txt(300, 232, 'Núcleo interno', '#fef9c3', 14, 'start')}<line x1="296" y1="228" x2="186" y2="152" stroke="#fef9c3"/>`),
    bordes: () => svg(`${[['Convergente', 1], ['Divergente', -1], ['Transformante', 0]].map(([n, s], i) => { const y = 42 + i * 80; return `${txt(20, y - 10, n, '#e9d5ff', 15, 'start')}<rect x="20" y="${y}" width="170" height="34" fill="#7c3aed" fill-opacity=".55"/><rect x="210" y="${y}" width="170" height="34" fill="#7c3aed" fill-opacity=".85"/>
      ${s === 1 ? flecha(60, y + 17, 170, y + 17) + flecha(340, y + 17, 230, y + 17) : s === -1 ? flecha(170, y + 17, 60, y + 17) + flecha(230, y + 17, 340, y + 17) : flecha(40, y + 10, 170, y + 10) + flecha(360, y + 26, 230, y + 26)}`; }).join('')}`),
    subduccion: () => svg(`<path d="M0 100 H170 L400 250 V260 H0 Z" fill="#1e3a8a"/><path d="M0 70 H160 V100 H0 Z" fill="#0ea5e9" fill-opacity=".5"/>
      <path d="M160 96 Q230 96 260 60 L290 30 L320 60 Q350 90 400 92 V160 L170 100 Z" fill="#a16207"/>
      <path d="M290 30 L282 8 M290 30 L300 6" stroke="#ef4444" stroke-width="4"/><path d="M300 150 Q300 90 290 34" stroke="#ef4444" stroke-width="5" fill="none" stroke-dasharray="6 6"/>
      ${flecha(30, 118, 120, 118, '#fbbf24')}${txt(80, 58, 'Placa de Nazca', '#bae6fd', 14)}${txt(345, 128, 'Suramericana', '#fde68a', 13)}${txt(200, 236, 'sismos profundos', '#fca5a5', 14)}<circle cx="250" cy="166" r="6" fill="#ef4444"/><circle cx="300" cy="196" r="6" fill="#ef4444"/>`),
    volcan: () => svg(`<path d="M40 240 L170 70 L230 70 L360 240 Z" fill="#78350f"/><path d="M170 70 L230 70 L214 92 L186 92 Z" fill="#e2e8f0"/>
      ${nubeP(150, 40, 0.9, '#94a3b8')}${nubeP(205, 22, 0.7, '#cbd5e1')}<path d="M200 240 Q196 160 200 74" stroke="#ef4444" stroke-width="10" fill="none"/><ellipse cx="200" cy="246" rx="60" ry="12" fill="#ef4444" fill-opacity=".7"/>${txt(330, 140, 'magma', '#fca5a5', 15)}`),
    presion: () => svg(`${Array.from({ length: 8 }, (_, i) => `<rect x="150" y="${20 + i * 26}" width="100" height="22" rx="4" fill="#38bdf8" fill-opacity="${(0.15 + i * 0.1).toFixed(2)}"/>`).join('')}
      <circle cx="200" cy="240" r="12" fill="#fde68a"/>${txt(264, 40, 'menos aire encima', '#bae6fd', 14, 'start', 400)}${txt(264, 228, 'más presión', '#fde68a', 14, 'start', 400)}${txt(74, 136, '≈ 910 hPa', '#e2e8f0', 18)}${txt(74, 158, 'en Cartago', '#94a3b8', 13, 'middle', 400)}`),
    altabaja: () => svg(`<circle cx="90" cy="120" r="60" fill="#2563eb" fill-opacity=".5"/><circle cx="310" cy="120" r="60" fill="#ef4444" fill-opacity=".45"/>${txt(90, 134, 'A', '#fff', 40, 'middle', 800)}${txt(310, 134, 'B', '#fff', 40, 'middle', 800)}
      ${flecha(160, 100, 240, 100)}${flecha(160, 140, 240, 140)}${txt(90, 214, 'alta presión', '#bfdbfe', 14)}${txt(310, 214, 'baja presión', '#fecaca', 14)}${txt(310, 234, '(aire caliente)', '#fecaca', 12, 'middle', 400)}`),
    brisa: () => svg(`<path d="M0 240 L110 60 L200 230 L290 60 L400 240 Z" fill="#166534"/><path d="M0 240 H400 V260 H0Z" fill="#14532d"/>
      <circle cx="360" cy="34" r="20" fill="#fbbf24"/>${flecha(155, 200, 118, 96, '#fde68a')}${flecha(245, 200, 282, 96, '#fde68a')}${txt(200, 254, 'Cartago (valle)', '#d9f99d', 13)}${txt(180, 36, 'De día el aire sube por las laderas', '#fde68a', 14)}`),
    alisios: () => svg(`<circle cx="200" cy="130" r="105" fill="#1d4ed8" fill-opacity=".5"/><rect x="96" y="118" width="208" height="24" fill="#f8fafc" fill-opacity=".3"/>
      ${flecha(270, 56, 215, 110, '#fbbf24')}${flecha(270, 204, 215, 150, '#fbbf24')}${flecha(320, 80, 270, 114, '#fbbf24')}${flecha(320, 180, 270, 146, '#fbbf24')}${txt(160, 135, 'ZCIT · baja presión', '#fff', 13)}${txt(200, 18, 'Alisios del noreste', '#fde68a', 13)}${txt(200, 254, 'Alisios del sureste', '#fde68a', 13)}`),
    ciclo: () => svg(`<circle cx="44" cy="36" r="22" fill="#fbbf24"/><path d="M0 220 Q60 205 140 220 V260 H0Z" fill="#0ea5e9"/><path d="M140 230 L270 90 L400 230 V260 H140Z" fill="#166534"/>
      ${nubeP(170, 56, 1)}${flecha(70, 200, 150, 96, '#7dd3fc')}${Array.from({ length: 6 }, (_, i) => `<line x1="${180 + i * 10}" y1="92" x2="${174 + i * 10}" y2="114" stroke="#60a5fa" stroke-width="3"/>`).join('')}${flecha(320, 210, 200, 236, '#38bdf8')}
      ${txt(96, 160, 'evaporación', '#bae6fd', 12, 'end', 400)}${txt(244, 140, 'lluvia', '#bfdbfe', 13, 'start', 400)}${txt(300, 252, 'escorrentía', '#e0f2fe', 12, 'middle', 400)}${txt(236, 30, 'condensación', '#e2e8f0', 12, 'start', 400)}`),
    nube: () => svg(`${nubeP(110, 110, 2.4, '#e2e8f0')}${Array.from({ length: 18 }, (_, i) => `<circle cx="${132 + (i % 6) * 26}" cy="${96 + Math.floor(i / 6) * 22}" r="4" fill="#0284c7"/>`).join('')}${txt(200, 226, 'gotitas de ≈ 0,01 mm', '#bae6fd', 16)}${txt(200, 250, '(el vapor de agua es invisible)', '#94a3b8', 13, 'middle', 400)}`),
    tiposnube: () => svg(`${nubeP(30, 196, 1)}${txt(56, 246, 'Cúmulo', '#e2e8f0', 13)}<path d="M150 220 Q140 120 172 92 Q160 60 200 50 Q240 40 258 70 Q296 70 288 100 Q250 112 240 220 Z" fill="#64748b"/>${txt(200, 246, 'Cumulonimbo', '#e2e8f0', 13)}<rect x="300" y="196" width="90" height="16" rx="8" fill="#94a3b8"/>${txt(345, 246, 'Estrato', '#e2e8f0', 13)}<path d="M300 40 q30 -20 70 0 M310 56 q30 -18 66 0" stroke="#f8fafc" stroke-width="3" fill="none"/>${txt(345, 84, 'Cirro', '#e2e8f0', 13)}`),
    temporadas: () => svg(`${'EFMAMJJASOND'.split('').map((m, i) => { const h = [0.40, 0.47, 0.72, 1, 0.88, 0.50, 0.49, 0.44, 0.61, 0.73, 0.76, 0.46][i] * 150; return `<rect x="${24 + i * 30}" y="${(210 - h).toFixed(0)}" width="22" height="${h.toFixed(0)}" rx="3" fill="#60a5fa"/>${txt(35 + i * 30, 230, m, '#cbd5e1', 13)}`; }).join('')}${txt(200, 30, 'Dos temporadas de lluvia al año', '#bfdbfe', 15)}${txt(200, 252, 'esquema cualitativo, no son datos medidos', '#94a3b8', 12, 'middle', 400)}`),
    tiempoclima: () => svg(`<rect x="50" y="40" width="26" height="150" rx="13" fill="#334155"/><rect x="56" y="100" width="14" height="90" fill="#ef4444"/><circle cx="63" cy="200" r="22" fill="#ef4444"/>${txt(63, 250, 'Tiempo: hoy', '#fecaca', 15)}
      <rect x="200" y="50" width="160" height="150" rx="10" fill="#1e293b" stroke="#94a3b8"/>${Array.from({ length: 30 }, (_, i) => `<rect x="${210 + (i % 6) * 25}" y="${66 + Math.floor(i / 6) * 26}" width="18" height="18" rx="3" fill="#fbbf24" fill-opacity="${(0.3 + ((i * 7) % 10) / 15).toFixed(2)}"/>`).join('')}${txt(280, 250, 'Clima: unos 30 años', '#fde68a', 15)}`),
    pisos: () => svg(`<path d="M10 250 L200 20 L390 250 Z" fill="#166534"/>${[['#fef08a', 228, 'Cálido'], ['#bbf7d0', 184, 'Templado'], ['#a7f3d0', 140, 'Frío'], ['#d1d5db', 96, 'Páramo'], ['#f8fafc', 54, 'Nival']].map(([c, y, n]) => `<line x1="${(200 - (250 - y) * 0.8).toFixed(0)}" y1="${y}" x2="${(200 + (250 - y) * 0.8).toFixed(0)}" y2="${y}" stroke="${c}" stroke-width="2" stroke-dasharray="4 4"/>${txt(318, y - 4, n, c, 13, 'start')}`).join('')}${txt(16, 246, 'Cartago ≈ 917 m', '#fef08a', 12, 'start')}${txt(16, 26, '≈ −6 °C cada 1 000 m', '#e2e8f0', 13, 'start')}`),
    nino: () => svg(`<rect y="40" width="400" height="180" fill="#1e3a8a"/><ellipse cx="220" cy="130" rx="130" ry="40" fill="#ef4444" fill-opacity=".7"/><path d="M360 40 Q340 120 380 220 H400 V40Z" fill="#166534"/>
      ${txt(220, 136, 'agua más caliente', '#fff', 15)}${txt(392, 30, 'Colombia', '#bbf7d0', 13, 'end')}${txt(200, 246, 'El Niño: ONI ≥ +0,5 °C · La Niña: ONI ≤ −0,5 °C', '#e2e8f0', 13, 'middle', 400)}`),
    invernadero: () => svg(`<circle cx="200" cy="300" r="170" fill="#1d4ed8"/><path d="M20 160 Q200 40 380 160" stroke="#94a3b8" stroke-width="10" fill="none" stroke-opacity=".5"/><circle cx="40" cy="30" r="20" fill="#fbbf24"/>
      ${flecha(60, 50, 150, 150, '#fbbf24')}${flecha(230, 150, 268, 104, '#f87171')}${flecha(268, 104, 300, 140, '#f87171')}${txt(330, 86, 'calor retenido', '#fecaca', 13)}${txt(200, 236, 'Gases de efecto invernadero = una cobija', '#e2e8f0', 14)}`),
    experimento: () => svg(`<path d="M170 40 H230 V110 L290 220 Q296 236 280 236 H120 Q104 236 110 220 L170 110 Z" fill="none" stroke="#e2e8f0" stroke-width="5"/><path d="M140 180 H260 L286 226 Q288 232 280 232 H120 Q112 232 114 226 Z" fill="#2dd4bf" fill-opacity=".7"/><circle cx="180" cy="205" r="7" fill="#fff" fill-opacity=".6"/><circle cx="215" cy="195" r="5" fill="#fff" fill-opacity=".6"/>`),
    pregunta: () => svg(`<circle cx="200" cy="130" r="100" fill="#2dd4bf" fill-opacity=".18" stroke="#2dd4bf" stroke-width="4"/>${txt(200, 176, '?', '#5eead4', 140, 'middle', 800)}`),
    datos: () => svg(`<rect x="40" y="40" width="320" height="180" rx="16" fill="#0f172a" stroke="#2dd4bf" stroke-width="3"/><path d="M60 190 L120 150 L170 170 L230 100 L280 120 L340 70" stroke="#2dd4bf" stroke-width="5" fill="none"/>${[[120, 150], [230, 100], [340, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#fbbf24"/>`).join('')}`),
  };
  const ilustracion = (k) => (ILUS[k] || ILUS.pregunta)();

  /** Diapositivas de una guía: se derivan de los mismos datos (no hay un segundo contenido). */
  function diapositivasGuia(g) {
    return [
      { etq: `${g.icono} ${g.titulo}`, titulo: g.pregunta, texto: g.idea, ilus: g.ilus },
      ...g.tablero.map((t) => ({ etq: 'Para el tablero', titulo: t.titulo, texto: t.explica, compara: t.compara, ilus: t.ilus })),
      ...g.ideas.slice(0, 2).map((i) => ({ etq: '¿Mito o realidad?', titulo: `«${i.mito}»`, texto: i.realidad, ilus: 'pregunta' })),
      { etq: 'Experimento casero', titulo: g.experimento.titulo, lista: g.experimento.materiales, ilus: 'experimento' },
      { etq: 'Cierre · ticket de salida', titulo: g.cierre, texto: '', ilus: 'pregunta' },
    ];
  }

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
      ${seccion('materiales', '🧰', 'Taller de materiales', 'Crea talleres y exámenes tipo ICFES listos para imprimir, o pídeselos a VIVA', `
        <div class="do-mat-rejilla">
          <button type="button" class="do-mat-op" data-mat="taller" style="--c:#14b8a6"><span class="do-mat-ico" aria-hidden="true">📝</span><b>Crear taller</b><small>Lectura de Cartago, cálculos con los modelos de la app, gráfica, experimento casero, rúbrica y clave</small></button>
          <button type="button" class="do-mat-op" data-mat="examen" style="--c:#f97316"><span class="do-mat-ico" aria-hidden="true">🧪</span><b>Examen tipo ICFES</b><small>Preguntas del banco, cantidad y escala de notas configurables, calificación final</small></button>
          <button type="button" class="do-mat-op" data-mat="registro" style="--c:#60a5fa"><span class="do-mat-ico" aria-hidden="true">📊</span><b>Registro de notas</b><small>Resultados de los exámenes guardados en este dispositivo y exportación CSV</small></button>
          <button type="button" class="do-mat-op" data-mat="viva" style="--c:#a78bfa"><span class="do-mat-ico" aria-hidden="true">✨</span><b>Pedirle a VIVA</b><small>Escribe, por ejemplo: «hazme un taller de sismos para noveno»</small></button>
        </div>
        <div class="do-mat-chips" role="group" aria-label="Pedidos de ejemplo para VIVA">
          ${['Hazme un taller de sismos para noveno', 'Crea un examen tipo ICFES de 20 preguntas sobre El Niño', 'Genera una evaluación de placas con nota sobre 5', 'Arma un taller de deslizamientos para grado 11'].map((t) => `<button type="button" class="do-mat-chip" data-mat-viva="${esc(t)}">💬 ${esc(t)}</button>`).join('')}
        </div>
        <p class="do-fuentes">Los talleres usan el banco de 200 preguntas y los modelos de la app con valores ilustrativos (S − P, talud infinito, Manning, presión del viento, ONI). Revise siempre el material antes de entregarlo. Ningún dato de estudiantes se envía a la IA.</p>
      `)}
      ${seccion('hoy', '🚦', 'Hoy en el aula', '<span id="do-fecha"></span> · condiciones del día y recomendaciones para la jornada', `
        <figure class="do-lamina">
          <img src="assets/ilustraciones/modos/docente-aula-simulacro.webp" width="1536" height="864" loading="lazy" decoding="async"
               alt="Lámina del Modo Docente: 1) semáforo de la jornada con calor, UV, lluvia, ONI y sismos; 2) simulacro inclusivo con alerta visual; 3) juegos tipo ICFES con banco de 200 preguntas">
          <figcaption>Ciclo de clase: observar los datos de hoy, practicar con seguridad y evaluar.
            <small>Ilustración (no a escala): Msc. Néstor Fabio Montoya Palacios con Gemini (Google AI Studio).</small></figcaption>
        </figure>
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
        <p class="nota do-juegos-nota">Juegos con un banco de 200 preguntas de sismos, tectónica, tiempo y clima, El Niño, agua, gestión del riesgo y el territorio de Cartago; el docente elige cuántas preguntas y el nivel.</p>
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

    // Datos de hoy para la clase, guías, proyector y generador de actividades (sección 5).
    try { montarAula(cuerpo, ctx); } catch (e) { console.error('Docente · aula', e); }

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

    /* ======================= 4.00 TALLER DE MATERIALES (talleres, examen, VIVA) ======================= */
    $('#docente-materiales')?.addEventListener('click', (ev) => {
      const chip = ev.target.closest('[data-mat-viva]');
      if (chip) { if (typeof VivaChat !== 'undefined') VivaChat.preguntar(chip.dataset.matViva); return; }
      const b = ev.target.closest('[data-mat]'); if (!b) return;
      const q = b.dataset.mat;
      if (q === 'taller') { if (typeof Talleres !== 'undefined') Talleres.abrir(); return; }
      if (q === 'examen') {
        if (typeof ExamenICFES !== 'undefined' && ExamenICFES.abrir) ExamenICFES.abrir();
        else irA.juegos(); // respaldo: el examen tipo ICFES de la galería de juegos
        return;
      }
      if (q === 'registro') {
        if (typeof ExamenICFES !== 'undefined' && ExamenICFES.abrir) { ExamenICFES.abrir(); document.querySelector('.ex-ov [data-x="registro"]')?.click(); } else irA.juegos();
        return;
      }
      if (q === 'viva' && typeof VivaChat !== 'undefined') VivaChat.abrir();
    });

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

  /* ==========================================================================
   * 5. AULA: datos de hoy para la clase, guías, proyector y generador
   *    Se monta desde render() como secciones hijas directas de `cuerpo`
   *    (id docente-<id>, para el índice y el scroll-spy de modos.js).
   *    Atributos propios data-do-* (no se cruzan con data-ir/data-ia/data-imp).
   * ========================================================================== */
  const MANIZALES_M = 2150, CARTAGO_M = 917;   // altitudes aproximadas (m s. n. m.) para la pregunta de pisos térmicos
  const fmtFecha = (t) => new Date(t).toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' });
  const signo = (v, d = 2) => `${v > 0 ? '+' : ''}${num(v, d)}`;

  /** Preguntas para abrir la clase con los datos de hoy. Si falta un dato: null (nunca relleno). */
  function preguntasClase(d) {
    const out = { sismo: null, clima: null, oni: null };
    const s = d.sismo;
    if (s) {
      const o = s.ondas;
      out.sismo = {
        resumen: `M ${num(s.mag, 1)} · ${s.lugar || 'lugar sin nombre'} · ${fmtFecha(s.tiempo)} (hace ${s.dias} día${s.dias === 1 ? '' : 's'})${isFinite(s.dist_km) ? ` · a ${num(s.dist_km, 0)} km de Cartago` : ''}${isFinite(s.prof_km) ? ` · ${num(s.prof_km, 0)} km de profundidad` : ''}`,
        pregunta: o ? `Este sismo ocurrió a unos ${num(s.dist_km, 0)} km de Cartago y ${num(s.prof_km, 0)} km bajo tierra. ¿Cuántos segundos pasaron entre la llegada de la onda P y la de la onda S a Cartago?` : '¿Lo sintieron? ¿Qué se siente primero en un sismo y por qué?',
        respuesta: o ? `Distancia al foco ≈ ${num(o.d, 0)} km. Onda P ≈ ${num(o.tP, 1)} s, onda S ≈ ${num(o.tS, 1)} s: diferencia S − P ≈ ${num(o.sp, 1)} s (modelo escolar: Vp = 6,0 km/s, Vs = 3,5 km/s, trayecto recto).` : '',
      };
    }
    const c = d.clima;
    if (c && (c.tmax != null || c.ahora != null)) {
      const lluvia = c.lluvia != null && c.lluvia >= 50;
      const t = c.tmax ?? c.ahora;
      const dT = (6 * (MANIZALES_M - CARTAGO_M)) / 1000;
      out.clima = {
        resumen: [c.ahora != null ? `Ahora ${num(c.ahora, 0)} °C` : null, c.tmax != null ? `máx. ${num(c.tmax, 0)} °C` : null, c.tmin != null ? `mín. ${num(c.tmin, 0)} °C` : null,
          c.lluvia != null ? `lluvia ${num(c.lluvia, 0)} %` : null, c.viento != null ? `viento ${num(c.viento, 0)} km/h` : null, c.rafaga != null ? `ráfagas ${num(c.rafaga, 0)} km/h` : null].filter(Boolean).join(' · '),
        pregunta: lluvia
          ? `Hoy la probabilidad de lluvia en Cartago es del ${num(c.lluvia, 0)} %. ¿Significa que lloverá el ${num(c.lluvia, 0)} % del día, en el ${num(c.lluvia, 0)} % de la ciudad o algo distinto?`
          : `Hoy la máxima prevista en Cartago (unos ${CARTAGO_M} m) es de ${num(t, 0)} °C. Si la temperatura baja unos 6 °C por cada 1 000 m, ¿cuál sería, aproximadamente, la máxima en Manizales (unos ${num(MANIZALES_M, 0)} m)?`,
        respuesta: lluvia
          ? 'Es la probabilidad horaria más alta del día: en la hora más lluviosa, los modelos de pronóstico (Open-Meteo) dan ese porcentaje de que llueva en ese punto. No es la fracción del día ni del territorio que se mojará.'
          : `Diferencia de altura ≈ ${num(MANIZALES_M - CARTAGO_M, 0)} m → unos ${num(dT, 1)} °C menos: ≈ ${num(t - dT, 0)} °C (estimación con el gradiente medio; no es un pronóstico de Manizales).`,
      };
    }
    const o = d.oni;
    if (o) {
      const neutral = Math.abs(o.oni) < 0.5;
      out.oni = {
        resumen: `ONI ${signo(o.oni)} °C · trimestre ${o.temporada} ${o.anio} (último publicado por la NOAA) → ${o.texto}`,
        pregunta: neutral
          ? 'El océano Pacífico está ahora en fase neutral. Si llegara El Niño, ¿qué esperarían para las lluvias y los ríos de Cartago?'
          : `El agua del Pacífico ecuatorial está ${o.oni > 0 ? 'más caliente' : 'más fría'} de lo normal en unos ${num(Math.abs(o.oni), 1)} °C. ¿Cómo puede eso cambiar las lluvias de Cartago, a cientos de kilómetros del mar?`,
        respuesta: 'En la región andina, El Niño suele traer menos lluvia y más calor; La Niña, más lluvia. Un solo trimestre no basta: un episodio exige 5 trimestres seguidos por encima de +0,5 °C (o por debajo de −0,5 °C).',
      };
    }
    return out;
  }

  /* ---------- Proyector: diapositivas a pantalla completa ---------- */
  let proyActual = null;
  function proyectar(diapos, titulo) {
    if (!diapos?.length) return;
    proyActual?.cerrar();
    const previo = document.activeElement;
    const el = document.createElement('div');
    el.className = 'do-proy';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', `Proyector: ${titulo}`);
    el.tabIndex = -1;
    el.innerHTML = `
      <header class="do-proy-cab"><b>${esc(titulo)}</b><span class="do-proy-cont" aria-live="polite"></span>
        <div class="do-proy-acc"><button type="button" data-p="full" title="Pantalla completa (F)" aria-label="Pantalla completa">⛶</button><button type="button" data-p="cerrar" title="Salir (Esc)" aria-label="Salir del proyector">✕</button></div></header>
      <main class="do-proy-lienzo"></main>
      <footer class="do-proy-pie"><button type="button" data-p="ant">← Anterior</button><div class="do-proy-puntos" aria-hidden="true"></div><button type="button" data-p="sig">Siguiente →</button></footer>`;
    document.body.appendChild(el);
    const n = diapos.length;
    let i = 0, full = false;
    const pintar = () => {
      const d = diapos[i];
      el.querySelector('.do-proy-lienzo').innerHTML = `
        <article class="do-diapo${d.ilus ? '' : ' do-diapo-solo'}">
          <div class="do-diapo-txt">
            <span class="do-diapo-etq">${esc(d.etq || '')}</span>
            <h2>${esc(d.titulo)}</h2>
            ${d.texto ? `<p>${esc(d.texto)}</p>` : ''}
            ${d.compara ? `<p class="do-diapo-comp"><span aria-hidden="true">🔁</span> ${esc(d.compara)}</p>` : ''}
            ${d.lista ? `<ul>${d.lista.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
            ${d.respuesta ? `<details class="do-diapo-resp"><summary>Ver respuesta</summary><p>${esc(d.respuesta)}</p></details>` : ''}
          </div>
          ${d.ilus ? `<figure class="do-diapo-ilus">${ilustracion(d.ilus)}</figure>` : ''}
        </article>`;
      el.querySelector('.do-proy-cont').textContent = `${i + 1} / ${n}`;
      el.querySelector('.do-proy-puntos').innerHTML = diapos.map((_, k) => `<i class="${k === i ? 'do-on' : ''}"></i>`).join('');
      el.querySelector('[data-p="ant"]').disabled = i === 0;
      el.querySelector('[data-p="sig"]').disabled = i === n - 1;
    };
    const ir = (k) => { const j = Math.max(0, Math.min(n - 1, k)); if (j !== i) { i = j; pintar(); } };
    const pantalla = () => {
      if (document.fullscreenElement) { full = false; document.exitFullscreen?.().catch(() => {}); return; }
      if (!el.requestFullscreen) return;   // respaldo: la capa fija ya ocupa toda la ventana
      el.requestFullscreen().then(() => { full = true; }).catch(() => { full = false; });
    };
    const tecla = (e) => {
      const k = e.key;
      const mapa = { ArrowRight: () => ir(i + 1), PageDown: () => ir(i + 1), ' ': () => ir(i + 1), ArrowLeft: () => ir(i - 1), PageUp: () => ir(i - 1), Home: () => ir(0), End: () => ir(n - 1), Escape: () => cerrar(), f: pantalla, F: pantalla };
      if (!mapa[k]) return;
      if (k === ' ' && e.target.closest?.('button, summary')) return;   // la barra activa el botón enfocado
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();   // que modos.js no minimice con Esc
      mapa[k]();
    };
    const alCambiarFull = () => { if (!document.fullscreenElement && full) cerrar(); };   // Esc del navegador en pantalla completa
    function cerrar() {
      window.removeEventListener('keydown', tecla, true);
      document.removeEventListener('fullscreenchange', alCambiarFull);
      if (document.fullscreenElement === el) { full = false; document.exitFullscreen?.().catch(() => {}); }
      el.remove(); proyActual = null;
      try { previo?.focus?.(); } catch { /* sin foco previo */ }
    }
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      ({ ant: () => ir(i - 1), sig: () => ir(i + 1), cerrar, full: pantalla })[b.dataset.p]();
    });
    // Deslizamiento táctil (celular, tableta, pantalla interactiva): izquierda = siguiente, derecha = anterior.
    let toque = null;
    const lienzo = el.querySelector('.do-proy-lienzo');
    lienzo.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; toque = { x: t.clientX, y: t.clientY }; }, { passive: true });
    lienzo.addEventListener('touchend', (e) => {
      if (!toque) return;
      const t = e.changedTouches[0], dx = t.clientX - toque.x, dy = t.clientY - toque.y;
      toque = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) ir(dx < 0 ? i + 1 : i - 1);
    }, { passive: true });
    window.addEventListener('keydown', tecla, true);
    document.addEventListener('fullscreenchange', alCambiarFull);
    proyActual = { cerrar, el, ir: (k) => ir(k), indice: () => i };
    pintar();
    el.focus();
    pantalla();   // intenta pantalla completa (gesto del usuario); si el navegador la niega, queda la capa fija
  }

  /* ---------- Hojas imprimibles del generador ---------- */
  const NIVEL_TXT = { 1: 'básico', 2: 'medio', 3: 'avanzado', mixto: 'mixto' };
  const DIR_TXT = { '0,1': '→', '1,0': '↓', '1,1': '↘', '-1,1': '↗', '0,-1': '←', '-1,0': '↑', '-1,-1': '↖', '1,-1': '↙' };
  const LETRAS = 'ABCD';
  const lineaDatos = '<div class="do-act-datos"><span>Nombre: ______________________________</span><span>Grado: ________</span><span>Fecha: ____________</span></div>';

  function htmlTaller(r, tema, nivel) {
    return `${lineaDatos}
      <p class="do-act-instr"><b>Instrucciones.</b> Lee con atención y marca con una X la única respuesta correcta. Tema: ${esc(tema.nombre)} · nivel ${NIVEL_TXT[nivel]} · ${r.items.length} preguntas.</p>
      <ol class="do-act-preg">${r.items.map((q) => `
        <li>${q.contexto ? `<div class="do-act-ctx">${q.contexto}</div>` : ''}<p>${esc(q.enunciado)}</p>
          <ol class="do-act-ops">${q.opciones.map((o, k) => `<li><b>${LETRAS[k]}.</b> ${esc(o)}</li>`).join('')}</ol></li>`).join('')}</ol>
      <section class="do-act-clave">
        <h2>Clave de respuestas (para el docente)</h2>
        <p class="do-imp-meta">Taller «${esc(tema.nombre)}» · nivel ${NIVEL_TXT[nivel]} · semilla ${r.semilla}: con la misma semilla se obtiene el mismo taller y la misma clave.</p>
        <table><thead><tr><th>#</th><th>Resp.</th><th>Explicación</th></tr></thead>
        <tbody>${r.items.map((q, k) => `<tr><td>${k + 1}</td><td><b>${LETRAS[q.correcta]}</b></td><td>${esc(q.explicacion)} <small>(${esc(q.id)})</small></td></tr>`).join('')}</tbody></table>
      </section>`;
  }
  function htmlSopa(s, tema, nivel) {
    const enSol = new Set();
    s.puestas.forEach((p) => { for (let k = 0; k < p.palabra.length; k++) enSol.add(`${p.f + p.df * k},${p.c + p.dc * k}`); });
    const tabla = (sol) => `<table class="do-act-sopa" style="--n:${s.tam}">${s.grid.map((fila, f) => `<tr>${fila.map((x, c) => `<td${sol && enSol.has(`${f},${c}`) ? ' class="do-sol"' : ''}>${x}</td>`).join('')}</tr>`).join('')}</table>`;
    const conPalabra = Number(nivel) === 1;
    return `${lineaDatos}
      <p class="do-act-instr"><b>Instrucciones.</b> Encuentra en la sopa de letras las ${s.puestas.length} palabras${conPalabra ? '' : ' que responden a las pistas'}. Pueden estar ${Number(nivel) === 1 ? 'en horizontal (→) o en vertical (↓)' : Number(nivel) === 2 ? 'en horizontal, vertical o diagonal' : 'en cualquier dirección, incluso al revés'}. Las palabras van sin tildes ni espacios.</p>
      <div class="do-act-rejilla">${tabla(false)}
        <ol class="do-act-pistas">${s.puestas.map((p) => `<li>${conPalabra ? `<b>${esc(p.original)}</b>: ` : ''}${esc(p.pista)} <small>(${p.palabra.length} letras)</small></li>`).join('')}</ol></div>
      <section class="do-act-clave">
        <h2>Clave de respuestas (para el docente)</h2>
        <p class="do-imp-meta">Sopa de letras «${esc(tema.nombre)}» · semilla ${s.semilla} · filas y columnas contadas desde 1, arriba a la izquierda.</p>
        <div class="do-act-rejilla">${tabla(true)}
          <ol class="do-act-pistas">${s.puestas.map((p) => `<li><b>${esc(p.palabra)}</b> · fila ${p.f + 1}, columna ${p.c + 1}, ${DIR_TXT[`${p.df},${p.dc}`]}</li>`).join('')}</ol></div>
      </section>`;
  }
  function htmlCruci(cr, tema, total) {
    const mapa = new Map(cr.celdas.map((x) => [`${x.f},${x.c}`, x.letra]));
    const numeros = new Map(cr.puestas.map((p) => [`${p.f},${p.c}`, p.num]));
    const tabla = (sol) => `<table class="do-act-cruci" style="--n:${cr.cols}">${Array.from({ length: cr.filas }, (_, f) => `<tr>${Array.from({ length: cr.cols }, (_, c) => {
      const k = `${f},${c}`, l = mapa.get(k);
      if (!l) return '<td class="do-vacia"></td>';
      return `<td>${numeros.has(k) ? `<sup>${numeros.get(k)}</sup>` : ''}${sol ? l : ''}</td>`;
    }).join('')}</tr>`).join('')}</table>`;
    const pistas = (hor) => cr.puestas.filter((p) => p.hor === hor).sort((a, b) => a.num - b.num).map((p) => `<li value="${p.num}">${esc(p.pista)} <small>(${p.palabra.length})</small></li>`).join('');
    return `${lineaDatos}
      <p class="do-act-instr"><b>Instrucciones.</b> Completa el crucigrama con las palabras que responden a cada pista (sin tildes; el número entre paréntesis es la cantidad de letras).</p>
      <div class="do-act-cruci-env">${tabla(false)}</div>
      <div class="do-act-pistas-dos"><div><h3>Horizontales →</h3><ol>${pistas(true)}</ol></div><div><h3>Verticales ↓</h3><ol>${pistas(false)}</ol></div></div>
      <section class="do-act-clave">
        <h2>Clave de respuestas (para el docente)</h2>
        <p class="do-imp-meta">Crucigrama «${esc(tema.nombre)}» · semilla ${cr.semilla} · se ubicaron ${cr.puestas.length} de ${total} palabras del tema.</p>
        <div class="do-act-cruci-env">${tabla(true)}</div>
        <ol class="do-act-pistas">${[...cr.puestas].sort((a, b) => a.num - b.num || (a.hor ? -1 : 1)).map((p) => `<li value="${p.num}"><b>${esc(p.palabra)}</b> (${p.hor ? 'horizontal' : 'vertical'})</li>`).join('')}</ol>
      </section>`;
  }

  function htmlGuiaImpresa(g) {
    const total = g.momentos.reduce((a, m) => a + m.min, 0);
    return `
      <p class="do-imp-meta">${esc(g.grado)} · ${total} min</p>
      <p><b>Pregunta para empezar.</b> ${esc(g.pregunta)}</p>
      <p><b>Idea central.</b> ${esc(g.idea)}</p>
      <h2>Conexión con el Plan de Área de Ciencias Naturales 2027 (I.E. María Auxiliadora)</h2>
      ${g.citas.map((c) => `<p><i>${CAMPO_TXT[c.campo]} (${esc(c.componente)}):</i> «${esc(c.texto)}» — ${refCita(c)}</p>`).join('')}
      <p class="do-imp-nota">${esc(g.notaPlan)}</p>
      <h2>Cómo explicarlo en el tablero</h2>
      <ol>${g.tablero.map((t) => `<li><b>${esc(t.titulo)}.</b> ${esc(t.explica)}<br><i>Comparación:</i> ${esc(t.compara)}</li>`).join('')}</ol>
      <h2>Ideas previas frecuentes y cómo corregirlas</h2>
      <table><thead><tr><th>Idea previa</th><th>Cómo corregirla</th></tr></thead><tbody>${g.ideas.map((x) => `<tr><td>${esc(x.mito)}</td><td>${esc(x.realidad)}</td></tr>`).join('')}</tbody></table>
      <h2>Experimento casero: ${esc(g.experimento.titulo)}</h2>
      <p><b>Materiales:</b> ${g.experimento.materiales.map(esc).join('; ')}.</p>
      <ol>${g.experimento.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
      <p><b>Qué se observa.</b> ${esc(g.experimento.observa)}</p>
      <p class="do-imp-nota">Seguridad: ${esc(g.experimento.seguridad)}</p>
      <h2>Secuencia de la clase</h2>
      <table><thead><tr><th>Momento</th><th>Min</th><th>Qué hacer</th></tr></thead><tbody>${g.momentos.map((m) => `<tr><td>${m.fase}</td><td>${m.min}</td><td>${esc(m.texto)}</td></tr>`).join('')}</tbody></table>
      <p><b>Ticket de salida.</b> ${esc(g.cierre)}</p>`;
  }

  /** LaTeX del banco (\( … \)) a texto legible en un mensaje: \dfrac{a}{b} → (a)/(b), 1{,}5 → 1,5, \cdot → ·. */
  function latexPlano(t) {
    let x = String(t).replace(/\{,\}/g, ',');
    for (let k = 0; k < 3; k++) x = x.replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)');
    return x.replace(/\\[()[\]]/g, '').replace(/\{,\}/g, ',').replace(/\\(?:text|mathrm|mathbf)\{([^{}]*)\}/g, '$1')
      .replace(/\\log/g, 'log').replace(/\\cdot/g, '·').replace(/\\times/g, '×').replace(/\\approx/g, '≈').replace(/\\Delta/g, 'Δ').replace(/\\rho/g, 'ρ').replace(/\\,|\\;|\\ /g, ' ')
      .replace(/\^\{([^{}]*)\}/g, '^$1').replace(/_\{([^{}]*)\}/g, '_$1').replace(/\\left|\\right/g, '').replace(/[{}]/g, '');
  }
  /** Texto plano de una hoja (sin la clave de respuestas) para compartir con la API Web Share. */
  function textoPlano(html) {
    const d = document.createElement('div');
    d.innerHTML = html;
    d.querySelectorAll('.do-act-clave, .katex-mathml').forEach((x) => x.remove());
    d.querySelectorAll('.do-act-sopa, .do-act-cruci').forEach((x) => x.replaceWith('(La cuadrícula está en la versión impresa o en PDF.)'));
    d.querySelectorAll('.do-act-datos span').forEach((x) => x.append('   '));
    d.querySelectorAll('li, p, h1, h2, h3, h4, h5, tr, div').forEach((x) => x.append('\n'));
    return latexPlano(d.textContent).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  }
  const puedeCompartir = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  async function compartir(titulo, texto, ctx) {
    if (!puedeCompartir()) return ctx.toast('Este navegador no permite compartir; use 🖨️ Imprimir → Guardar como PDF.');
    try { await navigator.share({ title: titulo, text: `${titulo}\n\n${texto}\n\n— Cartago Viva 360 IA (material educativo)` }); }
    catch (e) { if (e?.name !== 'AbortError') ctx.toast('No se pudo compartir.'); }
  }

  function montarAula(cuerpo, ctx) {
    const $ = (s) => cuerpo.querySelector(s);
    const st = leer();
    const banco = typeof BancoPreguntas !== 'undefined' ? BancoPreguntas : null;
    const sec = (id, icono, titulo, sub, html) => `
      <section class="do-sec" id="docente-${id}">
        <header class="do-sec-cab"><span class="do-sec-ico" aria-hidden="true">${icono}</span><div><h2>${titulo}</h2><p>${sub}</p></div></header>
        ${html}
      </section>`;

    $('#docente-hoy').insertAdjacentHTML('afterend', `
      ${sec('clase', '💬', 'Datos de hoy para abrir la clase', 'El último sismo cercano, el tiempo de hoy y El Niño, cada uno con una pregunta para empezar', `
        <div class="do-clase" id="do-clase"></div>
        <div class="do-botones">
          <button class="btn" id="do-clase-proy">📽️ Proyectar las preguntas</button>
          <button class="btn-fantasma" id="do-clase-act">🔄 Actualizar</button>
        </div>
        <p class="do-fuentes">Fuentes: USGS (último sismo M≥4 a menos de 200 km del catálogo cargado), Open-Meteo (pronóstico de modelo para Cartago), NOAA CPC (ONI, último trimestre publicado). Los tiempos de las ondas usan un modelo escolar (Vp = 6,0 km/s, Vs = 3,5 km/s). Si un dato no llegó, la tarjeta dice «sin conexión». <b>No es una alerta oficial.</b></p>
      `)}
      ${sec('guias', '🧑‍🏫', 'Guías de clase', 'Cinco temas con citas del Plan de Área 2027, explicación para el tablero, ideas previas, experimento casero y secuencia con tiempos', `
        <div class="do-guia-tabs" id="do-guia-tabs" role="tablist" aria-label="Temas de las guías">
          ${GUIAS.map((g) => `<button role="tab" data-do-guia="${g.id}" style="--c:${g.color}" aria-selected="false"><span aria-hidden="true">${g.icono}</span>${g.titulo}</button>`).join('')}
        </div>
        <div id="do-guia" role="tabpanel"></div>
      `)}
      ${sec('actividades', '📝', 'Generador de actividades', 'Talleres con el banco de 200 preguntas, sopas de letras y crucigramas, listos para imprimir con la clave aparte', `
        <article class="do-tarjeta">
          <div class="do-act-ctrl">
            <div class="campo">Actividad
              <div class="do-seg" id="do-act-tipo" role="group" aria-label="Tipo de actividad">
                <button data-do-tipo="taller" aria-pressed="false">📝 Taller</button><button data-do-tipo="sopa" aria-pressed="false">🔤 Sopa</button><button data-do-tipo="cruci" aria-pressed="false">✏️ Crucigrama</button>
              </div>
            </div>
            <label class="campo">Tema<select id="do-act-tema">${TEMAS_ACT.map((t) => `<option value="${t.id}">${t.icono} ${t.nombre}</option>`).join('')}</select></label>
            <label class="campo">Nivel<select id="do-act-nivel"><option value="1">Básico</option><option value="2">Medio</option><option value="3">Avanzado</option><option value="mixto">Mixto</option></select></label>
            <label class="campo" id="do-act-n-campo">Preguntas<input type="number" id="do-act-n" min="3" max="20" step="1" inputmode="numeric"></label>
            <label class="campo">Semilla<span class="do-act-semilla"><input type="number" id="do-act-semilla" min="1" max="99999" step="1" inputmode="numeric"><button type="button" class="btn-fantasma" id="do-act-azar" title="Otra versión al azar" aria-label="Nueva semilla al azar">🎲</button></span></label>
          </div>
          <div class="do-botones">
            <button class="btn" id="do-act-generar">⚙️ Generar</button>
            <button class="btn" id="do-act-imprimir">🖨️ Imprimir (clave en página aparte)</button>
            <button class="btn-fantasma" id="do-act-compartir" hidden>📤 Compartir (sin la clave)</button>
          </div>
          <p class="do-suave" id="do-act-info" aria-live="polite"></p>
        </article>
        <div class="do-hoja-env"><div class="do-hoja" id="do-act-hoja"></div></div>
        <p class="do-fuentes">Vista previa de la hoja. Al imprimir, la clave de respuestas sale en una página aparte. La línea de información estima cuántas páginas ocupará el taller en hoja carta (las preguntas con tablas de datos ocupan más). La misma semilla reproduce la misma actividad (útil para tener la clave más tarde).</p>
      `)}
    `);

    /* ---------- Datos de hoy ---------- */
    let preg = null;
    function pintarClase() {
      const d = datosClase(ctx.datos, hoyISO(), Date.now());
      preg = preguntasClase(d);
      const tarjeta = (ico, titulo, x, fuente, color) => `
        <article class="do-clase-t" style="--c:${color}">
          <header><span aria-hidden="true">${ico}</span><h3>${titulo}</h3><small>${fuente}</small></header>
          ${x ? `<p class="do-clase-res">${esc(x.resumen)}</p>
            <p class="do-clase-preg"><span aria-hidden="true">❓</span> ${esc(x.pregunta)}</p>
            ${x.respuesta ? `<details class="do-clase-resp"><summary>Respuesta para el docente</summary><p>${esc(x.respuesta)}</p></details>` : ''}`
          : '<p class="do-clase-sin">Sin conexión: el dato no está disponible ahora. Pulse «Actualizar» cuando vuelva la conexión.</p>'}
        </article>`;
      $('#do-clase').innerHTML = [
        tarjeta('🌎', 'Último sismo cercano', preg.sismo, 'USGS', '#f97316'),
        tarjeta('🌤️', 'El tiempo de hoy en Cartago', preg.clima, 'Open-Meteo · pronóstico', '#38bdf8'),
        tarjeta('🌊', 'El Niño / La Niña', preg.oni, 'NOAA CPC · ONI', '#fbbf24'),
      ].join('');
    }
    pintarClase();
    ctx.alVolverDatos(() => pintarClase());
    $('#do-clase-act').onclick = () => { pintarClase(); ctx.toast('🔄 Datos de la clase actualizados'); };
    $('#do-clase-proy').onclick = () => {
      const dia = [['sismo', 'Datos de hoy · Sismo', 'foco'], ['clima', 'Datos de hoy · Tiempo en Cartago', 'ciclo'], ['oni', 'Datos de hoy · El Niño / La Niña', 'nino']]
        .filter(([k]) => preg?.[k]).map(([k, etq, ilus]) => ({ etq, titulo: preg[k].pregunta, texto: preg[k].resumen, respuesta: preg[k].respuesta, ilus }));
      if (!dia.length) return ctx.toast('Sin conexión: no hay datos de hoy para proyectar.');
      proyectar(dia, 'Datos de hoy para la clase');
    };

    /* ---------- Guías ---------- */
    let guiaId = GUIAS.some((g) => g.id === st.guia) ? st.guia : GUIAS[0].id;
    const guiaDe = (id) => GUIAS.find((g) => g.id === id) || GUIAS[0];
    function htmlGuia(g) {
      const total = g.momentos.reduce((a, m) => a + m.min, 0);
      return `
        <article class="do-guia" style="--c:${g.color}">
          <header class="do-guia-cab">
            <span class="do-guia-ico" aria-hidden="true">${g.icono}</span>
            <div class="do-guia-tit"><h3>${g.titulo}</h3><div class="do-chips"><span>🎓 ${esc(g.grado)}</span><span>⏳ ${total} min</span></div></div>
          </header>
          <blockquote class="do-pregunta">❓ ${esc(g.pregunta)}</blockquote>
          <p class="do-guia-idea"><b>Idea central.</b> ${esc(g.idea)}</p>
          <div class="do-botones">
            <button class="btn" data-do-proy="${g.id}">📽️ Proyectar (${diapositivasGuia(g).length} diapositivas)</button>
            <button class="btn-fantasma" data-do-impguia="${g.id}">🖨️ Imprimir guía</button>
            <button class="btn-fantasma" data-do-taller="${g.id}">📝 Taller de este tema</button>
            ${puedeCompartir() ? `<button class="btn-fantasma" data-do-compguia="${g.id}">📤 Compartir</button>` : ''}
          </div>

          <div class="do-caja do-plan do-guia-plan"><b>🔗 Plan de Área CN 2027 · citas textuales</b>
            ${g.citas.map((c) => `<p><small>${CAMPO_TXT[c.campo]} · ${esc(c.componente)}</small>«${esc(c.texto)}»<cite>— ${refCita(c)}</cite></p>`).join('')}
            <p class="do-plan-nota">${esc(g.notaPlan)}</p>
          </div>

          <h4 class="do-h3">1 · Cómo explicarlo en el tablero</h4>
          <div class="do-guia-tablero">
            ${g.tablero.map((t, k) => `
              <section class="do-guia-idea-t">
                <figure>${ilustracion(t.ilus)}</figure>
                <div><h5>${k + 1}. ${esc(t.titulo)}</h5><p>${esc(t.explica)}</p>
                <p class="do-guia-comp"><span aria-hidden="true">🔁</span> <b>Comparación:</b> ${esc(t.compara)}</p></div>
              </section>`).join('')}
          </div>

          <h4 class="do-h3">2 · Ideas previas frecuentes y cómo corregirlas</h4>
          <div class="do-guia-ideas">
            ${g.ideas.map((x) => `<div class="do-guia-mito"><p class="do-mito"><span aria-hidden="true">✗</span> «${esc(x.mito)}»</p><p class="do-real"><span aria-hidden="true">✓</span> ${esc(x.realidad)}</p></div>`).join('')}
          </div>

          <h4 class="do-h3">3 · Experimento casero: ${esc(g.experimento.titulo)}</h4>
          <div class="do-guia-exp">
            <div class="do-caja"><b>🧺 Materiales (bajo costo)</b><ul>${g.experimento.materiales.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>
            <div class="do-caja"><b>👣 Pasos</b><ol>${g.experimento.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol></div>
            <div class="do-caja"><b>👀 Qué se observa y por qué</b><p>${esc(g.experimento.observa)}</p><p class="do-guia-seg">⚠️ ${esc(g.experimento.seguridad)}</p></div>
          </div>

          <h4 class="do-h3">4 · Secuencia de la clase (${total} min)</h4>
          <div class="do-guia-linea" aria-hidden="true">${g.momentos.map((m) => `<i style="flex:${m.min}"><b>${m.fase}</b> ${m.min}′</i>`).join('')}</div>
          <ol class="do-momentos do-guia-momentos">
            ${g.momentos.map((m) => `<li><div class="do-momento-cab"><b>${m.fase}</b><small>${m.min} min</small></div><p>${esc(m.texto)}</p></li>`).join('')}
          </ol>
          <p class="do-guia-cierre"><b>🎟️ Ticket de salida:</b> ${esc(g.cierre)}</p>
        </article>`;
    }
    function pintarGuia() {
      const g = guiaDe(guiaId);
      cuerpo.querySelectorAll('#do-guia-tabs button').forEach((b) => { const on = b.dataset.doGuia === g.id; b.setAttribute('aria-selected', String(on)); b.classList.toggle('do-activo', on); });
      $('#do-guia').innerHTML = htmlGuia({ ...g, citas: CITAS_PLAN[g.id] || [] });
    }
    $('#do-guia-tabs').onclick = (e) => {
      const b = e.target.closest('[data-do-guia]'); if (!b) return;
      guiaId = b.dataset.doGuia; guardar({ guia: guiaId }); pintarGuia();
    };
    pintarGuia();

    /* ---------- Generador de actividades ---------- */
    const A = { tipo: 'taller', tema: 'sismos', nivel: '1', n: 6, semilla: 2026, ...(st.act || {}) };
    if (!['taller', 'sopa', 'cruci'].includes(A.tipo)) A.tipo = 'taller';
    if (!TEMAS_ACT.some((t) => t.id === A.tema)) A.tema = 'sismos';
    $('#do-act-tema').value = A.tema; $('#do-act-nivel').value = String(A.nivel); $('#do-act-n').value = A.n; $('#do-act-semilla').value = A.semilla;
    let hoja = null;   // { titulo, html }
    function leerControles() {
      A.tema = $('#do-act-tema').value; A.nivel = $('#do-act-nivel').value;
      A.n = Math.max(3, Math.min(20, Math.round(Number($('#do-act-n').value) || 8)));
      A.semilla = Math.max(1, Math.min(99999, Math.round(Number($('#do-act-semilla').value) || 1)));
      $('#do-act-n').value = A.n; $('#do-act-semilla').value = A.semilla;
      guardar({ act: A });
    }
    function generar() {
      leerControles();
      cuerpo.querySelectorAll('#do-act-tipo button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.doTipo === A.tipo)));
      $('#do-act-n-campo').hidden = A.tipo !== 'taller';
      const info = $('#do-act-info'), caja = $('#do-act-hoja');
      if (!banco) { info.textContent = 'El banco de preguntas no está cargado.'; caja.innerHTML = ''; hoja = null; return; }
      const tema = TEMAS_ACT.find((t) => t.id === A.tema) || TEMAS_ACT[0];
      const notaVientos = tema.id === 'vientos' ? ' El banco no tiene un tema «vientos»: estas preguntas y palabras salen del tema «clima» (presión, viento, brisas y más).' : '';
      const palabras = banco.PALABRAS.filter((p) => !tema.banco || tema.banco.includes(p.tema));
      if (A.tipo === 'taller') {
        const r = generarTaller(banco.PREGUNTAS, tema.id, A.nivel, A.n, A.semilla);
        if (!r.items.length) { info.textContent = 'No hay preguntas para ese tema y nivel.'; caja.innerHTML = ''; hoja = null; return; }
        info.textContent = `${r.items.length} preguntas · ${r.disponibles} disponibles del tema en el nivel ${NIVEL_TXT[A.nivel]}.${r.ampliado ? ' No alcanzaban: se completó con preguntas de otros niveles del mismo tema.' : ''}${r.items.length < A.n ? ` Solo hay ${r.items.length} preguntas en total para este tema.` : ''}${notaVientos}`;
        hoja = { titulo: `Taller: ${tema.nombre}`, html: htmlTaller(r, tema, A.nivel) };
      } else if (A.tipo === 'sopa') {
        const nivelSopa = A.nivel === 'mixto' ? 2 : Number(A.nivel);
        const tam = Math.min(16, Math.max(12, ...palabras.map((p) => normalizarPalabra(p.palabra).length + 1)));
        const s = { ...generarSopa(palabras, tam, nivelSopa, A.semilla), semilla: A.semilla };
        info.textContent = `Sopa de ${tam} × ${tam} con ${s.puestas.length} palabras (de ${palabras.length} del tema). Nivel ${NIVEL_TXT[nivelSopa]}: ${nivelSopa === 1 ? 'solo → y ↓, con la palabra visible' : nivelSopa === 2 ? 'con diagonales, solo pistas' : 'en todas las direcciones, solo pistas'}.${notaVientos}`;
        hoja = { titulo: `Sopa de letras: ${tema.nombre}`, html: htmlSopa(s, tema, nivelSopa) };
      } else {
        const cr = { ...generarCrucigrama(palabras, 10, A.semilla), semilla: A.semilla };
        if (!cr.puestas.length) { info.textContent = 'No se pudo armar el crucigrama con esas palabras.'; caja.innerHTML = ''; hoja = null; return; }
        info.textContent = `Crucigrama de ${cr.filas} × ${cr.cols}: se ubicaron ${cr.puestas.length} de ${palabras.length} palabras del tema (las que no cruzan se omiten).${cr.filas > 26 ? ' Cuadrícula alta: con otra semilla 🎲 puede salir más compacta para imprimir en una hoja.' : ''}${notaVientos}`;
        hoja = { titulo: `Crucigrama: ${tema.nombre}`, html: htmlCruci(cr, tema, palabras.length) };
      }
      caja.innerHTML = `<h1>${esc(hoja.titulo)}</h1>${hoja.html}`;
      ctx.tex(caja);
      // Estimación de páginas del taller en hoja carta (216 × 279 mm, márgenes de 15 mm → 186 × 249 mm útiles).
      if (A.tipo === 'taller') {
        const marca = hoja;
        setTimeout(() => {
          if (hoja !== marca) return;
          const sim = document.createElement('div');
          sim.style.cssText = 'position:absolute;left:-10000px;top:0;width:186mm;font:10pt/1.3 Inter,"Segoe UI",Arial,sans-serif;';
          sim.innerHTML = `<div style="height:14mm"></div>${caja.innerHTML}`;
          sim.querySelector('.do-act-clave')?.remove();
          sim.querySelectorAll('.do-act-preg > li').forEach((li) => { li.style.marginBottom = '7pt'; });
          sim.querySelectorAll('.do-act-ctx').forEach((x) => { x.style.fontSize = '0.9em'; });
          document.body.appendChild(sim);
          const mm = (sim.getBoundingClientRect().height * 25.4) / 96 + 10;
          sim.remove();
          const pags = Math.max(1, Math.ceil(mm / 249));
          info.textContent += ` Estimación al imprimir en carta: ${pags === 1 ? '1 página' : `${pags} páginas`} de preguntas + 1 de clave${pags > 1 ? '; reduzca el número de preguntas si la quiere en una sola hoja' : ''}.`;
        }, 120);
      }
    }
    $('#do-act-tipo').onclick = (e) => { const b = e.target.closest('[data-do-tipo]'); if (!b) return; A.tipo = b.dataset.doTipo; generar(); };
    ['#do-act-tema', '#do-act-nivel', '#do-act-n', '#do-act-semilla'].forEach((s) => { $(s).onchange = generar; });
    $('#do-act-generar').onclick = generar;
    $('#do-act-azar').onclick = () => { $('#do-act-semilla').value = 1 + Math.floor(Math.random() * 99999); generar(); };
    $('#do-act-imprimir').onclick = () => { if (!hoja) generar(); if (hoja) imprimir(hoja.titulo, `<div class="do-hoja-act">${hoja.html}</div>`); };
    $('#do-act-compartir').hidden = !puedeCompartir();
    $('#do-act-compartir').onclick = () => { if (hoja) compartir(hoja.titulo, textoPlano(hoja.html), ctx); };
    generar();

    /* ---------- Delegación propia de esta parte (data-do-*) ---------- */
    cuerpo.addEventListener('click', (e) => {
      const p = e.target.closest('[data-do-proy]');
      if (p) { const g = guiaDe(p.dataset.doProy); return proyectar(diapositivasGuia(g), `Guía · ${g.titulo}`); }
      const im = e.target.closest('[data-do-impguia]');
      if (im) { const g = guiaDe(im.dataset.doImpguia); return imprimir(`Guía de clase: ${g.titulo}`, htmlGuiaImpresa({ ...g, citas: CITAS_PLAN[g.id] || [] })); }
      const cg = e.target.closest('[data-do-compguia]');
      if (cg) { const g = guiaDe(cg.dataset.doCompguia); return compartir(`Guía de clase: ${g.titulo}`, textoPlano(htmlGuiaImpresa({ ...g, citas: CITAS_PLAN[g.id] || [] })), ctx); }
      const t = e.target.closest('[data-do-taller]');
      if (t) {
        A.tipo = 'taller'; $('#do-act-tema').value = t.dataset.doTaller; generar();
        document.getElementById('docente-actividades')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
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
    // Ecuaciones del banco de preguntas (\( … \)) con KaTeX antes de imprimir.
    try { if (typeof Modos !== 'undefined' && Modos.tex) Modos.tex(hoja); } catch (e) { console.warn(e); }
    const raiz = document.documentElement;
    raiz.classList.add('do-imprimiendo');
    const fin = () => { raiz.classList.remove('do-imprimiendo'); window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    setTimeout(() => window.print(), 60);
  }

  return { render, PURAS, SECUENCIAS, CHEQUEO, CRITERIOS, GUIAS, CITAS_PLAN, proyectar, diapositivasGuia, preguntasClase };
})();

/* ---- Registro en el marco de modos (navegador) y exportación para pruebas (Node) ---- */
if (typeof Modos !== 'undefined') {
  Modos.registrar({
    id: 'docente',
    titulo: 'Panel docente',
    subtitulo: 'Hoy en el aula · guías · actividades · juegos · simulacros · evaluación',
    icono: '📋',
    secciones: [
      { id: 'materiales', titulo: 'Taller de materiales', icono: '🧰' },
      { id: 'hoy', titulo: 'Hoy en el aula', icono: '🚦' },
      { id: 'clase', titulo: 'Datos de hoy', icono: '💬' },
      { id: 'guias', titulo: 'Guías', icono: '🧑‍🏫' },
      { id: 'actividades', titulo: 'Actividades', icono: '📝' },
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
