/**
 * ============================================================================
 *  MÓDULO: Direcciones — nomenclatura urbana colombiana resuelta EN EL NAVEGADOR
 * ============================================================================
 *  RESPONSABILIDAD  Convertir «Cra 6 # 13-50» en coordenadas sin enviar la
 *                   dirección a ningún servicio externo (privacidad).
 *  CÓMO FUNCIONA    En Colombia la placa «# 13-50» sobre la Carrera 6 quiere
 *                   decir: desde la esquina con la Calle 13, a 50 m por la
 *                   Carrera 6 en dirección a la Calle 14 (la placa crece hacia
 *                   la calle siguiente). Entonces:
 *                     1. se lee la vía principal (tipo, número, letra, «bis», «norte»);
 *                     2. se busca su cruce con la vía generadora (Calle 13);
 *                     3. se busca el cruce con la siguiente (Calle 13A, 13B… o 14);
 *                     4. se avanza la placa en metros desde la esquina hacia ella
 *                        y el punto se pega a la vía principal.
 *  DATOS            data/calles.geojson: vías con nombre de © OpenStreetMap (ODbL),
 *                   descargadas con tools/descargar_datos.py (paso «calles»).
 *  PRECISIÓN        'placa' (esquina + metros), 'esquina' (no se halló la calle
 *                   siguiente), 'via' (solo la vía). Las placas reales no siempre
 *                   son metros exactos: se informa y se puede corregir en el mapa.
 *  FUNCIONES PURAS  leer(texto), resolver(texto, calles) — probadas en Node.
 * ============================================================================
 */
const Direcciones = (() => {
  /* Tipos de vía y sus abreviaturas habituales. Clave canónica → nombre en OSM. */
  const TIPOS = [
    ['carrera', /^(carrera|cra|crr|kra|kr|cr|k)$/],
    ['calle', /^(calle|cll|cl|cal|c)$/],
    ['diagonal', /^(diagonal|diag|dg)$/],
    ['transversal', /^(transversal|trans|tv|tr|transv)$/],
    ['avenida', /^(avenida|av|avda)$/],
  ];
  const NOMBRE = { carrera: 'Carrera', calle: 'Calle', diagonal: 'Diagonal', transversal: 'Transversal', avenida: 'Avenida' };
  /** Vías que cortan a cada tipo (la placa se mide desde ellas). */
  const CRUZAN = { carrera: ['calle', 'diagonal'], transversal: ['calle', 'diagonal'], calle: ['carrera', 'transversal'], diagonal: ['carrera', 'transversal'], avenida: ['calle', 'carrera'] };

  const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  /**
   * Lee una dirección colombiana. Devuelve null si no tiene la forma «vía # cruce-placa».
   * Ej.: «cra 6 # 13-50» → { tipo:'carrera', num:6, letra:'', cruce:{num:13, letra:''}, placa:50 }
   */
  function leer(texto) {
    let t = sinTildes(String(texto).toLowerCase())
      .replace(/n[°º]|no\.|numero|nro\.?/g, '#')
      .replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
    const m = t.match(/^([a-z]+)\s*(\d+)\s*((?:[a-h](?![a-z]))?)\s*(bis)?\s*([a-h](?![a-z]))?\s*(norte|n(?![a-z]))?\s*#?\s*(\d+)\s*((?:[a-h](?![a-z]))?)\s*(bis)?\s*(norte|n(?![a-z]))?\s*-\s*(\d+)/);
    if (!m) return null;
    const tipo = TIPOS.find(([, re]) => re.test(m[1]))?.[0];
    if (!tipo) return null;
    return {
      tipo, num: +m[2], letra: (m[3] || '').toUpperCase(), bis: !!m[4], letraBis: (m[5] || '').toUpperCase(), norte: !!m[6],
      cruce: { num: +m[7], letra: (m[8] || '').toUpperCase(), bis: !!m[9], norte: !!m[10] },
      placa: +m[11],
    };
  }

  /** Clave comparable de un nombre de OSM: «Carrera 8A» → 'carrera|8|A|' ; «Calle 20 Norte» → 'calle|20||N'. */
  function claveOSM(nombre) {
    const t = sinTildes(nombre.toLowerCase()).replace(/\s+/g, ' ').trim();
    const m = t.match(/^([a-z]+) (\d+)\s*([a-h])?\s*(bis)?\s*([a-h])?\s*(norte|n)?$/);
    if (!m) return null;
    const tipo = TIPOS.find(([, re]) => re.test(m[1]))?.[0];
    if (!tipo) return null;
    return { tipo, num: +m[2], letra: (m[3] || '').toUpperCase() + (m[4] ? 'BIS' : '') + (m[5] || '').toUpperCase(), norte: !!m[6] };
  }

  /* ---- Geometría plana local (metros) ---- */
  const LAT0 = 4.746, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110574;
  const aM = ([x, y]) => [x * KX, y * KY];
  const aG = ([x, y]) => [x / KX, y / KY];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function proyectar(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
    return [a[0] + t * dx, a[1] + t * dy];
  }
  /** Punto más cercano entre dos polilíneas (en metros) y su distancia. */
  function cruce(l1, l2) {
    let mejor = { d: Infinity, p: null };
    for (let i = 0; i < l1.length - 1; i++) for (let j = 0; j < l2.length - 1; j++) {
      for (const [p, a, b] of [[l1[i], l2[j], l2[j + 1]], [l1[i + 1], l2[j], l2[j + 1]], [l2[j], l1[i], l1[i + 1]], [l2[j + 1], l1[i], l1[i + 1]]]) {
        const q = proyectar(p, a, b), d = dist(p, q);
        if (d < mejor.d) mejor = { d, p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] };
      }
    }
    return mejor;
  }
  function pegar(p, lineas) {
    let mejor = { d: Infinity, p };
    lineas.forEach((l) => { for (let i = 0; i < l.length - 1; i++) { const q = proyectar(p, l[i], l[i + 1]); const d = dist(p, q); if (d < mejor.d) mejor = { d, p: q }; } });
    return mejor.p;
  }

  /** Orden de las letras: '' < A < ABIS < B < … (para hallar «la calle siguiente»). */
  const rango = (num, letra) => num * 100 + (letra ? (letra.charCodeAt(0) - 64) * 4 + (letra.includes('BIS') ? 2 : 0) : 0);

  /**
   * Resuelve la dirección contra el callejero.
   * @returns {{punto:[lon,lat], precision:'placa'|'esquina'|'via', texto:string, nota:string}|null}
   */
  function resolver(texto, calles) {
    const d = leer(texto);
    if (!d) return null;
    const letraPrin = d.letra + (d.bis ? 'BIS' : '') + d.letraBis;
    const vias = calles.features.map((f) => ({ k: claveOSM(f.properties.nombre), n: f.properties.nombre, l: f.geometry.coordinates.map(aM) })).filter((v) => v.k);
    const prin = vias.filter((v) => v.k.tipo === d.tipo && v.k.num === d.num && v.k.letra === letraPrin && v.k.norte === d.norte);
    if (!prin.length) return null;
    const lineasP = prin.map((v) => v.l);
    const nombreP = prin[0].n;
    const texto0 = `${NOMBRE[d.tipo]} ${d.num}${letraPrin} # ${d.cruce.num}${d.cruce.letra}${d.cruce.bis ? ' Bis' : ''}-${d.placa}${d.norte ? ' Norte' : ''}`;

    // Cruce con la vía generadora (Calle 13) y con la siguiente (13A, 13B… o 14).
    const letraC = d.cruce.letra + (d.cruce.bis ? 'BIS' : '');
    const r0 = rango(d.cruce.num, letraC);
    const cruces = vias.filter((v) => CRUZAN[d.tipo].includes(v.k.tipo) && v.k.norte === d.cruce.norte)
      .map((v) => ({ v, r: rango(v.k.num, v.k.letra), c: lineasP.map((l) => cruce(l, v.l)).sort((a, b) => a.d - b.d)[0] }))
      .filter((x) => x.c.d < 25);                  // las vías se tocan (≤ 25 m)
    const esquina = cruces.filter((x) => x.r === r0).sort((a, b) => a.c.d - b.c.d)[0];
    if (!esquina) {
      const centro = pegar(lineasP.flat().reduce((s, p, _, a) => [s[0] + p[0] / a.length, s[1] + p[1] / a.length], [0, 0]), lineasP);
      return { punto: aG(centro), precision: 'via', texto: texto0, via: nombreP, nota: `Encontré la ${nombreP}, pero no su cruce con la ${NOMBRE[CRUZAN[d.tipo][0]]} ${d.cruce.num}${d.cruce.letra}: marca el punto exacto en el mapa.` };
    }
    // La siguiente: entre las vías de rango mayor (13A, 13B… 14) a menos de 300 m, la primera
    // cuya distancia alcance la placa. Si una «13A» queda más cerca que la placa, esa 13A no
    // corta esta cuadra en la realidad (o es un tramo suelto en OSM): se salta.
    const adelante = cruces.filter((x) => x.r > r0 && dist(x.c.p, esquina.c.p) > 8 && dist(x.c.p, esquina.c.p) < 300)
      .sort((a, b) => a.r - b.r || dist(a.c.p, esquina.c.p) - dist(b.c.p, esquina.c.p));
    const siguiente = adelante.find((x) => dist(x.c.p, esquina.c.p) >= d.placa + 3)
      || adelante.sort((a, b) => dist(b.c.p, esquina.c.p) - dist(a.c.p, esquina.c.p))[0];
    if (!siguiente) {
      return { punto: aG(esquina.c.p), precision: 'esquina', texto: texto0, via: nombreP, nota: `Esquina de la ${nombreP} con la ${esquina.v.n}; no hallé la calle siguiente para medir los ${d.placa} m.` };
    }
    const L = dist(esquina.c.p, siguiente.c.p);
    const t = Math.min(d.placa, L - 3) / L;       // nunca más allá de la esquina siguiente
    const p = pegar([esquina.c.p[0] + t * (siguiente.c.p[0] - esquina.c.p[0]), esquina.c.p[1] + t * (siguiente.c.p[1] - esquina.c.p[1])], lineasP);
    return { punto: aG(p), precision: 'placa', texto: texto0, via: nombreP,
      nota: `${d.placa} m desde la esquina con la ${esquina.v.n}, hacia la ${siguiente.v.n} (cuadra de ${Math.round(L)} m).` };
  }

  /**
   * Camino inverso, también EN EL NAVEGADOR: de unas coordenadas a una dirección
   * colombiana aproximada, sin enviar la ubicación a ningún servicio.
   *   1. la vía con nombre más cercana (V) y el punto q sobre ella;
   *   2. las vías que la cortan (≤ 25 m) a menos de 350 m de q;
   *   3. el par de esquinas consecutivas A (menor) y B (mayor) que encierran a q:
   *      la placa es la distancia de A a q → «Carrera 6 # 13-50».
   * Si no hay par, se describe como cruce («Carrera 6 con Calle 13») o solo la vía.
   * @returns {{texto, via, cruce, placa, distVia, precision:'placa'|'cruce'|'via'}|null}
   */
  function describir(pGeo, calles) {
    const p = aM(pGeo);
    const cerca = (l) => l.some((q) => dist(q, p) < 700);
    const vias = calles.features.map((f) => ({ k: claveOSM(f.properties.nombre), n: f.properties.nombre, l: f.geometry.coordinates.map(aM) }))
      .filter((v) => cerca(v.l));
    if (!vias.length) return null;
    // 1. Vía más cercana (se agrupan los tramos del mismo nombre).
    let mejor = null;
    vias.forEach((v) => { for (let i = 0; i < v.l.length - 1; i++) { const q = proyectar(p, v.l[i], v.l[i + 1]); const d = dist(p, q); if (!mejor || d < mejor.d) mejor = { v, q, d }; } });
    if (!mejor || mejor.d > 150) return null;
    const { v: V, q } = mejor;
    const lineasV = vias.filter((v) => v.n === V.n).map((v) => v.l);
    const base = { via: V.n, distVia: Math.round(mejor.d) };
    // 2. Esquinas sobre V.
    const tipoV = V.k?.tipo;
    const esquinas = vias.filter((v) => v.n !== V.n && (!tipoV || !v.k || CRUZAN[tipoV]?.includes(v.k.tipo) || !CRUZAN[tipoV]))
      .map((v) => ({ v, c: lineasV.map((l) => cruce(l, v.l)).sort((a, b) => a.d - b.d)[0] }))
      .filter((x) => x.c.d < 25 && dist(x.c.p, q) < 350);
    // Quedarse con una esquina por nombre (la más cercana a q).
    const porNombre = new Map();
    esquinas.forEach((x) => { const y = porNombre.get(x.v.n); if (!y || dist(x.c.p, q) < dist(y.c.p, q)) porNombre.set(x.v.n, x); });
    const E = [...porNombre.values()];
    // 3. Par A < B que encierra a q (nomenclatura) → placa.
    if (tipoV && CRUZAN[tipoV]) {
      const num = E.filter((x) => x.v.k && CRUZAN[tipoV].includes(x.v.k.tipo));
      let par = null;
      for (const a of num) for (const b of num) {
        const ra = rango(a.v.k.num, a.v.k.letra), rb = rango(b.v.k.num, b.v.k.letra);
        if (ra >= rb) continue;
        const ab = dist(a.c.p, b.c.p), aq = dist(a.c.p, q), qb = dist(q, b.c.p);
        if (ab < 15 || aq + qb > ab + 15) continue;        // q no está entre las dos esquinas
        if (!par || ab < par.ab) par = { a, b, ab, aq };
      }
      if (par) {
        const k = par.a.v.k, placa = Math.max(1, Math.round(par.aq));
        const generadora = `${k.num}${k.letra.replace('BIS', ' Bis ').trim()}${k.norte ? ' Norte' : ''}`;
        return { ...base, cruce: par.a.v.n, placa, precision: 'placa',
          texto: `${V.n} # ${generadora}-${placa}`,
          nota: `entre la ${par.a.v.n} y la ${par.b.v.n}` };
      }
    }
    const c = E.sort((a, b) => dist(a.c.p, q) - dist(b.c.p, q))[0];
    if (c && dist(c.c.p, q) < 120) return { ...base, cruce: c.v.n, precision: 'cruce', texto: `${V.n} con ${c.v.n}`, nota: `a ${Math.round(dist(c.c.p, q))} m de la esquina` };
    return { ...base, cruce: null, precision: 'via', texto: V.n, nota: '' };
  }

  /* ---- En el navegador: carga perezosa del callejero ---- */
  let calles = null;
  const cargar = async () => (calles ||= await fetch('data/calles.geojson').then((r) => r.json()));
  async function ubicar(texto) { return resolver(texto, await cargar()); }
  /** Coordenadas [lon, lat] → dirección colombiana aproximada (local, sin servicios externos). */
  async function nombrar(p) { return describir(p, await cargar()); }

  return { leer, resolver, describir, ubicar, nombrar, claveOSM };
})();
if (typeof module !== 'undefined') module.exports = Direcciones;
