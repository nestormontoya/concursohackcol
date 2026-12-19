/**
 * ============================================================================
 *  MÓDULO: ModoCientifico — «Laboratorio de datos: Tierra y clima»
 * ============================================================================
 *  RESPONSABILIDAD  Contenido del modo 🔬 Científico (ventana de js/modos.js):
 *                   un tablero + cuaderno interactivo para pregrado y
 *                   docentes, con estadística calculada sobre datos reales,
 *                   teoría esencial y simulaciones propias en <canvas>.
 *  SECCIONES        1 Tablero en vivo · 2 Deriva continental · 3 Tectónica de
 *                   placas (y d = v·t) · 4 Tipos de sismos (y ondas P y S) ·
 *                   5 Estadística sísmica (Gutenberg-Richter, Aki, Poisson) ·
 *                   6 El Niño-Oscilación del Sur · 7 Fenómenos climáticos ·
 *                   8 Galería de gráficas animadas · 9 Laboratorio Python ·
 *                   10 Fuentes y método.
 *  DEPENDENCIAS     Modos (contrato; ctx.tex dibuja las ecuaciones con KaTeX),
 *                   Datos (estado y hoyISO), Chart.js 4.
 *                   OPCIONALES: Plano (js/plano.js, plano cartesiano estilo
 *                   GeoGebra; si falta se usa Chart.js) y PythonLab
 *                   (js/python-lab.js; si falta se muestra el código).
 *                   NO depende de Geo: la distancia se recalcula aquí si falta.
 *  ECUACIONES       LaTeX en el HTML: \\( … \\) en línea y $$ … $$ en bloque
 *                   (barras dobles dentro de las plantillas JS; coma 1{,}5).
 *  RÓTULOS          En los lienzos, rotulo() omite el texto que chocaría con
 *                   otro ya escrito (iniciarRotulos / reservar).
 *  ESTRUCTURA       1. Cálculo puro (sin DOM, verificable en Node: _calc)
 *                   2. Utilidades de formato, etiquetas y lienzos
 *                   3. Secciones: cada una con html(est) y conectar(raiz, ctx, est)
 *                   4. Registro en Modos
 *  PRINCIPIOS       · Ninguna cifra calculada se escribe a mano: todo sale de
 *                     ctx.datos al pintar (el catálogo crece con USGS en vivo).
 *                   · Cada dato lleva su naturaleza (Observado / Modelo /
 *                     Pronóstico / Simulación / Esquema) y su fuente.
 *                   · Toda animación usa ctx.animar (se pausa con el modo
 *                     oculto) y además se salta si el lienzo no está a la vista.
 *  ESTILOS          css/modo-cientifico.css (todas las clases con prefijo ci-).
 * ============================================================================
 */
const ModoCientifico = (() => {
  /* ==========================================================================
   * 1. CÁLCULO PURO (funciones sin DOM; se exportan como _calc para probarlas)
   * ======================================================================== */
  const CARTAGO = [-75.9117, 4.7464];          // [lon, lat], igual que Datos.CARTAGO
  const ANIO_MS = 365.25 * 864e5;              // año juliano en milisegundos
  const LOG10E = Math.LOG10E;                  // log₁₀(e) ≈ 0,4343

  /** Distancia de gran círculo (km) entre [lon, lat] con radio medio 6371 km. */
  function haversineKm(a, b) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  /** Clase por profundidad (convención usual: < 70 superficial, 70–300 intermedio, > 300 profundo). */
  const claseProf = (p) => (p < 70 ? 'sup' : p <= 300 ? 'int' : 'pro');

  /** Normaliza las features GeoJSON del catálogo a objetos planos. */
  function prepararSismos(features) {
    return (features || []).filter((f) => f?.properties && Number.isFinite(f.properties.mag)).map((f) => {
      const p = f.properties, [lon, lat] = f.geometry.coordinates;
      return {
        mag: p.mag, dec: Math.round(p.mag * 10),                 // magnitud en décimas enteras (evita errores de coma flotante)
        prof: p.prof_km, tiempo: p.tiempo,
        anio: p.anio ?? new Date(p.tiempo).getUTCFullYear(),
        dist: p.dist_km ?? haversineKm(CARTAGO, [lon, lat]),
        lugar: p.lugar || '', tipoMag: p.tipo_mag || '', url: p.url || '', lon, lat,
        clase: claseProf(p.prof_km),
      };
    });
  }

  /** Resumen descriptivo del catálogo. */
  function resumenSismos(S) {
    if (!S.length) return null;
    const porDecada = {}, porAnio = {}, clases = { sup: 0, int: 0, pro: 0 }, tipos = {};
    let mayor = S[0], cercano = S[0], sumaProf = 0, t0 = Infinity, t1 = -Infinity;
    for (const s of S) {
      const d = Math.floor(s.anio / 10) * 10;
      porDecada[d] = (porDecada[d] || 0) + 1;
      porAnio[s.anio] = porAnio[s.anio] || { sup: 0, int: 0, pro: 0 };
      porAnio[s.anio][s.clase]++;
      clases[s.clase]++;
      tipos[s.tipoMag] = (tipos[s.tipoMag] || 0) + 1;
      if (s.mag > mayor.mag || (s.mag === mayor.mag && s.tiempo > mayor.tiempo)) mayor = s;
      if (s.dist < cercano.dist) cercano = s;
      sumaProf += s.prof;
      t0 = Math.min(t0, s.tiempo); t1 = Math.max(t1, s.tiempo);
    }
    const profs = S.map((s) => s.prof).sort((a, b) => a - b);
    const fijas = S.filter((s) => s.prof === 10 || s.prof === 33).length;   // profundidades fijadas por defecto
    return { n: S.length, porDecada, porAnio, clases, tipos, mayor, cercano, profMedia: sumaProf / S.length, profMediana: profs[Math.floor(profs.length / 2)], t0, t1, fijas };
  }

  /** Histograma no acumulado de magnitudes en décimas: {dec: conteo}. */
  function histogramaMag(S) {
    const h = {};
    S.forEach((s) => { h[s.dec] = (h[s.dec] || 0) + 1; });
    return h;
  }

  /**
   * Magnitud de completitud por MÁXIMA CURVATURA (Wiemer y Wyss, 2000): el
   * intervalo de magnitud con más eventos del histograma no acumulado. Se suma
   * la corrección habitual de +0,2 (Woessner y Wiemer, 2005) porque el método
   * tiende a subestimar Mc. Devuelve décimas enteras.
   */
  function mcMaxCurvatura(S, correccion = 2) {
    const h = histogramaMag(S);
    let modo = null;
    Object.keys(h).map(Number).sort((a, b) => a - b).forEach((d) => { if (modo === null || h[d] > h[modo]) modo = d; });
    return { modo, mc: modo + correccion };
  }

  /**
   * Gutenberg-Richter log₁₀N(≥M) = a − b·M con b por MÁXIMA VEROSIMILITUD de
   * Aki (1965) corregido por el ancho de intervalo (Utsu):
   *     b = log₁₀(e) / (M̄ − (Mc − ΔM/2))
   * Errores: σ_Aki = b/√N ; σ Shi y Bolt (1982) = 2,30·b²·√(Σ(M−M̄)² / (N(N−1))).
   * a (periodo completo) = log₁₀N(≥Mc) + b·Mc ; a anual = a − log₁₀(T).
   * @param S        sismos preparados
   * @param opciones { desde: año inicial (incluido), tFin: ms fin del periodo, dM: 0,1, correccion: décimas }
   */
  function gutenbergRichter(S0, { desde = null, tFin = Date.now(), correccion = 2 } = {}) {
    const S = desde ? S0.filter((s) => s.anio >= desde) : S0.slice();
    if (S.length < 10) return null;
    const dM = 0.1;
    const { modo, mc } = mcMaxCurvatura(S, correccion);
    const sobre = S.filter((s) => s.dec >= mc);
    const N = sobre.length;
    const mMedia = sobre.reduce((a, s) => a + s.dec / 10, 0) / N;
    const McM = mc / 10;
    const b = LOG10E / (mMedia - (McM - dM / 2));
    const sumCuad = sobre.reduce((a, s) => a + (s.dec / 10 - mMedia) ** 2, 0);
    const sigmaAki = b / Math.sqrt(N);
    const sigmaShiBolt = 2.3 * b * b * Math.sqrt(sumCuad / (N * (N - 1)));
    const tIni = Math.min(...S.map((s) => s.tiempo));
    const inicio = desde ? Math.max(tIni, Date.UTC(desde, 0, 1)) : tIni;
    const T = (tFin - inicio) / ANIO_MS;                         // años cubiertos
    const a = Math.log10(N) + b * McM;
    const aAnual = a - Math.log10(T);
    // Curva observada: acumulada y no acumulada por décima.
    const h = histogramaMag(S);
    const decs = Object.keys(h).map(Number).sort((x, y) => x - y);
    const dMin = decs[0], dMax = decs[decs.length - 1];
    const curva = [];
    for (let d = dMin; d <= dMax; d++) {
      const nAcum = S.filter((s) => s.dec >= d).length;
      curva.push({ m: d / 10, nInc: h[d] || 0, nAcum });
    }
    return {
      desde: desde || new Date(tIni).getUTCFullYear(), nTotal: S.length, modo: modo / 10, mc: McM, n: N,
      mMedia, b, sigmaAki, sigmaShiBolt, a, aAnual, T, inicio, tFin, curva, mMax: dMax / 10,
      /** tasa anual del modelo de eventos con M ≥ m */
      lambda: (m) => 10 ** (aAnual - b * m),
      /** tasa anual observada (conteo directo) de eventos con M ≥ m */
      lambdaObs: (m) => S.filter((s) => s.dec >= Math.round(m * 10)).length / T,
    };
  }

  /** Probabilidad de Poisson de al menos un evento en t años con tasa λ (1/año). */
  const poissonAlMenosUno = (lambda, t) => 1 - Math.exp(-lambda * t);

  /** Generador pseudoaleatorio reproducible (mulberry32) para las simulaciones. */
  function aleatorio(semilla = 1) {
    let s = semilla >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Catálogo SINTÉTICO: tiempos de Poisson (intervalos exponenciales) y
   * magnitudes de Gutenberg-Richter (exponencial con β = b·ln10) desde mMin.
   */
  function catalogoSintetico({ lambda, b, mMin, anios, semilla = 7, mTope = 8.5 }) {
    const r = aleatorio(semilla), ev = [];
    let t = 0;
    for (let i = 0; i < 5000; i++) {
      t += -Math.log(1 - r()) / lambda;
      if (t > anios) break;
      const m = Math.min(mTope, mMin - Math.log10(1 - r()) / b);
      ev.push({ t, m });
    }
    return ev;
  }

  /** Clasificación del ONI (umbral ±0,5 °C de la NOAA; intensidades: convención de uso común). */
  function faseOni(v) {
    const a = Math.abs(v);
    if (a < 0.5) return { fase: 'Neutral', intensidad: '', color: '#94a3b8' };
    return { fase: v > 0 ? 'El Niño' : 'La Niña', intensidad: a >= 2 ? 'muy fuerte' : a >= 1.5 ? 'fuerte' : a >= 1 ? 'moderado' : 'débil', color: v > 0 ? '#f97316' : '#38bdf8' };
  }

  /**
   * Episodios ENOS según la definición operativa de la NOAA CPC: al menos 5
   * temporadas trimestrales superpuestas consecutivas con ONI ≥ +0,5 (El Niño)
   * o ≤ −0,5 (La Niña). `redondear` aplica el umbral al valor redondeado a 0,1
   * (como en la tabla publicada); si no, al valor con dos decimales.
   * Una racha que llega al final de la serie se marca enCurso.
   */
  function episodiosOni(serie, { redondear = true, minimo = 5 } = {}) {
    const signo = (v) => { const x = redondear ? Math.round(v * 10) / 10 : v; return x >= 0.5 ? 1 : x <= -0.5 ? -1 : 0; };
    const eps = [];
    let ini = 0;
    for (let i = 1; i <= serie.length; i++) {
      const sPrev = signo(serie[i - 1].oni), sAct = i < serie.length ? signo(serie[i].oni) : null;
      if (sAct !== sPrev) {
        const n = i - ini;
        if (sPrev !== 0 && (n >= minimo || i === serie.length)) {
          let pico = ini;
          for (let k = ini; k < i; k++) if (Math.abs(serie[k].oni) > Math.abs(serie[pico].oni)) pico = k;
          eps.push({ fase: sPrev > 0 ? 'El Niño' : 'La Niña', signo: sPrev, ini, fin: i - 1, n, pico, valorPico: serie[pico].oni, enCurso: i === serie.length, valido: n >= minimo });
        }
        ini = i;
      }
    }
    return eps;
  }

  /** Puesto de un valor dentro de la serie (1 = el más extremo en su signo). */
  function puestoOni(serie, v) {
    const mayores = serie.filter((s) => (v >= 0 ? s.oni > v : s.oni < v)).length;
    return { puesto: mayores + 1, total: serie.length, percentil: 100 * (1 - mayores / serie.length) };
  }

  /** Regresión lineal por FÓRMULAS CERRADAS (sumas de desviaciones). */
  function regresionCerrada(x, y) {
    const n = x.length, mx = x.reduce((a, v) => a + v, 0) / n, my = y.reduce((a, v) => a + v, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
    const m = sxy / sxx, b = my - m * mx;
    return { m, b, r2: (sxy * sxy) / (sxx * syy), r: sxy / Math.sqrt(sxx * syy), n };
  }

  /** Regresión lineal por ECUACIONES NORMALES (XᵀX)β = Xᵀy resueltas con Cramer (segundo método). */
  function regresionNormal(x, y) {
    const n = x.length;
    let Sx = 0, Sxx = 0, Sy = 0, Sxy = 0;
    for (let i = 0; i < n; i++) { Sx += x[i]; Sxx += x[i] * x[i]; Sy += y[i]; Sxy += x[i] * y[i]; }
    const det = n * Sxx - Sx * Sx;
    const b = (Sy * Sxx - Sx * Sxy) / det, m = (n * Sxy - Sx * Sy) / det;
    const my = Sy / n;
    let sse = 0, sst = 0;
    for (let i = 0; i < n; i++) { sse += (y[i] - (m * x[i] + b)) ** 2; sst += (y[i] - my) ** 2; }
    return { m, b, r2: 1 - sse / sst, n };
  }

  /** Mínimo, máximo y media de un arreglo numérico (ignora null). */
  function estad(arr) {
    const v = (arr || []).filter(Number.isFinite);
    if (!v.length) return null;
    return { min: Math.min(...v), max: Math.max(...v), media: v.reduce((a, x) => a + x, 0) / v.length, n: v.length };
  }


  /* --------------------------------------------------------------------------
   * 1b. AMPLIACIÓN: inferencia estadística, pronósticos y simulación física
   *     (todo puro y verificable en Node; ver _calc)
   * ------------------------------------------------------------------------ */
  const media = (v) => v.reduce((a, x) => a + x, 0) / v.length;
  /** Varianza muestral (divide entre n − 1). */
  function varianza(v) { const m = media(v); return v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1); }
  /** Cuantil por interpolación lineal (tipo 7, el de R y numpy). `ord` debe venir ordenado. */
  function cuantil(ord, p) {
    const n = ord.length; if (!n) return NaN;
    const h = (n - 1) * p, i = Math.floor(h);
    return i + 1 < n ? ord[i] + (h - i) * (ord[i + 1] - ord[i]) : ord[n - 1];
  }
  /** Estadística descriptiva completa de un arreglo. */
  function descriptiva(v0) {
    const v = v0.filter(Number.isFinite), n = v.length;
    if (!n) return null;
    const o = v.slice().sort((a, b) => a - b), m = media(v), s = n > 1 ? Math.sqrt(varianza(v)) : 0;
    const asim = n > 2 && s > 0 ? v.reduce((a, x) => a + ((x - m) / s) ** 3, 0) * n / ((n - 1) * (n - 2)) : NaN;
    return { n, media: m, de: s, ee: s / Math.sqrt(n), min: o[0], q1: cuantil(o, 0.25), mediana: cuantil(o, 0.5), q3: cuantil(o, 0.75), max: o[n - 1], asimetria: asim };
  }

  /** ln Γ(x) por la aproximación de Lanczos (g = 7, 9 coeficientes; error < 1e-13). */
  function lnGamma(x) {
    const C = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
    x -= 1;
    let a = C[0]; const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += C[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  /** Gamma incompleta regularizada inferior P(a, x): serie si x < a+1, fracción continua si no (Numerical Recipes §6.2). */
  function gammaP(a, x) {
    if (x <= 0) return 0;
    const gln = lnGamma(a);
    if (x < a + 1) {
      let ap = a, sum = 1 / a, del = sum;
      for (let n = 0; n < 500; n++) { ap += 1; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; }
      return sum * Math.exp(-x + a * Math.log(x) - gln);
    }
    let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
    for (let i = 1; i < 500; i++) {
      const an = -i * (i - a); b += 2;
      d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
      c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d; const del = d * c; h *= del;
      if (Math.abs(del - 1) < 1e-15) break;
    }
    return 1 - Math.exp(-x + a * Math.log(x) - gln) * h;
  }
  /** Cuantil de la distribución Gamma(a, 1) por bisección (60 iteraciones: precisión de máquina). */
  function cuantilGamma(p, a) {
    let lo = 0, hi = Math.max(10, a * 3 + 30);
    while (gammaP(a, hi) < p) hi *= 2;
    for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (gammaP(a, m) < p) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  /** Chi-cuadrado: cuantil y probabilidad de cola superior P(X ≥ x) con k grados de libertad. */
  const chi2Cuantil = (p, k) => 2 * cuantilGamma(p, k / 2);
  const chi2Cola = (x, k) => 1 - gammaP(k / 2, x / 2);

  /**
   * Intervalo de confianza EXACTO para la media de Poisson dado un conteo n
   * (Garwood, 1936): [χ²(α/2; 2n)/2 ; χ²(1−α/2; 2n+2)/2]. Con n = 0 el límite inferior es 0.
   * Referencia: n = 10 → [4,795 ; 18,39] al 95 %.
   */
  function icPoisson(n, nivel = 0.95) {
    const a = 1 - nivel;
    return { n, inf: n === 0 ? 0 : chi2Cuantil(a / 2, 2 * n) / 2, sup: chi2Cuantil(1 - a / 2, 2 * n + 2) / 2 };
  }

  /**
   * Pronóstico estadístico de sismicidad (modelo de Poisson con tasa estimada).
   * n eventos observados en tObs años → λ̂ = n/tObs con IC de Garwood; para una
   * ventana futura tFut: conteo esperado, intervalo de PREDICCIÓN (binomial
   * negativa: Poisson con λ incierto, a posteriori Gamma(n+½, tObs) de Jeffreys)
   * y periodo de retorno 1/λ con su IC (extremos invertidos).
   */
  function pronosticoSismico(n, tObs, tFut, nivel = 0.95) {
    const ic = icPoisson(n, nivel), lam = n / tObs;
    const r = n + 0.5, q = tObs / (tObs + tFut);           // binomial negativa: P(K=k) = Γ(k+r)/(k!Γ(r)) q^r (1−q)^k
    const a = (1 - nivel) / 2;
    let acum = 0, kInf = null, kSup = null;
    for (let k = 0; k < 100000; k++) {
      acum += Math.exp(lnGamma(k + r) - lnGamma(k + 1) - lnGamma(r) + r * Math.log(q) + k * Math.log(1 - q));
      if (kInf === null && acum >= a) kInf = k;
      if (acum >= 1 - a) { kSup = k; break; }
    }
    return {
      n, tObs, tFut, lam, lamInf: ic.inf / tObs, lamSup: ic.sup / tObs,
      esperado: lam * tFut, espInf: (ic.inf / tObs) * tFut, espSup: (ic.sup / tObs) * tFut,
      predInf: kInf, predSup: kSup,
      pAlMenosUno: 1 - Math.exp(-lam * tFut),                // con λ̂ fijo («plug-in»)
      pAlMenosUnoPred: 1 - q ** r,                           // integrando la incertidumbre de λ
      retorno: n ? tObs / n : Infinity, retornoInf: ic.sup ? tObs / ic.sup : Infinity, retornoSup: ic.inf ? tObs / ic.inf : Infinity,
    };
  }

  /**
   * Desagrupamiento de réplicas con las ventanas de Gardner y Knopoff (1974),
   * en la forma ajustada que citan van Stiphout et al. (2012):
   *   L(M) = 10^(0,1238·M + 0,983) km ;  T(M) = 10^(0,032·M + 2,7389) d si M ≥ 6,5, si no 10^(0,5409·M − 0,547) d.
   * Del mayor al menor, cada sismo principal marca como réplicas los menores que
   * ocurren DESPUÉS dentro de su ventana. Devuelve los sismos principales.
   */
  function desagrupar(S) {
    const orden = S.map((s, i) => i).sort((i, j) => S[j].mag - S[i].mag || S[i].tiempo - S[j].tiempo);
    const replica = new Uint8Array(S.length);
    for (const i of orden) {
      if (replica[i]) continue;
      const s = S[i], L = 10 ** (0.1238 * s.mag + 0.983), T = (s.mag >= 6.5 ? 10 ** (0.032 * s.mag + 2.7389) : 10 ** (0.5409 * s.mag - 0.547)) * 864e5;
      for (let j = 0; j < S.length; j++) {
        if (j === i || replica[j]) continue;
        const o = S[j], dt = o.tiempo - s.tiempo;
        if (dt >= 0 && dt <= T && o.mag <= s.mag && haversineKm([s.lon, s.lat], [o.lon, o.lat]) <= L) replica[j] = 1;
      }
    }
    return S.filter((s, i) => !replica[i]);
  }

  /** b de Aki con Mc fijo (décimas enteras) para un arreglo de magnitudes en décimas. */
  function bAki(decs, mcDec, dM = 0.1) {
    const v = decs.filter((d) => d >= mcDec);
    if (v.length < 2) return NaN;
    return LOG10E / (v.reduce((a, d) => a + d / 10, 0) / v.length - (mcDec / 10 - dM / 2));
  }

  /** Bootstrap no paramétrico: B remuestras con reemplazo y semilla fija → distribución, IC percentil y error estándar. */
  function bootstrap(v, estadistico, B = 1000, semilla = 11, nivel = 0.95) {
    const r = aleatorio(semilla), n = v.length, res = [], tmp = new Array(n);
    for (let b = 0; b < B; b++) {
      for (let i = 0; i < n; i++) tmp[i] = v[Math.floor(r() * n)];
      const e = estadistico(tmp);
      if (Number.isFinite(e)) res.push(e);
    }
    res.sort((a, b) => a - b);
    const a = (1 - nivel) / 2;
    return { valores: res, inf: cuantil(res, a), sup: cuantil(res, 1 - a), ee: Math.sqrt(varianza(res)), media: media(res), original: estadistico(v) };
  }

  /** Prueba de permutación (dos colas) para la diferencia de medias entre dos grupos. p = (k+1)/(B+1). */
  function permutacion(a, b, B = 5000, semilla = 5) {
    const obs = media(a) - media(b), todo = a.concat(b), n = todo.length, na = a.length, r = aleatorio(semilla), x = todo.slice();
    let k = 0;
    for (let i = 0; i < B; i++) {
      for (let j = n - 1; j > 0; j--) { const u = Math.floor(r() * (j + 1)); [x[j], x[u]] = [x[u], x[j]]; }   // Fisher-Yates
      let sa = 0; for (let j = 0; j < na; j++) sa += x[j];
      const d = sa / na - (todo.reduce((s, v) => s + v, 0) - sa) / (n - na);
      if (Math.abs(d) >= Math.abs(obs) - 1e-12) k++;
    }
    return { diferencia: obs, p: (k + 1) / (B + 1), B };
  }

  /** Prueba χ² de bondad de ajuste: conteos observados contra proporciones esperadas (p. ej., años de cada fase). */
  function chi2Bondad(obs, pesos) {
    const N = obs.reduce((a, v) => a + v, 0), W = pesos.reduce((a, v) => a + v, 0);
    const esp = pesos.map((w) => (N * w) / W);
    const x2 = obs.reduce((a, o, i) => a + (o - esp[i]) ** 2 / esp[i], 0), gl = obs.length - 1;
    return { x2, gl, p: chi2Cola(x2, gl), esperados: esp };
  }

  /** Función de supervivencia de Kolmogorov Q(λ) = 2 Σ (−1)^(k−1) e^(−2k²λ²). */
  function qKS(l) {
    if (l < 0.2) return 1;
    let s = 0;
    for (let k = 1; k <= 100; k++) { const t = 2 * (k % 2 ? 1 : -1) * Math.exp(-2 * k * k * l * l); s += t; if (Math.abs(t) < 1e-12) break; }
    return Math.max(0, Math.min(1, s));
  }
  /** Estadístico D de Kolmogorov-Smirnov contra una exponencial de tasa λ. */
  function dKSExp(ord, lam) {
    const n = ord.length; let D = 0;
    for (let i = 0; i < n; i++) { const F = 1 - Math.exp(-lam * ord[i]); D = Math.max(D, (i + 1) / n - F, F - i / n); }
    return D;
  }
  /**
   * ¿Los tiempos entre sismos son exponenciales (proceso de Poisson)? KS con λ = 1/media.
   * Como λ se estima con la MISMA muestra, el p-valor asintótico es optimista; se da
   * además un p-valor por bootstrap paramétrico (tipo Lilliefors) con semilla fija.
   */
  function ksExponencial(intervalos, { B = 400, semilla = 3 } = {}) {
    const ord = intervalos.filter((x) => x > 0).sort((a, b) => a - b), n = ord.length;
    if (n < 5) return null;
    const lam = n / ord.reduce((a, v) => a + v, 0), D = dKSExp(ord, lam), rn = Math.sqrt(n);
    const pAsint = qKS((rn + 0.12 + 0.11 / rn) * D);
    const r = aleatorio(semilla); let k = 0;
    for (let b = 0; b < B; b++) {
      const sim = Array.from({ length: n }, () => -Math.log(1 - r())).sort((x, y) => x - y);
      if (dKSExp(sim, n / sim.reduce((a, v) => a + v, 0)) >= D) k++;
    }
    const m = 1 / lam, de = Math.sqrt(varianza(ord));
    return { n, lam, media: m, cv: de / m, D, pAsint, pBoot: (k + 1) / (B + 1), B, ord };
  }

  /** Resuelve A·x = b por eliminación gaussiana con pivoteo parcial (A pequeña). */
  function resolverLineal(A0, b0) {
    const n = b0.length, A = A0.map((f, i) => [...f, b0[i]]);
    for (let c = 0; c < n; c++) {
      let piv = c; for (let f = c + 1; f < n; f++) if (Math.abs(A[f][c]) > Math.abs(A[piv][c])) piv = f;
      [A[c], A[piv]] = [A[piv], A[c]];
      for (let f = c + 1; f < n; f++) { const k = A[f][c] / A[c][c]; for (let j = c; j <= n; j++) A[f][j] -= k * A[c][j]; }
    }
    const x = new Array(n).fill(0);
    for (let f = n - 1; f >= 0; f--) { let s = A[f][n]; for (let j = f + 1; j < n; j++) s -= A[f][j] * x[j]; x[f] = s / A[f][f]; }
    return x;
  }

  /**
   * Modelo AUTORREGRESIVO AR(p) con intercepto por MÍNIMOS CUADRADOS:
   *   x_t = c + φ₁x_{t−1} + … + φ_p x_{t−p} + ε_t ,  ε_t ~ N(0, σ²)
   * Ecuaciones normales (XᵀX)β = Xᵀy. σ² = SSE/(m − p − 1). AIC = m·ln(SSE/m) + 2(p+1).
   */
  function ajusteAR(x, p) {
    const m = x.length - p, k = p + 1;
    const XtX = Array.from({ length: k }, () => new Array(k).fill(0)), Xty = new Array(k).fill(0);
    for (let t = p; t < x.length; t++) {
      const fila = [1]; for (let i = 1; i <= p; i++) fila.push(x[t - i]);
      for (let i = 0; i < k; i++) { Xty[i] += fila[i] * x[t]; for (let j = 0; j < k; j++) XtX[i][j] += fila[i] * fila[j]; }
    }
    const beta = resolverLineal(XtX, Xty), c = beta[0], phi = beta.slice(1);
    let sse = 0; const resid = [];
    for (let t = p; t < x.length; t++) { let f = c; for (let i = 1; i <= p; i++) f += phi[i - 1] * x[t - i]; resid.push(x[t] - f); sse += (x[t] - f) ** 2; }
    return { p, c, phi, sigma: Math.sqrt(sse / (m - k)), sse, m, aic: m * Math.log(sse / m) + 2 * k, resid, mu: c / (1 - phi.reduce((a, v) => a + v, 0)) };
  }
  /** Segundo método: ecuaciones de Yule-Walker con la recursión de Levinson-Durbin (autocovarianzas sesgadas). */
  function yuleWalker(x, p) {
    const n = x.length, mu = media(x), g = [];
    for (let k = 0; k <= p; k++) { let s = 0; for (let t = k; t < n; t++) s += (x[t] - mu) * (x[t - k] - mu); g.push(s / n); }
    let phi = [], v = g[0];
    for (let k = 1; k <= p; k++) {
      let num = g[k]; for (let j = 1; j < k; j++) num -= phi[j - 1] * g[k - j];
      const kk = num / v, nuevo = phi.map((f, j) => f - kk * phi[k - 2 - j]);
      nuevo.push(kk); phi = nuevo; v *= 1 - kk * kk;
    }
    return { phi, sigma: Math.sqrt(v), mu, c: mu * (1 - phi.reduce((a, b) => a + b, 0)) };
  }
  /** Pesos ψ_j de la representación MA(∞): ψ₀ = 1, ψ_j = Σ φ_i ψ_{j−i}. */
  function pesosPsi(phi, h) {
    const psi = [1];
    for (let j = 1; j < h; j++) { let s = 0; for (let i = 1; i <= Math.min(j, phi.length); i++) s += phi[i - 1] * psi[j - i]; psi.push(s); }
    return psi;
  }
  /** Pronóstico AR h pasos con banda de predicción: σ_h² = σ²·Σ_{j<h} ψ_j² (crece con el horizonte). */
  function pronosticarAR(mod, hist, H, z = 1.96) {
    const y = hist.slice(), psi = pesosPsi(mod.phi, H), out = [];
    let acum = 0;
    for (let h = 1; h <= H; h++) {
      let f = mod.c; for (let i = 1; i <= mod.p; i++) f += mod.phi[i - 1] * y[y.length - i];
      y.push(f); acum += psi[h - 1] ** 2;
      const sd = mod.sigma * Math.sqrt(acum);
      out.push({ h, media: f, sd, inf: f - z * sd, sup: f + z * sd });
    }
    return out;
  }
  /**
   * Verificación retrospectiva (hindcast): el modelo se ajusta SOLO con x[0..corte−1]
   * y se pronostica desde cada origen posterior; se compara con la persistencia
   * (x̂_{t+h} = x_t) y la climatología (media del entrenamiento). RMSE por horizonte.
   */
  function hindcastAR(x, p, corte, H = 6) {
    const mod = ajusteAR(x.slice(0, corte), p), clim = media(x.slice(0, corte));
    const e = { ar: Array(H).fill(0), per: Array(H).fill(0), clim: Array(H).fill(0), n: Array(H).fill(0) };
    for (let o = corte - 1; o < x.length - 1; o++) {
      const f = pronosticarAR(mod, x.slice(Math.max(0, o + 1 - p), o + 1), H);
      for (let h = 1; h <= H && o + h < x.length; h++) {
        const real = x[o + h];
        e.ar[h - 1] += (f[h - 1].media - real) ** 2; e.per[h - 1] += (x[o] - real) ** 2; e.clim[h - 1] += (clim - real) ** 2; e.n[h - 1]++;
      }
    }
    const rmse = (k) => e[k].map((s, i) => Math.sqrt(s / e.n[i]));
    return { mod, rmseAR: rmse('ar'), rmsePer: rmse('per'), rmseClim: rmse('clim'), n: e.n };
  }

  /**
   * Modelo armónico de la lluvia mensual (ciclo anual + semianual) por mínimos cuadrados:
   *   P(m) = a₀ + a₁cos ωm + b₁sen ωm + a₂cos 2ωm + b₂sen 2ωm ,  ω = 2π/12, m = 0,5…11,5 (centro del mes).
   */
  function armonicoMensual(v) {
    const w = (2 * Math.PI) / 12, base = (m) => [1, Math.cos(w * m), Math.sin(w * m), Math.cos(2 * w * m), Math.sin(2 * w * m)];
    const A = Array.from({ length: 5 }, () => new Array(5).fill(0)), y = new Array(5).fill(0);
    v.forEach((val, i) => { const f = base(i + 0.5); for (let a = 0; a < 5; a++) { y[a] += f[a] * val; for (let b = 0; b < 5; b++) A[a][b] += f[a] * f[b]; } });
    const c = resolverLineal(A, y), f = (m) => base(m).reduce((s, b, i) => s + b * c[i], 0);
    const mv = media(v), sst = v.reduce((s, x) => s + (x - mv) ** 2, 0), sse = v.reduce((s, x, i) => s + (x - f(i + 0.5)) ** 2, 0);
    return { coef: c, f, r2: 1 - sse / sst, rmse: Math.sqrt(sse / v.length) };
  }

  /**
   * Oscilador de UN grado de libertad (edificio sobre el suelo) excitado por la base:
   *   ü + 2ζω_n u̇ + ω_n² u = −a_g(t)
   * u = desplazamiento RELATIVO del techo. Integración de Newmark, aceleración media
   * (γ = ½, β = ¼: incondicionalmente estable), paso fijo dt.
   * Devuelve un «paso» con estado { u, v, a } para animar en tiempo real.
   */
  function osciladorNewmark(Tn, zeta, dt = 0.005) {
    const wn = (2 * Math.PI) / Tn, k = wn * wn, c = 2 * zeta * wn, g = 0.5, b = 0.25;
    const kEf = k + g / (b * dt) * c + 1 / (b * dt * dt);
    const est = { u: 0, v: 0, a: 0, t: 0 };
    return {
      est, dt, wn,
      paso(ag) {                       // ag = aceleración del suelo en t + dt (m/s²)
        const { u, v, a } = est;
        const p = -ag + (u / (b * dt * dt) + v / (b * dt) + (1 / (2 * b) - 1) * a) + c * (g * u / (b * dt) + (g / b - 1) * v + dt * (g / (2 * b) - 1) * a);
        const un = p / kEf;
        const an = (un - u) / (b * dt * dt) - v / (b * dt) - (1 / (2 * b) - 1) * a;
        const vn = v + dt * ((1 - g) * a + g * an);
        est.u = un; est.v = vn; est.a = an; est.t += dt;
        return est;
      },
    };
  }
  /** Factor de amplificación dinámica del desplazamiento relativo: R_d = 1/√((1−r²)² + (2ζr)²), r = ω/ω_n. */
  const amplificacion = (r, zeta) => 1 / Math.sqrt((1 - r * r) ** 2 + (2 * zeta * r) ** 2);
  /**
   * Acelerograma SINTÉTICO (no es un registro real): ruido blanco filtrado por un
   * filtro de Kanai-Tajimi discreto (ω_g, ζ_g) con envolvente de Amin y Ang.
   * Semilla fija → siempre el mismo «sismo» de ejemplo. Escalado a la aceleración pico pga (m/s²).
   */
  function acelerogramaSintetico({ dur = 20, dt = 0.005, Tg = 0.4, zg = 0.6, pga = 2, semilla = 21 } = {}) {
    const r = aleatorio(semilla), n = Math.round(dur / dt), wg = (2 * Math.PI) / Tg, out = new Float64Array(n);
    let x = 0, v = 0;
    for (let i = 0; i < n; i++) {
      const t = i * dt, w = Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r()) / Math.sqrt(dt);
      const acc = -2 * zg * wg * v - wg * wg * x - w; v += acc * dt; x += v * dt;   // Euler semi-implícito del filtro
      const env = t < 2 ? (t / 2) ** 2 : t < 8 ? 1 : Math.exp(-0.35 * (t - 8));
      out[i] = (-2 * zg * wg * v - wg * wg * x) * env;
    }
    let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(out[i]));
    for (let i = 0; i < n; i++) out[i] *= pga / mx;
    return { ag: out, dt, dur };
  }
  /** Espectro de respuesta: Sa(T) = ω_n²·máx|u| (pseudoaceleración) para cada periodo T. */
  function espectroRespuesta(ag, dt, periodos, zeta) {
    return periodos.map((T) => {
      const o = osciladorNewmark(T, zeta, dt); let mx = 0;
      for (let i = 0; i < ag.length; i++) { o.paso(ag[i]); mx = Math.max(mx, Math.abs(o.est.u)); }
      return { T, sd: mx, sa: o.wn * o.wn * mx };
    });
  }

  /** CSV (RFC 4180): comillas dobles si hay coma, comilla o salto de línea; las comillas se duplican. */
  function aCSV(columnas, filas) {
    const celda = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    return [columnas.map((c) => celda(c.titulo)).join(','), ...filas.map((f) => columnas.map((c) => celda(c.valor(f))).join(','))].join('\r\n');
  }

  const CALC = { haversineKm, claseProf, prepararSismos, resumenSismos, histogramaMag, mcMaxCurvatura, gutenbergRichter, poissonAlMenosUno, catalogoSintetico, aleatorio, faseOni, episodiosOni, puestoOni, regresionCerrada, regresionNormal, estad,
    media, varianza, cuantil, descriptiva, lnGamma, gammaP, cuantilGamma, chi2Cuantil, chi2Cola, icPoisson, pronosticoSismico, desagrupar, bAki, bootstrap, permutacion, chi2Bondad, qKS, dKSExp, ksExponencial, resolverLineal, ajusteAR, yuleWalker, pesosPsi, pronosticarAR, hindcastAR, armonicoMensual, osciladorNewmark, amplificacion, acelerogramaSintetico, espectroRespuesta, aCSV };

  /* ==========================================================================
   * 2. UTILIDADES (formato, etiquetas de naturaleza del dato, lienzos)
   * ======================================================================== */
  const COL = {
    sup: '#fbbf24', int: '#a78bfa', pro: '#38bdf8',              // clases de profundidad
    nino: '#f97316', nina: '#38bdf8', neutro: '#94a3b8',
    acento: '#2dd4bf', acento2: '#a78bfa', texto: '#e2e8f0', suave: '#94a3b8', rejilla: 'rgba(148,163,184,0.14)',
  };
  const NOMBRE_CLASE = { sup: 'superficial', int: 'intermedio', pro: 'profundo' };
  const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
  const fmtEnt = (v) => (Number.isFinite(v) ? Math.round(v).toLocaleString('es-CO') : '—');
  const fecha = (ms) => new Date(ms).toLocaleDateString('es-CO', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'America/Bogota' });
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  /** «13 km ESE of Bagadó, Colombia» → «13 km al ESE de Bagadó, Colombia» (W → O). */
  const lugarEs = (l) => esc(String(l || '').replace(/^Near /, 'Cerca de ').replace(/(\d+) km ([NSEW]{1,3}) of /, (m, k, d) => `${k} km al ${d.replace(/W/g, 'O')} de `));
  const hoyISO = () => (typeof Datos !== 'undefined' && Datos.hoyISO ? Datos.hoyISO() : new Date().toISOString().slice(0, 10));

  /** Etiqueta de naturaleza del dato + fuente. tipo: obs | mod | pro | sim | esq */
  const ETQ = { obs: ['etq obs', 'Observado'], mod: ['etq mod', 'Modelo'], pro: ['etq pro', 'Pronóstico'], sim: ['etq sim', 'Simulación'], esq: ['etq ci-etq-esq', 'Esquema'], calc: ['etq ci-etq-calc', 'Calculado'] };
  const etq = (tipo, fuente) => `<span class="${ETQ[tipo][0]}">${ETQ[tipo][1]}</span>${fuente ? `<span class="ci-fuente">${fuente}</span>` : ''}`;

  /** Número con coma decimal para LaTeX: 1,5 → 1{,}5 ; 1.467,8 → 1\,467{,}8 */
  const texNum = (v, d = 1) => fmt(v, d).replace(/\./g, '\\,').replace(',', '{,}');
  /** Recuadro «¿Sabías que…?». */
  const sabias = (txt) => `<aside class="ci-sabias"><span aria-hidden="true">💡</span><p><b>¿Sabías que…?</b> ${txt}</p></aside>`;
  /** ¿Está disponible el plano cartesiano estilo GeoGebra (js/plano.js)? */
  const hayPlano = () => typeof Plano !== 'undefined' && typeof Plano.crear === 'function';
  /** Ejecuta fn una sola vez cuando el elemento entra en pantalla (para que las animaciones se vean). */
  function alVerse(el, fn) {
    if (!el || !('IntersectionObserver' in window)) { fn(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); } }, { threshold: 0.2 });
    io.observe(el);
  }
  /**
   * Plano cartesiano GeoGebra (Plano.crear) si existe; si no, gráfica de Chart.js de respaldo.
   * @returns {{tipo:'plano', p}|{tipo:'chart', g}}
   */
  function planoOGrafica(div, { alto = 300, opciones = {}, dibujar, chart, etiqueta = '' }) {
    if (hayPlano()) {
      try { const p = Plano.crear(div, { alto, tema: 'oscuro', ...opciones }); dibujar(p); return { tipo: 'plano', p }; } catch (e) { console.warn('Plano no disponible, uso Chart.js:', e); div.innerHTML = ''; }
    }
    div.innerHTML = caja('ci-cv', alto, etiqueta);
    return { tipo: 'chart', g: chart(div.querySelector('canvas')) };
  }

  /** Encabezado común de sección. */
  const cabeza = (num, icono, titulo, bajada) => `
    <header class="ci-sec-cab">
      <span class="ci-num">${num}</span>
      <div><h3>${icono} ${titulo}</h3><p>${bajada}</p></div>
    </header>`;

  /** Recuadro de preguntas para discutir en clase. */
  const discutir = (preguntas) => `<details class="ci-discutir"><summary>💬 Para discutir en clase</summary><ol>${preguntas.map((p) => `<li>${p}</li>`).join('')}</ol></details>`;

  /** Contenedor para Chart.js (necesita altura fija porque maintainAspectRatio = false). */
  const caja = (clase, alto, etiqueta) => `<div class="ci-graf" style="height:${alto}px"><canvas class="${clase}" role="img" aria-label="${esc(etiqueta)}"></canvas></div>`;

  /**
   * Lienzo nítido (devicePixelRatio) que se redimensiona solo y se dibuja con
   * ctx.animar. Se salta los cuadros si no está a la vista. Con `estatico`
   * solo se vuelve a dibujar cuando L.sucio = true (cambio de datos o tamaño).
   */
  function lienzo(canvas, ctx, dibujar, { aspecto = 0.5, minAlto = 220, maxAlto = 520, estatico = false } = {}) {
    const c = canvas.getContext('2d');
    const L = { c, w: 0, h: 0, visible: !('IntersectionObserver' in window), sucio: true, canvas };
    function ajustar() {
      const w = Math.round(canvas.clientWidth);
      if (!w) return false;
      const h = Math.round(Math.max(minAlto, Math.min(maxAlto, w * aspecto)));
      if (w !== L.w || h !== L.h) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.style.height = `${h}px`;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        L.w = w; L.h = h; L.sucio = true;
      }
      return true;
    }
    if ('ResizeObserver' in window) new ResizeObserver(() => ajustar()).observe(canvas);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((es) => { L.visible = es[es.length - 1].isIntersecting; if (L.visible) L.sucio = true; }).observe(canvas);
    }
    ctx.animar((t, dt) => {
      if (!L.visible || !ajustar()) return;
      if (estatico && !L.sucio) return;
      L.sucio = false;
      ocupados = null;   // cada lienzo empieza sin rótulos registrados de otro lienzo
      dibujar(c, L.w, L.h, t, dt, L);
    });
    return L;
  }

  /** Flecha simple en canvas. */
  function flecha(c, x1, y1, x2, y2, color = '#e2e8f0', grosor = 2.5, punta = 9) {
    const a = Math.atan2(y2 - y1, x2 - x1);
    c.strokeStyle = color; c.fillStyle = color; c.lineWidth = grosor;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2 - Math.cos(a) * punta * 0.6, y2 - Math.sin(a) * punta * 0.6); c.stroke();
    c.beginPath(); c.moveTo(x2, y2);
    c.lineTo(x2 - punta * Math.cos(a - 0.45), y2 - punta * Math.sin(a - 0.45));
    c.lineTo(x2 - punta * Math.cos(a + 0.45), y2 - punta * Math.sin(a + 0.45));
    c.closePath(); c.fill();
  }
  /** Texto con sombra suave para que se lea sobre cualquier fondo. */
  // Rótulos sin superposición: entre iniciarRotulos() y el fin del dibujo, un rótulo
  // que choque con otro ya escrito se omite (salvo { forzar: true }). Los más
  // importantes se escriben primero.
  let ocupados = null;
  const iniciarRotulos = () => { ocupados = []; };
  /** Reserva una zona (p. ej., la esquina de un aviso que se escribe al final) para que nadie la ocupe. */
  const reservar = (x0, y0, x1, y1) => { if (ocupados) ocupados.push([x0, y0, x1, y1]); };
  function rotulo(c, txt, x, y, { color = '#f1f5f9', tam = 12, peso = 600, alin = 'center', base = 'middle', forzar = false } = {}) {
    c.font = `${peso} ${tam}px Inter, system-ui, sans-serif`;
    if (ocupados) {
      const an = c.measureText(txt).width || txt.length * tam * 0.55, al = tam * 1.15;
      const x0 = alin === 'center' ? x - an / 2 : alin === 'right' ? x - an : x;
      const y0 = base === 'middle' ? y - al / 2 : base === 'bottom' ? y - al : y;
      const r = [x0 - 2, y0 - 1, x0 + an + 2, y0 + al + 1];
      if (!forzar && ocupados.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1])) return false;
      ocupados.push(r);
    }
    c.textAlign = alin; c.textBaseline = base;
    c.lineWidth = 3; c.strokeStyle = 'rgba(2,8,16,0.75)'; c.strokeText(txt, x, y);
    c.fillStyle = color; c.fillText(txt, x, y);
    return true;
  }
  const suave = (u) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };

  /** Ejes mínimos para mini gráficas (sparklines). */
  const opcMini = (extra = {}) => ({
    animation: false,
    plugins: { legend: { display: false }, tooltip: { intersect: false, mode: 'index', displayColors: false } },
    scales: { x: { display: false }, y: { display: false, ...(extra.y || {}) } },
    elements: { point: { radius: 0 }, line: { tension: 0.3, borderWidth: 2 } },
  });

  /* ==========================================================================
   * 3. ESTADO CALCULADO UNA SOLA VEZ AL PINTAR (no se recalcula en cada cuadro)
   * ======================================================================== */
  const PERIODOS = [{ id: 'todo', desde: null, nombre: 'Catálogo completo' }, { id: '1990', desde: 1990, nombre: 'Desde 1990' }, { id: '2000', desde: 2000, nombre: 'Desde 2000' }];

  function calcularEstado(D) {
    const S = prepararSismos(D.sismos?.features);
    const R = resumenSismos(S);
    const GR = {};
    PERIODOS.forEach((p) => { GR[p.id] = gutenbergRichter(S, { desde: p.desde }); });
    const serie = D.oni?.serie || [];
    const eps = episodiosOni(serie, { redondear: true });
    const epsCrudo = episodiosOni(serie, { redondear: false });
    return { S, R, GR, serie, eps, epsCrudo, meta: D.metadatos || {} };
  }

  /* ==========================================================================
   * 4. SECCIONES
   *    Cada una: { id, titulo, icono, html(est) → string, conectar(raiz, ctx, est) }
   * ======================================================================== */

  /* ---------------------------------------------------------------- 4.1 Tablero */
  const secTablero = {
    id: 'tablero', titulo: 'Tablero en vivo', icono: '📊',
    html(est) {
      const R = est.R;
      return `
      <div class="ci-hero">
        <div class="ci-hero-txt">
          <span class="ci-sobre">Cuaderno de datos · pregrado y docentes</span>
          <h2>La Tierra se mueve, el Pacífico respira: <em>los números de Cartago</em></h2>
          <p>Un laboratorio para leer datos reales del territorio: sismos del USGS, el Índice Oceánico El Niño de la NOAA, el caudal modelado del río y el tiempo de hoy. Cada cifra dice de dónde sale y qué tipo de dato es.</p>
          <div class="ci-leyenda-etq">${etq('obs')} medido por una red de instrumentos · ${etq('mod')} salida de un modelo numérico · ${etq('pro')} pronóstico · ${etq('calc')} estadística calculada aquí · ${etq('sim')} / ${etq('esq')} simulación o dibujo didáctico</div>
        </div>
        <figure class="ci-cinta">
          <canvas class="ci-lz-cinta" role="img" aria-label="Cinta del tiempo: cada línea vertical es un sismo del catálogo, su altura crece con la magnitud y su color indica la profundidad"></canvas>
          <figcaption>Cinta sísmica ${R ? `${new Date(R.t0).getUTCFullYear()}–${new Date(R.t1).getUTCFullYear()}` : ''}: cada línea es un sismo M ≥ 4 a menos de 200 km; altura ∝ magnitud; color = profundidad (<i style="color:${COL.sup}">■</i> superficial <i style="color:${COL.int}">■</i> intermedio). ${etq('obs', 'USGS ComCat')}</figcaption>
        </figure>
      </div>
      <div class="ci-kpis">
        <article class="ci-kpi">
          <h4>🌎 Sismos M ≥ 4 · radio 200 km</h4>
          <b class="ci-kpi-num">${R ? fmtEnt(R.n) : '—'}</b>
          <small>desde ${R ? new Date(R.t0).getUTCFullYear() : '—'} · por década:</small>
          ${caja('ci-g-decadas', 70, 'Sismos por década')}
          <footer>${etq('obs', 'USGS ComCat')}</footer>
        </article>
        <article class="ci-kpi">
          <h4>💥 El mayor del catálogo</h4>
          <b class="ci-kpi-num">M ${R ? fmt(R.mayor.mag, 1) : '—'}</b>
          <small>${R ? `${fecha(R.mayor.tiempo)} · ${lugarEs(R.mayor.lugar)}` : ''}</small>
          <p class="ci-kpi-det">${R ? `Profundidad ${fmt(R.mayor.prof, 0)} km (${NOMBRE_CLASE[R.mayor.clase]}) · a ${fmt(R.mayor.dist, 0)} km de Cartago · escala ${esc(R.mayor.tipoMag)}` : ''}</p>
          <footer>${etq('obs', 'USGS')}</footer>
        </article>
        <article class="ci-kpi">
          <h4>📍 El epicentro más cercano</h4>
          <b class="ci-kpi-num">${R ? fmt(R.cercano.dist, 1) : '—'} <span>km</span></b>
          <small>${R ? `M ${fmt(R.cercano.mag, 1)} · ${fecha(R.cercano.tiempo)}` : ''}</small>
          <p class="ci-kpi-det">${R ? `${lugarEs(R.cercano.lugar)} · foco a ${fmt(R.cercano.prof, 0)} km de profundidad (${NOMBRE_CLASE[R.cercano.clase]})${R.cercano.clase === 'int' ? ': ocurrió muy por debajo de la ciudad' : ''}.` : ''}</p>
          <footer>${etq('obs', 'USGS')} ${etq('calc', 'distancia geodésica')}</footer>
        </article>
        <article class="ci-kpi">
          <h4>⬇️ Profundidad de los focos</h4>
          <b class="ci-kpi-num">${R ? fmt(R.profMedia, 0) : '—'} <span>km (media)</span></b>
          <small>mediana ${R ? fmt(R.profMediana, 0) : '—'} km · ${R ? fmt((100 * R.clases.int) / R.n, 0) : '—'} % intermedios</small>
          ${caja('ci-g-clases', 70, 'Proporción de sismos superficiales e intermedios')}
          <footer>${etq('obs', 'USGS')} ${etq('calc')}</footer>
        </article>
        <article class="ci-kpi ci-kpi-oni">
          <h4>🌊 ONI (Índice Oceánico El Niño)</h4>
          <b class="ci-kpi-num ci-oni-valor">—</b>
          <small class="ci-oni-fase"></small>
          ${caja('ci-g-oni-mini', 64, 'Últimas temporadas del ONI')}
          <footer>${etq('obs', 'NOAA CPC (ERSSTv5)')}</footer>
        </article>
        <article class="ci-kpi ci-kpi-rio">
          <h4>💧 Caudal del río principal cerca de Cartago</h4>
          <b class="ci-kpi-num ci-rio-valor">—</b>
          <small class="ci-rio-det">esperando datos de GloFAS…</small>
          ${caja('ci-g-rio-mini', 64, 'Caudal 30 días atrás y 14 días de pronóstico')}
          <footer>${etq('mod', 'GloFAS vía Open-Meteo')} ${etq('pro')}</footer>
        </article>
        <article class="ci-kpi ci-kpi-clima">
          <h4>🌡️ Cartago ahora</h4>
          <b class="ci-kpi-num ci-clima-valor">—</b>
          <small class="ci-clima-det">esperando datos de Open-Meteo…</small>
          ${caja('ci-g-clima-mini', 64, 'Temperatura máxima y mínima diaria')}
          <footer>${etq('mod', 'Open-Meteo')} ${etq('pro')}</footer>
        </article>
        <article class="ci-kpi">
          <h4>📐 Ley de Gutenberg-Richter</h4>
          <b class="ci-kpi-num">b = ${est.GR.todo ? fmt(est.GR.todo.b, 2) : '—'}</b>
          <small>Mc = ${est.GR.todo ? fmt(est.GR.todo.mc, 1) : '—'} · N(≥ Mc) = ${est.GR.todo ? est.GR.todo.n : '—'}</small>
          <p class="ci-kpi-det">Por cada sismo de magnitud M hay unos ${est.GR.todo ? fmt(10 ** est.GR.todo.b, 0) : '—'} de magnitud M − 1. <a href="#cientifico-estadistica" class="ci-ir" data-ir="estadistica">Ver el ajuste →</a></p>
          <footer>${etq('calc', 'máxima verosimilitud (Aki, 1965)')}</footer>
        </article>
      </div>`;
    },
    conectar(raiz, ctx, est) {
      const R = est.R;
      // Mini gráfica: sismos por década.
      if (R) {
        const dec = Object.keys(R.porDecada).sort();
        ctx.grafica(raiz.querySelector('.ci-g-decadas'), {
          type: 'bar',
          data: { labels: dec.map((d) => `${d}s`), datasets: [{ data: dec.map((d) => R.porDecada[d]), backgroundColor: 'rgba(45,212,191,0.55)', borderRadius: 4 }] },
          options: { ...opcMini(), scales: { x: { display: true, ticks: { font: { size: 9 } }, grid: { display: false } }, y: { display: false, beginAtZero: true } } },
        });
        ctx.grafica(raiz.querySelector('.ci-g-clases'), {
          type: 'bar',
          data: { labels: [''], datasets: [
            { label: 'Superficiales', data: [R.clases.sup], backgroundColor: COL.sup },
            { label: 'Intermedios', data: [R.clases.int], backgroundColor: COL.int },
          ] },
          options: { ...opcMini(), indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { displayColors: true } }, scales: { x: { display: false, stacked: true }, y: { display: false, stacked: true } } },
        });
      }
      // ONI actual (dato local, disponible desde el inicio).
      const s = est.serie;
      if (s.length) {
        const u = s[s.length - 1], f = faseOni(u.oni), p = puestoOni(s, u.oni);
        raiz.querySelector('.ci-oni-valor').innerHTML = `${u.oni > 0 ? '+' : ''}${fmt(u.oni, 2)} <span>°C</span>`;
        raiz.querySelector('.ci-oni-valor').style.color = f.color;
        raiz.querySelector('.ci-oni-fase').textContent = `${u.temporada} ${u.anio} · ${f.fase}${f.intensidad ? ` ${f.intensidad}` : ''} · puesto ${p.puesto} de ${p.total} desde 1950`;
        const ult = s.slice(-48);
        ctx.grafica(raiz.querySelector('.ci-g-oni-mini'), {
          type: 'bar',
          data: { labels: ult.map((x) => `${x.temporada} ${x.anio}`), datasets: [{ data: ult.map((x) => x.oni), backgroundColor: ult.map((x) => faseOni(x.oni).color) }] },
          options: opcMini(),
        });
      }
      // Río y clima: llegan tarde (asíncronos). Se pintan ahora si ya están y al llegar.
      const pintarVivos = (D) => { pintarRio(raiz, ctx, D); pintarClima(raiz, ctx, D); };
      pintarVivos(ctx.datos);
      ctx.alVolverDatos(pintarVivos);
      raiz.querySelectorAll('.ci-ir').forEach((a) => { a.onclick = (e) => { e.preventDefault(); document.getElementById(`cientifico-${a.dataset.ir}`)?.scrollIntoView({ behavior: 'smooth' }); }; });
      // Cinta sísmica animada: un cursor recorre los años y enciende los sismos.
      const S = est.S.slice().sort((a, b) => a.tiempo - b.tiempo);
      if (S.length) {
        const t0 = S[0].tiempo, t1 = S[S.length - 1].tiempo;
        let cursor = 0;
        lienzo(raiz.querySelector('.ci-lz-cinta'), ctx, (c, w, h, t, dt) => {
          cursor = (cursor + dt / 14) % 1.08;                     // ~14 s por recorrido
          const xc = 10 + Math.min(1, cursor) * (w - 20);
          c.clearRect(0, 0, w, h);
          const base = h - 22;
          c.strokeStyle = COL.rejilla; c.lineWidth = 1;
          c.beginPath(); c.moveTo(8, base + 0.5); c.lineTo(w - 8, base + 0.5); c.stroke();
          for (let a = Math.ceil(new Date(t0).getUTCFullYear() / 10) * 10; a <= new Date(t1).getUTCFullYear(); a += 10) {
            const x = 10 + ((Date.UTC(a, 0, 1) - t0) / (t1 - t0)) * (w - 20);
            rotulo(c, String(a), x, h - 9, { color: COL.suave, tam: 10, peso: 500 });
          }
          for (const e of S) {
            const x = 10 + ((e.tiempo - t0) / (t1 - t0)) * (w - 20);
            const alto = ((e.mag - 3.6) / 3.9) ** 1.6 * (base - 8);
            const encendido = x <= xc;
            const cerca = encendido && xc - x < 40;
            c.strokeStyle = e.clase === 'sup' ? COL.sup : COL.int;
            c.globalAlpha = encendido ? (cerca ? 1 : 0.7) : 0.12;
            c.lineWidth = cerca ? 2.4 : 1.3;
            c.beginPath(); c.moveTo(x, base); c.lineTo(x, base - alto); c.stroke();
            if (cerca && e.mag >= 6) rotulo(c, `M${fmt(e.mag, 1)}`, x, base - alto - 9, { tam: 10 });
          }
          c.globalAlpha = 1;
          c.strokeStyle = 'rgba(45,212,191,0.8)'; c.lineWidth = 1.5;
          c.beginPath(); c.moveTo(xc, 4); c.lineTo(xc, base); c.stroke();
          const anioCursor = new Date(t0 + Math.min(1, cursor) * (t1 - t0)).getUTCFullYear();
          rotulo(c, String(anioCursor), Math.min(w - 24, Math.max(24, xc)), 10, { color: COL.acento, tam: 11, peso: 700 });
        }, { aspecto: 0.22, minAlto: 120, maxAlto: 170 });
      }
    },
  };

  /** Tarjeta del caudal (GloFAS): pasado = Modelo, futuro = Pronóstico. */
  function pintarRio(raiz, ctx, D) {
    const r = D?.rio?.daily;
    if (!r?.time?.length) return;
    const hoy = hoyISO(), i = Math.max(0, r.time.indexOf(hoy));
    const q = r.river_discharge;
    const e = estad(q.slice(0, i + 1));
    raiz.querySelector('.ci-rio-valor').innerHTML = `${fmt(q[i], 0)} <span>m³/s</span>`;
    raiz.querySelector('.ci-rio-det').textContent = `hoy (${hoy}) · últimos 30 días: ${e ? `${fmt(e.min, 0)}–${fmt(e.max, 0)}` : '—'} m³/s · media ${e ? fmt(e.media, 0) : '—'}`;
    const etiquetas = r.time.map((t) => t.slice(5));
    ctx.grafica(raiz.querySelector('.ci-g-rio-mini'), {
      type: 'line',
      data: { labels: etiquetas, datasets: [
        { label: 'Modelo (pasado)', data: q.map((v, k) => (k <= i ? v : null)), borderColor: '#38bdf8', fill: false },
        { label: 'Pronóstico', data: q.map((v, k) => (k >= i ? v : null)), borderColor: '#fbbf24', borderDash: [4, 3], fill: false },
        { label: 'Máx. del conjunto', data: r.river_discharge_max || [], borderColor: 'rgba(251,191,36,0.25)', borderWidth: 1, fill: false },
        { label: 'Mín. del conjunto', data: r.river_discharge_min || [], borderColor: 'rgba(251,191,36,0.25)', borderWidth: 1, fill: '-1', backgroundColor: 'rgba(251,191,36,0.08)' },
      ] },
      options: opcMini(),
    });
  }
  /** Tarjeta del clima actual de Cartago (Open-Meteo). */
  function pintarClima(raiz, ctx, D) {
    const k = D?.clima?.Cartago;
    if (!k?.current) return;
    const cu = k.current, d = k.daily, hoy = hoyISO(), i = Math.max(0, d.time.indexOf(hoy));
    raiz.querySelector('.ci-clima-valor').innerHTML = `${fmt(cu.temperature_2m, 1)} <span>°C</span>`;
    raiz.querySelector('.ci-clima-det').textContent = `humedad ${fmt(cu.relative_humidity_2m, 0)} % · viento ${fmt(cu.wind_speed_10m, 0)} km/h · hoy ${fmt(d.temperature_2m_min[i], 0)}–${fmt(d.temperature_2m_max[i], 0)} °C`;
    ctx.grafica(raiz.querySelector('.ci-g-clima-mini'), {
      type: 'line',
      data: { labels: d.time.map((t) => t.slice(5)), datasets: [
        { label: 'Máx. °C', data: d.temperature_2m_max, borderColor: '#f97316', segment: { borderDash: (s) => (s.p0DataIndex >= i ? [4, 3] : undefined) } },
        { label: 'Mín. °C', data: d.temperature_2m_min, borderColor: '#38bdf8', segment: { borderDash: (s) => (s.p0DataIndex >= i ? [4, 3] : undefined) } },
      ] },
      options: opcMini(),
    });
  }

  /* ---------------------------------------------------------------- 4.2 Deriva continental */
  // Siluetas MUY simplificadas (lon, lat de hoy) y poses en el pasado:
  // [Ma, Δlon, Δlat, giro°] — giro alrededor del centroide del bloque. ESQUEMA, no paleogeografía exacta.
  const CONTINENTES = {
    NA: { nombre: 'Norteamérica', color: '#34d399', pts: [[-165, 62], [-157, 71], [-140, 70], [-110, 73], [-90, 72], [-80, 63], [-64, 60], [-55, 52], [-66, 45], [-70, 42], [-76, 35], [-81, 30], [-80, 25], [-84, 30], [-90, 29], [-97, 26], [-97, 20], [-88, 21], [-87, 16], [-83, 10], [-78, 8], [-85, 13], [-92, 15], [-105, 20], [-110, 24], [-117, 32], [-124, 40], [-125, 49], [-135, 58], [-150, 60]] },
    GR: { nombre: 'Groenlandia', color: '#6ee7b7', pivote: 'NA', pts: [[-45, 60], [-22, 70], [-20, 82], [-60, 83], [-73, 77], [-55, 68]] },
    SA: { nombre: 'Sudamérica', color: '#38bdf8', pts: [[-77, 8], [-72, 12], [-62, 11], [-52, 5], [-35, -5], [-39, -13], [-41, -22], [-48, -26], [-53, -34], [-58, -38], [-65, -41], [-68, -52], [-74, -50], [-73, -40], [-71, -30], [-70, -18], [-76, -14], [-81, -5], [-80, 0]] },
    AF: { nombre: 'África', color: '#fbbf24', pts: [[-17, 15], [-16, 22], [-10, 30], [-5, 35], [10, 37], [20, 32], [32, 31], [35, 28], [43, 12], [51, 12], [42, 0], [40, -10], [40, -16], [35, -24], [32, -29], [20, -35], [18, -30], [12, -17], [13, -6], [9, 4], [5, 6], [-8, 4], [-13, 8]] },
    EU: { nombre: 'Eurasia', color: '#a78bfa', pts: [[-9, 37], [-9, 43], [-2, 44], [-5, 48], [5, 53], [8, 57], [5, 62], [15, 69], [30, 71], [45, 68], [70, 73], [100, 77], [140, 72], [178, 68], [170, 60], [160, 55], [140, 50], [130, 42], [122, 40], [120, 30], [110, 20], [106, 10], [104, 1], [98, 8], [92, 21], [80, 29], [70, 30], [62, 25], [56, 27], [48, 30], [36, 36], [27, 37], [22, 37], [15, 38], [12, 44], [3, 43]] },
    IN: { nombre: 'India', color: '#f472b6', pts: [[68, 24], [73, 21], [77, 8], [80, 10], [80, 16], [87, 22], [92, 22], [88, 27], [80, 30], [74, 34], [70, 28]] },
    AU: { nombre: 'Australia', color: '#fb923c', pts: [[114, -22], [114, -34], [118, -35], [129, -32], [138, -35], [141, -38], [150, -37], [153, -28], [146, -19], [142, -11], [136, -12], [131, -11], [123, -17]] },
    AN: { nombre: 'Antártida', color: '#e2e8f0', pts: [[-60, -66], [-35, -74], [0, -70], [40, -68], [80, -67], [120, -67], [160, -71], [165, -78], [120, -84], [40, -86], [-40, -85], [-90, -80], [-75, -72]] },
  };
  const POSES = {
    AF: [[250, -3, -18, -10], [180, -3, -18, -10], [0, 0, 0, 0]],
    SA: [[250, 24, -8, 40], [140, 24, -8, 40], [90, 14, -12, 28], [0, 0, 0, 0]],
    NA: [[250, 42, -16, -18], [200, 42, -16, -18], [130, 30, -12, -12], [0, 0, 0, 0]],
    EU: [[250, -2, -6, 10], [200, -2, -6, 10], [0, 0, 0, 0]],
    IN: [[250, -36, -58, 80], [130, -36, -58, 80], [90, -22, -40, 50], [45, -3, -5, 10], [0, 0, 0, 0]],
    AU: [[250, -76, -12, -60], [130, -76, -12, -60], [85, -55, -22, -40], [0, 0, 0, 0]],
    AN: [[250, -10, 24, 0], [180, -10, 24, 0], [100, -5, 15, 0], [0, 0, 0, 0]],
  };
  POSES.GR = POSES.NA;
  // Evidencias (lugar de hoy; viajan con su continente).
  const EVIDENCIAS = {
    fosiles: { nombre: 'Fósiles', puntos: [
      ['SA', -50, -27, '🦎', 'Mesosaurus'], ['AF', 16, -24, '🦎', 'Mesosaurus'],
      ['SA', -45, -18, '🌿', 'Glossopteris'], ['AF', 28, -20, '🌿', 'Glossopteris'], ['IN', 79, 20, '🌿', 'Glossopteris'], ['AN', 60, -76, '🌿', 'Glossopteris'], ['AU', 140, -28, '🌿', 'Glossopteris'],
      ['AF', 25, -30, '🦖', 'Lystrosaurus'], ['IN', 82, 24, '🦖', 'Lystrosaurus'], ['AN', 30, -76, '🦖', 'Lystrosaurus'],
    ] },
    rocas: { nombre: 'Rocas y cordilleras', puntos: [['NA', -80, 37, '⛰️', 'Apalaches'], ['EU', -4, 57, '⛰️', 'Caledónides'], ['EU', 10, 62, '⛰️', 'Caledónides'], ['GR', -30, 72, '⛰️', 'Caledónides'], ['AF', -12, 20, '⛰️', 'Mauritánides']] },
    hielo: { nombre: 'Glaciación (paleoclima)', puntos: [['SA', -50, -22, '❄️', 'estrías glaciares'], ['AF', 22, -27, '❄️', 'tillitas'], ['IN', 78, 18, '❄️', 'tillitas'], ['AU', 135, -30, '❄️', 'tillitas'], ['AN', 90, -78, '❄️', 'tillitas']] },
  };
  const ERAS = [
    [250, 201, 'Triásico', 'Pangea reúne casi toda la tierra emergida; el océano Panthalassa la rodea y el mar de Tetis se abre al oriente.'],
    [201, 145, 'Jurásico', 'Pangea se fractura: se abre el Atlántico central y quedan Laurasia (norte) y Gondwana (sur).'],
    [145, 66, 'Cretácico', 'Se abre el Atlántico sur: Sudamérica y África se separan. La India se desprende de Gondwana y viaja al norte.'],
    [66, 23, 'Paleógeno', 'La India choca con Asia (hace unos 50 Ma) y levanta el Himalaya; Australia se separa de la Antártida.'],
    [23, -1, 'Neógeno – hoy', 'Mapa casi actual. El Atlántico sigue ensanchándose unos centímetros por año y los Andes siguen creciendo.'],
  ];

  function centroide(pts) { let x = 0, y = 0; pts.forEach((p) => { x += p[0]; y += p[1]; }); return [x / pts.length, y / pts.length]; }
  Object.values(CONTINENTES).forEach((c) => { c.centro = centroide(c.pts); });
  /** Pose interpolada (suavizada) de un continente en t Ma. */
  function poseEn(k, t) {
    const kf = POSES[k];
    if (t >= kf[0][0]) return kf[0].slice(1);
    for (let i = 0; i < kf.length - 1; i++) {
      const a = kf[i], b = kf[i + 1];
      if (t <= a[0] && t >= b[0]) {
        const u = suave((a[0] - t) / (a[0] - b[0]));
        return [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * u);
      }
    }
    return [0, 0, 0];
  }
  /** Transforma un punto de hoy del continente k a su posición en t Ma. */
  function moverPunto(k, p, pose) {
    const piv = CONTINENTES[CONTINENTES[k].pivote || k].centro;
    const [dx, dy, giro] = pose, a = (giro * Math.PI) / 180;
    const X = p[0] - piv[0], Y = p[1] - piv[1];
    return [piv[0] + X * Math.cos(a) - Y * Math.sin(a) + dx, piv[1] + X * Math.sin(a) + Y * Math.cos(a) + dy];
  }

  const secDeriva = {
    id: 'deriva', titulo: 'Deriva continental', icono: '🧩',
    html() {
      return `${cabeza(2, '🧩', 'Deriva continental: el rompecabezas de Wegener', 'En 1912 (conferencia) y 1915 (libro <i>El origen de los continentes y los océanos</i>) Alfred Wegener propuso que los continentes estuvieron unidos en un supercontinente, <b>Pangea</b>, y se separaron lentamente.')}
      <div class="ci-dos">
        <div class="ci-col">
          <div class="ci-tarjetas-mini">
            <article><h5>🧩 Encaje de costas</h5><p>La costa de Brasil encaja en el golfo de Guinea. El encaje es aún mejor si se usa el borde de la plataforma continental (unos 900–1 000 m bajo el mar, como hizo Bullard en 1965) en lugar de la línea de costa actual.</p></article>
            <article><h5>🦎 Fósiles a ambos lados</h5><p><i>Mesosaurus</i>, un reptil de agua dulce del Pérmico, aparece solo en Sudamérica y el sur de África: no pudo cruzar un océano. La flora de <i>Glossopteris</i> está en todos los continentes de Gondwana.</p></article>
            <article><h5>⛰️ Rocas y cordilleras que continúan</h5><p>Los Apalaches (Norteamérica) continúan, con la misma edad y estructura, en las Caledónides de Escocia, Noruega y Groenlandia, y en las Mauritánides de África occidental.</p></article>
            <article><h5>❄️ Paleoclima</h5><p>Hace unos 300 Ma hubo glaciares en Sudamérica, África, India y Australia, hoy tropicales o templados: sus huellas (tillitas y estrías) se ordenan en un solo casquete si se reúnen en Gondwana cerca del polo sur.</p></article>
          </div>
          <div class="ci-historia">
            <h5>¿Por qué se rechazó y cómo se aceptó?</h5>
            <ol class="ci-linea">
              <li><b>1915</b> Wegener reúne las evidencias, pero no explica qué <i>fuerza</i> mueve los continentes; la idea de que «aran» el fondo oceánico era físicamente imposible y fue rechazada por la mayoría.</li>
              <li><b>Década de 1950</b> El paleomagnetismo de rocas continentales muestra trayectorias aparentes del polo distintas para cada continente: se reconcilian si los continentes se movieron.</li>
              <li><b>1962</b> Harry Hess propone la <b>expansión del fondo oceánico</b>: se crea corteza en las dorsales y se destruye en las fosas.</li>
              <li><b>1963</b> Vine y Matthews (e, independientemente, Morley) explican las <b>bandas magnéticas</b> simétricas a la dorsal: registran las inversiones del campo magnético terrestre. ¡Una cinta grabadora del movimiento!</li>
              <li><b>1965–1968</b> Fallas transformantes (Wilson), cinemática de placas rígidas y sismología de las fosas: nace la <b>tectónica de placas</b>, que incluye y corrige a Wegener (se mueven placas de litosfera, no continentes sueltos).</li>
            </ol>
          </div>
        </div>
        <div class="ci-col ci-sim">
          <div class="ci-sim-cab"><b>Simulación: de Pangea a hoy</b> ${etq('esq', 'siluetas y trayectorias simplificadas')}</div>
          <canvas class="ci-lz-deriva" role="img" aria-label="Mapa esquemático con los continentes que se separan de Pangea según el deslizador de tiempo"></canvas>
          <div class="ci-controles">
            <button class="btn ci-play-deriva" type="button">▶ Reproducir</button>
            <label class="ci-desl">Hace <output class="ci-ma">250</output> millones de años
              <input type="range" class="ci-t-deriva" min="0" max="250" step="1" value="250" aria-label="Millones de años antes del presente" style="direction: rtl">
            </label>
          </div>
          <div class="ci-chips" role="group" aria-label="Evidencias que se muestran sobre el mapa">
            <button type="button" class="ci-chip activo" data-ev="fosiles">🦎 Fósiles</button>
            <button type="button" class="ci-chip" data-ev="rocas">⛰️ Rocas</button>
            <button type="button" class="ci-chip" data-ev="hielo">❄️ Glaciación</button>
            <button type="button" class="ci-chip" data-ev="costas">🧩 Costas SA–África</button>
          </div>
          <p class="ci-era" aria-live="polite"></p>
          <p class="ci-aviso-mini">⚠️ Esquema simplificado, no paleogeografía exacta: siluetas actuales deformadas a mano, proyección plana y trayectorias interpoladas para enseñar la idea. Para reconstrucciones reales se usan modelos de rotación de placas (p. ej., GPlates).</p>
        </div>
      </div>
      ${sabias(`Wegener era meteorólogo y explorador polar. Murió en Groenlandia en 1930, décadas antes de que la tectónica de placas le diera la razón.`)}
      ${discutir(['¿Por qué un buen «encaje» de costas no basta, por sí solo, como prueba científica?', 'Si el Atlántico se abre ~2–4 cm/año, ¿cuánto se habría abierto en 130 millones de años? Compárelo con su ancho actual, de varios miles de kilómetros.', '¿Qué tipo de evidencia convenció finalmente a la comunidad y por qué fue decisiva?'])}`;
    },
    conectar(raiz, ctx) {
      const desl = raiz.querySelector('.ci-t-deriva'), outMa = raiz.querySelector('.ci-ma'), era = raiz.querySelector('.ci-era');
      const btn = raiz.querySelector('.ci-play-deriva');
      const capas = new Set(['fosiles']);
      let t = 250, reproduciendo = false;
      const L = lienzo(raiz.querySelector('.ci-lz-deriva'), ctx, (c, w, h, tiempo, dt) => {
        if (reproduciendo) {
          t = Math.max(0, t - dt * 22);                       // ≈ 11 s de 250 Ma a hoy
          if (t === 0) { reproduciendo = false; btn.textContent = '↺ Repetir'; }
          desl.value = String(Math.round(t)); actualizarTexto();
        }
        dibujarDeriva(c, w, h, t, capas, tiempo);
      }, { aspecto: 0.52, minAlto: 220, maxAlto: 560 });
      function actualizarTexto() {
        outMa.textContent = String(Math.round(t));
        const e = ERAS.find((x) => t <= x[0] && t > x[1]) || ERAS[ERAS.length - 1];
        if (era.dataset.era !== e[2]) { era.dataset.era = e[2]; era.innerHTML = `<b>${e[2]}</b> · ${e[3]}`; }
      }
      desl.oninput = () => { t = +desl.value; reproduciendo = false; btn.textContent = '▶ Reproducir'; actualizarTexto(); L.sucio = true; };
      btn.onclick = () => {
        if (reproduciendo) { reproduciendo = false; btn.textContent = '▶ Reproducir'; return; }
        if (t <= 0) t = 250;
        reproduciendo = true; btn.textContent = '⏸ Pausa';
      };
      raiz.querySelectorAll('[data-ev]').forEach((b) => {
        b.onclick = () => { const k = b.dataset.ev; capas.has(k) ? capas.delete(k) : capas.add(k); b.classList.toggle('activo', capas.has(k)); };
      });
      actualizarTexto();
    },
  };

  /** Dibuja el mapa esquemático de la deriva para t Ma. */
  function dibujarDeriva(c, w, h, t, capas, tiempo) {
    iniciarRotulos();
    reservar(w - 90, 2, w, 30); reservar(0, h - 22, 300, h);
    const X = (lon) => ((lon + 180) / 360) * w, Y = (lat) => ((90 - lat) / 180) * h;
    // Océano con brillo suave
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0c2a43'); g.addColorStop(0.5, '#0b3a5c'); g.addColorStop(1, '#0c2a43');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(148,163,184,0.12)'; c.lineWidth = 1;
    for (let lon = -150; lon <= 150; lon += 30) { c.beginPath(); c.moveTo(X(lon), 0); c.lineTo(X(lon), h); c.stroke(); }
    for (let lat = -60; lat <= 60; lat += 30) { c.beginPath(); c.moveTo(0, Y(lat)); c.lineTo(w, Y(lat)); c.stroke(); }
    c.strokeStyle = 'rgba(251,191,36,0.25)'; c.setLineDash([4, 4]);
    c.beginPath(); c.moveTo(0, Y(0)); c.lineTo(w, Y(0)); c.stroke(); c.setLineDash([]);
    // Nombres de océanos según la época
    if (t > 170) rotulo(c, 'PANTHALASSA', X(-140), Y(-5), { color: 'rgba(186,230,253,0.55)', tam: 13, peso: 700 });
    if (t > 90 && t <= 250) rotulo(c, 'Tetis', X(75), Y(5), { color: 'rgba(186,230,253,0.5)', tam: 12 });
    if (t < 120) rotulo(c, 'Atlántico', X(-30), Y(t < 60 ? 15 : 22), { color: 'rgba(186,230,253,0.5)', tam: 12 });
    if (t < 60) rotulo(c, 'Pacífico', X(-140), Y(-5), { color: 'rgba(186,230,253,0.5)', tam: 13 });
    // Continentes
    const poses = {};
    Object.keys(CONTINENTES).forEach((k) => { poses[k] = poseEn(k, t); });
    for (const [k, C] of Object.entries(CONTINENTES)) {
      const pts = C.pts.map((p) => moverPunto(k, p, poses[k]));
      c.beginPath();
      pts.forEach(([lon, lat], i) => (i ? c.lineTo(X(lon), Y(lat)) : c.moveTo(X(lon), Y(lat))));
      c.closePath();
      c.fillStyle = `${C.color}cc`; c.fill();
      const resalta = capas.has('costas') && (k === 'SA' || k === 'AF');
      c.lineWidth = resalta ? 3 : 1.2;
      c.strokeStyle = resalta ? `rgba(255,255,255,${0.55 + 0.4 * Math.sin(tiempo / 260)})` : 'rgba(2,8,16,0.6)';
      c.stroke();
      const cen = moverPunto(k, C.centro, poses[k]);
      if (k !== 'GR') rotulo(c, C.nombre, X(cen[0]), Y(cen[1]), { tam: Math.max(9, Math.min(12, w / 70)), color: '#0b1620', peso: 800 });
    }
    // Pangea: contorno brillante cuando aún está unida
    if (t >= 200) rotulo(c, 'PANGEA', X(10), Y(66), { color: '#fde68a', tam: Math.max(14, w / 38), peso: 800 });
    else if (t >= 120) { rotulo(c, 'LAURASIA', X(40), Y(70), { color: '#ddd6fe', tam: 13, peso: 800 }); rotulo(c, 'GONDWANA', X(5), Y(-58), { color: '#fde68a', tam: 13, peso: 800 }); }
    // Evidencias (viajan con su continente)
    for (const capa of ['fosiles', 'rocas', 'hielo']) {
      if (!capas.has(capa)) continue;
      for (const [k, lon, lat, ico, nombre] of EVIDENCIAS[capa].puntos) {
        const p = moverPunto(k, [lon, lat], poses[k]);
        c.font = `${Math.max(12, w / 60)}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(ico, X(p[0]), Y(p[1]));
        if (w > 640) rotulo(c, nombre, X(p[0]), Y(p[1]) + 13, { tam: 9, peso: 600, color: '#fef3c7' });
      }
    }
    rotulo(c, `${Math.round(t)} Ma`, w - 12, 16, { alin: 'right', tam: 16, peso: 800, color: '#fde68a', forzar: true });
    rotulo(c, 'Esquema simplificado · no es paleogeografía exacta', 10, h - 12, { alin: 'left', tam: 10, peso: 500, color: 'rgba(226,232,240,0.75)', forzar: true });
  }

  /* ---------------------------------------------------------------- 4.3 Tectónica de placas */
  const LIMITES = {
    divergente: {
      nombre: 'Divergente', ico: '↔️',
      mov: 'Las placas se separan. El manto caliente asciende, se descomprime y se funde parcialmente: el magma crea litosfera oceánica nueva en la dorsal.',
      relieve: 'Dorsales oceánicas (cordilleras submarinas) y valles de rift en los continentes.',
      sismos: 'Superficiales y en general moderados, concentrados en el eje de la dorsal.',
      mundo: 'Dorsal Mesoatlántica (Islandia), rift de África oriental.',
      colombia: 'No hay dorsales en territorio colombiano. Al suroeste, en el Pacífico, la dorsal de Galápagos separa las placas de Cocos y de Nazca: allí «nace» la placa que luego se hunde bajo Colombia.',
    },
    subduccion: {
      nombre: 'Convergente: subducción', ico: '⤵️',
      mov: 'Una placa oceánica, más densa, se hunde bajo otra. Al calentarse libera agua que funde el manto de encima y alimenta volcanes.',
      relieve: 'Fosa oceánica, cordillera y arco volcánico paralelo a la costa.',
      sismos: 'Los más grandes del planeta (megasismos en la interfaz) y una franja inclinada de sismos cada vez más profundos: la zona de Wadati-Benioff.',
      mundo: 'Andes, Japón, Chile, Alaska.',
      colombia: '¡Es el caso de Cartago! La placa de Nazca se hunde bajo la Sudamericana frente al Pacífico colombiano: fosa de Colombia, volcanes de la cordillera Central (Nevado del Ruiz, Cerro Machín) y sismos intermedios bajo el Eje Cafetero.',
    },
    colision: {
      nombre: 'Convergente: colisión', ico: '⛰️',
      mov: 'Chocan dos placas con corteza continental. Ninguna se hunde con facilidad (son poco densas): la corteza se pliega, se apila y se engrosa.',
      relieve: 'Las cordilleras más altas, con una «raíz» de corteza que se hunde en el manto (isostasia).',
      sismos: 'Superficiales e intermedios, repartidos en una franja ancha.',
      mundo: 'Himalaya y Tíbet (India contra Asia), Alpes.',
      colombia: 'El bloque Panamá-Chocó (un antiguo arco de islas) choca contra el noroccidente de Sudamérica; se considera que esa colisión contribuye a deformar y levantar el noroccidente andino.',
    },
    transformante: {
      nombre: 'Transformante', ico: '⇆',
      mov: 'Las placas se deslizan lateralmente una junto a la otra; no se crea ni se destruye litosfera. La falla se traba, acumula deformación elástica y la libera de golpe (rebote elástico, Reid, 1910).',
      relieve: 'Valles lineales, ríos y cercas desplazados, escarpes.',
      sismos: 'Superficiales; pueden ser grandes y muy destructivos porque ocurren cerca de la superficie.',
      mundo: 'Falla de San Andrés (California), falla Alpina (Nueva Zelanda).',
      colombia: 'Grandes fallas andinas, como el sistema Cauca-Romeral cerca de Cartago, tienen componente de desplazamiento lateral, aunque no son límites transformantes de placa.',
    },
  };

  // Silueta aproximada de Colombia (lon, lat) para el esquema regional.
  const COLOMBIA = [[-77.37, 8.67], [-76.9, 8.2], [-76.2, 9.3], [-75.5, 10.4], [-74.8, 11.0], [-74.2, 11.3], [-73.3, 11.3], [-72.2, 11.9], [-71.7, 12.45], [-71.3, 11.8], [-72.3, 11.1], [-72.9, 9.7], [-72.4, 8.4], [-72.4, 7.4], [-71.0, 7.0], [-70.1, 6.95], [-69.4, 6.1], [-67.5, 6.2], [-67.8, 4.5], [-67.3, 3.4], [-67.8, 2.8], [-66.9, 1.2], [-67.6, 1.2], [-69.8, 1.7], [-69.6, 0.65], [-70.1, -0.1], [-69.4, -1.1], [-69.9, -4.2], [-70.7, -3.8], [-72.0, -2.4], [-73.6, -1.3], [-75.2, -0.1], [-77.4, 0.8], [-78.8, 1.6], [-78.6, 2.6], [-77.5, 3.4], [-77.4, 4.2], [-77.3, 5.5], [-77.5, 6.6], [-77.9, 7.2], [-77.2, 7.9]];
  const VOLCANES = [['Nevado del Ruiz', -75.32, 4.89], ['Cerro Machín', -75.39, 4.49], ['Nevado del Huila', -76.03, 2.93], ['Puracé', -76.4, 2.32], ['Galeras', -77.37, 1.22]];

  const secTectonica = {
    id: 'tectonica', titulo: 'Tectónica de placas', icono: '🌋',
    html() {
      return `${cabeza(3, '🌋', 'Tectónica de placas: los bordes donde ocurre casi todo', 'La litosfera (corteza + manto superior rígido, ~100 km) está partida en placas que se mueven sobre la astenosfera, más blanda. Casi todos los sismos y volcanes están en sus bordes.')}
      <div class="ci-segmentado" role="tablist" aria-label="Tipo de límite de placas">
        ${Object.entries(LIMITES).map(([k, v], i) => `<button type="button" role="tab" data-limite="${k}" class="${i === 1 ? 'activo' : ''}" aria-selected="${i === 1}">${v.ico} ${v.nombre}</button>`).join('')}
      </div>
      <div class="ci-dos ci-dos-sim">
        <div class="ci-col ci-sim">
          <div class="ci-sim-cab"><b>Corte animado</b> ${etq('esq', 'escala vertical exagerada')}</div>
          <canvas class="ci-lz-tecto" role="img" aria-label="Corte animado del límite de placas elegido, con el movimiento, el relieve y los sismos"></canvas>
        </div>
        <div class="ci-col ci-ficha-limite" aria-live="polite"></div>
      </div>
      <div class="ci-dos">
        <div class="ci-col ci-sim">
          <div class="ci-sim-cab"><b>Colombia: tres placas y un bloque</b> ${etq('esq')} ${etq('obs', 'epicentros USGS')}</div>
          <canvas class="ci-lz-colombia" role="img" aria-label="Mapa esquemático de las placas de Nazca, Caribe y Sudamericana y el bloque Panamá-Chocó, con los epicentros reales a menos de 200 km de Cartago"></canvas>
          <p class="ci-aviso-mini">Silueta del país, límites de placa y volcanes dibujados de forma aproximada; los puntos son epicentros reales del catálogo (color = profundidad, tamaño = magnitud).</p>
        </div>
        <div class="ci-col">
          <div class="ci-tarjetas-mini ci-una">
            <article><h5>🟦 Placa de Nazca</h5><p>Oceánica. Se hunde bajo Sudamérica frente al Pacífico a unos <b>5–6 cm/año</b> (orden de magnitud medido con GPS; el valor exacto varía según el lugar y el estudio).</p></article>
            <article><h5>🟧 Placa Sudamericana</h5><p>Continental. Sobre ella están los Andes, Cartago y el valle del río Cauca.</p></article>
            <article><h5>🟪 Placa del Caribe</h5><p>Converge lentamente con el norte de Colombia; se hunde con poca inclinación bajo la región Caribe.</p></article>
            <article><h5>🟩 Bloque Panamá-Chocó</h5><p>Fragmento cortical que choca contra el noroccidente del país (Chocó, Urabá).</p></article>
          </div>
          <div class="ci-calc">
            <h5>🧮 ¿Cuánto se mueve la placa de Nazca?</h5>
            <label class="ci-desl">Velocidad: <output class="ci-v">5,5</output> cm/año
              <input type="range" class="ci-in-v" min="1" max="10" step="0.1" value="5.5" aria-label="Velocidad de la placa en centímetros por año"></label>
            <label class="ci-desl">Tiempo: <output class="ci-anios">100</output>
              <input type="range" class="ci-in-anios" min="0" max="8" step="0.01" value="2" aria-label="Tiempo en años, escala logarítmica"></label>
            <div class="ci-calc-res">
              <b class="ci-dist">—</b>
              <ul class="ci-calc-eq"></ul>
            </div>
            <div class="ci-formula">$$d = v\\,t$$</div>
            <p class="ci-nota">\\(1\\ \\text{cm/año}\\times 10^{6}\\ \\text{años} = 10\\ \\mathrm{km}\\). Supuesto: velocidad constante (aproximación; en millones de años la velocidad y la dirección cambian).</p>
            <div class="ci-plano ci-p-mov" role="img" aria-label="Distancia recorrida contra tiempo para distintas velocidades de placa"></div>
          </div>
        </div>
      </div>
      ${sabias(`Hoy los receptores GNSS (GPS) de alta precisión miden desplazamientos de milímetros por año. El Servicio Geológico Colombiano mantiene una red de estaciones permanentes (GeoRED) para seguir la deformación del país.`)}
      ${discutir(['¿Por qué los sismos de subducción se hacen más profundos hacia el oriente de la fosa? ¿Qué dibuja esa franja?', '¿Por qué en un límite transformante se acumula energía aunque las placas se muevan «suavemente» a velocidad constante?', 'A 5,5 cm/año, ¿cuánto tarda la placa de Nazca en recorrer los ~100–150 km de profundidad a los que está bajo el Eje Cafetero, si se hunde con unos 30° de inclinación?'])}`;
    },
    conectar(raiz, ctx, est) {
      let tipo = 'subduccion';
      const ficha = raiz.querySelector('.ci-ficha-limite');
      const pintarFicha = () => {
        const L = LIMITES[tipo];
        ficha.innerHTML = `<h4>${L.ico} ${L.nombre}</h4>
          <dl class="ci-dl">
            <dt>Movimiento</dt><dd>${L.mov}</dd>
            <dt>Relieve</dt><dd>${L.relieve}</dd>
            <dt>Sismos</dt><dd>${L.sismos}</dd>
            <dt>Ejemplos</dt><dd>${L.mundo}</dd>
            <dt>🇨🇴 En Colombia</dt><dd>${L.colombia}</dd>
          </dl>`;
      };
      raiz.querySelectorAll('[data-limite]').forEach((b) => {
        b.onclick = () => {
          tipo = b.dataset.limite;
          raiz.querySelectorAll('[data-limite]').forEach((x) => { x.classList.toggle('activo', x === b); x.setAttribute('aria-selected', String(x === b)); });
          estadoTecto.reiniciar(); pintarFicha();
        };
      });
      pintarFicha();
      const estadoTecto = crearEstadoTecto();
      lienzo(raiz.querySelector('.ci-lz-tecto'), ctx, (c, w, h, t, dt) => dibujarTecto(c, w, h, t, dt, tipo, estadoTecto), { aspecto: 0.56, minAlto: 260, maxAlto: 480 });
      lienzo(raiz.querySelector('.ci-lz-colombia'), ctx, (c, w, h) => dibujarColombia(c, w, h, est.S), { aspecto: 0.98, minAlto: 300, maxAlto: 600, estatico: true });

      // Calculadora d = v·t
      const inV = raiz.querySelector('.ci-in-v'), inA = raiz.querySelector('.ci-in-anios');
      const anioHoy = new Date().getFullYear();
      const distTxt = (cm) => (cm < 100 ? `${fmt(cm, 1)} cm` : cm < 1e5 ? `${fmt(cm / 100, cm < 1e3 ? 2 : 1)} m` : `${fmt(cm / 1e5, cm < 1e6 ? 2 : 0)} km`);
      const aniosTxt = (a) => (a < 1e3 ? `${fmtEnt(a)} años` : a < 1e6 ? `${fmt(a / 1e3, a < 1e4 ? 1 : 0)} mil años` : `${fmt(a / 1e6, a < 1e7 ? 1 : 0)} millones de años`);
      const calc = () => {
        const v = +inV.value, a = 10 ** +inA.value;
        raiz.querySelector('.ci-v').textContent = fmt(v, 1);
        raiz.querySelector('.ci-anios').textContent = aniosTxt(a);
        raiz.querySelector('.ci-dist').textContent = `${distTxt(v * a)} en ${aniosTxt(a)}`;
        raiz.querySelector('.ci-calc-eq').innerHTML = `
          <li>En una vida de 75 años: <b>${distTxt(v * 75)}</b></li>
          <li>Desde el libro de Wegener (1915) hasta ${anioHoy}: <b>${distTxt(v * (anioHoy - 1915))}</b></li>
          <li>Para avanzar 100 km necesita <b>${aniosTxt(1e7 / v)}</b></li>
          <li>Comparación: una uña crece del orden de 3–4 cm/año, una velocidad parecida.</li>`;
      };
      // Plano d(t) en km contra millones de años (1 cm/año = 10 km por millón de años)
      let visMov = null;
      const dibMov = (p, v, a) => {
        p.limpiar();
        p.funcion((t) => 20 * t, { dominio: [0, 10], color: 'rgba(148,163,184,0.7)', estilo: 'punteada', nombre: '2 cm/año' });
        p.funcion((t) => 100 * t, { dominio: [0, 10], color: 'rgba(148,163,184,0.7)', estilo: 'punteada', nombre: '10 cm/año' });
        p.funcion((t) => 10 * v * t, { dominio: [0, 10], color: '#38bdf8', grosor: 3, nombre: `v = ${fmt(v, 1)} cm/año` });
        if (a / 1e6 <= 10) p.punto([a / 1e6, (10 * v * a) / 1e6], { color: '#fbbf24', radio: 6, nombre: 'Tiempo elegido' });
      };
      const cfgMov = (v) => ({
        type: 'line',
        data: { labels: [0, 2, 4, 6, 8, 10], datasets: [
          { label: `v = ${fmt(v, 1)} cm/año`, data: [0, 2, 4, 6, 8, 10].map((t) => 10 * v * t), borderColor: '#38bdf8', borderWidth: 3, pointRadius: 0 },
          { label: '2 cm/año', data: [0, 2, 4, 6, 8, 10].map((t) => 20 * t), borderColor: 'rgba(148,163,184,0.6)', borderDash: [3, 4], pointRadius: 0 },
          { label: '10 cm/año', data: [0, 2, 4, 6, 8, 10].map((t) => 100 * t), borderColor: 'rgba(148,163,184,0.6)', borderDash: [3, 4], pointRadius: 0 },
        ] },
        options: { scales: { x: { title: { display: true, text: 'Tiempo (millones de años)' } }, y: { title: { display: true, text: 'Distancia (km)' } } } },
      });
      const calcTodo = () => {
        calc();
        const v = +inV.value, a = 10 ** +inA.value;
        if (!visMov) {
          visMov = planoOGrafica(raiz.querySelector('.ci-p-mov'), { alto: 240, etiqueta: 'Distancia contra tiempo', opciones: { x: [0, 10.5], y: [0, 1050], ejeX: 't (millones de años)', ejeY: 'd (km)', titulo: 'd = v·t' }, dibujar: (p) => dibMov(p, v, a), chart: (cv) => ctx.grafica(cv, cfgMov(v)) });
        } else if (visMov.tipo === 'plano') { try { dibMov(visMov.p, v, a); } catch (e) { console.warn('Plano', e); } }
        else { visMov.g.data = cfgMov(v).data; visMov.g.update('none'); }
      };
      inV.oninput = calcTodo; inA.oninput = calcTodo; calcTodo();
    },
  };

  /** Estado de las animaciones del corte (partículas, sismos, ciclo de la falla). */
  function crearEstadoTecto() {
    const E = { t: 0, sismos: [], prox: 0, carga: 0, offset: 0, avance: 0, ciclo: 0, rnd: aleatorio(11) };
    E.reiniciar = () => { E.t = 0; E.sismos = []; E.prox = 0; E.carga = 0; E.offset = 0; E.avance = 0; E.ciclo = 0; };
    return E;
  }
  /** Sismo efímero: anillo que se expande y se desvanece. */
  function dibujarSismos(c, E, dt) {
    E.sismos = E.sismos.filter((s) => (s.vida -= dt) > 0);
    for (const s of E.sismos) {
      const u = 1 - s.vida / s.dur;
      c.globalAlpha = 1 - u;
      c.strokeStyle = s.color; c.lineWidth = 2;
      c.beginPath(); c.arc(s.x, s.y, 3 + u * s.r, 0, 2 * Math.PI); c.stroke();
      c.fillStyle = s.color; c.beginPath(); c.arc(s.x, s.y, 3, 0, 2 * Math.PI); c.fill();
      c.globalAlpha = 1;
    }
  }
  function cielo(c, w, h, hasta) {
    const g = c.createLinearGradient(0, 0, 0, hasta);
    g.addColorStop(0, '#0b1a2b'); g.addColorStop(1, '#16324d');
    c.fillStyle = g; c.fillRect(0, 0, w, hasta);
  }
  function manto(c, w, h, desde) {
    const g = c.createLinearGradient(0, desde, 0, h);
    g.addColorStop(0, '#7c2d12'); g.addColorStop(1, '#431407');
    c.fillStyle = g; c.fillRect(0, desde, w, h - desde);
  }

  function dibujarTecto(c, w, h, t, dt, tipo, E) {
    iniciarRotulos();
    E.t += dt;
    c.clearRect(0, 0, w, h);
    const tam = Math.max(10, Math.min(13, w / 60));
    if (tipo === 'divergente') {
      const xc = w / 2, ys = h * 0.2, y0 = h * 0.4, R = h * 0.09;
      const fondo = (x) => y0 - R * Math.exp(-(((x - xc) / (0.13 * w)) ** 2));
      const grosor = (x) => h * 0.03 + h * 0.16 * Math.min(1, Math.abs(x - xc) / (0.45 * w)) ** 0.5;
      cielo(c, w, h, ys);
      c.fillStyle = '#0e4a75'; c.fillRect(0, ys, w, y0);
      manto(c, w, h, y0 - R);
      // Penacho de magma bajo la dorsal
      const gm = c.createRadialGradient(xc, h, 10, xc, y0, h * 0.6);
      gm.addColorStop(0, 'rgba(251,146,60,0.9)'); gm.addColorStop(1, 'rgba(251,146,60,0)');
      c.fillStyle = gm; c.beginPath(); c.moveTo(xc - w * 0.18, h); c.quadraticCurveTo(xc, y0 - R * 0.2, xc + w * 0.18, h); c.fill();
      // Litosfera con bandas magnéticas que se alejan de la dorsal
      const v = w * 0.025;                         // px/s de expansión (esquema)
      E.avance += v * dt;
      const ancho = w * 0.045, bandaAlto = h * 0.035;
      for (let x = 0; x <= w; x += 2) {
        const d = Math.abs(x - xc), yt = fondo(x);
        const k = Math.floor((d - E.avance) / ancho);
        c.fillStyle = '#3f3f46'; c.fillRect(x, yt, 2, grosor(x));
        c.fillStyle = (k & 1) ? '#1e3a8a' : '#fca5a5'; c.fillRect(x, yt, 2, bandaAlto);
      }
      // Partículas de convección: suben por el centro y se reparten
      for (let i = 0; i < 26; i++) {
        const u = ((E.t * 0.12 + i / 26) % 1), lado = i % 2 ? 1 : -1;
        let x, y;
        if (u < 0.5) { x = xc + lado * 6 * Math.sin(i); y = h - (u / 0.5) * (h - y0 - h * 0.05); } else { x = xc + lado * ((u - 0.5) / 0.5) * w * 0.48; y = y0 + h * 0.05 + grosor(x) * 0.5; }
        c.fillStyle = 'rgba(254,215,170,0.85)'; c.beginPath(); c.arc(x, y, 2.2, 0, 2 * Math.PI); c.fill();
      }
      if (E.t > E.prox) { E.prox = E.t + 0.5 + E.rnd(); E.sismos.push({ x: xc + (E.rnd() - 0.5) * w * 0.08, y: fondo(xc) + 4 + E.rnd() * h * 0.03, r: 16, vida: 1, dur: 1, color: COL.sup }); }
      dibujarSismos(c, E, dt);
      flecha(c, xc - w * 0.12, ys + (y0 - ys) * 0.45, xc - w * 0.3, ys + (y0 - ys) * 0.45);
      flecha(c, xc + w * 0.12, ys + (y0 - ys) * 0.45, xc + w * 0.3, ys + (y0 - ys) * 0.45);
      rotulo(c, 'Dorsal oceánica', xc, fondo(xc) - 14, { tam });
      rotulo(c, 'Océano', w * 0.1, ys + 14, { tam, color: '#bae6fd' });
      rotulo(c, 'Bandas magnéticas simétricas (rosa = normal, azul = inversa)', xc, y0 + grosor(xc + w * 0.4) + 16, { tam: tam - 1, color: '#fde68a' });
      rotulo(c, 'Litosfera oceánica: se engrosa al enfriarse', w * 0.2, y0 + h * 0.12, { tam: tam - 1 });
      rotulo(c, 'Astenosfera (asciende y se funde parcialmente)', xc, h - 16, { tam: tam - 1, color: '#fed7aa' });
    } else if (tipo === 'subduccion') {
      const ys = h * 0.2, y0 = h * 0.34, xt = w * 0.36, th = (28 * Math.PI) / 180;
      const kmPx = (h - y0 - 6) / 210;
      const P0 = [0, y0], P1 = [xt, y0 + h * 0.03];
      const largoInc = (h - P1[1]) / Math.sin(th) + 40;
      const P2 = [P1[0] + largoInc * Math.cos(th), P1[1] + largoInc * Math.sin(th)];
      const grosorO = h * 0.075;
      cielo(c, w, h, ys);
      manto(c, w, h, y0);
      // Agua (hasta la costa)
      c.fillStyle = '#0e4a75'; c.fillRect(0, ys, xt + w * 0.07, y0 - ys + h * 0.03);
      // Placa continental con cordillera y volcán
      const prof2y = (km) => y0 + km * kmPx;
      const xSlab = (km) => P1[0] + (prof2y(km) - P1[1]) / Math.tan(th);   // x donde la placa alcanza esa profundidad
      const xv = xSlab(110);
      const sup = (x) => {
        const base = ys - h * 0.01 - Math.min(1, (x - xt) / (w * 0.08)) * h * 0.02;
        const cord = h * 0.1 * Math.exp(-(((x - xv) / (w * 0.11)) ** 2));
        return base - cord;
      };
      c.beginPath(); c.moveTo(xt, y0);
      for (let x = xt; x <= w; x += 4) c.lineTo(x, sup(x));
      c.lineTo(w, y0 + h * 0.2); c.lineTo(xt + w * 0.1, y0 + h * 0.2); c.closePath();
      const gc = c.createLinearGradient(0, ys, 0, y0 + h * 0.2);
      gc.addColorStop(0, '#a16207'); gc.addColorStop(1, '#713f12');
      c.fillStyle = gc; c.fill();
      // Volcán
      const yv = sup(xv);
      c.fillStyle = '#57534e'; c.beginPath(); c.moveTo(xv - w * 0.04, yv + h * 0.03); c.lineTo(xv - 5, yv - h * 0.05); c.lineTo(xv + 5, yv - h * 0.05); c.lineTo(xv + w * 0.04, yv + h * 0.03); c.closePath(); c.fill();
      for (let i = 0; i < 4; i++) {
        const u = (E.t * 0.35 + i / 4) % 1;
        c.fillStyle = `rgba(203,213,225,${0.5 * (1 - u)})`;
        c.beginPath(); c.arc(xv + u * 18, yv - h * 0.05 - u * h * 0.12, 4 + u * 10, 0, 2 * Math.PI); c.fill();
      }
      // Placa oceánica que se hunde
      const nx = -Math.sin(th), ny = Math.cos(th);
      c.beginPath(); c.moveTo(P0[0], P0[1]); c.lineTo(P1[0], P1[1]); c.lineTo(P2[0], P2[1]);
      c.lineTo(P2[0] + nx * grosorO, P2[1] + ny * grosorO); c.lineTo(P1[0] + nx * grosorO * 0.5, P1[1] + grosorO); c.lineTo(P0[0], P0[1] + grosorO); c.closePath();
      const go = c.createLinearGradient(0, y0, 0, h);
      go.addColorStop(0, '#334155'); go.addColorStop(1, '#1e293b');
      c.fillStyle = go; c.fill();
      c.strokeStyle = 'rgba(148,163,184,0.6)'; c.lineWidth = 1.5; c.stroke();
      // Marcas que viajan con la placa
      const L1 = P1[0] - P0[0], Ltot = L1 + largoInc;
      const pathPt = (s) => (s < L1 ? [P0[0] + s, P0[1] + (P1[1] - P0[1]) * (s / L1)] : [P1[0] + (s - L1) * Math.cos(th), P1[1] + (s - L1) * Math.sin(th)]);
      const vel = w * 0.03;
      for (let s = (E.t * vel) % 40; s < Ltot; s += 40) {
        const [x, y] = pathPt(s);
        if (y > h) break;
        c.fillStyle = 'rgba(226,232,240,0.55)'; c.beginPath(); c.arc(x + (s < L1 ? 0 : nx * grosorO * 0.5), y + (s < L1 ? grosorO * 0.5 : ny * grosorO * 0.5), 2, 0, 2 * Math.PI); c.fill();
      }
      // Magma que asciende desde la placa (≈110 km) hasta el volcán
      for (let i = 0; i < 7; i++) {
        const u = (E.t * 0.25 + i / 7) % 1;
        c.fillStyle = `rgba(251,146,60,${0.9 - u * 0.5})`;
        c.beginPath(); c.arc(xv + Math.sin(i * 2 + E.t) * 4, prof2y(110) - u * (prof2y(110) - yv), 3, 0, 2 * Math.PI); c.fill();
      }
      // Sismos: interfaz y zona de Wadati-Benioff
      if (E.t > E.prox) {
        E.prox = E.t + 0.25 + E.rnd() * 0.45;
        const km = E.rnd() < 0.2 ? E.rnd() * 25 : 10 + E.rnd() * 190;
        const x = xSlab(km), y = prof2y(km) + 4;
        if (x > xt - 10) E.sismos.push({ x, y, r: 10 + E.rnd() * 18, vida: 1.2, dur: 1.2, color: km < 70 ? COL.sup : COL.int });
      }
      dibujarSismos(c, E, dt);
      // Escala de profundidad
      c.strokeStyle = 'rgba(226,232,240,0.5)'; c.lineWidth = 1;
      for (let km = 0; km <= 200; km += 50) {
        const y = prof2y(km);
        c.beginPath(); c.moveTo(w - 8, y); c.lineTo(w - 2, y); c.stroke();
        rotulo(c, `${km} km`, w - 11, y, { alin: 'right', tam: 10, peso: 500, color: '#cbd5e1' });
      }
      // Eje Cafetero / Cartago (aprox.)
      const xk = xSlab(130);
      c.setLineDash([4, 4]); c.strokeStyle = 'rgba(45,212,191,0.8)';
      c.beginPath(); c.moveTo(xk, sup(xk) - 18); c.lineTo(xk, prof2y(130)); c.stroke(); c.setLineDash([]);
      rotulo(c, '📍 Eje Cafetero (aprox.)', xk, sup(xk) - 28, { tam, color: '#5eead4', forzar: true });
      rotulo(c, 'Nazca a ~100–150 km', xk + 6, prof2y(130) - 12, { tam: tam - 1, alin: 'left', color: '#5eead4', forzar: true });
      flecha(c, w * 0.06, ys + (y0 - ys) * 0.55, w * 0.2, ys + (y0 - ys) * 0.55);
      rotulo(c, 'Placa de Nazca (oceánica)', w * 0.15, y0 + grosorO * 0.5, { tam });
      rotulo(c, 'Fosa', xt, ys + 10, { tam, color: '#bae6fd' });
      rotulo(c, 'Placa Sudamericana (continental)', Math.min(w * 0.82, xv + w * 0.22), ys + h * 0.12, { tam });
      rotulo(c, 'Arco volcánico', xv, yv - h * 0.1, { tam: tam - 1, color: '#fed7aa' });
      rotulo(c, 'Zona de Wadati-Benioff', xSlab(170) - 60, prof2y(170), { tam: tam - 1, color: '#ddd6fe' });
    } else if (tipo === 'colision') {
      const ys = h * 0.3, y0 = h * 0.42, grosorC = h * 0.17, ciclo = 14;
      const u = (E.t % ciclo) / ciclo;
      const cierre = suave(u / 0.35), alza = suave((u - 0.35) / 0.55);
      const xc = w / 2, hueco = (1 - cierre) * w * 0.22;
      cielo(c, w, h, y0);
      manto(c, w, h, y0);
      c.fillStyle = '#0e4a75'; c.fillRect(xc - hueco / 2 - 10, ys, hueco + 20, y0 - ys + 10);
      const altoM = h * 0.24 * alza, raiz = altoM * 1.6;
      const perfil = (x) => altoM * Math.exp(-(((x - xc) / (w * 0.14)) ** 2));
      const grad = c.createLinearGradient(0, ys - altoM, 0, y0 + grosorC + raiz);
      grad.addColorStop(0, '#d6d3d1'); grad.addColorStop(0.25, '#a16207'); grad.addColorStop(1, '#713f12');
      for (const lado of [-1, 1]) {
        c.beginPath();
        const xIni = lado < 0 ? 0 : xc + hueco / 2, xFin = lado < 0 ? xc - hueco / 2 : w;
        c.moveTo(xIni, ys - perfil(xIni));
        for (let x = xIni; x <= xFin; x += 3) c.lineTo(x, ys - perfil(x));
        for (let x = xFin; x >= xIni; x -= 3) c.lineTo(x, ys + grosorC + perfil(x) * 1.6);
        c.closePath(); c.fillStyle = grad; c.fill();
        // Estratos plegados
        c.strokeStyle = 'rgba(254,243,199,0.35)'; c.lineWidth = 1.2;
        for (let k = 1; k <= 4; k++) {
          c.beginPath();
          for (let x = xIni; x <= xFin; x += 4) {
            const a = perfil(x), yy = ys - a + ((grosorC + 2.6 * a) * k) / 5 + Math.sin(x / 9) * alza * 5 * (a / (altoM || 1));
            x === xIni ? c.moveTo(x, yy) : c.lineTo(x, yy);
          }
          c.stroke();
        }
      }
      if (alza > 0.05 && E.t > E.prox) { E.prox = E.t + 0.3 + E.rnd() * 0.5; E.sismos.push({ x: xc + (E.rnd() - 0.5) * w * 0.3, y: ys + E.rnd() * (grosorC + raiz * 0.6), r: 14, vida: 1, dur: 1, color: E.rnd() < 0.8 ? COL.sup : COL.int }); }
      dibujarSismos(c, E, dt);
      flecha(c, w * 0.05, ys - h * 0.12, w * 0.2, ys - h * 0.12);
      flecha(c, w * 0.95, ys - h * 0.12, w * 0.8, ys - h * 0.12);
      rotulo(c, 'Continente A', w * 0.15, ys + grosorC / 2, { tam });
      rotulo(c, 'Continente B', w * 0.85, ys + grosorC / 2, { tam });
      if (alza > 0.3) { rotulo(c, 'Cordillera', xc, ys - altoM - 12, { tam, color: '#fef3c7' }); rotulo(c, 'Raíz cortical (isostasia)', xc, ys + grosorC + raiz * 0.8, { tam: tam - 1, color: '#fed7aa' }); }
      else if (hueco > 8) rotulo(c, 'El océano se cierra', xc, ys - 14, { tam: tam - 1, color: '#bae6fd' });
    } else {
      // Transformante, vista en planta: rebote elástico
      const yf = h / 2, xc = w / 2, lam = h * 0.16, vel = w * 0.025, U_MAX = w * 0.07;
      c.fillStyle = '#1f3b2d'; c.fillRect(0, 0, w, yf);
      c.fillStyle = '#3b2f1f'; c.fillRect(0, yf, w, h - yf);
      // Textura que se mueve con cada bloque (campo lejano)
      E.avance += vel * dt;
      for (let i = 0; i < 40; i++) {
        const fila = (i * 37) % 100 / 100, col = ((i * 53) % 100) / 100;
        const arriba = i % 2 === 0;
        const y = arriba ? fila * (yf - 20) + 10 : yf + 10 + fila * (h - yf - 20);
        const x = (((col * w + (arriba ? 1 : -1) * E.avance / 2) % w) + w) % w;
        c.fillStyle = arriba ? 'rgba(134,239,172,0.5)' : 'rgba(253,230,138,0.45)';
        c.beginPath(); c.arc(x, y, 3, 0, 2 * Math.PI); c.fill();
      }
      // Carga elástica y ruptura
      E.carga += vel * dt;
      if (E.carga >= U_MAX) {
        E.offset += E.carga; E.carga = 0;
        E.sismos.push({ x: xc, y: yf, r: 70, vida: 1.6, dur: 1.6, color: '#f87171' });
        E.destello = 1.6;
        if (E.offset > w * 0.32) E.offset = 0;
      }
      c.strokeStyle = 'rgba(248,250,252,0.9)'; c.lineWidth = 2;
      c.setLineDash([6, 5]); c.beginPath(); c.moveTo(0, yf); c.lineTo(w, yf); c.stroke(); c.setLineDash([]);
      // Cerca / carretera que cruza la falla
      c.strokeStyle = '#facc15'; c.lineWidth = 4; c.beginPath();
      for (let y = 0; y <= yf; y += 3) { const x = xc + E.offset / 2 + (E.carga / 2) * (1 - Math.exp(-(yf - y) / lam)); y === 0 ? c.moveTo(x, y) : c.lineTo(x, y); }
      c.stroke(); c.beginPath();
      for (let y = yf; y <= h; y += 3) { const x = xc - E.offset / 2 - (E.carga / 2) * (1 - Math.exp(-(y - yf) / lam)); y === yf ? c.moveTo(x, y) : c.lineTo(x, y); }
      c.stroke();
      dibujarSismos(c, E, dt);
      flecha(c, w * 0.1, yf * 0.35, w * 0.3, yf * 0.35);
      flecha(c, w * 0.9, yf + (h - yf) * 0.65, w * 0.7, yf + (h - yf) * 0.65);
      rotulo(c, 'Placa A', w * 0.2, yf * 0.2, { tam });
      rotulo(c, 'Placa B', w * 0.8, yf + (h - yf) * 0.82, { tam });
      rotulo(c, 'Falla (vista desde arriba)', w * 0.82, yf - 12, { tam: tam - 1 });
      rotulo(c, `Deformación acumulada: ${fmt((100 * E.carga) / U_MAX, 0)} %`, w * 0.2, h - 14, { tam: tam - 1, color: '#fde68a' });
      if (E.destello > 0) { E.destello -= dt; rotulo(c, '¡Sismo! La falla se desbloquea (rebote elástico)', xc, yf - 30, { tam: tam + 1, color: '#fecaca', peso: 800 }); }
    }
  }

  /** Mapa esquemático regional con epicentros reales. */
  function dibujarColombia(c, w, h, S) {
    iniciarRotulos();
    const lon0 = -84, lon1 = -66, lat0 = -5, lat1 = 14;
    const escala = Math.min(w / (lon1 - lon0), h / (lat1 - lat0));
    const ox = (w - escala * (lon1 - lon0)) / 2, oy = (h - escala * (lat1 - lat0)) / 2;
    const X = (lon) => ox + (lon - lon0) * escala, Y = (lat) => oy + (lat1 - lat) * escala;
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0b2f4a'); g.addColorStop(1, '#0a2236');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // Regiones de placa (tintes)
    c.fillStyle = 'rgba(56,189,248,0.10)'; c.fillRect(X(lon0), Y(7.5), X(-78.8) - X(lon0), Y(lat0) - Y(7.5));
    c.fillStyle = 'rgba(167,139,250,0.12)'; c.fillRect(X(-84), Y(lat1), X(-66) - X(-84), Y(11.5) - Y(lat1));
    // Silueta de Colombia
    c.beginPath(); COLOMBIA.forEach(([lo, la], i) => (i ? c.lineTo(X(lo), Y(la)) : c.moveTo(X(lo), Y(la)))); c.closePath();
    c.fillStyle = 'rgba(161,98,7,0.35)'; c.fill(); c.strokeStyle = 'rgba(254,215,170,0.7)'; c.lineWidth = 1.3; c.stroke();
    // Bloque Panamá-Chocó
    c.beginPath(); [[-80.5, 9.2], [-77.4, 9.4], [-76.6, 8.0], [-77.0, 6.8], [-78.2, 6.4], [-80.5, 7.0]].forEach(([lo, la], i) => (i ? c.lineTo(X(lo), Y(la)) : c.moveTo(X(lo), Y(la)))); c.closePath();
    c.fillStyle = 'rgba(52,211,153,0.18)'; c.fill(); c.setLineDash([5, 4]); c.strokeStyle = 'rgba(52,211,153,0.8)'; c.stroke(); c.setLineDash([]);
    // Fosas con dientes hacia la placa que queda encima
    const fosa = (pts, lado, color) => {
      c.strokeStyle = color; c.fillStyle = color; c.lineWidth = 2.2;
      c.beginPath(); pts.forEach(([lo, la], i) => (i ? c.lineTo(X(lo), Y(la)) : c.moveTo(X(lo), Y(la)))); c.stroke();
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]];
        for (let u = 0.25; u < 1; u += 0.5) {
          const x = X(a[0] + (b[0] - a[0]) * u), y = Y(a[1] + (b[1] - a[1]) * u);
          const dx = X(b[0]) - X(a[0]), dy = Y(b[1]) - Y(a[1]), L = Math.hypot(dx, dy) || 1;
          const nx = (-dy / L) * lado, ny = (dx / L) * lado;
          c.beginPath(); c.moveTo(x - (dx / L) * 4, y - (dy / L) * 4); c.lineTo(x + (dx / L) * 4, y + (dy / L) * 4); c.lineTo(x + nx * 7, y + ny * 7); c.closePath(); c.fill();
        }
      }
    };
    fosa([[-81.2, -3.5], [-80.6, -1], [-79.8, 1], [-79.0, 3], [-78.6, 5], [-78.3, 6.4]], -1, '#38bdf8');
    fosa([[-77.6, 10.2], [-76, 11.6], [-73.5, 12.7], [-70.5, 13.2]], -1, '#a78bfa');
    // Círculo de 200 km alrededor de Cartago
    c.strokeStyle = 'rgba(45,212,191,0.5)'; c.setLineDash([3, 4]); c.beginPath();
    for (let a = 0; a <= 360; a += 6) {
      const r = (a * Math.PI) / 180, la = CARTAGO[1] + (200 / 111.2) * Math.sin(r), lo = CARTAGO[0] + ((200 / 111.2) * Math.cos(r)) / Math.cos((CARTAGO[1] * Math.PI) / 180);
      a ? c.lineTo(X(lo), Y(la)) : c.moveTo(X(lo), Y(la));
    }
    c.stroke(); c.setLineDash([]);
    // Epicentros reales (más grandes al fondo)
    S.slice().sort((a, b) => b.mag - a.mag).forEach((s) => {
      c.globalAlpha = 0.75;
      c.fillStyle = COL[s.clase];
      c.beginPath(); c.arc(X(s.lon), Y(s.lat), Math.max(1.5, (s.mag - 3.5) * 2.2), 0, 2 * Math.PI); c.fill();
    });
    c.globalAlpha = 1;
    // Volcanes
    VOLCANES.forEach(([n, lo, la]) => {
      c.fillStyle = '#ef4444'; c.beginPath(); c.moveTo(X(lo), Y(la) - 6); c.lineTo(X(lo) - 5, Y(la) + 4); c.lineTo(X(lo) + 5, Y(la) + 4); c.closePath(); c.fill();
      if (w > 480 && n === 'Nevado del Ruiz') rotulo(c, n, X(lo) + 8, Y(la) - 6, { alin: 'left', tam: 10, color: '#fecaca' });
    });
    // Cartago
    rotulo(c, '★', X(CARTAGO[0]), Y(CARTAGO[1]), { tam: 18, color: '#2dd4bf', peso: 800, forzar: true });
    rotulo(c, 'Cartago', X(CARTAGO[0]) - 10, Y(CARTAGO[1]) + 14, { alin: 'right', tam: 11, color: '#99f6e4', forzar: true });
    // Rótulos y flechas
    const t = Math.max(10, Math.min(13, w / 45));
    rotulo(c, 'PLACA DE NAZCA', X(-81.6), Y(3.2), { tam: t, peso: 800, color: '#7dd3fc', forzar: true });
    flecha(c, X(-83.2), Y(1.2), X(-80.6), Y(1.4), '#7dd3fc', 3, 10);
    rotulo(c, '≈ 5–6 cm/año (GPS, aprox.)', X(-81.9), Y(0.2), { tam: t - 2, color: '#bae6fd' });
    rotulo(c, 'PLACA DEL CARIBE', X(-76.5), Y(13.3), { tam: t, peso: 800, color: '#ddd6fe', forzar: true });
    flecha(c, X(-78.5), Y(12.9), X(-77.6), Y(12.2), '#ddd6fe', 2.5, 9);
    rotulo(c, 'PLACA SUDAMERICANA', X(-70.5), Y(3), { tam: t, peso: 800, color: '#fed7aa', forzar: true });
    rotulo(c, 'Bloque', X(-79.3), Y(8.4), { tam: t - 2, color: '#a7f3d0', peso: 700 });
    rotulo(c, 'Panamá-Chocó', X(-79.3), Y(7.7), { tam: t - 2, color: '#a7f3d0', peso: 700 });
    rotulo(c, 'Fosa de Colombia', X(-80.4), Y(5.3), { tam: t - 3, color: '#7dd3fc' });
    // Leyenda
    const lx = X(-71.5), ly = Y(-2.4);
    [['sup', 'Superficial < 70 km'], ['int', 'Intermedio 70–300 km']].forEach(([k, n], i) => {
      c.fillStyle = COL[k]; c.beginPath(); c.arc(lx, ly + i * 15, 4, 0, 2 * Math.PI); c.fill();
      rotulo(c, n, lx + 8, ly + i * 15, { alin: 'left', tam: 10, peso: 500 });
    });
    rotulo(c, '▲ volcán  ┅ 200 km', lx - 4, ly + 30, { alin: 'left', tam: 10, peso: 500, color: '#fecaca' });
  }

  /* ---------------------------------------------------------------- 4.4 Tipos de sismos */
  const secSismos = {
    id: 'sismos', titulo: 'Tipos de sismos', icono: '📈',
    html(est) {
      const R = est.R, S = est.S;
      const cerca = S.filter((s) => s.dist <= 50);
      const cercaInt = cerca.filter((s) => s.clase === 'int');
      const eInt = estad(cercaInt.map((s) => s.prof));
      const fuertes = S.filter((s) => s.mag >= 6).sort((a, b) => b.tiempo - a.tiempo);
      const pct = (k) => (R ? fmt((100 * R.clases[k]) / R.n, 0) : '—');
      return `${cabeza(4, '📈', 'Tipos de sismos y lo que dicen los datos', `Con el catálogo real del USGS (${R ? R.n : '—'} sismos M ≥ 4 a menos de 200 km de Cartago) se ve la huella de la subducción: la mitad de los sismos ocurre a más de 70 km de profundidad.`)}
      <div class="ci-tres">
        <article class="ci-teoria"><h5>Por su origen</h5>
          <ul class="ci-lista-ico">
            <li><b>🧱 Tectónicos</b> — ruptura súbita de una falla por el movimiento de las placas. Son la gran mayoría y los más grandes.</li>
            <li><b>🌋 Volcánicos</b> — por movimiento de magma y gases; suelen ser pequeños y muy locales (los vigila el Servicio Geológico Colombiano en el Ruiz y el Machín).</li>
            <li><b>🕳️ De colapso</b> — hundimiento de cavidades (cavernas, minas); de energía baja.</li>
            <li><b>🏗️ Inducidos</b> — causados por actividades humanas: llenado de embalses, inyección de fluidos, minería.</li>
          </ul></article>
        <article class="ci-teoria"><h5>Por su profundidad (foco o hipocentro)</h5>
          <ul class="ci-lista-ico">
            <li><b style="color:${COL.sup}">● Superficiales</b> &lt; 70 km — en la corteza; a igual magnitud, los que más sacuden. Aquí: <b>${R ? R.clases.sup : '—'}</b> (${pct('sup')} %).</li>
            <li><b style="color:${COL.int}">● Intermedios</b> 70–300 km — dentro de la placa que se hunde. Aquí: <b>${R ? R.clases.int : '—'}</b> (${pct('int')} %).</li>
            <li><b style="color:${COL.pro}">● Profundos</b> &gt; 300 km — en placas muy hundidas. Aquí: <b>${R ? R.clases.pro : '—'}</b>.</li>
          </ul>
          <p class="ci-nota">El epicentro es el punto de la superficie justo encima del foco.</p></article>
        <article class="ci-teoria ci-destacado"><h5>¿Por qué tiemblan «profundo» bajo Cartago?</h5>
          <p>La placa de Nazca se hunde hacia el oriente bajo Sudamérica. Al llegar bajo el Eje Cafetero ya está a unos 100–150 km y sigue rompiéndose por dentro: por eso hay <b>sismos intermedios</b>, que se sienten en un área amplia pero, a igual magnitud, sacuden menos que uno superficial cercano.</p>
          <p>En el catálogo, a menos de 50 km de Cartago hay <b>${cerca.length}</b> sismos; <b>${cercaInt.length}</b> son intermedios, con focos entre <b>${eInt ? fmt(eInt.min, 0) : '—'}</b> y <b>${eInt ? fmt(eInt.max, 0) : '—'} km</b> (media ${eInt ? fmt(eInt.media, 0) : '—'} km).</p>
          <p class="ci-nota">Interpretación simplificada; la geometría exacta de la placa bajo Colombia sigue en estudio. Los sismos superficiales de fallas de la corteza (como el de Armenia en 1999) son otra amenaza distinta y muy importante.</p></article>
      </div>
      <div class="ci-rejilla-graf">
        <figure class="ci-fig"><figcaption>Histograma de profundidades (intervalos de 10 km) ${etq('obs', 'USGS')}</figcaption>${caja('ci-g-hprof', 230, 'Histograma de profundidades de los focos')}</figure>
        <figure class="ci-fig"><figcaption>Magnitud contra profundidad ${etq('obs', 'USGS')}</figcaption>${caja('ci-g-magprof', 230, 'Dispersión de magnitud contra profundidad')}</figure>
        <figure class="ci-fig"><figcaption>Sismos por año (apilado por profundidad) ${etq('obs', 'USGS')}</figcaption>${caja('ci-g-anio', 230, 'Número de sismos por año')}</figure>
        <figure class="ci-fig"><figcaption>Perfil oeste–este: longitud contra profundidad — la placa que se hunde ${etq('obs', 'USGS')}</figcaption>${caja('ci-g-perfil', 230, 'Perfil de longitud contra profundidad de los focos')}</figure>
      </div>
      <p class="ci-nota">Lectura del perfil: hacia el oriente (derecha) los focos son cada vez más profundos, una franja inclinada (zona de Wadati-Benioff). La línea punteada marca la longitud de Cartago.</p>
      <h4 class="ci-sub">⏱️ Ondas P y S: ¿a qué distancia ocurrió el sismo?</h4>
      <div class="ci-dos">
        <figure class="ci-fig ci-col"><figcaption>Tiempos de viaje de las ondas P y S ${etq('esq', 'velocidades constantes')}</figcaption><div class="ci-plano ci-p-ps" role="img" aria-label="Tiempo de llegada de las ondas P y S contra distancia"></div></figure>
        <div class="ci-col ci-calc">
          <div class="ci-formula">$$t_P = \\frac{d}{V_P}, \\qquad t_S = \\frac{d}{V_S}$$</div>
          <div class="ci-formula">$$d = \\Delta t\\,\\frac{V_P\\,V_S}{V_P - V_S}$$</div>
          <label class="ci-desl">Diferencia S − P, \\(\\Delta t\\): <output class="ci-o-dt">15</output> s
            <input type="range" class="ci-in-dt" min="1" max="40" step="0.5" value="15" aria-label="Diferencia de llegada entre ondas S y P en segundos"></label>
          <label class="ci-desl">\\(V_P\\): <output class="ci-o-vp">6,0</output> km/s
            <input type="range" class="ci-in-vp" min="5" max="8" step="0.1" value="6" aria-label="Velocidad de la onda P"></label>
          <label class="ci-desl">\\(V_S\\): <output class="ci-o-vs">3,5</output> km/s
            <input type="range" class="ci-in-vs" min="2.8" max="4.6" step="0.1" value="3.5" aria-label="Velocidad de la onda S"></label>
          <div class="ci-calc-res"><b class="ci-dist ci-d-ps">—</b><ul class="ci-calc-eq ci-ps-det"></ul></div>
          <p class="ci-nota">Supuestos: medio homogéneo con velocidades típicas de la corteza (\\(V_P \\approx 6\\ \\mathrm{km/s}\\), \\(V_S \\approx 3{,}5\\ \\mathrm{km/s}\\)); \\(d\\) es la distancia al <b>foco</b> (hipocentral), no al epicentro. Con tres estaciones se ubica el sismo por triangulación.</p>
        </div>
      </div>
      <h4 class="ci-sub">Sismos de magnitud ≥ 6 del catálogo</h4>
      <div class="ci-tabla-envoltura"><table class="ci-tabla">
        <thead><tr><th>Fecha</th><th>M</th><th>Escala</th><th>Prof. (km)</th><th>Tipo</th><th>Dist. a Cartago</th><th>Lugar (USGS)</th></tr></thead>
        <tbody>${fuertes.map((s) => `<tr><td>${fecha(s.tiempo)}</td><td><b>${fmt(s.mag, 1)}</b></td><td>${esc(s.tipoMag)}</td><td>${fmt(s.prof, 0)}</td><td><span class="ci-punto" style="background:${COL[s.clase]}"></span>${s.clase === 'sup' ? 'superficial' : 'intermedio'}</td><td>${fmt(s.dist, 0)} km</td><td>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${lugarEs(s.lugar)}</a>` : lugarEs(s.lugar)}</td></tr>`).join('')}</tbody>
      </table></div>
      <p class="ci-tabla-fuente">Fuente: USGS Earthquake Catalog (ComCat); distancias y clases calculadas en este cuaderno. Enlaces a la ficha de cada evento.</p>
      <div class="ci-aviso">⚠️ <b>Cuidado al leer el catálogo.</b> ${R ? R.fijas : '—'} sismos tienen profundidad de 10 o 33 km: son valores <i>fijados por defecto</i> cuando la profundidad no se pudo resolver (picos artificiales en el histograma). Las magnitudes mezclan escalas: ${R ? Object.entries(R.tipos).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(k)} (${n})`).join(', ') : '—'}; la escala mb se satura en sismos grandes. Antes de unos 1990–2000 la red detectaba menos sismos pequeños.</div>
      ${sabias(`Cada unidad de magnitud equivale a unas \\(10^{1{,}5} \\approx 32\\) veces más energía: un sismo M 7,4 libera unas 1 000 veces la energía de uno M 5,4.`)}
      ${discutir(['¿Por qué un sismo intermedio de M 6 puede causar menos daño en Cartago que uno superficial de M 6 a la misma distancia epicentral?', 'En el perfil oeste–este, estime la inclinación de la placa: ¿cuántos km baja por cada km que avanza hacia el oriente?', '¿Qué ocurre en la gráfica de sismos por año en 2026 y por qué? (pista: réplicas)'])}`;
    },
    conectar(raiz, ctx, est) {
      conectarOndas(raiz, ctx, est);
      const S = est.S, R = est.R;
      if (!R) return;
      // Histograma de profundidades
      const bins = []; for (let p = 0; p < 210; p += 10) bins.push(p);
      const cuenta = bins.map((p) => S.filter((s) => s.prof >= p && s.prof < p + 10).length);
      ctx.grafica(raiz.querySelector('.ci-g-hprof'), {
        type: 'bar',
        data: { labels: bins.map((p) => `${p}–${p + 10}`), datasets: [{ label: 'Sismos', data: cuenta, backgroundColor: bins.map((p) => (p < 70 ? COL.sup : COL.int)), borderRadius: 3 }] },
        options: { plugins: { legend: { display: false } }, scales: { x: { title: { display: true, text: 'Profundidad del foco (km)' }, ticks: { maxRotation: 60, font: { size: 9 } } }, y: { beginAtZero: true, title: { display: true, text: 'Número de sismos' } } } },
      });
      // Magnitud vs profundidad
      const punto = (s) => ({ x: s.prof, y: s.mag, s });
      const tip = { callbacks: { label: (it) => { const s = it.raw.s; return `M ${fmt(s.mag, 1)} · ${fmt(s.prof, 0)} km · ${new Date(s.tiempo).getUTCFullYear()} · ${s.lugar}`; } } };
      ctx.grafica(raiz.querySelector('.ci-g-magprof'), {
        type: 'scatter',
        data: { datasets: [
          { label: 'Superficiales', data: S.filter((s) => s.clase === 'sup').map(punto), backgroundColor: `${COL.sup}aa`, pointRadius: 3 },
          { label: 'Intermedios', data: S.filter((s) => s.clase === 'int').map(punto), backgroundColor: `${COL.int}aa`, pointRadius: 3 },
        ] },
        options: { plugins: { tooltip: tip }, scales: { x: { title: { display: true, text: 'Profundidad (km)' } }, y: { title: { display: true, text: 'Magnitud' } } } },
      });
      // Por año
      const anios = []; for (let a = new Date(R.t0).getUTCFullYear(); a <= new Date(R.t1).getUTCFullYear(); a++) anios.push(a);
      ctx.grafica(raiz.querySelector('.ci-g-anio'), {
        type: 'bar',
        data: { labels: anios, datasets: [
          { label: 'Superficiales', data: anios.map((a) => R.porAnio[a]?.sup || 0), backgroundColor: COL.sup, stack: 'p' },
          { label: 'Intermedios', data: anios.map((a) => R.porAnio[a]?.int || 0), backgroundColor: COL.int, stack: 'p' },
        ] },
        options: { scales: { x: { stacked: true, ticks: { maxTicksLimit: 12 } }, y: { stacked: true, beginAtZero: true, title: { display: true, text: 'Sismos por año' } } } },
      });
      // Perfil oeste-este
      const pPerfil = (s) => ({ x: s.lon, y: -s.prof, s });
      ctx.grafica(raiz.querySelector('.ci-g-perfil'), {
        type: 'scatter',
        data: { datasets: [
          { label: 'Superficiales', data: S.filter((s) => s.clase === 'sup').map(pPerfil), backgroundColor: `${COL.sup}aa`, pointRadius: (c) => Math.max(2, (c.raw?.s.mag - 3.5) * 2) },
          { label: 'Intermedios', data: S.filter((s) => s.clase === 'int').map(pPerfil), backgroundColor: `${COL.int}aa`, pointRadius: (c) => Math.max(2, (c.raw?.s.mag - 3.5) * 2) },
          { type: 'line', label: 'Longitud de Cartago', data: [{ x: CARTAGO[0], y: 0 }, { x: CARTAGO[0], y: -210 }], borderColor: COL.acento, borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5 },
        ] },
        options: { plugins: { tooltip: { callbacks: { label: (it) => (it.raw.s ? `M ${fmt(it.raw.s.mag, 1)} · ${fmt(it.raw.s.prof, 0)} km · ${it.raw.s.lugar}` : 'Cartago') } } }, scales: { x: { type: 'linear', title: { display: true, text: 'Longitud (°; más negativo = más al oeste)' } }, y: { max: 0, title: { display: true, text: 'Profundidad (km, negativa hacia abajo)' } } } },
      });
    },
  };

  /** Calculadora y plano de las ondas P y S (método S − P). */
  function conectarOndas(raiz, ctx, est) {
    const inDt = raiz.querySelector('.ci-in-dt'), inVp = raiz.querySelector('.ci-in-vp'), inVs = raiz.querySelector('.ci-in-vs');
    const cercaInt = est.S.filter((s) => s.dist <= 50 && s.clase === 'int');
    const profMedia = cercaInt.length ? cercaInt.reduce((a, s) => a + s.prof, 0) / cercaInt.length : null;
    let vis = null;
    const dib = (p, vp, vs, dt, d) => {
      p.limpiar();
      p.funcion((x) => x / vp, { dominio: [0, 320], color: '#38bdf8', grosor: 2.5, nombre: `Onda P (${fmt(vp, 1)} km/s)` });
      p.funcion((x) => x / vs, { dominio: [0, 320], color: '#f87171', grosor: 2.5, nombre: `Onda S (${fmt(vs, 1)} km/s)` });
      if (d <= 320) {
        p.segmento([d, d / vp], [d, d / vs], { color: '#fbbf24', grosor: 3, nombre: `Δt = ${fmt(dt, 1)} s` });
        p.punto([d, d / vp], { color: '#38bdf8', radio: 5 }); p.punto([d, d / vs], { color: '#f87171', radio: 5 });
        p.texto([d + 6, (d / vp + d / vs) / 2], `d ≈ ${fmt(d, 0)} km`, { color: '#fde68a' });
      }
    };
    const cfg = (vp, vs) => ({
      type: 'line',
      data: { labels: [0, 50, 100, 150, 200, 250, 300], datasets: [
        { label: 'Onda P', data: [0, 50, 100, 150, 200, 250, 300].map((x) => x / vp), borderColor: '#38bdf8', pointRadius: 0, borderWidth: 2.5 },
        { label: 'Onda S', data: [0, 50, 100, 150, 200, 250, 300].map((x) => x / vs), borderColor: '#f87171', pointRadius: 0, borderWidth: 2.5 },
      ] },
      options: { scales: { x: { title: { display: true, text: 'Distancia al foco (km)' } }, y: { title: { display: true, text: 'Tiempo de llegada (s)' } } } },
    });
    const act = () => {
      let vp = +inVp.value, vs = +inVs.value;
      const dt = +inDt.value;
      if (vs >= vp - 0.5) { vs = Math.round((vp - 0.5) * 10) / 10; inVs.value = String(vs); }
      const k = (vp * vs) / (vp - vs), d = dt * k;
      raiz.querySelector('.ci-o-dt').textContent = fmt(dt, 1);
      raiz.querySelector('.ci-o-vp').textContent = fmt(vp, 1);
      raiz.querySelector('.ci-o-vs').textContent = fmt(vs, 1);
      raiz.querySelector('.ci-d-ps').textContent = `d ≈ ${fmt(d, 0)} km`;
      raiz.querySelector('.ci-ps-det').innerHTML = `
        <li>Factor \\(V_PV_S/(V_P-V_S) = ${texNum(k, 2)}\\ \\mathrm{km/s}\\): cada segundo de diferencia ≈ ${fmt(k, 1)} km.</li>
        ${profMedia ? `<li>Bajo Cartago los sismos intermedios tienen foco a ~${fmt(profMedia, 0)} km (media del catálogo a &lt; 50 km): aun justo debajo, la S llega ≈ ${fmt(profMedia / k, 0)} s después de la P.</li>` : ''}
        <li>Esos segundos de ventaja de la onda P son la base de los sistemas de alerta temprana.</li>`;
      ctx.tex(raiz.querySelector('.ci-ps-det'));
      if (!vis) vis = planoOGrafica(raiz.querySelector('.ci-p-ps'), { alto: 290, etiqueta: 'Ondas P y S', opciones: { x: [0, 320], y: [0, 100], ejeX: 'Distancia al foco (km)', ejeY: 'Tiempo (s)', titulo: 'Curvas de tiempo de viaje' }, dibujar: (p) => dib(p, vp, vs, dt, d), chart: (cv) => ctx.grafica(cv, cfg(vp, vs)) });
      else if (vis.tipo === 'plano') { try { dib(vis.p, vp, vs, dt, d); } catch (e) { console.warn('Plano', e); } }
      else { vis.g.data = cfg(vp, vs).data; vis.g.update('none'); }
    };
    inDt.oninput = act; inVp.oninput = act; inVs.oninput = act; act();
  }

  /* ---------------------------------------------------------------- 4.5 Estadística sísmica */
  const secEstadistica = {
    id: 'estadistica', titulo: 'Estadística sísmica', icono: '📐',
    html() {
      return `${cabeza(5, '📐', 'Estadística sísmica: Gutenberg-Richter y Poisson', 'Los sismos pequeños son muchísimo más frecuentes que los grandes, con una regularidad sorprendente. Esa ley permite estimar tasas… con cautela.')}
      <div class="ci-tres">
        <article class="ci-teoria"><h5>Ley de Gutenberg-Richter (1944)</h5>
          <div class="ci-formula">$$\\log_{10} N(\\geq M) = a - b\\,M$$</div>
          <p>N(≥M) es el número de sismos con magnitud mayor o igual que M. <b>a</b> mide la productividad de la región en el periodo; <b>b</b>, la proporción entre pequeños y grandes. En regiones tectónicas suele estar cerca de 1: cada unidad de magnitud, unas 10 veces menos sismos.</p></article>
        <article class="ci-teoria"><h5>b por máxima verosimilitud (Aki, 1965)</h5>
          <div class="ci-formula">$$b = \\frac{\\log_{10} e}{\\bar{M} - \\left(M_c - \\frac{\\Delta M}{2}\\right)}$$</div>
          <p>\\(\\bar{M}\\) = media de las magnitudes \\(\\geq M_c\\); \\(\\Delta M = 0{,}1\\) (las magnitudes vienen redondeadas a décimas; la corrección \\(\\Delta M/2\\) es de Utsu). Error: \\(\\sigma_b \\approx b/\\sqrt{N}\\) (Aki) y \\(\\sigma_b = 2{,}30\\,b^2\\sqrt{\\sum (M_i-\\bar M)^2 / N(N-1)}\\) (Shi y Bolt, 1982).</p></article>
        <article class="ci-teoria"><h5>Magnitud de completitud \\(M_c\\)</h5>
          <p>Por debajo de \\(M_c\\) la red no detecta todos los sismos y la curva «se dobla». Se estima por <b>máxima curvatura</b>: la magnitud con más eventos en el histograma (Wiemer y Wyss, 2000), más <b>+0,2</b>, corrección habitual porque el método la subestima (Woessner y Wiemer, 2005).</p></article>
      </div>
      <div class="ci-segmentado ci-periodos" role="tablist" aria-label="Periodo del catálogo">
        ${PERIODOS.map((p, i) => `<button type="button" role="tab" data-periodo="${p.id}" class="${i === 0 ? 'activo' : ''}" aria-selected="${i === 0}">${p.nombre}</button>`).join('')}
      </div>
      <div class="ci-dos">
        <figure class="ci-fig ci-col"><figcaption>Frecuencia–magnitud (escala logarítmica) ${etq('obs', 'USGS')} ${etq('calc', 'ajuste')}</figcaption><div class="ci-plano ci-p-gr" role="img" aria-label="Gráfica de Gutenberg-Richter: número acumulado de sismos contra magnitud con la recta ajustada"></div></figure>
        <div class="ci-col">
          <div class="ci-resultados" aria-live="polite"></div>
          <p class="ci-nota ci-gr-nota"></p>
        </div>
      </div>
      <h4 class="ci-sub">🎲 ¿Qué tan probable es al menos un sismo de magnitud ≥ M en t años? (región de 200 km)</h4>
      <div class="ci-dos">
        <div class="ci-col ci-calc">
          <div class="ci-formula">$$\\lambda(M) = 10^{\\,a_{\\text{anual}} - b\\,M}$$</div><div class="ci-formula">$$P(\\geq 1) = 1 - e^{-\\lambda t}$$</div>
          <label class="ci-desl">Magnitud mínima M: <output class="ci-o-m">6,0</output>
            <input type="range" class="ci-in-m" min="4.7" max="7.5" step="0.1" value="6" aria-label="Magnitud mínima"></label>
          <label class="ci-desl">Ventana de tiempo t: <output class="ci-o-t">10</output> años
            <input type="range" class="ci-in-t" min="1" max="100" step="1" value="10" aria-label="Años"></label>
          <div class="ci-prob">
            <div class="ci-prob-barra"><span class="ci-prob-relleno"></span></div>
            <b class="ci-prob-num">—</b>
          </div>
          <ul class="ci-prob-det"></ul>
        </div>
        <div class="ci-col ci-sim">
          <div class="ci-sim-cab"><b>Catálogo sintético</b> ${etq('sim', 'Poisson + Gutenberg-Richter')}</div>
          <canvas class="ci-lz-mc" role="img" aria-label="Simulación de un catálogo sintético de sismos en la ventana de tiempo elegida"></canvas>
          <div class="ci-controles"><button type="button" class="btn ci-simular">🎲 Simular otra historia posible</button><span class="ci-sim-res" aria-live="polite"></span></div>
          <p class="ci-nota">Cada clic genera una historia posible con la tasa y el b ajustados: tiempos de espera exponenciales y magnitudes de Gutenberg-Richter. Compare cuántas veces aparece al menos un evento ≥ M.</p>
        </div>
      </div>
      <div class="ci-aviso ci-aviso-fuerte">⚠️ <b>Estimación estadística educativa, NO un pronóstico.</b> Nadie puede predecir la fecha, el lugar y la magnitud de un sismo. Supuestos y límites: (1) el catálogo M ≥ 4 del USGS es <b>incompleto en los primeros años</b>; (2) <b>no se han quitado las réplicas</b> (p. ej., la secuencia de 2026), y Poisson supone eventos independientes, lo que infla λ; (3) se mezclan escalas de magnitud (mb, Mw…); (4) la región de 200 km es amplia: la probabilidad es para toda ella, no para Cartago; (5) extrapolar b a magnitudes mayores que las observadas es incierto. Para la amenaza oficial, consulte el Servicio Geológico Colombiano y la norma NSR-10.</div>
      ${sabias(`Si b = 1, por cada sismo de M ≥ 6 se esperan unos 10 de M ≥ 5 y unos 100 de M ≥ 4. Esa regularidad aparece en casi todas las regiones sísmicas del planeta.`)}
      ${discutir(['¿Por qué cambia b al cambiar el periodo? ¿Qué pesa más: el tamaño de la muestra o la completitud?', 'Si b = 1, ¿cuántos sismos de M ≥ 4,7 «corresponden» a uno de M ≥ 6,7?', 'Compare λ del modelo con la tasa observada para M ≥ 6: ¿por qué pueden diferir?'])}`;
    },
    conectar(raiz, ctx, est) {
      let per = 'todo';
      const divGR = raiz.querySelector('.ci-p-gr');
      let vis = null;   // plano o gráfica de respaldo
      const inM = raiz.querySelector('.ci-in-m'), inT = raiz.querySelector('.ci-in-t');
      let semilla = 1, sint = [], animU = 0;
      const pintarGR = () => {
        const g = est.GR[per];
        const res = raiz.querySelector('.ci-resultados');
        if (!g) { res.innerHTML = '<p class="ci-nota">Datos insuficientes.</p>'; return; }
        res.innerHTML = `
          <div class="ci-res"><span>\\(M_c\\) (máx. curvatura + 0,2)</span><b>${fmt(g.mc, 1)}</b><small>moda del histograma: ${fmt(g.modo, 1)}</small></div>
          <div class="ci-res"><span>\\(N(\\geq M_c)\\)</span><b>${g.n}</b><small>de ${g.nTotal} sismos del periodo</small></div>
          <div class="ci-res"><span>Magnitud media \\(\\bar M\\)</span><b>${fmt(g.mMedia, 3)}</b><small>sismos \\(\\geq M_c\\)</small></div>
          <div class="ci-res ci-res-grande"><span>b (Aki, 1965)</span><b>${fmt(g.b, 2)} ± ${fmt(g.sigmaAki, 2)}</b><small>Shi y Bolt: ± ${fmt(g.sigmaShiBolt, 2)}</small></div>
          <div class="ci-res"><span>a (todo el periodo)</span><b>${fmt(g.a, 2)}</b><small>\\(\\log_{10}N(\\geq M_c) + b\\,M_c\\)</small></div>
          <div class="ci-res"><span>a anual</span><b>${fmt(g.aAnual, 2)}</b><small>\\(a - \\log_{10}T\\), T = ${fmt(g.T, 1)} años</small></div>`;
        raiz.querySelector('.ci-gr-nota').innerHTML = `Periodo: ${fecha(g.inicio)} → ${fecha(g.tFin)}. Recta: \\(\\log_{10}N = ${texNum(g.a, 2)} - ${texNum(g.b, 2)}\\,M\\). Los puntos grises (\\(M \\lt M_c\\)) quedan por debajo de la recta: allí el catálogo está incompleto.`;
        ctx.tex(res); ctx.tex(raiz.querySelector('.ci-gr-nota'));
        // Plano GeoGebra (escala log en y) o Chart.js de respaldo
        const dibujarPlano = (p) => {
          p.limpiar();
          p.barras(g.curva.filter((q) => q.nInc).map((q) => [q.m, q.nInc]), { ancho: 0.07, color: 'rgba(167,139,250,0.55)', nombre: 'N por intervalo de 0,1' });
          p.puntos(g.curva.filter((q) => q.m < g.mc - 1e-9).map((q) => [q.m, q.nAcum]), { color: '#64748b', radio: 4, nombre: 'N(≥M) incompleto (M < Mc)' });
          p.puntos(g.curva.filter((q) => q.m >= g.mc - 1e-9).map((q) => [q.m, q.nAcum]), { color: COL.acento, radio: 4.5, nombre: 'N(≥M) observado' });
          p.funcion((m) => 10 ** (g.a - g.b * m), { dominio: [g.mc, g.mMax + 0.3], color: '#fbbf24', grosor: 2.5, nombre: `Ajuste de Aki: b = ${fmt(g.b, 2)}` });
          p.segmento([g.mc, 0.8], [g.mc, g.nTotal * 1.3], { color: '#f87171', estilo: 'discontinua', nombre: `Mc = ${fmt(g.mc, 1)}` });
          p.texto([g.mc + 0.05, g.nTotal * 0.9], `Mc = ${fmt(g.mc, 1)}`, { color: '#fca5a5' });
          p.vista([3.9, 7.8], [0.8, g.nTotal * 1.5]);
        };
        const datos = {
          datasets: [
            { type: 'bar', label: 'N por intervalo de 0,1', data: g.curva.map((q) => ({ x: q.m, y: q.nInc || null })), backgroundColor: 'rgba(167,139,250,0.35)', barThickness: 6, order: 3 },
            { type: 'scatter', label: 'N(≥ M) observado', data: g.curva.map((q) => ({ x: q.m, y: q.nAcum })), pointBackgroundColor: g.curva.map((q) => (q.m >= g.mc - 1e-9 ? COL.acento : '#64748b')), pointRadius: 4, order: 1 },
            { type: 'line', label: `Ajuste: b = ${fmt(g.b, 2)}`, data: [g.mc, g.mMax + 0.3].map((m) => ({ x: m, y: 10 ** (g.a - g.b * m) })), borderColor: '#fbbf24', borderWidth: 2.5, pointRadius: 0, order: 0 },
            { type: 'line', label: 'M_c', data: [{ x: g.mc, y: 0.8 }, { x: g.mc, y: g.nTotal * 1.3 }], borderColor: 'rgba(248,113,113,0.8)', borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5, order: 0 },
          ],
        };
        if (vis) {
          if (vis.tipo === 'plano') { try { dibujarPlano(vis.p); } catch (e) { console.warn('Plano', e); } } else { vis.g.data = datos; vis.g.update(); }
          return;
        }
        vis = planoOGrafica(divGR, {
          alto: 320, etiqueta: 'Gutenberg-Richter',
          opciones: { x: [3.9, 7.8], y: [0.8, 800], logY: true, ejeX: 'Magnitud M', ejeY: 'N (≥ M) — escala log', titulo: 'Frecuencia–magnitud' },
          dibujar: dibujarPlano,
          chart: (cv) => ctx.grafica(cv, {
            data: datos,
            options: {
              scales: {
                x: { type: 'linear', min: 3.9, max: 7.8, title: { display: true, text: 'Magnitud M' } },
                y: { type: 'logarithmic', min: 0.8, title: { display: true, text: 'Número de sismos (escala log)' }, ticks: { callback: (v) => ([1, 10, 100, 1000].includes(v) ? v : '') } },
              },
              plugins: { tooltip: { callbacks: { label: (it) => `${it.dataset.label}: M ${fmt(it.raw.x, 1)} → ${fmt(it.raw.y, it.raw.y < 10 ? 2 : 0)}` } } },
            },
          }),
        });
      };
      const pintarPoisson = () => {
        const g = est.GR[per];
        if (!g) return;
        inM.min = String(g.mc);
        if (+inM.value < g.mc) inM.value = String(g.mc);
        const M = +inM.value, t = +inT.value;
        const lam = g.lambda(M), lamObs = g.lambdaObs(M);
        const P = poissonAlMenosUno(lam, t), Pobs = poissonAlMenosUno(lamObs, t);
        raiz.querySelector('.ci-o-m').textContent = fmt(M, 1);
        raiz.querySelector('.ci-o-t').textContent = String(t);
        raiz.querySelector('.ci-prob-relleno').style.width = `${(100 * P).toFixed(1)}%`;
        raiz.querySelector('.ci-prob-num').textContent = `P ≈ ${fmt(100 * P, P > 0.995 ? 1 : 0)} %`;
        raiz.querySelector('.ci-prob-det').innerHTML = `
          <li>Tasa del modelo: λ = <b>${fmt(lam, lam < 0.1 ? 3 : 2)}</b> sismos/año → periodo de retorno medio 1/λ ≈ <b>${fmt(1 / lam, 1 / lam < 10 ? 1 : 0)} años</b></li>
          <li>Tasa observada (conteo directo): ${fmt(lamObs, lamObs < 0.1 ? 3 : 2)} /año ${lamObs > 0 ? `→ P ≈ ${fmt(100 * Pobs, 0)} %` : '(ningún evento observado ≥ M: el modelo extrapola)'}</li>
          <li>Eventos esperados en ${t} años: λt ≈ ${fmt(lam * t, lam * t < 1 ? 2 : 1)}${M > g.mMax ? ` · ⚠️ M mayor que el máximo observado (${fmt(g.mMax, 1)}): extrapolación` : ''}</li>`;
      };
      const simular = () => {
        const g = est.GR[per];
        if (!g) return;
        const M = +inM.value, t = +inT.value;
        semilla += 1;
        // Se simula desde Mc para ver también los pequeños; se resaltan los ≥ M.
        sint = catalogoSintetico({ lambda: g.lambda(g.mc), b: g.b, mMin: g.mc, anios: t, semilla });
        animU = 0;
        const n = sint.filter((e) => e.m >= M - 1e-9).length;
        const mx = sint.reduce((a, e) => Math.max(a, e.m), 0);
        raiz.querySelector('.ci-sim-res').textContent = `${sint.length} sismos ≥ ${fmt(g.mc, 1)} · ${n} con M ≥ ${fmt(M, 1)} · mayor: M ${fmt(mx, 1)}`;
      };
      lienzo(raiz.querySelector('.ci-lz-mc'), ctx, (c, w, h, tt, dt) => {
        const g = est.GR[per];
        animU = Math.min(1, animU + dt / 5);
        const t = +inT.value, M = +inM.value, base = h - 26, izq = 34;
        c.clearRect(0, 0, w, h);
        c.strokeStyle = COL.rejilla; c.lineWidth = 1;
        for (let m = 5; m <= 8; m++) {
          const y = base - ((m - 4.5) / 3.7) * (base - 14);
          c.beginPath(); c.moveTo(izq, y); c.lineTo(w - 8, y); c.stroke();
          rotulo(c, `M${m}`, izq - 6, y, { alin: 'right', tam: 10, peso: 500, color: COL.suave });
        }
        if (g) {
          const yM = base - ((M - 4.5) / 3.7) * (base - 14);
          c.strokeStyle = 'rgba(248,113,113,0.7)'; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(izq, yM); c.lineTo(w - 8, yM); c.stroke(); c.setLineDash([]);
        }
        c.strokeStyle = 'rgba(226,232,240,0.6)'; c.beginPath(); c.moveTo(izq, base); c.lineTo(w - 8, base); c.stroke();
        for (let k = 0; k <= 4; k++) rotulo(c, `${fmt((t * k) / 4, 0)} a`, izq + ((w - 8 - izq) * k) / 4, h - 10, { tam: 10, peso: 500, color: COL.suave });
        const tCursor = animU * t;
        for (const e of sint) {
          if (e.t > tCursor) break;
          const x = izq + (e.t / t) * (w - 8 - izq), y = base - ((e.m - 4.5) / 3.7) * (base - 14);
          const grande = e.m >= M - 1e-9;
          c.strokeStyle = grande ? '#f87171' : 'rgba(45,212,191,0.55)'; c.lineWidth = grande ? 2.5 : 1;
          c.beginPath(); c.moveTo(x, base); c.lineTo(x, y); c.stroke();
          if (grande) { c.fillStyle = '#f87171'; c.beginPath(); c.arc(x, y, 4, 0, 2 * Math.PI); c.fill(); }
        }
        if (animU < 1) { const xc = izq + animU * (w - 8 - izq); c.strokeStyle = 'rgba(251,191,36,0.8)'; c.beginPath(); c.moveTo(xc, 8); c.lineTo(xc, base); c.stroke(); }
        if (!sint.length) rotulo(c, 'Pulse «Simular» para generar una historia posible', w / 2, h / 2, { tam: 12, color: COL.suave });
        rotulo(c, 'Simulación · no son sismos reales', w - 10, 10, { alin: 'right', tam: 10, peso: 500, color: '#c4b5fd' });
      }, { aspecto: 0.42, minAlto: 200, maxAlto: 300 });
      raiz.querySelectorAll('[data-periodo]').forEach((b) => {
        b.onclick = () => {
          per = b.dataset.periodo;
          raiz.querySelectorAll('[data-periodo]').forEach((x) => { x.classList.toggle('activo', x === b); x.setAttribute('aria-selected', String(x === b)); });
          pintarGR(); pintarPoisson(); simular();
        };
      });
      inM.oninput = pintarPoisson; inT.oninput = pintarPoisson;
      inM.onchange = simular; inT.onchange = simular;
      raiz.querySelector('.ci-simular').onclick = simular;
      pintarGR(); pintarPoisson(); simular();
    },
  };

  /* ---------------------------------------------------------------- 4.6 El Niño-Oscilación del Sur */
  const nombreTemp = (s, i) => (s[i] ? `${s[i].temporada} ${s[i].anio}` : '—');
  const secEnos = {
    id: 'enos', titulo: 'El Niño-Oscilación del Sur', icono: '🌊',
    html(est) {
      const s = est.serie;
      if (!s.length) return `${cabeza(6, '🌊', 'El Niño-Oscilación del Sur', '')}<p class="ci-nota">No se pudo cargar la serie del ONI.</p>`;
      const u = s[s.length - 1], f = faseOni(u.oni), p = puestoOni(s, u.oni);
      const val = est.eps.filter((e) => e.valido), nino = val.filter((e) => e.signo > 0), nina = val.filter((e) => e.signo < 0);
      const valC = est.epsCrudo.filter((e) => e.valido);
      const ultimo = est.eps[est.eps.length - 1];
      const enCurso = ultimo?.enCurso ? ultimo : null;
      const pctFase = (sg) => fmt((100 * s.filter((x) => { const r = Math.round(x.oni * 10) / 10; return sg > 0 ? r >= 0.5 : sg < 0 ? r <= -0.5 : Math.abs(r) < 0.5; }).length) / s.length, 0);
      const top = (arr) => [...arr].sort((a, b) => Math.abs(b.valorPico) - Math.abs(a.valorPico)).slice(0, 5);
      const filas = (arr) => top(arr).map((e, i) => `<tr><td>${i + 1}</td><td>${nombreTemp(s, e.ini)} → ${nombreTemp(s, e.fin)}${e.enCurso ? ' <span class="etq pro">en curso</span>' : ''}</td><td>${e.n}</td><td><b>${e.valorPico > 0 ? '+' : ''}${fmt(e.valorPico, 2)}</b> (${nombreTemp(s, e.pico)})</td></tr>`).join('');
      return `${cabeza(6, '🌊', 'El Niño-Oscilación del Sur (ENOS)', 'Un «latido» acoplado océano-atmósfera del Pacífico tropical que cambia la lluvia de Colombia cada pocos años. Se vigila con el ONI: la anomalía de la temperatura del mar en la región Niño 3.4, promediada en tres meses.')}
      <div class="ci-kpis ci-kpis-4">
        <article class="ci-kpi"><h4>ONI más reciente</h4><b class="ci-kpi-num" style="color:${f.color}">${u.oni > 0 ? '+' : ''}${fmt(u.oni, 2)} <span>°C</span></b><small>${u.temporada} ${u.anio} · ${f.fase}${f.intensidad ? ` ${f.intensidad}` : ''}</small><footer>${etq('obs', 'NOAA CPC')}</footer></article>
        <article class="ci-kpi"><h4>Puesto en la serie</h4><b class="ci-kpi-num">${p.puesto}.º <span>de ${p.total}</span></b><small>${u.oni >= 0 ? 'más cálido' : 'más frío'} entre todas las temporadas desde ${s[0].anio}</small><footer>${etq('calc')}</footer></article>
        <article class="ci-kpi"><h4>Episodios desde ${s[0].anio}</h4><b class="ci-kpi-num"><span style="color:${COL.nino}">${nino.length}</span> <span>Niño</span> · <span style="color:${COL.nina}">${nina.length}</span> <span>Niña</span></b><small>definición operativa NOAA (≥ 5 temporadas consecutivas)</small><footer>${etq('calc')}</footer></article>
        <article class="ci-kpi"><h4>${enCurso ? 'Episodio en curso' : 'Tiempo en cada fase'}</h4>${enCurso ? `<b class="ci-kpi-num" style="color:${enCurso.signo > 0 ? COL.nino : COL.nina}">${enCurso.n} <span>temporadas</span></b><small>${enCurso.fase} desde ${nombreTemp(s, enCurso.ini)}${enCurso.valido ? '' : ' · aún no cumple 5 temporadas: en desarrollo'}</small>` : `<b class="ci-kpi-num">${pctFase(1)} % <span>Niño</span></b><small>${pctFase(-1)} % Niña · ${pctFase(0)} % neutral</small>`}<footer>${etq('calc')}</footer></article>
      </div>
      <figure class="ci-fig"><figcaption>Índice Oceánico El Niño (ONI), ${s[0].anio}–${u.anio}: color intenso = temporada dentro de un episodio oficial; claro = superó el umbral sin completar 5 temporadas ${etq('obs', 'NOAA CPC, ERSSTv5')}</figcaption><div class="ci-plano ci-p-oni" role="img" aria-label="Serie completa del ONI con colores por fase y umbrales de más y menos 0,5"></div></figure>
      <p class="ci-nota">Temporadas: ${pctFase(1)} % El Niño, ${pctFase(-1)} % La Niña, ${pctFase(0)} % neutrales (con el valor redondeado a 0,1). Aplicando el umbral al valor sin redondear salen ${valC.filter((e) => e.signo > 0).length} Niño y ${valC.filter((e) => e.signo < 0).length} Niña: la NOAA publica el índice redondeado a una décima, por eso aquí se muestra ese criterio.</p>
      <div class="ci-dos">
        <div class="ci-col"><h4 class="ci-sub" style="color:${COL.nino}">🔥 Los 5 El Niño más intensos (pico del ONI)</h4>
          <div class="ci-tabla-envoltura"><table class="ci-tabla"><thead><tr><th>#</th><th>Episodio</th><th>Temp.</th><th>Pico</th></tr></thead><tbody>${filas(nino)}</tbody></table></div><p class="ci-tabla-fuente">Fuente: NOAA CPC, ONI (ERSSTv5). Episodios calculados con la definición operativa de la NOAA.</p></div>
        <div class="ci-col"><h4 class="ci-sub" style="color:${COL.nina}">🧊 Las 5 La Niña más intensas</h4>
          <div class="ci-tabla-envoltura"><table class="ci-tabla"><thead><tr><th>#</th><th>Episodio</th><th>Temp.</th><th>Pico</th></tr></thead><tbody>${filas(nina)}</tbody></table></div><p class="ci-tabla-fuente">Fuente: NOAA CPC, ONI (ERSSTv5). Episodios calculados con la definición operativa de la NOAA.</p></div>
      </div>
      <div class="ci-tarjetas-mini ci-cuatro">
        <article><h5>🌬️ Alisios y circulación de Walker</h5><p>Los vientos alisios soplan de este a oeste y amontonan agua cálida en el Pacífico occidental. Allí el aire asciende, llueve, viaja en altura hacia el este y desciende sobre el Pacífico oriental: es la celda de Walker (Bjerknes la relacionó con El Niño en 1969).</p></article>
        <article><h5>🌡️ Termoclina</h5><p>Capa donde la temperatura del mar cae rápidamente con la profundidad. Normalmente está profunda al oeste y somera al este, donde aflora agua fría y rica en nutrientes frente a Sudamérica.</p></article>
        <article><h5>🌊 Ondas de Kelvin</h5><p>Si los alisios se debilitan, una onda de Kelvin oceánica viaja hacia el este por el ecuador en unos dos o tres meses, hunde la termoclina y calienta la superficie del Pacífico oriental. La retroalimentación de Bjerknes (mar más cálido → alisios más débiles → mar aún más cálido) hace crecer el evento.</p></article>
        <article><h5>🇨🇴 ¿Y en Colombia?</h5><p>En general, en la región Andina El Niño trae menos lluvia y más calor (sequías, incendios, racionamientos); La Niña, más lluvia (inundaciones y deslizamientos, como en 2010–2011). Cada evento es distinto: el ONI no basta para pronosticar la lluvia de un mes en Cartago.</p></article>
      </div>
      <div class="ci-sim ci-sim-ancha">
        <div class="ci-sim-cab"><b>Simulación: corte del Pacífico ecuatorial</b> ${etq('esq', 'cualitativo')}</div>
        <canvas class="ci-lz-enos" role="img" aria-label="Corte esquemático del Pacífico ecuatorial: la termoclina, el agua cálida, los alisios y la celda de Walker cambian con el ONI"></canvas>
        <div class="ci-controles">
          <label class="ci-desl ci-desl-ancho">ONI: <output class="ci-o-oni">0,0</output> °C · <span class="ci-o-fase"></span>
            <input type="range" class="ci-in-oni" min="-2.5" max="3" step="0.05" value="0" aria-label="Valor del ONI para la simulación"></label>
          <button type="button" class="btn-fantasma ci-oni-actual">Usar el ONI actual (${fmt(u.oni, 2)})</button>
          <button type="button" class="btn-fantasma ci-kelvin">🌊 Lanzar onda de Kelvin</button>
        </div>
      </div>
      ${sabias(`El nombre viene de los pescadores del norte del Perú, que llamaban «El Niño» (por el Niño Jesús) a una corriente cálida que aparecía cerca de Navidad.`)}
      ${discutir(['¿Por qué un debilitamiento de los alisios puede autoalimentarse (retroalimentación de Bjerknes)?', '¿Qué diferencia hay entre «temporada sobre el umbral» y «episodio»? ¿Por qué se exige que dure 5 temporadas?', 'Busque en la serie los episodios de 1997–98 y 2015–16: ¿qué ocurrió en Colombia en esos años?'])}`;
    },
    conectar(raiz, ctx, est) {
      const s = est.serie;
      if (!s.length) return;
      // Pertenencia a episodio válido para colorear.
      const enEp = new Array(s.length).fill(0);
      est.eps.filter((e) => e.valido).forEach((e) => { for (let i = e.ini; i <= e.fin; i++) enEp[i] = e.signo; });
      const colores = s.map((x, i) => (enEp[i] > 0 ? COL.nino : enEp[i] < 0 ? COL.nina : Math.abs(x.oni) >= 0.5 ? (x.oni > 0 ? 'rgba(249,115,22,0.35)' : 'rgba(56,189,248,0.35)') : 'rgba(148,163,184,0.45)'));
      const TEMPS = ['DJF', 'JFM', 'FMA', 'MAM', 'AMJ', 'MJJ', 'JJA', 'JAS', 'ASO', 'SON', 'OND', 'NDJ'];
      const xT = (x) => x.anio + (TEMPS.indexOf(x.temporada) + 0.5) / 12;   // centro de la temporada en años decimales
      planoOGrafica(raiz.querySelector('.ci-p-oni'), {
        alto: 300, etiqueta: 'Serie del ONI',
        opciones: { x: [s[0].anio - 1, s[s.length - 1].anio + 2], y: [-3, 3.3], ejeX: 'Año', ejeY: 'ONI (°C)', titulo: 'Índice Oceánico El Niño' },
        dibujar: (p) => {
          p.franja({ y: [-0.5, 0.5] }, { color: '#94a3b8', opacidad: 0.12, nombre: 'Neutral (|ONI| < 0,5)' });
          p.barras(s.map((x, i) => (enEp[i] > 0 ? [xT(x), x.oni] : null)).filter(Boolean), { ancho: 1 / 12, color: COL.nino, nombre: 'Episodio El Niño' });
          p.barras(s.map((x, i) => (enEp[i] < 0 ? [xT(x), x.oni] : null)).filter(Boolean), { ancho: 1 / 12, color: COL.nina, nombre: 'Episodio La Niña' });
          p.barras(s.map((x, i) => (!enEp[i] ? [xT(x), x.oni] : null)).filter(Boolean), { ancho: 1 / 12, color: 'rgba(148,163,184,0.6)', nombre: 'Sin episodio' });
          p.segmento([s[0].anio - 1, 0.5], [s[s.length - 1].anio + 2, 0.5], { color: COL.nino, estilo: 'discontinua' });
          p.segmento([s[0].anio - 1, -0.5], [s[s.length - 1].anio + 2, -0.5], { color: COL.nina, estilo: 'discontinua' });
        },
        chart: (cv) => ctx.grafica(cv, {
        type: 'bar',
        data: { labels: s.map((x) => `${x.temporada} ${x.anio}`), datasets: [
          { label: 'ONI (°C)', data: s.map((x) => x.oni), backgroundColor: colores, borderWidth: 0, barPercentage: 1, categoryPercentage: 1 },
          { type: 'line', label: 'Umbral El Niño (+0,5)', data: s.map(() => 0.5), borderColor: 'rgba(249,115,22,0.8)', borderDash: [5, 4], borderWidth: 1, pointRadius: 0 },
          { type: 'line', label: 'Umbral La Niña (−0,5)', data: s.map(() => -0.5), borderColor: 'rgba(56,189,248,0.8)', borderDash: [5, 4], borderWidth: 1, pointRadius: 0 },
        ] },
        options: {
          animation: false,
          plugins: { tooltip: { mode: 'index', intersect: false, filter: (it) => it.datasetIndex === 0, callbacks: { label: (it) => { const v = it.raw; const f = faseOni(v); return `ONI ${v > 0 ? '+' : ''}${fmt(v, 2)} °C · ${f.fase}${f.intensidad ? ` ${f.intensidad}` : ''}${enEp[it.dataIndex] ? ' (episodio)' : ''}`; } } } },
          scales: {
            x: { ticks: { autoSkip: false, maxRotation: 0, callback: (v, i) => (s[i].temporada === 'DJF' && s[i].anio % 10 === 0 ? s[i].anio : '') }, grid: { display: false } },
            y: { title: { display: true, text: 'Anomalía de TSM (°C)' }, suggestedMin: -2.5, suggestedMax: 3 },
          },
        },
      }),
      });
      // Simulación del corte del Pacífico
      const inO = raiz.querySelector('.ci-in-oni');
      let oniSim = 0, oniVisto = 0, kelvin = -1;
      const act = () => {
        oniSim = +inO.value;
        const f = faseOni(oniSim);
        raiz.querySelector('.ci-o-oni').textContent = `${oniSim > 0 ? '+' : ''}${fmt(oniSim, 2)}`;
        raiz.querySelector('.ci-o-fase').textContent = `${f.fase}${f.intensidad ? ` ${f.intensidad}` : ''}`;
        raiz.querySelector('.ci-o-fase').style.color = f.color;
      };
      inO.oninput = act;
      raiz.querySelector('.ci-oni-actual').onclick = () => { inO.value = String(Math.max(-2.5, Math.min(3, s[s.length - 1].oni))); act(); };
      raiz.querySelector('.ci-kelvin').onclick = () => { kelvin = 0; };
      act();
      lienzo(raiz.querySelector('.ci-lz-enos'), ctx, (c, w, h, t, dt) => {
        oniVisto += (oniSim - oniVisto) * Math.min(1, dt * 3);     // transición suave
        if (kelvin >= 0) { kelvin += dt / 4.5; if (kelvin > 1.15) kelvin = -1; }
        dibujarEnos(c, w, h, t, oniVisto, kelvin);
      }, { aspecto: 0.42, minAlto: 260, maxAlto: 440 });
    },
  };

  function dibujarEnos(c, w, h, t, v, kelvin) {
    iniciarRotulos();
    reservar(0, 4, 210, 24); reservar(w - 190, 2, w, 28);
    const ySup = h * 0.42, yFondo = h - 8, prof = yFondo - ySup;
    const cl = (x, a, b) => Math.max(a, Math.min(b, x));
    // Atmósfera
    const ga = c.createLinearGradient(0, 0, 0, ySup);
    ga.addColorStop(0, '#0b1a2b'); ga.addColorStop(1, '#1d3b57');
    c.fillStyle = ga; c.fillRect(0, 0, w, ySup);
    // Continentes en los extremos
    const xO = w * 0.06, xE = w * 0.94;
    // Geometría de la termoclina (fracción de la profundidad dibujada)
    const fW = cl(0.5 - 0.08 * v, 0.25, 0.72), fE = cl(0.16 + 0.12 * v, 0.07, 0.55);
    const kx = kelvin >= 0 ? xO + kelvin * (xE - xO) : -1e4;
    const termo = (x) => {
      const u = (x - xO) / (xE - xO);
      const base = ySup + prof * (fW + (fE - fW) * u);
      return base + (kelvin >= 0 ? prof * 0.12 * Math.exp(-(((x - kx) / (w * 0.06)) ** 2)) : 0);
    };
    const nivelMar = (x) => ySup - (kelvin >= 0 ? 5 * Math.exp(-(((x - kx) / (w * 0.06)) ** 2)) : 0);
    // Océano profundo (frío)
    c.fillStyle = '#0c2d4a'; c.fillRect(xO, ySup, xE - xO, prof);
    // Capa cálida sobre la termoclina, con temperatura superficial según el ONI
    const xCal = cl(0.42 + 0.17 * v, 0.2, 0.95);
    const gW = c.createLinearGradient(xO, 0, xE, 0);
    gW.addColorStop(0, '#dc2626'); gW.addColorStop(cl(xCal - 0.12, 0.01, 0.98), '#f97316');
    gW.addColorStop(cl(xCal + 0.06, 0.02, 0.99), '#facc15'); gW.addColorStop(1, v > 0.5 ? '#fb923c' : '#22d3ee');
    c.beginPath(); c.moveTo(xO, nivelMar(xO));
    for (let x = xO; x <= xE; x += 4) c.lineTo(x, nivelMar(x));
    for (let x = xE; x >= xO; x -= 4) c.lineTo(x, termo(x));
    c.closePath(); c.fillStyle = gW; c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1;
    // Termoclina
    c.strokeStyle = '#e0f2fe'; c.lineWidth = 2; c.setLineDash([7, 5]);
    c.beginPath(); for (let x = xO; x <= xE; x += 4) (x === xO ? c.moveTo(x, termo(x)) : c.lineTo(x, termo(x))); c.stroke(); c.setLineDash([]);
    // Continentes
    c.fillStyle = '#78350f';
    c.beginPath(); c.moveTo(0, ySup - h * 0.05); c.lineTo(xO + 6, ySup - h * 0.03); c.lineTo(xO, h); c.lineTo(0, h); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(w, ySup - h * 0.16); c.lineTo(xE + 18, ySup - h * 0.2); c.lineTo(xE - 4, ySup - 2); c.lineTo(xE, h); c.lineTo(w, h); c.closePath(); c.fill();
    // Afloramiento frío en el este cuando no hay El Niño
    if (v < 0.5) {
      const fuerza = cl(0.5 - v, 0, 2.5) / 2.5;
      for (let i = 0; i < 6; i++) {
        const u = (t / 1600 + i / 6) % 1, x = xE - w * 0.03 - i * 6, y = termo(x) - u * (termo(x) - ySup);
        c.fillStyle = `rgba(165,243,252,${0.7 * fuerza * (1 - u)})`; c.beginPath(); c.arc(x, y, 3, 0, 2 * Math.PI); c.fill();
      }
    }
    // Convección y celda de Walker
    const xConv = w * cl(0.17 + 0.15 * v, 0.1, 0.72), fuerzaW = cl(1 - 0.42 * v, 0.12, 2);
    const yNube = h * 0.1;
    c.fillStyle = 'rgba(226,232,240,0.85)';
    [[0, 0, 26], [-22, 8, 18], [22, 8, 20], [-10, -10, 16], [12, -8, 15]].forEach(([dx, dy, r]) => { c.beginPath(); c.arc(xConv + dx, yNube + 18 + dy, r * (0.7 + 0.3 * fuerzaW / 2 + 0.3), 0, 2 * Math.PI); c.fill(); });
    for (let i = 0; i < 10; i++) {
      const u = (t / 700 + i / 10) % 1;
      c.strokeStyle = 'rgba(125,211,252,0.7)'; c.lineWidth = 1.5;
      const x = xConv - 24 + (i * 53) % 48, y = yNube + 40 + u * (ySup - yNube - 50);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 2, y + 7); c.stroke();
    }
    // Lazo de Walker: sube en xConv, va al este en altura, baja en el este, vuelve al oeste en superficie (alisios)
    const xBaja = Math.max(xConv + w * 0.15, w * 0.86), yAlto = h * 0.06, yBajo = ySup - h * 0.07;
    c.strokeStyle = `rgba(250,204,21,${0.25 + 0.3 * Math.min(1, fuerzaW)})`; c.lineWidth = 1.5 + 1.5 * fuerzaW;
    c.beginPath(); c.moveTo(xConv + 30, yBajo); c.lineTo(xConv + 30, yAlto + 10); c.lineTo(xBaja, yAlto + 10); c.lineTo(xBaja, yBajo); c.stroke();
    const per = 2 * (xBaja - xConv - 30) + 2 * (yBajo - yAlto - 10);
    for (let i = 0; i < 8; i++) {
      let d = (((t / 1000) * 60 * fuerzaW + (i * per) / 8) % per);
      let x, y;
      const seg1 = yBajo - yAlto - 10, seg2 = xBaja - xConv - 30;
      if (d < seg1) { x = xConv + 30; y = yBajo - d; } else if ((d -= seg1) < seg2) { x = xConv + 30 + d; y = yAlto + 10; } else if ((d -= seg2) < seg1) { x = xBaja; y = yAlto + 10 + d; } else { d -= seg1; x = xBaja - d; y = yBajo; }
      c.fillStyle = '#fde047'; c.beginPath(); c.arc(x, y, 3, 0, 2 * Math.PI); c.fill();
    }
    // Alisios en superficie (flechas hacia el oeste), su largo crece con la fuerza
    for (let k = 0; k < 3; k++) {
      const x0 = w * (0.78 - k * 0.2);
      if (x0 < xConv + 20) continue;
      flecha(c, x0, ySup - h * 0.03, x0 - w * 0.05 * fuerzaW - 8, ySup - h * 0.03, '#f8fafc', 2.2, 8);
    }
    const tam = Math.max(10, Math.min(13, w / 62));
    rotulo(c, 'Indonesia / Australia', xO + 6, ySup - h * 0.09, { alin: 'left', tam: tam - 1, color: '#fed7aa' });
    rotulo(c, 'Sudamérica', xE - 4, ySup - h * 0.25, { alin: 'right', tam: tam - 1, color: '#fed7aa' });
    rotulo(c, 'Termoclina', w * 0.5, termo(w * 0.5) + 14, { tam, color: '#e0f2fe' });
    rotulo(c, 'Agua cálida', w * 0.25, (ySup + termo(w * 0.25)) / 2, { tam, color: '#fff7ed' });
    rotulo(c, 'Agua fría profunda', w * 0.5, yFondo - 14, { tam: tam - 1, color: '#7dd3fc' });
    rotulo(c, `Alisios ${fuerzaW > 1.15 ? 'reforzados' : fuerzaW < 0.6 ? 'débiles' : 'normales'}`, w * 0.66, ySup - h * 0.09, { tam: tam - 1 });
    rotulo(c, 'Celda de Walker', (xConv + xBaja) / 2, yAlto, { tam: tam - 1, color: '#fde68a' });
    if (kelvin >= 0 && kelvin <= 1) rotulo(c, 'Onda de Kelvin → (≈ 2–3 meses para cruzar)', cl(kx, w * 0.2, w * 0.8), termo(kx) + prof * 0.16, { tam: tam - 1, color: '#bbf7d0' });
    const f = faseOni(v);
    rotulo(c, `${f.fase}${f.intensidad ? ` ${f.intensidad}` : ''}`, w - 10, 14, { alin: 'right', tam: tam + 2, peso: 800, color: f.color, forzar: true });
    rotulo(c, 'Esquema cualitativo · no a escala', 10, 14, { alin: 'left', tam: 10, peso: 500, color: 'rgba(226,232,240,0.7)', forzar: true });
  }

  /* ---------------------------------------------------------------- 4.7 Fenómenos climáticos de Colombia */
  const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  // Precipitación media mensual 1991-2020, estación Palmasola (IDEAM, código 26100830), Cartago. mm.
  const LLUVIA_CARTAGO = [79.6, 91.9, 141.1, 196.6, 173.9, 98.3, 95.6, 87.0, 119.5, 143.6, 149.6, 91.1];
  // Temperatura media vs altura. Cartago: estación Zaragoza, promedio de datos horarios 2005-2023 (IDEAM);
  // Manizales y Bogotá: normales climatológicas IDEAM 1991-2020.
  const ESTACIONES_T = [
    { nombre: 'Cartago', h: 943, T: 24.3, fuente: 'IDEAM, est. Zaragoza, promedio horario 2005-2023' },
    { nombre: 'Manizales', h: 2104, T: 17.3, fuente: 'IDEAM, normal 1991-2020' },
    { nombre: 'Bogotá', h: 2547, T: 13.9, fuente: 'IDEAM, normal 1991-2020' },
  ];
  const latZcit = (m) => 4.75 + 7 * Math.sin((2 * Math.PI * (m - 3.6)) / 12);   // ESQUEMA (m = mes continuo, 0 = 1 de enero)

  const secClima = {
    id: 'clima', titulo: 'Fenómenos climáticos', icono: '⛈️',
    html() {
      const L = LLUVIA_CARTAGO, tot = L.reduce((a, v) => a + v, 0);
      const iMax = L.indexOf(Math.max(...L)), iMin = L.indexOf(Math.min(...L));
      const mam = L[2] + L[3] + L[4], son = L[8] + L[9] + L[10];
      const x = ESTACIONES_T.map((e) => e.h), y = ESTACIONES_T.map((e) => e.T);
      const r1 = regresionCerrada(x, y), r2 = regresionNormal(x, y);
      const gcp = (9.81 / 1004) * 1000;   // gradiente adiabático seco g/cp en °C/km
      return `${cabeza(7, '⛈️', 'Fenómenos climáticos de Colombia', 'Colombia está en el trópico: casi no hay estaciones térmicas, pero sí temporadas de lluvia, y la temperatura depende sobre todo de la altura.')}
      <div class="ci-dos">
        <div class="ci-col ci-sim">
          <div class="ci-sim-cab"><b>La ZCIT y las dos temporadas de lluvia</b> ${etq('esq', 'posición idealizada')}</div>
          <canvas class="ci-lz-zcit" role="img" aria-label="Esquema de la migración anual de la Zona de Convergencia Intertropical y su paso dos veces al año sobre la latitud de Cartago"></canvas>
          <div class="ci-controles">
            <button type="button" class="btn ci-play-zcit">⏸ Pausa</button>
            <label class="ci-desl">Mes: <output class="ci-o-mes">Ene</output>
              <input type="range" class="ci-in-mes" min="0" max="11.99" step="0.01" value="0" aria-label="Mes del año"></label>
          </div>
        </div>
        <div class="ci-col">
          <figure class="ci-fig"><figcaption>Lluvia media mensual en Cartago, 1991-2020 ${etq('obs', 'IDEAM, est. Palmasola 26100830')}</figcaption>${caja('ci-g-lluvia', 230, 'Lluvia media mensual de Cartago con dos máximos: abril-mayo y octubre-noviembre')}</figure>
          <div class="ci-mini-stats">
            <div><span>Total anual</span><b>${fmt(tot, 1)} mm</b></div>
            <div><span>Mes más lluvioso</span><b>${MESES[iMax]} · ${fmt(L[iMax], 1)} mm</b></div>
            <div><span>Mes más seco</span><b>${MESES[iMin]} · ${fmt(L[iMin], 1)} mm</b></div>
            <div><span>Mar–May + Sep–Nov</span><b>${fmt((100 * (mam + son)) / tot, 0)} % del año</b></div>
          </div>
        </div>
      </div>
      <p class="ci-nota"><b>Régimen bimodal.</b> La Zona de Convergencia Intertropical (ZCIT) —donde convergen los alisios del norte y del sur, el aire asciende y se forman tormentas— sigue al Sol con algo de retraso: pasa sobre el centro de Colombia hacia el norte en marzo–mayo y de regreso al sur en septiembre–noviembre. Por eso Cartago tiene dos temporadas de lluvia y dos «veranos» (diciembre–febrero y junio–agosto). La curva del simulador es idealizada: la posición real de la ZCIT cambia con la longitud, la orografía andina y cada año.</p>
      <div class="ci-tarjetas-mini ci-cuatro">
        <article><h5>🌀 Ondas tropicales del este</h5><p>Perturbaciones que viajan de este a oeste en los alisios, sobre todo entre junio y noviembre; al pasar refuerzan los aguaceros. Algunas, en el Atlántico y el Caribe, evolucionan a tormentas tropicales y huracanes.</p></article>
        <article><h5>💨 Vendavales</h5><p>Ráfagas fuertes y breves producidas por las <b>corrientes descendentes</b> de las tormentas: el aire frío y la lluvia caen, chocan con el suelo y se esparcen. Son frecuentes en las temporadas de lluvia y dañan techos y árboles.</p></article>
        <article><h5>❄️ Heladas: no en Cartago</h5><p>Requieren noches despejadas y temperaturas bajo 0 °C, propias de las zonas altas (por ejemplo, el altiplano cundiboyacense). A 943 m y con una media cercana a 24 °C, en Cartago no ocurren.</p></article>
        <article><h5>🌡️ Pisos térmicos</h5><p>En el trópico la temperatura media cambia poco en el año pero mucho con la altura: el aire que asciende se expande y se enfría. El gradiente adiabático seco es \\(\\Gamma_d = g/c_p \\approx ${texNum(gcp, 1)}\\ ^{\\circ}\\mathrm{C/km}\\); el gradiente medio observado es menor porque el vapor que se condensa libera calor.</p></article>
      </div>
      <h4 class="ci-sub">📉 Gradiente térmico: regresión de la temperatura media con la altura</h4>
      <div class="ci-tres">
        <div class="ci-formula">$$\\hat{T}(h) = m\\,h + b$$</div>
        <div class="ci-formula">$$m = \\frac{\\sum (h_i-\\bar h)(T_i-\\bar T)}{\\sum (h_i-\\bar h)^2}$$</div>
        <div class="ci-formula">$$R^2 = 1 - \\frac{\\sum (T_i-\\hat T_i)^2}{\\sum (T_i-\\bar T)^2}$$</div>
      </div>
      <div class="ci-dos">
        <figure class="ci-fig ci-col"><figcaption>Temperatura media anual contra altura ${etq('obs', 'IDEAM')} ${etq('calc', 'mínimos cuadrados')}</figcaption><div class="ci-plano ci-p-lapse" role="img" aria-label="Dispersión de temperatura contra altura con la recta de regresión"></div></figure>
        <div class="ci-col">
          <div class="ci-resultados">
            <div class="ci-res ci-res-grande"><span>Pendiente</span><b>${fmt(r1.m * 1000, 2)} °C/km</b><small>≈ ${fmt(r1.m * 100, 2)} °C por cada 100 m</small></div>
            <div class="ci-res"><span>Intercepto (T a 0 m)</span><b>${fmt(r1.b, 1)} °C</b><small>extrapolación al nivel del mar</small></div>
            <div class="ci-res"><span>R²</span><b>${fmt(r1.r2, 3)}</b><small>r = ${fmt(r1.r, 4)} · n = ${r1.n}</small></div>
            <div class="ci-res"><span>Comprobación</span><b>${Math.abs(r1.m - r2.m) < 1e-12 && Math.abs(r1.b - r2.b) < 1e-9 ? '✔ coinciden' : '✖ difieren'}</b><small>fórmulas cerradas vs. ecuaciones normales: m = ${fmt(r2.m * 1000, 4)} °C/km, R² = ${fmt(r2.r2, 4)}</small></div>
          </div>
          <div class="ci-calc">
            <label class="ci-desl">Altura: <output class="ci-o-h">1 500</output> m
              <input type="range" class="ci-in-h" min="0" max="5400" step="10" value="1500" aria-label="Altura sobre el nivel del mar en metros"></label>
            <p class="ci-t-pred" aria-live="polite"></p>
          </div>
          <p class=\\"ci-nota\\">Supuestos: modelo lineal \\(T = m\\,h + b\\) con solo 3 estaciones (un grado de libertad: R² alto no garantiza que el modelo sea bueno); el dato de Cartago proviene de otro periodo y método (promedio de datos horarios 2005-2023, estación Zaragoza) que los de Manizales y Bogotá (normales 1991-2020). Dominio confiable: entre ${fmtEnt(943)} y ${fmtEnt(2547)} m.</p>
        </div>
      </div>
      ${sabias(`Desde los satélites, la ZCIT se ve como una banda casi continua de nubes de tormenta que rodea el planeta cerca del ecuador.`)}
      ${discutir(['Si la ZCIT se desplaza menos al norte en un año determinado, ¿qué esperaría en la temporada de lluvias de Cartago?', 'Con la recta, ¿a qué altura la temperatura media sería 0 °C? Compárelo con el límite de los glaciares del Nevado del Ruiz. ¿Es razonable extrapolar tanto?', '¿Por qué el gradiente observado es menor que \\(g/c_p\\)?'])}`;
    },
    conectar(raiz, ctx) {
      // Lluvia mensual
      let mes = 0, reproduciendo = true;
      const gLluvia = ctx.grafica(raiz.querySelector('.ci-g-lluvia'), {
        type: 'bar',
        data: { labels: MESES, datasets: [{ label: 'Lluvia media (mm)', data: LLUVIA_CARTAGO, backgroundColor: LLUVIA_CARTAGO.map(() => 'rgba(56,189,248,0.55)'), borderRadius: 5 }] },
        options: { animation: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, title: { display: true, text: 'mm' } } } },
      });
      let mesPintado = -1;
      const resaltar = (k) => {
        if (k === mesPintado) return;
        mesPintado = k;
        gLluvia.data.datasets[0].backgroundColor = LLUVIA_CARTAGO.map((_, i) => (i === k ? '#2dd4bf' : 'rgba(56,189,248,0.5)'));
        gLluvia.update('none');
      };
      const inMes = raiz.querySelector('.ci-in-mes'), btn = raiz.querySelector('.ci-play-zcit');
      inMes.oninput = () => { mes = +inMes.value; reproduciendo = false; btn.textContent = '▶ Reproducir'; };
      btn.onclick = () => { reproduciendo = !reproduciendo; btn.textContent = reproduciendo ? '⏸ Pausa' : '▶ Reproducir'; };
      lienzo(raiz.querySelector('.ci-lz-zcit'), ctx, (c, w, h, t, dt) => {
        if (reproduciendo) { mes = (mes + dt * 0.9) % 12; inMes.value = String(mes); }
        const k = Math.floor(mes);
        raiz.querySelector('.ci-o-mes').textContent = MESES[k];
        resaltar(k);
        dibujarZcit(c, w, h, mes);
      }, { aspecto: 0.55, minAlto: 230, maxAlto: 380 });
      // Regresión temperatura-altura
      const x = ESTACIONES_T.map((e) => e.h), y = ESTACIONES_T.map((e) => e.T);
      const r = regresionCerrada(x, y);
      const visT = planoOGrafica(raiz.querySelector('.ci-p-lapse'), {
        alto: 300, etiqueta: 'Temperatura contra altura',
        opciones: { x: [0, 5400], y: [-6, 32], ejeX: 'Altura h (m)', ejeY: 'T media (°C)', titulo: 'Gradiente térmico' },
        dibujar: (p) => {
          p.franja({ x: [943, 2547] }, { color: '#2dd4bf', opacidad: 0.08, nombre: 'Dominio de los datos' });
          p.funcion((h) => r.b + r.m * h, { dominio: [0, 5400], color: COL.acento, grosor: 2.2, estilo: 'discontinua', nombre: `T = ${fmt(r.b, 2)} − ${fmt(Math.abs(r.m * 1000), 2)}·h(km)` });
          p.puntos(ESTACIONES_T.map((e) => [e.h, e.T]), { color: COL.sup, radio: 6, nombre: 'Estaciones IDEAM' });
          ESTACIONES_T.forEach((e) => p.texto([e.h + 80, e.T + 1.4], e.nombre, { color: '#fde68a' }));
        },
        chart: (cv) => ctx.grafica(cv, {
        data: { datasets: [
          { type: 'scatter', label: 'Estaciones (IDEAM)', data: ESTACIONES_T.map((e) => ({ x: e.h, y: e.T, e })), backgroundColor: COL.sup, pointRadius: 7, pointHoverRadius: 9 },
          { type: 'line', label: `Recta: T = ${fmt(r.b, 2)} ${r.m < 0 ? '−' : '+'} ${fmt(Math.abs(r.m * 1000), 2)}·h(km)`, data: [0, 5400].map((h) => ({ x: h, y: r.b + r.m * h })), borderColor: COL.acento, borderWidth: 2, pointRadius: 0, borderDash: [6, 4] },
        ] },
        options: {
          plugins: { tooltip: { callbacks: { label: (it) => (it.raw.e ? `${it.raw.e.nombre}: ${fmtEnt(it.raw.e.h)} m, ${fmt(it.raw.e.T, 1)} °C (${it.raw.e.fuente})` : `${fmtEnt(it.raw.x)} m → ${fmt(it.raw.y, 1)} °C`) } } },
          scales: { x: { type: 'linear', min: 0, max: 5400, title: { display: true, text: 'Altura (m s. n. m.)' } }, y: { min: -6, max: 32, title: { display: true, text: 'Temperatura media (°C)' } } },
        },
      }),
      });
      let puntoT = null;
      const inH = raiz.querySelector('.ci-in-h');
      const pred = () => {
        const hh = +inH.value, T = r.b + r.m * hh, dentro = hh >= 943 && hh <= 2547;
        raiz.querySelector('.ci-o-h').textContent = fmtEnt(hh);
        if (visT.tipo === 'plano') { try { puntoT?.quitar(); puntoT = visT.p.punto([hh, T], { color: dentro ? '#2dd4bf' : '#f87171', radio: 6, nombre: 'Estimación' }); } catch (e) { /* sin punto */ } }
        raiz.querySelector('.ci-t-pred').innerHTML = `T estimada ≈ <b>${fmt(T, 1)} °C</b> ${dentro ? '<span class="etq ci-etq-calc">interpolación</span>' : '<span class="etq pro">⚠️ extrapolación: fuera de los datos</span>'}`;
      };
      inH.oninput = pred; pred();
    },
  };

  function dibujarZcit(c, w, h, mes) {
    iniciarRotulos();
    const izq = 46, der = w - 12, arr = 16, abj = h - 26;
    const latMin = -6, latMax = 16;
    const X = (m) => izq + (m / 12) * (der - izq), Y = (lat) => arr + ((latMax - lat) / (latMax - latMin)) * (abj - arr);
    c.clearRect(0, 0, w, h);
    const g = c.createLinearGradient(0, arr, 0, abj);
    g.addColorStop(0, '#0f2236'); g.addColorStop(1, '#0b1a2b');
    c.fillStyle = g; c.fillRect(izq, arr, der - izq, abj - arr);
    c.strokeStyle = COL.rejilla; c.lineWidth = 1;
    for (let lat = -5; lat <= 15; lat += 5) { c.beginPath(); c.moveTo(izq, Y(lat)); c.lineTo(der, Y(lat)); c.stroke(); rotulo(c, `${Math.abs(lat)}°${lat > 0 ? 'N' : lat < 0 ? 'S' : ''}`, izq - 6, Y(lat), { alin: 'right', tam: 10, peso: 500, color: COL.suave }); }
    MESES.forEach((m, i) => rotulo(c, m, X(i + 0.5), h - 12, { tam: 10, peso: 500, color: COL.suave }));
    // Banda de nubes de la ZCIT
    c.beginPath();
    for (let m = 0; m <= 12; m += 0.1) c.lineTo(X(m), Y(latZcit(m) + 2.2));
    for (let m = 12; m >= 0; m -= 0.1) c.lineTo(X(m), Y(latZcit(m) - 2.2));
    c.closePath(); c.fillStyle = 'rgba(148,163,184,0.22)'; c.fill();
    c.strokeStyle = '#e2e8f0'; c.lineWidth = 2; c.beginPath();
    for (let m = 0; m <= 12; m += 0.1) (m === 0 ? c.moveTo(X(m), Y(latZcit(m))) : c.lineTo(X(m), Y(latZcit(m)))); c.stroke();
    // Latitud de Cartago
    c.strokeStyle = 'rgba(45,212,191,0.9)'; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(izq, Y(CARTAGO[1])); c.lineTo(der, Y(CARTAGO[1])); c.stroke(); c.setLineDash([]);
    rotulo(c, 'Cartago 4,75° N', der - 4, Y(CARTAGO[1]) - 9, { alin: 'right', tam: 10, color: '#5eead4' });
    // Posición actual
    const lat = latZcit(mes), sobre = Math.abs(lat - CARTAGO[1]) < 2.2;
    c.strokeStyle = 'rgba(251,191,36,0.6)'; c.beginPath(); c.moveTo(X(mes), arr); c.lineTo(X(mes), abj); c.stroke();
    c.fillStyle = sobre ? '#38bdf8' : '#fbbf24';
    c.beginPath(); c.arc(X(mes), Y(lat), 7, 0, 2 * Math.PI); c.fill();
    rotulo(c, '☁️', X(mes), Y(lat) - 16, { tam: 16 });
    rotulo(c, sobre ? 'La ZCIT pasa sobre Cartago → temporada de lluvias' : lat > CARTAGO[1] ? 'ZCIT al norte → menos lluvia en Cartago' : 'ZCIT al sur → menos lluvia en Cartago', (izq + der) / 2, arr + 12, { tam: 12, color: sobre ? '#7dd3fc' : '#fde68a', peso: 700 });
    rotulo(c, 'ZCIT (esquema)', X(6.6), Y(latZcit(6.6)) - 16, { tam: 10, color: '#e2e8f0' });
  }

  /* ---------------------------------------------------------------- 4.8 Galería de gráficas animadas */
  /** Figura de la galería: título, etiqueta, botón «repetir», lienzo y lectura. */
  const figGal = (clase, titulo, etiqueta, lectura, { alto = 260, ancha = false, lienzoPropio = false } = {}) => `
    <figure class="ci-fig ${ancha ? 'ci-ancha' : ''}" data-gal="${clase}">
      <div class="ci-fig-cab"><figcaption>${titulo} ${etiqueta}</figcaption><button type="button" class="ci-repetir" data-repetir="${clase}" title="Repetir la animación">↻</button></div>
      ${lienzoPropio ? `<canvas class="${clase}" role="img" aria-label="${esc(titulo)}"></canvas><div class="ci-calor-info" aria-live="polite">Pase el puntero sobre una celda.</div>` : caja(clase, alto, titulo)}
      <p class="ci-lectura">${lectura}</p>
    </figure>`;

  /** Datos de la galería, calculados una vez. */
  function datosGaleria(est) {
    const S = est.S, R = est.R, s = est.serie;
    const decadas = R ? Object.keys(R.porDecada).map(Number).sort((a, b) => a - b) : [];
    const binsP = [[0, 35], [35, 70], [70, 110], [110, 150], [150, 210]];
    const cuentaP = binsP.map(([a, b]) => S.filter((x) => x.prof >= a && x.prof < b).length);
    const decOni = [...new Set(s.map((x) => Math.floor(x.anio / 10) * 10))];
    const fases = decOni.map((d) => {
      const sub = s.filter((x) => Math.floor(x.anio / 10) * 10 === d), r = (v) => Math.round(v * 10) / 10;
      return { d, nino: (100 * sub.filter((x) => r(x.oni) >= 0.5).length) / sub.length, nina: (100 * sub.filter((x) => r(x.oni) <= -0.5).length) / sub.length, neutro: (100 * sub.filter((x) => Math.abs(r(x.oni)) < 0.5).length) / sub.length };
    });
    const h = histogramaMag(S), decs = Object.keys(h).map(Number).sort((a, b) => a - b);
    return { S, R, s, decadas, binsP, cuentaP, fases, h, decs };
  }

  const secGaleria = {
    id: 'galeria', titulo: 'Gráficas animadas', icono: '🎞️',
    html(est) {
      const G = datosGaleria(est), R = G.R, S = G.S;
      if (!R) return `${cabeza(8, '🎞️', 'Galería de gráficas animadas', '')}<p class="ci-nota">Sin datos sísmicos.</p>`;
      const decTop = G.decadas.reduce((a, d) => (R.porDecada[d] > R.porDecada[a] ? d : a), G.decadas[0]);
      const iP = G.cuentaP.indexOf(Math.max(...G.cuentaP));
      const fNino = G.fases.reduce((a, f) => (f.nino > a.nino ? f : a)), fNina = G.fases.reduce((a, f) => (f.nina > a.nina ? f : a));
      const media = (arr) => (arr.length ? arr.reduce((a, v) => a + v, 0) / arr.length : NaN);
      const dSup = media(S.filter((x) => x.clase === 'sup').map((x) => x.dist)), dInt = media(S.filter((x) => x.clase === 'int').map((x) => x.dist));
      const tipos = Object.entries(R.tipos).sort((a, b) => b[1] - a[1]);
      const T = (R.t1 - R.t0) / ANIO_MS;
      const modo = G.decs.reduce((a, d) => (G.h[d] > G.h[a] ? d : a), G.decs[0]);
      const topNino = est.eps.filter((e) => e.valido && e.signo > 0).sort((a, b) => b.valorPico - a.valorPico).slice(0, 4).map((e) => `${G.s[e.pico].anio}`).join(', ');
      return `${cabeza(8, '🎞️', 'Galería de gráficas animadas', 'Ocho maneras de mirar los mismos datos. Cada gráfica se anima al aparecer en pantalla (↻ la repite) y trae una lectura de lo que muestra.')}
      <div class="ci-galeria">
        <figure class="ci-fig ci-ancha" data-gal="ci-gal-carrera">
          <div class="ci-fig-cab"><figcaption>🏁 Carrera de décadas: sismos acumulados año a año ${etq('obs', 'USGS')}</figcaption><button type="button" class="ci-repetir" data-repetir="ci-gal-carrera" title="Repetir la animación">↻</button></div>
          <div class="ci-carrera-anio" aria-live="off"></div>
          ${caja('ci-gal-carrera', 250, 'Carrera de barras de sismos por década')}
          <p class="ci-lectura">La década de <b>${decTop}</b> termina primera con <b>${R.porDecada[decTop]}</b> sismos M ≥ 4. Ojo: más sismos registrados no significa más actividad; también mejoró la red y en 2026 hubo una secuencia de réplicas.</p>
        </figure>
        ${figGal('ci-gal-hist', '📊 Histograma de magnitudes', etq('obs', 'USGS'), `La barra más alta está en <b>M ${fmt(modo / 10, 1)}</b> (${G.h[modo]} sismos). Por debajo de ella el número baja: no porque haya menos sismos pequeños, sino porque la red no los registra todos (completitud).`)}
        ${figGal('ci-gal-polar', '🎯 Área polar: profundidad de los focos', etq('obs', 'USGS'), `El sector más grande es <b>${G.binsP[iP][0]}–${G.binsP[iP][1]} km</b> (${G.cuentaP[iP]} sismos): la «cosecha» de la placa de Nazca subducida, por debajo de la corteza.`)}
        ${figGal('ci-gal-radar', '🕸️ Radar: fases del ENOS por década', etq('obs', 'NOAA CPC') + etq('calc'), `Porcentaje de temporadas en cada fase. La década con más El Niño fue <b>${fNino.d}s</b> (${fmt(fNino.nino, 0)} %); la de más La Niña, <b>${fNina.d}s</b> (${fmt(fNina.nina, 0)} %).`)}
        ${figGal('ci-gal-burbujas', '🫧 Burbujas: distancia × profundidad × magnitud', etq('obs', 'USGS'), `Cada burbuja es un sismo; su área crece con la magnitud. Los intermedios están en promedio a <b>${fmt(dInt, 0)} km</b> de Cartago y los superficiales a <b>${fmt(dSup, 0)} km</b>.`, { alto: 280 })}
        ${figGal('ci-gal-dona', '🍩 Dona: escalas de magnitud del catálogo', etq('obs', 'USGS'), `<b>${fmt((100 * tipos[0][1]) / R.n, 0)} %</b> de las magnitudes son <b>${esc(tipos[0][0])}</b> (de ondas de cuerpo). Las Mw (momento sísmico) son las más confiables para sismos grandes.`)}
        ${figGal('ci-gal-area', '⛰️ Área apilada: sismos acumulados por clase', etq('obs', 'USGS'), `La pendiente de la curva es la tasa de sismos: en promedio <b>${fmt(R.n / T, 1)} por año</b> (${R.n} en ${fmt(T, 1)} años). Los escalones bruscos son secuencias (réplicas).`, { alto: 280 })}
        ${figGal('ci-lz-calor', `🌡️ Calendario de calor del ONI, ${G.s[0]?.anio}–${G.s[G.s.length - 1]?.anio}`, etq('obs', 'NOAA CPC'), `Columnas = años, filas = temporadas (DJF arriba). Las columnas naranjas son El Niño; las azules, La Niña. Picos más intensos de El Niño: <b>${topNino}</b>.`, { ancha: true, lienzoPropio: true })}
      </div>`;
    },
    conectar(raiz, ctx, est) {
      const G = datosGaleria(est), R = G.R, S = G.S;
      if (!R) return;
      const graf = {};
      const crear = (clase, cfg) => {
        const cv = raiz.querySelector(`canvas.${clase}`);
        alVerse(cv, () => { graf[clase] = ctx.grafica(cv, typeof cfg === 'function' ? cfg() : cfg); });
      };
      const retraso = (paso) => ({ delay: (c) => (c.type === 'data' && c.mode === 'default' ? c.dataIndex * paso : 0) });
      // 1) Carrera de décadas (se actualiza año a año con ctx.animar)
      const anios = []; for (let a = new Date(R.t0).getUTCFullYear(); a <= new Date(R.t1).getUTCFullYear(); a++) anios.push(a);
      const colDec = (d) => `hsl(${170 + ((d - 1970) / 60) * 120}, 75%, 58%)`;
      let iAnio = -1, acum = 0, corriendo = false;
      const etqAnio = raiz.querySelector('.ci-carrera-anio');
      const pasoCarrera = () => {
        const a = anios[iAnio];
        const cuenta = {};
        G.decadas.forEach((d) => { cuenta[d] = 0; });
        S.forEach((x) => { if (x.anio <= a) cuenta[Math.floor(x.anio / 10) * 10]++; });
        const orden = G.decadas.slice().sort((p, q) => cuenta[q] - cuenta[p]);
        const g = graf['ci-gal-carrera'];
        g.data.labels = orden.map((d) => `${d}s`);
        g.data.datasets[0].data = orden.map((d) => cuenta[d]);
        g.data.datasets[0].backgroundColor = orden.map(colDec);
        g.update();
        etqAnio.textContent = String(a);
      };
      const cvCarrera = raiz.querySelector('canvas.ci-gal-carrera');
      alVerse(cvCarrera, () => {
        graf['ci-gal-carrera'] = ctx.grafica(cvCarrera, {
          type: 'bar',
          data: { labels: G.decadas.map((d) => `${d}s`), datasets: [{ label: 'Sismos acumulados', data: G.decadas.map(() => 0), backgroundColor: G.decadas.map(colDec), borderRadius: 6 }] },
          options: { indexAxis: 'y', animation: { duration: 220 }, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, suggestedMax: Math.max(...Object.values(R.porDecada)) * 1.05, title: { display: true, text: 'Sismos acumulados' } } } },
        });
        iAnio = -1; corriendo = true;
      });
      ctx.animar((t, dt) => {
        if (!corriendo || !graf['ci-gal-carrera']) return;
        acum += dt;
        if (acum < 0.16) return;
        acum = 0; iAnio++;
        if (iAnio >= anios.length) { corriendo = false; return; }
        pasoCarrera();
      });
      // 2) Histograma con crecimiento escalonado
      crear('ci-gal-hist', {
        type: 'bar',
        data: { labels: G.decs.map((d) => fmt(d / 10, 1)), datasets: [{ label: 'Sismos', data: G.decs.map((d) => G.h[d]), backgroundColor: G.decs.map((d) => `hsl(${260 - ((d - 40) / 34) * 200}, 80%, 62%)`), borderRadius: 4 }] },
        options: { animation: { duration: 700, ...retraso(45) }, plugins: { legend: { display: false } }, scales: { x: { title: { display: true, text: 'Magnitud' }, ticks: { maxRotation: 0, autoSkip: true } }, y: { beginAtZero: true, title: { display: true, text: 'Número de sismos' } } } },
      });
      // 3) Área polar
      crear('ci-gal-polar', {
        type: 'polarArea',
        data: { labels: G.binsP.map(([a, b]) => `${a}–${b} km`), datasets: [{ data: G.cuentaP, backgroundColor: ['#fbbf24cc', '#fb923ccc', '#c084fccc', '#a78bfacc', '#818cf8cc'], borderColor: '#0b1620' }] },
        options: { animation: { animateRotate: true, animateScale: true, duration: 1400 }, plugins: { legend: { position: 'right' } }, scales: { r: { ticks: { backdropColor: 'transparent', color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.18)' } } } },
      });
      // 4) Radar de fases del ENOS por década
      crear('ci-gal-radar', {
        type: 'radar',
        data: { labels: G.fases.map((f) => `${f.d}s`), datasets: [
          { label: '% El Niño', data: G.fases.map((f) => f.nino), borderColor: COL.nino, backgroundColor: 'rgba(249,115,22,0.22)', pointBackgroundColor: COL.nino },
          { label: '% La Niña', data: G.fases.map((f) => f.nina), borderColor: COL.nina, backgroundColor: 'rgba(56,189,248,0.22)', pointBackgroundColor: COL.nina },
          { label: '% Neutral', data: G.fases.map((f) => f.neutro), borderColor: '#94a3b8', backgroundColor: 'rgba(148,163,184,0.12)', pointBackgroundColor: '#94a3b8' },
        ] },
        options: { animation: { duration: 1300 }, scales: { r: { beginAtZero: true, max: 100, ticks: { backdropColor: 'transparent', color: '#94a3b8', stepSize: 25 }, grid: { color: 'rgba(148,163,184,0.18)' }, angleLines: { color: 'rgba(148,163,184,0.18)' }, pointLabels: { color: '#cbd5e1' } } } },
      });
      // 5) Burbujas
      const burbuja = (x) => ({ x: x.dist, y: x.prof, r: Math.max(2, (x.mag - 3.6) ** 2 * 2.2), s: x });
      crear('ci-gal-burbujas', {
        type: 'bubble',
        data: { datasets: [
          { label: 'Superficiales', data: S.filter((x) => x.clase === 'sup').map(burbuja), backgroundColor: 'rgba(251,191,36,0.45)', borderColor: COL.sup },
          { label: 'Intermedios', data: S.filter((x) => x.clase === 'int').map(burbuja), backgroundColor: 'rgba(167,139,250,0.45)', borderColor: COL.int },
        ] },
        options: { animation: { duration: 900, ...retraso(3) }, plugins: { tooltip: { callbacks: { label: (it) => `M ${fmt(it.raw.s.mag, 1)} · ${fmt(it.raw.s.prof, 0)} km de profundidad · a ${fmt(it.raw.s.dist, 0)} km · ${it.raw.s.anio}` } } }, scales: { x: { title: { display: true, text: 'Distancia a Cartago (km)' }, min: 0, max: 205 }, y: { reverse: true, title: { display: true, text: 'Profundidad (km, hacia abajo)' }, min: 0 } } },
      });
      // 6) Dona de escalas de magnitud
      const tipos = Object.entries(R.tipos).sort((a, b) => b[1] - a[1]);
      crear('ci-gal-dona', {
        type: 'doughnut',
        data: { labels: tipos.map(([k]) => k), datasets: [{ data: tipos.map(([, n]) => n), backgroundColor: ['#2dd4bf', '#a78bfa', '#fbbf24', '#f472b6', '#38bdf8', '#fb923c', '#a3e635', '#e2e8f0'], borderColor: '#0b1620', borderWidth: 2 }] },
        options: { cutout: '58%', animation: { animateRotate: true, animateScale: true, duration: 1300 }, plugins: { legend: { position: 'right' } } },
      });
      // 7) Área apilada acumulada
      const anios2 = anios;
      let cSup = 0, cInt = 0;
      const acSup = [], acInt = [];
      anios2.forEach((a) => { cSup += R.porAnio[a]?.sup || 0; cInt += R.porAnio[a]?.int || 0; acSup.push(cSup); acInt.push(cInt); });
      crear('ci-gal-area', {
        type: 'line',
        data: { labels: anios2, datasets: [
          { label: 'Superficiales', data: acSup, borderColor: COL.sup, backgroundColor: 'rgba(251,191,36,0.35)', fill: 'origin', pointRadius: 0, stack: 'a' },
          { label: 'Intermedios', data: acInt, borderColor: COL.int, backgroundColor: 'rgba(167,139,250,0.35)', fill: '-1', pointRadius: 0, stack: 'a' },
        ] },
        options: { animation: { duration: 1200, ...retraso(14) }, interaction: { mode: 'index', intersect: false }, scales: { x: { ticks: { maxTicksLimit: 10 } }, y: { stacked: true, beginAtZero: true, title: { display: true, text: 'Sismos acumulados' } } } },
      });
      // 8) Calendario de calor del ONI (canvas propio, se revela columna a columna)
      const TEMPS = ['DJF', 'JFM', 'FMA', 'MAM', 'AMJ', 'MJJ', 'JJA', 'JAS', 'ASO', 'SON', 'OND', 'NDJ'];
      const s = G.s, a0 = s[0]?.anio || 1950, nA = s.length ? s[s.length - 1].anio - a0 + 1 : 0;
      const celda = {};
      s.forEach((x) => { celda[`${x.anio}-${x.temporada}`] = x.oni; });
      const colorOni = (v) => {
        const u = Math.max(-1, Math.min(1, v / 2.5));
        if (u >= 0) return `rgb(${Math.round(30 + 219 * u)},${Math.round(41 + 74 * u - 40 * u * u)},${Math.round(59 - 37 * u)})`;
        return `rgb(${Math.round(30 + 26 * -u)},${Math.round(41 + 148 * -u)},${Math.round(59 + 189 * -u)})`;
      };
      const cvCal = raiz.querySelector('canvas.ci-lz-calor'), info = raiz.querySelector('.ci-calor-info');
      let revela = 0, geo = null;
      const L = lienzo(cvCal, ctx, (c, w, h, t, dt) => {
        if (revela < 1) revela = Math.min(1, revela + dt / 3);
        const izq = 34, arr = 6, abj = 20, cw = (w - izq - 4) / nA, ch = (h - arr - abj) / 12;
        geo = { izq, arr, cw, ch };
        c.clearRect(0, 0, w, h);
        const hasta = Math.ceil(revela * nA);
        for (let i = 0; i < hasta; i++) {
          for (let k = 0; k < 12; k++) {
            const v = celda[`${a0 + i}-${TEMPS[k]}`];
            if (v === undefined) continue;
            c.fillStyle = colorOni(v);
            c.fillRect(izq + i * cw, arr + k * ch, Math.max(1, cw - 0.6), Math.max(1, ch - 0.6));
          }
        }
        iniciarRotulos();
        [0, 3, 6, 9].forEach((k) => rotulo(c, TEMPS[k], izq - 4, arr + (k + 0.5) * ch, { alin: 'right', tam: 9, peso: 500, color: COL.suave }));
        for (let a = Math.ceil(a0 / 10) * 10; a < a0 + nA; a += 10) rotulo(c, String(a), izq + (a - a0 + 0.5) * cw, h - 8, { tam: 10, peso: 500, color: COL.suave });
      }, { aspecto: 0.2, minAlto: 150, maxAlto: 230 });
      cvCal.addEventListener('mousemove', (e) => {
        if (!geo) return;
        const r = cvCal.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        const i = Math.floor((x - geo.izq) / geo.cw), k = Math.floor((y - geo.arr) / geo.ch);
        const v = k >= 0 && k < 12 ? celda[`${a0 + i}-${TEMPS[k]}`] : undefined;
        if (v === undefined) return;
        const f = faseOni(v);
        info.textContent = `${TEMPS[k]} ${a0 + i}: ONI ${v > 0 ? '+' : ''}${fmt(v, 2)} °C · ${f.fase}${f.intensidad ? ` ${f.intensidad}` : ''}`;
      });
      // Botones «repetir»
      raiz.querySelectorAll('[data-repetir]').forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.repetir;
          if (k === 'ci-lz-calor') { revela = 0; L.sucio = true; return; }
          if (k === 'ci-gal-carrera') { iAnio = -1; acum = 0; corriendo = !!graf[k]; return; }
          const g = graf[k];
          if (g) { g.reset(); g.update(); }
        };
      });
    },
  };

  /* ---------------------------------------------------------------- 4.9 Laboratorio Python */
  // Código de las celdas (String.raw: las barras invertidas quedan tal cual). Sin «${» ni comillas invertidas.
  const PY_GR = String.raw`import numpy as np
from scipy import stats
import matplotlib.pyplot as plt

M = np.round(np.array(datos['mags']) * 10) / 10     # magnitudes en décimas (USGS)
dM = 0.1
# Mc por máxima curvatura: la magnitud más frecuente, más la corrección +0,2
valores, conteos = np.unique(M, return_counts=True)
modo = valores[np.argmax(conteos)]
Mc = round(modo + 0.2, 1)
sel = M[M >= Mc - 1e-9]
N = sel.size
b = np.log10(np.e) / (sel.mean() - (Mc - dM / 2))   # Aki (1965) con la corrección de Utsu
sigma = b / np.sqrt(N)
a = np.log10(N) + b * Mc
print(f"Moda = {modo:.1f}   Mc = {Mc:.1f}   N(>=Mc) = {N}")
print(f"b (Aki, máxima verosimilitud) = {b:.3f} ± {sigma:.3f}    a = {a:.3f}")

# Comparación: mínimos cuadrados sobre log10 N(>=M) para M >= Mc
m_grid = np.round(np.arange(Mc, M.max() + dM / 2, dM), 1)
N_acum = np.array([(M >= m - 1e-9).sum() for m in m_grid])
ajuste = stats.linregress(m_grid, np.log10(N_acum))
print(f"b (mínimos cuadrados) = {-ajuste.slope:.3f}   R² = {ajuste.rvalue**2:.3f}")
print("Mínimos cuadrados sobre la curva acumulada da más peso a los pocos sismos grandes: por eso se prefiere Aki.")

fig, ax = plt.subplots(figsize=(6.4, 4))
todos = np.round(np.arange(M.min(), M.max() + dM / 2, dM), 1)
ax.semilogy(todos, [(M >= m - 1e-9).sum() for m in todos], 'o', color='#94a3b8', label='N(≥M) observado')
ax.semilogy(m_grid, N_acum, 'o', color='#14b8a6', label='M ≥ Mc')
mm = np.linspace(Mc, M.max() + 0.3, 50)
ax.semilogy(mm, 10 ** (a - b * mm), '-', color='#f59e0b', lw=2.5, label=f'Aki: b = {b:.2f}')
ax.semilogy(mm, 10 ** (ajuste.intercept + ajuste.slope * mm), '--', color='#8b5cf6', label=f'Mín. cuadrados: b = {-ajuste.slope:.2f}')
ax.axvline(Mc, color='#ef4444', ls=':', label=f'Mc = {Mc:.1f}')
ax.set_xlabel('Magnitud M'); ax.set_ylabel('N(≥M)'); ax.grid(alpha=0.3); ax.legend()
ax.set_title('Gutenberg-Richter: sismos M≥4 a 200 km de Cartago (USGS)')
plt.show()`;

  const PY_PANDAS = String.raw`import pandas as pd

df = pd.DataFrame({'anio': datos['anio'], 'prof_km': datos['prof'],
                   'mag': datos['mag'], 'dist_km': datos['dist']})
df['decada'] = (df['anio'] // 10) * 10
df['clase'] = pd.cut(df['prof_km'], bins=[0, 70, 300, 800], right=False,
                     labels=['superficial', 'intermedio', 'profundo'])

print('Sismos M≥4 por década y clase de profundidad (USGS ComCat):')
print(pd.crosstab(df['decada'], df['clase'], margins=True, margins_name='Total'))
print()
print('Resumen por clase (conteo, media y máximo):')
print(df.groupby('clase', observed=True)[['mag', 'prof_km', 'dist_km']].agg(['count', 'mean', 'max']).round(1))
print()
print('Los 5 sismos más cercanos a Cartago:')
print(df.nsmallest(5, 'dist_km')[['anio', 'mag', 'prof_km', 'dist_km', 'clase']].round(1).to_string(index=False))`;

  const PY_SYMPY = String.raw`import sympy as sp

d, Vp, Vs, Dt = sp.symbols('d V_P V_S Delta_t', positive=True)
lam, t = sp.symbols('lambda t', positive=True)

# 1) Método S − P: la onda S llega Δt segundos después de la P
distancia = sp.solve(sp.Eq(d / Vs - d / Vp, Dt), d)[0]
print('d =', sp.simplify(distancia))
k = distancia.subs({Vp: datos['vp'], Vs: datos['vs'], Dt: 1})
print(f"Con Vp = {datos['vp']} km/s y Vs = {datos['vs']} km/s: d ≈ {float(k):.2f} km por cada segundo de Δt")

# 2) Poisson: probabilidad de al menos un evento en t años
P = 1 - sp.exp(-lam * t)
t_mitad = sp.solve(sp.Eq(P, sp.Rational(1, 2)), t)[0]
print('P(≥1) =', P, '    t con P = 1/2:', t_mitad)
lam6 = datos['lam6']
print(f"Con λ(M≥6) = {lam6:.3f} por año (ajuste de Aki): P en 10 años = {float(P.subs({lam: lam6, t: 10})):.3f};  "
      f"t para P = 1/2 = {float(t_mitad.subs(lam, lam6)):.1f} años")
print('Recuerde: estimación educativa, no pronóstico.')
sp.Eq(d, sp.simplify(distancia))`;

  const PY_ONI = String.raw`import numpy as np
import matplotlib.pyplot as plt

x = np.array(datos['x'])
oni = np.array(datos['oni'])
fig, ax = plt.subplots(figsize=(9, 3.6))
ax.fill_between(x, oni, 0, where=oni >= 0.5, color='#f97316', alpha=0.85, interpolate=True, label='El Niño (≥ +0,5)')
ax.fill_between(x, oni, 0, where=oni <= -0.5, color='#38bdf8', alpha=0.85, interpolate=True, label='La Niña (≤ −0,5)')
ax.plot(x, oni, color='#334155', lw=0.8)
for u in (0.5, -0.5):
    ax.axhline(u, color='gray', ls='--', lw=0.8)
ax.set_xlabel('Año'); ax.set_ylabel('ONI (°C)'); ax.grid(alpha=0.3)
ax.set_title('Índice Oceánico El Niño (NOAA CPC)'); ax.legend(loc='upper left')
plt.show()
print(f"Temporadas: {oni.size};  máximo {oni.max():+.2f} °C;  mínimo {oni.min():+.2f} °C")
print(f"Fracción del tiempo sobre el umbral de El Niño: {np.mean(oni >= 0.5):.1%};  de La Niña: {np.mean(oni <= -0.5):.1%}")`;

  /** Celdas del laboratorio con sus datos reales. */
  function celdasPython(est) {
    const S = est.S, g = est.GR.todo, s = est.serie;
    const TEMPS = ['DJF', 'JFM', 'FMA', 'MAM', 'AMJ', 'MJJ', 'JJA', 'JAS', 'ASO', 'SON', 'OND', 'NDJ'];
    return [
      { titulo: '① numpy + scipy: b de Aki y ajuste por mínimos cuadrados', codigo: PY_GR, paquetes: ['numpy', 'scipy', 'matplotlib'], datos: { mags: S.map((x) => x.dec / 10) } },
      { titulo: '② pandas: sismos por década y por clase de profundidad', codigo: PY_PANDAS, paquetes: ['pandas'], datos: { anio: S.map((x) => x.anio), prof: S.map((x) => x.prof), mag: S.map((x) => x.mag), dist: S.map((x) => Math.round(x.dist * 10) / 10) } },
      { titulo: '③ sympy: método S − P y probabilidad de Poisson', codigo: PY_SYMPY, paquetes: ['sympy'], datos: { vp: 6.0, vs: 3.5, lam6: g ? g.lambda(6) : 0.1 } },
      { titulo: '④ matplotlib: el ONI con las fases sombreadas', codigo: PY_ONI, paquetes: ['numpy', 'matplotlib'], datos: { x: s.map((x) => x.anio + (TEMPS.indexOf(x.temporada) + 0.5) / 12), oni: s.map((x) => x.oni) } },
    ];
  }

  const secPython = {
    id: 'python', titulo: 'Laboratorio Python', icono: '🐍',
    html() {
      return `${cabeza(9, '🐍', 'Laboratorio Python', 'Celdas editables con numpy, scipy, pandas, sympy y matplotlib que trabajan con los MISMOS datos reales de este cuaderno. Python se descarga solo cuando pulsa «Ejecutar» la primera vez (requiere internet).')}
      <div class="ci-py"></div>
      <p class="ci-nota">Compare los resultados de Python con los de las secciones anteriores (calculados en JavaScript): deben coincidir. Es una verificación independiente.</p>`;
    },
    conectar(raiz, ctx, est) {
      const cont = raiz.querySelector('.ci-py');
      celdasPython(est).forEach((cel) => {
        const div = document.createElement('div');
        div.className = 'ci-py-celda';
        cont.appendChild(div);
        if (typeof PythonLab !== 'undefined' && typeof PythonLab.celda === 'function') {
          try { PythonLab.celda(div, { ...cel, alto: 260 }); return; } catch (e) { console.warn('PythonLab', e); }
        }
        div.innerHTML = `<h5>${esc(cel.titulo)}</h5><pre>${esc(cel.codigo)}</pre><p class="ci-nota">El laboratorio Python no está disponible en este momento; puede copiar el código y ejecutarlo en su computador (la variable <code>datos</code> trae los datos del catálogo).</p>`;
      });
    },
  };

  /* ---------------------------------------------------------------- 4.10 Fuentes y metodología */
  const secFuentes = {
    id: 'fuentes', titulo: 'Fuentes y método', icono: '📚',
    html(est) {
      const m = est.meta || {};
      const fuente = (n, d, url) => `<li><b>${n}</b> — ${d}${url ? ` <a href="${url}" target="_blank" rel="noopener">${url.replace(/^https?:\/\//, '')}</a>` : ''}</li>`;
      return `${cabeza(10, '📚', 'Fuentes, supuestos y método', 'Ningún dato de este cuaderno es inventado. Lo que es modelo, pronóstico, simulación o esquema está rotulado como tal.')}
      <div class="ci-dos">
        <div class="ci-col">
          <h4 class="ci-sub">Datos</h4>
          <ul class="ci-fuentes">
            ${fuente('USGS Earthquake Catalog (ComCat)', `sismos M ≥ 4 en un radio de 200 km de Cartago desde 1970 (el primer evento es de 1973)${m.sismos?.descargado ? `, descargado el ${m.sismos.descargado.slice(0, 10)}` : ''}, más los eventos nuevos consultados en vivo.`, 'https://earthquake.usgs.gov/fdsnws/event/1/')}
            ${fuente('NOAA Climate Prediction Center', `Oceanic Niño Index (ONI, ERSSTv5)${m.oni?.descargado ? `, descargado el ${m.oni.descargado.slice(0, 10)}` : ''}.`, 'https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt')}
            ${fuente('GloFAS (Copernicus) vía Open-Meteo Flood API', 'caudal diario modelado del río en la celda más cercana a Cartago (30 días atrás y 14 de pronóstico; máximo y mínimo del conjunto).', 'https://open-meteo.com/en/docs/flood-api')}
            ${fuente('Open-Meteo', 'condiciones actuales y pronóstico de 7 días para Cartago (salida de modelos meteorológicos, no estación).', 'https://open-meteo.com/')}
            ${fuente('IDEAM', 'normales climatológicas 1991-2020 (precipitación de la estación Palmasola, código 26100830; temperatura de Manizales y Bogotá) y promedio horario 2005-2023 de la estación Zaragoza (Cartago).', 'https://www.ideam.gov.co/')}
          </ul>
          <h4 class="ci-sub">Referencias científicas</h4>
          <ul class="ci-fuentes ci-refs">
            <li>Wegener, A. (1915). <i>Die Entstehung der Kontinente und Ozeane</i>. Vieweg.</li>
            <li>Hess, H. H. (1962). History of ocean basins. En <i>Petrologic Studies</i>, Geological Society of America.</li>
            <li>Vine, F. J. y Matthews, D. H. (1963). Magnetic anomalies over oceanic ridges. <i>Nature</i>, 199.</li>
            <li>Reid, H. F. (1910). The mechanics of the earthquake (teoría del rebote elástico). Informe de la Comisión del sismo de California de 1906.</li>
            <li>Gutenberg, B. y Richter, C. F. (1944). Frequency of earthquakes in California. <i>BSSA</i>, 34.</li>
            <li>Aki, K. (1965). Maximum likelihood estimate of b in the formula log N = a − bM and its confidence limits. <i>Bull. Earthquake Res. Inst.</i>, 43.</li>
            <li>Shi, Y. y Bolt, B. A. (1982). The standard error of the magnitude-frequency b value. <i>BSSA</i>, 72.</li>
            <li>Wiemer, S. y Wyss, M. (2000). Minimum magnitude of completeness in earthquake catalogs. <i>BSSA</i>, 90.</li>
            <li>Woessner, J. y Wiemer, S. (2005). Assessing the quality of earthquake catalogues. <i>BSSA</i>, 95.</li>
            <li>Bjerknes, J. (1969). Atmospheric teleconnections from the equatorial Pacific. <i>Monthly Weather Review</i>, 97.</li>
          </ul>
        </div>
        <div class="ci-col">
          <h4 class="ci-sub">Método y supuestos</h4>
          <dl class="ci-dl">
            <dt>Distancias</dt><dd>Fórmula del semiverseno (haversine) con radio terrestre medio de 6 371 km, desde Cartago (4,7464° N; 75,9117° O).</dd>
            <dt>Clases de profundidad</dt><dd>Superficial &lt; 70 km; intermedio 70–300 km; profundo &gt; 300 km.</dd>
            <dt>Gutenberg-Richter</dt><dd>Magnitudes en intervalos de \\(\\Delta M = 0{,}1\\). \\(M_c\\) por máxima curvatura + 0,2. \\(b\\) por máxima verosimilitud de Aki con la corrección \\(\\Delta M/2\\). \\(a = \\log_{10}N(\\geq M_c) + b\\,M_c\\); \\(a_{\\text{anual}} = a - \\log_{10}T\\) con T en años desde el primer evento del periodo (o el 1 de enero del año elegido) hasta hoy. Sin desagrupar réplicas.</dd>
            <dt>Probabilidad</dt><dd>Proceso de Poisson: \\(P(\\geq 1 \\text{ en } t) = 1 - e^{-\\lambda t}\\). Estimación educativa, no pronóstico ni estudio de amenaza.</dd>
            <dt>Episodios ENOS</dt><dd>Definición operativa de la NOAA: ≥ 5 temporadas trimestrales superpuestas consecutivas con ONI ≥ +0,5 °C (El Niño) o ≤ −0,5 °C (La Niña), usando el ONI redondeado a 0,1 °C. Intensidades (débil, moderado, fuerte, muy fuerte): convención de uso común, no oficial de la NOAA.</dd>
            <dt>Regresión T–altura</dt><dd>Mínimos cuadrados ordinarios con 3 estaciones, calculada por dos métodos (fórmulas cerradas y ecuaciones normales) que deben coincidir.</dd>
            <dt>Simulaciones</dt><dd>Deriva, cortes tectónicos, Pacífico ecuatorial y ZCIT son esquemas didácticos cualitativos dibujados para este cuaderno, no modelos físicos. El catálogo sintético usa un generador pseudoaleatorio reproducible.</dd>
          </dl>
          <div class="ci-aviso">ℹ️ Para decisiones de gestión del riesgo consulte las fuentes oficiales: Servicio Geológico Colombiano (amenaza sísmica y volcánica), IDEAM (clima y alertas hidrometeorológicas) y la Unidad Nacional para la Gestión del Riesgo de Desastres.</div>
        </div>
      </div>`;
    },
    conectar() {},
  };

  /* ==========================================================================
   * 5. REGISTRO EN EL MARCO DE MODOS
   * ======================================================================== */
  const SECCIONES = [secTablero, secDeriva, secTectonica, secSismos, secEstadistica, secEnos, secClima, secGaleria, secPython, secFuentes];

  const modulo = {
    id: 'cientifico',
    titulo: 'Laboratorio de datos: Tierra y clima',
    subtitulo: 'Sismos, placas, El Niño y clima de Cartago con datos reales, estadística y simulaciones',
    icono: '🔬',
    secciones: SECCIONES.map(({ id, titulo, icono }) => ({ id, titulo, icono })),
    render(cuerpo, ctx) {
      const est = calcularEstado(ctx.datos);
      cuerpo.classList.add('ci-raiz');
      // Las secciones son hijas DIRECTAS de `cuerpo` (el índice de Modos las busca ahí).
      cuerpo.innerHTML = SECCIONES.map((s) => {
        let html;
        try { html = s.html(est); } catch (e) { console.error(e); html = `<p class="nota">No se pudo mostrar esta sección: ${esc(e.message)}</p>`; }
        return `<section id="cientifico-${s.id}" class="ci-sec ci-sec-${s.id}" aria-label="${esc(s.titulo)}">${html}</section>`;
      }).join('');
      SECCIONES.forEach((s) => {
        try { s.conectar(cuerpo.querySelector(`#cientifico-${s.id}`), ctx, est); } catch (e) { console.error(`Modo científico, sección ${s.id}:`, e); }
      });
    },
    _calc: CALC,
    _dibujos: { dibujarDeriva, dibujarTecto, dibujarColombia, dibujarEnos, dibujarZcit, crearEstadoTecto },
    _secciones: SECCIONES,
    _celdasPython: celdasPython,
    _calcularEstado: calcularEstado,
  };
  if (typeof Modos !== 'undefined') Modos.registrar(modulo);
  return modulo;
})();
