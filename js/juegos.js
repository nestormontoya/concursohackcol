/**
 * ============================================================================
 *  MÓDULO: Juegos — núcleo de juegos educativos de Cartago Viva 360 IA
 * ============================================================================
 *  RESPONSABILIDAD  Juegos de aula para el modo Docente (premium, educativos):
 *                     · 🎡 Ruleta del saber        · 🪢 Ahorcado del territorio
 *                     · 🪜 Escalera del saber      · 📝 Examen tipo ICFES (Saber 11)
 *                     · 📊 Estadísticas            · 🎓 Diploma de calificación
 *                   y un NÚCLEO común que también usan los juegos arcade:
 *                   ventana arrastrable/colapsable/maximizable, ventana modal de
 *                   pregunta (colapsable, con temporizador y comodines), sonidos
 *                   sintetizados (WebAudio), confeti, diploma y estadísticas.
 *  API PÚBLICA
 *     Juegos.galeria(el)      pinta las tarjetas de todos los juegos en `el`
 *     Juegos.abrir(id)        abre la configuración del juego `id`
 *     Juegos.estadisticas()   abre el panel de estadísticas
 *     Juegos.registrar(def)   registra un juego externo (arcade)
 *     Juegos._puras           funciones puras (se prueban en Node)
 *  DEPENDENCIAS (todas perezosas: NADA se toca al cargar el archivo)
 *     BancoPreguntas (js/banco-preguntas.js), Chart (Chart.js 4), localStorage.
 *  ALMACENAMIENTO  localStorage 'cv360.juegos' (partidas, máx. 300) y
 *                  'cv360.juegos.pref' (sonido, último jugador). Sin servidores.
 *  NOTA             nota = redondear(5 × aciertos / total, 1 decimal) ∈ [0, 5].
 *                   Desempeño: Superior 4,6–5,0 · Alto 4,0–4,5 · Básico 3,0–3,9 · Bajo < 3,0.
 * ============================================================================
 */
const Juegos = (() => {
  'use strict';

  /* ==========================================================================
     0. UTILIDADES GENERALES
     ========================================================================== */
  const CLAVE_DATOS = 'cv360.juegos';
  const CLAVE_PREF = 'cv360.juegos.pref';
  const MAX_PARTIDAS = 300;
  const LETRAS = ['A', 'B', 'C', 'D'];
  const NIVELES = { 1: 'Fácil', 2: 'Medio', 3: 'Difícil', mixto: 'Mixto' };
  const COMPETENCIAS = { uso: 'Uso comprensivo del conocimiento', explicacion: 'Explicación de fenómenos', indagacion: 'Indagación' };
  const COMP_CORTA = { uso: 'Uso', explicacion: 'Explicación', indagacion: 'Indagación' };
  const EQUIPOS_BASE = [
    { nombre: 'Guaduales', color: '#2dd4bf', icono: '🌿' },
    { nombre: 'Cóndores', color: '#a78bfa', icono: '🦅' },
    { nombre: 'Garzas', color: '#fbbf24', icono: '🪶' },
    { nombre: 'Samanes', color: '#fb7185', icono: '🌳' },
  ];

  /** Escapa texto para insertarlo como HTML (jugador, enunciados, opciones). */
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  /** Número con coma decimal (es-CO). */
  const coma = (n, dec = 1) => Number(n).toFixed(dec).replace('.', ',');
  /** mm:ss */
  function reloj(seg) {
    seg = Math.max(0, Math.round(seg));
    const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
    return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(s).padStart(2, '0')}`;
  }
  const limitar = (x, a, b) => Math.max(a, Math.min(b, x));
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const movimientoReducido = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hayBanco = () => typeof BancoPreguntas !== 'undefined' && BancoPreguntas && Array.isArray(BancoPreguntas.PREGUNTAS);
  const TEMAS = () => (hayBanco() && BancoPreguntas.TEMAS) || {};
  const temaInfo = (t) => TEMAS()[t] || { nombre: t || 'General', icono: '❓', color: '#94a3b8' };
  /** Renderiza fórmulas LaTeX \( … \) y $$ … $$ con KaTeX (vía Modos.tex) si está disponible. */
  function tex(el) {
    if (!el) return;
    try { if (typeof Modos !== 'undefined' && typeof Modos.tex === 'function') Modos.tex(el); } catch (e) { console.warn('KaTeX:', e); }
  }
  /** Crea un elemento con clase y HTML. */
  function nodo(tag, clase, html) {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (html != null) e.innerHTML = html;
    return e;
  }

  /* ==========================================================================
     1. FUNCIONES PURAS (sin DOM; se prueban en Node con Juegos._puras)
     ========================================================================== */

  /** Fisher–Yates sobre una COPIA. rnd: función () => [0,1). */
  function barajar(arr, rnd = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /** Copia de la pregunta con las opciones barajadas y `correcta` ajustada. No muta el banco. */
  function barajarOpciones(p, rnd = Math.random) {
    const orden = barajar(p.opciones.map((_, i) => i), rnd);
    return { ...p, opciones: orden.map((i) => p.opciones[i]), correcta: orden.indexOf(p.correcta), _orden: orden };
  }

  /** Filtra por nivel (1|2|3|'mixto') y temas (lista vacía = todos). */
  function filtrar(lista, { nivel = 'mixto', temas = [] } = {}) {
    return (lista || []).filter((p) =>
      (nivel === 'mixto' || nivel == null || Number(p.nivel) === Number(nivel)) &&
      (!temas || !temas.length || temas.includes(p.tema)));
  }

  /**
   * Selecciona `cantidad` elementos SIN repetir, filtrados, repartidos por turnos
   * entre los temas (para que todos los temas elegidos salgan) y en orden aleatorio.
   * Si se piden más de los disponibles, devuelve todos los disponibles.
   */
  function seleccionar(lista, { cantidad = 10, nivel = 'mixto', temas = [] } = {}, rnd = Math.random) {
    const base = filtrar(lista, { nivel, temas });
    const porTema = {};
    barajar(base, rnd).forEach((p) => { (porTema[p.tema] = porTema[p.tema] || []).push(p); });
    const colas = barajar(Object.values(porTema), rnd);
    const out = [];
    const n = Math.min(cantidad, base.length);
    let i = 0;
    while (out.length < n) {
      const c = colas[i % colas.length];
      if (c.length) out.push(c.shift());
      i++;
    }
    return barajar(out, rnd);
  }

  /** Preguntas listas para jugar: selección + opciones barajadas. */
  function prepararPreguntas(lista, cfg, rnd = Math.random) {
    return seleccionar(lista, cfg, rnd).map((p) => barajarOpciones(p, rnd));
  }

  /** Nota 0,0–5,0 con un decimal: 5 × aciertos / total. total = 0 → 0. */
  function calcularNota(aciertos, total) {
    if (!total || total <= 0) return 0;
    const a = limitar(Number(aciertos) || 0, 0, total);
    return limitar(Math.round((50 * a) / total) / 10, 0, 5);
  }

  /** Desempeño institucional sobre la nota YA redondeada a un decimal. */
  function desempeno(nota) {
    const n = Math.round(Number(nota) * 10) / 10;
    if (n >= 4.6) return { nivel: 'Superior', color: '#22c55e', emoji: '🏆' };
    if (n >= 4.0) return { nivel: 'Alto', color: '#2dd4bf', emoji: '🌟' };
    if (n >= 3.0) return { nivel: 'Básico', color: '#fbbf24', emoji: '👍' };
    return { nivel: 'Bajo', color: '#f87171', emoji: '💪' };
  }

  /** Frase motivadora según el desempeño. */
  function fraseMotivadora(nivel) {
    return {
      Superior: 'Dominas el territorio como un verdadero científico de Cartago. ¡Sigue inspirando a tu equipo!',
      Alto: 'Muy buen trabajo: comprendes tu territorio y sabes explicarlo. ¡Un paso más y llegas a la cima!',
      Básico: 'Vas por buen camino. Repasa los temas con menos aciertos y vuelve a intentarlo.',
      Bajo: 'Cada error es un dato para aprender. Revisa las explicaciones y juega otra vez: ¡tú puedes!',
    }[nivel] || '';
  }

  /** Letra en mayúscula sin tilde ni diéresis; la Ñ se conserva (Ñ ≠ N). */
  function normalizarLetra(ch) {
    const u = String(ch || '').toUpperCase();
    if (u === 'Ñ') return 'Ñ';
    return u.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  /** Normaliza una palabra completa letra a letra (conserva Ñ). */
  const normalizarPalabra = (w) => Array.from(String(w || '')).map(normalizarLetra).join('');
  /** ¿Es una letra jugable (A–Z o Ñ, tras normalizar)? */
  const esLetra = (ch) => /^[A-ZÑ]$/.test(normalizarLetra(ch));
  /** Representación de la palabra con huecos: letras no adivinadas → '_'; espacios y guiones visibles. */
  function palabraOculta(palabra, usadas) {
    const set = new Set(Array.from(usadas || []).map(normalizarLetra));
    return Array.from(palabra).map((ch) => (!esLetra(ch) || set.has(normalizarLetra(ch)) ? ch : '_')).join('');
  }
  /** ¿La palabra contiene la letra (comparación sin tildes)? */
  const contieneLetra = (palabra, letra) => normalizarPalabra(palabra).includes(normalizarLetra(letra));
  /** ¿Ya se descubrieron todas las letras? */
  const palabraCompleta = (palabra, usadas) => !palabraOculta(palabra, usadas).includes('_');

  /** Agrega aciertos/total por tema y por competencia a partir de una lista {pregunta, acierto}. */
  function resumir(respuestas) {
    const porTema = {}, porCompetencia = {};
    let aciertos = 0;
    respuestas.forEach(({ pregunta, acierto }) => {
      if (acierto) aciertos++;
      if (pregunta?.tema) {
        const t = (porTema[pregunta.tema] = porTema[pregunta.tema] || { aciertos: 0, total: 0 });
        t.total++; if (acierto) t.aciertos++;
      }
      if (pregunta?.competencia) {
        const c = (porCompetencia[pregunta.competencia] = porCompetencia[pregunta.competencia] || { aciertos: 0, total: 0 });
        c.total++; if (acierto) c.aciertos++;
      }
    });
    return { aciertos, total: respuestas.length, porTema, porCompetencia };
  }

  /** Puntos de una pregunta según nivel y racha (rachas de 3 → ×1,5; de 5 → ×2). */
  function puntosPregunta(nivel, racha, doble = false) {
    const base = 100 * (Number(nivel) || 1);
    const mult = racha >= 5 ? 2 : racha >= 3 ? 1.5 : 1;
    return Math.round(base * mult * (doble ? 2 : 1));
  }

  /** Celda CSV segura (comillas y separador ;). */
  function celdaCSV(v) {
    const s = String(v ?? '');
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  /** Coordenadas de la casilla n (1..N) en un tablero zigzag de `cols` columnas (fila 0 abajo). */
  function casillaXY(n, cols) {
    const i = n - 1, fila = Math.floor(i / cols), k = i % cols;
    return { fila, col: fila % 2 === 0 ? k : cols - 1 - k };
  }

  /* ==========================================================================
     2. ALMACENAMIENTO (localStorage) Y PREFERENCIAS
     ========================================================================== */
  function leerJSON(clave, defecto) {
    try { const v = JSON.parse(localStorage.getItem(clave)); return v ?? defecto; } catch { return defecto; }
  }
  function guardarJSON(clave, v) {
    try { localStorage.setItem(clave, JSON.stringify(v)); return true; } catch { return false; }
  }
  const pref = (k, d) => (leerJSON(CLAVE_PREF, {}) || {})[k] ?? d;
  const fijarPref = (k, v) => { const p = leerJSON(CLAVE_PREF, {}) || {}; p[k] = v; guardarJSON(CLAVE_PREF, p); };
  const partidas = () => { const d = leerJSON(CLAVE_DATOS, null); return Array.isArray(d?.partidas) ? d.partidas : []; };
  function guardarPartida(p) {
    const lista = partidas();
    lista.push(p);
    while (lista.length > MAX_PARTIDAS) lista.shift();
    guardarJSON(CLAVE_DATOS, { partidas: lista });
  }
  const mejorNota = (juego) => partidas().filter((p) => p.juego === juego).reduce((m, p) => Math.max(m, Number(p.nota) || 0), -1);

  /* ==========================================================================
     3. AUDIO 360 — efectos y música sintetizados con Web Audio (sin archivos)
     --------------------------------------------------------------------------
     Cadena: voces → bus «efectos» / bus «música» → maestro → compresor → salida.
     · Nada suena antes de un gesto del usuario (el AudioContext se crea o se
       reanuda en el primer clic/tecla).
     · Envolventes ADSR en todas las voces (sin chasquidos) y compresor maestro
       (sin saturación).
     · Preferencias en localStorage 'cv360.audio' = { activo, musica, efectos, musicaJuego:{id:bool} }.
     · Música: secuenciador con escalas pentatónicas; tempo y timbre por juego.
       Se silencia sola cuando el juego se pausa (ventana colapsada, modal,
       diploma, pestaña oculta).
     ========================================================================== */
  const CLAVE_AUDIO = 'cv360.audio';
  const ESCALAS = { pentaMayor: [0, 2, 4, 7, 9], pentaMenor: [0, 3, 5, 7, 10] };
  const midiAFrec = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const num01 = (v, d) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? d : limitar(Number(v), 0, 1));

  /** Normaliza las preferencias de audio (función pura). */
  function prefsAudio(o) {
    o = o && typeof o === 'object' ? o : {};
    const mj = {};
    Object.entries(o.musicaJuego || {}).forEach(([k, v]) => { if (typeof v === 'boolean') mj[k] = v; });
    return { activo: o.activo !== false, musica: num01(o.musica, 0.35), efectos: num01(o.efectos, 0.8), musicaJuego: mj };
  }

  /** Generador pseudoaleatorio determinista (mulberry32) para componer siempre la misma pieza. */
  function azarSemilla(a) {
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /** Perfiles de música por juego (tempo en negras por minuto; pasos de corchea). */
  const PERFILES_MUSICA = {
    ruleta: { nombre: 'Feria del saber', tempo: 112, raiz: 60, escala: 'pentaMayor', lead: 'triangle', bajo: 'sine', pad: true, percusion: true, semilla: 11, densidad: 0.62 },
    ahorcado: { nombre: 'Tarde en la cordillera', tempo: 84, raiz: 57, escala: 'pentaMenor', lead: 'sine', bajo: 'triangle', pad: true, percusion: false, semilla: 23, densidad: 0.45 },
    escalera: { nombre: 'Camino del río', tempo: 100, raiz: 55, escala: 'pentaMayor', lead: 'square', bajo: 'triangle', pad: false, percusion: true, semilla: 37, densidad: 0.55 },
    examen: { nombre: 'Concentración', tempo: 56, raiz: 52, escala: 'pentaMayor', lead: 'sine', bajo: 'sine', pad: true, percusion: false, semilla: 5, densidad: 0.18, porDefecto: false },
    arcade: { nombre: 'Arcade 360', tempo: 128, raiz: 62, escala: 'pentaMenor', lead: 'square', bajo: 'sawtooth', pad: false, percusion: true, semilla: 71, densidad: 0.7 },
  };

  /**
   * Compone un patrón de 4 compases × 8 corcheas (32 pasos) para un perfil (pura y determinista).
   * Devuelve { pasos, melodia:[{paso, midi, dur, vel}], bajo:[…], acordes:[{paso, midis, dur}], perc:[{paso, tipo}] }.
   */
  function componerPatron(perfil) {
    const rnd = azarSemilla(perfil.semilla || 1);
    const esc = ESCALAS[perfil.escala] || ESCALAS.pentaMayor;
    const pasos = 32, raiz = perfil.raiz || 60;
    const grado = (g) => raiz + 12 * Math.floor(g / esc.length) + esc[((g % esc.length) + esc.length) % esc.length];
    const progresion = [0, 3, 1, 4];                 // grados de la escala: un acorde por compás
    const melodia = [], bajo = [], acordes = [], perc = [];
    let g = 5;                                       // grado actual de la melodía (≈ una octava arriba)
    for (let c = 0; c < 4; c++) {
      const r = progresion[c];
      bajo.push({ paso: c * 8, midi: grado(r) - 12, dur: 3, vel: 0.9 }, { paso: c * 8 + 4, midi: grado(r) - 12, dur: 3, vel: 0.7 });
      acordes.push({ paso: c * 8, midis: [grado(r), grado(r + 2), grado(r + 4)], dur: 8 });
      if (perfil.percusion) for (let k = 0; k < 8; k++) { if (k % 4 === 0) perc.push({ paso: c * 8 + k, tipo: 'bombo' }); if (k % 2 === 1) perc.push({ paso: c * 8 + k, tipo: 'platillo' }); }
      for (let k = 0; k < 8; k++) {
        const p = c * 8 + k;
        const fuerte = k % 4 === 0 ? 0.25 : k % 2 === 0 ? 0.1 : 0;
        if (rnd() < (perfil.densidad || 0.5) + fuerte) {
          g = limitar(g + Math.round((rnd() - 0.5) * 4), 3, 11);
          if (k === 0) g = r + 5;                    // cada compás empieza en la fundamental del acorde
          const dur = rnd() < 0.3 && k < 7 ? 2 : 1;
          melodia.push({ paso: p, midi: grado(g), dur, vel: k % 4 === 0 ? 1 : 0.75 });
          if (dur === 2) k++;
        }
      }
    }
    return { pasos, melodia, bajo, acordes, perc };
  }

  /**
   * Planificador del secuenciador (puro): qué pasos caen en la ventana [ahora, ahora+adelanto).
   * Devuelve { eventos:[{ paso, t }], paso, t } con el siguiente paso pendiente.
   */
  function planificar(ahora, adelanto, segPorPaso, paso, t, totalPasos) {
    const eventos = [];
    if (t < ahora - 0.25) t = ahora;                 // si hubo pausa larga, no se «atropellan» notas viejas
    while (t < ahora + adelanto) { eventos.push({ paso, t }); t += segPorPaso; paso = (paso + 1) % totalPasos; }
    return { eventos, paso, t };
  }

  const Audio360 = (() => {
    let ctx = null, maestro = null, busEfectos = null, busMusica = null, busMusicaExt = null, bufRuido = null, gesto = false, escuchando = false;
    let P = null;
    const prefs = () => (P = P || prefsAudio(leerJSON(CLAVE_AUDIO, null) ?? migrar()));
    /** Compatibilidad: la versión anterior guardaba { sonido:false } en cv360.juegos.pref. */
    function migrar() { const viejo = pref('sonido', true); return { activo: viejo !== false }; }
    const guardar = () => guardarJSON(CLAVE_AUDIO, P);
    const activo = () => prefs().activo;
    const hayGesto = () => gesto || (typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive === true);

    /** Escucha el primer gesto del usuario para crear/reanudar el AudioContext (política de autoplay). */
    function escucharGesto() {
      if (escuchando || typeof window === 'undefined') return;
      escuchando = true;
      const des = () => { gesto = true; if (activo()) contexto(); };
      window.addEventListener('pointerdown', des, true);
      window.addEventListener('keydown', des, true);
      document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend?.(); else if (activo()) ctx.resume?.(); });
    }
    function contexto() {
      if (!hayGesto()) return null;
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        ctx = new C();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.22;
        maestro = ctx.createGain(); maestro.gain.value = 0.9;
        busEfectos = ctx.createGain(); busMusica = ctx.createGain();
        busEfectos.gain.value = prefs().efectos; busMusica.gain.value = 0;
        busMusicaExt = ctx.createGain(); busMusicaExt.gain.value = prefs().activo ? prefs().musica : 0;   // música de juegos externos
        busEfectos.connect(maestro); busMusica.connect(maestro); busMusicaExt.connect(maestro); maestro.connect(comp).connect(ctx.destination);
        const n = ctx.sampleRate * 2; bufRuido = ctx.createBuffer(1, n, ctx.sampleRate);
        const d = bufRuido.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
      return ctx;
    }

    /** Voz con envolvente ADSR. t0 en segundos desde «ahora». */
    function voz(f, t0, dur, { tipo = 'sine', vol = 0.2, a = 0.008, d = 0.08, s = 0.6, r = 0.12, f2 = null, bus = null, corte = null, q = 0.7, detune = 0, t = null } = {}) {
      const A = ctx; if (!A) return;
      const ti = t ?? A.currentTime + t0;
      const o = A.createOscillator(), g = A.createGain();
      o.type = tipo; o.frequency.setValueAtTime(f, ti); o.detune.value = detune;
      if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), ti + Math.max(0.02, dur));
      const tA = ti + Math.min(a, dur * 0.5), tD = Math.max(tA, Math.min(ti + a + d, ti + dur)), tR = Math.max(tD, ti + dur);
      g.gain.setValueAtTime(0, ti);
      g.gain.linearRampToValueAtTime(vol, tA);
      g.gain.linearRampToValueAtTime(vol * s, tD);
      g.gain.setValueAtTime(vol * s, tR);
      g.gain.linearRampToValueAtTime(0, tR + r);
      let nodo = o;
      if (corte) { const fl = A.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = corte; fl.Q.value = q; nodo.connect(fl); nodo = fl; }
      nodo.connect(g).connect(bus || busEfectos);
      o.start(ti); o.stop(tR + r + 0.03);
    }
    /** Ruido filtrado con envolvente (golpes, aplausos, derrumbes). */
    function ruido(t0, dur, { vol = 0.3, tipo = 'lowpass', f = 1000, q = 0.8, a = 0.003, r = 0.06, f2 = null, bus = null, t = null } = {}) {
      const A = ctx; if (!A) return;
      const ti = t ?? A.currentTime + t0;
      const s = A.createBufferSource(), fl = A.createBiquadFilter(), g = A.createGain();
      s.buffer = bufRuido; s.loop = true;
      fl.type = tipo; fl.frequency.setValueAtTime(f, ti); fl.Q.value = q;
      if (f2) fl.frequency.exponentialRampToValueAtTime(f2, ti + dur);
      g.gain.setValueAtTime(0, ti); g.gain.linearRampToValueAtTime(vol, ti + a);
      g.gain.setValueAtTime(vol, ti + Math.max(a, dur - r)); g.gain.linearRampToValueAtTime(0, ti + dur + 0.01);
      s.connect(fl).connect(g).connect(bus || busEfectos);
      s.start(ti, Math.random() * 1.5); s.stop(ti + dur + 0.05);
    }
    const nota = (m) => midiAFrec(m);
    const PENTA = [0, 2, 4, 7, 9];
    const penta = (i, base = 72) => base + 12 * Math.floor(i / 5) + PENTA[((i % 5) + 5) % 5];

    /** Catálogo de efectos. o = opciones (p. ej. { v } velocidad de la ruleta, { n } racha, { s } segundos). */
    const EFECTOS = {
      clic: () => { voz(1200, 0, 0.012, { tipo: 'triangle', vol: 0.09, r: 0.03 }); ruido(0, 0.02, { vol: 0.05, tipo: 'highpass', f: 4000 }); },
      seleccion: () => { voz(660, 0, 0.05, { tipo: 'triangle', vol: 0.1 }); voz(990, 0.05, 0.08, { tipo: 'triangle', vol: 0.1 }); },
      acierto: () => {
        [72, 76, 79, 84].forEach((m, i) => { voz(nota(m), i * 0.055, 0.22, { tipo: 'triangle', vol: 0.13, s: 0.5, r: 0.3 }); voz(nota(m + 12), i * 0.055, 0.15, { tipo: 'sine', vol: 0.05, r: 0.25 }); });
        voz(nota(96), 0.24, 0.05, { tipo: 'sine', vol: 0.06, r: 0.4 });
      },
      error: () => { voz(130, 0, 0.26, { tipo: 'sawtooth', vol: 0.11, f2: 82, corte: 700, s: 0.8, r: 0.1 }); voz(65, 0, 0.2, { tipo: 'square', vol: 0.05, corte: 300 }); },
      giro: (o) => { const v = Math.min(20, o?.v ?? 8); voz(1300 + v * 35, 0, 0.018, { tipo: 'square', vol: 0.035 + v * 0.0015, r: 0.02, corte: 5000 }); ruido(0, 0.02, { vol: 0.06, tipo: 'bandpass', f: 2800, q: 3 }); },
      clac: () => { ruido(0, 0.07, { vol: 0.32, tipo: 'bandpass', f: 1400, q: 1.5 }); voz(160, 0, 0.12, { tipo: 'sine', vol: 0.3, f2: 55, r: 0.1 }); },
      tic: () => voz(1100, 0, 0.04, { tipo: 'square', vol: 0.05, corte: 4000 }),
      cuenta: (o) => { const s = limitar(o?.s ?? 3, 1, 5); voz(660 + (6 - s) * 130, 0, 0.09, { tipo: 'sine', vol: 0.13, r: 0.12 }); voz(2 * (660 + (6 - s) * 130), 0, 0.05, { tipo: 'triangle', vol: 0.03 }); },
      racha: (o) => {
        const n = limitar(o?.n ?? 3, 2, 10), k = Math.min(8, n + 2), paso = Math.max(0.045, 0.09 - n * 0.006);
        for (let i = 0; i < k; i++) voz(nota(penta(i + n - 2, 67)), i * paso, i === k - 1 ? 0.3 : 0.08, { tipo: 'triangle', vol: 0.06 + 0.012 * i, r: i === k - 1 ? 0.4 : 0.06 });
        ruido(k * paso, 0.35, { vol: 0.05 + n * 0.008, tipo: 'highpass', f: 6000, r: 0.3 });
      },
      punto: () => voz(880, 0, 0.1, { tipo: 'sine', vol: 0.13, f2: 1320, r: 0.1 }),
      comodin: () => { [0, 1, 2, 3, 4, 5].forEach((i) => voz(nota(penta(i, 84)), i * 0.035, 0.08, { tipo: 'sine', vol: 0.07, r: 0.25 })); },
      paso: () => voz(520 + Math.random() * 60, 0, 0.06, { tipo: 'triangle', vol: 0.1, f2: 720, r: 0.06 }),
      subir: () => { [0, 1, 2, 3, 4, 5, 6].forEach((i) => voz(nota(penta(i, 67)), i * 0.07, 0.12, { tipo: 'triangle', vol: 0.11, r: 0.15 })); voz(nota(91), 0.5, 0.3, { tipo: 'sine', vol: 0.06, r: 0.5 }); },
      bajar: () => { voz(700, 0, 0.75, { tipo: 'sawtooth', vol: 0.07, f2: 70, corte: 1500 }); ruido(0.1, 0.6, { vol: 0.22, f: 600, f2: 120 }); },
      letraOk: (o) => { const i = o?.i ?? 0; const m = penta(i, 72); voz(nota(m), 0, 0.03, { tipo: 'sine', vol: 0.16, d: 0.15, s: 0.05, r: 0.2 }); voz(nota(m + 24), 0, 0.02, { tipo: 'sine', vol: 0.04, d: 0.05, s: 0, r: 0.08 }); },
      letraNo: () => { ruido(0, 0.16, { vol: 0.28, tipo: 'highpass', f: 2200, r: 0.12 }); voz(95, 0, 0.15, { tipo: 'sine', vol: 0.22, f2: 45, r: 0.1 }); },
      refuerzo: (o) => EFECTOS.letraOk(o),
      grieta: () => EFECTOS.letraNo(),
      victoria: () => EFECTOS.fanfarria(),
      fanfarria: () => {
        const bronce = { tipo: 'sawtooth', corte: 2200, q: 1.2, a: 0.02, s: 0.7, r: 0.18 };
        [[67, 0], [72, 0.13], [76, 0.26], [79, 0.39]].forEach(([m, t]) => voz(nota(m), t, 0.11, { ...bronce, vol: 0.08 }));
        [72, 76, 79, 84].forEach((m) => voz(nota(m), 0.55, 0.9, { ...bronce, vol: 0.06, r: 0.6 }));
        [48, 55].forEach((m) => voz(nota(m), 0.55, 0.9, { tipo: 'triangle', vol: 0.1, r: 0.6 }));
        for (let i = 0; i < 10; i++) ruido(0.5 + i * 0.012, 0.03, { vol: 0.08, f: 220 });   // redoble de timbal
        voz(nota(96), 0.6, 0.05, { tipo: 'sine', vol: 0.05, r: 0.8 });
      },
      aplauso: (o) => {
        const k = Math.round(40 + 50 * limitar(o?.intensidad ?? 1, 0.2, 1)), T = 2.2;
        for (let i = 0; i < k; i++) {
          const u = Math.random(), t = T * (1 - Math.sqrt(1 - u)) * 0.9;             // más palmas al principio
          ruido(t, 0.02 + Math.random() * 0.025, { vol: 0.05 + Math.random() * 0.07, tipo: 'bandpass', f: 900 + Math.random() * 1600, q: 1.2, a: 0.001, r: 0.015 });
        }
        ruido(0, T, { vol: 0.04, tipo: 'bandpass', f: 1500, q: 0.6, a: 0.2, r: 1.2 });
      },
      derrota: () => { [67, 63, 60, 55].forEach((m, i) => voz(nota(m), i * 0.2, 0.25, { tipo: 'triangle', vol: 0.11, r: 0.3 })); },
      explosion: () => { ruido(0, 0.9, { vol: 0.45, f: 700, f2: 90, r: 0.6 }); voz(90, 0, 0.6, { tipo: 'sine', vol: 0.25, f2: 38 }); },
      derrumbe: () => { ruido(0, 1.4, { vol: 0.4, f: 500, f2: 80, r: 0.8 }); ruido(0.25, 1.0, { vol: 0.22, f: 1600, r: 0.6 }); voz(70, 0, 1.2, { tipo: 'sine', vol: 0.25, f2: 30 }); },
      dado: () => { for (let i = 0; i < 7; i++) ruido(i * 0.065 + Math.random() * 0.02, 0.03, { vol: 0.2, tipo: 'bandpass', f: 2500 + Math.random() * 1500, q: 2 }); },
      alarma: () => { voz(880, 0, 0.12, { tipo: 'square', vol: 0.06, corte: 3000 }); voz(660, 0.15, 0.12, { tipo: 'square', vol: 0.06, corte: 3000 }); },
      pop: () => voz(400, 0, 0.06, { tipo: 'sine', vol: 0.15, f2: 900, r: 0.05 }),
      whoosh: () => ruido(0, 0.4, { vol: 0.12, tipo: 'bandpass', f: 400, f2: 3000, q: 1.5, a: 0.15, r: 0.2 }),
    };

    function tocar(nombre, o) {
      if (!activo()) return;
      if (!contexto()) return;
      busEfectos.gain.setTargetAtTime(prefs().efectos, ctx.currentTime, 0.02);
      try { (EFECTOS[nombre] || EFECTOS.clic)(o); } catch (e) { /* sin audio: no pasa nada */ }
    }

    /* ---------- Música (secuenciador con planificación anticipada) ---------- */
    const M = { perfil: null, patron: null, paso: 0, t: 0, h: null, pausaExterna: () => false };
    function programarPaso(paso, t) {
      const pf = M.perfil, pt = M.patron, sp = 30 / pf.tempo;          // segundos por corchea
      pt.melodia.filter((n) => n.paso === paso).forEach((n) => voz(nota(n.midi), 0, sp * n.dur * 0.9, { t, tipo: pf.lead, vol: 0.085 * n.vel, a: 0.01, d: 0.12, s: 0.45, r: 0.18, corte: pf.lead === 'sine' ? null : 2600, bus: busMusica }));
      pt.bajo.filter((n) => n.paso === paso).forEach((n) => voz(nota(n.midi), 0, sp * n.dur * 0.9, { t, tipo: pf.bajo, vol: 0.1 * n.vel, a: 0.01, d: 0.1, s: 0.6, r: 0.12, corte: 700, bus: busMusica }));
      if (pf.pad) pt.acordes.filter((n) => n.paso === paso).forEach((n) => n.midis.forEach((m, i) => voz(nota(m), 0, sp * n.dur, { t, tipo: 'sine', vol: 0.03, a: 0.5, d: 0.3, s: 0.8, r: 0.8, detune: (i - 1) * 6, bus: busMusica })));
      pt.perc.filter((n) => n.paso === paso).forEach((n) => (n.tipo === 'bombo'
        ? voz(110, 0, 0.09, { t, tipo: 'sine', vol: 0.16, f2: 45, r: 0.05, bus: busMusica })
        : ruido(0, 0.025, { t, vol: 0.025, tipo: 'highpass', f: 7000, r: 0.02, bus: busMusica })));
    }
    function tick() {
      if (!ctx || !M.perfil) return;
      const silencio = !activo() || M.pausaExterna() || document.hidden;
      busMusica.gain.setTargetAtTime(silencio ? 0 : prefs().musica * 0.55, ctx.currentTime, 0.25);
      if (silencio) { M.t = ctx.currentTime + 0.1; return; }
      const r = planificar(ctx.currentTime, 0.15, 30 / M.perfil.tempo, M.paso, M.t, M.patron.pasos);
      r.eventos.forEach((e) => programarPaso(e.paso, e.t));
      M.paso = r.paso; M.t = r.t;
    }
    const musica = {
      perfiles: PERFILES_MUSICA,
      iniciar(id) {
        musica.detener();
        const pf = PERFILES_MUSICA[id];
        if (!pf || !contexto()) return false;
        M.perfil = pf; M.patron = componerPatron(pf); M.paso = 0; M.t = ctx.currentTime + 0.12;
        M.h = setInterval(tick, 25);
        return true;
      },
      detener() {
        if (M.h) clearInterval(M.h);
        M.h = null; M.perfil = null;
        if (ctx && busMusica) { busMusica.gain.cancelScheduledValues(ctx.currentTime); busMusica.gain.setTargetAtTime(0, ctx.currentTime, 0.08); }
      },
      sonando: () => !!M.perfil,
      /** El núcleo indica cuándo silenciar (ventana colapsada, modales, diploma). */
      alPausar(fn) { M.pausaExterna = fn; },
    };

    function volumen(tipo, v) {
      prefs();
      if (v === undefined) return P[tipo];
      P[tipo] = num01(v, P[tipo]); guardar();
      if (ctx && tipo === 'efectos') busEfectos.gain.setTargetAtTime(P.efectos, ctx.currentTime, 0.03);
      ajustarExterna();
      return P[tipo];
    }
    function fijarActivo(si) { prefs(); P.activo = !!si; guardar(); if (si) contexto(); ajustarExterna(); return P.activo; }
    function ajustarExterna() { if (ctx && busMusicaExt) busMusicaExt.gain.setTargetAtTime(P.activo ? P.musica : 0, ctx.currentTime, 0.05); }
    /** Para juegos con síntesis propia: bus de destino ya con el volumen global aplicado. */
    function destino(tipo) { if (!contexto()) return null; return tipo === 'musica' ? busMusicaExt : busEfectos; }
    function musicaEnJuego(id, v) {
      prefs();
      if (v === undefined) return P.musicaJuego[id] ?? (PERFILES_MUSICA[id]?.porDefecto !== false);
      P.musicaJuego[id] = !!v; guardar(); return !!v;
    }
    return { tocar, activo, alternar: () => fijarActivo(!activo()), fijarActivo, volumen, musica, musicaEnJuego, escucharGesto, contexto, destino, efectos: Object.keys(EFECTOS), prefs: () => ({ ...prefs() }) };
  })();
  /** Alias interno usado por todo el núcleo. */
  const Sonido = Audio360;

  /* ==========================================================================
     4. EFECTOS: CONFETI, TOAST, CONTADORES
     ========================================================================== */
  function confeti(cantidad = 180) {
    if (movimientoReducido() || typeof document === 'undefined') return;
    const cv = nodo('canvas', 'jg-confeti');
    document.body.appendChild(cv);
    const W = (cv.width = innerWidth), H = (cv.height = innerHeight), g = cv.getContext('2d');
    const colores = ['#2dd4bf', '#a78bfa', '#fbbf24', '#fb7185', '#38bdf8', '#4ade80', '#ffffff'];
    const p = Array.from({ length: cantidad }, (_, i) => ({
      x: i % 2 ? W * 0.15 : W * 0.85, y: H * 0.75,
      vx: (i % 2 ? 1 : -1) * (3 + Math.random() * 9), vy: -(10 + Math.random() * 12),
      r: 4 + Math.random() * 6, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4,
      c: colores[i % colores.length], forma: i % 3,
    }));
    let t0 = performance.now();
    (function cuadro(t) {
      const dt = Math.min(2, (t - t0) / 16.7); t0 = t;
      g.clearRect(0, 0, W, H);
      let vivos = 0;
      p.forEach((q) => {
        q.vy += 0.32 * dt; q.vx *= 0.99; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt;
        if (q.y < H + 20) vivos++;
        g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.fillStyle = q.c;
        if (q.forma === 0) g.fillRect(-q.r, -q.r / 2, q.r * 2, q.r);
        else if (q.forma === 1) { g.beginPath(); g.arc(0, 0, q.r / 1.6, 0, 7); g.fill(); }
        else { g.beginPath(); g.moveTo(0, -q.r); g.lineTo(q.r, q.r); g.lineTo(-q.r, q.r); g.fill(); }
        g.restore();
      });
      if (vivos) requestAnimationFrame(cuadro); else cv.remove();
    })(t0);
  }

  /** Toast propio (el de la app queda debajo de las ventanas de juego). */
  function toast(texto, ms = 2600) {
    let t = document.querySelector('.jg-toast');
    if (!t) { t = nodo('div', 'jg-toast'); t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = texto;
    t.classList.add('ver');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('ver'), ms);
  }

  /** Anima un número de `desde` a `hasta` (con decimales opcionales y coma). */
  function contar(el, hasta, { desde = 0, ms = 1200, dec = 0, sufijo = '' } = {}) {
    if (!el) return;
    if (movimientoReducido()) { el.textContent = coma(hasta, dec) + sufijo; return; }
    const t0 = performance.now();
    (function paso(t) {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      el.textContent = coma(desde + (hasta - desde) * e, dec) + sufijo;
      if (k < 1) requestAnimationFrame(paso);
    })(t0);
  }

  /** Gráfica Chart.js con el tema oscuro (o claro) de la app. Devuelve la instancia o null. */
  function grafica(canvas, config, claro = false) {
    if (typeof Chart === 'undefined' || !canvas) return null;
    const previa = Chart.getChart(canvas); if (previa) previa.destroy();
    const texto = claro ? '#334155' : '#cbd5e1', rejilla = claro ? 'rgba(51,65,85,0.15)' : 'rgba(148,163,184,0.14)';
    const o = (config.options = config.options || {});
    o.responsive = o.responsive ?? true;
    o.maintainAspectRatio = o.maintainAspectRatio ?? false;
    o.animation = movimientoReducido() ? false : (o.animation ?? { duration: 900 });
    o.plugins = { legend: { labels: { color: texto, boxWidth: 12, usePointStyle: true } }, ...o.plugins };
    if (o.scales) Object.values(o.scales).forEach((s) => {
      s.grid = { color: rejilla, ...s.grid };
      s.ticks = { color: texto, ...s.ticks };
      if (s.pointLabels) s.pointLabels.color = texto;
    });
    return new Chart(canvas, config);
  }

  /* ==========================================================================
     5. ESTADO GLOBAL, REGISTRO Y CICLO DE VIDA DE UNA PARTIDA
     ========================================================================== */
  const registro = [];             // definiciones de juegos (internos + arcade), en orden
  const galerias = new Set();      // elementos donde hay una galería pintada
  const E = {
    ventana: null,       // { capa, el, cuerpo, titulo, sub }
    def: null,           // juego abierto
    cfg: null,           // configuración de la partida
    corrida: null,       // partida en curso (ver Corrida)
    colapsada: false, maximizada: false,
    pregunta: null,      // ventana de pregunta abierta { el, colapsar, expandir, elegir, continuar, abortar, colapsada, respondida }
    modales: [],         // pila de modales genéricos abiertos (confirmaciones, ayuda, etc.)
    diploma: null,       // capa del diploma abierta
    tecladoListo: false,
  };

  /**
   * Una «corrida» es una partida concreta. Lleva sus temporizadores, bucles de
   * animación y gráficas para poder cancelarlo TODO al cerrar o volver a jugar.
   */
  function Corrida(def, cfg) {
    const c = {
      def, cfg, vigente: true, enCurso: true, inicio: Date.now(),
      timers: new Set(), rafs: new Set(), graficas: [], instancia: null, tecla: null,
      despues(ms, fn) { const h = setTimeout(() => { c.timers.delete(h); if (c.vigente) fn(); }, ms); c.timers.add(h); return h; },
      cada(ms, fn) { const h = setInterval(() => { if (c.vigente) fn(); }, ms); c.timers.add(h); return h; },
      /** Bucle rAF que se pausa si la ventana está colapsada; fn(t, dt). Devuelve detener(). */
      bucle(fn) {
        const r = { id: 0, ultimo: performance.now() };
        const paso = (t) => {
          // Hasta 0,25 s por cuadro: quien integre física debe usar subpasos (ver la ruleta).
          const dt = Math.min(0.25, (t - r.ultimo) / 1000); r.ultimo = t;
          if (c.vigente && !pausado()) fn(t, dt);
          if (c.vigente) r.id = requestAnimationFrame(paso);
        };
        r.id = requestAnimationFrame(paso); c.rafs.add(r);
        return () => { cancelAnimationFrame(r.id); c.rafs.delete(r); };
      },
      esperar(ms) { return new Promise((res) => c.despues(ms, res)); },
      grafica(canvas, config, claro) { const g = grafica(canvas, config, claro); if (g) c.graficas.push(g); return g; },
      cancelar() {
        c.vigente = false; c.enCurso = false;
        c.timers.forEach((h) => { clearTimeout(h); clearInterval(h); }); c.timers.clear();
        c.rafs.forEach((r) => cancelAnimationFrame(r.id)); c.rafs.clear();
        c.graficas.forEach((g) => { try { g.destroy(); } catch { /* ya destruida */ } }); c.graficas = [];
        try { c.instancia?.detener?.(); } catch (e) { console.warn(e); }
      },
    };
    return c;
  }

  /** ¿Debe pausarse el juego? (ventana colapsada u oculta, pestaña oculta). */
  const pausado = () => !E.ventana || E.colapsada || E.ventana.capa.hidden || E.modales.some((m) => m.pausa) || !!E.diploma || (typeof document !== 'undefined' && document.hidden);

  /* ==========================================================================
     6. VENTANA DEL JUEGO (arrastrable, colapsable, maximizable)
     ========================================================================== */
  function crearVentana() {
    if (E.ventana) return E.ventana;
    const capa = nodo('div', 'jg-capa');
    capa.hidden = true;
    capa.innerHTML = `
      <section class="jg-ventana" role="dialog" aria-modal="true" aria-labelledby="jgTitulo">
        <header class="jg-barra" title="Arrastra para mover la ventana · doble clic para maximizar">
          <span class="jg-barra-ico" aria-hidden="true"></span>
          <div class="jg-barra-txt"><h2 id="jgTitulo"></h2><small></small></div>
          <div class="jg-barra-btns">
            <button type="button" class="jg-bb" data-v="sonido" aria-label="Activar o silenciar el sonido"></button>
            <button type="button" class="jg-bb" data-v="audio" title="Música y efectos" aria-label="Ajustes de audio">🎚️</button>
            <button type="button" class="jg-bb" data-v="ayuda" title="¿Cómo se juega?" aria-label="¿Cómo se juega?">❓</button>
            <button type="button" class="jg-bb" data-v="colapsar" title="Colapsar (Esc)" aria-label="Colapsar la ventana">▁</button>
            <button type="button" class="jg-bb" data-v="max" title="Maximizar / restaurar" aria-label="Maximizar o restaurar">⛶</button>
            <button type="button" class="jg-bb jg-bb-cerrar" data-v="cerrar" title="Cerrar" aria-label="Cerrar el juego">✕</button>
          </div>
        </header>
        <div class="jg-cuerpo"></div>
      </section>`;
    document.body.appendChild(capa);
    const el = capa.querySelector('.jg-ventana');
    E.ventana = { capa, el, cuerpo: el.querySelector('.jg-cuerpo'), titulo: el.querySelector('h2'), sub: el.querySelector('.jg-barra-txt small'), ico: el.querySelector('.jg-barra-ico') };
    const btn = (v) => el.querySelector(`[data-v="${v}"]`);
    pintarBotonSonido();
    btn('sonido').onclick = () => { const on = Sonido.alternar(); pintarBotonSonido(); toast(on ? '🔊 Sonido activado' : '🔇 Sonido silenciado'); if (on) { Sonido.tocar('clic'); if (E.corrida?.enCurso && !Sonido.musica.sonando()) iniciarMusica(E.def); } };
    btn('ayuda').onclick = mostrarAyuda;
    btn('audio').onclick = (e) => panelAudio(e.currentTarget);
    Sonido.escucharGesto();
    Sonido.musica.alPausar(() => pausado());
    btn('colapsar').onclick = () => colapsarVentana(!E.colapsada);
    btn('max').onclick = () => maximizar(!E.maximizada);
    btn('cerrar').onclick = () => cerrarVentana();
    el.querySelector('.jg-barra').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) maximizar(!E.maximizada); });
    hacerArrastrable(el, el.querySelector('.jg-barra'));
    instalarTeclado();
    return E.ventana;
  }

  function pintarBotonSonido() {
    const b = E.ventana?.el.querySelector('[data-v="sonido"]');
    if (!b) return;
    const on = Sonido.activo();
    b.textContent = on ? '🔊' : '🔇';
    b.title = on ? 'Silenciar' : 'Activar sonido';
    b.setAttribute('aria-pressed', String(!on));
  }

  /** Arrastre por la barra con Pointer Events (ratón, lápiz y dedo). */
  function hacerArrastrable(el, asa) {
    let ini = null;
    asa.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || E.maximizada || innerWidth < 700) return;
      const r = el.getBoundingClientRect();
      ini = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width };
      el.classList.add('jg-arrastrando');
      asa.setPointerCapture(e.pointerId);
    });
    asa.addEventListener('pointermove', (e) => {
      if (!ini) return;
      const l = limitar(ini.l + e.clientX - ini.x, -ini.w + 120, innerWidth - 120);
      const t = limitar(ini.t + e.clientY - ini.y, 0, innerHeight - 50);
      Object.assign(el.style, { left: `${l}px`, top: `${t}px`, transform: 'none', margin: '0' });
    });
    const fin = () => { ini = null; el.classList.remove('jg-arrastrando'); };
    asa.addEventListener('pointerup', fin);
    asa.addEventListener('pointercancel', fin);
  }

  function colapsarVentana(si) {
    if (!E.ventana) return;
    E.colapsada = si;
    E.ventana.capa.classList.toggle('jg-colapsada', si);
    const b = E.ventana.el.querySelector('[data-v="colapsar"]');
    b.textContent = si ? '▣' : '▁';
    b.title = si ? 'Expandir (Esc)' : 'Colapsar (Esc)';
    if (si && E.maximizada) maximizar(false);
    Sonido.tocar('clic');
  }

  function maximizar(si) {
    if (!E.ventana) return;
    E.maximizada = si;
    const el = E.ventana.el;
    el.classList.toggle('jg-max', si);
    const PROPS = ['left', 'top', 'transform', 'margin'];
    if (si) { el._pos = Object.fromEntries(PROPS.map((k) => [k, el.style[k]])); PROPS.forEach((k) => (el.style[k] = '')); }
    else if (el._pos) { PROPS.forEach((k) => (el.style[k] = el._pos[k])); }
    if (si && E.colapsada) colapsarVentana(false);
    setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
  }

  /** Abre (o reutiliza) la ventana con título y contenido nuevos. */
  function mostrarVentana(def, subtitulo = '') {
    const v = crearVentana();
    v.ico.textContent = def.icono || '🎮';
    v.titulo.textContent = def.nombre;
    v.sub.textContent = subtitulo;
    v.el.style.setProperty('--jg-color', def.color || '#2dd4bf');
    v.capa.hidden = false;
    if (E.colapsada) colapsarVentana(false);
    v.el.classList.remove('jg-entrar'); void v.el.offsetWidth; v.el.classList.add('jg-entrar');
    return v;
  }

  /** Detiene la partida actual (temporizadores, bucles, gráficas, pregunta pendiente). */
  function detenerCorrida() {
    Sonido.musica.detener();
    if (E.pregunta) E.pregunta.abortar();
    if (E.corrida) E.corrida.cancelar();
    E.corrida = null;
  }

  async function cerrarVentana(sinPreguntar = false) {
    if (!E.ventana) return;
    if (!sinPreguntar && E.corrida?.enCurso) {
      const ok = await confirmar({ icono: '🚪', titulo: '¿Salir del juego?', texto: 'La partida está en curso y no se guardará.', si: 'Sí, salir', no: 'Seguir jugando' });
      if (!ok) return;
    }
    detenerCorrida();
    cerrarModales();
    cerrarDiploma();
    E.ventana.cuerpo.innerHTML = '';
    E.ventana.capa.hidden = true;
    E.def = null; E.cfg = null;
    if (E.maximizada) maximizar(false);
    pintarGalerias();
  }

  /* ==========================================================================
     7. MODALES GENÉRICOS (confirmación, ayuda, avisos) — colapsables
     ========================================================================== */
  /**
   * Modal sobre la ventana del juego.
   *   opts = { icono, titulo, html, botones:[{ texto, valor, clase }], colapsable, ancho, cerrable, foco, pausa, alAbrir }
   * Devuelve una promesa con el `valor` del botón pulsado (o null si se cierra con ✕/Esc).
   */
  function modal(opts = {}) {
    return new Promise((resolve) => {
      const capa = nodo('div', 'jg-modal-capa');
      const caja = nodo('div', `jg-modal ${opts.clase || ''}`);
      caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true');
      if (opts.ancho) caja.style.maxWidth = opts.ancho;
      caja.innerHTML = `
        <header class="jg-modal-cab">
          <span class="jg-modal-ico">${opts.icono || 'ℹ️'}</span><h3>${esc(opts.titulo || '')}</h3>
          ${opts.colapsable !== false ? '<button type="button" class="jg-bb" data-m="col" title="Colapsar / expandir" aria-label="Colapsar">▁</button>' : ''}
          ${opts.cerrable !== false ? '<button type="button" class="jg-bb" data-m="x" title="Cerrar" aria-label="Cerrar">✕</button>' : ''}
        </header>
        <div class="jg-modal-cuerpo">${opts.html || ''}</div>
        <footer class="jg-modal-pie">${(opts.botones || [{ texto: 'Entendido', valor: true, clase: 'btn' }])
          .map((b, i) => `<button type="button" class="${b.clase || 'btn-fantasma'}" data-i="${i}">${b.texto}</button>`).join('')}</footer>`;
      capa.appendChild(caja);
      document.body.appendChild(capa);
      const registroModal = {
        capa, pausa: opts.pausa !== false,   // ayuda y confirmaciones pausan el juego y la música
        cerrar(valor = null) { capa.remove(); E.modales = E.modales.filter((m) => m !== registroModal); resolve(valor); },
        colapsar() { caja.classList.toggle('jg-modal-colapsado'); },
      };
      E.modales.push(registroModal);
      caja.querySelector('[data-m="x"]')?.addEventListener('click', () => registroModal.cerrar(null));
      caja.querySelector('[data-m="col"]')?.addEventListener('click', () => registroModal.colapsar());
      caja.querySelectorAll('.jg-modal-pie button').forEach((b) => {
        b.onclick = () => { Sonido.tocar('clic'); registroModal.cerrar((opts.botones || [{ valor: true }])[b.dataset.i].valor); };
      });
      opts.alAbrir?.(caja, registroModal);
      const pie = caja.querySelectorAll('.jg-modal-pie button');
      (opts.foco != null ? pie[opts.foco] : caja.querySelector('.jg-modal-pie .btn') || pie[0])?.focus();
    });
  }
  function cerrarModales() { E.modales.slice().forEach((m) => m.cerrar(null)); }

  /** Confirmación bonita. Resuelve true/false. */
  /** Confirmaciones abiertas por título: un doble clic no abre dos diálogos iguales. */
  const confirmando = new Map();
  function confirmar(o) {
    if (!confirmando.has(o.titulo)) confirmando.set(o.titulo, confirmarUna(o).finally(() => confirmando.delete(o.titulo)));
    return confirmando.get(o.titulo);
  }
  async function confirmarUna({ icono = '❔', titulo, texto, si = 'Aceptar', no = 'Cancelar', peligro = false }) {
    // El foco va al botón SEGURO (cancelar): un Enter repetido no confirma nada por accidente.
    const v = await modal({ icono, titulo, html: `<p class="jg-conf-txt">${texto}</p>`, colapsable: false, ancho: '460px', foco: 0,
      botones: [{ texto: no, valor: false }, { texto: si, valor: true, clase: peligro ? 'btn jg-btn-peligro' : 'btn' }] });
    return v === true;
  }

  function mostrarAyuda() {
    const def = E.def;
    const atajos = `
      <h4>⌨️ Atajos de teclado</h4>
      <ul class="jg-atajos">
        <li><kbd>1</kbd>–<kbd>4</kbd> o <kbd>A</kbd>–<kbd>D</kbd> responder la pregunta</li>
        <li><kbd>Enter</kbd> continuar / confirmar</li>
        <li><kbd>Esc</kbd> colapsar la pregunta (para mirar el tablero) o la ventana</li>
        <li>Arrastra la barra superior para mover la ventana; doble clic para maximizarla.</li>
      </ul>`;
    modal({ icono: '❓', titulo: `¿Cómo se juega${def ? ' · ' + def.nombre : ''}?`, ancho: '620px',
      html: `<div class="jg-ayuda">${def?.ayuda || `<p>${esc(def?.descripcion || 'Configura la partida y pulsa «¡A jugar!».')}</p>`}${atajos}</div>` });
  }

  /** Ventanita de ajustes de audio (sonido, volumen de música y efectos, música de este juego). */
  function panelAudio(ancla) {
    if (cerrarPanelAudio()) return;                 // segundo clic en el mismo botón = cerrar
    const pf = E.ventana && !E.ventana.capa.hidden ? perfilMusica(E.def) : null;
    const P = Sonido.prefs();
    const el = nodo('div', 'jg-audio-pop');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Ajustes de audio');
    el.innerHTML = `
      <h4>🎚️ Audio <small>todo sintetizado en el navegador</small></h4>
      <label class="jg-audio-fila"><span>🔊 Sonido</span><input type="checkbox" data-au="activo" ${P.activo ? 'checked' : ''}></label>
      <label class="jg-audio-fila"><span>🎵 Música</span><input type="range" min="0" max="100" step="5" data-au="musica" value="${Math.round(P.musica * 100)}"><output>${Math.round(P.musica * 100)} %</output></label>
      <label class="jg-audio-fila"><span>💥 Efectos</span><input type="range" min="0" max="100" step="5" data-au="efectos" value="${Math.round(P.efectos * 100)}"><output>${Math.round(P.efectos * 100)} %</output></label>
      ${pf ? `<label class="jg-audio-fila"><span>🎼 Música en este juego <small>«${esc(PERFILES_MUSICA[pf].nombre)}»</small></span><input type="checkbox" data-au="juego" ${Sonido.musicaEnJuego(pf) ? 'checked' : ''}></label>` : ''}
      <button type="button" class="btn-fantasma" data-au="probar">▶ Probar sonido</button>`;
    document.body.appendChild(el);
    const r = ancla.getBoundingClientRect();
    el.style.top = `${Math.min(innerHeight - el.offsetHeight - 8, r.bottom + 8)}px`;
    el.style.left = `${limitar(r.right - el.offsetWidth, 8, innerWidth - el.offsetWidth - 8)}px`;
    el.addEventListener('input', (e) => {
      const t = e.target, k = t.dataset.au;
      if (k === 'musica' || k === 'efectos') { const v = Sonido.volumen(k, Number(t.value) / 100); t.nextElementSibling.textContent = `${Math.round(v * 100)} %`; }
    });
    el.addEventListener('change', (e) => {
      const t = e.target, k = t.dataset.au;
      if (k === 'activo') { Sonido.fijarActivo(t.checked); pintarBotonSonido(); pintarGalerias(); if (t.checked) { Sonido.tocar('clic'); if (E.corrida?.enCurso && !Sonido.musica.sonando()) iniciarMusica(E.def); } }
      if (k === 'juego') { Sonido.musicaEnJuego(pf, t.checked); if (!t.checked) Sonido.musica.detener(); else if (E.corrida?.enCurso) iniciarMusica(E.def); }
      if (k === 'efectos') Sonido.tocar('punto');
    });
    el.querySelector('[data-au="probar"]').onclick = () => { Sonido.tocar('acierto'); setTimeout(() => Sonido.tocar('racha', { n: 4 }), 450); };
    const fuera = (e) => { if (!el.contains(e.target) && e.target !== ancla) cerrarPanelAudio(); };
    setTimeout(() => document.addEventListener('pointerdown', fuera, true), 0);
    el._fuera = fuera;
    el.querySelector('input')?.focus();
  }
  /** Cierra la ventanita de audio; devuelve true si estaba abierta. */
  function cerrarPanelAudio() {
    const el = document.querySelector('.jg-audio-pop');
    if (!el) return false;
    document.removeEventListener('pointerdown', el._fuera, true);
    el.remove();
    return true;
  }

  /* ==========================================================================
     8. VENTANA MODAL DE PREGUNTA (colapsable, temporizador, comodines)
     ========================================================================== */
  /**
   * Muestra una pregunta y espera la respuesta.
   * opts = {
   *   numero, total,                   // «Pregunta 3 de 10»
   *   equipo: { nombre, color, icono } // quién responde (juegos por turnos)
   *   puntos: 200,                     // lo que vale (se muestra)
   *   tiempo: s,                       // anula cfg.tiempo (0 = sin límite)
   *   comodines: ['5050','pista'],     // comodines ofrecidos
   *   disponibles: { '5050': 1, pista: 1 }, // existencias (por defecto 1 de cada uno)
   *   alUsarComodin(tipo)              // aviso al juego para descontar existencias
   *   titulo                           // texto extra en la cabecera
   *   aviso                            // HTML breve sobre lo que está en juego (p. ej. «si aciertas subes»)
   * }
   * Resuelve { acierto, elegida (índice o null), segundos, comodines:[usados], abortada? }.
   */
  function preguntar(p, opts = {}) {
    return new Promise((resolve) => {
      if (E.pregunta) E.pregunta.abortar();
      const corrida = E.corrida;
      const tiempo = Number(opts.tiempo ?? E.cfg?.tiempo ?? 0) || 0;
      const t = temaInfo(p.tema);
      const disp = { '5050': 1, pista: 1, ...(opts.disponibles || {}) };
      const usados = [];
      const eliminadas = new Set();
      let respondida = false, elegida = null, colapsada = false, h = null;
      const t0 = performance.now();

      const capa = nodo('div', 'jg-preg-capa');
      const caja = nodo('div', 'jg-preg');
      caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true'); caja.setAttribute('aria-labelledby', 'jgPregTxt'); caja.tabIndex = -1;
      const armada = performance.now() + 500;   // teclas/Espacio que venían del juego no responden solas
      caja.style.setProperty('--tema', t.color);
      const eq = opts.equipo ? `<span class="jg-preg-equipo" style="--eq:${opts.equipo.color}">${opts.equipo.icono || '👥'} ${esc(opts.equipo.nombre)}</span>` : '';
      const nivelTxt = `${'★'.repeat(Number(p.nivel) || 1)}${'☆'.repeat(3 - (Number(p.nivel) || 1))}`;
      caja.innerHTML = `
        <header class="jg-preg-cab">
          <span class="jg-chip-tema">${t.icono} ${esc(t.nombre)}</span>
          <span class="jg-preg-nivel" title="Nivel ${NIVELES[p.nivel] || ''}">${nivelTxt}</span>
          ${p.competencia ? `<span class="jg-preg-comp">${esc(COMP_CORTA[p.competencia] || p.competencia)}</span>` : ''}
          ${eq}
          <span class="jg-preg-num">${opts.numero ? `Pregunta ${opts.numero}${opts.total ? ' de ' + opts.total : ''}` : esc(opts.titulo || '')}</span>
          ${opts.puntos ? `<span class="jg-preg-pts">💎 ${opts.puntos} pts</span>` : ''}
          <button type="button" class="jg-bb jg-bb-voz" data-p="voz" title="Leer la pregunta en voz alta" aria-label="Leer la pregunta en voz alta">🗣️</button>
          <button type="button" class="jg-bb jg-bb-plegar" data-p="col" title="Plegar para ver el tablero (Esc)" aria-label="Plegar la pregunta">▾ Plegar</button>
        </header>
        <div class="jg-preg-cuerpo">
          ${tiempo > 0 ? `<div class="jg-reloj" aria-live="off"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" class="jg-reloj-fondo"/><circle cx="22" cy="22" r="19" class="jg-reloj-arco"/></svg><b>${tiempo}</b></div>` : ''}
          ${opts.aviso ? `<div class="jg-preg-aviso">${opts.aviso}</div>` : ''}
          ${p.contexto ? `<div class="jg-preg-contexto">${p.contexto}</div>` : ''}
          <p class="jg-preg-txt" id="jgPregTxt">${esc(p.enunciado)}</p>
          <div class="jg-opciones">${p.opciones.map((o, i) => `
            <button type="button" class="jg-op" data-i="${i}" style="--d:${i * 70}ms"><span class="jg-op-letra">${LETRAS[i]}</span><span class="jg-op-txt">${esc(o)}</span></button>`).join('')}
          </div>
          <div class="jg-comodines">${(opts.comodines || []).map((c) => `
            <button type="button" class="jg-comodin" data-c="${c}" ${disp[c] > 0 ? '' : 'disabled'}>
              ${c === '5050' ? '✂️ 50/50' : '💡 Pista'} <small>×${disp[c] || 0}</small></button>`).join('')}
          </div>
          <div class="jg-pista" hidden></div>
          <div class="jg-retro" hidden aria-live="polite"></div>
        </div>
        <footer class="jg-preg-pie" hidden><button type="button" class="btn jg-btn-grande" data-p="seguir">Continuar ⏎</button></footer>`;
      const barra = nodo('button', 'jg-preg-barra');
      barra.type = 'button';
      barra.innerHTML = `📋 <b>${opts.numero ? `Pregunta ${opts.numero}` : 'Pregunta'}</b> en curso <span class="jg-barra-mostrar">▴ Mostrar</span> <small>(o <kbd>Esc</kbd>)</small>`;
      barra.setAttribute('aria-label', 'Mostrar la pregunta');
      barra.hidden = true;
      capa.append(caja);
      document.body.append(capa, barra);
      tex(caja);
      requestAnimationFrame(() => caja.classList.add('jg-ver'));

      const ops = [...caja.querySelectorAll('.jg-op')];
      const retro = caja.querySelector('.jg-retro');

      function colapsar(si = !colapsada) {
        colapsada = si;
        capa.classList.toggle('jg-oculta', si);
        barra.hidden = !si;
        if (!si) (respondida ? caja.querySelector('[data-p="seguir"]') : caja).focus({ preventScroll: true });
      }
      function pararReloj() { if (h) { clearInterval(h); corrida?.timers.delete(h); h = null; } }
      function elegir(i) {
        if (respondida) return;
        if (i != null && (eliminadas.has(i) || !ops[i])) return;
        respondida = true; elegida = i;
        pararReloj();
        if (colapsada) colapsar(false);
        const acierto = i === p.correcta;
        ops.forEach((b, k) => {
          b.disabled = true;
          if (k === p.correcta) b.classList.add('jg-correcta');
          else if (k === i) b.classList.add('jg-incorrecta');
          else b.classList.add('jg-apagada');
        });
        caja.querySelectorAll('.jg-comodin').forEach((b) => (b.disabled = true));
        caja.classList.add(acierto ? 'jg-preg-bien' : 'jg-preg-mal');
        Sonido.tocar(acierto ? 'acierto' : 'error');
        if (acierto && !movimientoReducido()) chispas(ops[i]);
        retro.hidden = false;
        retro.className = `jg-retro ${acierto ? 'bien' : 'mal'}`;
        retro.innerHTML = `
          <div class="jg-retro-tit">${acierto ? `✅ ¡Correcto!${opts.puntos ? ` <b>+${opts.puntos}</b>` : ''}` : i == null ? `⏰ ¡Se acabó el tiempo! La correcta era la <b>${LETRAS[p.correcta]}</b>` : `❌ Incorrecto. La correcta es la <b>${LETRAS[p.correcta]}</b>`}</div>
          ${acierto ? '' : `<p class="jg-retro-correcta">✔️ Respuesta correcta: <b>${LETRAS[p.correcta]}.</b> ${esc(p.opciones[p.correcta])}</p>`}
          ${p.explicacion ? `<p class="jg-retro-exp">📘 ${esc(p.explicacion)}</p>` : ''}`;
        tex(retro);
        caja.querySelector('.jg-preg-pie').hidden = false;
        caja.querySelector('[data-p="seguir"]').focus();
      }
      function continuar() {
        if (!respondida) return;
        cerrar();
        resolve({ acierto: elegida === p.correcta, elegida, segundos: Math.round((performance.now() - t0) / 100) / 10, comodines: usados });
      }
      function cerrar() { pararReloj(); callar(); capa.remove(); barra.remove(); if (E.pregunta === reg) E.pregunta = null; }
      function callar() { try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); } catch (e) { /* sin voz */ } }
      function leer() {
        if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') { toast('🗣️ Este navegador no puede leer en voz alta'); return; }
        if (speechSynthesis.speaking) { callar(); return; }
        const limpio = (x) => String(x || '').replace(/\\\(|\\\)|\$\$/g, ' ').replace(/\\[a-zA-Z]+/g, ' ').replace(/[{}^_]/g, ' ');
        const u = new SpeechSynthesisUtterance(`${limpio(p.enunciado)}. ${p.opciones.map((o, k) => `${LETRAS[k]}: ${limpio(o)}`).join('. ')}.`);
        u.lang = 'es-CO'; u.rate = 0.95;
        const v = speechSynthesis.getVoices().find((x) => /^es[-_]CO/i.test(x.lang)) || speechSynthesis.getVoices().find((x) => /^es/i.test(x.lang));
        if (v) u.voice = v;
        speechSynthesis.speak(u);
      }
      function abortar() { cerrar(); resolve({ acierto: false, elegida: null, segundos: 0, comodines: usados, abortada: true }); }
      function usarComodin(c) {
        if (respondida || !(disp[c] > 0)) return;
        const malas = ops.map((_, k) => k).filter((k) => k !== p.correcta && !eliminadas.has(k));
        let quitar = [];
        if (c === '5050') quitar = barajar(malas).slice(0, Math.max(0, malas.length - 1));
        else if (c === 'pista') {
          if (p.pista) { const d = caja.querySelector('.jg-pista'); d.hidden = false; d.innerHTML = `💡 ${esc(p.pista)}`; tex(d); }
          else if (malas.length > 1) quitar = barajar(malas).slice(0, 1);
          else return;
        }
        quitar.forEach((k) => { eliminadas.add(k); ops[k].disabled = true; ops[k].classList.add('jg-eliminada'); });
        disp[c]--; usados.push(c);
        opts.alUsarComodin?.(c);
        Sonido.tocar('punto');
        caja.querySelectorAll('.jg-comodin').forEach((b) => { b.disabled = !(disp[b.dataset.c] > 0); b.querySelector('small').textContent = `×${disp[b.dataset.c] || 0}`; });
        if (c === 'pista' && !p.pista) toast('💡 Pista: se descartó una opción incorrecta');
      }

      ops.forEach((b) => (b.onclick = (ev) => { if (ev.detail === 0 && performance.now() < armada) return; elegir(Number(b.dataset.i)); }));
      caja.querySelectorAll('.jg-comodin').forEach((b) => (b.onclick = () => usarComodin(b.dataset.c)));
      caja.querySelector('[data-p="col"]').onclick = () => colapsar(true);
      caja.querySelector('[data-p="voz"]').onclick = () => leer();
      caja.querySelector('[data-p="seguir"]').onclick = (ev) => { if (ev.detail === 0 && performance.now() < armada) return; continuar(); };
      barra.onclick = () => colapsar(false);

      // Temporizador (sigue corriendo aunque la pregunta esté colapsada).
      if (tiempo > 0) {
        const arco = caja.querySelector('.jg-reloj-arco'), num = caja.querySelector('.jg-reloj b'), L = 2 * Math.PI * 19;
        arco.style.strokeDasharray = L;
        let ultimoSeg = tiempo;
        h = setInterval(() => {
          const rest = tiempo - (performance.now() - t0) / 1000;
          arco.style.strokeDashoffset = L * (1 - Math.max(0, rest) / tiempo);
          const s = Math.ceil(Math.max(0, rest));
          if (s !== ultimoSeg) { ultimoSeg = s; num.textContent = s; if (s <= 5 && s > 0) { Sonido.tocar('cuenta', { s }); caja.querySelector('.jg-reloj').classList.add('jg-urgente'); } }
          if (rest <= 0) elegir(null);
        }, 100);
        corrida?.timers.add(h);
      }
      // armada: las teclas de respuesta solo cuentan 500 ms después de abrir (si se venía pulsando A/D en un arcade).
      const reg = { caja, elegir, continuar, abortar, colapsar, armada, get colapsada() { return colapsada; }, get respondida() { return respondida; } };
      E.pregunta = reg;
      setTimeout(() => caja.focus({ preventScroll: true }), 50);
    });
  }

  /** Chispas desde un botón (acierto). */
  function chispas(el) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    for (let i = 0; i < 14; i++) {
      const s = nodo('i', 'jg-chispa');
      const ang = (i / 14) * Math.PI * 2, d = 50 + Math.random() * 40;
      s.style.left = `${r.left + r.width / 2}px`; s.style.top = `${r.top + r.height / 2}px`;
      s.style.setProperty('--dx', `${Math.cos(ang) * d}px`); s.style.setProperty('--dy', `${Math.sin(ang) * d}px`);
      s.style.background = ['#fbbf24', '#2dd4bf', '#a78bfa', '#ffffff'][i % 4];
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 700);
    }
  }

  /* ==========================================================================
     9. TECLADO GLOBAL (fase de captura: no deja que Esc minimice el modo Docente)
     ========================================================================== */
  function instalarTeclado() {
    if (E.tecladoListo) return;
    E.tecladoListo = true;
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && cerrarPanelAudio()) { e.preventDefault(); e.stopPropagation(); return; }
      if (!E.ventana || E.ventana.capa.hidden) return;
      const enCampo = e.target.closest?.('input, textarea, select, [contenteditable="true"]');
      const k = e.key;
      const tomar = () => { e.preventDefault(); e.stopPropagation(); };
      if (k === 'Escape') tomar();
      else if (enCampo || e.ctrlKey || e.metaKey || e.altKey) return;   // Ctrl+C, Alt+Tab… no son respuestas
      else if (e.repeat && k !== 'Tab') { if (E.pregunta || E.modales.length) e.preventDefault(); return; }

      // 1) Modales genéricos (el último abierto manda).
      const m = E.modales[E.modales.length - 1];
      if (m) { if (k === 'Escape') m.cerrar(null); return; }
      // 2) Diploma.
      if (E.diploma) { if (k === 'Escape') cerrarDiploma(); return; }
      // 3) Pregunta.
      const p = E.pregunta;
      if (p) {
        if (k === 'Escape') { p.colapsar(); return; }
        if (p.colapsada) { if (k === 'Enter') { tomar(); p.colapsar(false); } return; }
        if (k === 'Enter' && p.respondida) { tomar(); if (performance.now() >= p.armada) p.continuar(); return; }
        const idx = '1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : 'abcd'.indexOf(k.toLowerCase());
        if (k.length === 1 && idx >= 0 && !p.respondida) { tomar(); if (performance.now() >= p.armada) p.elegir(idx); }
        return;
      }
      // 4) El juego en curso decide (p. ej. letras del ahorcado, espacio para girar).
      const sobreBoton = (k === 'Enter' || k === ' ') && e.target.closest?.('button, a, summary, select');
      if (!E.colapsada && !sobreBoton && E.corrida?.tecla && E.corrida.tecla(e)) { tomar(); return; }
      // 5) Esc sin nada más: colapsar / expandir la ventana.
      if (k === 'Escape') colapsarVentana(!E.colapsada);
    }, true);
  }

  /* ==========================================================================
     10. PANTALLA DE CONFIGURACIÓN (común a todos los juegos)
     ========================================================================== */
  const CANTIDADES = [5, 10, 15, 20, 30, 40, 50];
  const NIVEL_BTNS = [[1, '🌱', 'Fácil'], [2, '🌿', 'Medio'], [3, '🌳', 'Difícil'], ['mixto', '🎲', 'Mixto']];

  /** Cuántos elementos hay para esa configuración (preguntas o palabras). */
  function disponibles(def, cfg) {
    if (!hayBanco()) return 0;
    if (typeof def.disponibles === 'function') return def.disponibles(cfg);
    return filtrar(BancoPreguntas.PREGUNTAS, cfg).length;
  }

  function pantallaConfig(def) {
    const v = mostrarVentana(def, 'Configura la partida');
    detenerCorrida();
    E.def = def;
    const C = { cantidad: true, nivel: true, temas: true, tiempo: false, ...(def.config || {}) };
    const previa = pref(`cfg.${def.id}`, {}) || {};
    const temasTodos = Object.keys(TEMAS());
    const cfg = {
      jugador: pref('jugador', ''),
      cantidad: previa.cantidad || 10,
      nivel: previa.nivel ?? 'mixto',
      temas: (previa.temas || temasTodos).filter((t) => temasTodos.includes(t)),
      tiempo: C.tiempo === true ? (previa.tiempo ?? 0) : 0,
      tiempoTotal: C.tiempo === 'total' ? (previa.tiempoTotal ?? 30) : 0,
      equipos: (previa.equipos || EQUIPOS_BASE.slice(0, C.equipos ? 2 : 1).map((e) => e.nombre)),
    };
    (C.opciones || []).forEach((o) => { cfg[o.id] = previa[o.id] ?? o.valor; });
    if (!cfg.temas.length) cfg.temas = temasTodos.slice();

    const tiempoOps = C.tiempo === 'total' ? (C.tiempoOpciones || [0, 10, 20, 30, 45, 60]) : (C.tiempoOpciones || [0, 20, 30, 60]);
    const unidad = C.tiempo === 'total' ? 'min' : 's';
    const etqCant = C.cantidadEtiqueta || 'Preguntas';

    // Contenedor NUEVO en cada apertura: así los oyentes de una configuración anterior no se acumulan.
    const raiz = nodo('div');
    v.cuerpo.innerHTML = '';
    v.cuerpo.appendChild(raiz);
    raiz.innerHTML = `
      <div class="jg-config">
        <div class="jg-hero" style="--c:${def.color || '#2dd4bf'}">
          <div class="jg-hero-ico" aria-hidden="true">${def.icono || '🎮'}</div>
          <div><span class="jg-etq">${esc(def.etiqueta || 'Juego')}</span><h2>${esc(def.nombre)}</h2><p>${esc(def.descripcion || '')}</p></div>
        </div>
        ${hayBanco() ? '' : '<p class="jg-aviso">⚠️ El banco de preguntas (js/banco-preguntas.js) no está cargado. Recarga la página.</p>'}
        <div class="jg-form">
          <label class="jg-campo"><span>👤 Jugador o grupo</span>
            <input type="text" maxlength="40" data-cfg="jugador" placeholder="Ej.: Grupo 10-2 o un alias" value="${esc(cfg.jugador)}" autocomplete="off">
            <small>Se guarda solo en este navegador. No escribas datos personales.</small></label>
          ${C.equipos ? `<div class="jg-campo"><span>👥 Equipos por turnos</span>
            <div class="jg-seg" data-grupo="nequipos">${[1, 2, 3, 4].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}</div>
            <div class="jg-equipos"></div></div>` : ''}
          ${C.nivel ? `<div class="jg-campo"><span>🎚️ Nivel de dificultad</span>
            <div class="jg-seg jg-seg-grande" data-grupo="nivel">${NIVEL_BTNS.map(([n, i, t]) => `<button type="button" data-n="${n}">${i} ${t}</button>`).join('')}</div></div>` : ''}
          ${C.temas ? `<div class="jg-campo jg-campo-ancho"><span>🧭 Temas <button type="button" class="jg-mini" data-accion="todos">Todos / ninguno</button></span>
            <div class="jg-chips" data-grupo="temas">${temasTodos.map((t) => { const i = temaInfo(t); return `<button type="button" class="jg-chip" data-t="${t}" style="--c:${i.color}"><span>${i.icono}</span> ${esc(i.nombre)} <small></small></button>`; }).join('')}</div></div>` : ''}
          ${C.cantidad ? `<div class="jg-campo jg-campo-ancho"><span>🔢 ${etqCant}</span>
            <div class="jg-seg" data-grupo="cantidad">${CANTIDADES.map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}
              <label class="jg-perso">Otra: <input type="number" min="1" step="1" data-cfg="cantidadPerso" aria-label="Cantidad personalizada"></label></div></div>` : ''}
          ${C.tiempo ? `<div class="jg-campo"><span>⏱️ ${C.tiempo === 'total' ? 'Tiempo total del examen' : 'Tiempo por pregunta'}</span>
            <div class="jg-seg" data-grupo="tiempo">${tiempoOps.map((n) => `<button type="button" data-n="${n}">${n ? `${n} ${unidad}` : '∞ Sin límite'}</button>`).join('')}</div></div>` : ''}
          ${(C.opciones || []).map((o) => `<label class="jg-campo jg-check"><input type="checkbox" data-op="${o.id}" ${cfg[o.id] ? 'checked' : ''}> <span>${o.etiqueta}</span></label>`).join('')}
        </div>
        <div class="jg-config-pie">
          <div class="jg-disp"><b>0</b><span></span></div>
          <button type="button" class="btn jg-btn-jugar" data-accion="jugar">🚀 ¡A jugar!</button>
        </div>
      </div>`;

    const $c = (s) => raiz.querySelector(s);
    const marcar = (grupo, valor) => raiz.querySelectorAll(`[data-grupo="${grupo}"] > button`).forEach((b) => b.classList.toggle('activo', String(b.dataset.n) === String(valor)));

    function pintarEquipos() {
      const caja = $c('.jg-equipos'); if (!caja) return;
      caja.innerHTML = cfg.equipos.map((n, i) => `<label style="--c:${EQUIPOS_BASE[i].color}"><span>${EQUIPOS_BASE[i].icono}</span><input type="text" maxlength="18" value="${esc(n)}" data-eq="${i}" aria-label="Nombre del equipo ${i + 1}"></label>`).join('');
      caja.querySelectorAll('input').forEach((inp) => (inp.oninput = () => { cfg.equipos[inp.dataset.eq] = inp.value.trim() || EQUIPOS_BASE[inp.dataset.eq].nombre; }));
      marcar('nequipos', cfg.equipos.length);
    }
    function actualizar() {
      const n = disponibles(def, cfg);
      const max = Math.max(0, n);
      if (C.cantidad) {
        raiz.querySelectorAll('[data-grupo="cantidad"] > button').forEach((b) => { b.disabled = Number(b.dataset.n) > max && Number(b.dataset.n) !== CANTIDADES[0]; });
        const perso = $c('[data-cfg="cantidadPerso"]'); perso.max = max;
        marcar('cantidad', cfg.cantidad);
        if (!CANTIDADES.includes(cfg.cantidad)) perso.value = cfg.cantidad;
      }
      marcar('nivel', cfg.nivel); marcar('tiempo', C.tiempo === 'total' ? cfg.tiempoTotal : cfg.tiempo);
      raiz.querySelectorAll('[data-grupo="temas"] .jg-chip').forEach((b) => {
        b.classList.toggle('activo', cfg.temas.includes(b.dataset.t));
        b.querySelector('small').textContent = disponibles(def, { ...cfg, temas: [b.dataset.t] });
      });
      const usar = C.cantidad ? Math.min(cfg.cantidad, max) : max;
      const disp = $c('.jg-disp');
      disp.querySelector('b').textContent = max;
      disp.querySelector('span').innerHTML = max
        ? `${etqCant.toLowerCase()} disponibles con este filtro${C.cantidad ? ` · se usarán <b>${usar}</b>` : ''}`
        : 'no hay elementos con este filtro: cambia el nivel o los temas';
      disp.classList.toggle('jg-disp-cero', !max);
      $c('[data-accion="jugar"]').disabled = !max || (C.temas && !cfg.temas.length);
    }

    raiz.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const grupo = b.parentElement?.dataset.grupo;
      if (grupo === 'nivel') cfg.nivel = b.dataset.n === 'mixto' ? 'mixto' : Number(b.dataset.n);
      else if (grupo === 'cantidad') { cfg.cantidad = Number(b.dataset.n); $c('[data-cfg="cantidadPerso"]').value = ''; }
      else if (grupo === 'tiempo') { if (C.tiempo === 'total') cfg.tiempoTotal = Number(b.dataset.n); else cfg.tiempo = Number(b.dataset.n); }
      else if (grupo === 'nequipos') {
        const n = Number(b.dataset.n);
        cfg.equipos = Array.from({ length: n }, (_, i) => cfg.equipos[i] || EQUIPOS_BASE[i].nombre);
        pintarEquipos();
      } else if (b.classList.contains('jg-chip')) {
        const t = b.dataset.t;
        cfg.temas = cfg.temas.includes(t) ? cfg.temas.filter((x) => x !== t) : [...cfg.temas, t];
      } else if (b.dataset.accion === 'todos') cfg.temas = cfg.temas.length === temasTodos.length ? [] : temasTodos.slice();
      else if (b.dataset.accion === 'jugar') return empezar();
      else return;
      Sonido.tocar('clic');
      actualizar();
    });
    raiz.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.cfg === 'jugador') cfg.jugador = t.value;
      if (t.dataset.cfg === 'cantidadPerso' && t.value) { cfg.cantidad = Math.max(1, Math.round(Number(t.value)) || 1); actualizar(); }
      if (t.dataset.op) cfg[t.dataset.op] = t.checked;
    });
    raiz.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input[data-cfg]')) { e.preventDefault(); empezar(); } });

    function empezar() {
      const max = disponibles(def, cfg);
      if (!max) return;
      const final = {
        ...cfg,
        jugador: (cfg.jugador || '').trim().slice(0, 40) || 'Jugador',
        cantidad: C.cantidad ? limitar(cfg.cantidad, 1, max) : max,
        temas: cfg.temas.slice(),
        equipos: C.equipos ? cfg.equipos.slice() : [],
      };
      fijarPref('jugador', final.jugador === 'Jugador' ? '' : final.jugador);
      fijarPref(`cfg.${def.id}`, { cantidad: final.cantidad, nivel: final.nivel, temas: final.temas, tiempo: final.tiempo, tiempoTotal: final.tiempoTotal, equipos: final.equipos, ...Object.fromEntries((C.opciones || []).map((o) => [o.id, final[o.id]])) });
      Sonido.tocar('punto');
      iniciar(def, final);
    }

    pintarEquipos();
    actualizar();
    setTimeout(() => $c('[data-cfg="jugador"]')?.focus(), 60);
  }

  /* ==========================================================================
     11. ARRANQUE DE UNA PARTIDA Y API PARA LOS JUEGOS
     ========================================================================== */
  function iniciar(def, cfg) {
    const v = mostrarVentana(def);
    detenerCorrida();
    cerrarDiploma();
    E.def = def; E.cfg = cfg;
    const corrida = Corrida(def, cfg);
    E.corrida = corrida;
    v.sub.textContent = [cfg.jugador, def.config?.nivel === false ? '' : `Nivel ${NIVELES[cfg.nivel] || ''}`, cfg.equipos?.length > 1 ? `${cfg.equipos.length} equipos` : ''].filter(Boolean).join(' · ');
    v.cuerpo.innerHTML = '';
    const area = nodo('div', 'jg-area');
    v.cuerpo.appendChild(area);
    const api = crearApi(corrida);
    iniciarMusica(def);
    try {
      const r = def.iniciar(area, cfg, api);
      if (r && typeof r.then === 'function') r.then((x) => { if (corrida.vigente) corrida.instancia = x || corrida.instancia; }).catch((e) => fallo(area, e));
      else corrida.instancia = r || null;
    } catch (e) { fallo(area, e); }
  }
  /** Perfil de música del juego: def.musica (id de perfil o false) o el del propio id. Los arcade traen su propia música. */
  const perfilMusica = (def) => (def?.musica === false ? null : PERFILES_MUSICA[def?.musica] ? def.musica : PERFILES_MUSICA[def?.id] ? def.id : null);
  function iniciarMusica(def) {
    const pf = perfilMusica(def);
    if (pf && Sonido.musicaEnJuego(pf)) Sonido.musica.iniciar(pf);
  }

  function fallo(area, e) {
    console.error(e);
    area.innerHTML = `<div class="jg-aviso">⚠️ No se pudo iniciar el juego: ${esc(e.message || e)}</div>`;
  }

  /** API que recibe cada juego (contrato §2) + extensiones opcionales. */
  function crearApi(corrida) {
    return {
      cfg: corrida.cfg,
      preguntas: (cfg = corrida.cfg) => (hayBanco() ? prepararPreguntas(BancoPreguntas.PREGUNTAS, cfg) : []),
      preguntar: (p, opts) => (corrida.vigente ? preguntar(p, opts) : Promise.resolve({ acierto: false, elegida: null, segundos: 0, abortada: true })),
      terminar: (resultado) => terminar(corrida, resultado),
      sonido: (n, o) => Sonido.tocar(n, o),          // nombres: ver Juegos.audio.efectos
      confeti: () => confeti(),
      toast: (t) => toast(t),
      pausado: () => pausado(),
      // ---- extensiones (opcionales) ----
      vigente: () => corrida.vigente,                 // false si la partida se cerró o se reinició
      bucle: (fn) => corrida.bucle(fn),               // rAF que se pausa solo
      despues: (ms, fn) => corrida.despues(ms, fn),   // setTimeout que se cancela solo
      esperar: (ms) => corrida.esperar(ms),
      teclado: (fn) => { corrida.tecla = fn; },       // fn(evento) → true si la usó
      grafica: (c, conf, claro) => corrida.grafica(c, conf, claro),
      subtitulo: (t) => { if (E.ventana) E.ventana.sub.textContent = t; },
      sonidoActivo: () => Sonido.activo(),           // preferencia del botón 🔊 (para juegos con sonido propio)
      silencio: () => !Sonido.activo(),
      audio: Audio360,                                // contexto(), destino('musica'|'efectos'), volumen()… (juegos con síntesis propia)
    };
  }

  /** Guarda la partida, calcula la nota y muestra el diploma. */
  function terminar(corrida, r = {}) {
    if (!corrida.vigente || !corrida.enCurso) return null;
    corrida.enCurso = false;
    Sonido.musica.detener();
    const total = Math.max(0, Number(r.total) || 0);
    const aciertos = limitar(Number(r.aciertos) || 0, 0, total);
    const nota = calcularNota(aciertos, total);
    const partida = {
      fecha: new Date().toISOString(),
      juego: r.juego || corrida.def.id,
      jugador: String(r.jugador || corrida.cfg.jugador || 'Jugador').slice(0, 40),
      aciertos, total, nota,
      nivel: corrida.cfg?.nivel ?? 'mixto',
      puntaje: Math.round(Number(r.puntaje) || 0),
      duracion_s: Math.round(r.duracion_s ?? (Date.now() - corrida.inicio) / 1000),
      porTema: r.porTema || {}, porCompetencia: r.porCompetencia || {},
      detalle: (r.detalle || []).filter((d) => d && d.id).map((d) => ({ id: d.id, acierto: !!d.acierto })),
    };
    if (r.extra) partida.extra = r.extra;
    guardarPartida(partida);
    pintarGalerias();
    if (r.mostrarDiploma !== false) corrida.despues(r.retrasoDiploma ?? 650, () => mostrarDiploma(partida, corrida.def, corrida.cfg));
    return { nota, desempeno: desempeno(nota).nivel, partida };
  }

  /* ==========================================================================
     12. DIPLOMA (SVG propio → pantalla, impresión y PNG)
     ========================================================================== */
  /** Parte un texto en líneas de ~max caracteres. */
  function envolver(texto, max) {
    const pal = String(texto).split(/\s+/), out = [];
    let l = '';
    pal.forEach((w) => { if ((l + ' ' + w).trim().length > max) { if (l) out.push(l); l = w; } else l = (l + ' ' + w).trim(); });
    if (l) out.push(l);
    return out;
  }
  const xmlEsc = (s) => esc(s);

  /** Construye el SVG del diploma (1400×990, imprimible y rasterizable). */
  function svgDiploma(p, def) {
    const des = desempeno(p.nota);
    const fecha = new Date(p.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
    const temas = Object.entries(p.porTema || {}).filter(([, v]) => v.total).slice(0, 7);
    const serif = "Georgia, 'Palatino Linotype', 'Times New Roman', serif";
    const sans = "Inter, 'Segoe UI', Arial, sans-serif";
    const frase = envolver(fraseMotivadora(des.nivel), 64);
    const nombre = p.jugador.length > 26 ? p.jugador.slice(0, 26) + '…' : p.jugador;
    const tamNombre = nombre.length > 18 ? 54 : 66;
    const nomJuego0 = String(def?.nombre || p.juego);
    const nomJuego = nomJuego0.length > 40 ? nomJuego0.slice(0, 38).replace(/\s+\S*$/, '') + '…' : nomJuego0;
    const tamPart = nomJuego.length > 24 ? 18 : 21;
    // Barras por tema (o por competencia si no hay temas).
    const filas = temas.length ? temas : Object.entries(p.porCompetencia || {}).filter(([, v]) => v.total).map(([k, v]) => [k, v, true]);
    const barras = filas.map(([k, v, esComp], i) => {
      const info = esComp ? { nombre: COMP_CORTA[k] || k, color: '#7c3aed' } : temaInfo(k);
      const pct = v.total ? v.aciertos / v.total : 0, y = 588 + i * 23;
      return `<text x="985" y="${y + 13}" font-family="${sans}" font-size="14" fill="#334155" text-anchor="end">${xmlEsc(info.nombre.length > 16 ? info.nombre.slice(0, 15) + '…' : info.nombre)}</text>
        <rect x="995" y="${y}" width="200" height="15" rx="7.5" fill="#e2e8f0"/>
        <rect x="995" y="${y}" width="${Math.max(6, 200 * pct)}" height="15" rx="7.5" fill="${info.color}"/>
        <text x="1205" y="${y + 13}" font-family="${sans}" font-size="14" font-weight="700" fill="#0f172a">${v.aciertos}/${v.total}</text>`;
    }).join('');
    const esquina = `<path d="M0 0 C40 4 60 20 64 64 M0 0 C4 40 20 60 64 64 M14 14 C40 18 46 30 48 48 M14 14 C18 40 30 46 48 48" fill="none" stroke="url(#jgdOro)" stroke-width="3" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="9" fill="url(#jgdOro)"/><circle cx="64" cy="64" r="5" fill="#0d9488"/>
      <path d="M70 8 q20 -10 40 0 t40 0" fill="none" stroke="#0d9488" stroke-width="2" opacity=".6"/>
      <path d="M8 70 q-10 20 0 40 t0 40" fill="none" stroke="#0d9488" stroke-width="2" opacity=".6"/>`;
    // Roseta de guilloché (decoración de fondo).
    const roseta = (cx, cy, R) => Array.from({ length: 18 }, (_, i) => `<ellipse cx="${cx}" cy="${cy}" rx="${R}" ry="${R * 0.38}" transform="rotate(${i * 10} ${cx} ${cy})" fill="none" stroke="#0d9488" stroke-width="0.8" opacity=".16"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 990" width="1400" height="990" class="jg-diploma-svg" role="img" aria-label="Diploma de ${xmlEsc(p.jugador)}: nota ${coma(p.nota)}">
  <defs>
    <linearGradient id="jgdFondo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset=".55" stop-color="#fbf7ea"/><stop offset="1" stop-color="#f1ead6"/></linearGradient>
    <linearGradient id="jgdOro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5d77a"/><stop offset=".5" stop-color="#c99a2e"/><stop offset="1" stop-color="#8a6512"/></linearGradient>
    <linearGradient id="jgdMarco" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0d9488"/><stop offset=".5" stop-color="#2563eb"/><stop offset="1" stop-color="#7c3aed"/></linearGradient>
    <linearGradient id="jgdEscudo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#6d28d9"/></linearGradient>
    <radialGradient id="jgdMedalla" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="${sombrear(des.color, 0.3)}"/><stop offset=".45" stop-color="${des.color}"/><stop offset="1" stop-color="${sombrear(des.color, -0.6)}"/></radialGradient>
    <path id="jgdCirculo" d="M1140 846 m-64 0 a64 64 0 1 1 128 0 a64 64 0 1 1 -128 0"/>
  </defs>
  <rect width="1400" height="990" fill="url(#jgdFondo)"/>
  ${roseta(160, 830, 120)}${roseta(1240, 150, 120)}${roseta(700, 520, 330)}
  <rect x="22" y="22" width="1356" height="946" rx="18" fill="none" stroke="url(#jgdMarco)" stroke-width="12"/>
  <rect x="44" y="44" width="1312" height="902" rx="10" fill="none" stroke="url(#jgdOro)" stroke-width="3"/>
  <rect x="54" y="54" width="1292" height="882" rx="8" fill="none" stroke="#c99a2e" stroke-width="1" stroke-dasharray="2 6"/>
  <g transform="translate(60 60)">${esquina}</g>
  <g transform="translate(1340 60) scale(-1 1)">${esquina}</g>
  <g transform="translate(60 930) scale(1 -1)">${esquina}</g>
  <g transform="translate(1340 930) scale(-1 -1)">${esquina}</g>

  <!-- Escudo propio: cordillera, río Cauca, sismograma y sol -->
  <g transform="translate(650 72)">
    <path d="M0 0 H100 V58 C100 98 70 118 50 128 C30 118 0 98 0 58 Z" fill="url(#jgdEscudo)" stroke="url(#jgdOro)" stroke-width="4"/>
    <circle cx="72" cy="28" r="10" fill="#fbbf24"/>
    <path d="M8 72 L30 40 L44 58 L60 30 L92 72 Z" fill="#ffffff" opacity=".9"/>
    <path d="M10 86 Q30 78 50 86 T90 86" fill="none" stroke="#7dd3fc" stroke-width="5" stroke-linecap="round"/>
    <path d="M16 104 H34 L40 94 L46 114 L52 98 L56 104 H84" fill="none" stroke="#fde68a" stroke-width="3" stroke-linejoin="round"/>
  </g>
  <text x="700" y="232" text-anchor="middle" font-family="${sans}" font-size="17" font-weight="800" letter-spacing="7" fill="#0f766e">CARTAGO VIVA 360 IA</text>
  <text x="700" y="300" text-anchor="middle" font-family="${serif}" font-size="66" font-weight="700" letter-spacing="10" fill="url(#jgdOro)" stroke="#8a6512" stroke-width=".6">DIPLOMA</text>
  <text x="700" y="336" text-anchor="middle" font-family="${serif}" font-size="22" font-style="italic" fill="#475569">de reconocimiento al desempeño académico</text>
  <text x="700" y="388" text-anchor="middle" font-family="${sans}" font-size="18" fill="#64748b" letter-spacing="2">SE OTORGA A</text>
  <text x="700" y="${430 + tamNombre / 4}" text-anchor="middle" font-family="${serif}" font-size="${tamNombre}" font-style="italic" font-weight="700" fill="#0f172a">${xmlEsc(nombre)}</text>
  <path d="M420 ${470 + tamNombre / 4} H980" stroke="url(#jgdOro)" stroke-width="2.5"/>
  <circle cx="700" cy="${470 + tamNombre / 4}" r="5" fill="#c99a2e"/>
  <text x="700" y="${512 + tamNombre / 4}" text-anchor="middle" font-family="${serif}" font-size="${tamPart}" fill="#334155">por su participación en <tspan font-weight="700" fill="#0f766e">${xmlEsc(nomJuego)}</tspan>, aprendiendo de nuestro territorio.</text>

  <!-- Medalla con la nota -->
  <g transform="translate(250 668)">
    <path d="M-40 60 L-62 160 L-30 140 L-14 172 L4 70 Z" fill="${des.color}" opacity=".9"/>
    <path d="M40 60 L62 160 L30 140 L14 172 L-4 70 Z" fill="${des.color}" opacity=".75"/>
    <circle r="96" fill="url(#jgdOro)"/>
    <circle r="84" fill="url(#jgdMedalla)"/>
    <circle r="84" fill="none" stroke="#ffffff" stroke-width="2" stroke-dasharray="3 5" opacity=".7"/>
    <text y="-26" text-anchor="middle" font-family="${sans}" font-size="16" font-weight="800" letter-spacing="4" fill="#ffffff" stroke="rgba(0,0,0,.35)" stroke-width=".8">NOTA</text>
    <text y="36" text-anchor="middle" font-family="${serif}" font-size="64" font-weight="700" fill="#ffffff" stroke="rgba(0,0,0,.3)" stroke-width="1.2">${coma(p.nota)}</text>
    <text y="62" text-anchor="middle" font-family="${sans}" font-size="13" fill="#ffffff" opacity=".9">sobre 5,0</text>
  </g>
  <rect x="160" y="868" width="180" height="34" rx="17" fill="${des.color}"/>
  <text x="250" y="891" text-anchor="middle" font-family="${sans}" font-size="17" font-weight="800" letter-spacing="3" fill="#0f172a">${des.nivel.toUpperCase()}</text>

  <!-- Estadísticas -->
  <g font-family="${sans}" fill="#0f172a">
    <text x="400" y="610" font-size="15" fill="#64748b" letter-spacing="2">ACIERTOS</text>
    <text x="400" y="652" font-size="40" font-weight="800">${p.aciertos} / ${p.total}</text>
    <text x="400" y="700" font-size="15" fill="#64748b" letter-spacing="2">PUNTAJE</text>
    <text x="400" y="738" font-size="34" font-weight="800">${p.puntaje.toLocaleString('es-CO')}</text>
    <text x="610" y="610" font-size="15" fill="#64748b" letter-spacing="2">TIEMPO</text>
    <text x="610" y="652" font-size="40" font-weight="800">${reloj(p.duracion_s)}</text>
    <text x="610" y="700" font-size="15" fill="#64748b" letter-spacing="2">FECHA</text>
    <text x="610" y="734" font-size="19" font-weight="700">${xmlEsc(fecha)}</text>
  </g>
  ${barras ? `<text x="1095" y="574" text-anchor="middle" font-family="${sans}" font-size="15" fill="#64748b" letter-spacing="2">${temas.length ? 'ACIERTOS POR TEMA' : 'POR COMPETENCIA'}</text>${barras}` : ''}

  <!-- Frase motivadora -->
  ${frase.map((l, i) => `<text x="660" y="${792 + i * 26}" text-anchor="middle" font-family="${serif}" font-size="20" font-style="italic" fill="#0f766e">${i === 0 ? '«' : ''}${xmlEsc(l)}${i === frase.length - 1 ? '»' : ''}</text>`).join('')}

  <!-- Firmas -->
  <g font-family="${sans}" font-size="14" fill="#475569" text-anchor="middle">
    <path d="M430 892 H640 M720 892 H930" stroke="#94a3b8" stroke-width="1.5"/>
    <text x="535" y="914">Docente</text>
    <text x="825" y="914">VIVA IA · Asistente pedagógico</text>
  </g>

  <!-- Sello -->
  <g>
    <polygon points="${Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2, r = i % 2 ? 84 : 91; return `${1140 + r * Math.cos(a)},${846 + r * Math.sin(a)}`; }).join(' ')}" fill="url(#jgdOro)"/>
    <circle cx="1140" cy="846" r="80" fill="#0f766e"/>
    <circle cx="1140" cy="846" r="75" fill="none" stroke="#f5d77a" stroke-width="2"/>
    <circle cx="1140" cy="846" r="50" fill="none" stroke="#f5d77a" stroke-width="1.5"/>
    <text font-family="${sans}" font-size="11" font-weight="800" fill="#fef3c7"><textPath href="#jgdCirculo" textLength="396" lengthAdjust="spacingAndGlyphs">CARTAGO VIVA 360 IA ★ APRENDER JUGANDO ★</textPath></text>
    <path d="M1140 812 l9 19 21 3 -15 15 4 21 -19 -10 -19 10 4 -21 -15 -15 21 -3 z" fill="#fbbf24" stroke="#fef3c7" stroke-width="1.5"/>
    <text x="1140" y="886" text-anchor="middle" font-family="${sans}" font-size="11" font-weight="800" fill="#fef3c7" letter-spacing="1">${new Date(p.fecha).getFullYear()}</text>
  </g>
</svg>`;
  }

  function mostrarDiploma(partida, def, cfg) {
    cerrarDiploma();
    const capa = nodo('div', 'jg-diploma-capa');
    capa.setAttribute('role', 'dialog'); capa.setAttribute('aria-modal', 'true'); capa.setAttribute('aria-label', 'Diploma de calificación');
    capa.innerHTML = `
      <div class="jg-diploma-caja">
        ${resumenFinal(partida)}
        <div class="jg-diploma-hoja">${svgDiploma(partida, def)}</div>
        <div class="jg-diploma-btns">
          ${cfg ? '<button type="button" class="btn" data-d="otra">🔁 Jugar otra vez</button>' : ''}
          ${cfg && def?.config?.nivel !== false ? '<button type="button" class="btn-fantasma" data-d="nivel">🎚️ Cambiar dificultad</button>' : ''}
          <button type="button" class="btn-fantasma" data-d="imprimir">🖨️ Imprimir</button>
          <button type="button" class="btn-fantasma" data-d="png">🖼️ Descargar PNG</button>
          <button type="button" class="btn-fantasma" data-d="volver">⬅️ Volver a los juegos</button>
          <button type="button" class="btn-fantasma" data-d="cerrar">✕ Cerrar</button>
        </div>
      </div>`;
    document.body.appendChild(capa);
    E.diploma = capa;
    requestAnimationFrame(() => capa.classList.add('jg-ver'));
    const des = desempeno(partida.nota);
    Sonido.musica.detener();
    if (partida.nota >= 3) { Sonido.tocar('fanfarria'); setTimeout(() => Sonido.tocar('aplauso', { intensidad: partida.nota / 5 }), 700); }
    else { Sonido.tocar('derrota'); setTimeout(() => Sonido.tocar('aplauso', { intensidad: 0.3 }), 800); }
    if (partida.nota >= 4) { confeti(); setTimeout(() => confeti(120), 900); }
    capa.querySelector('[data-d="cerrar"]').onclick = cerrarDiploma;
    capa.querySelector('[data-d="imprimir"]').onclick = () => imprimirDiploma();
    capa.querySelector('[data-d="png"]').onclick = () => descargarPNG(partida, def);
    capa.querySelector('[data-d="otra"]')?.addEventListener('click', () => { cerrarDiploma(); iniciar(def, cfg); });
    capa.querySelector('[data-d="nivel"]')?.addEventListener('click', () => { cerrarDiploma(); pantallaConfig(def); });
    capa.querySelector('[data-d="volver"]').onclick = () => { cerrarDiploma(); cerrarVentana(true); };
    capa.addEventListener('click', (e) => { if (e.target === capa) cerrarDiploma(); });
    (capa.querySelector('[data-d="otra"]') || capa.querySelector('[data-d="cerrar"]')).focus({ preventScroll: true });
    capa.scrollTop = 0;
    toast(`${des.emoji} Nota ${coma(partida.nota)} · desempeño ${des.nivel}`, 3200);
  }
  function cerrarDiploma() { if (E.diploma) { E.diploma.remove(); E.diploma = null; } }

  /** Tarjeta de resultado: aciertos, puntaje, nota 0–5, desempeño, estrellas, tiempo, récord y temas a repasar. */
  function resumenFinal(partida) {
    const des = desempeno(partida.nota);
    const estrellas = { Superior: 3, Alto: 2, Básico: 1, Bajo: 0 }[des.nivel] ?? 0;
    const mismas = partidas().filter((x) => x.juego === partida.juego && String(x.nivel ?? 'mixto') === String(partida.nivel ?? 'mixto') && x.fecha !== partida.fecha);
    const previo = mismas.reduce((m, x) => Math.max(m, Number(x.puntaje) || 0), 0);
    const record = partida.puntaje > 0 && partida.puntaje > previo;
    const repasar = Object.entries(partida.porTema || {})
      .filter(([, v]) => v && v.total > 0 && v.aciertos / v.total < 0.6)
      .map(([t]) => { const i = temaInfo(t); return `<span class="jg-chip-tema">${i.icono} ${esc(i.nombre)}</span>`; });
    return `<section class="jg-resumen" aria-label="Resultado de la partida" style="--des:${des.color}">
      <div class="jg-resumen-nota"><b>${coma(partida.nota)}</b><small>de 5,0</small></div>
      <div class="jg-resumen-datos">
        <div class="jg-resumen-des">${des.emoji} Desempeño <b>${des.nivel}</b>
          <span class="jg-estrellas" role="img" aria-label="${estrellas} de 3 estrellas">${'★'.repeat(estrellas)}${'☆'.repeat(3 - estrellas)}</span></div>
        <ul>
          <li>✅ Aciertos <b>${partida.aciertos} / ${partida.total}</b></li>
          <li>💎 Puntaje <b>${partida.puntaje}</b>${record ? ' <em class="jg-record">🏅 ¡Nuevo récord!</em>' : previo ? ` <small>(récord ${previo})</small>` : ''}</li>
          <li>🎚️ Dificultad <b>${NIVELES[partida.nivel] || 'Mixto'}</b></li>
          <li>⏱️ Tiempo <b>${reloj(partida.duracion_s || 0)}</b></li>
        </ul>
        <p class="jg-resumen-rep">${repasar.length ? `📚 Temas para repasar: ${repasar.join(' ')}` : partida.total ? '🎯 ¡Ningún tema por debajo del 60 %!' : ''}</p>
      </div>
    </section>`;
  }

  function imprimirDiploma() {
    document.body.classList.add('jg-imprimiendo');
    const quitar = () => { document.body.classList.remove('jg-imprimiendo'); window.removeEventListener('afterprint', quitar); };
    window.addEventListener('afterprint', quitar);
    setTimeout(() => { window.print(); setTimeout(quitar, 1500); }, 50);
  }

  /** Rasteriza el SVG del diploma en un <canvas> (2×) y lo descarga como PNG. */
  function descargarPNG(partida, def) {
    const svg = svgDiploma(partida, def);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = 2800; cv.height = 1980;
        const g = cv.getContext('2d');
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(img, 0, 0, cv.width, cv.height);
        const a = document.createElement('a');
        const limpio = (partida.jugador || 'jugador').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').slice(0, 30);
        a.download = `diploma_${limpio}_${partida.fecha.slice(0, 10)}.png`;
        a.href = cv.toDataURL('image/png');
        document.body.appendChild(a); a.click(); a.remove();
        toast('🖼️ Diploma descargado como PNG');
      } catch (e) {
        console.warn(e);
        toast('No se pudo crear el PNG en este navegador. Usa 🖨️ Imprimir → Guardar como PDF.', 4200);
      } finally { URL.revokeObjectURL(url); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('No se pudo dibujar el diploma. Usa 🖨️ Imprimir.', 4000); };
    img.src = url;
  }

  /* ==========================================================================
     13. GALERÍA, REGISTRO Y APERTURA
     ========================================================================== */
  const DEF_EST = { id: 'estadisticas', nombre: 'Estadísticas', icono: '📊', color: '#38bdf8', etiqueta: 'Panel docente',
    descripcion: 'Notas, aciertos por tema y competencia, ranking por grupo y preguntas más falladas.' };

  /** Registra (o reemplaza) un juego. Si ya hay galerías pintadas, se repintan. */
  function registrar(def) {
    if (!def || !def.id || typeof def.iniciar !== 'function') { console.warn('Juegos.registrar: definición inválida', def); return; }
    const i = registro.findIndex((d) => d.id === def.id);
    if (i >= 0) registro[i] = def; else registro.push(def);
    pintarGalerias();
  }

  function galeria(el) {
    if (!el) return;
    Sonido.escucharGesto();
    instalarTeclado();
    galerias.add(el);
    pintarGaleria(el);
  }
  function pintarGalerias() {
    if (typeof document === 'undefined') return;
    galerias.forEach((el) => pintarGaleria(el));
  }

  function pintarGaleria(el) {
    const datos = partidas();
    const nP = hayBanco() ? BancoPreguntas.PREGUNTAS.length : 0, nW = hayBanco() ? (BancoPreguntas.PALABRAS || []).length : 0;
    const tarjeta = (d, extra = '') => {
      const mejor = d.id === 'estadisticas' ? -1 : mejorNota(d.id);
      const jugadas = datos.filter((p) => p.juego === d.id).length;
      const pie = d.id === 'estadisticas'
        ? `<span>🗂️ ${datos.length} partida${datos.length === 1 ? '' : 's'} guardada${datos.length === 1 ? '' : 's'}</span>`
        : mejor >= 0 ? `<span>🏅 Mejor nota <b>${coma(mejor)}</b></span><span>${jugadas} partida${jugadas === 1 ? '' : 's'}</span>` : '<span>✨ ¡Estrénalo!</span>';
      return `<button type="button" class="jg-tarjeta ${extra}" data-juego="${esc(d.id)}" style="--c:${d.color || '#2dd4bf'}">
        <span class="jg-tarjeta-brillo" aria-hidden="true"></span>
        <span class="jg-etq">${esc(d.etiqueta || 'Juego')}</span>
        <span class="jg-tarjeta-ico" aria-hidden="true">${d.icono || '🎮'}</span>
        <b class="jg-tarjeta-nombre">${esc(d.nombre)}</b>
        <span class="jg-tarjeta-desc">${esc(d.descripcion || '')}</span>
        <span class="jg-tarjeta-pie">${pie}</span>
        <span class="jg-tarjeta-jugar">${d.id === 'estadisticas' ? 'Ver panel' : 'Jugar'} ▶</span>
      </button>`;
    };
    el.classList.add('jg-galeria-host');
    el.innerHTML = `
      <div class="jg-galeria-cab">
        <div><h3>🎮 Juegos del saber</h3><p>Aprende jugando sobre sismos, clima, agua y gestión del riesgo en Cartago.</p></div>
        <div class="jg-galeria-datos">
          <span class="jg-galeria-audio"><button type="button" data-g="son" title="Activar o silenciar el sonido" aria-label="Activar o silenciar el sonido">${Sonido.activo() ? '🔊' : '🔇'}</button><button type="button" data-g="audio" title="Música y efectos" aria-label="Ajustes de audio">🎚️</button></span>
          ${hayBanco() ? `<span>📚 ${nP} preguntas</span><span>🔤 ${nW} palabras</span>` : '<span class="jg-aviso-mini">⚠️ Banco de preguntas no cargado</span>'}</div>
      </div>
      <div class="jg-galeria">${registro.map((d) => tarjeta(d)).join('')}${tarjeta(DEF_EST, 'jg-tarjeta-est')}</div>`;
    el.querySelector('[data-g="son"]').onclick = () => { const on = Sonido.alternar(); pintarGalerias(); pintarBotonSonido(); toast(on ? '🔊 Sonido activado' : '🔇 Sonido silenciado'); if (on) Sonido.tocar('clic'); };
    el.querySelector('[data-g="audio"]').onclick = (e) => panelAudio(e.currentTarget);
    el.querySelectorAll('.jg-tarjeta').forEach((b, i) => {
      b.style.setProperty('--i', i);
      b.onclick = () => { Sonido.tocar('clic'); b.dataset.juego === 'estadisticas' ? estadisticas() : abrir(b.dataset.juego); };
      if (!movimientoReducido()) {
        b.addEventListener('pointermove', (e) => {
          const r = b.getBoundingClientRect();
          b.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -10}deg`);
          b.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`);
          b.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
          b.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
        });
        b.addEventListener('pointerleave', () => { b.style.setProperty('--rx', '0deg'); b.style.setProperty('--ry', '0deg'); });
      }
    });
  }

  /** Si hay una partida en curso (p. ej. con la ventana colapsada) pide confirmación antes de abandonarla. */
  async function puedeAbandonar() {
    if (!E.corrida?.enCurso) return true;
    if (E.colapsada) colapsarVentana(false);
    return confirmar({ icono: '🚪', titulo: '¿Abandonar la partida en curso?', texto: 'Hay un juego sin terminar. Si sigues, no se guardará.', si: 'Sí, abandonar', no: 'Volver al juego' });
  }

  async function abrir(id) {
    if (!(await puedeAbandonar())) return;
    // El examen tipo ICFES ahora vive en js/examen-icfes.js (configurable, seis tipos de pregunta y diploma).
    if (id === 'examen' && typeof ExamenICFES !== 'undefined') { cerrarModales(); cerrarDiploma(); ExamenICFES.abrir(); return; }
    const def = registro.find((d) => d.id === id);
    if (!def) { if (id === 'estadisticas') { E.corrida = null; return estadisticas(); } toast(`No encuentro el juego «${id}»`); return; }
    cerrarModales(); cerrarDiploma();
    pantallaConfig(def);
  }

  /* ==========================================================================
     14. PANEL DE ESTADÍSTICAS
     ========================================================================== */
  async function estadisticas() {
    if (!(await puedeAbandonar())) return;
    const v = mostrarVentana(DEF_EST, 'Panel del docente · datos guardados en este navegador');
    detenerCorrida(); cerrarModales(); cerrarDiploma();
    E.def = { ...DEF_EST, ayuda: `<p>Aquí se reúnen todas las partidas jugadas en <b>este navegador</b> (máximo ${MAX_PARTIDAS}). Filtra por juego o por jugador/grupo, revisa qué temas y competencias cuestan más y cuáles son las preguntas más falladas para planear el refuerzo.</p><p>📥 <b>Exportar CSV</b> abre los datos en Excel o Sheets (separador «;»). 🗑️ <b>Borrar todo</b> elimina el historial de este equipo.</p>` };
    const corrida = Corrida(DEF_EST, {});
    corrida.enCurso = false;
    E.corrida = corrida;
    const filtro = { juego: '', jugador: '' };
    const nombreJuego = (id) => registro.find((d) => d.id === id)?.nombre || id;
    const iconoJuego = (id) => registro.find((d) => d.id === id)?.icono || '🎮';

    function pintar() {
      corrida.graficas.forEach((g) => g.destroy()); corrida.graficas = [];
      const todas = partidas();
      const lista = todas.filter((p) => (!filtro.juego || p.juego === filtro.juego) && (!filtro.jugador || p.jugador === filtro.jugador));
      const juegos = [...new Set(todas.map((p) => p.juego))];
      const jugadores = [...new Set(todas.map((p) => p.jugador))].sort((a, b) => a.localeCompare(b, 'es'));
      const sel = (nombre, ops, val) => `<select data-f="${nombre}"><option value="">${nombre === 'juego' ? 'Todos los juegos' : 'Todos los jugadores'}</option>${ops.map(([k, t]) => `<option value="${esc(k)}" ${k === val ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;

      const n = lista.length;
      const prom = n ? lista.reduce((s, p) => s + p.nota, 0) / n : 0;
      const mejor = n ? Math.max(...lista.map((p) => p.nota)) : 0;
      const aci = lista.reduce((s, p) => s + p.aciertos, 0), tot = lista.reduce((s, p) => s + p.total, 0);
      const seg = lista.reduce((s, p) => s + (p.duracion_s || 0), 0);
      const dist = { Superior: 0, Alto: 0, Básico: 0, Bajo: 0 };
      lista.forEach((p) => dist[desempeno(p.nota).nivel]++);

      // Agregados por tema, competencia, juego y jugador.
      const sumar = (obj, k, a, t) => { const o = (obj[k] = obj[k] || { aciertos: 0, total: 0 }); o.aciertos += a; o.total += t; };
      const porTema = {}, porComp = {}, porJuego = {}, porJugador = {};
      lista.forEach((p) => {
        Object.entries(p.porTema || {}).forEach(([k, x]) => sumar(porTema, k, x.aciertos, x.total));
        Object.entries(p.porCompetencia || {}).forEach(([k, x]) => sumar(porComp, k, x.aciertos, x.total));
        const j = (porJuego[p.juego] = porJuego[p.juego] || { notas: [] }); j.notas.push(p.nota);
        const q = (porJugador[p.jugador] = porJugador[p.jugador] || { notas: [], aciertos: 0, total: 0 });
        q.notas.push(p.nota); q.aciertos += p.aciertos; q.total += p.total;
      });
      const ranking = Object.entries(porJugador).map(([k, x]) => ({ jugador: k, partidas: x.notas.length, prom: x.notas.reduce((a, b) => a + b, 0) / x.notas.length, mejor: Math.max(...x.notas), pct: x.total ? (100 * x.aciertos) / x.total : 0 }))
        .sort((a, b) => b.prom - a.prom || b.mejor - a.mejor).slice(0, 15);
      // Preguntas más falladas.
      const fallos = {};
      lista.forEach((p) => (p.detalle || []).forEach((d) => { const f = (fallos[d.id] = fallos[d.id] || { id: d.id, fallos: 0, intentos: 0 }); f.intentos++; if (!d.acierto) f.fallos++; }));
      const banco = hayBanco() ? BancoPreguntas.PREGUNTAS : [];
      const peores = Object.values(fallos).filter((f) => f.fallos).sort((a, b) => b.fallos - a.fallos || b.fallos / b.intentos - a.fallos / a.intentos).slice(0, 10)
        .map((f) => ({ ...f, p: banco.find((q) => q.id === f.id), w: String(f.id).startsWith('PAL-') ? palabraPorId(f.id) : null }));

      v.cuerpo.innerHTML = `
        <div class="jg-est">
          <div class="jg-est-barra">
            ${sel('juego', juegos.map((j) => [j, nombreJuego(j)]), filtro.juego)}
            ${sel('jugador', jugadores.map((j) => [j, j]), filtro.jugador)}
            <span class="jg-sep"></span>
            <button type="button" class="btn-fantasma" data-a="csv" ${n ? '' : 'disabled'}>📥 Exportar CSV</button>
            <button type="button" class="btn-fantasma jg-btn-peligro-f" data-a="borrar" ${todas.length ? '' : 'disabled'}>🗑️ Borrar todo</button>
          </div>
          ${!n ? `<div class="jg-vacio"><div>📭</div><h3>${todas.length ? 'No hay partidas con este filtro' : 'Aún no hay partidas guardadas'}</h3><p>Juega una ronda de cualquier juego y aquí verás las notas, los temas y las preguntas más falladas.</p></div>` : `
          <div class="jg-kpis">
            <div class="jg-kpi"><small>Partidas</small><b data-k="${n}">0</b></div>
            <div class="jg-kpi"><small>Nota promedio</small><b data-k="${prom}" data-d="1" style="color:${desempeno(prom).color}">0</b><em>${desempeno(prom).nivel}</em></div>
            <div class="jg-kpi"><small>Mejor nota</small><b data-k="${mejor}" data-d="1">0</b></div>
            <div class="jg-kpi"><small>Aciertos</small><b data-k="${tot ? (100 * aci) / tot : 0}" data-s=" %">0</b><em>${aci} de ${tot}</em></div>
            <div class="jg-kpi"><small>Tiempo jugado</small><b>${reloj(seg)}</b></div>
            <div class="jg-kpi jg-kpi-dist">${Object.entries(dist).map(([k, x]) => `<span style="--c:${desempeno({ Superior: 5, Alto: 4.2, Básico: 3.5, Bajo: 1 }[k]).color}"><b>${x}</b> ${k}</span>`).join('')}</div>
          </div>
          <div class="jg-graficas">
            <figure class="jg-graf jg-graf-ancha"><figcaption>📈 Notas en el tiempo</figcaption><div><canvas data-g="tiempo"></canvas></div></figure>
            <figure class="jg-graf"><figcaption>🧭 Aciertos por tema (%)</figcaption><div><canvas data-g="tema"></canvas></div></figure>
            <figure class="jg-graf"><figcaption>🧠 Aciertos por competencia (%)</figcaption><div><canvas data-g="comp"></canvas></div></figure>
            <figure class="jg-graf"><figcaption>🎮 Nota promedio por juego</figcaption><div><canvas data-g="juego"></canvas></div></figure>
            <figure class="jg-graf"><figcaption>🏅 Desempeños</figcaption><div><canvas data-g="dist"></canvas></div></figure>
          </div>
          <div class="jg-est-tablas">
            <section><h3>🏆 Ranking por jugador o grupo</h3>
              <table class="jg-tabla"><thead><tr><th>#</th><th>Jugador</th><th>Partidas</th><th>Promedio</th><th>Mejor</th><th>Aciertos</th></tr></thead>
              <tbody>${ranking.map((r, i) => `<tr><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${esc(r.jugador)}</td><td>${r.partidas}</td><td><b style="color:${desempeno(r.prom).color}">${coma(r.prom)}</b></td><td>${coma(r.mejor)}</td><td>${coma(r.pct, 0)} %</td></tr>`).join('')}</tbody></table></section>
            <section><h3>🎯 Preguntas más falladas</h3>
              ${peores.length ? `<ol class="jg-falladas">${peores.map((f) => `<li><details><summary><span class="jg-chip-mini" style="--c:${temaInfo(f.p?.tema || f.w?.tema).color}">${temaInfo(f.p?.tema || f.w?.tema).icono}</span> ${f.p ? esc(f.p.enunciado) : f.w ? `🔤 Palabra: <b>${esc(f.w.palabra)}</b>` : `<code>${esc(f.id)}</code>`} <em>${f.fallos} de ${f.intentos} fallaron</em></summary>
                ${f.p ? `<p>✅ <b>Respuesta correcta:</b> ${esc(f.p.opciones[f.p.correcta])}</p>${f.p.explicacion ? `<p>📘 ${esc(f.p.explicacion)}</p>` : ''}` : f.w ? `<p>💡 <b>Pista:</b> ${esc(f.w.pista || '')}</p>${f.w.dato ? `<p>🔎 ${esc(f.w.dato)}</p>` : ''}` : '<p>Elemento de un juego sin pregunta del banco (reto arcade).</p>'}</details></li>`).join('')}</ol>` : '<p class="nota">¡Ninguna fallada todavía!</p>'}</section>
          </div>
          <section class="jg-ultimas"><h3>🕒 Últimas partidas</h3>
            <table class="jg-tabla"><thead><tr><th>Fecha</th><th>Juego</th><th>Jugador</th><th>Aciertos</th><th>Nota</th><th>Desempeño</th></tr></thead>
            <tbody>${lista.slice(-20).reverse().map((p) => `<tr><td>${new Date(p.fecha).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${iconoJuego(p.juego)} ${esc(nombreJuego(p.juego))}</td><td>${esc(p.jugador)}</td><td>${p.aciertos}/${p.total}</td><td><b>${coma(p.nota)}</b></td><td><span class="jg-des" style="--c:${desempeno(p.nota).color}">${desempeno(p.nota).nivel}</span></td></tr>`).join('')}</tbody></table></section>`}
        </div>`;

      tex(v.cuerpo.querySelector('.jg-falladas'));
      v.cuerpo.querySelectorAll('select[data-f]').forEach((s) => (s.onchange = () => { filtro[s.dataset.f] = s.value; pintar(); }));
      v.cuerpo.querySelector('[data-a="csv"]').onclick = () => exportarCSV(lista, nombreJuego);
      v.cuerpo.querySelector('[data-a="borrar"]').onclick = async () => {
        const ok = await confirmar({ icono: '🗑️', titulo: '¿Borrar todas las estadísticas?', texto: `Se eliminarán las <b>${todas.length}</b> partidas guardadas en este navegador. Esta acción no se puede deshacer.`, si: 'Sí, borrar todo', no: 'Cancelar', peligro: true });
        if (!ok) return;
        try { localStorage.removeItem(CLAVE_DATOS); } catch { /* sin almacenamiento */ }
        filtro.juego = filtro.jugador = '';
        toast('🗑️ Estadísticas borradas'); pintar(); pintarGalerias();
      };
      v.cuerpo.querySelectorAll('[data-k]').forEach((b) => contar(b, Number(b.dataset.k), { dec: Number(b.dataset.d || 0), sufijo: b.dataset.s || '' }));
      if (!n) return;

      const g = (k) => v.cuerpo.querySelector(`[data-g="${k}"]`);
      const pct = (x) => (x.total ? Math.round((1000 * x.aciertos) / x.total) / 10 : 0);
      const ultimas = lista.slice(-40);
      corrida.grafica(g('tiempo'), { type: 'line', data: { labels: ultimas.map((p) => new Date(p.fecha).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })),
        datasets: [{ label: 'Nota', data: ultimas.map((p) => p.nota), borderColor: '#2dd4bf', backgroundColor: 'rgba(45,212,191,.18)', fill: true, tension: 0.35, pointRadius: 4, pointBackgroundColor: ultimas.map((p) => desempeno(p.nota).color) },
          { label: 'Básico (3,0)', data: ultimas.map(() => 3), borderColor: 'rgba(251,191,36,.6)', borderDash: [6, 6], pointRadius: 0 }] },
        options: { scales: { y: { min: 0, max: 5 }, x: {} }, plugins: { tooltip: { callbacks: { title: (it) => { const p = ultimas[it[0].dataIndex]; return `${p.jugador} · ${nombreJuego(p.juego)}`; } } } } } });
      const temasK = Object.keys(porTema);
      corrida.grafica(g('tema'), { type: 'bar', data: { labels: temasK.map((k) => `${temaInfo(k).icono} ${temaInfo(k).nombre}`), datasets: [{ label: '% aciertos', data: temasK.map((k) => pct(porTema[k])), backgroundColor: temasK.map((k) => temaInfo(k).color), borderRadius: 8 }] },
        options: { indexAxis: 'y', scales: { x: { min: 0, max: 100 }, y: {} }, plugins: { legend: { display: false } } } });
      const compK = ['uso', 'explicacion', 'indagacion'].filter((k) => porComp[k]);
      corrida.grafica(g('comp'), { type: 'radar', data: { labels: compK.map((k) => COMP_CORTA[k]), datasets: [{ label: '% aciertos', data: compK.map((k) => pct(porComp[k])), borderColor: '#a78bfa', backgroundColor: 'rgba(167,139,250,.25)', pointBackgroundColor: '#a78bfa' }] },
        options: { scales: { r: { min: 0, max: 100, angleLines: { color: 'rgba(148,163,184,.2)' }, grid: { color: 'rgba(148,163,184,.2)' }, pointLabels: { color: '#cbd5e1', font: { size: 13 } }, ticks: { display: false } } }, plugins: { legend: { display: false } } } });
      const juegosK = Object.keys(porJuego);
      corrida.grafica(g('juego'), { type: 'bar', data: { labels: juegosK.map((k) => `${iconoJuego(k)} ${nombreJuego(k)}`), datasets: [{ label: 'Nota promedio', data: juegosK.map((k) => Math.round((10 * porJuego[k].notas.reduce((a, b) => a + b, 0)) / porJuego[k].notas.length) / 10), backgroundColor: juegosK.map((k) => registro.find((d) => d.id === k)?.color || '#64748b'), borderRadius: 8 }] },
        options: { scales: { y: { min: 0, max: 5 }, x: {} }, plugins: { legend: { display: false } } } });
      corrida.grafica(g('dist'), { type: 'doughnut', data: { labels: Object.keys(dist), datasets: [{ data: Object.values(dist), backgroundColor: ['#22c55e', '#2dd4bf', '#fbbf24', '#f87171'], borderColor: '#0b1620', borderWidth: 3 }] },
        options: { cutout: '62%', plugins: { legend: { position: 'right' } } } });
    }
    pintar();
  }

  function exportarCSV(lista, nombreJuego) {
    const cab = ['fecha', 'juego', 'jugador', 'aciertos', 'total', 'nota', 'desempeno', 'puntaje', 'duracion_s', 'por_tema', 'por_competencia'];
    const filas = lista.map((p) => [
      new Date(p.fecha).toLocaleString('es-CO'), nombreJuego(p.juego), p.jugador, p.aciertos, p.total, coma(p.nota), desempeno(p.nota).nivel, p.puntaje, p.duracion_s,
      Object.entries(p.porTema || {}).map(([k, x]) => `${temaInfo(k).nombre} ${x.aciertos}/${x.total}`).join(' | '),
      Object.entries(p.porCompetencia || {}).map(([k, x]) => `${COMP_CORTA[k] || k} ${x.aciertos}/${x.total}`).join(' | '),
    ]);
    const csv = '\ufeff' + [cab, ...filas].map((f) => f.map(celdaCSV).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `estadisticas_juegos_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('📥 CSV exportado');
  }

  /* ==========================================================================
     15. JUEGO: 📝 EXAMEN TIPO ICFES (Saber 11 · Ciencias Naturales)
     ========================================================================== */
  const JUEGO_EXAMEN = {
    id: 'examen', nombre: 'Examen tipo ICFES', icono: '📝', color: '#60a5fa', etiqueta: 'Saber 11',
    descripcion: 'Cuadernillo de Ciencias Naturales con hoja de respuestas, reloj, marcas de revisión, informe por competencias y nota de 0,0 a 5,0.',
    config: { cantidad: true, nivel: true, temas: true, tiempo: 'total' },
    ayuda: `<p>Simula la prueba <b>Saber 11 de Ciencias Naturales</b> con situaciones de Cartago y el Eje Cafetero. Cada pregunta trae un <b>contexto</b>, un <b>enunciado</b> y cuatro opciones (A–D); solo una es correcta.</p>
      <ul><li>Responde en el cuadernillo o rellenando la burbuja en la <b>hoja de respuestas</b>.</li>
      <li>🚩 <b>Marca para revisar</b> las preguntas dudosas; el <b>navegador</b> muestra cuáles faltan.</li>
      <li>Al <b>entregar</b> se avisa cuántas faltan. Si se acaba el tiempo, el examen se entrega solo.</li>
      <li>Nota = 5 × aciertos ÷ total (un decimal). Desempeño: Superior 4,6–5,0 · Alto 4,0–4,5 · Básico 3,0–3,9 · Bajo &lt; 3,0.</li>
      <li>Las competencias son las del ICFES: <b>uso comprensivo del conocimiento</b>, <b>explicación de fenómenos</b> e <b>indagación</b>.</li></ul>
      <p>Atajos: <kbd>A</kbd>–<kbd>D</kbd> responder · <kbd>←</kbd> <kbd>→</kbd> navegar · <kbd>M</kbd> marcar.</p>`,
    iniciar(area, cfg, api) {
      const preg = api.preguntas(cfg);
      const n = preg.length;
      const resp = Array(n).fill(null);
      const marcadas = new Set();
      const limite = (Number(cfg.tiempoTotal) || 0) * 60;
      let actual = 0, t0 = 0, entregado = false;

      // ---------- Portada con instrucciones ----------
      area.innerHTML = `
        <div class="jg-ex-portada">
          <div class="jg-ex-cuadernillo-tapa">
            <small>Prueba de práctica · Ciencias Naturales</small>
            <h2>📝 Cuadernillo Saber 11</h2>
            <p class="jg-ex-jugador">👤 ${esc(cfg.jugador)}</p>
            <div class="jg-ex-datos">
              <span><b>${n}</b> preguntas</span>
              <span><b>${limite ? cfg.tiempoTotal + ' min' : '∞'}</b> tiempo</span>
              <span><b>${NIVELES[cfg.nivel]}</b> nivel</span>
              <span><b>${cfg.temas.length}</b> temas</span>
            </div>
            <ol class="jg-ex-inst">
              <li>Lee el contexto con calma: casi siempre trae la clave.</li>
              <li>Elige una sola opción por pregunta (A, B, C o D).</li>
              <li>Marca 🚩 las dudosas y vuelve a ellas al final.</li>
              <li>No hay penalización por responder: ¡no dejes preguntas en blanco!</li>
            </ol>
            <button type="button" class="btn jg-btn-grande" data-a="comenzar">▶ Comenzar el examen</button>
          </div>
        </div>`;
      area.querySelector('[data-a="comenzar"]').onclick = comenzar;
      api.teclado((e) => { if (!t0 && e.key === 'Enter') { comenzar(); return true; } return t0 ? teclaExamen(e) : false; });

      function comenzar() {
        if (t0 || !n) return;
        t0 = Date.now();
        api.sonido('punto');
        area.innerHTML = `
          <div class="jg-ex">
            <section class="jg-ex-hoja" aria-live="polite"></section>
            <aside class="jg-ex-lado">
              <div class="jg-ex-reloj"><small>${limite ? 'Tiempo restante' : 'Tiempo'}</small><b>0:00</b><div class="jg-ex-barra"><i></i></div></div>
              <div class="jg-ex-prog"><b>0</b> de ${n} respondidas · <span class="jg-ex-marc">0</span> 🚩</div>
              <details class="jg-ex-nav-det" ${typeof matchMedia === 'function' && matchMedia('(max-width: 860px)').matches ? '' : 'open'}><summary>🧭 Navegador de preguntas</summary>
                <div class="jg-ex-nav">${preg.map((_, i) => `<button type="button" data-ir="${i}" aria-label="Ir a la pregunta ${i + 1}">${i + 1}</button>`).join('')}</div>
                <div class="jg-ex-ley"><span class="r">Respondida</span><span class="m">Revisar</span><span class="s">Sin responder</span></div>
              </details>
              <details class="jg-ex-hr-det"><summary>🫧 Hoja de respuestas</summary>
                <div class="jg-ex-hr">${preg.map((_, i) => `<div class="jg-ex-hr-fila" data-f="${i}"><span>${i + 1}</span>${LETRAS.map((l, k) => `<button type="button" data-q="${i}" data-k="${k}" aria-label="Pregunta ${i + 1}, opción ${l}">${l}</button>`).join('')}</div>`).join('')}</div>
              </details>
              <button type="button" class="btn jg-btn-grande jg-ex-entregar" data-a="entregar">📤 Entregar examen</button>
            </aside>
          </div>`;
        area.querySelector('.jg-ex-nav').onclick = (e) => { const b = e.target.closest('[data-ir]'); if (b) ir(Number(b.dataset.ir)); };
        area.querySelector('.jg-ex-hr').onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) { responder(Number(b.dataset.q), Number(b.dataset.k)); ir(Number(b.dataset.q)); } };
        area.querySelector('[data-a="entregar"]').onclick = () => entregar(false);
        api.despues(0, tic);
        pintarPregunta();
        pintarEstado();
      }

      function tic() {
        if (entregado) return;
        const usado = (Date.now() - t0) / 1000;
        const el = area.querySelector('.jg-ex-reloj');
        if (!el) return;
        if (limite) {
          const rest = limite - usado;
          el.querySelector('b').textContent = reloj(rest);
          el.querySelector('i').style.width = `${limitar(100 * (1 - usado / limite), 0, 100)}%`;
          el.classList.toggle('jg-urgente', rest <= 60);
          const s = Math.ceil(rest);
          if (s === 300 || s === 60) { api.toast(`⏰ Quedan ${s / 60} minuto(s)`); api.sonido('alarma'); }
          if (s <= 5 && s > 0) api.sonido('cuenta', { s });
          if (rest <= 0) { api.toast('⏰ ¡Se acabó el tiempo! El examen se entregó automáticamente.'); entregar(true); return; }
        } else {
          el.querySelector('b').textContent = reloj(usado);
          el.querySelector('i').style.width = `${(100 * resp.filter((r) => r != null).length) / n}%`;
        }
        api.despues(1000 - ((Date.now() - t0) % 1000), tic);
      }

      function pintarPregunta() {
        const p = preg[actual], t = temaInfo(p.tema);
        const hoja = area.querySelector('.jg-ex-hoja');
        hoja.style.setProperty('--tema', t.color);
        hoja.innerHTML = `
          <header class="jg-ex-cab">
            <span class="jg-ex-num">Pregunta <b>${actual + 1}</b> de ${n}</span>
            <span class="jg-chip-tema">${t.icono} ${esc(t.nombre)}</span>
            <span class="jg-preg-comp">${esc(COMPETENCIAS[p.competencia] || '')}</span>
            <button type="button" class="jg-ex-marcar ${marcadas.has(actual) ? 'activo' : ''}" data-a="marcar" aria-pressed="${marcadas.has(actual)}">🚩 ${marcadas.has(actual) ? 'Marcada' : 'Marcar para revisar'}</button>
          </header>
          <div class="jg-ex-contenido jg-anim-entrar">
            ${p.contexto ? `<div class="jg-preg-contexto">${p.contexto}</div>` : ''}
            <p class="jg-ex-enunciado">${esc(p.enunciado)}</p>
            <div class="jg-ex-ops" role="radiogroup" aria-label="Opciones de respuesta">
              ${p.opciones.map((o, k) => `<button type="button" role="radio" aria-checked="${resp[actual] === k}" class="jg-ex-op ${resp[actual] === k ? 'activo' : ''}" data-k="${k}"><span class="jg-burbuja">${LETRAS[k]}</span><span>${esc(o)}</span></button>`).join('')}
            </div>
          </div>
          <footer class="jg-ex-pie">
            <button type="button" class="btn-fantasma" data-a="ant" ${actual === 0 ? 'disabled' : ''}>◀ Anterior</button>
            <span class="jg-ex-pista">${resp[actual] == null ? 'Sin responder' : `Respuesta: <b>${LETRAS[resp[actual]]}</b>`}</span>
            <button type="button" class="btn" data-a="sig">${actual === n - 1 ? 'Revisar y entregar 📤' : 'Siguiente ▶'}</button>
          </footer>`;
        tex(hoja);
        hoja.querySelectorAll('.jg-ex-op').forEach((b) => (b.onclick = () => responder(actual, Number(b.dataset.k))));
        hoja.querySelector('[data-a="marcar"]').onclick = () => marcar();
        hoja.querySelector('[data-a="ant"]').onclick = () => ir(actual - 1);
        hoja.querySelector('[data-a="sig"]').onclick = () => (actual === n - 1 ? entregar(false) : ir(actual + 1));
      }
      function pintarEstado() {
        area.querySelectorAll('.jg-ex-nav button').forEach((b, i) => { b.className = `${resp[i] != null ? 'r' : 's'} ${marcadas.has(i) ? 'm' : ''} ${i === actual ? 'actual' : ''}`; });
        area.querySelectorAll('.jg-ex-hr-fila').forEach((f, i) => {
          f.classList.toggle('actual', i === actual);
          f.querySelectorAll('button').forEach((b, k) => b.classList.toggle('activo', resp[i] === k));
        });
        const r = resp.filter((x) => x != null).length;
        area.querySelector('.jg-ex-prog b').textContent = r;
        area.querySelector('.jg-ex-marc').textContent = marcadas.size;
        api.subtitulo(`${cfg.jugador} · ${r}/${n} respondidas`);
      }
      function responder(i, k) {
        if (entregado) return;
        resp[i] = resp[i] === k ? null : k;   // tocar otra vez la misma opción la borra
        api.sonido(resp[i] == null ? 'clic' : 'seleccion');
        if (i === actual) {                   // actualización en el sitio: sin repetir animaciones ni KaTeX
          const hoja = area.querySelector('.jg-ex-hoja');
          hoja.querySelectorAll('.jg-ex-op').forEach((b, j) => { b.classList.toggle('activo', resp[i] === j); b.setAttribute('aria-checked', String(resp[i] === j)); });
          hoja.querySelector('.jg-ex-pista').innerHTML = resp[i] == null ? 'Sin responder' : `Respuesta: <b>${LETRAS[resp[i]]}</b>`;
          if (document.activeElement?.classList.contains('jg-ex-op')) document.activeElement.blur();
        }
        pintarEstado();
      }
      function marcar() {
        marcadas.has(actual) ? marcadas.delete(actual) : marcadas.add(actual);
        const b = area.querySelector('[data-a="marcar"]'), m = marcadas.has(actual);
        b.classList.toggle('activo', m); b.setAttribute('aria-pressed', String(m)); b.textContent = `🚩 ${m ? 'Marcada' : 'Marcar para revisar'}`;
        api.sonido('punto'); pintarEstado();
      }
      function ir(i) {
        if (i < 0 || i >= n || entregado) return;
        actual = i; pintarPregunta(); pintarEstado();
        area.querySelector('.jg-ex-hoja').scrollTop = 0;
      }
      function teclaExamen(e) {
        if (entregado) return false;
        const k = e.key, idx = '1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : 'abcd'.indexOf(k.toLowerCase());
        if (k.length === 1 && idx >= 0) { responder(actual, idx); return true; }
        if (k === 'ArrowRight' || k === 'Enter') { if (actual < n - 1) ir(actual + 1); else api.toast('Es la última pregunta: usa 📤 Entregar examen cuando estés listo.'); return true; }
        if (k === 'ArrowLeft') { ir(actual - 1); return true; }
        if (k.toLowerCase() === 'm') { marcar(); return true; }
        return false;
      }

      async function entregar(forzado) {
        if (entregado) return;
        if (!forzado) {
          const faltan = resp.filter((x) => x == null).length;
          const ok = await confirmar({ icono: '📤', titulo: '¿Entregar el examen?',
            texto: faltan ? `Te ${faltan === 1 ? 'falta <b>1</b> pregunta' : `faltan <b>${faltan}</b> preguntas`} sin responder${marcadas.size ? ` y tienes <b>${marcadas.size}</b> marcada(s) para revisar` : ''}. Las preguntas en blanco cuentan como incorrectas.`
              : `Respondiste todas las preguntas${marcadas.size ? `, pero tienes <b>${marcadas.size}</b> marcada(s) para revisar` : ''}. ¿Listo para ver tu resultado?`,
            si: 'Sí, entregar', no: 'Seguir revisando' });
          if (!ok || !api.vigente() || entregado) return;
        }
        entregado = true;
        if (forzado) cerrarModales();   // cierra una confirmación que hubiera quedado abierta
        const dur = Math.round((Date.now() - t0) / 1000);
        const lista = preg.map((p, i) => ({ pregunta: p, acierto: resp[i] === p.correcta }));
        const r = resumir(lista);
        const fin = api.terminar({ juego: 'examen', jugador: cfg.jugador, aciertos: r.aciertos, total: n, puntaje: n ? Math.round((100 * r.aciertos) / n) : 0,
          duracion_s: dur, porTema: r.porTema, porCompetencia: r.porCompetencia, detalle: preg.map((p, i) => ({ id: p.id, acierto: lista[i].acierto })),
          extra: { 'Sin responder': resp.filter((x) => x == null).length }, retrasoDiploma: 2400 });
        informe(r, dur, fin?.partida);
      }

      // ---------- Informe de resultados ----------
      function informe(r, dur, partida) {
        const nota = calcularNota(r.aciertos, n), des = desempeno(nota);
        const blancos = resp.filter((x) => x == null).length;
        area.innerHTML = `
          <div class="jg-ex-res">
            <div class="jg-res-hero" style="--c:${des.color}">
              <div class="jg-res-nota"><small>Nota</small><b data-n>0,0</b><span>sobre 5,0</span></div>
              <div class="jg-res-info">
                <span class="jg-des jg-des-grande" style="--c:${des.color}">${des.emoji} Desempeño ${des.nivel}</span>
                <div class="jg-res-kpis">
                  <span><b>${r.aciertos}</b>/${n} aciertos</span><span><b>${n ? Math.round((100 * r.aciertos) / n) : 0}</b> puntaje (0–100)</span>
                  <span><b>${reloj(dur)}</b> tiempo</span><span><b>${blancos}</b> en blanco</span>
                </div>
                <p>${esc(fraseMotivadora(des.nivel))}</p>
                <div class="jg-res-btns">
                  <button type="button" class="btn" data-a="diploma">🎓 Ver diploma</button>
                  <button type="button" class="btn-fantasma" data-a="otra">🔁 Nuevo examen</button>
                  <button type="button" class="btn-fantasma" data-a="config">⚙️ Cambiar configuración</button>
                </div>
              </div>
            </div>
            <div class="jg-graficas">
              <figure class="jg-graf"><figcaption>🧭 Aciertos por tema (%)</figcaption><div><canvas data-g="tema"></canvas></div></figure>
              <figure class="jg-graf"><figcaption>🧠 Aciertos por competencia (%)</figcaption><div><canvas data-g="comp"></canvas></div></figure>
              <figure class="jg-graf"><figcaption>🎯 Resultado</figcaption><div><canvas data-g="dona"></canvas></div></figure>
            </div>
            <h3 class="jg-res-tit">🔎 Revisión pregunta por pregunta <small>(toca cada una para desplegarla)</small></h3>
            <div class="jg-revision">${preg.map((p, i) => {
              const ok = resp[i] === p.correcta, t = temaInfo(p.tema);
              return `<details class="jg-rev ${ok ? 'bien' : 'mal'}" ${!ok && i < 3 ? 'open' : ''}>
                <summary><span class="jg-rev-n">${i + 1}</span><span class="jg-rev-ico">${ok ? '✅' : resp[i] == null ? '⚪' : '❌'}</span>
                  <span class="jg-chip-mini" style="--c:${t.color}">${t.icono}</span><span class="jg-rev-txt">${esc(p.enunciado)}</span></summary>
                <div class="jg-rev-cuerpo">
                  ${p.contexto ? `<div class="jg-preg-contexto">${p.contexto}</div>` : ''}
                  <ul class="jg-rev-ops">${p.opciones.map((o, k) => `<li class="${k === p.correcta ? 'ok' : k === resp[i] ? 'no' : ''}"><b>${LETRAS[k]}</b> ${esc(o)} ${k === p.correcta ? '<em>✔ correcta</em>' : k === resp[i] ? '<em>✖ tu respuesta</em>' : ''}</li>`).join('')}</ul>
                  ${resp[i] == null ? '<p class="jg-rev-blanco">Dejaste esta pregunta en blanco.</p>' : ''}
                  ${p.explicacion ? `<p class="jg-rev-exp">📘 ${esc(p.explicacion)}</p>` : ''}
                  <small>${esc(COMPETENCIAS[p.competencia] || '')} · Nivel ${NIVELES[p.nivel] || ''} · ${esc(p.id || '')}</small>
                </div></details>`;
            }).join('')}</div>
          </div>`;
        tex(area.querySelector('.jg-revision'));
        contar(area.querySelector('[data-n]'), nota, { dec: 1, ms: 1600 });
        area.querySelector('[data-a="diploma"]').onclick = () => partida && mostrarDiploma(partida, JUEGO_EXAMEN, cfg);
        area.querySelector('[data-a="otra"]').onclick = () => iniciar(JUEGO_EXAMEN, cfg);
        area.querySelector('[data-a="config"]').onclick = () => pantallaConfig(JUEGO_EXAMEN);
        const pct = (x) => (x.total ? Math.round((1000 * x.aciertos) / x.total) / 10 : 0);
        const tk = Object.keys(r.porTema), ck = ['uso', 'explicacion', 'indagacion'].filter((k) => r.porCompetencia[k]);
        api.grafica(area.querySelector('[data-g="tema"]'), { type: 'bar', data: { labels: tk.map((k) => `${temaInfo(k).icono} ${temaInfo(k).nombre}`),
          datasets: [{ label: '% aciertos', data: tk.map((k) => pct(r.porTema[k])), backgroundColor: tk.map((k) => temaInfo(k).color), borderRadius: 8 }] },
          options: { indexAxis: 'y', scales: { x: { min: 0, max: 100 }, y: {} }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.raw} % (${r.porTema[tk[c.dataIndex]].aciertos}/${r.porTema[tk[c.dataIndex]].total})` } } } } });
        api.grafica(area.querySelector('[data-g="comp"]'), { type: 'bar', data: { labels: ck.map((k) => COMP_CORTA[k]),
          datasets: [{ label: '% aciertos', data: ck.map((k) => pct(r.porCompetencia[k])), backgroundColor: ['#2dd4bf', '#a78bfa', '#fbbf24'], borderRadius: 8 }] },
          options: { scales: { y: { min: 0, max: 100 }, x: {} }, plugins: { legend: { display: false } } } });
        api.grafica(area.querySelector('[data-g="dona"]'), { type: 'doughnut', data: { labels: ['Correctas', 'Incorrectas', 'En blanco'],
          datasets: [{ data: [r.aciertos, n - r.aciertos - blancos, blancos], backgroundColor: ['#22c55e', '#f87171', '#64748b'], borderColor: '#0b1620', borderWidth: 3 }] },
          options: { cutout: '60%', plugins: { legend: { position: 'bottom' } } } });
      }

      return { detener() { entregado = true; } };
    },
  };

  /* ==========================================================================
     16. JUEGO: 🎡 RULETA DEL SABER (canvas con física de giro)
     ========================================================================== */
  const JUEGO_RULETA = {
    id: 'ruleta', nombre: 'Ruleta del saber', icono: '🎡', color: '#f472b6', etiqueta: 'Por equipos',
    descripcion: 'Gira la ruleta, el tema que caiga es tu reto. Rachas con multiplicador, comodines y sectores sorpresa para 1 a 4 equipos.',
    config: { cantidad: true, nivel: true, temas: true, tiempo: true, equipos: true,
      opciones: [{ id: 'especiales', etiqueta: '🎁 Sectores sorpresa: <b>×2</b>, <b>comodín</b> y <b>pierde turno</b>', valor: true }] },
    ayuda: `<p>Cada equipo, en su turno, <b>gira la ruleta</b> (botón, <kbd>Espacio</kbd> o <kbd>Enter</kbd>). El sector donde se detiene el puntero decide el <b>tema</b> de la pregunta.</p>
      <ul><li>Puntos por nivel: básico 100, medio 200, avanzado 300.</li>
      <li>🔥 <b>Rachas</b>: 3 aciertos seguidos ×1,5 · 5 o más ×2.</li>
      <li>Comodines por equipo: ✂️ <b>50/50</b> (quita dos incorrectas) y 💡 <b>pista</b> (descarta una).</li>
      <li>Sectores sorpresa: <b>✖2</b> duplica la siguiente pregunta, <b>🃏 comodín</b> regala uno extra y <b>⏭️ pierde turno</b> pasa al siguiente equipo.</li>
      <li>Gana el equipo con más puntos cuando se acaban las preguntas. La nota del diploma es la del grupo completo (aciertos ÷ preguntas jugadas).</li></ul>`,
    iniciar(area, cfg, api) {
      const pool = api.preguntas(cfg);
      const N = pool.length;
      const usadas = new Set();
      const resp = [];
      const equipos = (cfg.equipos.length ? cfg.equipos : [cfg.jugador]).map((nombre, i) => ({
        ...EQUIPOS_BASE[i], nombre, puntos: 0, aciertos: 0, total: 0, racha: 0, mejorRacha: 0, c5050: 1, cPista: 1, doble: false }));
      let turno = 0, girando = false, ocupado = false, terminado = false;
      const reducido = movimientoReducido();

      // Sectores: un tema por sector (repetidos hasta tener ≥ 6) + sorpresas moderadas.
      const temasPool = cfg.temas.filter((t) => pool.some((p) => p.tema === t));
      let sectores = [];
      while (sectores.length < 6 && temasPool.length) sectores = sectores.concat(temasPool.map((t) => ({ tipo: 'tema', tema: t })));
      if (cfg.especiales && sectores.length) {
        const extra = [{ tipo: 'doble' }, { tipo: 'comodin' }];
        if (equipos.length > 1) extra.push({ tipo: 'pierde' });
        const base = sectores.length;
        extra.forEach((s, i) => sectores.splice(Math.round(((i + 1) * base) / (extra.length + 1)) + i, 0, s));
      }
      const S = Math.max(1, sectores.length), paso = (2 * Math.PI) / S;
      const ESTILO = {
        doble: { color: '#fbbf24', icono: '✖2', nombre: 'Doble' },
        comodin: { color: '#22c55e', icono: '🃏', nombre: 'Comodín' },
        pierde: { color: '#475569', icono: '⏭️', nombre: 'Pierde turno' },
      };
      const estiloSector = (s) => (s.tipo === 'tema' ? { color: temaInfo(s.tema).color, icono: temaInfo(s.tema).icono, nombre: temaInfo(s.tema).nombre } : ESTILO[s.tipo]);

      area.innerHTML = `
        <div class="jg-ru">
          <div class="jg-ru-rueda"><canvas aria-label="Ruleta de temas" role="img"></canvas><div class="jg-ru-cartel" hidden></div></div>
          <aside class="jg-ru-lado">
            <div class="jg-ru-turno"><small>Turno de</small><b></b></div>
            <div class="jg-ru-prog"><span>Pregunta <b>0</b> de ${N}</span><div class="jg-ex-barra"><i></i></div></div>
            <div class="jg-marcador"></div>
            <button type="button" class="btn jg-btn-grande jg-ru-girar" data-a="girar">🎡 ¡Girar! <kbd>Espacio</kbd></button>
            <button type="button" class="btn-fantasma jg-ru-fin" data-a="fin">🏁 Terminar ahora</button>
            <ol class="jg-ru-log" aria-label="Últimas jugadas"></ol>
          </aside>
        </div>`;
      const cv = area.querySelector('canvas'), g = cv.getContext('2d');
      const cartel = area.querySelector('.jg-ru-cartel');
      const btnGirar = area.querySelector('[data-a="girar"]');
      let tam = 400, dpr = 1;
      const medir = () => {
        const r = cv.parentElement.getBoundingClientRect();
        tam = Math.max(240, Math.min(r.width, r.height || r.width) - 8);
        dpr = Math.min(2, devicePixelRatio || 1);
        cv.width = tam * dpr; cv.height = tam * dpr; cv.style.width = cv.style.height = `${tam}px`;
      };
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
      ro ? ro.observe(cv.parentElement) : medir();

      // ---------- Física del giro ----------
      let theta = Math.random() * Math.PI * 2, omega = 0, sectorPuntero = -1, aleta = 0, rebote = null;
      const angPuntero = (th) => ((-Math.PI / 2 - th) % (2 * Math.PI) + 4 * Math.PI) % (2 * Math.PI);
      const indiceEn = (th) => Math.floor(angPuntero(th) / paso) % S;
      let alTerminar = null;

      function dibujar(t) {
        const R = tam / 2, c = R;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, tam, tam);
        const rr = R - 26;
        // Aro exterior dorado con luces de feria.
        const aro = g.createRadialGradient(c, c, rr, c, c, R - 4);
        aro.addColorStop(0, '#3b2a0a'); aro.addColorStop(0.5, '#e0b44a'); aro.addColorStop(1, '#5b4210');
        g.beginPath(); g.arc(c, c, R - 4, 0, 7); g.fillStyle = aro; g.fill();
        const nLuces = 24;
        for (let i = 0; i < nLuces; i++) {
          const a = (i / nLuces) * Math.PI * 2, on = girando ? (Math.floor(t / 90) + i) % 2 === 0 : (Math.floor(t / 600) + i) % 3 !== 0;
          g.beginPath(); g.arc(c + (R - 15) * Math.cos(a), c + (R - 15) * Math.sin(a), 4.2, 0, 7);
          g.fillStyle = on ? '#fff7d6' : '#7a5c1a';
          g.shadowColor = '#fde68a'; g.shadowBlur = on ? 12 : 0; g.fill(); g.shadowBlur = 0;
        }
        // Sectores con degradado radial, ícono y nombre a lo largo del radio.
        sectores.forEach((s, i) => {
          const a0 = theta + i * paso, a1 = a0 + paso, st = estiloSector(s);
          const gr = g.createRadialGradient(c, c, rr * 0.15, c, c, rr);
          gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.2, st.color); gr.addColorStop(1, sombrear(st.color, -0.4));
          g.beginPath(); g.moveTo(c, c); g.arc(c, c, rr, a0, a1); g.closePath();
          g.fillStyle = gr; g.fill();
          if (!girando && i === indiceEn(theta) && sectorPuntero >= 0) { g.fillStyle = `rgba(255,255,255,${0.12 + 0.1 * Math.sin(t / 200)})`; g.fill(); }
          g.strokeStyle = 'rgba(255,240,200,.85)'; g.lineWidth = 2; g.stroke();
          g.save(); g.translate(c, c); g.rotate(a0 + paso / 2);
          g.textAlign = 'right'; g.textBaseline = 'middle';
          // Tamaños limitados por el ancho del sector: los rótulos nunca se montan entre sí.
          const fsIco = Math.min(rr * 0.13, paso * rr * 0.85 * 0.7);
          g.font = `${fsIco}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
          g.fillStyle = '#fff';
          g.fillText(st.icono, rr - 8, 0);
          const rTxt = rr - fsIco - 16, largoMax = rTxt - rr * 0.24;   // del borde del ícono hasta el centro decorado
          let fs = Math.min(rr * 0.066, paso * rTxt * 0.55);
          let txt = st.nombre;
          g.font = `800 ${fs}px Inter, system-ui, sans-serif`;
          while (fs > 9 && g.measureText(txt).width > largoMax) { fs -= 0.5; g.font = `800 ${fs}px Inter, system-ui, sans-serif`; }
          while (txt.length > 3 && g.measureText(txt).width > largoMax) { txt = txt.slice(0, -2) + '…'; }
          if (fs >= 9 && g.measureText(txt).width <= largoMax) {
            g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = 4;
            g.fillText(txt, rTxt, 0); g.shadowBlur = 0;
          }
          g.restore();
        });
        // Clavijas del borde.
        sectores.forEach((_, i) => {
          const a = theta + i * paso;
          g.beginPath(); g.arc(c + (rr - 3) * Math.cos(a), c + (rr - 3) * Math.sin(a), 3.5, 0, 7); g.fillStyle = '#fef3c7'; g.fill();
        });
        // Centro.
        const cen = g.createRadialGradient(c - 8, c - 8, 2, c, c, rr * 0.2);
        cen.addColorStop(0, '#ffffff'); cen.addColorStop(0.4, '#2dd4bf'); cen.addColorStop(1, '#4c1d95');
        g.beginPath(); g.arc(c, c, rr * 0.18, 0, 7); g.fillStyle = cen; g.fill();
        g.lineWidth = 4; g.strokeStyle = '#e0b44a'; g.stroke();
        g.fillStyle = '#fff'; g.font = `900 ${rr * 0.085}px Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('360', c, c);
        // Puntero (arriba) con «aleta» que salta en cada clavija.
        g.save(); g.translate(c, 10); g.rotate(aleta);
        g.beginPath(); g.moveTo(-16, -4); g.lineTo(16, -4); g.lineTo(0, 34); g.closePath();
        const pg = g.createLinearGradient(-16, 0, 16, 0); pg.addColorStop(0, '#fb7185'); pg.addColorStop(1, '#be123c');
        g.fillStyle = pg; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.fill(); g.shadowBlur = 0;
        g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
        g.beginPath(); g.arc(0, 2, 5, 0, 7); g.fillStyle = '#fff'; g.fill();
        g.restore();
      }

      api.bucle((t, dtTotal) => {
        // Física por subpasos de ≤ 20 ms: la ruleta gira en tiempo real aunque el
        // equipo dibuje pocos cuadros por segundo (computadores lentos del aula).
        for (let resto = dtTotal; resto > 1e-6 && girando; resto -= 0.02) pasoFisica(Math.min(0.02, resto));
        aleta *= Math.pow(0.0005, dtTotal);
        dibujar(t);
      });

      function pasoFisica(dt) {
        if (girando) {
          if (omega > 0) {
            omega -= (0.6 + 0.45 * omega) * dt;     // fricción: seca (constante) + viscosa (∝ ω) → frenado suave
            theta += Math.max(0, omega) * dt;
            if (omega <= 0.015) {
              omega = 0;
              // Rebote final: oscilación amortiguada que no cruza la clavija más cercana.
              const dentro = angPuntero(theta) % paso, margen = Math.min(dentro, paso - dentro);
              rebote = { base: theta, A: Math.min(0.05, margen * 0.7), t: 0 };
            }
          } else if (rebote) {
            rebote.t += dt;
            theta = rebote.base + rebote.A * Math.exp(-rebote.t * 6) * Math.sin(rebote.t * 22);
            if (rebote.t > 0.7) { theta = rebote.base; rebote = null; girando = false; api.sonido('clac'); alTerminar?.(); }
          }
          const idx = indiceEn(theta);
          if (idx !== sectorPuntero) { sectorPuntero = idx; aleta = -0.45; api.sonido('giro', { v: omega }); }
        }
      }

      function girar() {
        if (girando || ocupado || terminado || !N) return;
        if (usadas.size >= N) return fin();
        ocupado = true; girando = true; btnGirar.disabled = true;
        cartel.hidden = true;
        api.sonido('clic');
        sectorPuntero = indiceEn(theta);
        alTerminar = () => { alTerminar = null; resolverSector(sectores[indiceEn(theta)]); };
        if (reducido) { theta += Math.random() * Math.PI * 2; omega = 0; rebote = null; girando = false; api.despues(150, () => alTerminar?.()); }
        else omega = 11 + Math.random() * 7;   // rad/s: entre ~3 y ~5 vueltas
      }

      async function resolverSector(s) {
        const eq = equipos[turno], st = estiloSector(s);
        mostrarCartel(`${st.icono} ${st.nombre}`, st.color);
        await api.esperar(reducido ? 300 : 900);
        if (!api.vigente()) return;
        if (s.tipo === 'doble') { eq.doble = true; api.sonido('punto'); api.toast(`✖2 ¡${eq.nombre} tendrá puntos dobles en su próxima pregunta! Gira otra vez.`); return listo(false); }
        if (s.tipo === 'comodin') { if (Math.random() < 0.5) eq.c5050++; else eq.cPista++; api.sonido('comodin'); api.toast(`🃏 ¡${eq.nombre} gana un comodín extra! Gira otra vez.`); return listo(false); }
        if (s.tipo === 'pierde') { api.sonido('error'); api.toast(`⏭️ ${eq.nombre} pierde el turno`); return listo(true); }
        let p = pool.find((q) => !usadas.has(q) && q.tema === s.tema);
        if (!p) { p = pool.find((q) => !usadas.has(q)); api.toast(`No quedan preguntas de ${st.nombre}: va una de ${temaInfo(p.tema).nombre}`); }
        usadas.add(p);
        const pts = puntosPregunta(p.nivel, eq.racha + 1, eq.doble);
        const r = await api.preguntar(p, { numero: usadas.size, total: N, equipo: eq, puntos: pts, comodines: ['5050', 'pista'],
          disponibles: { '5050': eq.c5050, pista: eq.cPista }, alUsarComodin: (c) => { if (c === '5050') eq.c5050--; else eq.cPista--; } });
        if (r.abortada || !api.vigente()) return;
        eq.total++; eq.doble = false;
        resp.push({ pregunta: p, acierto: r.acierto });
        if (r.acierto) {
          eq.aciertos++; eq.racha++; eq.mejorRacha = Math.max(eq.mejorRacha, eq.racha); eq.puntos += pts;
          if (eq.racha >= 2) api.despues(450, () => api.sonido('racha', { n: eq.racha }));
          if (eq.racha >= 3) { api.toast(`🔥 ¡Racha de ${eq.racha}! ${eq.nombre} multiplica sus puntos`); if (eq.racha % 3 === 0) api.confeti(); }
        } else eq.racha = 0;
        registrarLog(eq, p, r.acierto, r.acierto ? pts : 0);
        listo(true);
      }

      function listo(pasarTurno) {
        if (pasarTurno) turno = (turno + 1) % equipos.length;
        ocupado = false;
        pintarLado();
        if (usadas.size >= N) { btnGirar.disabled = true; api.despues(600, fin); return; }
        btnGirar.disabled = false;
        btnGirar.focus({ preventScroll: true });
      }
      function mostrarCartel(txt, color) {
        cartel.hidden = false; cartel.textContent = txt; cartel.style.setProperty('--c', color);
        cartel.classList.remove('jg-pop'); void cartel.offsetWidth; cartel.classList.add('jg-pop');
      }
      function registrarLog(eq, p, ok, pts) {
        const li = nodo('li', ok ? 'bien' : 'mal', `<i style="background:${eq.color}"></i>${esc(eq.nombre)} · ${temaInfo(p.tema).icono} ${ok ? `+${pts}` : '✖'}`);
        const log = area.querySelector('.jg-ru-log'); log.prepend(li);
        while (log.children.length > 6) log.lastChild.remove();
      }
      const previos = equipos.map(() => 0);
      function pintarLado() {
        const eq = equipos[turno];
        const tb = area.querySelector('.jg-ru-turno b');
        tb.innerHTML = `${eq.icono} ${esc(eq.nombre)}`; tb.style.color = eq.color;
        area.querySelector('.jg-ru-prog b').textContent = usadas.size;
        area.querySelector('.jg-ru-prog i').style.width = `${N ? (100 * usadas.size) / N : 0}%`;
        const lider = Math.max(...equipos.map((e) => e.puntos));
        area.querySelector('.jg-marcador').innerHTML = equipos.map((e, i) => `
          <div class="jg-eq ${i === turno ? 'turno' : ''}" style="--c:${e.color}">
            <span class="jg-eq-ico">${e.icono}</span>
            <div><b>${esc(e.nombre)} ${e.puntos === lider && lider > 0 ? '👑' : ''}</b>
              <small>${e.aciertos}/${e.total} aciertos ${e.racha >= 2 ? `· 🔥${e.racha}` : ''} ${e.doble ? '· ✖2' : ''}</small>
              <small>✂️×${e.c5050} 💡×${e.cPista}</small></div>
            <strong data-p="${i}">${e.puntos}</strong>
          </div>`).join('');
        equipos.forEach((e, i) => { if (e.puntos !== previos[i]) { contar(area.querySelector(`[data-p="${i}"]`), e.puntos, { desde: previos[i], ms: 900 }); previos[i] = e.puntos; } });
        api.subtitulo(`${cfg.jugador} · turno de ${eq.nombre} · ${usadas.size}/${N}`);
      }

      function fin() {
        if (terminado) return;
        if (!resp.length) { terminado = true; pantallaConfig(JUEGO_RULETA); return; }
        terminado = true; btnGirar.disabled = true;
        const orden = equipos.slice().sort((a, b) => b.puntos - a.puntos);
        const r = resumir(resp);
        area.querySelector('.jg-ru-rueda').insertAdjacentHTML('beforeend', `
          <div class="jg-podio">
            <h3>🏆 ¡${esc(orden[0].nombre)} ${equipos.length > 1 ? 'gana' : 'lo logró'}!</h3>
            <ol>${orden.map((e, i) => `<li style="--c:${e.color}"><span>${['🥇', '🥈', '🥉', '🎖️'][i]}</span> ${e.icono} ${esc(e.nombre)} <b>${e.puntos}</b> <small>${e.aciertos}/${e.total} · racha máx. ${e.mejorRacha}</small></li>`).join('')}</ol>
            <button type="button" class="btn" data-a="otra">🔁 Otra ronda</button>
          </div>`);
        area.querySelector('.jg-podio [data-a="otra"]').onclick = () => iniciar(JUEGO_RULETA, cfg);
        api.confeti();
        const extra = { Ganador: orden[0].nombre };
        equipos.forEach((e) => { extra[`${e.icono} ${e.nombre}`] = `${e.puntos} pts (${e.aciertos}/${e.total})`; });
        api.terminar({ juego: 'ruleta', jugador: cfg.jugador, aciertos: r.aciertos, total: r.total, puntaje: equipos.reduce((s, e) => s + e.puntos, 0),
          porTema: r.porTema, porCompetencia: r.porCompetencia, detalle: resp.map((x) => ({ id: x.pregunta.id, acierto: x.acierto })), extra, retrasoDiploma: 1800 });
      }

      btnGirar.onclick = girar;
      area.querySelector('[data-a="fin"]').onclick = async () => {
        if (terminado || ocupado) return;
        if (await confirmar({ icono: '🏁', titulo: '¿Terminar la ronda?', texto: `Se calificarán las <b>${resp.length}</b> preguntas jugadas.`, si: 'Terminar', no: 'Seguir' })) fin();
      };
      api.teclado((e) => { if (e.key === ' ' || e.key === 'Enter') { girar(); return true; } return false; });
      pintarLado();
      return { detener() { ro?.disconnect(); terminado = true; } };
    },
  };

  /** Aclara (k > 0) u oscurece (k < 0) un color hex. */
  function sombrear(hex, k) {
    const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || '');
    if (!m) return hex;
    return '#' + [m[1], m[2], m[3]].map((h) => {
      const v = parseInt(h, 16), w = k < 0 ? v * (1 + k) : v + (255 - v) * k;
      return Math.round(limitar(w, 0, 255)).toString(16).padStart(2, '0');
    }).join('');
  }

  /* ==========================================================================
     17. JUEGO: 🏚️ AHORCADO DEL TERRITORIO (una casa que se agrieta, no un ahorcado)
     ========================================================================== */
  /** Id estable de una palabra del banco (las palabras no traen id). */
  const idPalabra = (w) => `PAL-${normalizarPalabra(w.palabra).replace(/[^A-ZÑ]+/g, '_')}`;
  const palabraPorId = (id) => (hayBanco() ? (BancoPreguntas.PALABRAS || []).find((w) => idPalabra(w) === id) : null);

  /** Escena SVG: cielo, cordillera, suelo y una casa con piezas que se dañan por etapas. */
  function svgCasa() {
    return `<svg class="jg-cs" viewBox="0 0 400 330" role="img" aria-label="Casa que se agrieta con cada error">
      <defs>
        <linearGradient id="jgCsCielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c1e33"/><stop offset="1" stop-color="#25456b"/></linearGradient>
        <linearGradient id="jgCsMuro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde7c4"/><stop offset="1" stop-color="#e7c08a"/></linearGradient>
        <linearGradient id="jgCsTecho" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ef6c4a"/><stop offset="1" stop-color="#a8331c"/></linearGradient>
        <radialGradient id="jgCsPolvo"><stop offset="0" stop-color="#d6c3a3" stop-opacity=".95"/><stop offset="1" stop-color="#d6c3a3" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="400" height="330" fill="url(#jgCsCielo)"/>
      <g class="jg-cs-estrellas" fill="#fff">${Array.from({ length: 22 }, (_, i) => `<circle cx="${(i * 97) % 400}" cy="${(i * 53) % 120}" r="${i % 3 ? 0.9 : 1.6}" style="--d:${(i % 7) * 0.4}s"/>`).join('')}</g>
      <circle cx="330" cy="60" r="24" fill="#fde68a" opacity=".95"/><circle cx="340" cy="54" r="22" fill="#163152"/>
      <path d="M0 210 L60 150 L110 185 L170 120 L230 175 L290 130 L350 170 L400 140 V250 H0 Z" fill="#1e3a5f"/>
      <path d="M0 230 L80 190 L150 215 L220 180 L300 210 L400 185 V260 H0 Z" fill="#244d4a"/>
      <g class="jg-cs-suelo"><rect y="262" width="400" height="68" fill="#3f2d1d"/><rect y="258" width="400" height="8" fill="#4d7c0f"/>
        <path class="jg-cs-falla" d="M40 266 l14 12 -8 10 16 12 -6 14 12 16" fill="none" stroke="#f97316" stroke-width="3" stroke-linecap="round"/></g>
      <g class="jg-cs-casa">
        <rect class="jg-cs-base" x="92" y="246" width="216" height="16" rx="3" fill="#78716c"/>
        <g class="jg-cs-chimenea"><rect x="244" y="96" width="24" height="52" fill="#9a3412"/><rect x="240" y="90" width="32" height="10" fill="#7c2d12"/>
          <circle class="jg-cs-humo" cx="256" cy="78" r="7" fill="#cbd5e1" opacity=".5"/></g>
        <path class="jg-cs-techo" d="M84 156 L200 82 L316 156 Z" fill="url(#jgCsTecho)" stroke="#7c2d12" stroke-width="3" stroke-linejoin="round"/>
        <g class="jg-cs-tejas">${[0, 1, 2, 3, 4].map((i) => `<path class="jg-cs-teja" style="--i:${i}" d="M${118 + i * 34} ${140 - Math.abs(2 - i) * 6} h26" stroke="#fca5a5" stroke-width="4" stroke-linecap="round"/>`).join('')}</g>
        <rect class="jg-cs-muro" x="104" y="156" width="192" height="92" fill="url(#jgCsMuro)" stroke="#b45309" stroke-width="2.5"/>
        <g class="jg-cs-refuerzo" stroke="#2dd4bf" stroke-width="4" stroke-linecap="round">
          <path d="M108 160 L196 244 M196 160 L108 244"/><path d="M204 160 L292 244 M292 160 L204 244"/>
          <path d="M104 202 H296" stroke-width="5"/>
        </g>
        <g class="jg-cs-ventana"><rect x="124" y="176" width="44" height="38" rx="3" fill="#7dd3fc" stroke="#78350f" stroke-width="3"/>
          <path d="M146 176 V214 M124 195 H168" stroke="#78350f" stroke-width="2.5"/>
          <path class="jg-cs-vidrio" d="M128 180 L140 192 L132 206 M160 180 L150 196 L164 210" stroke="#0f172a" stroke-width="1.6" fill="none"/></g>
        <rect class="jg-cs-puerta" x="222" y="188" width="40" height="60" rx="4" fill="#7c2d12" stroke="#451a03" stroke-width="2.5"/>
        <circle cx="254" cy="220" r="3" fill="#fbbf24"/>
        <path class="jg-cs-grieta jg-cs-g1" d="M190 158 l-6 14 8 8 -10 14 6 10" stroke="#3f2d1d" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path class="jg-cs-grieta jg-cs-g2" d="M296 170 l-14 10 4 12 -16 8 4 14" stroke="#3f2d1d" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path class="jg-cs-grieta jg-cs-g3" d="M106 214 l16 6 -2 12 18 4" stroke="#3f2d1d" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <g class="jg-cs-bandera"><path d="M200 82 V44" stroke="#e2e8f0" stroke-width="3"/><path d="M200 46 L232 54 L200 62 Z" fill="#22c55e"/></g>
      </g>
      <g class="jg-cs-escombros" fill="#a8a29e">${Array.from({ length: 9 }, (_, i) => `<rect x="${110 + i * 21}" y="${250 - (i % 3) * 6}" width="${14 + (i % 4) * 4}" height="${8 + (i % 3) * 3}" rx="2" transform="rotate(${(i * 37) % 50 - 25} ${118 + i * 21} 254)" style="--i:${i}"/>`).join('')}</g>
      <g class="jg-cs-polvo"><ellipse cx="200" cy="246" rx="160" ry="56" fill="url(#jgCsPolvo)"/><ellipse cx="130" cy="230" rx="70" ry="40" fill="url(#jgCsPolvo)"/><ellipse cx="280" cy="232" rx="80" ry="44" fill="url(#jgCsPolvo)"/></g>
      <g class="jg-cs-sello"><rect x="118" y="14" width="164" height="30" rx="15" fill="#16a34a"/><text x="200" y="34" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" font-weight="800" fill="#fff">✓ SISMORRESISTENTE</text></g>
    </svg>`;
  }

  const TECLADO = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM'];

  const JUEGO_AHORCADO = {
    id: 'ahorcado', nombre: 'Ahorcado del territorio', icono: '🏚️', color: '#fb923c', etiqueta: 'Palabras',
    descripcion: 'Adivina la palabra clave antes de que la casa colapse. Cada acierto la refuerza; cada error la agrieta. Gestión del riesgo jugando.',
    config: { cantidad: true, nivel: true, temas: true, tiempo: false, cantidadEtiqueta: 'Palabras' },
    disponibles: (cfg) => filtrar(hayBanco() ? BancoPreguntas.PALABRAS || [] : [], cfg).length,
    ayuda: `<p>Adivina la <b>palabra clave</b> del territorio letra por letra (teclado en pantalla o físico; las tildes no importan, pero <b>Ñ</b> es distinta de <b>N</b>).</p>
      <ul><li>Cada letra correcta <b>refuerza</b> la casa con vigas y diagonales (como una construcción sismorresistente).</li>
      <li>Cada error la <b>agrieta</b>: grietas, vidrio roto, tejas, chimenea… al <b>sexto error colapsa</b>.</li>
      <li>💡 La <b>pista</b> cuesta 30 puntos. Puntos por palabra: 100 × nivel − 15 por error (mínimo 20 si la resuelves).</li>
      <li>Al terminar cada palabra verás un <b>dato curioso</b>. La nota es palabras resueltas ÷ palabras jugadas.</li></ul>
      <p>¿Sabías? En Colombia el reglamento <b>NSR-10</b> fija cómo deben construirse las edificaciones para resistir sismos: por eso importan las vigas, las columnas y los amarres.</p>`,
    iniciar(area, cfg, api) {
      const lista = seleccionar(BancoPreguntas.PALABRAS || [], cfg);
      const N = lista.length;
      const resultados = [];
      let idx = -1, w = null, usadas = new Set(), errores = 0, pistaUsada = false, puntos = 0, activa = false;
      const MAX = 6;

      area.innerHTML = `
        <div class="jg-ah">
          <div class="jg-ah-escena">${svgCasa()}
            <div class="jg-ah-integridad"><small>Integridad estructural</small><div><i></i></div><b>100 %</b></div>
          </div>
          <div class="jg-ah-juego">
            <div class="jg-ah-cab">
              <span class="jg-ah-num">Palabra <b>1</b> de ${N}</span>
              <span class="jg-chip-tema"></span>
              <span class="jg-ah-pts">💎 <b>0</b> pts</span>
            </div>
            <div class="jg-ah-palabra" aria-live="polite"></div>
            <div class="jg-ah-pista"><button type="button" class="btn-fantasma" data-a="pista">💡 Ver pista (−30)</button><p hidden></p></div>
            <div class="jg-ah-fallos" aria-label="Letras falladas"></div>
            <div class="jg-teclado">${TECLADO.map((f) => `<div>${[...f].map((l) => `<button type="button" data-l="${l}" aria-label="Letra ${l}">${l}</button>`).join('')}</div>`).join('')}</div>
          </div>
        </div>`;
      const svg = area.querySelector('svg.jg-cs');
      const escena = area.querySelector('.jg-ah-escena');
      area.querySelector('.jg-teclado').onclick = (e) => { const b = e.target.closest('[data-l]'); if (b) probar(b.dataset.l); };
      area.querySelector('[data-a="pista"]').onclick = verPista;
      api.teclado((e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        if (e.key.length === 1 && esLetra(e.key)) { probar(normalizarLetra(e.key)); return true; }
        return false;
      });

      function siguiente() {
        idx++;
        if (idx >= N) return fin();
        w = lista[idx]; usadas = new Set(); errores = 0; pistaUsada = false; activa = true;
        svg.setAttribute('class', 'jg-cs');
        svg.style.setProperty('--ref', 0);
        const t = temaInfo(w.tema);
        area.querySelector('.jg-ah-num b').textContent = idx + 1;
        const chip = area.querySelector('.jg-ah-cab .jg-chip-tema');
        chip.innerHTML = `${t.icono} ${esc(t.nombre)} · ${'★'.repeat(Number(w.nivel) || 1)}`; chip.style.setProperty('--tema', t.color);
        const pb = area.querySelector('.jg-ah-pista p'); pb.hidden = true; pb.textContent = '';
        area.querySelector('[data-a="pista"]').disabled = false;
        area.querySelectorAll('.jg-teclado button').forEach((b) => { b.disabled = false; b.className = ''; });
        area.querySelector('.jg-ah-fallos').innerHTML = '';
        // Casillas de letras; los espacios separan palabras (cada palabra no se parte entre líneas).
        const html = [];
        let grupo = [];
        const cerrarGrupo = () => { if (grupo.length) html.push(`<span class="jg-ah-grupo">${grupo.join('')}</span>`); grupo = []; };
        [...w.palabra].forEach((ch, i) => {
          if (ch === ' ') { cerrarGrupo(); return; }
          grupo.push(esLetra(ch) ? `<span class="jg-letra" data-i="${i}" style="--d:${i * 40}ms"><b></b></span>` : `<span class="jg-letra jg-fija"><b>${esc(ch)}</b></span>`);
        });
        cerrarGrupo();
        const cont = area.querySelector('.jg-ah-palabra');
        cont.innerHTML = html.join('');
        cont.style.setProperty('--n', Math.max(...w.palabra.split(' ').map((x) => x.length)));
        pintarIntegridad();
        api.subtitulo(`${cfg.jugador} · palabra ${idx + 1}/${N}`);
      }

      function probar(letra) {
        if (!activa) return;
        letra = normalizarLetra(letra);
        if (!esLetra(letra) || usadas.has(letra)) return;
        usadas.add(letra);
        const btn = area.querySelector(`.jg-teclado [data-l="${letra}"]`);
        if (btn) btn.disabled = true;
        if (contieneLetra(w.palabra, letra)) {
          btn?.classList.add('ok');
          [...w.palabra].forEach((ch, i) => {
            if (esLetra(ch) && normalizarLetra(ch) === letra) {
              const s = area.querySelector(`.jg-letra[data-i="${i}"]`);
              s.querySelector('b').textContent = ch.toUpperCase(); s.classList.add('jg-vista');
            }
          });
          const distintas = [...new Set([...w.palabra].filter(esLetra).map(normalizarLetra))];
          api.sonido('letraOk', { i: distintas.filter((l) => usadas.has(l)).length });
          svg.style.setProperty('--ref', (distintas.filter((l) => usadas.has(l)).length / distintas.length).toFixed(2));
          svg.classList.remove('jg-cs-brillo'); void svg.getBoundingClientRect(); svg.classList.add('jg-cs-brillo');
          if (palabraCompleta(w.palabra, usadas)) terminarPalabra(true);
        } else {
          btn?.classList.add('no');
          errores++;
          area.querySelector('.jg-ah-fallos').insertAdjacentHTML('beforeend', `<span>${letra}</span>`);
          svg.classList.add(`jg-cs-dano-${errores}`);
          escena.classList.remove('jg-sacudir'); void escena.offsetWidth; escena.classList.add('jg-sacudir');
          api.sonido(errores >= MAX ? 'derrumbe' : 'letraNo');
          pintarIntegridad();
          if (errores >= MAX) terminarPalabra(false);
        }
      }
      function pintarIntegridad() {
        const pct = Math.round((100 * (MAX - errores)) / MAX);
        const caja = area.querySelector('.jg-ah-integridad');
        caja.querySelector('i').style.width = `${pct}%`;
        caja.querySelector('b').textContent = `${pct} %`;
        caja.style.setProperty('--c', pct > 60 ? '#22c55e' : pct > 30 ? '#fbbf24' : '#ef4444');
      }
      function verPista() {
        if (!activa || pistaUsada) return;
        pistaUsada = true;
        const p = area.querySelector('.jg-ah-pista p'); p.hidden = false; p.textContent = `💡 ${w.pista || 'Sin pista para esta palabra.'}`;
        tex(p);
        area.querySelector('[data-a="pista"]').disabled = true;
        api.sonido('punto');
      }

      async function terminarPalabra(gano) {
        activa = false;
        const pts = gano ? Math.max(20, 100 * (Number(w.nivel) || 1) - 15 * errores - (pistaUsada ? 30 : 0)) : 0;
        puntos += pts;
        resultados.push({ w, gano, errores });
        area.querySelector('.jg-ah-pts b').textContent = puntos;
        area.querySelectorAll('.jg-teclado button').forEach((b) => (b.disabled = true));
        [...w.palabra].forEach((ch, i) => {
          const s = area.querySelector(`.jg-letra[data-i="${i}"]`);
          if (s && !s.classList.contains('jg-vista')) { s.querySelector('b').textContent = ch.toUpperCase(); s.classList.add('jg-falto'); }
        });
        if (gano) { svg.classList.add('jg-cs-gano'); api.sonido('victoria'); chispas(area.querySelector('.jg-ah-palabra')); if (errores === 0) api.confeti(); }
        else svg.classList.add('jg-cs-colapso');
        await api.esperar(gano ? 900 : 1700);
        if (!api.vigente()) return;
        const t = temaInfo(w.tema);
        const ultima = idx >= N - 1;
        await modal({
          icono: gano ? '🏠' : '🏚️', titulo: gano ? '¡Casa sismorresistente!' : 'La casa colapsó', ancho: '560px',
          html: `<div class="jg-ah-modal ${gano ? 'bien' : 'mal'}">
            <div class="jg-ah-modal-palabra">${esc(w.palabra)}</div>
            <p><span class="jg-chip-tema" style="--tema:${t.color}">${t.icono} ${esc(t.nombre)}</span></p>
            ${w.pista ? `<p>💡 <b>Significado:</b> ${esc(w.pista)}</p>` : ''}
            ${w.dato ? `<p class="jg-dato">🔎 <b>Dato curioso:</b> ${esc(w.dato)}</p>` : ''}
            <p class="jg-ah-modal-pts">${gano ? `+${pts} puntos · ${errores} error${errores === 1 ? '' : 'es'}${pistaUsada ? ' · con pista' : ''}` : 'Sin puntos esta vez. ¡La próxima la reforzamos!'}</p>
          </div>`,
          alAbrir: (caja) => tex(caja), pausa: false,
          botones: [{ texto: ultima ? '🏁 Ver resultados' : 'Siguiente palabra ▶', valor: true, clase: 'btn' }],
        });
        if (api.vigente()) siguiente();
      }

      function fin() {
        activa = false;
        const r = resumir(resultados.map((x) => ({ pregunta: { tema: x.w.tema }, acierto: x.gano })));
        const ganadas = resultados.filter((x) => x.gano).length;
        area.querySelector('.jg-ah-juego').innerHTML = `
          <div class="jg-fin-mini">
            <h3>${ganadas === N ? '🏆 ¡Todas las casas en pie!' : `🏗️ ${ganadas} de ${N} casas en pie`}</h3>
            <ul>${resultados.map((x) => `<li class="${x.gano ? 'bien' : 'mal'}">${x.gano ? '🏠' : '🏚️'} <b>${esc(x.w.palabra)}</b> <small>${x.errores} error(es)</small></li>`).join('')}</ul>
            <button type="button" class="btn" data-a="otra">🔁 Jugar otra vez</button>
          </div>`;
        area.querySelector('[data-a="otra"]').onclick = () => iniciar(JUEGO_AHORCADO, cfg);
        api.terminar({ juego: 'ahorcado', jugador: cfg.jugador, aciertos: ganadas, total: N, puntaje: puntos, porTema: r.porTema, porCompetencia: {},
          detalle: resultados.map((x) => ({ id: idPalabra(x.w), acierto: x.gano })), extra: { 'Errores totales': resultados.reduce((s, x) => s + x.errores, 0) } });
      }

      siguiente();
      return { detener() { activa = false; } };
    },
  };

  /* ==========================================================================
     18. JUEGO: 🪜 ESCALERA DEL SABER (puentes y fallas geológicas)
     ========================================================================== */
  /** Genera el tablero: puentes (suben), fallas (bajan) y casillas de pregunta. Pura salvo rnd. */
  function generarTablero(C, rnd = Math.random) {
    const ocupadas = new Set([1, C]);
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const libre = (...xs) => xs.every((x) => !ocupadas.has(x));
    const puentes = [], fallas = [];
    const k = Math.max(3, Math.round(C / 10));
    for (let intento = 0; puentes.length < k && intento < 400; intento++) {
      const b = ri(2, C - 10), t = Math.min(C - 2, b + ri(6, 14));
      if (t > b + 3 && libre(b, t)) { puentes.push({ desde: b, hasta: t }); ocupadas.add(b); ocupadas.add(t); }
    }
    for (let intento = 0; fallas.length < k && intento < 400; intento++) {
      const h = ri(10, C - 1), t = Math.max(2, h - ri(6, 14));
      if (h > t + 3 && libre(h, t)) { fallas.push({ desde: h, hasta: t }); ocupadas.add(h); ocupadas.add(t); }
    }
    const preguntas = new Set([...puentes.map((p) => p.desde), ...fallas.map((f) => f.desde)]);
    for (let n = 2; n < C; n++) if (!ocupadas.has(n) && rnd() < 0.4) preguntas.add(n);
    return { C, puentes, fallas, preguntas };
  }

  const JUEGO_ESCALERA = {
    id: 'escalera', nombre: 'Escalera del saber', icono: '🪜', color: '#34d399', etiqueta: 'Tablero',
    descripcion: 'Lanza el dado 3D y avanza por el territorio: los puentes te suben si aciertas y las fallas geológicas te tumban si fallas. 1 a 4 equipos.',
    config: { cantidad: true, nivel: true, temas: true, tiempo: true, equipos: true },
    ayuda: `<p>Cada equipo lanza el <b>dado</b> (botón, <kbd>Espacio</kbd> o <kbd>Enter</kbd>) y avanza su ficha.</p>
      <ul><li>❓ <b>Casilla de pregunta</b>: aciertas → avanzas 2; fallas → retrocedes 2.</li>
      <li>🌉 <b>Puente</b> (base): si aciertas, <b>subes</b> por el puente; si no, te quedas.</li>
      <li>⚡ <b>Falla geológica</b> (inicio de la grieta): si aciertas, te salvas; si fallas, <b>caes</b> por la falla.</li>
      <li>Gana quien llegue a la 🏁 <b>meta</b>, o quien más haya avanzado cuando se acaben las preguntas.</li>
      <li>El tablero tiene 30, 40 o 50 casillas según la cantidad de preguntas (hasta 10, hasta 20, más de 20).</li></ul>`,
    iniciar(area, cfg, api) {
      const pool = api.preguntas(cfg);
      const N = pool.length;
      let usadas = 0;
      const C = N <= 10 ? 30 : N <= 20 ? 40 : 50;
      const cols = C === 30 ? 6 : C === 40 ? 8 : 10, filas = C / cols;
      const T = generarTablero(C);
      const resp = [];
      const equipos = (cfg.equipos.length ? cfg.equipos : [cfg.jugador]).map((nombre, i) => ({ ...EQUIPOS_BASE[i], nombre, pos: 1, aciertos: 0, total: 0 }));
      let turno = 0, ocupado = false, terminado = false;
      const reducido = movimientoReducido();
      const L = 100;                                       // lado de casilla (unidades SVG)
      const centro = (n) => { const { fila, col } = casillaXY(n, cols); return { x: col * L + L / 2, y: (filas - 1 - fila) * L + L / 2 }; };
      const tipo = (n) => (T.puentes.some((p) => p.desde === n) ? 'puente' : T.fallas.some((f) => f.desde === n) ? 'falla' : T.preguntas.has(n) ? 'pregunta' : '');

      // ---------- Dibujo del tablero ----------
      function grieta(a, b, semilla) {
        const A = centro(a), B = centro(b), pasos = 9, pts = [];
        const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        for (let i = 0; i <= pasos; i++) {
          const k = i / pasos, off = i === 0 || i === pasos ? 0 : ((((semilla * 31 + i * 17) % 13) / 13) - 0.5) * 34;
          pts.push(`${(A.x + dx * k + nx * off).toFixed(1)},${(A.y + dy * k + ny * off).toFixed(1)}`);
        }
        return pts.join(' ');
      }
      function puente(a, b) {
        const A = centro(a), B = centro(b), dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, nx = (-dy / len) * 13, ny = (dx / len) * 13;
        const n = Math.max(3, Math.floor(len / 26));
        const peld = Array.from({ length: n }, (_, i) => { const k = (i + 0.5) / n, x = A.x + dx * k, y = A.y + dy * k; return `<path d="M${x - nx} ${y - ny} L${x + nx} ${y + ny}"/>`; }).join('');
        return `<g class="jg-es-puente"><path d="M${A.x - nx} ${A.y - ny} L${B.x - nx} ${B.y - ny} M${A.x + nx} ${A.y + ny} L${B.x + nx} ${B.y + ny}" class="riel"/><g class="peld">${peld}</g></g>`;
      }
      const celdas = Array.from({ length: C }, (_, i) => {
        const n = i + 1, { fila, col } = casillaXY(n, cols), x = col * L, y = (filas - 1 - fila) * L, tp = tipo(n);
        const hue = (160 + fila * 28) % 360;
        const ico = n === C ? '🏁' : n === 1 ? '🚩' : tp === 'puente' ? '🌉' : tp === 'falla' ? '⚡' : tp === 'pregunta' ? '❓' : '';
        return `<g class="jg-es-celda ${tp} ${n === C ? 'meta' : ''}" data-n="${n}">
          <rect x="${x + 3}" y="${y + 3}" width="${L - 6}" height="${L - 6}" rx="14" fill="hsl(${hue} 45% ${(i % 2) ? 22 : 27}%)"/>
          <text x="${x + 12}" y="${y + 26}" class="num">${n}</text>
          ${ico ? `<text x="${x + L - 14}" y="${y + L - 14}" class="ico">${ico}</text>` : ''}
        </g>`;
      }).join('');
      const caminos = [...T.fallas.map((f, i) => `<g class="jg-es-falla"><polyline points="${grieta(f.desde, f.hasta, i + 3)}" class="f1"/><polyline points="${grieta(f.desde, f.hasta, i + 3)}" class="f2"/></g>`),
        ...T.puentes.map((p) => puente(p.desde, p.hasta))].join('');

      area.innerHTML = `
        <div class="jg-es">
          <div class="jg-es-tablero">
            <svg viewBox="0 0 ${cols * L} ${filas * L}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Tablero de ${C} casillas">
              <g>${celdas}</g><g>${caminos}</g>
              <g class="jg-es-fichas">${equipos.map((e, i) => `<g class="jg-ficha" data-f="${i}"><g class="jg-ficha-in"><circle r="19" fill="${e.color}"/><circle r="19" class="brillo"/><text y="7">${e.icono}</text></g></g>`).join('')}</g>
            </svg>
          </div>
          <aside class="jg-es-lado">
            <div class="jg-ru-turno"><small>Turno de</small><b></b></div>
            <div class="jg-dado-escena" aria-hidden="true"><div class="jg-dado" data-v="1">${[1, 2, 3, 4, 5, 6].map((v) => `<div class="cara c${v}">${'<i></i>'.repeat(v)}</div>`).join('')}</div></div>
            <button type="button" class="btn jg-btn-grande" data-a="dado">🎲 Lanzar dado <kbd>Espacio</kbd></button>
            <div class="jg-ru-prog"><span>Preguntas <b>0</b> de ${N}</span><div class="jg-ex-barra"><i></i></div></div>
            <div class="jg-marcador"></div>
            <div class="jg-es-ley"><span>🌉 Puente: subes si aciertas</span><span>⚡ Falla: caes si fallas</span><span>❓ Pregunta: ±2 casillas</span></div>
          </aside>
        </div>`;
      const btn = area.querySelector('[data-a="dado"]');
      const dado = area.querySelector('.jg-dado');
      btn.onclick = lanzar;
      api.teclado((e) => { if (e.key === ' ' || e.key === 'Enter') { lanzar(); return true; } return false; });

      function ubicar(i, animar = true) {
        const e = equipos[i], c = centro(e.pos);
        const off = equipos.length > 1 ? [[-20, -16], [20, -16], [-20, 20], [20, 20]][i] : [0, 4];
        const f = area.querySelector(`.jg-ficha[data-f="${i}"]`);
        f.style.transition = animar && !reducido ? '' : 'none';
        f.setAttribute('transform', `translate(${c.x + off[0]} ${c.y + off[1]})`);
        f.style.transform = `translate(${c.x + off[0]}px, ${c.y + off[1]}px)`;
        if (animar && !reducido) {
          f.classList.remove('salto'); void f.getBoundingClientRect(); f.classList.add('salto');
          f.addEventListener('animationend', () => f.classList.remove('salto'), { once: true });
        }
      }
      async function mover(i, destino, sonido = 'paso') {
        const e = equipos[i];
        const dir = destino > e.pos ? 1 : -1;
        while (e.pos !== destino && api.vigente()) { e.pos += dir; ubicar(i); api.sonido(sonido); await api.esperar(reducido ? 30 : 230); }
      }
      async function deslizar(i, destino, sonido) {
        equipos[i].pos = destino; api.sonido(sonido);
        const f = area.querySelector(`.jg-ficha[data-f="${i}"]`);
        f.classList.add('lento'); ubicar(i); await api.esperar(reducido ? 100 : 900); f.classList.remove('lento');
      }
      function tirarDado() {
        const v = 1 + Math.floor(Math.random() * 6);
        const rot = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }[v];
        const vueltas = reducido ? 0 : 2 + Math.floor(Math.random() * 2);
        dado.style.transform = `rotateX(${rot[0] + 360 * vueltas}deg) rotateY(${rot[1] + 360 * vueltas}deg)`;
        dado.dataset.v = v;
        api.sonido('dado');
        return v;
      }

      async function lanzar() {
        if (ocupado || terminado || !N) return;
        ocupado = true; btn.disabled = true;
        dado.style.transition = 'none'; dado.style.transform = 'rotateX(0deg) rotateY(0deg)'; void dado.offsetWidth; dado.style.transition = '';
        const v = tirarDado();
        await api.esperar(reducido ? 200 : 1150);
        if (!api.vigente()) return;
        const i = turno, e = equipos[i];
        api.toast(`🎲 ${e.nombre} sacó ${v}`);
        await mover(i, Math.min(C, e.pos + v));
        if (!api.vigente()) return;
        if (e.pos >= C) return fin(i);
        const tp = tipo(e.pos);
        if (tp && usadas < N) {
          const p = pool[usadas++];
          const pu = T.puentes.find((x) => x.desde === e.pos), fa = T.fallas.find((x) => x.desde === e.pos);
          const aviso = pu ? `🌉 <b>Puente</b>: si aciertas subes a la casilla <b>${pu.hasta}</b>.`
            : fa ? `⚡ <b>¡Falla geológica!</b> Si fallas caes a la casilla <b>${fa.hasta}</b>.`
              : '❓ Si aciertas avanzas <b>2</b> casillas; si fallas retrocedes <b>2</b>.';
          const r = await api.preguntar(p, { numero: usadas, total: N, equipo: e, aviso, puntos: 100 * (Number(p.nivel) || 1) });
          if (r.abortada || !api.vigente()) return;
          e.total++; if (r.acierto) e.aciertos++;
          resp.push({ pregunta: p, acierto: r.acierto });
          if (pu && r.acierto) { api.toast(`🌉 ¡${e.nombre} sube por el puente!`); await deslizar(i, pu.hasta, 'subir'); }
          else if (fa && !r.acierto) {
            api.toast(`⚡ ¡${e.nombre} cae por la falla!`);
            const tab = area.querySelector('.jg-es-tablero'); tab.classList.remove('jg-sacudir'); void tab.offsetWidth; tab.classList.add('jg-sacudir');
            await deslizar(i, fa.hasta, 'bajar');
          } else if (fa && r.acierto) api.toast(`🛡️ ${e.nombre} se salvó de la falla`);
          else if (!pu && !fa) await mover(i, limitar(e.pos + (r.acierto ? 2 : -2), 1, C), r.acierto ? 'paso' : 'error');
          if (!api.vigente()) return;
          if (e.pos >= C) return fin(i);
          pintarLado();
          if (usadas >= N) { api.toast('📚 ¡Se acabaron las preguntas!'); return fin(null); }
        }
        turno = (turno + 1) % equipos.length;
        ocupado = false; btn.disabled = false;
        pintarLado();
      }

      function pintarLado() {
        const eq = equipos[turno];
        const tb = area.querySelector('.jg-ru-turno b'); tb.innerHTML = `${eq.icono} ${esc(eq.nombre)}`; tb.style.color = eq.color;
        area.querySelector('.jg-ru-prog b').textContent = usadas;
        area.querySelector('.jg-ru-prog i').style.width = `${N ? (100 * usadas) / N : 0}%`;
        area.querySelector('.jg-marcador').innerHTML = equipos.map((e, i) => `
          <div class="jg-eq ${i === turno ? 'turno' : ''}" style="--c:${e.color}"><span class="jg-eq-ico">${e.icono}</span>
            <div><b>${esc(e.nombre)}</b><small>${e.aciertos}/${e.total} aciertos</small><div class="jg-eq-barra"><i style="width:${(100 * e.pos) / C}%"></i></div></div>
            <strong>${e.pos}<small>/${C}</small></strong></div>`).join('');
        area.querySelectorAll('.jg-ficha').forEach((f, i) => f.classList.toggle('activa', i === turno));
        api.subtitulo(`${cfg.jugador} · turno de ${eq.nombre} · casilla ${eq.pos}/${C}`);
      }

      function fin(ganadorIdx) {
        if (terminado) return;
        terminado = true; btn.disabled = true;
        const orden = equipos.slice().sort((a, b) => b.pos - a.pos || b.aciertos - a.aciertos);
        const g = ganadorIdx != null ? equipos[ganadorIdx] : orden[0];
        const r = resumir(resp);
        area.querySelector('.jg-es-tablero').insertAdjacentHTML('beforeend', `
          <div class="jg-podio">
            <h3>🏁 ¡${esc(g.nombre)} ${ganadorIdx != null ? 'llegó a la meta' : 'avanzó más'}!</h3>
            <ol>${orden.map((e, k) => `<li style="--c:${e.color}"><span>${['🥇', '🥈', '🥉', '🎖️'][k]}</span> ${e.icono} ${esc(e.nombre)} <b>casilla ${e.pos}</b> <small>${e.aciertos}/${e.total} aciertos</small></li>`).join('')}</ol>
            <button type="button" class="btn" data-a="otra">🔁 Otra partida</button>
          </div>`);
        area.querySelector('.jg-podio [data-a="otra"]').onclick = () => iniciar(JUEGO_ESCALERA, cfg);
        api.confeti();
        if (!resp.length) { api.toast('No se respondió ninguna pregunta: la partida no se califica.'); return; }
        const extra = { Ganador: g.nombre, Casillas: C };
        equipos.forEach((e) => { extra[`${e.icono} ${e.nombre}`] = `casilla ${e.pos} (${e.aciertos}/${e.total})`; });
        api.terminar({ juego: 'escalera', jugador: cfg.jugador, aciertos: r.aciertos, total: r.total,
          puntaje: resp.reduce((s, x) => s + (x.acierto ? 100 * (Number(x.pregunta.nivel) || 1) : 0), 0),
          porTema: r.porTema, porCompetencia: r.porCompetencia, detalle: resp.map((x) => ({ id: x.pregunta.id, acierto: x.acierto })), extra, retrasoDiploma: 1800 });
      }

      equipos.forEach((_, i) => ubicar(i, false));
      pintarLado();
      return { detener() { terminado = true; } };
    },
  };

  /* ==========================================================================
     19. REGISTRO DE LOS JUEGOS INTERNOS Y API PÚBLICA
     ========================================================================== */
  [JUEGO_RULETA, JUEGO_AHORCADO, JUEGO_ESCALERA, JUEGO_EXAMEN].forEach((d) => registro.push(d));

  return {
    galeria, abrir, estadisticas, registrar,
    /** Audio compartido: tocar(nombre, opciones), musica.iniciar(perfil)/detener(), volumen('musica'|'efectos', v), activo(), efectos (lista). */
    audio: Audio360,
    /** Funciones puras para pruebas (Node) y para otros módulos. */
    _puras: {
      barajar, barajarOpciones, filtrar, seleccionar, prepararPreguntas, calcularNota, desempeno, fraseMotivadora,
      normalizarLetra, normalizarPalabra, esLetra, palabraOculta, contieneLetra, palabraCompleta,
      resumir, puntosPregunta, celdaCSV, casillaXY, generarTablero, envolver, idPalabra, reloj, coma, svgDiploma,
      prefsAudio, componerPatron, planificar, midiAFrec, azarSemilla, PERFILES_MUSICA, ESCALAS,
    },
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Juegos;
