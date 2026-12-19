/**
 * ============================================================================
 *  MÓDULO: JuegosArcade — dos juegos arcade educativos ORIGINALES
 * ============================================================================
 *  RESPONSABILIDAD  Registra en el núcleo (Juegos.registrar) dos juegos de
 *                   canvas con tema de Cartago y la gestión del riesgo:
 *                     · 🧭 «Laberinto de Cartago»  (persecución en cuadrícula):
 *                       un brigadista recorre calles, parque y río; recoge
 *                       gotas de saber y kits; lo persiguen cuatro tipos de
 *                       onda sísmica (P, S, Love, Rayleigh) con IA distinta.
 *                     · 🧱 «Brigada de rescate»  (cuadrícula con cargas):
 *                       tras un sismo, el rescatista abre escombros con
 *                       «pulsos de despeje», rescata personas, esquiva gas,
 *                       cables caídos y réplicas, y llega al punto de encuentro.
 *  PREGUNTAS        Kits y cajas de conocimiento abren api.preguntar(p). Al
 *                   final, api.terminar(resultado) con aciertos/total de las
 *                   preguntas RESPONDIDAS (la nota la calcula el núcleo).
 *  DISEÑO           Nada se superpone: HUD (se parte en filas si no cabe) →
 *                   franja fija de avisos → zona de juego. Los controles
 *                   táctiles tienen su propia franja (debajo del tablero en
 *                   vertical, a los lados en horizontal) y el canvas se escala
 *                   al espacio que queda. Inicio, pausa y fin son capas que
 *                   cubren toda la escena con desplazamiento propio.
 *  ARQUITECTURA     1. Funciones puras (sin DOM): cuadrícula, BFS, movimiento,
 *                      IA, generación de niveles, alcance de la cruz. Se
 *                      exponen en JuegosArcade._puras y se prueban en Node.
 *                   2. Sonido sintetizado con WebAudio (sin archivos).
 *                   3. Marco común: escena con canvas HiDPI responsivo, HUD,
 *                      capas, controles de teclado y táctiles, partículas.
 *                   4. Juego 1 · 5. Juego 2 · 6. Registro.
 *  PRIVACIDAD       Sin datos personales ni servicios externos. Todo el arte
 *                   se dibuja en canvas durante la ejecución.
 * ============================================================================
 */
const JuegosArcade = (() => {
  'use strict';

  /* ==========================================================================
   *  1. FUNCIONES PURAS (sin DOM) — probadas en Node
   * ========================================================================== */

  const TAU = Math.PI * 2;
  const DIRS = Object.freeze({
    arriba: { dc: 0, df: -1 }, abajo: { dc: 0, df: 1 }, izq: { dc: -1, df: 0 }, der: { dc: 1, df: 0 },
  });
  const ORDEN_DIRS = ['arriba', 'izq', 'abajo', 'der'];
  const OPUESTA = { arriba: 'abajo', abajo: 'arriba', izq: 'der', der: 'izq' };

  /** Generador pseudoaleatorio con semilla (mulberry32): niveles repetibles en pruebas. */
  function crearAzar(semilla) {
    let a = (semilla >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Copia barajada (Fisher-Yates). */
  function barajar(lista, azar = Math.random) {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const dist2 = (a, b) => (a.c - b.c) ** 2 + (a.f - b.f) ** 2;

  /**
   * Búsqueda en anchura sobre la cuadrícula.
   * @param pasable (c, f) => boolean  — la celda de inicio cuenta siempre.
   * @returns Int32Array con la distancia en pasos (-1 = inalcanzable).
   */
  function bfs(ancho, alto, pasable, inicio) {
    const dist = new Int32Array(ancho * alto).fill(-1);
    const { c, f } = inicio;
    if (c < 0 || f < 0 || c >= ancho || f >= alto) return dist;
    const cola = new Int32Array(ancho * alto);
    let ini = 0, fin = 0;
    dist[f * ancho + c] = 0;
    cola[fin++] = f * ancho + c;
    while (ini < fin) {
      const i = cola[ini++];
      const x = i % ancho, y = (i - x) / ancho;
      for (const d of ORDEN_DIRS) {
        const nx = x + DIRS[d].dc, ny = y + DIRS[d].df;
        if (nx < 0 || ny < 0 || nx >= ancho || ny >= alto) continue;
        const j = ny * ancho + nx;
        if (dist[j] !== -1 || !pasable(nx, ny)) continue;
        dist[j] = dist[i] + 1;
        cola[fin++] = j;
      }
    }
    return dist;
  }

  /** Primer paso del camino más corto de `desde` a `hasta`. `evitar` solo se usa si no hay otra salida. */
  function pasoHacia(ancho, alto, pasable, desde, hasta, evitar = null) {
    const dist = bfs(ancho, alto, pasable, hasta);
    let mejor = null, mejorD = Infinity, respaldo = null;
    for (const d of ORDEN_DIRS) {
      const x = desde.c + DIRS[d].dc, y = desde.f + DIRS[d].df;
      if (x < 0 || y < 0 || x >= ancho || y >= alto || !pasable(x, y)) continue;
      const v = dist[y * ancho + x];
      if (v < 0) continue;
      if (d === evitar) { respaldo = d; continue; }
      if (v < mejorD) { mejorD = v; mejor = d; }
    }
    return mejor || respaldo;
  }

  /**
   * Movimiento de celda en celda con progreso continuo.
   * Una entidad es { c, f, dir, t, vel, mira }: está entre (c,f) y la celda
   * vecina en `dir`, con avance t ∈ [0,1). En cada centro de celda decide.
   * @param deseada  nombre de dirección, null o función (ent) => dirección (IA)
   * @param continuar  true: sigue recto si no hay orden (laberinto);
   *                   false: se detiene en el centro (rescate).
   * @returns número de celdas a las que llegó en este paso.
   */
  function avanzar(ent, deseada, puedePasar, dt, continuar = true) {
    let resto = Math.max(0, ent.vel * dt);
    let llegadas = 0;
    const libre = (d) => !!d && !!DIRS[d] && puedePasar(ent.c + DIRS[d].dc, ent.f + DIRS[d].df);
    const pedir = () => (typeof deseada === 'function' ? deseada(ent) : deseada);
    // Media vuelta inmediata: el jugador puede girar 180° sin esperar al centro.
    if (typeof deseada === 'string' && ent.dir && ent.t > 0 && deseada === OPUESTA[ent.dir]) {
      const d = DIRS[ent.dir];
      ent.c += d.dc; ent.f += d.df; ent.t = 1 - ent.t; ent.dir = deseada; ent.mira = deseada;
    }
    for (let guarda = 0; resto > 1e-9 && guarda < 6; guarda++) {
      if (ent.t <= 0) {
        ent.t = 0;
        const quiero = pedir();
        if (libre(quiero)) ent.dir = quiero;
        else if (!(continuar && libre(ent.dir))) { ent.dir = null; break; }
        ent.mira = ent.dir;
      }
      const falta = 1 - ent.t;
      if (resto < falta) { ent.t += resto; resto = 0; }
      else {
        resto -= falta;
        const d = DIRS[ent.dir];
        ent.c += d.dc; ent.f += d.df; ent.t = 0; llegadas++;
      }
    }
    return llegadas;
  }

  /** Posición continua en unidades de celda. */
  function posicion(ent) {
    const d = ent.dir ? DIRS[ent.dir] : null;
    return d ? { x: ent.c + d.dc * ent.t, y: ent.f + d.df * ent.t } : { x: ent.c, y: ent.f };
  }
  /** Celda más cercana a la entidad. */
  function celdaActual(ent) {
    const p = posicion(ent);
    return { c: Math.round(p.x), f: Math.round(p.y) };
  }
  /** Colisión circular entre dos entidades (radio en celdas). */
  function chocan(a, b, radio = 0.6) {
    const p = posicion(a), q = posicion(b);
    return Math.hypot(p.x - q.x, p.y - q.y) < radio;
  }

  /** Direcciones transitables sin dar media vuelta (salvo callejón sin salida). */
  function opcionesDe(ent, pasable) {
    const ops = ORDEN_DIRS.filter((d) => d !== OPUESTA[ent.dir] && pasable(ent.c + DIRS[d].dc, ent.f + DIRS[d].df));
    if (!ops.length && ent.dir) {
      const r = OPUESTA[ent.dir];
      if (pasable(ent.c + DIRS[r].dc, ent.f + DIRS[r].df)) return [r];
    }
    return ops;
  }

  /** Opción que acerca (o aleja) más a un objetivo, por distancia euclídea. */
  function mejorOpcion(opciones, desde, objetivo, alejarse = false) {
    let mejor = null, valor = alejarse ? -Infinity : Infinity;
    for (const d of opciones) {
      const x = desde.c + DIRS[d].dc - objetivo.c, y = desde.f + DIRS[d].df - objetivo.f;
      const v = x * x + y * y;
      if (alejarse ? v > valor : v < valor) { valor = v; mejor = d; }
    }
    return mejor;
  }

  /* ---------- Laberinto de Cartago: mapas propios (21 × 15) ----------
   * '#' cuadra (techos coloniales) · 'T' árboles del parque · '~' río ·
   * '=' vía férrea · '.' calle con gota · 'K' kit · ' ' calle sin gota ·
   * 'p' sendero del parque · 'E' epicentro (salen las réplicas) · 'J' inicio. */
  const MAPAS_LABERINTO = [
    {
      nombre: 'Centro histórico',
      lema: 'Calles del centro y el parque principal',
      consejo: 'Durante un sismo: <b>agáchate, cúbrete y sujétate</b>. Aléjate de ventanas, vidrios y objetos que puedan caer.',
      filas: [
        '#####################',
        '#K.................K#',
        '#.#####.##.##.##.##.#',
        '#.#####.##.##.##.##.#',
        '#................##.#',
        '#.##.##.TTpTT.##.##.#',
        '#.##.##.TTpTT.##.##.#',
        '#.......ppEpp.......#',
        '#.##.##.TTpTT.##.##.#',
        '#.##.##.TTpTT.##.##.#',
        '#.##................#',
        '#.##.##.##.##.#####.#',
        '#.##.##.##.##.#####.#',
        '#K........J........K#',
        '~~~~~~~~~~~~~~~~~~~~~',
      ],
      hitos: [
        { c: 2, f: 2, an: 5, al: 2, icono: '⛪', texto: 'Catedral' },
        { c: 17, f: 2, an: 2, al: 5, icono: '🏥', texto: 'Hospital' },
        { c: 2, f: 8, an: 2, al: 5, icono: '🏫', texto: 'Colegio' },
        { c: 14, f: 11, an: 5, al: 2, icono: '🛍️', texto: 'Mercado' },
      ],
    },
    {
      nombre: 'Barrio junto al río La Vieja',
      lema: 'Malecón, cuadras largas y la orilla del río',
      consejo: 'Ten listo un <b>kit de emergencia</b>: agua, linterna, radio, botiquín, pito, copia de documentos y alimentos no perecederos.',
      filas: [
        '~####################',
        '~K.................K#',
        '~.###.####.####.###.#',
        '~.###.####.####.###.#',
        '~...............###.#',
        '~.###.##TTpTT##.###.#',
        '~.###.##TTpTT##.###.#',
        '~.......ppEpp.......#',
        '~.###.##TTpTT##.###.#',
        '~.###.##TTpTT##.###.#',
        '~.###...............#',
        '~.###.####.####.###.#',
        '~.###.####.####.###.#',
        '~K........J........K#',
        '~~~~~~~~~~~~~~~~~~~~~',
      ],
      hitos: [
        { c: 6, f: 2, an: 4, al: 2, icono: '🧵', texto: 'Bordados' },
        { c: 16, f: 2, an: 3, al: 5, icono: '🏥', texto: 'Hospital' },
        { c: 2, f: 8, an: 3, al: 5, icono: '🏫', texto: 'Colegio' },
        { c: 11, f: 11, an: 4, al: 2, icono: '🚒', texto: 'Bomberos' },
      ],
    },
    {
      nombre: 'Estación del ferrocarril',
      lema: 'Zona norte, vía férrea y río al oriente',
      consejo: 'Cartago está en zona de <b>amenaza sísmica alta</b>: conoce la ruta de evacuación de tu casa y del colegio, y acuerda un punto de encuentro con tu familia.',
      filas: [
        '####################~',
        '#K.................K~',
        '#.###.###.####.####.~',
        '#.###.###.####.####.~',
        '#...................~',
        '#.#.###.TTpTT.###.#.~',
        '#.#.###.TTpTT.###.#.~',
        '#.......ppEpp.......~',
        '#.###.TTTTpTTTT.###.~',
        '#.###.TTTTpTTTT.###.~',
        '#...................~',
        '#.##.###.###.###.##.~',
        '#.##.###.###.###.##.~',
        '#K........J........K~',
        '====================~',
      ],
      hitos: [
        { c: 10, f: 2, an: 4, al: 2, icono: '🚉', texto: 'Estación' },
        { c: 15, f: 2, an: 4, al: 2, icono: '🏛️', texto: 'Museo' },
        { c: 9, f: 11, an: 3, al: 2, icono: '📻', texto: 'Emisora' },
      ],
    },
  ];

  /** Las cuatro réplicas: ondas sísmicas reales, cada una con su forma de moverse. */
  const REPLICAS = [
    { tipo: 'P', nombre: 'Onda P', rol: 'directa', color: '#a78bfa', vel: 1.0, espera: 0.6 },
    { tipo: 'S', nombre: 'Onda S', rol: 'emboscada', color: '#4ade80', vel: 0.95, espera: 3.5 },
    { tipo: 'L', nombre: 'Onda Love', rol: 'errática', color: '#fbbf24', vel: 0.9, espera: 6.5 },
    { tipo: 'R', nombre: 'Onda Rayleigh', rol: 'patrulla', color: '#38bdf8', vel: 0.92, espera: 9.5 },
  ];

  /** Convierte un mapa de texto en estructura de juego. */
  function parsearMapa(def) {
    const filas = def.filas;
    const alto = filas.length, ancho = filas[0].length;
    const tipo = new Array(ancho * alto);
    const bloqueo = new Uint8Array(ancho * alto);
    const gotas = new Set();
    const kits = [];
    let inicio = null, epicentro = null;
    for (let f = 0; f < alto; f++) {
      for (let c = 0; c < ancho; c++) {
        const i = f * ancho + c;
        const ch = filas[f][c] || '#';
        switch (ch) {
          case '.': gotas.add(i); tipo[i] = 'calle'; break;
          case 'K': kits.push(i); tipo[i] = 'calle'; break;
          case 'J': inicio = { c, f }; tipo[i] = 'calle'; break;
          case ' ': tipo[i] = 'calle'; break;
          case 'E': epicentro = { c, f }; tipo[i] = 'sendero'; break;
          case 'p': tipo[i] = 'sendero'; break;
          default: tipo[i] = ch; bloqueo[i] = 1; // '#', 'T', '~', '='
        }
      }
    }
    const pasable = (c, f) => c >= 0 && f >= 0 && c < ancho && f < alto && !bloqueo[f * ancho + c];
    return {
      nombre: def.nombre, lema: def.lema, consejo: def.consejo, hitos: def.hitos || [],
      ancho, alto, tipo, bloqueo, gotas, kits, inicio, epicentro, pasable,
      ruta: [{ c: 1, f: 1 }, { c: ancho - 2, f: 1 }, { c: ancho - 2, f: alto - 2 }, { c: 1, f: alto - 2 }],
    };
  }

  /**
   * IA de las réplicas, decidida en cada centro de celda. No dan media vuelta
   * salvo en un callejón. Si están calmadas, huyen del jugador.
   *   P directa   → camino más corto (BFS) hasta el jugador.
   *   S emboscada → apunta 4 celdas por delante del jugador.
   *   L errática  → 55 % al azar, 45 % hacia el jugador.
   *   R patrulla  → recorre las esquinas; si el jugador está cerca, lo sigue.
   */
  function decidirReplica(rep, jug, mapa, azar = Math.random) {
    const ops = opcionesDe(rep, mapa.pasable);
    if (ops.length <= 1) return ops[0] || null;
    const pj = celdaActual(jug);
    if (rep.calmada) return azar() < 0.25 ? ops[Math.floor(azar() * ops.length)] : mejorOpcion(ops, rep, pj, true);
    switch (rep.tipo) {
      case 'P': {
        const d = pasoHacia(mapa.ancho, mapa.alto, mapa.pasable, rep, pj, OPUESTA[rep.dir]);
        return ops.includes(d) ? d : mejorOpcion(ops, rep, pj);
      }
      case 'S': {
        if (dist2(rep, pj) < 9) return mejorOpcion(ops, rep, pj);
        const m = DIRS[jug.mira] || DIRS.izq;
        return mejorOpcion(ops, rep, { c: pj.c + m.dc * 4, f: pj.f + m.df * 4 });
      }
      case 'L':
        return azar() < 0.55 ? ops[Math.floor(azar() * ops.length)] : mejorOpcion(ops, rep, pj);
      default: { // 'R'
        const ruta = rep.ruta || mapa.ruta;
        if (dist2(rep, pj) < 25 || !ruta || !ruta.length) return mejorOpcion(ops, rep, pj);
        rep.iRuta = rep.iRuta || 0;
        let w = ruta[rep.iRuta % ruta.length];
        if (dist2(rep, w) < 5) { rep.iRuta = (rep.iRuta + 1) % ruta.length; w = ruta[rep.iRuta]; }
        return mejorOpcion(ops, rep, w);
      }
    }
  }

  /** Reparte las preguntas que quedan entre los niveles que faltan. */
  function repartirCuota(restantes, nivelesRestantes) {
    if (restantes <= 0) return 0;
    return Math.ceil(restantes / Math.max(1, nivelesRestantes));
  }

  /* ---------- Brigada de rescate: generación de niveles ---------- */
  const CELDA = Object.freeze({ LIBRE: 0, FIRME: 1, ESCOMBRO: 2 });
  const TIPOS_PODER = ['alcance', 'pulsos', 'velocidad', 'escudo'];

  /**
   * Genera un nivel: borde y columnas estructurales firmes, escombros al azar,
   * zona de inicio despejada en L, salida en la esquina opuesta, personas,
   * cajas de conocimiento y potenciadores ocultos bajo escombros, peligros en
   * celdas libres lejanas.
   */
  function generarNivelRescate(op = {}) {
    const ancho = op.ancho || 15, alto = op.alto || 13;
    const azar = crearAzar(op.semilla || 1);
    const densidad = op.densidad == null ? 0.55 : op.densidad;
    const I = (c, f) => f * ancho + c;
    const aCelda = (i) => ({ c: i % ancho, f: Math.floor(i / ancho) });
    const celdas = new Uint8Array(ancho * alto);
    for (let f = 0; f < alto; f++) {
      for (let c = 0; c < ancho; c++) {
        if (c === 0 || f === 0 || c === ancho - 1 || f === alto - 1 || (c % 2 === 0 && f % 2 === 0)) celdas[I(c, f)] = CELDA.FIRME;
      }
    }
    const inicio = { c: 1, f: 1 };
    const salida = { c: ancho - 2, f: alto - 2 };
    const seguras = new Set([I(1, 1), I(2, 1), I(3, 1), I(1, 2), I(1, 3), I(salida.c, salida.f)]);
    for (let i = 0; i < celdas.length; i++) {
      if (celdas[i] === CELDA.LIBRE && !seguras.has(i) && azar() < densidad) celdas[i] = CELDA.ESCOMBRO;
    }
    const pasaTodo = (c, f) => celdas[I(c, f)] !== CELDA.FIRME;
    const dist = bfs(ancho, alto, pasaTodo, inicio);
    const escombros = [];
    for (let i = 0; i < celdas.length; i++) if (celdas[i] === CELDA.ESCOMBRO && dist[i] >= 0) escombros.push(i);
    const candidatos = barajar(escombros.filter((i) => dist[i] >= 4), azar);
    const usados = new Set();
    const tomar = (filtro) => {
      for (const i of candidatos) if (!usados.has(i) && filtro(i)) { usados.add(i); return i; }
      return -1;
    };

    // Personas atrapadas, separadas entre sí cuando se puede.
    const personas = [];
    for (let k = 0; k < (op.personas || 3); k++) {
      let i = tomar((j) => personas.every((p) => Math.abs(p.c - (j % ancho)) + Math.abs(p.f - Math.floor(j / ancho)) >= 4));
      if (i < 0) i = tomar(() => true);
      if (i < 0) break;
      personas.push(aCelda(i));
    }
    // Cajas de conocimiento: la primera, cerca del inicio (así siempre hay una pregunta temprana).
    const cajas = [];
    const nCajas = op.cajas || 0;
    if (nCajas > 0) {
      const cerca = barajar(escombros.filter((i) => dist[i] >= 2 && dist[i] <= 5 && !usados.has(i)), azar)[0];
      if (cerca !== undefined) { usados.add(cerca); cajas.push(aCelda(cerca)); }
    }
    while (cajas.length < nCajas) {
      const i = tomar(() => true);
      if (i < 0) break;
      cajas.push(aCelda(i));
    }
    // Potenciadores directos: el primero da un pulso extra y el segundo, más alcance.
    const potenciadores = [];
    for (let k = 0; k < (op.potenciadores || 0); k++) {
      const i = tomar(() => true);
      if (i < 0) break;
      const tipo = k === 0 ? 'pulsos' : k === 1 ? 'alcance' : TIPOS_PODER[Math.floor(azar() * TIPOS_PODER.length)];
      potenciadores.push({ ...aCelda(i), tipo });
    }
    // Peligros en celdas libres lejanas (si no hay, se abre un hueco).
    const peligros = [];
    const tipos = [];
    const pel = op.peligros || {};
    for (const t of ['gas', 'cable', 'replica']) for (let k = 0; k < (pel[t] || 0); k++) tipos.push(t);
    const ocupadas = new Set();
    for (const tipo of tipos) {
      const libres = [];
      for (let i = 0; i < celdas.length; i++) {
        if (celdas[i] === CELDA.LIBRE && dist[i] >= 7 && !seguras.has(i) && !ocupadas.has(i)) libres.push(i);
      }
      let i = barajar(libres, azar)[0];
      if (i === undefined) {
        i = tomar((j) => dist[j] >= 7);
        if (i < 0) continue;
        celdas[i] = CELDA.LIBRE;
      }
      const { c, f } = aCelda(i);
      const vecinoLibre = ORDEN_DIRS.some((d) => celdas[I(c + DIRS[d].dc, f + DIRS[d].df)] === CELDA.LIBRE);
      if (!vecinoLibre) {
        for (const d of ORDEN_DIRS) {
          const j = I(c + DIRS[d].dc, f + DIRS[d].df);
          if (celdas[j] === CELDA.ESCOMBRO && !usados.has(j)) { celdas[j] = CELDA.LIBRE; usados.add(j); break; }
        }
      }
      ocupadas.add(i);
      peligros.push({ c, f, tipo });
    }
    return { ancho, alto, celdas, inicio, salida, personas, cajas, potenciadores, peligros };
  }

  /**
   * Celdas que alcanza un pulso en cruz. Cada brazo avanza `alcance` celdas,
   * se detiene ANTES de un muro firme y se detiene EN el primer escombro (que
   * se abre). Incluye siempre la celda central.
   */
  function alcanceCruz(nivel, c, f, alcance) {
    const { ancho, alto, celdas } = nivel;
    const res = [{ c, f, escombro: celdas[f * ancho + c] === CELDA.ESCOMBRO }];
    for (const d of ORDEN_DIRS) {
      const { dc, df } = DIRS[d];
      for (let k = 1; k <= alcance; k++) {
        const x = c + dc * k, y = f + df * k;
        if (x < 0 || y < 0 || x >= ancho || y >= alto) break;
        const v = celdas[y * ancho + x];
        if (v === CELDA.FIRME) break;
        res.push({ c: x, f: y, escombro: v === CELDA.ESCOMBRO });
        if (v === CELDA.ESCOMBRO) break;
      }
    }
    return res;
  }

  /** Acumula aciertos, temas, competencias y detalle de las preguntas respondidas. */
  function crearMarcador(cfg, juego) {
    const m = { aciertos: 0, total: 0, segundos: 0, porTema: {}, porCompetencia: {}, detalle: [] };
    const sumarEn = (tabla, clave, ok) => {
      if (!clave) return;
      const t = tabla[clave] || (tabla[clave] = { aciertos: 0, total: 0 });
      t.total++;
      if (ok) t.aciertos++;
    };
    return {
      get aciertos() { return m.aciertos; },
      get total() { return m.total; },
      get segundos() { return m.segundos; },
      registrar(p, r) {
        const ok = !!(r && r.acierto);
        m.total++;
        if (ok) m.aciertos++;
        m.segundos += Math.max(0, Number(r && r.segundos) || 0);
        sumarEn(m.porTema, p && p.tema, ok);
        sumarEn(m.porCompetencia, p && p.competencia, ok);
        m.detalle.push({ id: p && p.id, acierto: ok });
      },
      resultado({ puntaje = 0, duracion_s = 0, extra = {} } = {}) {
        return {
          juego, jugador: (cfg && cfg.jugador) || '', aciertos: m.aciertos, total: m.total,
          puntaje: Math.round(puntaje), duracion_s: Math.max(0, Math.round(duracion_s)),
          porTema: m.porTema, porCompetencia: m.porCompetencia, detalle: m.detalle.slice(), extra,
        };
      },
    };
  }

  /* ==========================================================================
   *  2. AUDIO SINTETIZADO (Web Audio API, sin archivos externos)
   *
   *  Cadena de audio:
   *    efectos ─► bus «efectos» ─┐
   *    música  ─► filtro ─► bus «música» ─┴─► compresor maestro ─► salida
   *
   *  - El AudioContext se crea o reanuda SOLO tras un gesto del usuario
   *    (pointerdown / keydown / touchend), como exigen los navegadores.
   *  - Si el núcleo expone un módulo de audio compartido en `api.audio`
   *    (contexto() y destino('musica'|'efectos')), se usan su contexto y sus
   *    buses; así el control global 🔊/🔇 y los volúmenes del núcleo mandan.
   *    Si no existe, se usa este motor local con sus propias preferencias.
   *  - Silencio global: api.silencio() / api.sonidoActivo() (botón 🔊 del núcleo).
   *  - Música chiptune ORIGINAL (melodías compuestas para esta app) con un
   *    secuenciador de anticipación (lookahead): programa las notas ~0,12 s
   *    antes en el reloj del AudioContext, así no hay saltos aunque el cuadro
   *    de animación se retrase.
   *  - Todas las envolventes empiezan y terminan en cero (sin chasquidos).
   * ========================================================================== */
  const CLAVE_AUDIO = 'cartagoviva360.arcade.audio';
  const limitar01 = (x) => Math.max(0, Math.min(1, x));
  const PREF_AUDIO_BASE = { musica: 0.42, efectos: 0.85, musicaOn: true };
  function leerPrefAudio() {
    try {
      const v = JSON.parse(localStorage.getItem(CLAVE_AUDIO) || '{}') || {};
      const num = (x, d) => (Number.isFinite(x) ? limitar01(x) : d);
      return { musica: num(v.musica, PREF_AUDIO_BASE.musica), efectos: num(v.efectos, PREF_AUDIO_BASE.efectos), musicaOn: v.musicaOn !== false };
    } catch (e) { return { ...PREF_AUDIO_BASE }; }
  }
  function guardarPrefAudio(p) {
    try { localStorage.setItem(CLAVE_AUDIO, JSON.stringify(p)); } catch (e) { /* sin almacenamiento */ }
  }

  /** 'A4' → 69 (MIDI); acepta sostenidos (#) y bemoles (b). null = silencio. */
  function notaMidi(txt) {
    if (txt == null || txt === '.' || txt === '-') return null;
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(txt);
    if (!m) throw new Error(`Nota no válida: ${txt}`);
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
    const alt = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
    return 12 * (Number(m[3]) + 1) + base + alt;
  }
  const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /**
   * Partituras ORIGINALES (compuestas para Cartago Viva 360; no derivan de
   * ningún juego comercial). Pasos de corchea: 8 por compás, 8 compases.
   * melodia: 'NOTA:duración' separados por espacios; '.' = silencio.
   * raices: nota grave de cada compás; patronBajo: semitonos sobre la raíz.
   */
  const TEMAS_MUSICA = {
    // «Calles de Cartago»: alegre, en La menor ↔ Do mayor, con aire de bambuco en el bajo.
    laberinto: {
      bpm: 132,
      melodia: `
        A4:2 C5:1 E5:1 A5:2 G5:1 E5:1 | F5:2 E5:1 C5:1 A4:3 .:1 |
        G4:1 C5:1 E5:1 G5:1 E5:2 D5:1 C5:1 | D5:3 B4:1 G4:2 .:2 |
        A4:1 B4:1 C5:1 E5:1 D5:2 C5:1 B4:1 | C5:2 A4:1 F4:1 A4:2 C5:2 |
        B4:1 D5:1 G5:1 F5:1 E5:2 D5:2 | E5:2 G#4:2 B4:2 E5:2`,
      raices: ['A2', 'F2', 'C3', 'G2', 'A2', 'F2', 'G2', 'E2'],
      patronBajo: [0, 12, null, 7, 0, 12, 7, null],
      bateria: { bombo: [0, 3, 4], caja: [2, 6], plato: [1, 3, 5, 7] },
      onda: 'pulso25',
    },
    // «Brigada en marcha»: decidida, en Re menor, bajo en corcheas constantes.
    brigada: {
      bpm: 140,
      melodia: `
        D5:1 D5:1 F5:1 A5:1 G5:2 F5:1 E5:1 | D5:2 Bb4:2 F4:1 Bb4:1 D5:2 |
        E5:1 G5:1 E5:1 C5:1 D5:1 E5:1 G5:2 | A5:3 G5:1 E5:2 C#5:2 |
        D5:1 F5:1 A5:1 D6:1 C6:2 A5:2 | Bb5:2 A5:1 G5:1 D5:2 G5:2 |
        A5:1 G5:1 F5:1 E5:1 F5:1 E5:1 D5:1 C#5:1 | E5:4 A4:4`,
      raices: ['D2', 'Bb1', 'C2', 'A1', 'D2', 'G1', 'A1', 'A1'],
      patronBajo: [0, 0, 12, 0, 0, 0, 12, 7],
      bateria: { bombo: [0, 4, 5], caja: [2, 6], plato: [0, 1, 2, 3, 4, 5, 6, 7] },
      onda: 'pulso12',
    },
  };

  /** Convierte una partitura en eventos { paso, dur, midi, voz } (bucle de 64 pasos). */
  function compilarTema(t) {
    const ev = [];
    let paso = 0;
    t.melodia.split(/[\s|]+/).filter(Boolean).forEach((tok) => {
      const [n, d] = tok.split(':');
      const dur = Number(d) || 1;
      const midi = notaMidi(n);
      if (midi != null) ev.push({ paso, dur, midi, voz: 'lead' });
      paso += dur;
    });
    const largo = t.raices.length * 8;
    if (paso !== largo) throw new Error(`Tema descuadrado: ${paso} pasos de melodía, ${largo} esperados`);
    t.raices.forEach((r, c) => {
      const raiz = notaMidi(r);
      t.patronBajo.forEach((s, i) => { if (s != null) ev.push({ paso: c * 8 + i, dur: 1, midi: raiz + s, voz: 'bajo' }); });
      Object.entries(t.bateria).forEach(([voz, pasos]) => pasos.forEach((i) => ev.push({ paso: c * 8 + i, dur: 1, midi: null, voz })));
    });
    const porPaso = Array.from({ length: largo }, () => []);
    ev.forEach((e) => porPaso[e.paso].push(e));
    return { bpm: t.bpm, largo, porPaso, onda: t.onda };
  }

  /** Jingles cortos ORIGINALES: [nota, pulsos] a un tempo dado. */
  const JINGLES = {
    listo: { bpm: 200, notas: [['E5', 1], ['G5', 1], ['C6', 2]], bajo: ['C3', 4] },
    nivel: { bpm: 168, notas: [['C5', 1], ['E5', 1], ['G5', 1], ['C6', 2], ['B5', 1], ['C6', 1], ['E6', 3]], bajo: ['C3', 4, 'G2', 2, 'C3', 4] },
    victoria: { bpm: 150, notas: [['G4', 1], ['C5', 1], ['E5', 1], ['G5', 2], ['E5', 1], ['G5', 1], ['A5', 1], ['B5', 1], ['C6', 4]], bajo: ['C3', 3, 'A2', 3, 'F2', 2, 'G2', 2, 'C3', 4] },
    gameover: { bpm: 96, notas: [['E5', 1], ['D5', 1], ['C5', 1], ['B4', 1], ['A4', 2], ['G#4', 1], ['A4', 3]], bajo: ['A2', 4, 'E2', 3, 'A1', 4] },
  };

  function crearSinte(api, idJuego = 'arcade') {
    const pref = leerPrefAudio();
    // Módulo de audio compartido del núcleo (Audio360 en js/juegos.js):
    // contexto(), destino('musica'|'efectos'), activo(), musicaEnJuego(id, v).
    const compartido = api && api.audio && typeof api.audio.contexto === 'function' ? api.audio : null;
    let ac = null, propio = false, nodos = null, ruidoBuf = null, ondas = {};
    let desbloqueado = false, usaNucleo = false;
    // Música on/off de ESTE juego: en las preferencias del núcleo si existen
    // (localStorage 'cv360.audio'); si no, en la clave local del arcade.
    const musicaOn = () => {
      try { if (compartido && typeof compartido.musicaEnJuego === 'function') return compartido.musicaEnJuego(idJuego) !== false; } catch (e) { /* usa la local */ }
      return pref.musicaOn;
    };
    const fijarMusicaOn = (v) => {
      try { if (compartido && typeof compartido.musicaEnJuego === 'function') { compartido.musicaEnJuego(idJuego, v); return; } } catch (e) { /* usa la local */ }
      pref.musicaOn = v; guardarPrefAudio(pref);
    };

    const mudo = () => {
      try {
        if (compartido && typeof compartido.activo === 'function') return !compartido.activo();
        if (api && typeof api.silencio === 'function') return !!api.silencio();
        if (api && typeof api.sonidoActivo === 'function') return !api.sonidoActivo();
      } catch (e) { /* sin estado de silencio */ }
      return false;
    };

    /** Crea la cadena de nodos (una vez por contexto). */
    function montar(a) {
      const comp = a.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4;
      comp.attack.value = 0.004; comp.release.value = 0.22;
      const maestro = a.createGain(); maestro.gain.value = 0.9;
      const dFx = compartido && typeof compartido.destino === 'function' ? compartido.destino('efectos') : null;
      const dMu = compartido && typeof compartido.destino === 'function' ? compartido.destino('musica') : null;
      usaNucleo = !!(dFx && dMu); // los buses del núcleo ya aplican volumen y silencio
      const efectos = a.createGain(); efectos.gain.value = usaNucleo ? 1 : pref.efectos;
      const musica = a.createGain(); musica.gain.value = 0; // sube al empezar a sonar
      const filtroMus = a.createBiquadFilter(); filtroMus.type = 'lowpass'; filtroMus.frequency.value = 14000; filtroMus.Q.value = 0.7;
      filtroMus.connect(musica);
      if (usaNucleo) {
        efectos.connect(dFx); musica.connect(dMu); // el núcleo aplica volumen y compresión
      } else {
        efectos.connect(comp); musica.connect(comp); comp.connect(maestro); maestro.connect(a.destination);
      }
      // Ondas de pulso (25 % y 12,5 %): timbre «8 bits» característico.
      const pulso = (ancho) => {
        // Serie de Fourier de un pulso de ancho «ancho» (createPeriodicWave normaliza).
        const n = 32, re = new Float32Array(n), im = new Float32Array(n);
        for (let k = 1; k < n; k++) { re[k] = (2 / (k * Math.PI)) * Math.sin(2 * k * Math.PI * ancho); im[k] = (2 / (k * Math.PI)) * (1 - Math.cos(2 * k * Math.PI * ancho)); }
        return a.createPeriodicWave(re, im);
      };
      try { ondas = { pulso25: pulso(0.25), pulso12: pulso(0.125) }; } catch (e) { ondas = {}; }
      nodos = { efectos, musica, filtroMus };
    }

    /** Obtiene el contexto; solo lo CREA si `crear` (dentro de un gesto). */
    function contexto(crear = false) {
      if (typeof window === 'undefined') return null;
      if (!ac) {
        if (!crear) return null;
        try {
          if (compartido) {
            ac = compartido.contexto() || null; // null si el núcleo aún no registró el gesto
            if (!ac) return null;
          } else {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            ac = new AC(); propio = true;
          }
          montar(ac);
        } catch (e) { ac = null; nodos = null; return null; }
      }
      if (ac.state === 'suspended' && crear && propio) ac.resume().catch(() => {});
      return ac;
    }
    /** Contexto listo para sonar ahora (existe y está corriendo). */
    const vivo = () => {
      if (!ac && desbloqueado && compartido) contexto(true); // el núcleo pudo crear su contexto después
      return ac && nodos && ac.state !== 'closed' && !mudo() ? ac : null;
    };

    // Desbloqueo por gesto del usuario.
    const alGesto = () => { desbloqueado = true; contexto(true); };
    const GESTOS = ['pointerdown', 'keydown', 'touchend'];
    if (typeof window !== 'undefined' && window.addEventListener) GESTOS.forEach((g) => window.addEventListener(g, alGesto, true));

    /* ---------- Generadores básicos ---------- */
    function ondaDe(o, tipo) {
      if (ondas[tipo]) o.setPeriodicWave(ondas[tipo]);
      else o.type = tipo.startsWith('pulso') ? 'square' : tipo;
    }
    /** Nota con envolvente ADSR simple (ataque lineal, liberación exponencial suave). */
    function voz(a, destino, { frec, en = 0, dur = 0.12, tipo = 'square', vol = 0.1, hasta = null, ataque = 0.006, vibrato = 0 }) {
      const t0 = a.currentTime + en;
      const o = a.createOscillator(), g = a.createGain();
      ondaDe(o, tipo);
      o.frequency.setValueAtTime(frec, t0);
      if (hasta) o.frequency.exponentialRampToValueAtTime(Math.max(20, hasta), t0 + dur);
      if (vibrato) {
        const lfo = a.createOscillator(), lg = a.createGain();
        lfo.frequency.value = 7; lg.gain.value = frec * vibrato;
        lfo.connect(lg); lg.connect(o.frequency);
        lfo.start(t0); lfo.stop(t0 + Math.max(ataque, dur * 0.7) + 7 * Math.max(0.012, dur * 0.18));
      }
      const tCaida = t0 + Math.max(ataque, dur * 0.7), tau = Math.max(0.012, dur * 0.18);
      const tFin = tCaida + 7 * tau; // e^-7 ≈ 0,1 %: se detiene ya en silencio
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + ataque);
      g.gain.setTargetAtTime(0, tCaida, tau);
      o.connect(g); g.connect(destino);
      o.start(t0); o.stop(tFin);
    }
    function bufRuido(a) {
      if (!ruidoBuf || ruidoBuf.sampleRate !== a.sampleRate) {
        ruidoBuf = a.createBuffer(1, Math.floor(a.sampleRate * 1.5), a.sampleRate);
        const d = ruidoBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      return ruidoBuf;
    }
    /** Ruido filtrado con barrido de frecuencia (explosiones, derrumbes, platillos). */
    function ruido(a, destino, { en = 0, dur = 0.3, vol = 0.2, tipo = 'lowpass', desde = 1200, hasta = null, q = 0.8, ataque = 0.004 }) {
      const t0 = a.currentTime + en;
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = bufRuido(a); s.loop = true;
      f.type = tipo; f.Q.value = q;
      f.frequency.setValueAtTime(desde, t0);
      if (hasta) f.frequency.exponentialRampToValueAtTime(Math.max(30, hasta), t0 + dur);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + ataque);
      g.gain.setTargetAtTime(0, t0 + ataque, dur / 4);
      s.connect(f); f.connect(g); g.connect(destino);
      s.start(t0, Math.random() * 0.5); s.stop(t0 + ataque + 7 * (dur / 4));
    }
    /** Ejecuta un efecto si el audio está disponible (nunca lanza errores). */
    const fx = (fn) => (...args) => {
      const a = vivo();
      if (!a) return;
      try { fn(a, nodos.efectos, ...args); } catch (e) { /* sin audio: no pasa nada */ }
    };
    const arpegio = (a, d, notas, paso, op) => notas.forEach((f, i) => voz(a, d, { ...op, frec: f, en: (op.en || 0) + i * paso }));

    /* ---------- Secuenciador de música ---------- */
    const musica = (() => {
      const temas = {};
      let tema = null, nombre = '', paso = 0, tSig = 0, timer = 0, sonando = false;
      let modo = 'normal', atenuada = false;
      const objetivoVol = () => (mudo() || !musicaOn() ? 0 : (usaNucleo ? 1 : pref.musica) * (atenuada ? 0.28 : 1));
      function aplicarVolumen(rapido = false) {
        if (!ac || !nodos) return;
        const v = sonando ? objetivoVol() : 0;
        nodos.musica.gain.setTargetAtTime(v, ac.currentTime, rapido ? 0.03 : 0.12);
        const fc = modo === 'calma' ? 1600 : 14000;
        nodos.filtroMus.frequency.setTargetAtTime(fc, ac.currentTime, 0.25);
      }
      function tocarPaso(a, i, t, dp) {
        const dest = nodos.filtroMus;
        tema.porPaso[i].forEach((e) => {
          const en = t - a.currentTime;
          if (e.voz === 'lead') {
            const m = e.midi + (modo === 'calma' ? 12 : 0);
            voz(a, dest, { frec: midiHz(m), en, dur: e.dur * dp * 0.92, tipo: modo === 'calma' ? 'triangle' : tema.onda, vol: 0.07, vibrato: e.dur >= 3 ? 0.006 : 0 });
            if (e.dur >= 2) voz(a, dest, { frec: midiHz(m + 12), en: en + 0.012, dur: e.dur * dp * 0.6, tipo: 'triangle', vol: 0.018 }); // brillo
          } else if (e.voz === 'bajo') {
            voz(a, dest, { frec: midiHz(e.midi), en, dur: dp * 0.85, tipo: 'triangle', vol: 0.16 });
          } else if (e.voz === 'bombo') {
            voz(a, dest, { frec: 150, hasta: 42, en, dur: 0.13, tipo: 'sine', vol: 0.32, ataque: 0.002 });
          } else if (e.voz === 'caja') {
            ruido(a, dest, { en, dur: 0.11, vol: 0.12, tipo: 'bandpass', desde: 1900, q: 0.9 });
            voz(a, dest, { frec: 200, hasta: 140, en, dur: 0.07, tipo: 'triangle', vol: 0.06 });
          } else if (e.voz === 'plato') {
            ruido(a, dest, { en, dur: 0.035, vol: 0.035, tipo: 'highpass', desde: 7000, q: 0.5, ataque: 0.001 });
          }
        });
      }
      function programar() {
        timer = 0;
        if (!sonando || !tema) return;
        if (typeof document !== 'undefined' && document.hidden) { parar(true); return; } // pestaña oculta
        const a = vivo();
        if (a) {
          const dp = 60 / (tema.bpm * (modo === 'tension' ? 1.14 : 1)) / 2; // duración de una corchea
          if (tSig < a.currentTime + 0.02) tSig = a.currentTime + 0.06;
          while (tSig < a.currentTime + 0.12) {
            try { tocarPaso(a, paso, tSig, dp); } catch (e) { /* nota perdida */ }
            paso = (paso + 1) % tema.largo;
            tSig += dp;
          }
        } else {
          tSig = 0;
        }
        timer = setTimeout(programar, 25);
      }
      function parar(rapido = false) {
        if (timer) { clearTimeout(timer); timer = 0; }
        sonando = false;
        tSig = 0;
        aplicarVolumen(rapido);
      }
      return {
        /** Llamada cada cuadro: decide si la música suena, se atenúa o cambia de modo. Idempotente. */
        actualizar({ tema: nom, sonar, atenuar = false, modo: md = 'normal' }) {
          if (nom && nom !== nombre) {
            if (!temas[nom]) temas[nom] = compilarTema(TEMAS_MUSICA[nom]);
            tema = temas[nom]; nombre = nom; paso = 0;
          }
          const cambioMezcla = atenuar !== atenuada || md !== modo;
          atenuada = atenuar; modo = md;
          const debe = !!sonar && !!tema && desbloqueado && musicaOn() && !mudo();
          if (debe && !sonando) {
            if (!ac || !nodos) contexto(false);
            if (!vivo()) return; // aún sin desbloquear o en silencio
            sonando = true; tSig = 0;
            aplicarVolumen();
            programar();
          } else if (!debe && sonando) {
            parar();
          } else if (cambioMezcla) {
            aplicarVolumen();
          }
        },
        reiniciar() { paso = 0; tSig = 0; },
        detener: () => parar(true),
        activa: () => musicaOn(),
        alternar() {
          const on = !musicaOn();
          fijarMusicaOn(on);
          if (!on) parar(true);
          return on;
        },
      };
    })();

    // Al ocultar la pestaña se silencia la música de inmediato.
    const alVisibilidad = () => { if (typeof document !== 'undefined' && document.hidden) musica.detener(); };
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', alVisibilidad);

    /** Toca un jingle original por el bus de efectos. */
    const jingle = fx((a, d, nombre) => {
      const j = JINGLES[nombre];
      if (!j) return;
      const pulso = 60 / j.bpm / 2;
      let t = 0;
      j.notas.forEach(([n, p]) => {
        voz(a, d, { frec: midiHz(notaMidi(n)), en: t, dur: p * pulso * 0.95, tipo: 'pulso25', vol: 0.09, vibrato: p >= 3 ? 0.008 : 0 });
        voz(a, d, { frec: midiHz(notaMidi(n) + 12), en: t + 0.01, dur: p * pulso * 0.7, tipo: 'triangle', vol: 0.025 });
        t += p * pulso;
      });
      for (let i = 0, tb = 0; i < j.bajo.length; i += 2) {
        voz(a, d, { frec: midiHz(notaMidi(j.bajo[i])), en: tb, dur: j.bajo[i + 1] * pulso * 0.9, tipo: 'triangle', vol: 0.15 });
        tb += j.bajo[i + 1] * pulso;
      }
      if (nombre === 'victoria') ruido(a, d, { en: t - 4 * pulso, dur: 1.2, vol: 0.06, tipo: 'highpass', desde: 6000, q: 0.4 });
    });

    return {
      despertar: () => contexto(true),
      musica,
      jingle,
      /** Comer una gota de saber: dos «bips» que alternan altura (n = contador). */
      gota: fx((a, d, n = 0) => {
        const f = n % 2 ? 988 : 1175;
        voz(a, d, { frec: f, hasta: f * 1.35, dur: 0.055, tipo: 'pulso25', vol: 0.035 });
      }),
      /** Recoger un objeto (kit de emergencia / caja de conocimiento). */
      kit: fx((a, d) => {
        arpegio(a, d, [523, 659, 784, 1047], 0.05, { tipo: 'pulso25', vol: 0.06, dur: 0.1 });
        voz(a, d, { frec: 2093, en: 0.2, dur: 0.25, tipo: 'sine', vol: 0.04, vibrato: 0.01 });
      }),
      /** Poder especial (calma): barrido ascendente brillante + acorde. */
      calma: fx((a, d) => {
        ruido(a, d, { dur: 0.7, vol: 0.06, tipo: 'bandpass', desde: 400, hasta: 5000, q: 4 });
        voz(a, d, { frec: 220, hasta: 880, dur: 0.6, tipo: 'sawtooth', vol: 0.035 });
        arpegio(a, d, [659, 831, 988, 1319, 1661], 0.07, { tipo: 'triangle', vol: 0.07, dur: 0.3, en: 0.25 });
      }),
      /** Réplica alcanzada (neutralizada): «zap» que sube con el combo k. */
      neutraliza: fx((a, d, k = 1) => {
        const b = 260 * Math.pow(1.26, Math.min(k, 6) - 1);
        voz(a, d, { frec: b, hasta: b * 6, dur: 0.22, tipo: 'pulso12', vol: 0.06 });
        ruido(a, d, { dur: 0.18, vol: 0.06, tipo: 'highpass', desde: 3000, hasta: 9000 });
        voz(a, d, { frec: b * 4, en: 0.16, dur: 0.18, tipo: 'triangle', vol: 0.05 });
      }),
      /** Perder una vida: glissando descendente con vibrato y golpe grave. */
      herida: fx((a, d) => {
        voz(a, d, { frec: 740, hasta: 70, dur: 1.0, tipo: 'pulso25', vol: 0.08, vibrato: 0.03 });
        voz(a, d, { frec: 110, hasta: 40, dur: 0.5, tipo: 'sine', vol: 0.22 });
        ruido(a, d, { dur: 0.6, vol: 0.08, desde: 900, hasta: 120 });
      }),
      /** Nivel superado (jingle). */
      nivel: () => jingle('nivel'),
      /** Temblor sorpresa: retumbo grave con trémolo. */
      temblor: fx((a, d) => {
        ruido(a, d, { dur: 2.2, vol: 0.2, desde: 220, hasta: 70, q: 1.2, ataque: 0.25 });
        voz(a, d, { frec: 48, hasta: 36, dur: 2.0, tipo: 'sine', vol: 0.22, ataque: 0.2, vibrato: 0.08 });
      }),
      /** Acción correcta en el juego (agacharse a tiempo, radio). */
      bien: fx((a, d) => arpegio(a, d, [784, 988, 1175, 1568], 0.06, { tipo: 'triangle', vol: 0.08, dur: 0.16 })),
      /** Colocar una carga de despeje: golpe sordo + bip de armado. */
      pulso: fx((a, d) => {
        voz(a, d, { frec: 190, hasta: 80, dur: 0.12, tipo: 'sine', vol: 0.2, ataque: 0.002 });
        voz(a, d, { frec: 1320, en: 0.05, dur: 0.06, tipo: 'pulso25', vol: 0.035 });
      }),
      /** Cuenta regresiva de la carga (urgente al final). */
      tic: fx((a, d, urg) => voz(a, d, { frec: urg ? 1900 : 1450, dur: 0.035, tipo: 'pulso25', vol: urg ? 0.03 : 0.02, ataque: 0.001 })),
      /** Explosión de la carga: ruido filtrado que se apaga + caída de grave. */
      explosion: fx((a, d) => {
        ruido(a, d, { dur: 0.9, vol: 0.4, desde: 3200, hasta: 90, q: 0.7, ataque: 0.002 });
        ruido(a, d, { dur: 0.25, vol: 0.12, tipo: 'highpass', desde: 2500, hasta: 6000, ataque: 0.001 });
        voz(a, d, { frec: 120, hasta: 32, dur: 0.75, tipo: 'sine', vol: 0.34, ataque: 0.002 });
      }),
      /** Rescatar a una persona: arpegio feliz + campanita. */
      rescate: fx((a, d) => {
        arpegio(a, d, [659, 784, 988, 1319], 0.07, { tipo: 'pulso25', vol: 0.06, dur: 0.14 });
        [1568, 1568 * 2.76].forEach((f, i) => voz(a, d, { frec: f, en: 0.3, dur: 0.6, tipo: 'sine', vol: i ? 0.015 : 0.05 }));
      }),
      /** Potenciador obtenido. */
      poder: fx((a, d) => {
        voz(a, d, { frec: 330, hasta: 1320, dur: 0.3, tipo: 'pulso12', vol: 0.05 });
        arpegio(a, d, [1047, 1319, 1568, 2093], 0.045, { tipo: 'triangle', vol: 0.06, dur: 0.12, en: 0.22 });
      }),
      /** Acción no permitida / sin poder. */
      negado: fx((a, d) => {
        voz(a, d, { frec: 196, dur: 0.09, tipo: 'pulso25', vol: 0.045 });
        voz(a, d, { frec: 147, en: 0.1, dur: 0.14, tipo: 'pulso25', vol: 0.045 });
      }),
      /** Bonificación (radio con dato curioso, combos). */
      bonus: fx((a, d) => arpegio(a, d, [1319, 1568, 1976, 2637], 0.045, { tipo: 'sine', vol: 0.06, dur: 0.12 })),
      cerrar() {
        musica.detener();
        if (typeof window !== 'undefined' && window.removeEventListener) GESTOS.forEach((g) => window.removeEventListener(g, alGesto, true));
        if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('visibilitychange', alVisibilidad);
        // Solo se cierra el contexto si es propio (el compartido es del núcleo).
        try { if (ac && propio) ac.close(); else if (nodos) { nodos.efectos.disconnect(); nodos.musica.disconnect(); } } catch (e) { /* ya cerrado */ }
        ac = null; nodos = null;
      },
    };
  }

  /* ==========================================================================
   *  3. MARCO COMÚN (DOM): escena, HUD, capas, controles, partículas
   * ========================================================================== */
  const FUENTE_EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  const FUENTE = 'Inter, system-ui, "Segoe UI", sans-serif';
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  function prefiereMenosMovimiento() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  function esTactil() {
    try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
  }
  function escaparHTML(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  }
  /** Rectángulo redondeado (compatible con navegadores sin ctx.roundRect). */
  function rrect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  /** Lienzo fuera de pantalla con la misma escala que el principal. */
  function crearSprite(anchoLog, altoLog, k, pintar) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(anchoLog * k));
    c.height = Math.max(1, Math.ceil(altoLog * k));
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    pintar(g);
    return c;
  }
  function obtenerPreguntas(api, cfg) {
    try {
      const lista = api && typeof api.preguntas === 'function' ? api.preguntas(cfg) : [];
      const max = Number(cfg && cfg.cantidad) > 0 ? Math.floor(cfg.cantidad) : 10;
      return Array.isArray(lista) ? lista.filter(Boolean).slice(0, max) : [];
    } catch (e) {
      console.warn('[JuegosArcade] No se pudieron obtener preguntas:', e);
      return [];
    }
  }
  /** ¿Hay una modal del núcleo abierta (ayuda ❓, confirmar salida)? Entonces el arcade se pausa. */
  const modalNucleoAbierta = () => typeof document !== 'undefined' && !!document.querySelector('.jg-modal-capa');
  const llamar = (fn, ...args) => { try { return typeof fn === 'function' ? fn(...args) : undefined; } catch (e) { console.warn('[JuegosArcade]', e); return undefined; } };

  /**
   * Escena (sin superposiciones):
   *   .ar-hud       fila(s) de indicadores que se parten si no caben
   *   .ar-mensaje   franja de avisos de altura FIJA (no empuja el tablero)
   *   .ar-zona      rejilla: [cruceta] [escenario con canvas] [acción]
   *                 vertical: cruceta y acción DEBAJO del tablero;
   *                 horizontal: a los lados. El canvas se escala al espacio libre.
   *   .ar-capa      inicio / pausa / entre niveles / fin: cubre la escena entera
   * El canvas se dibuja en coordenadas LÓGICAS (ancho × alto); la escala real
   * (factor = escala × devicePixelRatio) se aplica con setTransform.
   */
  function crearEscena(area, { ancho, alto, clase, color, hud, accion, etiqueta }) {
    const raiz = document.createElement('div');
    raiz.className = `ar-escena ${clase || ''}`;
    raiz.style.setProperty('--ar-color', color || '#2dd4bf');
    raiz.innerHTML = `
      <div class="ar-hud">${hud}
        <span class="ar-esp"></span>
        <button type="button" class="ar-mini" data-acc="tactil" title="Mostrar u ocultar controles táctiles" aria-label="Controles táctiles">🎮</button>
        <button type="button" class="ar-mini" data-acc="musica" title="Música on/off (M)" aria-label="Música" aria-pressed="true">🎵</button>
        <button type="button" class="ar-mini" data-acc="pausa" title="Pausa (P)" aria-label="Pausa">⏸️</button>
      </div>
      <div class="ar-mensaje" aria-live="polite"><span class="ar-aviso"></span></div>
      <div class="ar-zona">
        <div class="ar-tactil ar-tactil-dir">
          <div class="ar-dpad" role="group" aria-label="Cruceta de dirección">
            <button type="button" data-dir="arriba" aria-label="Arriba">▲</button>
            <button type="button" data-dir="izq" aria-label="Izquierda">◀</button>
            <button type="button" data-dir="der" aria-label="Derecha">▶</button>
            <button type="button" data-dir="abajo" aria-label="Abajo">▼</button>
          </div>
        </div>
        <div class="ar-escenario">
          <canvas class="ar-lienzo" role="img" aria-label="${escaparHTML(etiqueta || 'Tablero del juego')}"></canvas>
        </div>
        <div class="ar-tactil ar-tactil-acc">
          ${accion ? `<button type="button" class="ar-accion" data-accion aria-label="${escaparHTML(accion.texto)}"><span>${accion.icono}</span><small>${escaparHTML(accion.texto)}</small></button>` : ''}
        </div>
      </div>
      <div class="ar-capa" hidden><div class="ar-tarjeta" role="dialog" aria-modal="false"></div></div>`;
    area.appendChild(raiz);
    if (esTactil()) raiz.classList.add('ar-con-tactil');

    const escenario = raiz.querySelector('.ar-escenario');
    const lienzo = raiz.querySelector('.ar-lienzo');
    const ctx = lienzo.getContext('2d');
    const capa = raiz.querySelector('.ar-capa');
    const tarjeta = raiz.querySelector('.ar-tarjeta');
    const avisoEl = raiz.querySelector('.ar-aviso');
    let tAviso = 0;

    const esc = {
      raiz, escenario, lienzo, ctx, ancho, alto, escala: 1, dpr: 1, factor: 1,
      alRedimensionar: null, confirmar: null,
    };

    function ajustar() {
      // clientWidth/clientHeight: medidas de maquetación, sin las transformaciones
      // de la animación de entrada de la ventana del núcleo.
      const w = Math.max(60, escenario.clientWidth - 4), h = Math.max(60, escenario.clientHeight - 4);
      const s = Math.min(w / ancho, h / alto);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const factor = s * dpr;
      lienzo.style.width = `${Math.floor(ancho * s)}px`;
      lienzo.style.height = `${Math.floor(alto * s)}px`;
      const nw = Math.round(ancho * factor), nh = Math.round(alto * factor);
      if (lienzo.width !== nw || lienzo.height !== nh) { lienzo.width = nw; lienzo.height = nh; }
      if (Math.abs(esc.factor - factor) > 1e-6) {
        esc.escala = s; esc.dpr = dpr; esc.factor = factor;
        if (esc.alRedimensionar) esc.alRedimensionar();
      }
    }
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => ajustar()); ro.observe(escenario); }
    window.addEventListener('resize', ajustar);
    ajustar();

    esc.capa = {
      mostrar({ titulo = '', cuerpo = '', botones = [], clase: cl = '' }) {
        capa.className = `ar-capa ${cl}`;
        capa.hidden = false;
        tarjeta.innerHTML = `${titulo ? `<h2 class="ar-titulo">${titulo}</h2>` : ''}<div class="ar-cuerpo">${cuerpo}</div><div class="ar-botones"></div>`;
        tarjeta.scrollTop = 0;
        const caja = tarjeta.querySelector('.ar-botones');
        botones.forEach((b) => {
          const el = document.createElement('button');
          el.type = 'button';
          el.className = b.primario ? 'btn ar-btn' : 'btn-fantasma ar-btn';
          el.innerHTML = b.texto;
          el.addEventListener('click', () => b.accion());
          caja.appendChild(el);
        });
        const prim = botones.find((b) => b.primario) || botones[0];
        esc.confirmar = prim ? prim.accion : null;
        const primero = caja.querySelector('.btn');
        if (primero) setTimeout(() => { try { primero.focus({ preventScroll: true }); } catch (e) { /* sin foco */ } }, 40);
      },
      ocultar() { capa.hidden = true; tarjeta.innerHTML = ''; esc.confirmar = null; },
      visible: () => !capa.hidden,
    };
    esc.aviso = (html, ms = 2800) => {
      avisoEl.innerHTML = html;
      avisoEl.classList.remove('ver');
      void avisoEl.offsetWidth; // reinicia la animación
      avisoEl.classList.add('ver');
      clearTimeout(tAviso);
      tAviso = setTimeout(() => avisoEl.classList.remove('ver'), ms);
    };
    esc.destruir = () => {
      clearTimeout(tAviso);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', ajustar);
      raiz.remove();
    };
    return esc;
  }

  /** HUD: actualiza solo los valores que cambian. estado: '' | 'alerta' | 'activo'. */
  function crearHud(raiz) {
    const cache = {};
    const nodos = {};
    raiz.querySelectorAll('[data-k]').forEach((el) => { nodos[el.dataset.k] = el; });
    return {
      set(k, html, estado) {
        const el = nodos[k];
        if (!el) return;
        const clave = html + '|' + (estado || '');
        if (cache[k] === clave) return;
        cache[k] = clave;
        el.innerHTML = html;
        if (estado !== undefined) {
          const chip = el.closest('.ar-chip') || el;
          chip.classList.toggle('ar-alerta', estado === 'alerta');
          chip.classList.toggle('ar-activo', estado === 'activo');
        }
      },
    };
  }

  /**
   * Controles: teclado (flechas/WASD, Espacio, P, Enter), cruceta y botón de
   * acción táctiles, deslizar sobre el tablero. Solo captura teclas cuando el
   * juego está activo (no durante la pregunta ni con la ventana minimizada).
   * h = { activo(), modo(): 'jugando'|'capa'|'nada', dir(d, presionada), accion(), pausa(), deslizar(d), toque() }
   */
  function crearEntrada(esc, h) {
    const TECLAS = {
      ArrowUp: 'arriba', KeyW: 'arriba', ArrowDown: 'abajo', KeyS: 'abajo',
      ArrowLeft: 'izq', KeyA: 'izq', ArrowRight: 'der', KeyD: 'der',
    };
    const sostenidas = [];
    const ignorar = (e) => {
      const t = e.target;
      return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''));
    };
    const presionar = (d) => {
      const i = sostenidas.indexOf(d);
      if (i >= 0) sostenidas.splice(i, 1);
      sostenidas.push(d);
      llamar(h.dir, d, true);
    };
    const soltar = (d) => {
      const i = sostenidas.indexOf(d);
      if (i >= 0) sostenidas.splice(i, 1);
      llamar(h.dir, d, false);
    };
    const soltarTodo = () => { sostenidas.slice().forEach(soltar); };

    // Teclas FÍSICAMENTE pulsadas que el núcleo usa para responder (A, D = opciones;
    // Espacio pulsaría la opción enfocada). Antes de abrir una pregunta se espera a
    // que se suelten, para que la autorrepetición no responda sola.
    const RIESGOSAS = new Set(['KeyA', 'KeyD', 'Space']);
    const fisicas = new Set();
    let tLibre = 0;
    const ahora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

    function alBajar(e) {
      if (RIESGOSAS.has(e.code)) fisicas.add(e.code);
      if (ignorar(e) || !h.activo()) return;
      const modo = h.modo();
      const d = TECLAS[e.code];
      if (modo === 'jugando') {
        if (d) { e.preventDefault(); if (!e.repeat) presionar(d); return; }
        if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) llamar(h.accion); return; }
        if (e.code === 'KeyP') { e.preventDefault(); llamar(h.pausa); return; }
        if (e.code === 'KeyM' && !e.repeat) { e.preventDefault(); llamar(h.musica); }
      } else if (modo === 'capa') {
        const enBoton = e.target && e.target.tagName === 'BUTTON';
        if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && !enBoton && esc.confirmar) {
          e.preventDefault();
          esc.confirmar();
        } else if (e.code === 'KeyP') { e.preventDefault(); llamar(h.pausa); }
        else if (e.code === 'KeyM' && !e.repeat) { e.preventDefault(); llamar(h.musica); }
      }
    }
    function alSubir(e) {
      if (fisicas.delete(e.code) && !fisicas.size) tLibre = ahora();
      const d = TECLAS[e.code];
      if (d && sostenidas.includes(d)) soltar(d);
    }
    const alPerderFoco = () => { fisicas.clear(); tLibre = ahora(); soltarTodo(); };
    window.addEventListener('keydown', alBajar);
    window.addEventListener('keyup', alSubir);
    window.addEventListener('blur', alPerderFoco);

    /** Resuelve cuando A, D y Espacio llevan ≥150 ms sueltas (o si `cancelado()`). */
    function esperarTeclasLibres(cancelado, alEsperar) {
      return new Promise((res) => {
        const t0 = ahora();
        let avisado = false;
        const mirar = () => {
          if (cancelado() || (!fisicas.size && ahora() - tLibre >= 150)) { res(); return; }
          if (!avisado && ahora() - t0 > 400) { avisado = true; llamar(alEsperar); }
          setTimeout(mirar, 30);
        };
        mirar();
      });
    }

    // Cruceta táctil.
    esc.raiz.querySelectorAll('.ar-dpad [data-dir]').forEach((b) => {
      const d = b.dataset.dir;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!h.activo() || h.modo() !== 'jugando') return;
        try { b.setPointerCapture(e.pointerId); } catch (er) { /* sin captura */ }
        b.classList.add('activo');
        presionar(d);
      });
      const subir = () => { b.classList.remove('activo'); if (sostenidas.includes(d)) soltar(d); };
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => b.addEventListener(ev, subir));
    });
    const btnAcc = esc.raiz.querySelector('[data-accion]');
    if (btnAcc) {
      btnAcc.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (h.activo() && h.modo() === 'jugando') { btnAcc.classList.add('activo'); llamar(h.accion); }
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => btnAcc.addEventListener(ev, () => btnAcc.classList.remove('activo')));
    }

    // Deslizar sobre el tablero (toque corto = acción).
    let ini = null;
    const lz = esc.lienzo;
    lz.addEventListener('pointerdown', (e) => {
      if (!h.activo() || h.modo() !== 'jugando') return;
      ini = { x: e.clientX, y: e.clientY, id: e.pointerId, movido: false };
      try { lz.setPointerCapture(e.pointerId); } catch (er) { /* sin captura */ }
    });
    lz.addEventListener('pointermove', (e) => {
      if (!ini || e.pointerId !== ini.id) return;
      const dx = e.clientX - ini.x, dy = e.clientY - ini.y;
      if (Math.hypot(dx, dy) > 22) {
        const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'der' : 'izq') : (dy > 0 ? 'abajo' : 'arriba');
        llamar(h.deslizar, d);
        ini.x = e.clientX; ini.y = e.clientY; ini.movido = true;
      }
    });
    lz.addEventListener('pointerup', (e) => {
      if (!ini || e.pointerId !== ini.id) return;
      if (!ini.movido && h.activo() && h.modo() === 'jugando') llamar(h.toque);
      ini = null;
    });
    lz.addEventListener('pointercancel', () => { ini = null; });

    // Botones del HUD.
    esc.raiz.querySelector('.ar-hud').addEventListener('click', (e) => {
      const b = e.target.closest('[data-acc]');
      if (!b) return;
      if (b.dataset.acc === 'tactil') esc.raiz.classList.toggle('ar-con-tactil');
      if (b.dataset.acc === 'pausa') llamar(h.pausa);
      if (b.dataset.acc === 'musica') llamar(h.musica);
    });

    return {
      actual: () => sostenidas[sostenidas.length - 1] || null,
      soltarTodo,
      esperarTeclasLibres,
      destruir() {
        window.removeEventListener('keydown', alBajar);
        window.removeEventListener('keyup', alSubir);
        window.removeEventListener('blur', alPerderFoco);
      },
    };
  }

  /**
   * Botón 🎵 del HUD: alterna la música del arcade (se guarda en localStorage)
   * y refleja su estado. Devuelve la función que alterna.
   */
  function enlazarMusica(esc, sinte) {
    const b = esc.raiz.querySelector('[data-acc="musica"]');
    const pintar = () => {
      if (!b) return;
      const on = sinte.musica.activa();
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('ar-off', !on);
      b.title = on ? 'Silenciar la música (M)' : 'Activar la música (M)';
    };
    pintar();
    return () => {
      const on = sinte.musica.alternar();
      pintar();
      esc.aviso(on ? '🎵 Música activada' : '🎵 Música en silencio (los efectos siguen sonando)', 1600);
    };
  }

  /** Partículas simples (círculos o cuadrados) en coordenadas lógicas. */
  function crearParticulas(max = 600) {
    const lista = [];
    return {
      emitir(x, y, { n = 10, color = '#fff', vel = 90, vida = 0.6, tam = 3, grav = 0, cuadrado = false, colores = null } = {}) {
        for (let i = 0; i < n && lista.length < max; i++) {
          const a = Math.random() * TAU, v = vel * (0.35 + Math.random() * 0.65);
          lista.push({
            x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: vida * (0.6 + Math.random() * 0.4), max: vida,
            tam: tam * (0.6 + Math.random() * 0.7), grav, cuadrado, color: colores ? colores[i % colores.length] : color,
            giro: Math.random() * TAU,
          });
        }
      },
      actualizar(h) {
        for (let i = lista.length - 1; i >= 0; i--) {
          const p = lista[i];
          p.vida -= h;
          if (p.vida <= 0) { lista.splice(i, 1); continue; }
          p.vy += p.grav * h;
          p.vx *= 0.985; p.vy *= 0.985;
          p.x += p.vx * h; p.y += p.vy * h; p.giro += h * 6;
        }
      },
      dibujar(g) {
        for (const p of lista) {
          g.globalAlpha = limitar(p.vida / p.max, 0, 1);
          g.fillStyle = p.color;
          if (p.cuadrado) {
            g.save(); g.translate(p.x, p.y); g.rotate(p.giro); g.fillRect(-p.tam / 2, -p.tam / 2, p.tam, p.tam); g.restore();
          } else { g.beginPath(); g.arc(p.x, p.y, p.tam, 0, TAU); g.fill(); }
        }
        g.globalAlpha = 1;
      },
    };
  }

  /** Textos que suben y se desvanecen («+200», «¡Protegido!»). */
  function crearTextos() {
    const lista = [];
    return {
      agregar(x, y, texto, color = '#fde68a', tam = 13) { lista.push({ x, y, texto, color, tam, vida: 1.1 }); },
      actualizar(h) { for (let i = lista.length - 1; i >= 0; i--) { lista[i].vida -= h; lista[i].y -= 26 * h; if (lista[i].vida <= 0) lista.splice(i, 1); } },
      dibujar(g) {
        g.textAlign = 'center'; g.textBaseline = 'middle';
        for (const t of lista) {
          g.globalAlpha = limitar(t.vida / 0.5, 0, 1);
          g.font = `800 ${t.tam}px ${FUENTE}`;
          g.lineWidth = 3; g.strokeStyle = 'rgba(2,6,23,0.85)'; g.strokeText(t.texto, t.x, t.y);
          g.fillStyle = t.color; g.fillText(t.texto, t.x, t.y);
        }
        g.globalAlpha = 1;
      },
    };
  }

  /** Letrero central breve («¡Listos!») antes de empezar cada vida o nivel. */
  function dibujarLetrero(g, W, H, grande, chico, c1, c2) {
    g.save();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(2,6,23,0.75)';
    rrect(g, W / 2 - 160, H / 2 - 46, 320, 92, 18); g.fill();
    g.strokeStyle = c1; g.globalAlpha = 0.7; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1;
    g.font = `900 30px ${FUENTE}`;
    const gr = g.createLinearGradient(W / 2 - 110, 0, W / 2 + 110, 0);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.fillText(grande, W / 2, H / 2 - 10);
    g.font = `700 13px ${FUENTE}`; g.fillStyle = '#e2e8f0';
    g.fillText(chico, W / 2, H / 2 + 24);
    g.restore();
  }

  /**
   * Personaje (brigadista, rescatista o persona) dibujado con formas simples:
   * casco, chaleco con bandas reflectivas, brazos y piernas que se mueven.
   */
  function dibujarPersonaje(g, x, y, mira, paso, pal, escala = 1, agachado = false) {
    g.save();
    g.translate(x, y);
    g.scale(escala, escala * (agachado ? 0.78 : 1));
    if (agachado) g.translate(0, 5);
    const flip = mira === 'izq' ? -1 : 1;
    const caminar = Math.sin(paso) * 2.2;
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath(); g.ellipse(0, 12.5, 8.5, 2.8, 0, 0, TAU); g.fill();
    g.fillStyle = pal.pantalon;
    rrect(g, -5, 5 + caminar * 0.3, 4, 7 - caminar * 0.4, 1.5); g.fill();
    rrect(g, 1, 5 - caminar * 0.3, 4, 7 + caminar * 0.4, 1.5); g.fill();
    g.fillStyle = pal.piel;
    g.beginPath(); g.arc(-8.2, 2 + caminar * 0.6, 2.4, 0, TAU); g.fill();
    g.beginPath(); g.arc(8.2, 2 - caminar * 0.6, 2.4, 0, TAU); g.fill();
    g.fillStyle = pal.chaleco;
    rrect(g, -7.5, -3, 15, 10.5, 3.5); g.fill();
    g.fillStyle = pal.banda;
    g.fillRect(-7.5, 0.2, 15, 1.7);
    g.fillRect(-7.5, 3.9, 15, 1.7);
    g.fillStyle = pal.piel;
    g.beginPath(); g.arc(0, -8, 5.6, 0, TAU); g.fill();
    g.fillStyle = pal.casco;
    g.beginPath(); g.arc(0, -9.3, 6.3, Math.PI, 0); g.fill();
    g.fillRect(-7.4, -9.6, 14.8, 1.9);
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.arc(-2.2, -12, 1.6, 0, TAU); g.fill();
    if (mira !== 'arriba') {
      g.fillStyle = '#0f172a';
      const ox = mira === 'abajo' || !mira ? 0 : flip * 1.6;
      g.beginPath(); g.arc(ox - 2, -7, 0.95, 0, TAU); g.arc(ox + 2, -7, 0.95, 0, TAU); g.fill();
    }
    g.restore();
  }

  /** Onda sísmica animada: anillos que se expanden y núcleo dentado con sismograma. */
  function dibujarOnda(g, x, y, color, t, fase, { calmada = false, blanca = false, letra = '', radio = 10 } = {}) {
    const col = blanca ? '#f8fafc' : calmada ? '#94a3b8' : color;
    g.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      const p = (t * 0.9 + k / 3 + fase) % 1;
      g.globalAlpha = (1 - p) * (calmada ? 0.35 : 0.6);
      g.strokeStyle = col;
      if (calmada) g.setLineDash([3, 4]);
      g.beginPath(); g.arc(x, y, radio * 0.6 + p * radio * 1.6, 0, TAU); g.stroke();
      g.setLineDash([]);
    }
    g.globalAlpha = 1;
    const n = 11;
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const ang = (i / (n * 2)) * TAU + t * (calmada ? 0.4 : 1.6) + fase * 6;
      const rr = (i % 2 ? radio * 0.74 : radio) + Math.sin(t * 13 + i * 1.7 + fase * 9) * (calmada ? 0.3 : 1.3);
      const px = x + Math.cos(ang) * rr, py = y + Math.sin(ang) * rr;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
    const gr = g.createRadialGradient(x - radio * 0.3, y - radio * 0.3, 1, x, y, radio * 1.05);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.35, col);
    gr.addColorStop(1, 'rgba(15,23,42,0.9)');
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = '#0b1220';
    g.lineWidth = 1.5;
    g.beginPath();
    for (let i = 0; i <= 8; i++) {
      const px = x - radio * 0.7 + i * (radio * 1.4 / 8);
      const amp = calmada ? Math.sin(t * 4 + i) * 0.5 : (i % 2 ? 1 : -1) * (1.5 + 3 * Math.abs(Math.sin(t * 9 + i + fase * 10)));
      if (i === 0) g.moveTo(px, y + amp); else g.lineTo(px, y + amp);
    }
    g.stroke();
    if (letra) {
      g.font = `900 8px ${FUENTE}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(2,6,23,0.8)';
      g.beginPath(); g.arc(x + radio * 0.85, y - radio * 0.85, 5, 0, TAU); g.fill();
      g.fillStyle = col;
      g.fillText(letra, x + radio * 0.85, y - radio * 0.85 + 0.5);
    }
  }

  /** Bucle común: requestAnimationFrame con dt limitado y subpasos de 1/60 s. */
  function crearBucle({ actualizar, dibujar, activo, alCuadro }) {
    let raf = 0, ultimo = 0, vivo = true;
    function cuadro(ahora) {
      if (!vivo) return;
      raf = requestAnimationFrame(cuadro);
      let dt = ultimo ? (ahora - ultimo) / 1000 : 0;
      ultimo = ahora;
      dt = Math.min(Math.max(dt, 0), 0.05);
      alCuadro(dt);
      let resto = dt;
      while (resto > 1e-6 && activo()) {
        const paso = Math.min(resto, 1 / 60);
        actualizar(paso);
        resto -= paso;
      }
      dibujar(dt);
    }
    raf = requestAnimationFrame(cuadro);
    return {
      reiniciarReloj() { ultimo = 0; },
      detener() { vivo = false; cancelAnimationFrame(raf); },
    };
  }

  /* ==========================================================================
   *  4. JUEGO 1 — 🧭 LABERINTO DE CARTAGO
   * ========================================================================== */
  const PARAM_LAB = [
    { jug: 5.0, rep: 3.6, calma: 7.5, n: 3 },
    { jug: 5.4, rep: 4.5, calma: 6, n: 4 },
    { jug: 5.8, rep: 5.1, calma: 5, n: 4 },
  ];
  const DATOS_RADIO = [
    'Las <b>ondas P</b> son las más rápidas: llegan primero y viajan por sólidos y líquidos.',
    'Las <b>ondas S</b> solo viajan por sólidos y sacuden el suelo de lado a lado.',
    'Las ondas superficiales <b>Love</b> y <b>Rayleigh</b> causan la mayor parte de los daños.',
    'La <b>magnitud</b> mide la energía liberada; la <b>intensidad</b>, los efectos en cada lugar.',
    'En Colombia, la línea única de emergencias es el <b>123</b>.',
    'El <b>Servicio Geológico Colombiano</b> vigila los sismos del país con la Red Sismológica Nacional.',
  ];
  const PAL_BRIGADISTA = { piel: '#c68642', casco: '#f8fafc', chaleco: '#f97316', banda: '#e2e8f0', pantalon: '#1e3a8a' };

  const AYUDA_LAB = `
    <p class="ar-intro">Eres parte de la <b>brigada escolar de gestión del riesgo</b>. Recorre las calles de Cartago, reúne el saber y mantente a salvo de las réplicas.</p>
    <ul class="ar-lista">
      <li><span class="ar-ico">⌨️</span><span><b>Moverte:</b> flechas o <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>. En celular: desliza sobre el tablero o usa la cruceta 🎮.</span></li>
      <li><span class="ar-ico">💧</span><span><b>Gotas de saber:</b> recógelas todas para pasar al siguiente barrio (3 niveles).</span></li>
      <li><span class="ar-ico">🧰</span><span><b>Kit de emergencia:</b> abre una pregunta. Si aciertas, las réplicas se calman unos segundos y puedes <b>neutralizarlas</b>. Si fallas, no hay poder.</span></li>
      <li><span class="ar-ico">〰️</span><span><b>Réplicas:</b> <i class="ar-punto" style="--c:#a78bfa"></i>P directa · <i class="ar-punto" style="--c:#4ade80"></i>S emboscada · <i class="ar-punto" style="--c:#fbbf24"></i>Love errática · <i class="ar-punto" style="--c:#38bdf8"></i>Rayleigh patrulla.</span></li>
      <li><span class="ar-ico">🛡️</span><span><b>¡Temblor!</b> Cuando el tablero tiemble, pulsa <kbd>Espacio</kbd> o 🛡️: agáchate, cúbrete y sujétate (+150).</span></li>
      <li><span class="ar-ico">📻</span><span><b>Radio:</b> a veces aparece un radio con un dato curioso (+250).</span></li>
      <li><span class="ar-ico">⏸️</span><span><kbd>P</kbd> pausa. Tienes 3 vidas.</span></li>
    </ul>`;

  function iniciarLaberinto(area, cfg, api) {
    const T = 32, COLS = 21, FILAS = 15, W = COLS * T, H = FILAS * T;
    const N_NIVELES = MAPAS_LABERINTO.length;
    const reducido = prefiereMenosMovimiento();
    const preguntas = obtenerPreguntas(api, cfg);
    const marcador = crearMarcador(cfg, 'laberinto-cartago');
    const sinte = crearSinte(api, 'laberinto-cartago');
    const part = crearParticulas();
    const textos = crearTextos();
    const esc = crearEscena(area, {
      ancho: W, alto: H, clase: 'ar-lab', color: '#2dd4bf', etiqueta: 'Laberinto de Cartago: tablero del juego',
      accion: { icono: '🛡️', texto: 'Agacharse' },
      hud: `<span class="ar-chip" title="Nivel">🧭 <b data-k="nivel">1/3</b></span>
            <span class="ar-chip" title="Puntaje">⭐ <b data-k="puntaje">0</b></span>
            <span class="ar-chip ar-vidas" title="Vidas"><b data-k="vidas"></b></span>
            <span class="ar-chip" title="Gotas que faltan">💧 <b data-k="gotas">0</b></span>
            <span class="ar-chip" title="Preguntas respondidas">❓ <b data-k="preg">0</b></span>
            <span class="ar-chip" title="Réplicas calmadas">✨ <b data-k="calma">—</b></span>`,
    });
    const hud = crearHud(esc.raiz);

    const S = {
      estado: 'inicio', pausa: false, nivel: 0, vidas: 3, puntaje: 0, gotas: 0, gotasIniciales: 0, reloj: 0, tJuego: 0,
      sacudida: 0, preguntaIdx: 0, entregado: false, quiere: null, tCalma: 0, combo: 0, cuota: 0,
      kitsUsados: 0, tNuevoKit: 0, tListo: 0, tMuerte: 0, temblor: null, tTemblor: 20, radio: null,
      radioHecho: false, nGota: 0, nivelMax: 1,
    };
    let mapa = null, jug = null, reps = [], kits = new Set(), par = PARAM_LAB[0];
    let fondo = null, spriteGota = null, spriteK = 0;
    let detenido = false, tAutoFin = 0, bucle = null;

    /* ---------- niveles ---------- */
    function cargarNivel(n) {
      S.nivel = n;
      S.nivelMax = Math.max(S.nivelMax, n + 1);
      mapa = parsearMapa(MAPAS_LABERINTO[n]);
      par = PARAM_LAB[n];
      S.gotasIniciales = mapa.gotas.size;
      S.cuota = repartirCuota(preguntas.length - S.preguntaIdx, N_NIVELES - n);
      S.kitsUsados = 0;
      S.tNuevoKit = 0;
      // Kits iniciales: los más cercanos al inicio primero (garantiza una pregunta temprana).
      const d = bfs(mapa.ancho, mapa.alto, mapa.pasable, mapa.inicio);
      const orden = mapa.kits.slice().sort((a, b) => d[a] - d[b]);
      const nKits = preguntas.length ? Math.min(S.cuota, orden.length) : 2;
      kits = new Set(orden.slice(0, nKits));
      S.radio = null; S.radioHecho = false; S.temblor = null; S.tTemblor = 18 + Math.random() * 8;
      reps = REPLICAS.slice(0, par.n).map((r, i) => ({ ...r, factor: r.vel, fase: i * 0.23, esperaBase: r.espera, ruta: mapa.ruta, iRuta: i }));
      fondo = null; spriteK = 0;
      reiniciarPosiciones();
      actualizarHud();
    }
    function reiniciarPosiciones() {
      jug = { c: mapa.inicio.c, f: mapa.inicio.f, dir: null, t: 0, mira: 'izq', vel: par.jug, paso: 0, agachado: false };
      S.quiere = null;
      reps.forEach((r) => {
        Object.assign(r, { c: mapa.epicentro.c, f: mapa.epicentro.f, dir: null, t: 0, calmada: false, estado: 'espera', tEspera: r.esperaBase, vel: par.rep * r.factor });
      });
      S.tCalma = 0; S.combo = 0; S.temblor = null;
      S.estado = 'listo'; S.tListo = 1.8;
      sinte.musica.reiniciar(); sinte.jingle('listo');
    }

    /* ---------- HUD ---------- */
    function actualizarHud() {
      hud.set('nivel', `${S.nivel + 1}/${N_NIVELES}`);
      hud.set('puntaje', S.puntaje.toLocaleString('es-CO'));
      hud.set('vidas', '❤️'.repeat(Math.max(0, S.vidas)) + '🖤'.repeat(Math.max(0, 3 - S.vidas)));
      hud.set('gotas', `${mapa ? mapa.gotas.size : 0}`);
      hud.set('preg', preguntas.length ? `${marcador.total}/${preguntas.length}` : '—');
      hud.set('calma', S.tCalma > 0 ? `${Math.ceil(S.tCalma)} s` : '—', S.tCalma > 0 ? 'activo' : '');
    }
    function sumar(p, x, y, color) {
      S.puntaje += p;
      if (x != null) textos.agregar(x, y, `+${p}`, color);
    }
    const posX = (e) => posicion(e).x * T + T / 2;
    const posY = (e) => posicion(e).y * T + T / 2;

    /* ---------- preguntas ---------- */
    async function preguntar(p) {
      S.estado = 'pregunta';
      entrada.soltarTodo();
      // Espera a que se suelten A, D y Espacio: el núcleo las usa para responder.
      await entrada.esperarTeclasLibres(() => detenido, () => esc.aviso('⌨️ Suelta las teclas para ver la pregunta'));
      if (detenido) return null;
      let r = null;
      try { r = await api.preguntar(p); } catch (e) { console.warn('[JuegosArcade] pregunta:', e); }
      if (detenido || (r && r.abortada)) return null; // ventana cerrada o partida reiniciada
      r = r || { acierto: false, elegida: null, segundos: 0 };
      marcador.registrar(p, r);
      if (S.estado === 'pregunta') S.estado = 'jugando';
      if (bucle) bucle.reiniciarReloj();
      actualizarHud();
      return r;
    }
    async function tomarKit(i, x, y) {
      kits.delete(i);
      S.kitsUsados++;
      sumar(50, x, y, '#86efac');
      sinte.kit();
      part.emitir(x, y, { n: 18, colores: ['#22c55e', '#f8fafc', '#86efac'], vel: 110, vida: 0.7 });
      const p = preguntas[S.preguntaIdx];
      if (!p) {
        activarCalma(par.calma * 0.6);
        esc.aviso('🧰 Kit de emergencia: ¡réplicas calmadas!');
        return;
      }
      S.preguntaIdx++;
      const r = await preguntar(p);
      if (!r) return;
      if (r.acierto) {
        activarCalma(par.calma);
        sumar(300, posX(jug), posY(jug) - 16, '#fde68a');
        esc.aviso('✅ ¡Correcto! Las réplicas se calmaron: <b>neutralízalas</b>');
      } else {
        esc.aviso('❌ Sin poder esta vez. Repasa la explicación y sigue adelante.');
      }
      if (S.kitsUsados + kits.size < S.cuota && S.preguntaIdx < preguntas.length) S.tNuevoKit = 3.5;
    }
    function ponerKitNuevo() {
      const d = bfs(mapa.ancho, mapa.alto, mapa.pasable, celdaActual(jug));
      const libres = [];
      for (let i = 0; i < mapa.tipo.length; i++) {
        if (mapa.tipo[i] === 'calle' && !kits.has(i) && d[i] >= 6) libres.push(i);
      }
      if (!libres.length) return;
      const i = libres[Math.floor(Math.random() * libres.length)];
      kits.add(i);
      part.emitir((i % COLS) * T + T / 2, Math.floor(i / COLS) * T + T / 2, { n: 14, color: '#86efac', vel: 70 });
      esc.aviso('🧰 Apareció un nuevo kit de emergencia');
    }
    function activarCalma(seg) {
      S.tCalma = seg;
      S.combo = 0;
      reps.forEach((r) => {
        if (r.estado !== 'activa') return;
        r.calmada = true;
        if (r.dir && r.t > 0) { const d = DIRS[r.dir]; r.c += d.dc; r.f += d.df; r.t = 1 - r.t; r.dir = OPUESTA[r.dir]; }
      });
      sinte.calma();
    }

    /* ---------- eventos ---------- */
    function morir() {
      S.vidas--;
      S.estado = 'muerte';
      S.tMuerte = 1.7;
      S.sacudida = 10;
      sinte.herida();
      part.emitir(posX(jug), posY(jug), { n: 30, colores: ['#f97316', '#f8fafc', '#fde68a'], vel: 150, vida: 0.9 });
      esc.aviso('💥 ¡Te alcanzó una réplica! Busca un lugar seguro.');
      actualizarHud();
    }
    function neutralizar(r) {
      S.combo++;
      const p = 200 * Math.pow(2, Math.min(3, S.combo - 1));
      const x = posX(r), y = posY(r);
      sumar(p, x, y - 10, '#c4b5fd');
      sinte.neutraliza(S.combo);
      part.emitir(x, y, { n: 26, color: r.color, vel: 140, vida: 0.8 });
      r.estado = 'disipada';
      r.tEspera = 4;
      r.calmada = false;
    }
    function nivelCompletado() {
      const bono = 1000 + S.vidas * 200;
      S.puntaje += bono;
      sinte.nivel();
      llamar(api.confeti);
      if (S.nivel >= N_NIVELES - 1) { finalizar(true); return; }
      S.estado = 'nivel';
      const sig = MAPAS_LABERINTO[S.nivel + 1];
      esc.capa.mostrar({
        clase: 'ar-capa-nivel',
        titulo: `🎉 ¡Barrio ${S.nivel + 1} despejado!`,
        cuerpo: `<div class="ar-stats">
            <div><b>${S.puntaje.toLocaleString('es-CO')}</b><small>puntaje</small></div>
            <div><b>+${bono}</b><small>bono de nivel</small></div>
            <div><b>${marcador.aciertos}/${marcador.total}</b><small>aciertos</small></div>
          </div>
          <div class="ar-consejo"><span>🧠</span><p>${MAPAS_LABERINTO[S.nivel].consejo}</p></div>
          <p class="ar-siguiente">Siguiente: <b>${sig.nombre}</b> — ${sig.lema}</p>`,
        botones: [{ texto: 'Siguiente barrio ▶', primario: true, accion: () => { esc.capa.ocultar(); cargarNivel(S.nivel + 1); } }],
      });
    }
    function finalizar(victoria) {
      if (S.estado === 'fin') return;
      S.estado = 'fin';
      sinte.musica.detener();
      sinte.jingle(victoria ? 'victoria' : 'gameover');
      if (victoria) llamar(api.confeti);
      const nombre = cfg && cfg.jugador ? `, ${escaparHTML(cfg.jugador)}` : '';
      esc.capa.mostrar({
        clase: victoria ? 'ar-capa-fin ar-victoria' : 'ar-capa-fin ar-derrota',
        titulo: victoria ? `🏆 ¡Cartago está a salvo${nombre}!` : `🌀 Fin de la partida${nombre}`,
        cuerpo: `<div class="ar-stats">
            <div><b>${S.puntaje.toLocaleString('es-CO')}</b><small>puntaje</small></div>
            <div><b>${S.nivelMax}/${N_NIVELES}</b><small>nivel alcanzado</small></div>
            <div><b>${S.gotas}</b><small>gotas de saber</small></div>
            <div><b>${marcador.aciertos}/${marcador.total}</b><small>preguntas</small></div>
          </div>
          <div class="ar-consejo"><span>🧠</span><p>${victoria ? 'Conocer las ondas sísmicas y saber qué hacer en un sismo salva vidas. ¡Compártelo en casa!' : 'Durante un sismo: <b>agáchate, cúbrete y sujétate</b>. Después, evacúa con calma al punto de encuentro.'}</p></div>`,
        botones: [{ texto: '🎓 Ver mi diploma', primario: true, accion: entregar }],
      });
      tAutoFin = setTimeout(entregar, 9000);
    }
    function entregar() {
      if (S.entregado || detenido) return;
      S.entregado = true;
      clearTimeout(tAutoFin);
      llamar(api.terminar, marcador.resultado({
        puntaje: S.puntaje,
        duracion_s: S.tJuego + marcador.segundos,
        extra: { 'Nivel alcanzado': `${S.nivelMax} de ${N_NIVELES}`, 'Gotas de saber': S.gotas, 'Puntaje': S.puntaje },
      }));
    }

    /* ---------- pausa ---------- */
    const enJuego = () => ['jugando', 'listo', 'muerte'].includes(S.estado);
    function pausar() {
      if (!enJuego() || S.pausa) return;
      S.pausa = true;
      entrada.soltarTodo();
      esc.capa.mostrar({
        clase: 'ar-capa-pausa',
        titulo: '⏸️ Pausa',
        cuerpo: `<p class="ar-intro">Respira. Cuando quieras, seguimos.</p><details class="ar-detalles"><summary>¿Cómo se juega?</summary>${AYUDA_LAB}</details>`,
        botones: [{ texto: '▶ Continuar', primario: true, accion: reanudar }],
      });
    }
    function reanudar() {
      if (!S.pausa) return;
      S.pausa = false;
      esc.capa.ocultar();
      if (bucle) bucle.reiniciarReloj();
    }
    function alVisibilidad() { if (document.hidden) pausar(); }

    /* ---------- entrada ---------- */
    const alternarMusica = enlazarMusica(esc, sinte);
    const entrada = crearEntrada(esc, {
      activo: () => !detenido && !llamar(api.pausado) && !modalNucleoAbierta() && S.estado !== 'pregunta',
      modo: () => (S.pausa || esc.capa.visible() ? 'capa' : (enJuego() ? 'jugando' : 'nada')),
      dir: (d, presionada) => { if (presionada) S.quiere = d; },
      deslizar: (d) => { S.quiere = d; },
      accion: agacharse,
      toque: () => { if (S.temblor) agacharse(); },
      pausa: () => (S.pausa ? reanudar() : pausar()),
      musica: alternarMusica,
    });
    function agacharse() {
      if (S.estado !== 'jugando' || !S.temblor || jug.agachado) return;
      jug.agachado = true;
      S.temblor.protegido = true;
      sinte.bien();
      textos.agregar(posX(jug), posY(jug) - 20, '¡Protegido!', '#86efac', 12);
    }

    /* ---------- actualización ---------- */
    function actualizar(h) {
      if (S.estado === 'listo') { S.tListo -= h; if (S.tListo <= 0) S.estado = 'jugando'; return; }
      if (S.estado === 'muerte') {
        S.tMuerte -= h;
        if (S.tMuerte <= 0) { if (S.vidas <= 0) finalizar(false); else reiniciarPosiciones(); }
        return;
      }
      if (S.estado !== 'jugando') return;
      S.tJuego += h;

      // Temblor sorpresa: el jugador debe agacharse (Espacio / 🛡️).
      if (S.temblor) {
        S.temblor.t -= h;
        S.sacudida = Math.max(S.sacudida, 3.5);
        if (S.temblor.t <= 0) {
          if (S.temblor.protegido) { sumar(150, posX(jug), posY(jug) - 18, '#86efac'); esc.aviso('👏 ¡Muy bien! Te agachaste, cubriste y sujetaste.'); }
          else esc.aviso('Recuerda: en un temblor, <b>agáchate, cúbrete y sujétate</b>.');
          S.temblor = null;
          jug.agachado = false;
          S.tTemblor = 22 + Math.random() * 10;
        }
      } else {
        S.tTemblor -= h;
        if (S.tTemblor <= 0) {
          S.temblor = { t: 3, protegido: false };
          sinte.temblor();
          esc.aviso('⚠️ <b>¡TEMBLOR!</b> Pulsa <kbd>Espacio</kbd> o 🛡️: agáchate, cúbrete y sujétate', 3000);
        }
      }

      // Jugador (se tambalea si no se protege durante el temblor)
      if (!jug.agachado) {
        const antes = posicion(jug);
        avanzar(jug, S.quiere, mapa.pasable, h * (S.temblor ? 0.55 : 1), true);
        const ahora = posicion(jug);
        if (antes.x !== ahora.x || antes.y !== ahora.y) jug.paso += h * 16;
      }
      const pc = celdaActual(jug);
      const ip = pc.f * COLS + pc.c;
      if (mapa.gotas.has(ip)) {
        mapa.gotas.delete(ip);
        S.gotas++;
        S.nGota++;
        sumar(10);
        sinte.gota(S.nGota);
        part.emitir(pc.c * T + T / 2, pc.f * T + T / 2, { n: 6, color: '#5eead4', vel: 60, vida: 0.4, tam: 2 });
        if (!S.radioHecho && mapa.gotas.size < S.gotasIniciales * 0.6) aparecerRadio();
        if (mapa.gotas.size === 0) { nivelCompletado(); return; }
      }
      if (kits.has(ip)) { tomarKit(ip, pc.c * T + T / 2, pc.f * T + T / 2); return; }
      if (S.radio) {
        S.radio.t -= h;
        if (S.radio.c === pc.c && S.radio.f === pc.f) {
          sumar(250, pc.c * T + T / 2, pc.f * T, '#fde68a');
          sinte.bonus();
          esc.aviso(`📻 ${DATOS_RADIO[Math.floor(Math.random() * DATOS_RADIO.length)]}`, 5200);
          S.radio = null;
        } else if (S.radio.t <= 0) S.radio = null;
      }
      if (S.tNuevoKit > 0) { S.tNuevoKit -= h; if (S.tNuevoKit <= 0) ponerKitNuevo(); }

      // Calma
      if (S.tCalma > 0) {
        S.tCalma -= h;
        if (S.tCalma <= 0) { S.tCalma = 0; reps.forEach((r) => { r.calmada = false; }); }
      }

      // Réplicas
      for (const r of reps) {
        if (r.estado !== 'activa') {
          r.tEspera -= h;
          if (r.tEspera > 0) {
            if (r.estado === 'espera' && !jug.agachado && chocan(jug, r, 0.62)) { morir(); return; }
            continue;
          }
          if (r.estado === 'disipada') { r.c = mapa.epicentro.c; r.f = mapa.epicentro.f; r.dir = null; r.t = 0; }
          r.estado = 'activa';
          r.calmada = false;
        }
        r.vel = par.rep * r.factor * (r.calmada ? 0.55 : 1) * (S.temblor ? 0.7 : 1);
        avanzar(r, (e) => decidirReplica(e, jug, mapa), mapa.pasable, h, true);
        if (chocan(jug, r, 0.62)) {
          if (r.calmada) neutralizar(r);
          else if (!jug.agachado) { morir(); return; }
        }
      }
    }
    function aparecerRadio() {
      S.radioHecho = true;
      const d = bfs(mapa.ancho, mapa.alto, mapa.pasable, celdaActual(jug));
      const libres = [];
      for (let i = 0; i < mapa.tipo.length; i++) if ((mapa.tipo[i] === 'calle' || mapa.tipo[i] === 'sendero') && !kits.has(i) && d[i] >= 5) libres.push(i);
      if (!libres.length) return;
      const i = libres[Math.floor(Math.random() * libres.length)];
      S.radio = { c: i % COLS, f: Math.floor(i / COLS), t: 11 };
    }

    /* ---------- dibujo ---------- */
    const PALETA_TECHOS = ['#b4532a', '#a3472b', '#c2652f', '#8f3b2a', '#9c5a3c', '#b8612d'];
    function componentes() {
      const comp = new Int16Array(COLS * FILAS).fill(-1);
      let n = 0;
      for (let i = 0; i < comp.length; i++) {
        if (mapa.tipo[i] !== '#' || comp[i] >= 0) continue;
        const pila = [i];
        comp[i] = n;
        while (pila.length) {
          const j = pila.pop();
          const c = j % COLS, f = Math.floor(j / COLS);
          for (const d of ORDEN_DIRS) {
            const x = c + DIRS[d].dc, y = f + DIRS[d].df;
            if (x < 0 || y < 0 || x >= COLS || y >= FILAS) continue;
            const k = y * COLS + x;
            if (mapa.tipo[k] === '#' && comp[k] < 0) { comp[k] = n; pila.push(k); }
          }
        }
        n++;
      }
      return comp;
    }
    const tipoEn = (c, f) => (c < 0 || f < 0 || c >= COLS || f >= FILAS ? '#' : mapa.tipo[f * COLS + c]);
    function pintarCiudad(g) {
      const comp = componentes();
      const az = crearAzar(77 + S.nivel);
      g.fillStyle = '#111a26';
      g.fillRect(0, 0, W, H);
      for (let f = 0; f < FILAS; f++) {
        for (let c = 0; c < COLS; c++) {
          const ch = mapa.tipo[f * COLS + c];
          const x = c * T, y = f * T;
          const bloq = (dc, df) => { const t = tipoEn(c + dc, f + df); return t === '#' || t === 'T' || t === '='; };
          if (ch === 'calle') {
            g.fillStyle = '#1a2433'; g.fillRect(x, y, T, T);
            g.fillStyle = '#2a3647';
            if (bloq(0, -1)) g.fillRect(x, y, T, 3);
            if (bloq(0, 1)) g.fillRect(x, y + T - 3, T, 3);
            if (bloq(-1, 0)) g.fillRect(x, y, 3, T);
            if (bloq(1, 0)) g.fillRect(x + T - 3, y, 3, T);
            g.fillStyle = 'rgba(253,230,138,0.13)';
            if (!bloq(-1, 0) && !bloq(1, 0) && bloq(0, -1) && bloq(0, 1)) g.fillRect(x + 9, y + T / 2 - 1, 14, 2);
            if (!bloq(0, -1) && !bloq(0, 1) && bloq(-1, 0) && bloq(1, 0)) g.fillRect(x + T / 2 - 1, y + 9, 2, 14);
          } else if (ch === 'sendero') {
            g.fillStyle = '#3a3226'; g.fillRect(x, y, T, T);
            g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1;
            for (let k = 0; k < 4; k++) g.strokeRect(x + (k % 2) * 16 + 1, y + Math.floor(k / 2) * 16 + 1, 14, 14);
          } else if (ch === '#') {
            const techo = PALETA_TECHOS[comp[f * COLS + c] % PALETA_TECHOS.length];
            const es = (dc, df) => tipoEn(c + dc, f + df) === '#';
            const l = es(-1, 0) ? 0 : 3, r = es(1, 0) ? 0 : 3, t = es(0, -1) ? 0 : 3, b = es(0, 1) ? 0 : 3;
            g.fillStyle = '#0d141e'; g.fillRect(x, y, T, T);
            g.fillStyle = techo; g.fillRect(x + l, y + t, T - l - r, T - t - b);
            g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 1;
            for (let yy = y + t + 4.5; yy < y + T - b; yy += 5) { g.beginPath(); g.moveTo(x + l, yy); g.lineTo(x + T - r, yy); g.stroke(); }
            if (!es(0, -1)) { g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x + l, y + t, T - l - r, 2); }
            if (!es(0, 1)) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + l, y + T - b - 3, T - l - r, 3); }
            if (az() < 0.16) { g.fillStyle = 'rgba(253,230,138,0.55)'; g.fillRect(x + 10 + az() * 8, y + 10 + az() * 8, 4, 4); }
          } else if (ch === 'T') {
            g.fillStyle = '#14532d'; g.fillRect(x, y, T, T);
            g.fillStyle = 'rgba(134,239,172,0.12)';
            for (let k = 0; k < 5; k++) g.fillRect(x + az() * 28, y + az() * 28, 2, 2);
            g.fillStyle = 'rgba(0,0,0,0.3)';
            g.beginPath(); g.ellipse(x + T / 2 + 3, y + T / 2 + 4, 11, 8, 0, 0, TAU); g.fill();
            const gr = g.createRadialGradient(x + 12, y + 11, 2, x + T / 2, y + T / 2, 13);
            gr.addColorStop(0, '#4ade80'); gr.addColorStop(1, '#166534');
            g.fillStyle = gr;
            g.beginPath(); g.arc(x + T / 2, y + T / 2, 11.5, 0, TAU); g.fill();
          } else if (ch === '~') {
            const gr = g.createLinearGradient(x, y, x, y + T);
            gr.addColorStop(0, '#0c4a6e'); gr.addColorStop(1, '#075985');
            g.fillStyle = gr; g.fillRect(x, y, T, T);
          } else if (ch === '=') {
            g.fillStyle = '#3f3a33'; g.fillRect(x, y, T, T);
            g.fillStyle = '#6b4f2e';
            for (let k = 0; k < 4; k++) g.fillRect(x + k * 8 + 1, y + 6, 5, 20);
            g.fillStyle = '#cbd5e1';
            g.fillRect(x, y + 10, T, 2.5); g.fillRect(x, y + 20, T, 2.5);
          }
        }
      }
      // Hitos de la ciudad (insignia dentro de su propia cuadra: no tapa calles)
      for (const h of mapa.hitos) {
        const cx = (h.c + h.an / 2) * T, cy = (h.f + h.al / 2) * T;
        const r = Math.min(h.an, h.al) * T * 0.3;
        g.fillStyle = 'rgba(15,23,42,0.72)';
        g.beginPath(); g.arc(cx, cy - 5, r, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(253,230,138,0.55)'; g.lineWidth = 1.5; g.stroke();
        g.font = `${Math.round(r * 1.05)}px ${FUENTE_EMOJI}`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(h.icono, cx, cy - 4);
        g.font = `800 9px ${FUENTE}`;
        const w = g.measureText(h.texto).width + 10;
        const ly = Math.min(cy + r + 1, (h.f + h.al) * T - 10);
        g.fillStyle = 'rgba(2,6,23,0.8)';
        rrect(g, cx - w / 2, ly - 6.5, w, 13, 6); g.fill();
        g.fillStyle = '#fde68a';
        g.fillText(h.texto, cx, ly + 0.5);
      }
    }
    function prepararSprites() {
      const k = esc.factor;
      spriteK = k;
      fondo = crearSprite(W, H, k, pintarCiudad);
      spriteGota = crearSprite(16, 18, k, (g) => {
        const gr = g.createRadialGradient(8, 9, 0, 8, 9, 8);
        gr.addColorStop(0, 'rgba(94,234,212,0.55)'); gr.addColorStop(1, 'rgba(94,234,212,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 16, 18);
        g.beginPath();
        g.moveTo(8, 3.5);
        g.bezierCurveTo(12, 8, 11.5, 13.5, 8, 13.5);
        g.bezierCurveTo(4.5, 13.5, 4, 8, 8, 3.5);
        const g2 = g.createLinearGradient(5, 4, 11, 14);
        g2.addColorStop(0, '#ccfbf1'); g2.addColorStop(1, '#14b8a6');
        g.fillStyle = g2; g.fill();
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.beginPath(); g.arc(6.8, 9.5, 1.1, 0, TAU); g.fill();
      });
    }
    esc.alRedimensionar = () => { spriteK = 0; };

    function dibujar() {
      const g = esc.ctx, k = esc.factor, t = S.reloj;
      if (!mapa) return;
      if (!fondo || spriteK !== k) prepararSprites();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, esc.lienzo.width, esc.lienzo.height);
      let sx = 0, sy = 0;
      if (S.sacudida > 0.2 && !reducido) { sx = (Math.random() - 0.5) * S.sacudida; sy = (Math.random() - 0.5) * S.sacudida; }
      g.setTransform(k, 0, 0, k, sx * k, sy * k);
      g.drawImage(fondo, 0, 0, W, H);

      // Río animado
      g.strokeStyle = 'rgba(186,230,253,0.35)'; g.lineWidth = 1.2;
      for (let i = 0; i < mapa.tipo.length; i++) {
        if (mapa.tipo[i] !== '~') continue;
        const x = (i % COLS) * T, y = Math.floor(i / COLS) * T;
        for (let w = 0; w < 2; w++) {
          g.beginPath();
          for (let px = 0; px <= T; px += 4) {
            const yy = y + 10 + w * 12 + Math.sin((x + px) * 0.18 + t * 2.2 + w * 2) * 2;
            if (px === 0) g.moveTo(x + px, yy); else g.lineTo(x + px, yy);
          }
          g.stroke();
        }
      }
      // Epicentro
      const ex = mapa.epicentro.c * T + T / 2, ey = mapa.epicentro.f * T + T / 2;
      for (let q = 0; q < 3; q++) {
        const p = (t * 0.5 + q / 3) % 1;
        g.globalAlpha = (1 - p) * 0.4;
        g.strokeStyle = '#c4b5fd'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(ex, ey, 4 + p * 30, 0, TAU); g.stroke();
      }
      g.globalAlpha = 1;
      // Gotas
      for (const i of mapa.gotas) {
        const x = (i % COLS) * T + T / 2, y = Math.floor(i / COLS) * T + T / 2 + Math.sin(t * 3 + i) * 1.4;
        g.drawImage(spriteGota, x - 8, y - 9, 16, 18);
      }
      // Kits de emergencia (botiquín verde con cruz blanca)
      for (const i of kits) {
        const x = (i % COLS) * T + T / 2, y = Math.floor(i / COLS) * T + T / 2;
        const p = 1 + Math.sin(t * 5) * 0.08;
        g.globalAlpha = 0.35 + Math.sin(t * 5) * 0.15;
        g.fillStyle = '#22c55e';
        g.beginPath(); g.arc(x, y, 14, 0, TAU); g.fill();
        g.globalAlpha = 1;
        g.save(); g.translate(x, y); g.scale(p, p);
        g.fillStyle = '#16a34a'; rrect(g, -9, -7, 18, 15, 3); g.fill();
        g.fillStyle = '#0f5132'; g.fillRect(-4, -10, 8, 3);
        g.fillStyle = '#f8fafc'; g.fillRect(-1.8, -4.5, 3.6, 10); g.fillRect(-5, -1.3, 10, 3.6);
        g.restore();
      }
      // Radio con dato curioso
      if (S.radio) {
        const x = S.radio.c * T + T / 2, y = S.radio.f * T + T / 2 + Math.sin(t * 4) * 2;
        g.globalAlpha = S.radio.t < 3 && Math.floor(t * 6) % 2 ? 0.4 : 1;
        g.font = `20px ${FUENTE_EMOJI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('📻', x, y);
        g.globalAlpha = 1;
      }
      // Réplicas
      for (const r of reps) {
        if (r.estado === 'disipada') continue;
        let x = posX(r), y = posY(r);
        if (r.estado === 'espera') { const a = t * 2 + r.fase * 10; x += Math.cos(a) * 6; y += Math.sin(a) * 6; }
        const blanca = r.calmada && S.tCalma < 2 && Math.floor(t * 8) % 2 === 0;
        dibujarOnda(g, x, y, r.color, t, r.fase, { calmada: r.calmada, blanca, letra: r.tipo, radio: 10 });
      }
      // Jugador
      if (S.estado === 'muerte') {
        const p = 1 - S.tMuerte / 1.7;
        g.save(); g.translate(posX(jug), posY(jug)); g.rotate(p * TAU * 2); g.globalAlpha = 1 - p * 0.7;
        dibujarPersonaje(g, 0, 0, 'abajo', 0, PAL_BRIGADISTA, 1 - p * 0.4);
        g.restore();
        g.font = `14px ${FUENTE_EMOJI}`; g.textAlign = 'center';
        for (let q = 0; q < 3; q++) g.fillText('💫', posX(jug) + Math.cos(t * 5 + q * 2.1) * 12, posY(jug) - 16 + Math.sin(t * 5 + q * 2.1) * 4);
      } else {
        const x = posX(jug), y = posY(jug);
        dibujarPersonaje(g, x, y, jug.mira, jug.paso, PAL_BRIGADISTA, 1, jug.agachado);
        if (jug.agachado) {
          g.strokeStyle = 'rgba(134,239,172,0.8)'; g.lineWidth = 2;
          g.beginPath(); g.arc(x, y, 15 + Math.sin(t * 8) * 1.5, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
        }
        if (S.tCalma > 0) {
          g.strokeStyle = 'rgba(253,230,138,0.6)'; g.lineWidth = 1.5;
          g.beginPath(); g.arc(x, y, 16 + Math.sin(t * 10) * 2, 0, TAU); g.stroke();
        }
      }
      part.dibujar(g);
      textos.dibujar(g);

      if (S.temblor) {
        g.fillStyle = `rgba(239,68,68,${0.08 + Math.abs(Math.sin(t * 10)) * 0.08})`;
        g.fillRect(-10, -10, W + 20, H + 20);
      }
      if (S.estado === 'listo') dibujarLetrero(g, W, H, S.tListo > 0.6 ? '¡Listos!' : '¡A recorrer!', MAPAS_LABERINTO[S.nivel].nombre, '#2dd4bf', '#a78bfa');
      const vig = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
      vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = vig; g.fillRect(0, 0, W, H);
    }

    /* ---------- arranque ---------- */
    cargarNivel(0);
    S.estado = 'inicio';
    esc.capa.mostrar({
      clase: 'ar-capa-inicio',
      titulo: '<span class="ar-logo">🧭</span> Laberinto de Cartago',
      cuerpo: `<p class="ar-sub">Persecución sísmica por las calles de la ciudad · ${preguntas.length ? `${preguntas.length} preguntas en juego` : 'sin preguntas configuradas'}</p>
               <h3 class="ar-h3">¿Cómo se juega?</h3>${AYUDA_LAB}`,
      botones: [{ texto: '¡A jugar! ▶', primario: true, accion: () => { sinte.despertar(); esc.capa.ocultar(); cargarNivel(0); } }],
    });
    document.addEventListener('visibilitychange', alVisibilidad);
    bucle = crearBucle({
      activo: () => !S.pausa && enJuego(),
      actualizar,
      alCuadro: (dt) => {
        if ((llamar(api.pausado) || modalNucleoAbierta()) && !S.pausa) pausar();
        S.reloj += dt;
        // Música: suena en juego; se atenúa en pregunta o al perder una vida;
        // se detiene en pausa, ventana minimizada, entre niveles y al final.
        sinte.musica.actualizar({
          tema: 'laberinto',
          sonar: !S.pausa && !llamar(api.pausado) && !modalNucleoAbierta() && ['jugando', 'pregunta', 'muerte'].includes(S.estado),
          atenuar: S.estado === 'pregunta' || S.estado === 'muerte',
          modo: S.tCalma > 0 ? 'calma' : (mapa && mapa.gotas.size > 0 && mapa.gotas.size <= 12 ? 'tension' : 'normal'),
        });
      },
      dibujar: (dt) => {
        S.sacudida *= Math.pow(0.02, dt);
        part.actualizar(dt);
        textos.actualizar(dt);
        actualizarHud();
        dibujar();
      },
    });

    function detener() {
      if (detenido) return;
      detenido = true;
      bucle.detener();
      clearTimeout(tAutoFin);
      document.removeEventListener('visibilitychange', alVisibilidad);
      entrada.destruir();
      sinte.cerrar();
      esc.destruir();
    }
    return { detener };
  }

  /* ==========================================================================
   *  5. JUEGO 2 — 🧱 BRIGADA DE RESCATE
   * ========================================================================== */
  const NIVELES_RESCATE = [
    {
      nombre: 'Manzana del colegio', densidad: 0.5, personas: 3, tiempo: 180, poderes: 2,
      peligros: { gas: 2, cable: 1, replica: 0 },
      consejo: 'Si hueles a <b>gas</b>: no enciendas fósforos ni interruptores, cierra la llave del contador, abre ventanas y sal del lugar.',
    },
    {
      nombre: 'Zona del mercado', densidad: 0.58, personas: 4, tiempo: 200, poderes: 2,
      peligros: { gas: 2, cable: 2, replica: 1 },
      consejo: 'Aléjate de los <b>cables caídos</b>: pueden estar energizados. Avisa a la empresa de energía y a los organismos de socorro (línea <b>123</b>).',
    },
    {
      nombre: 'Orillas del río La Vieja', densidad: 0.64, personas: 5, tiempo: 220, poderes: 3,
      peligros: { gas: 2, cable: 2, replica: 2 },
      consejo: 'Después de un sismo pueden venir <b>réplicas</b>: sal con calma por la ruta de evacuación y espera en el <b>punto de encuentro</b>.',
    },
  ];
  const PODERES = {
    alcance: { icono: '📡', nombre: 'Más alcance', color: '#38bdf8' },
    pulsos: { icono: '💠', nombre: 'Pulso extra', color: '#2dd4bf' },
    velocidad: { icono: '👟', nombre: 'Más velocidad', color: '#facc15' },
    escudo: { icono: '🛡️', nombre: 'Escudo', color: '#a78bfa' },
  };
  const PELIGROS = {
    gas: { nombre: 'Fuga de gas', neutralizado: 'Fuga de gas controlada', vel: 1.3, color: '#bef264', motivo: '☣️ ¡Fuga de gas! No enciendas nada: cierra la llave y ventila.' },
    cable: { nombre: 'Cable caído', neutralizado: 'Cable caído desenergizado (¡corriente cortada!)', vel: 2.1, color: '#facc15', motivo: '⚡ ¡Cable caído! Aléjate: puede estar energizado.' },
    replica: { nombre: 'Réplica', neutralizado: 'Réplica neutralizada', vel: 1.8, color: '#fb7185', motivo: '〰️ ¡Réplica! Protégete y sigue la ruta segura.' },
  };
  const PAL_RESCATISTA = { piel: '#8d5524', casco: '#f97316', chaleco: '#a3e635', banda: '#f8fafc', pantalon: '#334155' };
  const PAL_PERSONAS = [
    { piel: '#f1c27d', casco: '#7c2d12', chaleco: '#ec4899', banda: '#ec4899', pantalon: '#1e293b' },
    { piel: '#c68642', casco: '#1f2937', chaleco: '#3b82f6', banda: '#3b82f6', pantalon: '#4b5563' },
    { piel: '#e0ac69', casco: '#92400e', chaleco: '#f59e0b', banda: '#f59e0b', pantalon: '#1e3a8a' },
    { piel: '#8d5524', casco: '#111827', chaleco: '#10b981', banda: '#10b981', pantalon: '#374151' },
    { piel: '#ffdbac', casco: '#b45309', chaleco: '#8b5cf6', banda: '#8b5cf6', pantalon: '#0f172a' },
  ];

  const AYUDA_RES = `
    <p class="ar-intro">Acaba de pasar un sismo. Eres <b>rescatista</b>: abre camino entre los escombros, rescata a las personas atrapadas y llévalas a salvo al <b>punto de encuentro</b>.</p>
    <ul class="ar-lista">
      <li><span class="ar-ico">⌨️</span><span><b>Moverte:</b> flechas o <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>. <b>Pulso:</b> <kbd>Espacio</kbd>. En celular: cruceta y botón 💠, o desliza y toca el tablero.</span></li>
      <li><span class="ar-ico">💠</span><span><b>Pulso de despeje:</b> a los 2 s abre los escombros en cruz. ¡Apártate de la cruz! Los muros grises son firmes y detienen el pulso.</span></li>
      <li><span class="ar-ico">🆘</span><span><b>Personas atrapadas:</b> están bajo los escombros (mira sus llamadas de auxilio). Tócalas para rescatarlas.</span></li>
      <li><span class="ar-ico">❓</span><span><b>Caja de conocimiento:</b> abre una pregunta. Si aciertas ganas un potenciador: 📡 alcance, 💠 pulso extra, 👟 velocidad o 🛡️ escudo.</span></li>
      <li><span class="ar-ico">⚠️</span><span><b>Peligros:</b> ☣️ fugas de gas, ⚡ cables caídos y 〰️ réplicas. Tu pulso los neutraliza.</span></li>
      <li><span class="ar-ico">🟩</span><span>Con todas las personas a salvo, llega al <b>punto de encuentro</b> antes de que se acabe el tiempo. <kbd>P</kbd> pausa · 3 vidas.</span></li>
    </ul>`;

  function iniciarBrigada(area, cfg, api) {
    const T = 40, COLS = 15, FILAS = 13, W = COLS * T, H = FILAS * T;
    const N_NIVELES = NIVELES_RESCATE.length;
    const reducido = prefiereMenosMovimiento();
    const preguntas = obtenerPreguntas(api, cfg);
    const marcador = crearMarcador(cfg, 'brigada-rescate');
    const sinte = crearSinte(api, 'brigada-rescate');
    const part = crearParticulas();
    const textos = crearTextos();
    const esc = crearEscena(area, {
      ancho: W, alto: H, clase: 'ar-res', color: '#f97316', etiqueta: 'Brigada de rescate: tablero del juego',
      accion: { icono: '💠', texto: 'Pulso' },
      hud: `<span class="ar-chip" title="Nivel">🧱 <b data-k="nivel">1/3</b></span>
            <span class="ar-chip" title="Tiempo">⏱️ <b data-k="tiempo">3:00</b></span>
            <span class="ar-chip" title="Puntaje">⭐ <b data-k="puntaje">0</b></span>
            <span class="ar-chip ar-vidas" title="Vidas"><b data-k="vidas"></b></span>
            <span class="ar-chip" title="Personas rescatadas en este nivel">🙋 <b data-k="rescate">0/0</b></span>
            <span class="ar-chip" title="Alcance, pulsos, velocidad y escudo"><b data-k="poderes"></b></span>
            <span class="ar-chip" title="Preguntas respondidas">❓ <b data-k="preg">0</b></span>`,
    });
    const hud = crearHud(esc.raiz);
    const semillaBase = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;

    const S = {
      estado: 'inicio', pausa: false, nivel: 0, vidas: 3, puntaje: 0, reloj: 0, tJuego: 0, sacudida: 0,
      preguntaIdx: 0, entregado: false, alcance: 1, maxPulsos: 1, vel: 3.6, escudo: false, invul: 0,
      tiempo: 180, rescatadosNivel: 0, personasNivel: 0, rescatadosTotal: 0, tListo: 0, tMuerte: 0,
      deslizar: null, nivelMax: 1,
    };
    let nivel = null, objetos = new Map(), pulsos = [], explosiones = [], peligros = [], jug = null;
    let fondo = null, spritesEscombro = [], spriteK = 0;
    let detenido = false, tAutoFin = 0, bucle = null;
    const I = (c, f) => f * COLS + c;

    /* ---------- niveles ---------- */
    function cargarNivel(n) {
      const P = NIVELES_RESCATE[n];
      S.nivel = n;
      S.nivelMax = Math.max(S.nivelMax, n + 1);
      const cuota = Math.min(8, repartirCuota(preguntas.length - S.preguntaIdx, N_NIVELES - n));
      nivel = generarNivelRescate({
        ancho: COLS, alto: FILAS, semilla: semillaBase + n * 7919, densidad: P.densidad, personas: P.personas,
        cajas: cuota, potenciadores: P.poderes + (preguntas.length ? 0 : 2), peligros: P.peligros,
      });
      objetos = new Map();
      nivel.personas.forEach((p, k) => objetos.set(I(p.c, p.f), { tipo: 'persona', pal: PAL_PERSONAS[k % PAL_PERSONAS.length], visible: false, tomado: false }));
      nivel.cajas.forEach((p) => objetos.set(I(p.c, p.f), { tipo: 'caja', visible: false, tomado: false }));
      nivel.potenciadores.forEach((p) => objetos.set(I(p.c, p.f), { tipo: 'poder', poder: p.tipo, visible: false, tomado: false }));
      S.personasNivel = nivel.personas.length;
      S.rescatadosNivel = 0;
      S.tiempo = P.tiempo;
      pulsos = []; explosiones = [];
      peligros = nivel.peligros.map((p, k) => ({ ...p, dir: null, t: 0, vel: PELIGROS[p.tipo].vel + n * 0.2, fase: k * 0.37, vivo: true }));
      fondo = null; spriteK = 0;
      colocarJugador(1.6);
      actualizarHud();
    }
    function colocarJugador(listo) {
      jug = { c: nivel.inicio.c, f: nivel.inicio.f, dir: null, t: 0, mira: 'der', vel: S.vel, paso: 0 };
      S.deslizar = null;
      S.estado = 'listo';
      sinte.musica.reiniciar(); sinte.jingle('listo');
      S.tListo = listo;
      entrada.soltarTodo();
    }

    /* ---------- HUD ---------- */
    function actualizarHud() {
      const s = Math.max(0, Math.ceil(S.tiempo));
      hud.set('nivel', `${S.nivel + 1}/${N_NIVELES}`);
      hud.set('tiempo', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, s <= 30 ? 'alerta' : '');
      hud.set('puntaje', S.puntaje.toLocaleString('es-CO'));
      hud.set('vidas', '❤️'.repeat(Math.max(0, S.vidas)) + '🖤'.repeat(Math.max(0, 3 - S.vidas)));
      hud.set('rescate', `${S.rescatadosNivel}/${S.personasNivel}`);
      hud.set('poderes', `📡${S.alcance} 💠${S.maxPulsos} 👟${Math.round((S.vel - 3.6) / 0.6) + 1}${S.escudo ? ' 🛡️' : ''}`);
      hud.set('preg', preguntas.length ? `${marcador.total}/${preguntas.length}` : '—');
    }
    function sumar(p, x, y, color) {
      S.puntaje += p;
      if (x != null) textos.agregar(x, y, `+${p}`, color);
    }
    const cx = (c) => c * T + T / 2;
    const posX = (e) => posicion(e).x * T + T / 2;
    const posY = (e) => posicion(e).y * T + T / 2;

    /* ---------- reglas de paso ---------- */
    const pulsoEn = (c, f) => pulsos.some((p) => !p.hecho && p.c === c && p.f === f);
    const pasable = (c, f) => c >= 0 && f >= 0 && c < COLS && f < FILAS && nivel.celdas[I(c, f)] === CELDA.LIBRE && !pulsoEn(c, f);

    /* ---------- preguntas y potenciadores ---------- */
    async function preguntar(p) {
      S.estado = 'pregunta';
      entrada.soltarTodo();
      S.deslizar = null;
      // Espera a que se suelten A, D y Espacio: el núcleo las usa para responder.
      await entrada.esperarTeclasLibres(() => detenido, () => esc.aviso('⌨️ Suelta las teclas para ver la pregunta'));
      if (detenido) return null;
      let r = null;
      try { r = await api.preguntar(p); } catch (e) { console.warn('[JuegosArcade] pregunta:', e); }
      if (detenido || (r && r.abortada)) return null; // ventana cerrada o partida reiniciada
      r = r || { acierto: false, elegida: null, segundos: 0 };
      marcador.registrar(p, r);
      if (S.estado === 'pregunta') S.estado = 'jugando';
      if (bucle) bucle.reiniciarReloj();
      actualizarHud();
      return r;
    }
    async function abrirCaja(x, y) {
      sinte.kit();
      part.emitir(x, y, { n: 18, colores: ['#60a5fa', '#e0f2fe', '#a78bfa'], vel: 110 });
      const p = preguntas[S.preguntaIdx];
      if (!p) { sumar(100, x, y, '#93c5fd'); esc.aviso('📦 Caja de conocimiento: +100'); return; }
      S.preguntaIdx++;
      const r = await preguntar(p);
      if (!r) return;
      if (r.acierto) {
        sumar(300, posX(jug), posY(jug) - 18, '#fde68a');
        const disponibles = TIPOS_PODER.filter((t) => !maximo(t));
        aplicarPoder(disponibles.length ? disponibles[Math.floor(Math.random() * disponibles.length)] : 'escudo', true);
      } else {
        esc.aviso('❌ Sin potenciador esta vez. ¡La próxima caja es tuya!');
      }
    }
    function maximo(t) {
      return (t === 'alcance' && S.alcance >= 5) || (t === 'pulsos' && S.maxPulsos >= 5) || (t === 'velocidad' && S.vel >= 6) || (t === 'escudo' && S.escudo);
    }
    function aplicarPoder(t, porPregunta) {
      if (t === 'alcance') S.alcance = Math.min(5, S.alcance + 1);
      if (t === 'pulsos') S.maxPulsos = Math.min(5, S.maxPulsos + 1);
      if (t === 'velocidad') S.vel = Math.min(6, S.vel + 0.6);
      if (t === 'escudo') S.escudo = true;
      sinte.poder();
      sumar(50);
      part.emitir(posX(jug), posY(jug), { n: 24, color: PODERES[t].color, vel: 120 });
      esc.aviso(`${porPregunta ? '✅ ¡Correcto! ' : ''}${PODERES[t].icono} <b>${PODERES[t].nombre}</b>`);
      actualizarHud();
    }

    /* ---------- pulsos y explosiones ---------- */
    function colocarPulso() {
      if (S.estado !== 'jugando') return;
      const pc = celdaActual(jug);
      if (pulsoEn(pc.c, pc.f)) return;
      if (pulsos.filter((p) => !p.hecho).length >= S.maxPulsos) { sinte.negado(); return; }
      pulsos.push({ c: pc.c, f: pc.f, t: 2, max: 2, alcance: S.alcance, hecho: false, ultimoTic: -1 });
      sinte.pulso();
    }
    function detonar(p) {
      if (p.hecho) return;
      p.hecho = true;
      const celdas = alcanceCruz(nivel, p.c, p.f, p.alcance);
      for (const q of celdas) {
        const i = I(q.c, q.f);
        if (q.escombro) {
          nivel.celdas[i] = CELDA.LIBRE;
          sumar(10);
          part.emitir(cx(q.c), cx(q.f), { n: 14, colores: ['#b45309', '#92400e', '#a8a29e', '#78716c'], vel: 120, vida: 0.7, tam: 3.2, cuadrado: true, grav: 160 });
          part.emitir(cx(q.c), cx(q.f), { n: 6, color: 'rgba(214,211,209,0.6)', vel: 40, vida: 0.9, tam: 6 });
          const o = objetos.get(i);
          if (o) { o.visible = true; o.aparecio = S.reloj; if (o.tipo === 'persona') esc.aviso('🆘 ¡Encontraste a alguien! Ve a rescatarle.'); }
        }
        for (const otro of pulsos) if (!otro.hecho && otro.c === q.c && otro.f === q.f) otro.t = Math.min(otro.t, 0.08);
      }
      explosiones.push({ celdas, t: 0.5, max: 0.5, c: p.c, f: p.f });
      sinte.explosion();
      S.sacudida = Math.max(S.sacudida, 6);
    }
    const enExplosionPeligrosa = (c, f) => explosiones.some((e) => e.max - e.t < 0.32 && e.celdas.some((q) => q.c === c && q.f === f));

    /* ---------- daño, rescate y fin ---------- */
    function herir(motivo) {
      if (S.invul > 0 || S.estado !== 'jugando') return;
      if (S.escudo) {
        S.escudo = false; S.invul = 1.6;
        esc.aviso('🛡️ ¡El escudo te protegió!');
        sinte.negado();
        actualizarHud();
        return;
      }
      perderVida(motivo);
    }
    function perderVida(motivo) {
      S.vidas--;
      S.estado = 'muerte';
      S.tMuerte = 1.5;
      S.sacudida = 9;
      sinte.herida();
      part.emitir(posX(jug), posY(jug), { n: 30, colores: ['#f97316', '#a3e635', '#f8fafc'], vel: 150, vida: 0.9 });
      esc.aviso(motivo, 3200);
      actualizarHud();
    }
    function rescatar(o, c, f) {
      o.tomado = true;
      S.rescatadosNivel++;
      S.rescatadosTotal++;
      sumar(500, cx(c), cx(f) - 14, '#86efac');
      sinte.rescate();
      part.emitir(cx(c), cx(f), { n: 30, colores: ['#86efac', '#fde68a', '#f9a8d4', '#93c5fd'], vel: 140, vida: 0.9 });
      if (S.rescatadosNivel >= S.personasNivel) esc.aviso('🙌 ¡Todas las personas a salvo! Ve al <b>punto de encuentro</b> 🟩', 3400);
      else esc.aviso(`🙋 ¡Persona rescatada! Faltan ${S.personasNivel - S.rescatadosNivel}.`);
    }
    function nivelCompletado() {
      const bono = 1000 + Math.ceil(S.tiempo) * 10;
      S.puntaje += bono;
      sinte.nivel();
      llamar(api.confeti);
      if (S.nivel >= N_NIVELES - 1) { finalizar(true); return; }
      S.estado = 'nivel';
      const sig = NIVELES_RESCATE[S.nivel + 1];
      esc.capa.mostrar({
        clase: 'ar-capa-nivel',
        titulo: `🎉 ¡Zona ${S.nivel + 1} evacuada!`,
        cuerpo: `<div class="ar-stats">
            <div><b>${S.puntaje.toLocaleString('es-CO')}</b><small>puntaje</small></div>
            <div><b>+${bono}</b><small>bono (tiempo × 10)</small></div>
            <div><b>${S.rescatadosTotal}</b><small>personas rescatadas</small></div>
            <div><b>${marcador.aciertos}/${marcador.total}</b><small>aciertos</small></div>
          </div>
          <div class="ar-consejo"><span>🧠</span><p>${NIVELES_RESCATE[S.nivel].consejo}</p></div>
          <p class="ar-siguiente">Siguiente: <b>${sig.nombre}</b> · ${sig.personas} personas atrapadas</p>`,
        botones: [{ texto: 'Siguiente zona ▶', primario: true, accion: () => { esc.capa.ocultar(); cargarNivel(S.nivel + 1); } }],
      });
    }
    function finalizar(victoria) {
      if (S.estado === 'fin') return;
      S.estado = 'fin';
      sinte.musica.detener();
      sinte.jingle(victoria ? 'victoria' : 'gameover');
      if (victoria) llamar(api.confeti);
      const nombre = cfg && cfg.jugador ? `, ${escaparHTML(cfg.jugador)}` : '';
      esc.capa.mostrar({
        clase: victoria ? 'ar-capa-fin ar-victoria' : 'ar-capa-fin ar-derrota',
        titulo: victoria ? `🏅 ¡Misión cumplida${nombre}!` : `🚧 Fin de la misión${nombre}`,
        cuerpo: `<div class="ar-stats">
            <div><b>${S.puntaje.toLocaleString('es-CO')}</b><small>puntaje</small></div>
            <div><b>${S.rescatadosTotal}</b><small>personas rescatadas</small></div>
            <div><b>${S.nivelMax}/${N_NIVELES}</b><small>nivel alcanzado</small></div>
            <div><b>${marcador.aciertos}/${marcador.total}</b><small>preguntas</small></div>
          </div>
          <div class="ar-consejo"><span>🧠</span><p>${victoria ? 'Un buen rescate empieza por la prevención: plan familiar de emergencia, kit listo y rutas de evacuación conocidas.' : 'Después de un sismo, revisa gas, agua y electricidad, aléjate de cables caídos y dirígete al punto de encuentro.'}</p></div>`,
        botones: [{ texto: '🎓 Ver mi diploma', primario: true, accion: entregar }],
      });
      tAutoFin = setTimeout(entregar, 9000);
    }
    function entregar() {
      if (S.entregado || detenido) return;
      S.entregado = true;
      clearTimeout(tAutoFin);
      llamar(api.terminar, marcador.resultado({
        puntaje: S.puntaje,
        duracion_s: S.tJuego + marcador.segundos,
        extra: { 'Personas rescatadas': S.rescatadosTotal, 'Nivel alcanzado': `${S.nivelMax} de ${N_NIVELES}`, 'Puntaje': S.puntaje },
      }));
    }

    /* ---------- pausa ---------- */
    const enJuego = () => ['jugando', 'listo', 'muerte'].includes(S.estado);
    function pausar() {
      if (!enJuego() || S.pausa) return;
      S.pausa = true;
      entrada.soltarTodo();
      S.deslizar = null;
      esc.capa.mostrar({
        clase: 'ar-capa-pausa',
        titulo: '⏸️ Pausa',
        cuerpo: `<p class="ar-intro">El tiempo está detenido.</p><details class="ar-detalles"><summary>¿Cómo se juega?</summary>${AYUDA_RES}</details>`,
        botones: [{ texto: '▶ Continuar', primario: true, accion: reanudar }],
      });
    }
    function reanudar() {
      if (!S.pausa) return;
      S.pausa = false;
      esc.capa.ocultar();
      if (bucle) bucle.reiniciarReloj();
    }
    function alVisibilidad() { if (document.hidden) pausar(); }

    /* ---------- entrada ---------- */
    const alternarMusica = enlazarMusica(esc, sinte);
    const entrada = crearEntrada(esc, {
      activo: () => !detenido && !llamar(api.pausado) && !modalNucleoAbierta() && S.estado !== 'pregunta',
      modo: () => (S.pausa || esc.capa.visible() ? 'capa' : (enJuego() ? 'jugando' : 'nada')),
      dir: (d, presionada) => { if (presionada) S.deslizar = null; },
      deslizar: (d) => { S.deslizar = d; },
      accion: colocarPulso,
      toque: colocarPulso,
      pausa: () => (S.pausa ? reanudar() : pausar()),
      musica: alternarMusica,
    });

    /* ---------- IA de peligros ---------- */
    function decidirPeligro(pz) {
      const ops = opcionesDe(pz, pasable);
      if (!ops.length) return null;
      if (pz.tipo === 'cable') return ops.includes(pz.dir) && Math.random() > 0.12 ? pz.dir : ops[Math.floor(Math.random() * ops.length)];
      if (pz.tipo === 'replica') {
        const pj = celdaActual(jug);
        if (dist2(pz, pj) <= 64) {
          const d = pasoHacia(COLS, FILAS, pasable, pz, pj, OPUESTA[pz.dir]);
          if (d) return d;
        }
      }
      return ops[Math.floor(Math.random() * ops.length)];
    }

    /* ---------- actualización ---------- */
    function actualizar(h) {
      if (S.estado === 'listo') { S.tListo -= h; if (S.tListo <= 0) S.estado = 'jugando'; return; }
      if (S.estado === 'muerte') {
        S.tMuerte -= h;
        if (S.tMuerte <= 0) {
          if (S.vidas <= 0) { finalizar(false); return; }
          colocarJugador(0.6);
          S.invul = 2.5;
        }
        return;
      }
      if (S.estado !== 'jugando') return;
      S.tJuego += h;
      S.tiempo -= h;
      if (S.invul > 0) S.invul -= h;
      if (S.tiempo <= 0) {
        S.tiempo = 60;
        perderVida('⏱️ ¡Se acabó el tiempo! Tienes 60 s más para terminar el rescate.');
        return;
      }

      // Rescatista: tecla sostenida (o deslizamiento que sigue hasta topar).
      const deseada = entrada.actual() || S.deslizar;
      jug.vel = S.vel;
      const antes = posicion(jug);
      avanzar(jug, deseada, pasable, h, false);
      const ahora = posicion(jug);
      if (antes.x !== ahora.x || antes.y !== ahora.y) jug.paso += h * 16;
      else if (S.deslizar && jug.t === 0) S.deslizar = null;

      const pc = celdaActual(jug);
      const o = objetos.get(I(pc.c, pc.f));
      if (o && o.visible && !o.tomado) {
        if (o.tipo === 'persona') rescatar(o, pc.c, pc.f);
        else if (o.tipo === 'poder') { o.tomado = true; aplicarPoder(o.poder, false); }
        else if (o.tipo === 'caja') { o.tomado = true; abrirCaja(cx(pc.c), cx(pc.f)); return; }
      }
      if (pc.c === nivel.salida.c && pc.f === nivel.salida.f && S.rescatadosNivel >= S.personasNivel) { nivelCompletado(); return; }

      // Pulsos (tic-tac que se acelera en el último tramo)
      for (const p of pulsos) {
        if (p.hecho) continue;
        p.t -= h;
        const tic = Math.floor(p.t * (p.t < 0.8 ? 8 : 3));
        if (tic !== p.ultimoTic) { p.ultimoTic = tic; sinte.tic(p.t < 0.8); }
        if (p.t <= 0) detonar(p);
      }
      pulsos = pulsos.filter((p) => !p.hecho);
      for (const e of explosiones) e.t -= h;
      explosiones = explosiones.filter((e) => e.t > 0);

      // Daño de la explosión
      if (explosiones.length) {
        for (const pz of peligros) {
          const q = celdaActual(pz);
          if (!enExplosionPeligrosa(q.c, q.f)) continue;
          pz.vivo = false;
          sumar(200, posX(pz), posY(pz) - 10, '#fde68a');
          sinte.neutraliza(1);
          part.emitir(posX(pz), posY(pz), { n: 26, color: PELIGROS[pz.tipo].color, vel: 140 });
          esc.aviso(`✅ ${PELIGROS[pz.tipo].neutralizado}`);
        }
        peligros = peligros.filter((pz) => pz.vivo);
        if (enExplosionPeligrosa(pc.c, pc.f)) { herir('💠 ¡Cuidado! Aléjate de la cruz del pulso antes de que se active.'); if (S.estado !== 'jugando') return; }
      }

      // Peligros
      for (const pz of peligros) {
        avanzar(pz, decidirPeligro, pasable, h, true);
        if (chocan(jug, pz, 0.62)) { herir(PELIGROS[pz.tipo].motivo); if (S.estado !== 'jugando') return; }
      }
    }

    /* ---------- dibujo ---------- */
    function pintarFondo(g) {
      const az = crearAzar(semillaBase + S.nivel);
      for (let f = 0; f < FILAS; f++) {
        for (let c = 0; c < COLS; c++) {
          const x = c * T, y = f * T;
          if (nivel.celdas[I(c, f)] === CELDA.FIRME) {
            const borde = c === 0 || f === 0 || c === COLS - 1 || f === FILAS - 1;
            g.fillStyle = borde ? '#334155' : '#64748b';
            g.fillRect(x, y, T, T);
            g.fillStyle = borde ? '#475569' : '#94a3b8';
            g.fillRect(x + 2, y + 2, T - 4, 5);
            g.fillStyle = 'rgba(0,0,0,0.35)';
            g.fillRect(x + 2, y + T - 6, T - 4, 4);
            if (borde) {
              // franja de precaución amarilla y negra
              g.save();
              g.beginPath(); g.rect(x, y + T / 2 - 4, T, 8); g.clip();
              for (let k = -2; k < 6; k++) {
                g.fillStyle = k % 2 ? '#111827' : '#facc15';
                g.beginPath(); g.moveTo(x + k * 10, y + T / 2 + 4); g.lineTo(x + k * 10 + 10, y + T / 2 - 4); g.lineTo(x + k * 10 + 20, y + T / 2 - 4); g.lineTo(x + k * 10 + 10, y + T / 2 + 4); g.fill();
              }
              g.restore();
            } else {
              g.fillStyle = 'rgba(15,23,42,0.5)';
              for (const [a, b] of [[10, 14], [28, 14], [10, 28], [28, 28]]) { g.beginPath(); g.arc(x + a, y + b, 1.8, 0, TAU); g.fill(); }
            }
          } else {
            g.fillStyle = (c + f) % 2 ? '#2b3039' : '#2f3540';
            g.fillRect(x, y, T, T);
            if (az() < 0.35) {
              g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1;
              g.beginPath();
              let px = x + az() * T, py = y + az() * T;
              g.moveTo(px, py);
              for (let k = 0; k < 3; k++) { px += (az() - 0.5) * 16; py += (az() - 0.5) * 16; g.lineTo(px, py); }
              g.stroke();
            }
          }
        }
      }
    }
    function pintarEscombro(g, variante) {
      const az = crearAzar(1000 + variante * 31);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath(); g.ellipse(T / 2, T / 2 + 6, 17, 11, 0, 0, TAU); g.fill();
      g.fillStyle = '#57534e';
      g.beginPath(); g.ellipse(T / 2, T / 2 + 3, 17, 12, 0, 0, TAU); g.fill();
      const colores = ['#b45309', '#92400e', '#a16207', '#78716c', '#9a3412', '#a8a29e'];
      for (let k = 0; k < 9; k++) {
        const px = 6 + az() * 28, py = 7 + az() * 24, w = 7 + az() * 8, h = 4 + az() * 5, rot = (az() - 0.5) * 1.6;
        g.save(); g.translate(px, py); g.rotate(rot);
        g.fillStyle = colores[Math.floor(az() * colores.length)];
        g.fillRect(-w / 2, -h / 2, w, h);
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(-w / 2, -h / 2, w, 1.4);
        g.restore();
      }
      g.strokeStyle = '#3f3f46'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(8 + az() * 6, 10); g.lineTo(30 + az() * 6, 30); g.stroke(); // varilla
    }
    function prepararSprites() {
      const k = esc.factor;
      spriteK = k;
      fondo = crearSprite(W, H, k, pintarFondo);
      spritesEscombro = [0, 1, 2, 3, 4].map((v) => crearSprite(T, T, k, (g) => pintarEscombro(g, v)));
    }
    esc.alRedimensionar = () => { spriteK = 0; };

    function dibujarSalida(g, t) {
      const x = nivel.salida.c * T, y = nivel.salida.f * T;
      const activa = S.rescatadosNivel >= S.personasNivel;
      if (activa) {
        g.globalAlpha = 0.35 + Math.sin(t * 5) * 0.2;
        g.fillStyle = '#22c55e';
        g.beginPath(); g.arc(x + T / 2, y + T / 2, 20 + Math.sin(t * 5) * 2, 0, TAU); g.fill();
        g.globalAlpha = 1;
      }
      g.fillStyle = activa ? '#16a34a' : '#475569';
      rrect(g, x + 5, y + 5, T - 10, T - 10, 5); g.fill();
      g.strokeStyle = '#f8fafc'; g.lineWidth = 2; g.stroke();
      // Punto de encuentro: cuatro flechas hacia un grupo de personas.
      g.fillStyle = '#f8fafc';
      const m = T / 2;
      for (const [ax, ay, rot] of [[x + 10, y + 10, Math.PI * 0.25], [x + T - 10, y + 10, Math.PI * 0.75], [x + T - 10, y + T - 10, Math.PI * 1.25], [x + 10, y + T - 10, Math.PI * 1.75]]) {
        g.save(); g.translate(ax, ay); g.rotate(rot);
        g.beginPath(); g.moveTo(4, 0); g.lineTo(-2, -3.5); g.lineTo(-2, 3.5); g.closePath(); g.fill();
        g.restore();
      }
      for (const dx of [-5, 0, 5]) { g.beginPath(); g.arc(x + m + dx, y + m - 3, 2.2, 0, TAU); g.fill(); g.fillRect(x + m + dx - 1.8, y + m, 3.6, 5); }
      if (!activa) { g.font = `12px ${FUENTE_EMOJI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🔒', x + T - 8, y + 9); }
    }
    function dibujarPeligro(g, pz, t) {
      const x = posX(pz), y = posY(pz);
      if (pz.tipo === 'gas') {
        for (let k = 0; k < 5; k++) {
          const a = t * 1.3 + k * 1.26 + pz.fase * 5;
          g.fillStyle = `rgba(190,242,100,${0.28 + 0.08 * Math.sin(t * 3 + k)})`;
          g.beginPath(); g.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 5, 9 + Math.sin(t * 2 + k) * 1.5, 0, TAU); g.fill();
        }
        g.font = `13px ${FUENTE_EMOJI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('☣️', x, y);
      } else if (pz.tipo === 'cable') {
        const curva = () => { g.beginPath(); g.moveTo(x - 14, y + 8); g.quadraticCurveTo(x - 2, y - 14 + Math.sin(t * 6) * 3, x + 12, y + 4); g.stroke(); };
        g.lineCap = 'round';
        g.strokeStyle = '#0f172a'; g.lineWidth = 4; curva();
        g.strokeStyle = '#f97316'; g.lineWidth = 1.5; curva();
        g.lineCap = 'butt';
        g.strokeStyle = '#fde047'; g.lineWidth = 1.6;
        g.shadowColor = '#fde047'; g.shadowBlur = 8;
        for (let k = 0; k < 3; k++) {
          if (Math.random() < 0.5) continue;
          g.beginPath();
          let px = x + 12, py = y + 4;
          g.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (Math.random() - 0.3) * 9; py += (Math.random() - 0.5) * 10; g.lineTo(px, py); }
          g.stroke();
        }
        g.shadowBlur = 0;
      } else {
        dibujarOnda(g, x, y, '#fb7185', t, pz.fase, { radio: 11 });
      }
    }
    function dibujarObjeto(g, o, c, f, t) {
      const x = cx(c), y = cx(f);
      const ap = o.aparecio != null ? limitar((S.reloj - o.aparecio) / 0.35, 0.01, 1) : 1;
      g.save(); g.translate(x, y); g.scale(ap, ap);
      if (o.tipo === 'persona') {
        dibujarPersonaje(g, 0, 3, 'abajo', t * 6, o.pal, 0.9);
        g.strokeStyle = o.pal.piel; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); g.moveTo(7, 1); g.lineTo(11 + Math.sin(t * 9) * 2, -8); g.stroke();
        g.lineCap = 'butt';
        g.font = `800 8px ${FUENTE}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#ef4444'; rrect(g, -11, -19, 22, 10, 5); g.fill();
        g.fillStyle = '#fff'; g.fillText('SOS', 0, -13.6);
      } else if (o.tipo === 'caja') {
        const b = Math.sin(t * 4) * 1.5;
        g.globalAlpha = 0.45 + Math.sin(t * 4) * 0.15;
        g.fillStyle = '#60a5fa'; g.beginPath(); g.arc(0, 0, 17, 0, TAU); g.fill();
        g.globalAlpha = 1;
        g.fillStyle = '#1d4ed8'; rrect(g, -12, -11 + b, 24, 22, 4); g.fill();
        g.strokeStyle = '#93c5fd'; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = '#fde68a'; g.font = `900 16px ${FUENTE}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('?', 0, 1 + b);
      } else {
        const P = PODERES[o.poder];
        g.globalAlpha = 0.5 + Math.sin(t * 5) * 0.2;
        g.fillStyle = P.color; g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill();
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(2,6,23,0.85)'; rrect(g, -12, -12, 24, 24, 6); g.fill();
        g.strokeStyle = P.color; g.lineWidth = 2; g.stroke();
        g.font = `15px ${FUENTE_EMOJI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(P.icono, 0, 1);
      }
      g.restore();
    }

    function dibujar() {
      const g = esc.ctx, k = esc.factor, t = S.reloj;
      if (!nivel) return;
      if (!fondo || spriteK !== k) prepararSprites();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, esc.lienzo.width, esc.lienzo.height);
      let sx = 0, sy = 0;
      if (S.sacudida > 0.2 && !reducido) { sx = (Math.random() - 0.5) * S.sacudida; sy = (Math.random() - 0.5) * S.sacudida; }
      g.setTransform(k, 0, 0, k, sx * k, sy * k);
      g.drawImage(fondo, 0, 0, W, H);

      // Vista previa de la cruz de cada pulso (enseña a apartarse)
      for (const p of pulsos) {
        g.fillStyle = p.t < 0.8 ? `rgba(239,68,68,${0.12 + Math.abs(Math.sin(t * 14)) * 0.12})` : 'rgba(45,212,191,0.1)';
        for (const q of alcanceCruz(nivel, p.c, p.f, p.alcance)) g.fillRect(q.c * T + 2, q.f * T + 2, T - 4, T - 4);
      }
      dibujarSalida(g, t);
      for (const [i, o] of objetos) {
        if (!o.visible || o.tomado) continue;
        dibujarObjeto(g, o, i % COLS, Math.floor(i / COLS), t);
      }
      // Escombros + llamadas de auxilio de las personas ocultas
      for (let i = 0; i < nivel.celdas.length; i++) {
        if (nivel.celdas[i] !== CELDA.ESCOMBRO) continue;
        const c = i % COLS, f = Math.floor(i / COLS);
        g.drawImage(spritesEscombro[(c * 7 + f * 13) % spritesEscombro.length], c * T, f * T, T, T);
        const o = objetos.get(i);
        if (o && o.tipo === 'persona' && !o.visible) {
          const p = ((t + c * 0.37) % 4) / 1.4;
          if (p < 1) {
            g.strokeStyle = `rgba(254,202,202,${(1 - p) * 0.8})`; g.lineWidth = 1.6;
            for (let a = 0; a < 2; a++) { g.beginPath(); g.arc(cx(c), cx(f), 6 + p * 10 + a * 4, -Math.PI * 0.8, -Math.PI * 0.2); g.stroke(); }
          }
        }
      }
      // Pulsos de despeje (hexágono luminoso con anillo de cuenta regresiva)
      for (const p of pulsos) {
        const x = cx(p.c), y = cx(p.f);
        const prog = 1 - p.t / p.max;
        const latido = 1 + Math.sin(t * (p.t < 0.8 ? 30 : 10)) * 0.08;
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(x, y + 12, 11, 4, 0, 0, TAU); g.fill();
        g.save(); g.translate(x, y); g.scale(latido, latido);
        const gr = g.createRadialGradient(-3, -3, 1, 0, 0, 13);
        gr.addColorStop(0, '#ecfeff'); gr.addColorStop(0.45, '#22d3ee'); gr.addColorStop(1, '#0e7490');
        g.fillStyle = gr;
        g.beginPath();
        for (let q = 0; q < 6; q++) { const a = q / 6 * TAU - Math.PI / 2; g.lineTo(Math.cos(a) * 12, Math.sin(a) * 12); }
        g.closePath(); g.fill();
        g.fillStyle = p.t < 0.8 && Math.floor(t * 12) % 2 ? '#ef4444' : '#f8fafc';
        g.beginPath(); g.arc(0, 0, 3.5, 0, TAU); g.fill();
        g.restore();
        g.strokeStyle = p.t < 0.8 ? '#f87171' : '#67e8f9'; g.lineWidth = 2.5;
        g.beginPath(); g.arc(x, y, 16, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - prog)); g.stroke();
      }
      // Explosiones
      for (const e of explosiones) {
        const a = e.t / e.max;
        for (const q of e.celdas) {
          const x = q.c * T, y = q.f * T;
          const gr = g.createRadialGradient(x + T / 2, y + T / 2, 2, x + T / 2, y + T / 2, T * 0.75);
          gr.addColorStop(0, `rgba(255,255,255,${0.95 * a})`);
          gr.addColorStop(0.5, `rgba(103,232,249,${0.75 * a})`);
          gr.addColorStop(1, 'rgba(14,116,144,0)');
          g.fillStyle = gr;
          g.fillRect(x - 4, y - 4, T + 8, T + 8);
        }
        g.strokeStyle = `rgba(207,250,254,${a})`; g.lineWidth = 3;
        g.beginPath(); g.arc(cx(e.c), cx(e.f), (1 - a) * T * 1.6 + 6, 0, TAU); g.stroke();
      }
      for (const pz of peligros) dibujarPeligro(g, pz, t);
      // Rescatista
      if (S.estado === 'muerte') {
        const p = 1 - S.tMuerte / 1.5;
        g.save(); g.translate(posX(jug), posY(jug)); g.rotate(p * TAU * 1.5); g.globalAlpha = 1 - p * 0.7;
        dibujarPersonaje(g, 0, 0, 'abajo', 0, PAL_RESCATISTA, 1.15 - p * 0.4);
        g.restore();
      } else {
        const parpadeo = S.invul > 0 && Math.floor(t * 12) % 2 === 0;
        if (!parpadeo) dibujarPersonaje(g, posX(jug), posY(jug), jug.mira, jug.paso, PAL_RESCATISTA, 1.15);
        if (S.escudo) {
          g.strokeStyle = `rgba(167,139,250,${0.6 + Math.sin(t * 6) * 0.25})`; g.lineWidth = 2.5;
          g.beginPath(); g.arc(posX(jug), posY(jug), 19, 0, TAU); g.stroke();
        }
      }
      part.dibujar(g);
      textos.dibujar(g);

      if (S.estado === 'listo') dibujarLetrero(g, W, H, S.tListo > 0.5 ? '¡Atentos!' : '¡A rescatar!', NIVELES_RESCATE[S.nivel].nombre, '#fb923c', '#facc15');
      if (S.tiempo <= 30 && S.estado === 'jugando') {
        g.fillStyle = `rgba(239,68,68,${0.06 + Math.abs(Math.sin(t * 4)) * 0.06})`;
        g.fillRect(0, 0, W, H);
      }
      const vig = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H * 0.9);
      vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.38)');
      g.fillStyle = vig; g.fillRect(0, 0, W, H);
    }

    /* ---------- arranque ---------- */
    cargarNivel(0);
    S.estado = 'inicio';
    esc.capa.mostrar({
      clase: 'ar-capa-inicio',
      titulo: '<span class="ar-logo">🧱</span> Brigada de rescate',
      cuerpo: `<p class="ar-sub">Rescate tras el sismo · ${preguntas.length ? `${preguntas.length} preguntas en juego` : 'sin preguntas configuradas'}</p>
               <h3 class="ar-h3">¿Cómo se juega?</h3>${AYUDA_RES}`,
      botones: [{ texto: '¡A rescatar! ▶', primario: true, accion: () => { sinte.despertar(); esc.capa.ocultar(); cargarNivel(0); } }],
    });
    document.addEventListener('visibilitychange', alVisibilidad);
    bucle = crearBucle({
      activo: () => !S.pausa && enJuego(),
      actualizar,
      alCuadro: (dt) => {
        if ((llamar(api.pausado) || modalNucleoAbierta()) && !S.pausa) pausar();
        S.reloj += dt;
        sinte.musica.actualizar({
          tema: 'brigada',
          sonar: !S.pausa && !llamar(api.pausado) && !modalNucleoAbierta() && ['jugando', 'pregunta', 'muerte'].includes(S.estado),
          atenuar: S.estado === 'pregunta' || S.estado === 'muerte',
          modo: S.tiempo <= 30 ? 'tension' : 'normal',
        });
      },
      dibujar: (dt) => {
        S.sacudida *= Math.pow(0.02, dt);
        part.actualizar(dt);
        textos.actualizar(dt);
        actualizarHud();
        dibujar();
      },
    });

    function detener() {
      if (detenido) return;
      detenido = true;
      bucle.detener();
      clearTimeout(tAutoFin);
      document.removeEventListener('visibilitychange', alVisibilidad);
      entrada.destruir();
      sinte.cerrar();
      esc.destruir();
    }
    return { detener };
  }

  /* ==========================================================================
   *  6. REGISTRO EN EL NÚCLEO
   * ========================================================================== */
  const DEFINICIONES = [
    {
      id: 'laberinto-cartago',
      nombre: 'Laberinto de Cartago',
      icono: '🧭',
      descripcion: 'Arcade de persecución por las calles de Cartago: recoge gotas de saber, toma kits, responde y calma las réplicas sísmicas.',
      color: '#2dd4bf',
      etiqueta: 'Arcade',
      config: { cantidad: true, nivel: true, temas: true, tiempo: false },
      musica: false, // trae su propia música chiptune; el núcleo no debe poner la suya
      ayuda: AYUDA_LAB,
      iniciar: (area, cfg, api) => iniciarLaberinto(area, cfg, api),
    },
    {
      id: 'brigada-rescate',
      nombre: 'Brigada de rescate',
      icono: '🧱',
      descripcion: 'Arcade de rescate tras un sismo: abre escombros con pulsos, salva personas, esquiva gas, cables y réplicas, y llega al punto de encuentro.',
      color: '#f97316',
      etiqueta: 'Arcade',
      config: { cantidad: true, nivel: true, temas: true, tiempo: false },
      musica: false, // trae su propia música chiptune; el núcleo no debe poner la suya
      ayuda: AYUDA_RES,
      iniciar: (area, cfg, api) => iniciarBrigada(area, cfg, api),
    },
  ];

  let registrados = false;
  function registrar() {
    if (registrados) return true;
    if (typeof Juegos === 'undefined' || !Juegos || typeof Juegos.registrar !== 'function') return false;
    DEFINICIONES.forEach((d) => {
      try { Juegos.registrar(d); } catch (e) { console.warn('[JuegosArcade] No se pudo registrar', d.id, e); }
    });
    registrados = true;
    return true;
  }
  if (typeof window !== 'undefined' && typeof document !== 'undefined' && !registrar()) {
    // El núcleo aún no existe: se reintenta cuando el documento termine de cargar.
    document.addEventListener('DOMContentLoaded', registrar, { once: true });
    window.addEventListener('load', registrar, { once: true });
  }

  return {
    registrar,
    definiciones: DEFINICIONES,
    _puras: {
      DIRS, ORDEN_DIRS, OPUESTA, CELDA, TIPOS_PODER, MAPAS_LABERINTO, REPLICAS, NIVELES_RESCATE,
      crearAzar, barajar, bfs, pasoHacia, avanzar, posicion, celdaActual, chocan, opcionesDe, mejorOpcion,
      parsearMapa, decidirReplica, repartirCuota, generarNivelRescate, alcanceCruz, crearMarcador,
      notaMidi, compilarTema, TEMAS_MUSICA, JINGLES, crearSinte,
    },
  };
})();

if (typeof module === 'object' && module && module.exports) module.exports = JuegosArcade;
