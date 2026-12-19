/**
 * ============================================================================
 *  MÓDULO: Movilidad — modelo matemático del desplazamiento en una evacuación
 * ============================================================================
 *
 *  RESPONSABILIDAD
 *    Dada una ruta real de OSRM (calles de OpenStreetMap con sus nodos y la
 *    velocidad de cada tramo), estima CUÁNTO SE TARDA una persona a pie, en
 *    bicicleta, en moto o en carro, con tráfico, intersecciones y el «caos»
 *    de una emergencia, y AUDITA que un vehículo no vaya en contravía.
 *
 *  MODELO (todas las cifras son SUPUESTOS declarados; se muestran en la app)
 *
 *  1) Peatón — velocidad según la densidad de gente (Weidmann, 1993):
 *         v(ρ) = v₀ · [1 − exp(−γ · (1/ρ − 1/ρ_max))]
 *       v₀ = 1,34 m/s, γ = 1,913 p/m², ρ_max = 5,4 p/m².
 *       Evacuación por sismo: ρ ~ U(0,3 ; 1,8) p/m² (salida masiva);
 *       situación normal: ρ ~ U(0,1 ; 0,6). Factor personal k ~ N(1 ; 0,1)
 *       (edad, condición física, carga).
 *
 *  2) Vehículos — tiempo libre por tramo con el LÍMITE LEGAL:
 *         t₀ = Σ dᵢ / min(sᵢ, v_lím,i)
 *       sᵢ = velocidad del tramo según OSRM; v_lím = 50 km/h en vía urbana y
 *       30 km/h en zonas escolares y residenciales (Ley 2251 de 2022) o el
 *       maxspeed de OSM si está mapeado.
 *     Congestión — función BPR (Bureau of Public Roads, 1964):
 *         F = 1 + α · xᵝ,   α = 0,15,  β = 4,
 *       x = relación volumen/capacidad = demanda de la hora + oleada de la
 *       emergencia (sismo: +U(0,4 ; 0,9), todos salen a la vez; inundación:
 *       +U(0,2 ; 0,5)). La moto y la bicicleta se filtran entre carros:
 *       sienten solo una fracción de x (moto 0,6·x; bici 0,4·x).
 *     Intersecciones — demora por maniobra δ ~ U(4 ; 15) s en carro (más si
 *       los semáforos se apagan tras un sismo: ×1,8 con probabilidad 0,6).
 *     Obstrucciones («caos») — escombros, carros detenidos, postes: llegan
 *       como un proceso de Poisson con tasa λ por km (sismo 0,15/km,
 *       inundación 0,10/km); cada una cuesta una demora ~ Exp(media 90 s)
 *       al carro; la moto la rodea en parte (×0,4), la bici (×0,25).
 *
 *  3) Monte Carlo — se simulan N = 500 escenarios con números aleatorios
 *     reproducibles (semilla fija por ruta y modo) y se reportan los
 *     percentiles P10, P50 (mediana) y P90 del tiempo de llegada.
 *
 *  4) Auditoría de contravía — data/sentidos_viales.json trae, para cada vía
 *     de un solo sentido de Cartago (OSM oneway), la lista ORDENADA de nodos.
 *     Si la ruta pasa del nodo b al nodo a cuando la vía solo permite a → b,
 *     es CONTRAVÍA. Carro y moto: debe dar 0 (el ruteo de OSRM respeta los
 *     sentidos); a pie es legal; en bici se debe bajar y caminar
 *     (OSRM marca ese tramo como «pushing bike»).
 *
 *  LIMITACIONES: no hay datos de tráfico EN VIVO (Google y Waze los cobran
 *  o no los abren). La demanda por hora es un perfil típico de ciudad
 *  intermedia, no medido en Cartago. Es un modelo DIDÁCTICO.
 *
 *  DEPENDENCIAS  ninguna (usa fetch para cargar los sentidos viales).
 * ============================================================================
 */
const Movilidad = (() => {
  /* ---------- Parámetros del modelo (supuestos documentados) ---------- */
  const P = {
    N: 500,
    TOLERANCIA_CRUCE_M: 3,                // auditoría de contravía: ver auditar()
    WEIDMANN: { v0: 1.34, gamma: 1.913, rhoMax: 5.4 },
    BPR: { alfa: 0.15, beta: 4 },
    LIMITE_URBANO_MS: 50 / 3.6,           // Ley 2251 de 2022
    // Demanda típica por hora (relación volumen/capacidad, 0 = vacío, 1 = capacidad).
    DEMANDA_HORA: [0.15, 0.1, 0.1, 0.1, 0.15, 0.35, 0.7, 0.95, 0.8, 0.6, 0.6, 0.7, 0.85, 0.8, 0.65, 0.6, 0.7, 0.9, 0.95, 0.75, 0.55, 0.4, 0.3, 0.2],
    OLEADA: { sismo: [0.4, 0.9], inundacion: [0.2, 0.5], normal: [0, 0] },
    OBSTRUCCIONES_KM: { sismo: 0.15, inundacion: 0.10, normal: 0.02 },
    DEMORA_OBSTRUCCION_S: 90,
    MODOS: {
      pie:   { nombre: 'A pie',      icono: '🚶', fraccionTrafico: 0,   giro: [0, 5],  obstruccion: 0.05 },
      bici:  { nombre: 'Bicicleta',  icono: '🚲', fraccionTrafico: 0.4, giro: [2, 8],  obstruccion: 0.25, v: [4.2, 0.6], empujando: 1.1 },
      moto:  { nombre: 'Moto',       icono: '🏍️', fraccionTrafico: 0.6, giro: [3, 10], obstruccion: 0.4 },
      carro: { nombre: 'Carro',      icono: '🚗', fraccionTrafico: 1,   giro: [4, 15], obstruccion: 1 },
    },
  };

  /* ---------- Números aleatorios reproducibles ---------- */
  function semilla(texto) { let h = 2166136261; for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const unif = (rnd, [a, b]) => a + (b - a) * rnd();
  const normal = (rnd, m, s) => m + s * Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const expo = (rnd, media) => -media * Math.log(1 - rnd());
  function poisson(rnd, lambda) { let k = 0, p = Math.exp(-lambda), s = p; const u = rnd(); while (u > s && k < 50) { k++; p *= lambda / k; s += p; } return k; }

  /* ---------- Fórmulas ---------- */
  /** Velocidad peatonal (m/s) según la densidad ρ (personas/m²), Weidmann 1993. */
  function weidmann(rho) {
    const { v0, gamma, rhoMax } = P.WEIDMANN;
    if (rho >= rhoMax) return 0;
    return v0 * (1 - Math.exp(-gamma * (1 / rho - 1 / rhoMax)));
  }
  /** Factor de congestión BPR: tiempo real / tiempo libre. */
  const bpr = (x) => 1 + P.BPR.alfa * Math.pow(Math.max(0, x), P.BPR.beta);

  /* ---------- Sentidos viales de Cartago ---------- */
  let sentidos = null;     // Map "a>b" (prohibido) → vía
  let limites = null;      // Map "a>b" y "b>a" → maxspeed m/s
  async function cargarSentidos() {
    if (sentidos) return sentidos;
    const j = await fetch('data/sentidos_viales.json').then((r) => r.json());
    sentidos = new Map(); limites = new Map();
    j.vias.forEach((v) => {
      const n = v.sentido === -1 ? [...v.nodos].reverse() : v.nodos;
      const lim = parseFloat(v.maxspeed);
      for (let i = 0; i < n.length - 1; i++) {
        sentidos.set(`${n[i + 1]}>${n[i]}`, v);               // el sentido opuesto está prohibido
        if (lim) { limites.set(`${n[i]}>${n[i + 1]}`, lim / 3.6); }
      }
    });
    return sentidos;
  }

  /**
   * Revisa par a par los nodos de la ruta.
   * @returns {{tramos:number, metros:number, vias:string[], revisados:number}}
   */
  function auditar(ruta) {
    const a = ruta.anotacion; if (!a?.nodes || !sentidos) return null;
    let tramos = 0, metros = 0, revisados = 0; const vias = new Set();
    // El primer y el último tramo son PARCIALES: la partida y la llegada se proyectan a mitad
    // de cuadra y OSRM puede reportar ese pedazo con los nodos invertidos (artefacto de
    // ~1 m, no una contravía real). Por eso se revisan los tramos interiores.
    for (let i = 1; i < a.nodes.length - 2; i++) {
      const clave = `${a.nodes[i]}>${a.nodes[i + 1]}`;
      revisados++;
      const v = sentidos.get(clave);
      // Tolerancia: tramos de < 3 m son el CRUCE de una intersección (dos nodos OSM casi
      // juntos sobre la vía transversal), no un recorrido en contravía.
      const d = a.distance?.[i] ?? 99;
      if (v && !v.bici_contraflujo && d >= P.TOLERANCIA_CRUCE_M) { tramos++; metros += d; vias.add(v.nombre); }
    }
    return { tramos, metros, vias: [...vias], revisados };
  }

  /** Metros que OSRM marca para recorrer empujando la bicicleta (contravía o andén). */
  const metrosEmpujando = (ruta) => (ruta.pasos || []).filter((p) => p.mode === 'pushing bike').reduce((s, p) => s + p.distance, 0);
  const maniobras = (ruta) => (ruta.pasos || []).filter((p) => !['depart', 'arrive'].includes(p.maneuver?.type) && p.maneuver?.type !== 'new name').length;

  /** Tiempo libre de un vehículo respetando el límite legal en cada tramo (s). */
  function tiempoLibreVehiculo(ruta) {
    const a = ruta.anotacion;
    if (!a?.distance || !a?.speed) return ruta.distancia_m / Math.min(P.LIMITE_URBANO_MS, ruta.distancia_m / ruta.duracion_s);
    let t = 0;
    for (let i = 0; i < a.distance.length; i++) {
      const lim = limites?.get(`${a.nodes?.[i]}>${a.nodes?.[i + 1]}`) || P.LIMITE_URBANO_MS;
      const v = Math.max(1, Math.min(a.speed[i] || lim, lim));
      t += a.distance[i] / v;
    }
    return t;
  }

  /**
   * Simulación Monte Carlo del tiempo de llegada.
   * @param ruta  {distancia_m, duracion_s, pasos, anotacion}
   * @param modo  'pie' | 'bici' | 'moto' | 'carro'
   * @param escenario 'sismo' | 'inundacion' | 'normal'
   * @param hora  0‑23
   */
  function modelar(ruta, modo, escenario = 'sismo', hora = new Date().getHours()) {
    const M = P.MODOS[modo], D = ruta.distancia_m, km = D / 1000;
    const rnd = mulberry32(semilla(`${modo}|${escenario}|${hora}|${Math.round(D)}|${ruta.coords?.length}`));
    const giros = maniobras(ruta), empuje = modo === 'bici' ? metrosEmpujando(ruta) : 0;
    const t0v = (modo === 'moto' || modo === 'carro') ? tiempoLibreVehiculo(ruta) : 0;
    const xHora = P.DEMANDA_HORA[hora % 24];
    const tiempos = [], factores = [];
    for (let k = 0; k < P.N; k++) {
      const x = (xHora + unif(rnd, P.OLEADA[escenario] || [0, 0])) * M.fraccionTrafico;
      const F = bpr(x);
      const semaforosApagados = escenario === 'sismo' && rnd() < 0.6;
      const demoraGiro = giros * unif(rnd, M.giro) * (semaforosApagados && modo !== 'pie' ? 1.8 : 1);
      const nObs = poisson(rnd, (P.OBSTRUCCIONES_KM[escenario] || 0) * km);
      let demoraObs = 0; for (let i = 0; i < nObs; i++) demoraObs += expo(rnd, P.DEMORA_OBSTRUCCION_S) * M.obstruccion;
      let t;
      if (modo === 'pie') {
        const rho = escenario === 'sismo' ? unif(rnd, [0.3, 1.8]) : unif(rnd, [0.1, 0.6]);
        const v = Math.max(0.3, weidmann(rho) * Math.max(0.6, normal(rnd, 1, 0.1)));
        t = D / v;
      } else if (modo === 'bici') {
        const v = Math.min(6, Math.max(2.5, normal(rnd, M.v[0], M.v[1])));
        t = ((D - empuje) / v + empuje / M.empujando) * F;
      } else {
        t = t0v * F;
      }
      tiempos.push(t + demoraGiro + demoraObs);
      factores.push(F);
    }
    tiempos.sort((a, b) => a - b);
    const pct = (p) => tiempos[Math.min(tiempos.length - 1, Math.floor(p * tiempos.length))];
    const p50 = pct(0.5);
    return {
      modo, nombre: M.nombre, icono: M.icono, distancia_m: D,
      p10: pct(0.1), p50, p90: pct(0.9),
      v_media_kmh: (D / p50) * 3.6,
      factor_trafico: factores.reduce((s, f) => s + f, 0) / factores.length,
      maniobras: giros, empujando_m: empuje,
      prob_10min: tiempos.filter((t) => t <= 600).length / tiempos.length,
      contravia: (modo === 'pie') ? null : auditar(ruta),
      hora, escenario, muestras: P.N,
    };
  }

  return { P, weidmann, bpr, cargarSentidos, auditar, modelar, tiempoLibreVehiculo };
})();
