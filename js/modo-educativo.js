/**
 * ============================================================================
 *  MÓDULO: ModoEducativo — Cuaderno interactivo «Clima y sismos»
 * ============================================================================
 *  RESPONSABILIDAD  Pintar el modo 🎓 Educativo dentro del espacio de trabajo de
 *                   js/modos.js: un cuaderno para estudiantes que saben muy poco,
 *                   con 10 secciones (presión, vientos, nubes, lluvias, climas,
 *                   El Niño, placas, sismos…). Cada sección: «Piénsalo así»
 *                   (comparaciones cotidianas), idea clave con «palabras nuevas»
 *                   que se despliegan, simulación en canvas (▶/⏸, lecturas en
 *                   vivo), teoría en tarjetas, «Ahora tú» (ordenar arrastrando,
 *                   verdadero/falso, tarjetas que se voltean, «¿qué pasaría
 *                   si…?»), ¿Sabías que…?, pregunta rápida, «Para ir más allá»
 *                   (fórmulas y planos, plegable) y «Lo que aprendí».
 *  DEPENDENCIAS     Modos (contrato), Geo (VP, VS, energiaJ, TNT_J, fmtNum,
 *                   fmtCientifico), Datos (opcional: clasificarOni), Chart.js,
 *                   KaTeX (vía Modos.tex) y Plano (opcional, js/plano.js: si
 *                   no está, las secciones conservan sus dibujos propios).
 *  API PÚBLICA      ModoEducativo.montarReto(el): monta el Reto final (6
 *                   preguntas, puntaje, mejor puntaje en localStorage
 *                   'cv360.edu') en cualquier contenedor; lo usa el modo Docente.
 *                   ModoEducativo.F: física pura (para pruebas).
 *  CONVENCIONES     · Clases e ids con prefijo `ed-` / `educativo-`.
 *                   · TODA animación pasa por ctx.animar (se pausa sola).
 *                   · Los lienzos se dimensionan dentro del bucle: render()
 *                     se ejecuta con la ventana aún oculta (tamaño 0×0).
 *                   · Cada número real lleva su fuente; lo que es modelo o
 *                     esquema se rotula así («modelo simplificado»,
 *                     «esquema cualitativo»).
 *  FÍSICA (funciones puras en F, verificables en Node)
 *    · Presión isoterma: P = P₀·e^(−z/H), P₀ = 1013,25 hPa, H = 8 km.
 *    · Gradiente térmico medio: 6,5 °C/km (atmósfera estándar).
 *    · Magnus (Sonntag 1990): a = 17,62; b = 243,12 °C; e_s en hPa.
 *    · Base de nube (Espy): z_b ≈ 125 m·(T − T_d).
 *    · Ondas: t_S − t_P = d·(1/V_S − 1/V_P), V_P = 6,0 km/s, V_S = 3,5 km/s.
 *    · Energía: log₁₀E = 1,5·M + 4,8 (E en J).
 * ============================================================================
 */
const ModoEducativo = (() => {
  'use strict';

  /* ==========================================================================
   * 1. FÍSICA PURA (sin DOM) — se puede probar en Node
   * ========================================================================== */
  const VP = (typeof Geo !== 'undefined' && Geo.VP) || 6.0;   // km/s
  const VS = (typeof Geo !== 'undefined' && Geo.VS) || 3.5;   // km/s
  const DIA = { tmin: 19.9, hmin: 6, tmax: 32.8, hmax: 14, tdMin: 19.4, tdMax: 21.0 };

  const F = {
    P0: 1013.25,          // hPa, nivel del mar (atmósfera estándar)
    H: 8000,              // m, altura de escala supuesta (atmósfera isoterma)
    GRAD: 6.5,            // °C por km
    /** Presión (hPa) a la altitud z (m) en el modelo isotermo. */
    presion: (z) => F.P0 * Math.exp(-z / F.H),
    /** Temperatura estimada (°C) a la altitud z (m) desde la referencia de Cartago (24,3 °C a 943 m). */
    tempAltura: (z, T0 = 24.3, z0 = 943) => T0 - (F.GRAD * (z - z0)) / 1000,
    /** Presión de vapor de saturación (hPa) — Magnus. */
    esat: (T) => 6.112 * Math.exp((17.62 * T) / (243.12 + T)),
    /** Punto de rocío (°C) a partir de T (°C) y HR (%) — Magnus. */
    puntoRocio(T, HR) {
      const g = Math.log(HR / 100) + (17.62 * T) / (243.12 + T);
      return (243.12 * g) / (17.62 - g);
    },
    /** Humedad relativa (%) a partir de T y T_d. */
    hr: (T, Td) => (100 * F.esat(Td)) / F.esat(T),
    /** Base de nube sobre el suelo (m) — fórmula de Espy. */
    baseNube: (T, Td) => Math.max(0, 125 * (T - Td)),
    /**
     * Temperatura de un día medio (modelo ilustrativo): coseno que pasa por la
     * mínima (19,9 °C, 6 a. m.) y la máxima (32,8 °C, 2 p. m.) reales.
     */
    tempDia(h) {
      const hh = ((h % 24) + 24) % 24;
      let f;
      if (hh >= DIA.hmin && hh <= DIA.hmax) f = (1 - Math.cos((Math.PI * (hh - DIA.hmin)) / (DIA.hmax - DIA.hmin))) / 2;
      else { const s = hh > DIA.hmax ? hh - DIA.hmax : hh + 24 - DIA.hmax; f = (1 + Math.cos((Math.PI * s) / (24 - DIA.hmax + DIA.hmin))) / 2; }
      return DIA.tmin + (DIA.tmax - DIA.tmin) * f;
    },
    /** Punto de rocío del día medio (modelo ilustrativo): casi constante, 19,4 → 21,0 °C. */
    rocioDia(h) {
      const T = F.tempDia(h);
      return DIA.tdMin + ((DIA.tdMax - DIA.tdMin) * (T - DIA.tmin)) / (DIA.tmax - DIA.tmin);
    },
    /**
     * Latitud aproximada de la ZCIT sobre los Andes colombianos (esquema
     * cualitativo): v = mes + fracción (1 = 1.º de enero). Máximo ≈ 10,5° N a
     * fines de julio; mínimo ≈ −1,5° a fines de enero.
     */
    zcit: (v) => 4.5 + 6 * Math.cos((2 * Math.PI * (v - 1 - 6.8)) / 12),
    /** Declinación solar aproximada (°) para v = mes + fracción. */
    declinacion: (v) => 23.44 * Math.sin((2 * Math.PI * ((v - 1) * 30.44 - 80)) / 365),
    /** Diferencia de llegada S − P (s) para una distancia hipocentral d (km). */
    sMenosP: (d) => d * (1 / VS - 1 / VP),
    /** Distancia (km) a partir de la diferencia S − P medida (s). */
    distDesdeSP: (dt) => dt / (1 / VS - 1 / VP),
    /** Energía radiada (J): log₁₀E = 1,5·M + 4,8. */
    energia: (M) => 10 ** (1.5 * M + 4.8),
  };

  /* ==========================================================================
   * 2. DATOS REALES (con su fuente)
   * ========================================================================== */
  const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const LLUVIA_9120 = [79.6, 91.9, 141.1, 196.6, 173.9, 98.3, 95.6, 87.0, 119.5, 143.6, 149.6, 91.1];
  const LLUVIA_8110 = [81.2, 89.9, 133.3, 179.1, 171.9, 105.9, 102.7, 98.2, 131.0, 158.2, 141.6, 89.7];
  const PROM_MES = LLUVIA_9120.reduce((a, b) => a + b, 0) / 12;   // ≈ 122,3 mm
  const TEMP_MES = [24.7, 24.9, 24.6, 24.3, 24.3, 24.2, 24.6, 24.5, 24.5, 23.7, 24.0, 24.3];
  const FUENTE = {
    lluvia: 'IDEAM, estación Palmasola (26100830, Cartago, 940 m), normal 1991-2020',
    lluvia81: 'IDEAM, estación Palmasola, normal 1981-2010',
    temp: 'IDEAM, estación Zaragoza-AUT (26105250, 943 m), promedio de datos horarios 2005-2023 (no es una normal oficial)',
    dia: 'IDEAM, estación Zaragoza-AUT: día medio de septiembre de 2026',
    normales: 'IDEAM, normales 1991-2020',
    oni: 'NOAA Climate Prediction Center, Oceanic Niño Index (ONI)',
    sismos: 'USGS Earthquake Catalog (ComCat), M ≥ 4 a 200 km de Cartago desde 1970',
    clima: 'Open-Meteo (modelo de pronóstico, no es una medición)',
  };
  /** Lugares de referencia para el deslizador de altitud. */
  const LUGARES = [
    { nombre: 'Nivel del mar', z: 0, ico: '🌊' },
    { nombre: 'Cartago', z: 917, ico: '🏙️', real: '24,3 °C (IDEAM, Zaragoza-AUT a 943 m, promedio 2005-2023)' },
    { nombre: 'Manizales', z: 2104, ico: '☕', real: '17,3 °C (IDEAM, La Nubia, normal 1991-2020)' },
    { nombre: 'Bogotá', z: 2547, ico: '🏛️', real: '13,9 °C (IDEAM, El Dorado, normal 1991-2020)' },
    { nombre: 'Nevado del Ruiz', z: 5321, ico: '🏔️' },
  ];

  /* ==========================================================================
   * 3. UTILIDADES DE FORMATO, DOM Y DIBUJO
   * ========================================================================== */
  const num = (x, d = 1) => (typeof Geo !== 'undefined' ? Geo.fmtNum(x, d) : Number(x).toFixed(d).replace('.', ','));
  const cien = (x, d = 2) => (typeof Geo !== 'undefined' ? Geo.fmtCientifico(x, d) : Number(x).toExponential(d));
  /** Número con coma decimal para LaTeX (1{,}5). */
  const tn = (x, d = 1) => num(x, d).replace(/\./g, '\\,').replace(',', '{,}');
  /** Dibuja con KaTeX las ecuaciones de un elemento (si Modos y KaTeX están disponibles). */
  const tex = (el) => { if (typeof Modos !== 'undefined' && Modos.tex) Modos.tex(el); };
  const sig = (x, d = 1) => (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x), d);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const fuente = (txt) => `<span class="ed-fuente">Fuente: ${txt}</span>`;
  function horaTexto(h) {
    const hh = ((h % 24) + 24) % 24, H = Math.floor(hh), m = Math.round((hh - H) * 60) % 60;
    const h12 = H % 12 === 0 ? 12 : H % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${H < 12 ? 'a. m.' : 'p. m.'}`;
  }

  /** Deslizador accesible con <label> y <output>. */
  function deslizador(id, etiqueta, min, max, paso, valor) {
    return `<label class="ed-control" for="${id}"><span class="ed-control-et">${etiqueta}</span>
      <input type="range" id="${id}" min="${min}" max="${max}" step="${paso}" value="${valor}">
      <output for="${id}" id="${id}-out"></output></label>`;
  }
  /**
   * Conecta un deslizador: escribe el valor formateado y llama alCambiar(v).
   * fijar(v) usa el valor recibido tal cual (el <input> real lo redondearía al
   * `step` y las animaciones de paso fino se quedarían quietas); el pulgar solo
   * se mueve para acompañar.
   */
  function conectar(raiz, id, formato, alCambiar) {
    const inp = raiz.querySelector(`#${id}`), out = raiz.querySelector(`#${id}-out`);
    const mn = parseFloat(inp.min), mx = parseFloat(inp.max);
    let ultimo = '', ultPct = '';
    const aplicar = (v) => {
      const txt = formato(v); if (txt !== ultimo) { out.textContent = txt; ultimo = txt; }
      // Relleno del riel hasta el pulgar (variable CSS --ed-pct)
      const pct = Number.isFinite(mn) && mx > mn ? `${(clamp((v - mn) / (mx - mn), 0, 1) * 100).toFixed(1)}%` : '';
      if (pct && pct !== ultPct && inp.style?.setProperty) { inp.style.setProperty('--ed-pct', pct); ultPct = pct; }
      alCambiar(v);
    };
    inp.addEventListener('input', () => {
      aplicar(parseFloat(inp.value));
      // Pequeño «latido» del valor cuando lo mueve el usuario
      if (out.classList) { out.classList.remove('ed-pulso'); void out.offsetWidth; out.classList.add('ed-pulso'); }
    });
    aplicar(parseFloat(inp.value));
    return { fijar(v) { inp.value = v; aplicar(v); } };
  }

  /**
   * Plano cartesiano interactivo (js/plano.js, estilo GeoGebra) si está
   * disponible; si no, devuelve null y la sección conserva sus dibujos propios.
   */
  function planoEn(cont, opciones) {
    if (typeof Plano === 'undefined' || !Plano.crear || !cont) return null;
    const caja = cont.parentElement;            // la tarjeta se muestra ANTES de crear el plano (para que mida su ancho)
    if (caja) caja.hidden = false;
    try { return Plano.crear(cont, opciones); } catch (e) { console.warn('[modo-educativo] Plano:', e); if (caja) caja.hidden = true; return null; }
  }
  const quitar = (h) => { try { h?.quitar?.(); } catch { /* ya no existe */ } };
  /** Tarjeta (oculta hasta que Plano exista) donde se monta un plano. */
  const tarjetaPlano = (titulo, ayuda) => `<div class="ed-tarjeta ed-plano-tarjeta" data-ed="plano-caja" hidden>
      <h3>📈 ${titulo} <span class="ed-etq-dato ed-etq-int">interactivo</span></h3>
      <div class="ed-plano" data-ed="plano"></div>
      <p class="ed-nota-sim">${ayuda}</p></div>`;

  /** Celular o tableta táctil: menos resolución y menos partículas (rendimiento). */
  const MOVIL = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || matchMedia('(max-width: 760px)').matches);
  /** Cantidad de partículas según el dispositivo. */
  const cant = (n) => Math.max(4, Math.round(n * (MOVIL ? 0.6 : 1)));
  /**
   * Lienzo animado con buen rendimiento:
   *  · ctx.animar (requestAnimationFrame) vigila ESTE lienzo: sin cuadros si está fuera de pantalla,
   *    si la pestaña está oculta o si el modo está minimizado;
   *  · el tamaño se mide solo con ResizeObserver (no en cada cuadro); DPR máx. 2 (1,5 en celular).
   */
  function animarLienzo(cx, canvas, dibujar) {
    const L = { g: canvas.getContext('2d'), w: 0, h: 0 };
    const medir = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(MOVIL ? 1.5 : 2, window.devicePixelRatio || 1);
      L.w = w; L.h = h; L.dpr = dpr;
      const W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    };
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(medir).observe(canvas);
    medir();
    cx.animar((t, dt) => {
      if (!L.w) { medir(); if (!L.w) return; }
      const { w, h, dpr } = L;
      L.g.setTransform(dpr, 0, 0, dpr, 0, 0);
      L.g.clearRect(0, 0, w, h);
      // Diagnóstico opcional (consola): window.__edMedir = (lienzo, ms) => {…}
      if (typeof window.__edMedir === 'function') { const t0 = performance.now(); dibujar(L.g, w, h, t / 1000, dt); window.__edMedir(canvas, performance.now() - t0); }
      else dibujar(L.g, w, h, t / 1000, dt);
    }, canvas);
    return L;
  }

  /* ---- Primitivas de dibujo ---- */
  function texto(g, s, x, y, o = {}) {
    g.save();
    g.font = `${o.peso || 600} ${o.tam || 12}px Inter, system-ui, sans-serif`;
    g.fillStyle = o.color || '#e2e8f0';
    g.textAlign = o.alinear || 'left';
    g.textBaseline = o.base || 'middle';
    if (o.sombra) { g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 4; }
    g.fillText(s, x, y);
    g.restore();
  }
  function nube(g, x, y, s, alfa = 1, color = '255,255,255') {
    g.save();
    g.fillStyle = `rgba(${color},${alfa})`;
    [[0, 0, 1], [-0.9, 0.25, 0.7], [0.9, 0.25, 0.75], [-0.4, -0.45, 0.75], [0.45, -0.35, 0.65]].forEach(([dx, dy, r]) => {
      g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); g.fill();
    });
    g.fillRect(x - 1.6 * s, y + 0.2 * s, 3.2 * s, 0.75 * s);
    g.restore();
  }
  function flecha(g, x1, y1, x2, y2, color, ancho = 2, punta = 7) {
    const a = Math.atan2(y2 - y1, x2 - x1);
    g.save();
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = ancho; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - Math.cos(a) * punta * 0.6, y2 - Math.sin(a) * punta * 0.6); g.stroke();
    g.beginPath(); g.moveTo(x2, y2);
    g.lineTo(x2 - punta * Math.cos(a - 0.45), y2 - punta * Math.sin(a - 0.45));
    g.lineTo(x2 - punta * Math.cos(a + 0.45), y2 - punta * Math.sin(a + 0.45));
    g.closePath(); g.fill();
    g.restore();
  }
  function rotuloEsquema(g, w, s = 'esquema cualitativo') {
    g.save();
    g.font = '700 10px Inter, system-ui, sans-serif';
    const tw = g.measureText(s.toUpperCase()).width;
    g.fillStyle = 'rgba(167,139,250,0.22)';
    g.beginPath(); g.roundRect ? g.roundRect(w - tw - 22, 8, tw + 14, 18, 9) : g.rect(w - tw - 22, 8, tw + 14, 18); g.fill();
    g.fillStyle = '#ddd6fe'; g.textBaseline = 'middle'; g.fillText(s.toUpperCase(), w - tw - 15, 17.5);
    g.restore();
  }
  /** Generador pseudoaleatorio con semilla (las escenas se ven igual en cada carga). */
  function azar(semilla = 7) { let s = semilla; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

  /* ---- Acabado «premium» (paleta noche: #17334a → #081929 → #020912, aguamarina #76eddb, dorado #ffca80, azul #79cfff) ---- */
  const TIPO = 'Inter, system-ui, sans-serif';
  /** Texto con halo oscuro: se lee sobre cualquier fondo sin tapar lo de debajo. Devuelve el ancho. */
  function halo(g, s, x, y, o = {}) {
    g.save();
    g.font = `${o.peso || 700} ${o.tam || 11}px ${TIPO}`;
    const tw = g.measureText(s).width, al = o.alinear || 'left';
    // Rótulo medido: nunca se sale del lienzo
    if (o.w) { const x0 = al === 'center' ? x - tw / 2 : al === 'right' ? x - tw : x; const xc = clamp(x0, 4, o.w - tw - 4); x += xc - x0; }
    g.textAlign = al; g.textBaseline = o.base || 'middle';
    g.lineJoin = 'round'; g.lineWidth = o.grosor || 3.4; g.strokeStyle = o.halo || 'rgba(2,9,18,0.88)';
    g.strokeText(s, x, y);
    g.fillStyle = o.color || '#e8f1f8'; g.fillText(s, x, y);
    g.restore();
    return tw;
  }
  /** Etiqueta de cristal con borde del color. Devuelve el ancho. */
  function chip(g, s, x, y, o = {}) {
    g.save();
    g.font = `800 ${o.tam || 10.5}px ${TIPO}`;
    const an = g.measureText(s).width + 16, al = (o.tam || 10.5) + 9;
    let x0 = o.alinear === 'left' ? x : o.alinear === 'right' ? x - an : x - an / 2;
    if (o.w) x0 = clamp(x0, 4, o.w - an - 4);
    g.beginPath(); g.roundRect ? g.roundRect(x0, y - al / 2, an, al, al / 2) : g.rect(x0, y - al / 2, an, al);
    g.fillStyle = o.fondo || 'rgba(4,14,26,0.86)'; g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 8; g.fill();
    g.shadowBlur = 0; g.strokeStyle = o.color || '#76eddb'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = o.color || '#76eddb'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(s, x0 + an / 2, y + 0.5);
    g.restore();
    return an;
  }
  /** Fondo azul noche con foco suave, polvo de estrellas y viñeta. */
  function fondoNoche(g, w, h, t, polvo, foco = [0.3, 0.25]) {
    const R = g.createRadialGradient(w * foco[0], h * foco[1], 0, w * foco[0], h * foco[1], Math.max(w, h) * 0.95);
    R.addColorStop(0, '#17334a'); R.addColorStop(0.5, '#081929'); R.addColorStop(1, '#020912');
    g.fillStyle = R; g.fillRect(0, 0, w, h);
    if (polvo) polvo.forEach(([x, y, f]) => { g.fillStyle = `rgba(200,230,255,${0.12 + 0.3 * Math.abs(Math.sin(t * 0.7 + f * 11))})`; g.fillRect(x * w, y * h, 1.4, 1.4); });
  }
  function vineta(g, w, h, fuerza = 0.55) {
    const V = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.8);
    V.addColorStop(0, 'rgba(0,0,0,0)'); V.addColorStop(1, `rgba(0,0,0,${fuerza})`);
    g.fillStyle = V; g.fillRect(0, 0, w, h);
  }
  /** Sombra de contacto elíptica (sin ella los objetos flotan). */
  function sombraSuelo(g, x, y, rx, ry, a = 0.45) {
    const S = g.createRadialGradient(x, y, 0, x, y, rx);
    S.addColorStop(0, `rgba(0,0,0,${a})`); S.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y);
    g.fillStyle = S; g.beginPath(); g.arc(x, y, rx, 0, Math.PI * 2); g.fill(); g.restore();
  }
  /** Seguimiento exponencial (muelle amortiguado sencillo): nada se mueve de golpe. */
  const seguir = (a, b, dt, k = 6) => a + (b - a) * (1 - Math.exp(-dt * k));

  /**
   * Nube con volumen: bolas con luz desde arriba a la izquierda y base plana más oscura.
   * tono 0 = cúmulo blanco de buen tiempo · 1 = gris de tormenta.
   */
  const cacheFondos = new WeakMap();
  /** Capa fija del lienzo pintada una vez fuera de pantalla; se rehace solo si cambian el tamaño o la clave. */
  function capaFija(g, w, h, clave, pintar) {
    const esc = g.getTransform ? g.getTransform().a : 1;
    let m = cacheFondos.get(g.canvas); if (!m) { m = new Map(); cacheFondos.set(g.canvas, m); }
    const id = `${clave}|${w}|${h}|${esc}`, nombre = String(clave).split('|')[0];
    let c = m.get(nombre);
    if (!c || c.idCapa !== id) {
      c = document.createElement('canvas'); c.width = Math.ceil(w * esc); c.height = Math.ceil(h * esc);
      const cg = c.getContext('2d'); cg.scale(esc, esc); pintar(cg, w, h); c.idCapa = id; m.set(nombre, c);
    }
    g.drawImage(c, 0, 0, w, h);
  }
  const cacheNubes = new Map();
  /** Nube con caché: se dibuja una vez en un lienzo fuera de pantalla y luego solo se copia (rendimiento). */
  function nubeBella(g, x, y, s, alfa = 1, tono = 0) {
    if (s < 2) return;
    const esc = Math.round((g.getTransform ? g.getTransform().a : 1) * 4) / 4 || 1;
    const sR = Math.round(s * 2) / 2, tR = Math.round(tono * 10) / 10, clave = `${sR}|${tR}|${esc}`;
    let spr = cacheNubes.get(clave);
    if (!spr) {
      if (cacheNubes.size > 160) cacheNubes.clear();
      const W = 4.2 * sR, H = 2.5 * sR;
      spr = document.createElement('canvas');
      spr.width = Math.ceil(W * esc); spr.height = Math.ceil(H * esc);
      const c = spr.getContext('2d'); c.scale(esc, esc);
      nubeBellaDirecta(c, 2.1 * sR, 1.65 * sR, sR, 1, tR);
      spr.W = W; spr.H = H; cacheNubes.set(clave, spr);
    }
    g.save(); g.globalAlpha *= alfa;
    g.drawImage(spr, x - 2.1 * sR, y - 1.65 * sR, spr.W, spr.H);
    g.restore();
  }
  function nubeBellaDirecta(g, x, y, s, alfa = 1, tono = 0) {
    const mez = (a, b) => a.map((v, i) => Math.round(lerp(v, b[i], tono)));
    const cl = mez([255, 255, 255], [196, 206, 220]), os = mez([146, 170, 196], [58, 70, 90]);
    g.save(); g.globalAlpha *= alfa;
    [[0, -0.55, 0.78], [-0.85, -0.1, 0.62], [0.85, -0.05, 0.66], [-0.4, -0.95, 0.55], [0.4, -0.85, 0.6], [-1.45, 0.2, 0.42], [1.45, 0.22, 0.45]].forEach(([dx, dy, r]) => {
      const bx = x + dx * s, by = y + dy * s, R = r * s;
      const G = g.createRadialGradient(bx - R * 0.35, by - R * 0.45, R * 0.08, bx, by, R);
      G.addColorStop(0, `rgb(${cl})`); G.addColorStop(0.65, `rgb(${cl.map((c, i) => Math.round(lerp(c, os[i], 0.4)))})`); G.addColorStop(1, `rgb(${os})`);
      g.fillStyle = G; g.beginPath(); g.arc(bx, by, R, 0, Math.PI * 2); g.fill();
    });
    const B = g.createLinearGradient(0, y - s * 0.05, 0, y + s * 0.5);
    B.addColorStop(0, `rgba(${os},0)`); B.addColorStop(1, `rgba(${os.map((c) => Math.round(c * 0.8))},0.95)`);
    g.fillStyle = B; g.beginPath(); g.ellipse(x, y + 0.18 * s, 1.8 * s, 0.32 * s, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  /** Cumulonimbo: torre de nubes con yunque arriba (base en y, altura «alto»). */
  function cumulonimbo(g, x, y, alto, s, alfa = 1) {
    const yTop = y - alto;
    g.save(); g.globalAlpha *= alfa;
    const Y = g.createLinearGradient(0, yTop - s * 0.5, 0, yTop + s * 0.6);
    Y.addColorStop(0, '#f6f9fc'); Y.addColorStop(1, '#8ea2b9');
    g.fillStyle = Y; g.beginPath(); g.ellipse(x + s * 0.5, yTop + s * 0.1, s * 2.7, s * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    const n = Math.max(2, Math.round(alto / (s * 0.85)));
    for (let i = n; i >= 0; i--) nubeBella(g, x + Math.sin(i * 1.7) * s * 0.18, lerp(y, yTop + s * 0.45, i / n), s * (1.05 - 0.3 * i / n), alfa, lerp(0.85, 0.15, i / n));
  }
  /** Palmera en silueta (tronco curvo y hojas). */
  function palma(g, x, y, s) {
    g.save(); g.strokeStyle = '#2b2418'; g.lineCap = 'round';
    g.lineWidth = Math.max(1.5, s * 0.14); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 0.25, y - s * 0.6, x + s * 0.1, y - s); g.stroke();
    g.strokeStyle = '#1f5a34'; g.lineWidth = Math.max(1.2, s * 0.1);
    [-2.6, -2.0, -1.2, -0.5, 0.2].forEach((a) => { g.beginPath(); g.moveTo(x + s * 0.1, y - s); g.quadraticCurveTo(x + s * 0.1 + Math.cos(a) * s * 0.5, y - s + Math.sin(a) * s * 0.5 - s * 0.1, x + s * 0.1 + Math.cos(a) * s * 0.75, y - s + Math.sin(a) * s * 0.4 + s * 0.2); g.stroke(); });
    g.restore();
  }
  /** Rayo con resplandor (duración la controla quien llama). */
  function rayoDe(g, x, y0, y1, semilla) {
    const r = azar(semilla);
    g.save(); g.strokeStyle = 'rgba(255,255,255,0.95)'; g.shadowColor = '#bfe8ff'; g.shadowBlur = 14; g.lineWidth = 1.8; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x, y0);
    let xx = x; for (let k = 1; k <= 7; k++) { xx += (r() - 0.5) * 16; g.lineTo(xx, lerp(y0, y1, k / 7)); }
    g.stroke(); g.restore();
  }

  /**
   * «Figura en detalle»: si existe figuras/<archivo> (otra parte del proyecto),
   * inserta un iframe perezoso antes del pie de la sección; si no existe, nada.
   */
  function figuraDetalle(s, archivo, titulo) {
    const caja = document.createElement('div');
    caja.className = 'ed-figura-caja';
    s.insertBefore(caja, s.querySelector('.ed-pie'));
    if (typeof fetch !== 'function') return;
    const nombre = archivo.replace(/\.html$/, '');
    escucharAltoFiguras();
    const poner = () => { caja.innerHTML = `<h3 class="ed-bloque-tit">🔍 Figura en detalle</h3><iframe class="ed-figura" data-fig="${nombre}" style="width:100%;border:0" scrolling="no" loading="lazy" src="figuras/${archivo}" title="${titulo}"></iframe>`; };
    // 1.º el índice de la carpeta (evita errores 404 en la consola); si el servidor no lo ofrece, HEAD al archivo.
    indiceFiguras().then((html) => {
      if (html != null) { if (html.includes(`"${archivo}"`)) poner(); return; }
      return fetch(`figuras/${archivo}`, { method: 'HEAD', cache: 'no-store' }).then((r) => { if (r.ok) poner(); });
    }).catch(() => { /* sin figura: no se muestra nada */ });
  }
  /** Una sola vez: cada figura avisa su alto (postMessage) y el iframe se ajusta sin barra interna. */
  let escuchandoFiguras = false;
  function escucharAltoFiguras() {
    if (escuchandoFiguras) return;
    escuchandoFiguras = true;
    addEventListener('message', (e) => {
      const d = e.data;
      if (e.origin === location.origin && d && d.tipo === 'figura-alto' && typeof d.nombre === 'string' && Number.isFinite(+d.alto)) {
        const f = document.querySelector(`iframe[data-fig="${CSS.escape(d.nombre)}"]`);
        if (f) f.style.height = `${Math.round(+d.alto)}px`;
      }
    });
  }
  let promIndice = null;
  /** Texto del índice de figuras/ (servidor estático con listado) o null si no hay listado. */
  const indiceFiguras = () => (promIndice ||= fetch('figuras/', { cache: 'no-store' })
    .then((r) => (r.ok ? r.text() : null)).then((t) => (t && /Directory listing|Index of/i.test(t) ? t : null)).catch(() => null));

  /** Barra de una simulación: ▶/⏸, reinicio y estado en vivo. */
  const barraSim = (txtPlay = '▶ Reproducir') => `<div class="ed-barra-sim"><button type="button" class="ed-mini ed-mini-fuerte" data-ed="play">${txtPlay}</button><button type="button" class="ed-mini" data-ed="reiniciar">↺ Reiniciar</button><span class="ed-estado" data-ed="estado" aria-live="off"></span></div>`;

  /* ==========================================================================
   * 4. COMPONENTES: sección estándar y pregunta rápida
   * ========================================================================== */
  /** Número de la sección según su lugar en SECCIONES (la portada es la 1). */
  const numDe = (id) => Math.max(1, SECCIONES.findIndex((x) => x.id === id) + 1);

  /**
   * Sección estándar del cuaderno. Orden pensado para quien sabe muy poco:
   *   1. «Piénsalo así» (comparaciones cotidianas)  2. Idea clave + simulación
   *   3. Teoría en tarjetas a todo el ancho         4. «Ahora tú» (actividades)
   *   5. ¿Sabías que…? + pregunta rápida            6. «Para ir más allá» (fórmulas, plegable)
   *   7. «Lo que aprendí»
   * o = { id, icono, kicker, titulo, cotidiano[], idea, extra, sim, teoria[], despues,
   *       actividades, sabias, pregunta, formula, mas, aprendi[] }
   */
  /** Pone la sección en su lugar: reemplaza el marcador de montaje perezoso si existe. */
  function colocar(cuerpo, s) {
    const ph = [...cuerpo.children].find((n) => n.id === s.id && n.classList.contains('ed-pend'));
    if (ph) { if (ph.dataset.seccion) s.dataset.seccion = ph.dataset.seccion; ph.replaceWith(s); } else cuerpo.appendChild(s);
  }
  function seccion(cuerpo, o) {
    const s = document.createElement('section');
    s.id = `educativo-${o.id}`;
    s.className = `ed-sec ed-t-${o.id}`;
    s.setAttribute('aria-labelledby', `educativo-${o.id}-h`);
    const cot = (o.cotidiano || []).map((c) => `<div class="ed-cot-item"><span class="ed-cot-ico" aria-hidden="true">${c.ico}</span><div><b>${c.t}</b><p>${c.d}</p></div></div>`).join('');
    const teo = (o.teoria || []).map((c) => `<article class="ed-teo ${c.clase || ''}"><h3><span aria-hidden="true">${c.ico}</span> ${c.t}</h3>${c.html}</article>`).join('');
    const hayMas = o.formula || o.mas;
    s.innerHTML = `
      <header class="ed-sec-cab">
        <span class="ed-num" aria-hidden="true">${o.num || numDe(o.id)}</span>
        <div><p class="ed-kicker">${o.icono} ${o.kicker}</p><h2 id="educativo-${o.id}-h">${o.titulo}</h2></div>
      </header>
      ${cot ? `<div class="ed-cotidiano" role="group" aria-label="Piénsalo así"><h3 class="ed-cot-tit">🏠 Piénsalo así</h3><div class="ed-cot-rej">${cot}</div></div>` : ''}
      <div class="ed-rejilla">
        <div class="ed-teoria">
          <div class="ed-idea"><h3>💡 Idea clave</h3>${o.idea}</div>
          ${o.extra || ''}
        </div>
        <figure class="ed-sim">${o.sim}</figure>
      </div>
      ${teo ? `<div class="ed-teo-bloque"><h3 class="ed-bloque-tit">📖 Para entender mejor</h3><div class="ed-teo-rej">${teo}</div></div>` : ''}
      ${o.despues || ''}
      ${o.actividades ? `<div class="ed-actividades"><h3 class="ed-bloque-tit">✋ Ahora tú</h3><div class="ed-act-rej">${o.actividades}</div></div>` : ''}
      <div class="ed-pie">
        <aside class="ed-sabias"><h3>🔎 ¿Sabías que…?</h3><div class="ed-sabias-txt">${o.sabias || ''}</div></aside>
        <div class="ed-quiz" role="group" aria-label="Pregunta rápida"></div>
      </div>
      ${hayMas ? `<details class="ed-mas"><summary><span>🧮 Para ir más allá</span><small>fórmulas, supuestos y gráficas para quien quiera más</small></summary>
        <div class="ed-mas-cuerpo">${o.formula ? `<div class="ed-formula" role="group" aria-label="Fórmula">${o.formula}</div>` : ''}${o.mas || ''}</div></details>` : ''}
      ${o.aprendi ? `<div class="ed-aprendi"><h3>✅ Lo que aprendí</h3><ul>${o.aprendi.map((x) => `<li>${x}</li>`).join('')}</ul></div>` : ''}`;
    colocar(cuerpo, s);
    if (o.pregunta) pregunta(s.querySelector('.ed-quiz'), o.pregunta, { reintentar: true, titulo: '⚡ Pregunta rápida' });
    return s;
  }

  /* ---------- Componentes de actividad (todos funcionan con ratón, dedo y teclado) ---------- */

  /** Palabra nueva: botón en el texto que despliega su significado en línea (sin ventanas flotantes). */
  const pal = (t, def) => `<button type="button" class="ed-pal" aria-expanded="false" data-def="${def.replace(/"/g, '&quot;')}">${t}</button>`;

  /** Tarjetas que se voltean (CSS 3D). items = [{ ico, t, frente, dorso }] */
  const voltear = (titulo, items, ayuda = 'Toca cada tarjeta para darle la vuelta.') => `<div class="ed-act ed-act-ancha">
      <h4>🔄 ${titulo}</h4><p class="ed-act-ayuda">${ayuda}</p>
      <div class="ed-flip-rej">${items.map((x) => `<button type="button" class="ed-flip" aria-pressed="false">
        <span class="ed-flip-in"><span class="ed-flip-cara ed-flip-frente"><span class="ed-flip-ico" aria-hidden="true">${x.ico}</span><b>${x.t}</b>${x.frente ? `<small>${x.frente}</small>` : ''}<i class="ed-flip-pista">toca para voltear ↻</i></span>
        <span class="ed-flip-cara ed-flip-dorso"><b>${x.t}</b><span>${x.dorso}</span></span></span></button>`).join('')}</div></div>`;

  /** Contenedor vacío para una actividad que se monta después con JS. */
  const hueco = (clave, ancha = false) => `<div class="ed-act${ancha ? ' ed-act-ancha' : ''}" data-act="${clave}"></div>`;

  /**
   * Verdadero o falso (o dos etiquetas cualesquiera) con explicación inmediata.
   * items = [{ a: afirmación, v: true|false, e: explicación }]; et = ['Verdadero', 'Falso']
   */
  function vf(cont, titulo, items, et = ['✔ Verdadero', '✘ Falso']) {
    if (!cont) return;
    let bien = 0, hechas = 0;
    cont.innerHTML = `<h4>☑️ ${titulo}</h4><p class="ed-act-ayuda">Elige una opción en cada frase. <span class="ed-vf-marca" aria-live="polite">0 de ${items.length}</span></p>
      <ol class="ed-vf-lista">${items.map((x, i) => `<li class="ed-vf-item" data-i="${i}"><p>${x.a}</p>
        <div class="ed-vf-bots"><button type="button" class="ed-mini" data-r="1">${et[0]}</button><button type="button" class="ed-mini" data-r="0">${et[1]}</button></div>
        <p class="ed-vf-fb" aria-live="polite"></p></li>`).join('')}</ol>
      <button type="button" class="ed-mini" data-a="otra">↺ Empezar de nuevo</button>`;
    const marca = cont.querySelector('.ed-vf-marca');
    cont.querySelectorAll('.ed-vf-item').forEach((li) => {
      const x = items[+li.dataset.i];
      li.querySelectorAll('[data-r]').forEach((b) => {
        b.onclick = () => {
          const ok = (b.dataset.r === '1') === x.v;
          li.querySelectorAll('[data-r]').forEach((y) => { y.disabled = true; });
          b.classList.add(ok ? 'ed-sel-ok' : 'ed-sel-mal');
          li.classList.add(ok ? 'ed-vf-ok' : 'ed-vf-mal');
          li.querySelector('.ed-vf-fb').innerHTML = `<b>${ok ? '¡Bien!' : 'Ojo:'}</b> ${x.e}`;
          hechas++; if (ok) bien++;
          marca.textContent = `${hechas} de ${items.length} · ${bien} correctas`;
          tex(li);
        };
      });
    });
    cont.querySelector('[data-a="otra"]').onclick = () => vf(cont, titulo, items, et);
  }

  /**
   * Ordenar arrastrando (eventos de puntero: ratón y dedo) o con los botones ↑ ↓.
   * items en el ORDEN CORRECTO; se muestran mezclados.
   */
  function ordenar(cont, titulo, ayuda, items, semilla = 5) {
    if (!cont) return;
    const rnd = azar(semilla);
    const mezclar = () => {
      let o;
      do { o = items.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } } while (o.every((v, i) => v === i));
      return o;
    };
    cont.innerHTML = `<h4>🧩 ${titulo}</h4><p class="ed-act-ayuda">${ayuda} <span class="ed-ord-como">Arrastra desde ⠿ o usa ↑ ↓.</span></p>
      <ol class="ed-ord-lista"></ol>
      <div class="ed-act-pie"><button type="button" class="ed-mini ed-mini-fuerte" data-a="ver">✔ Comprobar</button><button type="button" class="ed-mini" data-a="mezclar">↺ Mezclar</button></div>
      <p class="ed-act-fb" aria-live="polite"></p>`;
    const lista = cont.querySelector('.ed-ord-lista'), fb = cont.querySelector('.ed-act-fb');
    const pintar = (orden) => {
      lista.innerHTML = orden.map((k) => `<li class="ed-ord-item" data-k="${k}"><span class="ed-ord-asa" aria-hidden="true">⠿</span><span class="ed-ord-txt">${items[k]}</span>
        <span class="ed-ord-bots"><button type="button" class="ed-ord-b" data-m="-1" aria-label="Subir">↑</button><button type="button" class="ed-ord-b" data-m="1" aria-label="Bajar">↓</button></span></li>`).join('');
      fb.textContent = ''; fb.className = 'ed-act-fb';
    };
    const limpiar = () => { lista.querySelectorAll('.ed-ord-item').forEach((li) => li.classList.remove('ed-bien', 'ed-malo')); fb.textContent = ''; fb.className = 'ed-act-fb'; };
    lista.addEventListener('click', (e) => {
      const b = e.target.closest('.ed-ord-b'); if (!b) return;
      const li = b.closest('li'), m = +b.dataset.m;
      if (m < 0 && li.previousElementSibling) lista.insertBefore(li, li.previousElementSibling);
      else if (m > 0 && li.nextElementSibling) lista.insertBefore(li.nextElementSibling, li);
      limpiar(); b.focus();
    });
    // Arrastre: el elemento cambia de lugar en la lista mientras se mueve el puntero.
    // Los oyentes de movimiento y suelta van en window: así se suelta bien aunque el
    // dedo o el ratón salgan de la lista (insertBefore puede perder la captura).
    let arr = null;
    const mover = (e) => {
      if (!arr) return;
      e.preventDefault();
      const otros = [...lista.children].filter((x) => x !== arr);
      const antes = otros.find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      if (antes) { if (arr.nextElementSibling !== antes) lista.insertBefore(arr, antes); } else if (lista.lastElementChild !== arr) lista.appendChild(arr);
    };
    const soltar = () => {
      if (arr) { arr.classList.remove('ed-arrastrando'); arr = null; }
      window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', soltar); window.removeEventListener('pointercancel', soltar);
    };
    lista.addEventListener('pointerdown', (e) => {
      const li = e.target.closest('.ed-ord-item');
      if (!li || e.target.closest('button') || e.button > 0) return;
      if (e.pointerType !== 'mouse' && !e.target.closest('.ed-ord-asa')) return;   // en táctil solo desde el asa: la página sigue desplazándose
      e.preventDefault();
      soltar();
      arr = li; li.classList.add('ed-arrastrando'); limpiar();
      window.addEventListener('pointermove', mover, { passive: false }); window.addEventListener('pointerup', soltar); window.addEventListener('pointercancel', soltar);
    });
    cont.querySelector('[data-a="ver"]').onclick = () => {
      const lis = [...lista.children]; let n = 0;
      lis.forEach((li, i) => { const ok = +li.dataset.k === i; if (ok) n++; li.classList.toggle('ed-bien', ok); li.classList.toggle('ed-malo', !ok); });
      fb.className = `ed-act-fb ${n === lis.length ? 'ed-fb-ok' : 'ed-fb-mal'}`;
      fb.innerHTML = n === lis.length ? '<b>🎉 ¡Perfecto!</b> Todo está en su lugar.' : `<b>${n} de ${lis.length}</b> en su lugar. Los marcados en rojo deben moverse: inténtalo otra vez.`;
    };
    cont.querySelector('[data-a="mezclar"]').onclick = () => pintar(mezclar());
    pintar(mezclar());
  }

  /** Botón ▶/⏸ que alterna st.play y su texto. */
  function botonPlay(b, st, txtPlay, txtPausa = '⏸ Pausar') {
    if (!b) return;
    const pintar = () => { b.textContent = st.play ? txtPausa : txtPlay; b.setAttribute('aria-pressed', String(!!st.play)); };
    b.onclick = () => { st.play = !st.play; pintar(); };
    pintar();
    return pintar;
  }

  /** Clics delegados de todo el cuaderno: palabras nuevas y tarjetas que se voltean. */
  function delegar(cuerpo) {
    cuerpo.addEventListener('click', (e) => {
      const p = e.target.closest('.ed-pal');
      if (p) {
        const abierto = p.getAttribute('aria-expanded') === 'true';
        const sig2 = p.nextElementSibling;
        if (abierto && sig2?.classList.contains('ed-pal-def')) sig2.remove();
        else { const d = document.createElement('span'); d.className = 'ed-pal-def'; d.innerHTML = `<b>Palabra nueva:</b> ${p.dataset.def}`; p.after(d); }
        p.setAttribute('aria-expanded', String(!abierto));
        return;
      }
      const f = e.target.closest('.ed-flip');
      if (f) { const v = f.classList.toggle('ed-volteada'); f.setAttribute('aria-pressed', String(v)); }
    });
  }

  /**
   * Pregunta de opción múltiple con retroalimentación inmediata.
   * q = { enunciado, opciones[], correcta, explicacion }
   */
  function pregunta(cont, q, o = {}) {
    const pintar = () => {
      cont.innerHTML = `${o.titulo ? `<h3>${o.titulo}</h3>` : ''}
        <p class="ed-q-enun">${q.enunciado}</p>
        <div class="ed-q-ops">${q.opciones.map((op, i) => `<button type="button" class="ed-q-op" data-i="${i}"><span class="ed-q-letra">${'ABCD'[i]}</span><span>${op}</span></button>`).join('')}</div>
        <div class="ed-q-fb" aria-live="polite"></div>`;
      cont.querySelectorAll('.ed-q-op').forEach((b) => {
        b.onclick = () => {
          const i = +b.dataset.i, ok = i === q.correcta;
          cont.querySelectorAll('.ed-q-op').forEach((x) => {
            x.disabled = true;
            if (+x.dataset.i === q.correcta) x.classList.add('ed-ok');
          });
          if (!ok) b.classList.add('ed-mal');
          const fb = cont.querySelector('.ed-q-fb');
          fb.className = `ed-q-fb ${ok ? 'ed-fb-ok' : 'ed-fb-mal'}`;
          fb.innerHTML = `<b>${ok ? '✔ ¡Correcto!' : '✘ No exactamente.'}</b> ${q.explicacion}
            ${o.reintentar ? '<button type="button" class="ed-mini ed-q-otra">↺ Intentar otra vez</button>' : ''}`;
          const otra = fb.querySelector('.ed-q-otra'); if (otra) otra.onclick = pintar;
          tex(fb);
          o.alResponder?.(ok);
        };
      });
      tex(cont);
    };
    pintar();
  }

  /* ==========================================================================
   * 5. SECCIÓN 1 — PORTADA
   * ========================================================================== */
  /** Índice de la portada: se deriva de SECCIONES (número y orden siempre coinciden). */
  const indice = () => SECCIONES.slice(1).map((x) => ({ id: x.id, ico: x.icono, t: x.largo || x.titulo, d: x.d || '' }));


  function seccionPortada(cuerpo, cx) {
    const s = document.createElement('section');
    s.id = 'educativo-portada';
    s.className = 'ed-sec ed-portada';
    s.innerHTML = `
      <div class="ed-heroe">
        <canvas class="ed-heroe-lienzo" aria-hidden="true"></canvas>
        <div class="ed-heroe-txt">
          <p class="ed-kicker">🎓 Cuaderno interactivo · Clima y sismos</p>
          <h2>Nuestro territorio,<br><span>nuestro laboratorio</span></h2>
          <p>Cartago está en un valle entre dos cordilleras, cerca del choque de tres placas tectónicas y a merced del océano Pacífico. Aquí aprenderás la física del aire, la lluvia y los temblores con <b>datos reales</b> de nuestra ciudad y <b>simulaciones</b> que tú controlas.</p>
          <p class="ed-como">🖐️ Mueve los deslizadores · 👀 observa · ✅ responde</p>
        </div>
      </div>
      <figure class="ed-lamina">
        <img src="assets/ilustraciones/modos/educativo-atmosfera-sismos.webp" width="1536" height="864" loading="lazy" decoding="async"
             alt="Diorama de un valle andino: nubes y ciclo del agua arriba, el río en el valle y ondas sísmicas que salen de una falla bajo tierra">
        <figcaption><b>Todo ocurre en el mismo valle:</b> el aire que sube y forma nubes, la lluvia que baja por el río y las ondas de un sismo bajo nuestros pies. En este cuaderno estudias cada parte por separado.
          <small>Ilustración (no a escala): Msc. Néstor Fabio Montoya Palacios con Gemini (Google AI Studio).</small></figcaption>
      </figure>
      <div class="ed-portada-rejilla">
        <div class="ed-tarjeta">
          <h3>📊 Cartago en números</h3>
          <table class="ed-tabla">
            <thead><tr><th scope="col">Magnitud</th><th scope="col">Valor</th><th scope="col">Fuente</th></tr></thead>
            <tbody>
              <tr><td>Altitud de la cabecera</td><td class="ed-n">≈ 917 m</td><td>cabecera municipal (valor de referencia)</td></tr>
              <tr><td>Presión atmosférica media</td><td class="ed-n">≈ 910 hPa</td><td>por altitud y red de estaciones del IDEAM</td></tr>
              <tr><td>Temperatura media</td><td class="ed-n">24,3 °C</td><td>${FUENTE.temp}</td></tr>
              <tr><td>Humedad relativa media</td><td class="ed-n">74,8 %</td><td>IDEAM, Zaragoza-AUT, 2005-2023</td></tr>
              <tr><td>Lluvia anual</td><td class="ed-n">≈ 1 468 mm</td><td>${FUENTE.lluvia} (suma de los 12 meses)</td></tr>
              <tr><td>Sismos M ≥ 4 a 200 km</td><td class="ed-n" data-ed="nsismos">—</td><td>${FUENTE.sismos}</td></tr>
              <tr><td>Índice ONI más reciente</td><td class="ed-n" data-ed="oni">—</td><td>${FUENTE.oni}</td></tr>
            </tbody>
          </table>
        </div>
        <nav class="ed-indice" aria-label="Índice del cuaderno">
          ${indice().map((x, i) => `<button type="button" class="ed-ind" data-ir="${x.id}"><span class="ed-ind-ico" aria-hidden="true">${x.ico}</span><span class="ed-ind-n">${i + 2}</span><b>${x.t}</b><small>${x.d}</small></button>`).join('')}
        </nav>
      </div>`;
    colocar(cuerpo, s);
    s.querySelectorAll('.ed-ind').forEach((b) => {
      b.onclick = () => document.getElementById(`educativo-${b.dataset.ir}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const refrescar = () => {
      const d = cx.datos || {};
      const feats = (d.sismos?.features || []).filter((f) => f.properties?.mag >= 4);
      s.querySelector('[data-ed="nsismos"]').textContent = feats.length ? num(feats.length, 0) : '—';
      const serie = d.oni?.serie;
      if (serie?.length) {
        const u = serie[serie.length - 1], c = clasificar(u.oni);
        s.querySelector('[data-ed="oni"]').textContent = `${sig(u.oni, 2)} °C (${u.temporada} ${u.anio}) · ${c.fase}`;
      }
    };
    refrescar();
    cx.alVolverDatos(refrescar);

    // Escena animada: cordilleras, valle del Cauca, nubes y una onda sísmica que se expande.
    const rnd = azar(11);
    const estrellas = Array.from({ length: 50 }, () => [rnd(), rnd() * 0.5, rnd()]);
    animarLienzo(cx, s.querySelector('.ed-heroe-lienzo'), (g, w, h, t) => {
      const cielo = g.createLinearGradient(0, 0, 0, h);
      cielo.addColorStop(0, '#0b1a33'); cielo.addColorStop(0.55, '#1b3b5f'); cielo.addColorStop(1, '#2a5d6d');
      g.fillStyle = cielo; g.fillRect(0, 0, w, h);
      estrellas.forEach(([x, y, f]) => { g.fillStyle = `rgba(255,255,255,${0.25 + 0.35 * Math.abs(Math.sin(t * 0.8 + f * 9))})`; g.fillRect(x * w, y * h, 1.6, 1.6); });
      // Sol que asoma
      const sx = w * 0.8, sy = h * 0.34;
      const halo = g.createRadialGradient(sx, sy, 4, sx, sy, 90);
      halo.addColorStop(0, 'rgba(251,191,36,0.9)'); halo.addColorStop(0.25, 'rgba(251,191,36,0.35)'); halo.addColorStop(1, 'rgba(251,191,36,0)');
      g.fillStyle = halo; g.beginPath(); g.arc(sx, sy, 90, 0, Math.PI * 2); g.fill();
      // Cordillera Occidental (izq.) y Central (der.)
      const cord = (base, amp, fase, color, lado) => {
        g.fillStyle = color; g.beginPath(); g.moveTo(0, h);
        for (let x = 0; x <= w; x += 6) {
          const u = x / w, env = lado < 0 ? Math.max(0, 1 - u * 1.9) : Math.max(0, (u - 0.42) * 1.75);
          g.lineTo(x, h - base - env * amp * (0.75 + 0.25 * Math.sin(u * 23 + fase)) - 6 * Math.sin(u * 61 + fase));
        }
        g.lineTo(w, h); g.closePath(); g.fill();
      };
      cord(h * 0.22, h * 0.42, 1, '#143247', -1);
      cord(h * 0.22, h * 0.55, 2, '#10293b', 1);
      if (w > 0) { // nieve del Ruiz
        const rx = w * 0.9;
        g.fillStyle = 'rgba(241,245,249,0.85)';
        g.beginPath(); g.moveTo(rx - 22, h - h * 0.22 - h * 0.55 * 0.83 + 8); g.lineTo(rx, h - h * 0.22 - h * 0.55 * 0.9 - 4); g.lineTo(rx + 20, h - h * 0.22 - h * 0.55 * 0.86 + 10); g.closePath(); g.fill();
      }
      // Valle y río Cauca
      g.fillStyle = '#1d4d3a'; g.fillRect(0, h - h * 0.24, w, h * 0.24);
      g.strokeStyle = 'rgba(56,189,248,0.75)'; g.lineWidth = 3; g.beginPath();
      for (let y = h; y >= h - h * 0.24; y -= 4) { const u = (h - y) / (h * 0.24); g.lineTo(w * 0.47 + 18 * Math.sin(u * 6 + 0.5), y); }
      g.stroke();
      // Cartago y su onda sísmica pulsante
      const cxg = w * 0.53, cyg = h - h * 0.11;
      const fase = (t % 4) / 4;
      for (let k = 0; k < 3; k++) {
        const r = ((fase + k / 3) % 1) * 120;
        g.strokeStyle = `rgba(249,115,22,${0.5 * (1 - r / 120)})`; g.lineWidth = 2;
        g.beginPath(); g.ellipse(cxg, cyg, r, r * 0.28, 0, 0, Math.PI * 2); g.stroke();
      }
      g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(cxg, cyg, 5, 0, Math.PI * 2); g.fill();
      texto(g, 'Cartago', cxg + 9, cyg - 1, { tam: 12, peso: 700, sombra: true });
      // Nubes a la deriva
      for (let k = 0; k < 4; k++) {
        const x = ((t * (8 + k * 3) + k * 260) % (w + 200)) - 100;
        nube(g, x, h * (0.16 + 0.09 * k), 14 + k * 3, 0.16 + 0.05 * k);
      }
      texto(g, 'Cordillera Occidental', w * 0.04, h - h * 0.5, { tam: 10, color: 'rgba(226,232,240,0.6)' });
      texto(g, 'Cordillera Central', w * 0.96, h - h * 0.86, { tam: 10, color: 'rgba(226,232,240,0.6)', alinear: 'right' });
      texto(g, 'río Cauca', w * 0.47 + 14, h - 14, { tam: 10, color: 'rgba(125,211,252,0.85)' });
    });
  }

  /* ==========================================================================
   * 6. SECCIÓN 2 — EL AIRE PESA: presión y altura
   * ========================================================================== */
  function seccionAire(cuerpo, cx) {
    const s = seccion(cuerpo, {
      id: 'aire', icono: '🎈', kicker: 'Presión atmosférica', titulo: 'El aire pesa: presión y altura',
      cotidiano: [
        { ico: '🎒', t: 'Una pila de cobijas', d: 'Si te acuestas bajo diez cobijas, la de abajo soporta el peso de todas. El aire de abajo también soporta el peso de todo el aire de encima.' },
        { ico: '🥤', t: 'La bolsa de papas en el páramo', d: 'Si subes una bolsa de papas a una montaña, se infla: afuera hay menos aire empujando que adentro.' },
        { ico: '👂', t: 'Los oídos en la carretera', d: 'Al bajar de Manizales a Cartago se te «tapan» los oídos: la presión del aire cambia con la altura.' },
      ],
      idea: `<p>Sobre tu cabeza hay una columna de aire de decenas de kilómetros: la ${pal('atmósfera', 'la capa de aire que envuelve la Tierra.')}. Ese aire pesa, y su empuje sobre cada pedacito de superficie es la ${pal('presión atmosférica', 'el empuje del peso del aire. Se mide con un barómetro en hectopascales (hPa).')}.</p><p>Al subir una montaña queda menos aire encima: la presión baja, primero rápido y luego más despacio. Y el aire se enfría unos <b>6,5 °C por cada kilómetro</b> que subes.</p>`,
      actividades: `${hueco('vf-aire')}${voltear('Instrumentos y palabras del aire', [
        { ico: '🧭', t: 'Barómetro', frente: '¿Qué mide?', dorso: 'La presión del aire. Si la presión baja de golpe, suele venir mal tiempo.' },
        { ico: '🏔️', t: 'Altura y presión', frente: '¿Qué pasa al subir?', dorso: 'Queda menos aire encima: la presión baja y cuesta más respirar.' },
        { ico: '🌡️', t: '6,5 °C por km', frente: '¿Qué significa?', dorso: 'Al subir un kilómetro, el aire suele estar unos 6,5 °C más frío.' },
      ])}`,
      formula: `<div class="ed-ecuacion">$$ P(z) = P_0\\,e^{-z/H} $$</div>
        <ul class="ed-vars"><li>\\(P\\): presión a la altitud \\(z\\), en \\(\\mathrm{hPa}\\)</li><li>\\(P_0 = 1013{,}25\\ \\mathrm{hPa}\\) (nivel del mar)</li><li>\\(H \\approx 8\\ \\mathrm{km}\\): altura de escala</li><li>Media presión: \\(z_{1/2} = H\\ln 2 \\approx 5{,}5\\ \\mathrm{km}\\)</li></ul>
        <p class="ed-supuesto">Supuesto: atmósfera <b>isoterma</b> (temperatura constante). Es un <b>modelo simplificado</b>: para Cartago (917 m) da ≈ 903 hPa, mientras que el valor típico es ≈ 910 hPa; la diferencia viene del supuesto.</p>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto" role="img" aria-label="Globo que sube del nivel del mar a Cartago y al Nevado del Ruiz junto a una columna de aire cuyas moléculas escasean con la altura; un barómetro marca la presión y una bolsa de papas sellada se infla al subir"></canvas></div>
        <div class="ed-controles">
          ${barraSim('▶ Subir en globo')}
          ${deslizador('ed-z', '⛰️ Altitud', 0, 6000, 1, 917)}
          <div class="ed-chips" role="group" aria-label="Lugares">${LUGARES.map((l) => `<button type="button" class="ed-chip" data-z="${l.z}">${l.ico} ${l.nombre}</button>`).join('')}</div>
        </div>
        <div class="ed-lecturas ed-l4">
          <div><small>Presión (modelo)</small><b data-ed="p">—</b></div>
          <div><small>Aire que queda encima</small><b data-ed="frac">—</b></div>
          <div><small>Temperatura estimada</small><b data-ed="t">—</b></div>
          <div><small>Bolsa sellada en Cartago</small><b data-ed="bolsa">—</b></div>
        </div>
        <p class="ed-comparar" data-ed="real"></p>
        <p class="ed-nota-sim">La bolsa de papas es un esquema: aire encerrado a temperatura constante, cuyo volumen cambia como 1/P (ley de Boyle). Una bolsa real solo se estira hasta cierto punto.</p>`,
      mas: tarjetaPlano('Presión contra altitud', 'Arrastra el punto amarillo (o usa el deslizador): la curva es el modelo \\(P = P_0\\,e^{-z/H}\\); el rombo rosado es el valor típico de Cartago (≈ 910 hPa). Rueda = zoom · arrastrar el fondo = mover · doble clic = restablecer.'),
      aprendi: [
        'El aire tiene peso: su empuje sobre cada pedacito de superficie es la presión.',
        'Al subir, queda menos aire encima: la presión baja.',
        'En Cartago (unos 917 m) la presión típica es de unos 910 hPa.',
        'Al subir también hace más frío: unos 6,5 °C menos por kilómetro.',
      ],
      sabias: `<p>Más o menos la <b>mitad</b> de todo el aire está por debajo de unos 5,5 km de altura. En la cumbre del Nevado del Ruiz (≈ 5 321 m) tendrías casi la mitad de la atmósfera bajo tus pies: por eso cuesta respirar allá arriba.</p>
        <p>La regla de «6,5 °C menos por kilómetro» funciona muy bien en nuestra región: desde los 24,3 °C de Cartago predice 13,9 °C para Bogotá (2 547 m), y la normal medida en El Dorado es 13,9 °C.</p>`,
      pregunta: {
        enunciado: 'Subes en bus de Cartago al Nevado del Ruiz. ¿Qué le pasa a la presión del aire?',
        opciones: ['Sube, porque estás más cerca del cielo', 'Baja, porque queda menos aire encima', 'No cambia', 'Primero sube y luego baja'],
        correcta: 1,
        explicacion: 'Entre más alto estás, menos aire tienes encima empujando: la presión baja. Por eso se inflan las bolsas de papas en la montaña.',
      },
    });

    vf(s.querySelector('[data-act="vf-aire"]'), '¿Verdadero o falso?', [
      { a: 'El aire no pesa nada.', v: false, e: 'Sí pesa: toda la columna de aire sobre ti empuja con unos 910 hPa en Cartago.' },
      { a: 'En la cumbre del Nevado del Ruiz la presión es menor que en Cartago.', v: true, e: 'Allá arriba queda mucho menos aire encima.' },
      { a: 'Entre más alto subes, más calor hace.', v: false, e: 'Al contrario: el aire suele enfriarse unos 6,5 °C por kilómetro.' },
    ]);
    const st = { z: 917, zVis: 917, aguja: F.presion(917), play: false, dir: 1 };
    const rnd = azar(5);
    const ZMAX = 6000;
    // Partículas: altura con distribución exponencial truncada en [0, ZMAX] → densidad ∝ e^(−z/H).
    const parts = Array.from({ length: cant(190) }, () => ({
      z: -F.H * Math.log(1 - rnd() * (1 - Math.exp(-ZMAX / F.H))), x: rnd(), f: rnd() * 6.28, v: 0.5 + rnd(),
    }));
    // Perfil esquemático monótono: nivel del mar (u = 0) → Cartago (u ≈ 0,25) → Ruiz (u = 1); el globo se ubica por bisección.
    const perfil = (u) => 5321 * u ** 1.268;
    const uDeZ = (z) => { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (perfil(m) < z) a = m; else b = m; } return (a + b) / 2; };

    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
    let actPlano = null;   // se define abajo si hay plano interactivo
    const ctrl = conectar(s, 'ed-z', (v) => `${num(v, 0)} m`, (z) => {
      st.z = z;
      const P = F.presion(z), T = F.tempAltura(z);
      sal('p').textContent = `${num(P, 0)} hPa`;
      sal('frac').textContent = `${num((100 * P) / F.P0, 1)} %`;
      sal('t').textContent = `${num(T, 1)} °C`;
      sal('bolsa').textContent = `volumen × ${num(F.presion(917) / P, 2)}`;
      const l = LUGARES.find((x) => x.z === Math.round(z));
      sal('real').innerHTML = l?.real
        ? `📏 <b>${l.nombre}</b>: el gradiente estima ${num(T, 1)} °C; lo medido es ${l.real}.`
        : l ? `📍 <b>${l.nombre}</b> (${num(l.z, 0)} m). Temperatura estimada solo con el gradiente medio: es un modelo.` : 'Temperatura estimada con 6,5 °C/km desde Cartago (24,3 °C a 943 m): modelo simplificado.';
      s.querySelectorAll('.ed-chip').forEach((b) => b.classList.toggle('ed-activo', +b.dataset.z === Math.round(z)));
      if (actPlano) actPlano(z);
    });
    s.querySelectorAll('.ed-chip').forEach((b) => { b.onclick = () => ctrl.fijar(+b.dataset.z); });

    // ---- Plano P(z) con punto arrastrable (solo si js/plano.js está disponible) ----
    const plano = planoEn(sal('plano'), { x: [-0.3, 6.4], y: [440, 1070], ejeX: 'z (km)', ejeY: 'P (hPa)', titulo: 'Presión vs altitud (modelo isotermo)', alto: 340 });
    if (plano) {
      sal('plano-caja').hidden = false;
      plano.franja({ y: [F.P0 / 2 - 2, F.P0 / 2 + 2] }, { color: '#a78bfa', opacidad: 0.3, nombre: 'P₀/2 ≈ 507 hPa' });
      plano.funcion((x) => F.presion(x * 1000), { color: '#38bdf8', grosor: 3, nombre: 'P = P₀·e^(−z/H)', dominio: [0, 6.4] });
      plano.puntos(LUGARES.map((l) => [l.z / 1000, F.presion(l.z)]), { color: '#e2e8f0', radio: 3.5, nombre: 'lugares (modelo)' });
      LUGARES.forEach((l) => plano.texto([l.z / 1000 + 0.08, F.presion(l.z) + 16], l.nombre, { color: '#cbd5e1' }));
      plano.puntos([[0.917, 910]], { color: '#f472b6', radio: 5, forma: 'rombo', nombre: 'Cartago: valor típico ≈ 910 hPa' });
      let guia = null, eti = null, manija = null, arrastrando = false;
      const ponerManija = (z) => {
        quitar(manija);
        manija = plano.punto([z / 1000, F.presion(z)], {
          arrastrable: true, color: '#fbbf24', radio: 7, nombre: 'altitud elegida',
          alMover: ([x]) => { arrastrando = true; ctrl.fijar(clamp(Math.round(x * 1000), 0, 6000)); arrastrando = false; },
        });
      };
      actPlano = (z) => {
        const x = z / 1000, P = F.presion(z);
        quitar(guia); quitar(eti);
        guia = plano.segmento([x, 440], [x, P], { color: '#fbbf24', estilo: 'discontinua', grosor: 1.5 });
        eti = plano.texto([x + 0.1, P + 30], `${num(P, 0)} hPa`, { color: '#fde68a' });
        if (!arrastrando) ponerManija(z);   // al arrastrar, el punto sigue al cursor
      };
      actPlano(st.z);
    }

    // ---- Lienzo: globo, columna de aire, montaña y barómetro (modelo isotermo) ----
    const polvoA = Array.from({ length: 50 }, () => [rnd(), rnd() * 0.45, rnd()]);
    const lucesC = Array.from({ length: 10 }, () => [rnd() - 0.5, rnd(), rnd()]);
    const P917 = F.presion(917);
    let ultEst = '';
    const pintarPlay = botonPlay(sal('play'), st, '▶ Subir en globo');
    sal('reiniciar').onclick = () => { st.play = false; pintarPlay(); st.dir = 1; ctrl.fijar(917); };
    animarLienzo(cx, s.querySelector('canvas'), (g, w, h, t, dt) => {
      if (st.play) { let z = st.z + st.dir * dt * 550; if (z >= ZMAX) { z = ZMAX; st.dir = -1; } if (z <= 0) { z = 0; st.dir = 1; } ctrl.fijar(Math.round(z)); }
      st.zVis = seguir(st.zVis, st.z, dt, 8);
      st.aguja = seguir(st.aguja, F.presion(st.z), dt, 5);
      const top = 30, bot = h - 22, yz = (z) => bot - (z / ZMAX) * (bot - top), estrecho = w < 520;
      // ===== Cielo: azul abajo (aire denso) → casi negro arriba (poco aire), con estrellas =====
      const cielo = g.createLinearGradient(0, top, 0, bot);
      cielo.addColorStop(0, '#020912'); cielo.addColorStop(0.45, '#0b2440'); cielo.addColorStop(1, '#3b86c0');
      g.fillStyle = cielo; g.fillRect(0, 0, w, h);
      polvoA.forEach(([x, y, f]) => { g.fillStyle = `rgba(220,235,255,${(0.15 + 0.4 * Math.abs(Math.sin(t * 0.7 + f * 11))) * (1 - y / 0.45)})`; g.fillRect(x * w, y * h, 1.3, 1.3); });
      g.lineWidth = 1;
      for (let z = 0; z <= ZMAX; z += 1000) {
        const y = yz(z); g.strokeStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.moveTo(34, y); g.lineTo(w, y); g.stroke();
        halo(g, `${z / 1000} km`, 4, y, { tam: 9.5, peso: 600, color: 'rgba(232,241,248,0.78)' });
      }
      // ===== Columna de aire de vidrio: moléculas que quedan encima (brillan) y debajo (apagadas) =====
      const x0 = 40, cw = Math.max(44, w * 0.12);
      const vid = g.createLinearGradient(x0, 0, x0 + cw, 0);
      vid.addColorStop(0, 'rgba(121,207,255,0.18)'); vid.addColorStop(0.25, 'rgba(255,255,255,0.10)'); vid.addColorStop(0.6, 'rgba(121,207,255,0.05)'); vid.addColorStop(1, 'rgba(121,207,255,0.2)');
      g.fillStyle = vid; g.beginPath(); if (g.roundRect) g.roundRect(x0, top - 4, cw, bot - top + 8, 10); else g.rect(x0, top - 4, cw, bot - top + 8);
      g.fill(); g.strokeStyle = 'rgba(121,207,255,0.5)'; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(x0 + cw * 0.14, top + 4, 3, bot - top - 8);
      parts.forEach((p) => {
        const y = yz(p.z) + Math.sin(t * 2 * p.v + p.f) * 2, x = x0 + 5 + p.x * (cw - 10) + Math.cos(t * 1.7 * p.v + p.f) * 2.5;
        if (p.z > st.zVis) {
          g.fillStyle = 'rgba(118,237,219,0.22)'; g.beginPath(); g.arc(x, y, 3.6, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#c9fff5'; g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill();
        } else { g.fillStyle = 'rgba(148,163,184,0.28)'; g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill(); }
      });
      // ===== Montaña: del nivel del mar a Cartago y al Nevado del Ruiz (perfil esquemático) =====
      const xm0 = x0 + cw + 12, xm1 = w * (estrecho ? 0.6 : 0.64), XM = (u) => lerp(xm0, xm1, u);
      g.beginPath(); g.moveTo(xm0 + 20, bot);
      for (let i = 0; i <= 40; i++) { const u = i / 40; g.lineTo(XM(u) + 34, yz(perfil(u) * 0.74) + Math.sin(i * 1.3) * 4); }
      g.lineTo(XM(1) + 70, yz(2600)); g.lineTo(XM(1) + 120, yz(900)); g.lineTo(XM(1) + 150, bot); g.closePath(); g.fillStyle = 'rgba(110,140,170,0.32)'; g.fill();
      g.beginPath(); g.moveTo(xm0, bot);
      for (let i = 0; i <= 60; i++) { const u = i / 60; g.lineTo(XM(u), yz(perfil(u)) + (u > 0.06 ? (i % 7 === 3 ? 3 : 0) + Math.sin(i * 2.1) * 1.5 : 0)); }
      g.lineTo(xm1 + 16, yz(4200)); g.lineTo(xm1 + 42, bot); g.closePath();
      const roca = g.createLinearGradient(0, yz(5321), 0, bot);
      roca.addColorStop(0, '#6b7686'); roca.addColorStop(0.35, '#5a5446'); roca.addColorStop(0.6, '#3e6a45'); roca.addColorStop(1, '#2a5a36');
      g.fillStyle = roca; g.fill();
      g.save(); g.clip();
      const luzM = g.createLinearGradient(xm0, 0, xm1 + 42, 0); luzM.addColorStop(0, 'rgba(255,220,170,0.14)'); luzM.addColorStop(0.7, 'rgba(0,0,0,0)'); luzM.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = luzM; g.fillRect(xm0, top - 10, xm1 - xm0 + 50, bot - top + 20);
      const nieve = g.createLinearGradient(0, yz(5321), 0, yz(4800)); nieve.addColorStop(0, '#ffffff'); nieve.addColorStop(1, '#cfe2f1');
      g.fillStyle = nieve; g.fillRect(xm0, 0, xm1 - xm0 + 50, yz(4800));
      g.restore();
      // Cartago con luces cálidas
      const xC = XM(uDeZ(917)), yC = yz(917);
      lucesC.forEach(([dx, dy, f]) => { g.fillStyle = `rgba(255,202,128,${0.55 + 0.45 * Math.abs(Math.sin(t * 1.3 + f * 7))})`; g.fillRect(xC + dx * 18, yC + 2 + dy * 6, 1.8, 1.8); });
      // ===== Línea de altitud y globo aerostático =====
      const yv = yz(st.zVis);
      g.setLineDash([5, 5]); g.strokeStyle = 'rgba(255,202,128,0.85)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(x0, yv); g.lineTo(w * 0.7, yv); g.stroke(); g.setLineDash([]);
      const xsl = st.zVis <= 5321 ? XM(uDeZ(Math.max(0, st.zVis))) : XM(1);
      const R = clamp(w * 0.022, 9, 14), bx = Math.max(xm0 + R * 1.4, xsl - R * 2.4), by = yv - R * 2.3 + Math.sin(t * 2) * 1.2;
      if (st.play && st.dir > 0) {   // llama del quemador al subir
        const fl = g.createRadialGradient(bx, by + R * 1.45, 0, bx, by + R * 1.45, R * 0.5 * (0.8 + 0.3 * Math.sin(t * 25)));
        fl.addColorStop(0, 'rgba(255,240,180,1)'); fl.addColorStop(1, 'rgba(255,140,40,0)');
        g.fillStyle = fl; g.beginPath(); g.arc(bx, by + R * 1.45, R * 0.6, 0, Math.PI * 2); g.fill();
      }
      g.save();
      g.beginPath(); g.moveTo(bx, by + R * 1.35);
      g.bezierCurveTo(bx - R * 1.25, by + R * 0.4, bx - R * 1.15, by - R * 1.1, bx, by - R * 1.1);
      g.bezierCurveTo(bx + R * 1.15, by - R * 1.1, bx + R * 1.25, by + R * 0.4, bx, by + R * 1.35); g.closePath();
      const E = g.createRadialGradient(bx - R * 0.4, by - R * 0.5, R * 0.1, bx, by, R * 1.4);
      E.addColorStop(0, '#ffd2a0'); E.addColorStop(0.5, '#ef5a3c'); E.addColorStop(1, '#7a1d14');
      g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = 8; g.fillStyle = E; g.fill(); g.shadowBlur = 0; g.clip();
      g.fillStyle = 'rgba(255,202,128,0.55)';
      [-1, 1].forEach((k) => { g.beginPath(); g.ellipse(bx + k * R * 0.45, by, R * 0.16, R * 1.4, 0, 0, Math.PI * 2); g.fill(); });
      g.restore();
      g.strokeStyle = 'rgba(232,241,248,0.75)'; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(bx - R * 0.42, by + R * 1.08); g.lineTo(bx - R * 0.3, by + R * 1.8); g.moveTo(bx + R * 0.42, by + R * 1.08); g.lineTo(bx + R * 0.3, by + R * 1.8); g.stroke();
      const Cn = g.createLinearGradient(bx - R * 0.35, 0, bx + R * 0.35, 0); Cn.addColorStop(0, '#b07a3c'); Cn.addColorStop(1, '#5e3b17');
      g.fillStyle = Cn; g.fillRect(bx - R * 0.35, by + R * 1.8, R * 0.7, R * 0.5);
      // ===== Barómetro aneroide de latón =====
      const r = Math.max(30, Math.min(w * 0.12, h * 0.24)), bx2 = w * 0.835, by2 = top + r + 8;
      const ang = (p) => Math.PI * 0.75 + ((p - 450) / (1050 - 450)) * Math.PI * 1.5;
      const lat = g.createLinearGradient(bx2 - r, by2 - r, bx2 + r, by2 + r);
      lat.addColorStop(0, '#ffe3a3'); lat.addColorStop(0.45, '#c08a3e'); lat.addColorStop(1, '#5c3c14');
      g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 12; g.shadowOffsetY = 5;
      g.fillStyle = lat; g.beginPath(); g.arc(bx2, by2, r + 8, 0, Math.PI * 2); g.fill(); g.restore();
      const cara = g.createRadialGradient(bx2 - r * 0.3, by2 - r * 0.35, r * 0.1, bx2, by2, r);
      cara.addColorStop(0, '#fffaf0'); cara.addColorStop(1, '#dccfae');
      g.fillStyle = cara; g.beginPath(); g.arc(bx2, by2, r, 0, Math.PI * 2); g.fill();
      for (let p = 450; p <= 1050; p += 25) {
        const a = ang(p), mayor = p % 100 === 0, l = mayor ? r * 0.16 : p % 50 === 0 ? r * 0.1 : r * 0.06;
        g.strokeStyle = '#3f2d14'; g.lineWidth = mayor ? 2 : 1;
        g.beginPath(); g.moveTo(bx2 + Math.cos(a) * (r - 4), by2 + Math.sin(a) * (r - 4)); g.lineTo(bx2 + Math.cos(a) * (r - 4 - l), by2 + Math.sin(a) * (r - 4 - l)); g.stroke();
        if (mayor && r > 44) texto(g, String(p), bx2 + Math.cos(a) * (r * 0.66), by2 + Math.sin(a) * (r * 0.66), { tam: r > 60 ? 9.5 : 8, color: '#3f2d14', alinear: 'center', peso: 700 });
      }
      if (r > 44) texto(g, 'hPa', bx2, by2 + r * 0.42, { tam: 9.5, alinear: 'center', color: '#3f2d14', peso: 800 });
      const a = ang(st.aguja);
      g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 3; g.shadowOffsetX = 1.5; g.shadowOffsetY = 2;
      g.strokeStyle = '#b91c1c'; g.lineWidth = 2.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(bx2 - Math.cos(a) * r * 0.18, by2 - Math.sin(a) * r * 0.18); g.lineTo(bx2 + Math.cos(a) * (r - 10), by2 + Math.sin(a) * (r - 10)); g.stroke(); g.restore();
      const tapa = g.createRadialGradient(bx2 - 2, by2 - 2, 0.5, bx2, by2, 6); tapa.addColorStop(0, '#ffe3a3'); tapa.addColorStop(1, '#5c3c14');
      g.fillStyle = tapa; g.beginPath(); g.arc(bx2, by2, 5, 0, Math.PI * 2); g.fill();
      g.save(); g.beginPath(); g.arc(bx2, by2, r, 0, Math.PI * 2); g.clip();
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.ellipse(bx2 - r * 0.35, by2 - r * 0.5, r * 0.75, r * 0.32, -0.5, 0, Math.PI * 2); g.fill(); g.restore();
      chip(g, `${num(st.aguja, 0)} hPa`, bx2, by2 + r + 20, { color: '#ffca80', w, tam: 11 });
      // ===== Bolsa de papas sellada en Cartago: V ∝ 1/P (Boyle, T constante) =====
      const V = P917 / F.presion(st.zVis), k = Math.cbrt(V);
      const bw0 = r * 0.55 * k, bh0 = r * 0.72 * k, bcx = bx2, bcy = by2 + r + 44 + bh0 / 2;
      if (bcy + bh0 / 2 + 16 < h) {
        sombraSuelo(g, bcx + 3, bcy + bh0 / 2 + 3, bw0 * 0.8, 3, 0.4);
        const inflada = clamp((V - 1) * 2.2, -0.2, 1);
        g.beginPath(); g.moveTo(bcx - bw0 / 2, bcy - bh0 / 2);
        for (let q = 0; q <= 6; q++) g.lineTo(bcx - bw0 / 2 + (q * bw0) / 6, bcy - bh0 / 2 + (q % 2 ? 3 : 0));
        g.quadraticCurveTo(bcx + bw0 / 2 + bw0 * 0.18 * inflada, bcy, bcx + bw0 / 2, bcy + bh0 / 2);
        for (let q = 6; q >= 0; q--) g.lineTo(bcx - bw0 / 2 + (q * bw0) / 6, bcy + bh0 / 2 - (q % 2 ? 3 : 0));
        g.quadraticCurveTo(bcx - bw0 / 2 - bw0 * 0.18 * inflada, bcy, bcx - bw0 / 2, bcy - bh0 / 2);
        g.closePath();
        const B = g.createLinearGradient(bcx - bw0 / 2, 0, bcx + bw0 / 2, 0);
        B.addColorStop(0, '#f6c544'); B.addColorStop(0.35, '#fff1b0'); B.addColorStop(1, '#c4861a');
        g.fillStyle = B; g.fill(); g.strokeStyle = 'rgba(90,60,10,0.6)'; g.lineWidth = 1; g.stroke();
        g.fillStyle = '#b91c1c'; g.beginPath(); g.ellipse(bcx, bcy, bw0 * 0.3, bh0 * 0.13, 0, 0, Math.PI * 2); g.fill();
        if (bw0 > 22) texto(g, 'papas', bcx, bcy + 0.5, { tam: clamp(bw0 * 0.2, 7, 10), color: '#fff7e0', alinear: 'center', peso: 800 });
        halo(g, `bolsa × ${num(V, 2)}`, bcx, bcy + bh0 / 2 + 11, { tam: 10, color: '#ffca80', alinear: 'center', w });
      }
      // ===== Rótulos medidos =====
      rotuloEsquema(g, w, 'modelo isotermo');
      halo(g, 'columna de aire', x0 + cw / 2, 15, { tam: 10, color: '#bfe3ff', alinear: 'center', w: w * 0.6 });
      halo(g, 'Cartago 917 m', xC + 10, yC + 13, { tam: 10, color: '#ffca80', w: w * 0.72 });
      halo(g, estrecho ? 'Ruiz 5 321 m' : 'Nevado del Ruiz 5 321 m', xm1 + 6, yz(5321) - 10, { tam: 10, color: '#e8f1f8', alinear: 'center', w: w * 0.72 });
      vineta(g, w, h, 0.35);
      const est = `${num(st.z, 0)} m · ${num(F.presion(st.z), 0)} hPa${st.play ? (st.dir > 0 ? ' · subiendo' : ' · bajando') : ''}`;
      if (est !== ultEst) { ultEst = est; sal('estado').textContent = est; }
    });
  }

  /* ==========================================================================
   * 7. SECCIÓN 3 — HUMEDAD, PUNTO DE ROCÍO Y NUBES
   * ========================================================================== */
  function seccionHumedad(cuerpo, cx) {
    const s = seccion(cuerpo, {
      id: 'humedad', icono: '💧', kicker: 'Vapor de agua', titulo: 'Humedad, punto de rocío y nubes',
      cotidiano: [
        { ico: '🌿', t: 'El pasto mojado al amanecer', d: 'No llovió, pero el pasto está mojado: en la madrugada el aire se enfría tanto que su vapor se vuelve gotitas. Eso es el rocío.' },
        { ico: '👕', t: 'La ropa que no se seca', d: 'En un día muy húmedo la ropa tarda en secarse: el aire ya está casi lleno de vapor y le cabe poco más.' },
        { ico: '🪞', t: 'El espejo empañado', d: 'El vapor caliente de la ducha toca el vidrio frío y se vuelve agua: el vidrio está por debajo del «punto de rocío».' },
      ],
      idea: `<p>El aire caliente admite más vapor que el frío. La ${pal('humedad relativa', 'qué tan lleno de vapor está el aire comparado con lo máximo que le cabe a esa temperatura, en porcentaje (%).')} (HR) dice qué tan lleno de vapor está el aire. El ${pal('punto de rocío', 'la temperatura a la que hay que enfriar el aire para que su vapor empiece a volverse gotitas.')} es la temperatura a la que habría que enfriarlo para que el vapor se vuelva gotitas: allí aparecen el rocío, la neblina y las nubes.</p>
        <p>Cuando una burbuja de aire caliente sube, se enfría. Llega una altura donde ya no le cabe tanto vapor: el vapor se vuelve gotitas y allí empieza la nube. Esa es la <b>base de la nube</b>; mira la burbuja naranja subir en la simulación.</p>`,
      formula: `<div class="ed-ecuacion">$$ \\begin{aligned} T_d &= \\frac{b\\,\\gamma}{a-\\gamma} \\\\ \\gamma &= \\ln\\!\\left(\\frac{\\mathrm{HR}}{100}\\right) + \\frac{a\\,T}{b+T} \\end{aligned} $$</div>
        <ul class="ed-vars"><li>Magnus: \\(a = 17{,}62\\), \\(b = 243{,}12\\ \\mathrm{°C}\\); \\(T\\) y \\(T_d\\) en \\(\\mathrm{°C}\\); HR en %</li><li>Saturación: \\(e_s(T) = 6{,}112\\ \\mathrm{hPa}\\cdot e^{aT/(b+T)}\\)</li></ul>
        <div class="ed-ecuacion ed-ec2">$$ z_{\\text{base}} \\approx 125\\ \\mathrm{m}\\cdot\\left(T - T_d\\right) $$</div>
        <ul class="ed-vars"><li>Fórmula de Espy: \\(\\dfrac{1000\\ \\mathrm{m}}{(9{,}8-1{,}8)\\ \\mathrm{°C}} = 125\\ \\mathrm{m}\\) por cada °C de diferencia</li></ul>`,
      extra: `<div class="ed-calc">
          <h3>🧮 Calcula tú</h3>
          ${deslizador('ed-ct', '🌡️ T', 10, 40, 0.5, 30)}
          ${deslizador('ed-ch', '💧 HR', 10, 100, 1, 50)}
          <p class="ed-calc-res" aria-live="polite" data-ed="calc"></p>
        </div>
        <div class="ed-ahora" data-ed="ahora" hidden></div>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto2" role="img" aria-label="Un día típico en el valle de Cartago: cielo que cambia con la hora, neblina y rocío de madrugada, burbuja de aire caliente que sube y forma un cúmulo en la base de la nube, y abajo las curvas de temperatura, punto de rocío y humedad relativa"></canvas></div>
        <div class="ed-controles">
          ${barraSim('▶ Animar el día')}
          ${deslizador('ed-hora', '🕒 Hora', 0, 24, 0.25, 6)}
        </div>
        <div class="ed-lecturas ed-l4">
          <div><small>Temperatura</small><b data-ed="T">—</b></div>
          <div><small>Punto de rocío</small><b data-ed="Td">—</b></div>
          <div><small>Humedad relativa</small><b data-ed="HR">—</b></div>
          <div><small>Base de nube</small><b data-ed="zb">—</b></div>
        </div>
        <p class="ed-nota-sim">Modelo ilustrativo de un día medio: solo la mínima (19,9 °C, 6 a. m.) y la máxima (32,8 °C, 2 p. m.) son datos (${FUENTE.dia}); el punto de rocío se supone casi constante (19,4 → 21,0 °C) y la HR se calcula con la fórmula de Magnus.</p>`,
      actividades: `${hueco('orden-rocio')}${hueco('vf-humedad')}`,
      despues: `<div class="ed-tarjeta ed-espejo">
          <h3>🪞 Laboratorio en casa: ¿por qué se empaña el espejo del baño? <span class="ed-etq-dato ed-etq-int">simulación</span></h3>
          <div class="ed-rejilla">
            <div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto" data-ed="espejo" role="img" aria-label="Baño con ducha que suelta vapor y un espejo que se empaña cuando el vidrio está más frío que el punto de rocío"></canvas></div>
            <div class="ed-sim">
              <div class="ed-controles">
                <div class="ed-barra-sim"><button type="button" class="ed-mini ed-mini-fuerte" data-ed="ducha">🚿 Abrir la ducha caliente</button><button type="button" class="ed-mini" data-ed="ventana">🪟 Abrir la ventana</button></div>
                ${deslizador('ed-es-t', '🌡️ Aire del baño', 18, 34, 0.1, 24)}
                ${deslizador('ed-es-h', '💧 Humedad relativa', 30, 100, 0.5, 60)}
                ${deslizador('ed-es-v', '🪞 Temperatura del vidrio', 10, 34, 0.5, 22)}
              </div>
              <div class="ed-lecturas">
                <div><small>Punto de rocío</small><b data-ed="es-td">—</b></div>
                <div><small>Vidrio</small><b data-ed="es-v">—</b></div>
                <div><small>El espejo…</small><b data-ed="es-est">—</b></div>
              </div>
              <p class="ed-nota-sim">El punto de rocío se calcula con la fórmula de Magnus (ver «Para ir más allá»). Regla: si el vidrio está <b>más frío</b> que el punto de rocío del aire, el vapor se condensa en él. La ducha y la ventana son un esquema: suben o bajan la humedad poco a poco.</p>
            </div>
          </div>
        </div>`,
      mas: tarjetaPlano('Temperatura y punto de rocío durante el día', 'Arrastra el punto amarillo a lo largo del día. El segmento violeta es la diferencia \\(T - T_d\\): cuanto mayor, más baja la HR y más alta la base de la nube (\\(z_{\\text{base}} \\approx 125\\ \\mathrm{m}\\cdot(T-T_d)\\)). Los rombos son la mínima y la máxima medidas.'),
      sabias: `<p>En la madrugada de Cartago la HR roza el <b>97 %</b>: el aire está casi saturado y el pasto amanece mojado de <b>rocío</b>. A las 2 p. m. el vapor es casi el mismo, pero el aire está 13 °C más caliente y la HR cae a ≈ 50 %.</p>
        <p>La humedad relativa media de Cartago es 74,8 % (IDEAM, Zaragoza-AUT, 2005-2023).</p>`,
      aprendi: [
        'El aire lleva vapor de agua invisible.',
        'El aire caliente admite más vapor que el frío.',
        'El punto de rocío es la temperatura a la que el vapor se vuelve gotitas.',
        'En las madrugadas de Cartago el aire casi se satura: hay rocío y neblina.',
      ],
      pregunta: {
        enunciado: 'A mediodía la humedad relativa baja aunque la cantidad de vapor casi no cambia. ¿Por qué?',
        opciones: ['Porque el sol evapora el vapor', 'Porque al calentarse, al aire le cabe más vapor', 'Porque el viento se lleva la humedad', 'Porque baja la presión atmosférica'],
        correcta: 1,
        explicacion: 'El aire caliente admite más vapor. Si el vapor casi no cambia pero el «cupo» crece al calentarse, el aire queda menos lleno: la humedad relativa baja.',
      },
    });

    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
    ordenar(s.querySelector('[data-act="orden-rocio"]'), '¿Cómo se moja el pasto sin llover?', 'Ordena lo que pasa durante la noche en Cartago.', [
      '🌇 Al atardecer el suelo y el aire empiezan a enfriarse',
      '🌙 En la madrugada el aire llega a su punto de rocío',
      '💧 El vapor se condensa en gotitas sobre el pasto frío',
      '🌫️ Si el aire de abajo se satura, se forma neblina',
      '☀️ Sale el Sol, el aire se calienta y las gotas se evaporan',
    ], 37);
    vf(s.querySelector('[data-act="vf-humedad"]'), '¿Verdadero o falso?', [
      { a: 'El aire caliente puede llevar más vapor que el aire frío.', v: true, e: 'Por eso al enfriarse el aire, el vapor «sobra» y se vuelve gotitas.' },
      { a: 'El rocío es lluvia que cae de noche.', v: false, e: 'No cae: se forma ahí mismo cuando el vapor del aire se condensa sobre superficies frías.' },
      { a: 'Una humedad relativa de 100 % significa que el aire está saturado.', v: true, e: 'Ya no le cabe más vapor a esa temperatura: aparecen gotitas, neblina o nubes.' },
    ]);
    // ---- Laboratorio del espejo del baño (física real: Magnus) ----
    {
      const es = { T: 24, HR: 60, V: 22, ducha: false, ventana: false, vaho: 0 };
      const cT = conectar(s, 'ed-es-t', (v) => `${num(v, 1)} °C`, (v) => { es.T = v; leer(); });
      const cH = conectar(s, 'ed-es-h', (v) => `${num(v, 0)} %`, (v) => { es.HR = v; leer(); });
      conectar(s, 'ed-es-v', (v) => `${num(v, 1)} °C`, (v) => { es.V = v; leer(); });
      function leer() {
        const Td = F.puntoRocio(es.T, es.HR);
        sal('es-td').textContent = `${num(Td, 1)} °C`;
        sal('es-v').textContent = `${num(es.V, 1)} °C`;
        sal('es-est').textContent = es.V < Td ? '😶‍🌫️ se empaña' : '✨ queda limpio';
      }
      leer();
      const bD = sal('ducha'), bV = sal('ventana');
      const pintarB = () => { bD.textContent = es.ducha ? '🚿 Cerrar la ducha' : '🚿 Abrir la ducha caliente'; bV.textContent = es.ventana ? '🪟 Cerrar la ventana' : '🪟 Abrir la ventana'; bD.setAttribute('aria-pressed', String(es.ducha)); bV.setAttribute('aria-pressed', String(es.ventana)); };
      bD.onclick = () => { es.ducha = !es.ducha; pintarB(); };
      bV.onclick = () => { es.ventana = !es.ventana; pintarB(); };
      pintarB();
      const rnd2 = azar(61);
      let vapor = [], gotas = [];
      const lien = sal('espejo');
      animarLienzo(cx, lien, (g, w, h, t, dt) => {
        // La ducha sube humedad y temperatura; la ventana las baja (esquema)
        if (es.ducha) { cH.fijar(Math.min(98, es.HR + dt * 6)); cT.fijar(Math.min(31, es.T + dt * 0.5)); }
        if (es.ventana) { cH.fijar(Math.max(45, es.HR - dt * 5)); cT.fijar(Math.max(22, es.T - dt * 0.4)); }
        const Td = F.puntoRocio(es.T, es.HR), empana = es.V < Td;
        es.vaho = seguir(es.vaho, empana ? clamp((Td - es.V) / 4, 0.25, 1) : 0, dt, empana ? 0.8 : 0.5);
        // Pared de baldosas con luz cálida desde arriba a la izquierda
        const pared = g.createLinearGradient(0, 0, w, h); pared.addColorStop(0, '#1e3a4f'); pared.addColorStop(1, '#0b1d2c');
        g.fillStyle = pared; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1;
        for (let x = 0; x < w; x += 34) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
        for (let y = 0; y < h; y += 34) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
        const foco = g.createRadialGradient(w * 0.6, 0, 0, w * 0.6, 0, h * 1.1); foco.addColorStop(0, 'rgba(255,202,128,0.22)'); foco.addColorStop(1, 'rgba(255,202,128,0)');
        g.fillStyle = foco; g.fillRect(0, 0, w, h);
        // Ducha (izquierda): regadera y chorro
        const dx = w * 0.16, dy = h * 0.14;
        g.fillStyle = '#94a3b8'; g.fillRect(dx - 2, 0, 4, dy); g.beginPath(); g.ellipse(dx, dy + 4, 16, 6, 0, 0, Math.PI * 2); g.fill();
        if (es.ducha) {
          for (let k = 0; k < 18; k++) { const x = dx - 12 + (k * 23) % 24, y = dy + 10 + ((t * 300 + k * 37) % (h * 0.8)); g.strokeStyle = 'rgba(121,207,255,0.55)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1, y + 8); g.stroke(); }
          if (rnd2() < dt * 40) vapor.push({ x: dx + (rnd2() - 0.5) * 40, y: h * 0.8, r: 6, a: 0.35, vx: 10 + rnd2() * 25 });
        }
        vapor = vapor.filter((p) => { p.y -= dt * 30; p.x += dt * p.vx; p.r += dt * 9; p.a -= dt * 0.07; if (p.a <= 0) return false; g.fillStyle = `rgba(226,232,240,${p.a})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill(); return true; });
        // Espejo con marco, sombra y reflejo
        const mx = w * 0.42, my = h * 0.12, mw = w * 0.5, mh = h * 0.62;
        g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 18; g.shadowOffsetY = 8;
        g.fillStyle = '#cbd5e1'; g.beginPath(); g.roundRect ? g.roundRect(mx - 6, my - 6, mw + 12, mh + 12, 14) : g.rect(mx - 6, my - 6, mw + 12, mh + 12); g.fill(); g.restore();
        const vid = g.createLinearGradient(mx, my, mx + mw, my + mh); vid.addColorStop(0, '#9fd3f0'); vid.addColorStop(0.5, '#4f86ad'); vid.addColorStop(1, '#2c5a7c');
        g.fillStyle = vid; g.beginPath(); g.roundRect ? g.roundRect(mx, my, mw, mh, 10) : g.rect(mx, my, mw, mh); g.fill();
        g.save(); g.beginPath(); g.roundRect ? g.roundRect(mx, my, mw, mh, 10) : g.rect(mx, my, mw, mh); g.clip();
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(mx + mw * 0.15, my); g.lineTo(mx + mw * 0.35, my); g.lineTo(mx + mw * 0.05, my + mh); g.lineTo(mx - mw * 0.15, my + mh); g.closePath(); g.fill();
        // Silueta reflejada (una persona que se mira)
        g.fillStyle = 'rgba(15,23,42,0.55)'; g.beginPath(); g.arc(mx + mw * 0.55, my + mh * 0.42, mh * 0.13, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(mx + mw * 0.55, my + mh * 0.92, mh * 0.26, mh * 0.3, 0, Math.PI, 0); g.fill();
        // Vaho: capa blanca con textura; gotas que crecen y escurren
        if (es.vaho > 0.01) {
          g.fillStyle = `rgba(230,238,245,${0.78 * es.vaho})`; g.fillRect(mx, my, mw, mh);
          if (empana && gotas.length < 70 && rnd2() < dt * 25 * es.vaho) gotas.push({ x: mx + rnd2() * mw, y: my + rnd2() * mh * 0.8, r: 1 + rnd2() * 1.5, v: 0 });
        }
        gotas = gotas.filter((d) => {
          if (empana) d.r = Math.min(4.5, d.r + dt * 0.4); else d.r -= dt * 1.5;
          if (d.r > 3.6) { d.v += dt * 30; d.y += d.v * dt; }
          if (d.r <= 0 || d.y > my + mh) return false;
          g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(d.x, d.y, d.r, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(15,23,42,0.25)'; g.beginPath(); g.arc(d.x + d.r * 0.3, d.y + d.r * 0.3, d.r * 0.5, 0, Math.PI * 2); g.fill();
          if (d.v > 0) { g.strokeStyle = 'rgba(159,211,240,0.6)'; g.lineWidth = d.r * 0.6; g.beginPath(); g.moveTo(d.x, d.y - 14); g.lineTo(d.x, d.y); g.stroke(); }
          return true;
        });
        g.restore();
        // Lavamanos
        g.fillStyle = '#e2e8f0'; g.beginPath(); g.roundRect ? g.roundRect(mx + mw * 0.15, my + mh + 22, mw * 0.7, 18, 9) : g.rect(mx + mw * 0.15, my + mh + 22, mw * 0.7, 18); g.fill();
        sombraSuelo(g, mx + mw / 2, my + mh + 48, mw * 0.4, 6, 0.4);
        // Rótulos
        chip(g, empana ? `vidrio ${num(es.V, 1)} °C < rocío ${num(Td, 1)} °C → se empaña` : `vidrio ${num(es.V, 1)} °C ≥ rocío ${num(Td, 1)} °C → limpio`, w / 2, h - 18, { color: empana ? '#ffca80' : '#76eddb', w, tam: 11 });
        halo(g, `aire ${num(es.T, 1)} °C · HR ${num(es.HR, 0)} %`, w - 10, 16, { tam: 11, peso: 800, color: '#e8f1f8', alinear: 'right', w });
        vineta(g, w, h, 0.35);
      });
    }

    // Calculadora de Magnus + Espy
    const st = { h: 6, play: false, ct: 30, ch: 50 };
    const calc = () => {
      const Td = F.puntoRocio(st.ct, st.ch);
      sal('calc').innerHTML = `T<sub>d</sub> = <b>${num(Td, 1)} °C</b> · base de nube ≈ <b>${num(F.baseNube(st.ct, Td), 0)} m</b> sobre el suelo`;
    };
    conectar(s, 'ed-ct', (v) => `${num(v, 1)} °C`, (v) => { st.ct = v; calc(); });
    conectar(s, 'ed-ch', (v) => `${num(v, 0)} %`, (v) => { st.ch = v; calc(); });

    // Valores actuales del pronóstico (Open-Meteo), si ya llegaron.
    const ahora = () => {
      const c = cx.datos?.clima?.Cartago?.current;
      const caja = sal('ahora');
      if (!c || c.temperature_2m == null || c.relative_humidity_2m == null) return;
      const Td = F.puntoRocio(c.temperature_2m, c.relative_humidity_2m);
      caja.hidden = false;
      caja.innerHTML = `<h3>📡 Ahora en Cartago</h3><p>T = <b>${num(c.temperature_2m, 1)} °C</b>, HR = <b>${num(c.relative_humidity_2m, 0)} %</b> → T<sub>d</sub> ≈ <b>${num(Td, 1)} °C</b>, base de nube ≈ <b>${num(F.baseNube(c.temperature_2m, Td), 0)} m</b>.</p>${fuente(FUENTE.clima)}`;
    };
    ahora();
    cx.alVolverDatos(ahora);

    let actPlano = null;   // se define abajo si hay plano interactivo
    const hora = conectar(s, 'ed-hora', horaTexto, (h) => {
      st.h = h;
      const T = F.tempDia(h), Td = F.rocioDia(h), HR = F.hr(T, Td);
      sal('T').textContent = `${num(T, 1)} °C`;
      sal('Td').textContent = `${num(Td, 1)} °C`;
      sal('HR').textContent = `${num(HR, 0)} %`;
      sal('zb').textContent = `${num(F.baseNube(T, Td), 0)} m`;
      if (actPlano) actPlano(h);
    });
    const pintarPlay = botonPlay(sal('play'), st, '▶ Animar el día');
    sal('reiniciar').onclick = () => { st.play = false; pintarPlay(); hora.fijar(6); };

    // ---- Plano T(h) y Td(h) con punto arrastrable (solo si js/plano.js está disponible) ----
    const plano = planoEn(sal('plano'), { x: [-0.5, 24.5], y: [14, 36], ejeX: 'hora del día (h)', ejeY: 'temperatura (°C)', titulo: 'Un día medio en Cartago (modelo ilustrativo)', alto: 320 });
    if (plano) {
      sal('plano-caja').hidden = false;
      plano.funcion(F.tempDia, { color: '#fb923c', grosor: 3, nombre: 'T (temperatura)', dominio: [0, 24] });
      plano.funcion(F.rocioDia, { color: '#22d3ee', grosor: 3, nombre: 'T_d (punto de rocío)', dominio: [0, 24] });
      plano.puntos([[DIA.hmin, DIA.tmin], [DIA.hmax, DIA.tmax]], { color: '#f472b6', radio: 5, forma: 'rombo', nombre: 'mínima y máxima medidas (IDEAM)' });
      let guia = null, eti = null, manija = null, arrastrando = false, ultH = -99;
      actPlano = (h) => {
        if (st.play && Math.abs(h - ultH) < 0.12) return;   // en reproducción basta ~8 actualizaciones por hora simulada
        ultH = h;
        const T = F.tempDia(h), Td = F.rocioDia(h);
        quitar(guia); quitar(eti);
        guia = plano.segmento([h, Td], [h, T], { color: '#a78bfa', grosor: 2.5, nombre: 'T − T_d' });
        eti = plano.texto([h + 0.3, (T + Td) / 2], `HR ${num(F.hr(T, Td), 0)} % · base ${num(F.baseNube(T, Td), 0)} m`, { color: '#ddd6fe' });
        if (!arrastrando) {
          quitar(manija);
          manija = plano.punto([h, T], {
            arrastrable: true, color: '#fbbf24', radio: 7, nombre: 'hora elegida',
            alMover: ([x]) => { arrastrando = true; st.play = false; pintarPlay(); hora.fijar(clamp(x, 0, 24)); arrastrando = false; },
          });
        }
      };
      actPlano(st.h);
    }

    // ---- Lienzo: un día típico en el valle (modelo ilustrativo) ----
    const curva = Array.from({ length: 97 }, (_, i) => { const h = i / 4, T = F.tempDia(h), Td = F.rocioDia(h); return { h, T, Td, HR: F.hr(T, Td) }; });
    const rndD = azar(91);
    const estrellas = Array.from({ length: 40 }, () => [rndD(), rndD() * 0.45, rndD()]);
    const brillo = Array.from({ length: 34 }, () => ({ x: rndD(), y: rndD(), f: rndD() * 6.28 }));
    const nieblas = Array.from({ length: 6 }, () => ({ x: rndD() * 1.3, y: rndD(), v: 0.012 + rndD() * 0.02, s: 0.5 + rndD() * 0.6 }));
    const casas = Array.from({ length: 9 }, (_, k) => ({ x: 0.34 + k * 0.036 + rndD() * 0.01, a: 0.7 + rndD() * 0.6 }));
    const arbolesV = Array.from({ length: 12 }, (_, k) => ({ x: k < 6 ? 0.03 + k * 0.05 : 0.7 + (k - 6) * 0.05, s: 0.7 + rndD() * 0.5 }));
    let fase = 0, estela = [], ultEst = '';
    const mezcla = (a, b, k) => a.map((v, i) => Math.round(lerp(v, b[i], k)));
    animarLienzo(cx, s.querySelector('canvas'), (g, w, h, t, dt) => {
      if (st.play) hora.fijar((st.h + dt * 1.6) % 24);
      const hh = st.h, T = F.tempDia(hh), Td = F.rocioDia(hh), zb = F.baseNube(T, Td), HR = F.hr(T, Td);
      const esc = Math.round(h * 0.6), suelo = esc - 28, ZM = 2000, yz = (z) => suelo - (z / ZM) * (suelo - 22);
      const estrecho = w < 480;
      const luz = clamp(Math.sin((Math.PI * (hh - 6)) / 12), 0, 1);
      const ocaso = clamp(Math.exp(-(((hh - 6.2) / 0.9) ** 2)) + Math.exp(-(((hh - 17.8) / 0.9) ** 2)), 0, 0.85);
      // ===== Cielo según la hora (noche azul → día; amanecer y atardecer cálidos) =====
      const c1 = mezcla([8, 25, 41], [42, 111, 176], luz), c2 = mezcla([23, 51, 74], [159, 211, 240], luz);
      const cielo = g.createLinearGradient(0, 0, 0, suelo);
      cielo.addColorStop(0, `rgb(${c1})`); cielo.addColorStop(0.72, `rgb(${c2})`); cielo.addColorStop(1, `rgb(${mezcla(c2, [255, 170, 110], ocaso)})`);
      g.fillStyle = cielo; g.fillRect(0, 0, w, esc);
      if (luz < 0.6) estrellas.forEach(([x, y, f]) => { g.fillStyle = `rgba(220,235,255,${(0.6 - luz) * (0.4 + 0.6 * Math.abs(Math.sin(t * 0.8 + f * 9)))})`; g.fillRect(x * w, y * esc, 1.4, 1.4); });
      const dia = hh >= 6 && hh <= 18, u = dia ? (hh - 6) / 12 : ((hh + 6) % 24) / 12;
      const ax = lerp(w * 0.08, w * 0.86, u), ay = suelo - Math.sin(u * Math.PI) * (suelo - 48);
      if (dia) {
        const Hs = g.createRadialGradient(ax, ay, 2, ax, ay, 46);
        Hs.addColorStop(0, 'rgba(255,250,225,1)'); Hs.addColorStop(0.22, 'rgba(255,214,140,0.95)'); Hs.addColorStop(1, 'rgba(255,202,128,0)');
        g.fillStyle = Hs; g.beginPath(); g.arc(ax, ay, 46, 0, Math.PI * 2); g.fill();
      } else {
        const Hl = g.createRadialGradient(ax, ay, 2, ax, ay, 30); Hl.addColorStop(0, 'rgba(220,235,255,0.35)'); Hl.addColorStop(1, 'rgba(220,235,255,0)');
        g.fillStyle = Hl; g.beginPath(); g.arc(ax, ay, 30, 0, Math.PI * 2); g.fill();
        const Ml = g.createRadialGradient(ax - 3, ay - 3, 1, ax, ay, 10); Ml.addColorStop(0, '#f8fbff'); Ml.addColorStop(1, '#b9c7d8');
        g.fillStyle = Ml; g.beginPath(); g.arc(ax, ay, 9, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(120,140,165,0.4)'; g.beginPath(); g.arc(ax + 2.5, ay + 2, 2.2, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(ax - 3, ay + 0.5, 1.4, 0, Math.PI * 2); g.fill();
      }
      // ===== Cordilleras a lado y lado del valle (perspectiva aérea) =====
      const cord = (amp, fr, f0, col) => {
        g.beginPath(); g.moveTo(0, suelo);
        for (let x = 0; x <= w + 5; x += 5) { const borde = 0.25 + 0.75 * Math.abs(x / w - 0.5) * 2; g.lineTo(x, suelo - amp * borde * (0.6 + 0.4 * Math.sin(x / (w * fr) + f0)) * (0.7 + 0.3 * Math.sin(x / (w * fr * 0.37) + f0 * 2) ** 2)); }
        g.lineTo(w, suelo); g.closePath(); g.fillStyle = col; g.fill();
      };
      cord((suelo - 48) * 0.62, 0.11, 1.3, `rgba(${mezcla([40, 60, 85], [120, 150, 178], luz)},0.8)`);
      cord((suelo - 48) * 0.38, 0.07, 4.1, `rgba(${mezcla([20, 38, 46], [58, 104, 76], luz)},0.96)`);
      // ===== Fondo del valle: pasto, río Cauca, árboles y casas de Cartago =====
      const pasto = g.createLinearGradient(0, suelo, 0, esc);
      pasto.addColorStop(0, `rgb(${mezcla([24, 52, 34], [78, 146, 72], luz)})`); pasto.addColorStop(1, `rgb(${mezcla([12, 28, 20], [40, 92, 48], luz)})`);
      g.fillStyle = pasto; g.fillRect(0, suelo, w, esc - suelo);
      g.strokeStyle = `rgba(${c2},0.85)`; g.lineWidth = 3; g.beginPath();
      for (let x = 0; x <= w; x += 6) g.lineTo(x, suelo + 18 + Math.sin(x / 40) * 3);
      g.stroke();
      arbolesV.forEach((a) => {
        const x = a.x * w, y = suelo + 8, r = clamp(w * 0.012, 4.5, 8) * a.s;
        sombraSuelo(g, x + 3, y + 2, r * 1.3, 2.5, 0.35);
        g.fillStyle = '#3a2a18'; g.fillRect(x - 1, y - r * 0.6, 2, r * 0.8);
        const G = g.createRadialGradient(x - r * 0.4, y - r * 1.4, r * 0.1, x, y - r, r);
        G.addColorStop(0, `rgb(${mezcla([40, 80, 50], [130, 200, 110], luz)})`); G.addColorStop(1, `rgb(${mezcla([10, 30, 18], [28, 84, 42], luz)})`);
        g.fillStyle = G; g.beginPath(); g.arc(x, y - r, r, 0, Math.PI * 2); g.fill();
      });
      casas.forEach((c) => {
        const x = c.x * w, hw = clamp(w * 0.013, 5, 9) * c.a, hc = hw * 1.25, y = suelo + 9;
        sombraSuelo(g, x + 3, y + 1, hw * 1.5, 2.5, 0.4);
        g.fillStyle = `rgb(${mezcla([58, 62, 76], [236, 228, 214], luz)})`; g.fillRect(x - hw, y - hc, hw * 2, hc);
        g.fillStyle = `rgba(0,0,0,${0.18 + 0.1 * luz})`; g.fillRect(x + hw * 0.3, y - hc, hw * 0.7, hc);   // lado en sombra
        g.fillStyle = `rgb(${mezcla([70, 30, 20], [184, 86, 42], luz)})`;
        g.beginPath(); g.moveTo(x - hw - 2, y - hc); g.lineTo(x, y - hc - hw * 0.8); g.lineTo(x + hw + 2, y - hc); g.closePath(); g.fill();
        g.fillStyle = luz < 0.3 ? `rgba(255,202,128,${0.95 - luz * 2.5})` : 'rgba(40,60,80,0.6)';
        g.fillRect(x - hw * 0.45, y - hc * 0.7, hw * 0.6, hc * 0.38);
      });
      // Rocío que brilla en el pasto cuando el aire está casi saturado
      if (HR > 88) {
        const a = clamp((HR - 88) / 8, 0, 1);
        brillo.forEach((b) => { g.fillStyle = `rgba(220,245,255,${a * (0.25 + 0.75 * Math.abs(Math.sin(t * 3 + b.f)))})`; g.fillRect(b.x * w, suelo + 22 + b.y * (esc - suelo - 25), 1.7, 1.7); });
      }
      // Neblina de madrugada (bancos que se desplazan despacio)
      if (zb < 320) {
        const a = 0.75 * (1 - zb / 320);
        nieblas.forEach((n) => {
          n.x = (n.x + dt * n.v) % 1.3;
          const x = (n.x - 0.15) * w, y = suelo - 4 - n.y * 24, R0 = w * 0.22 * n.s;
          const R = g.createRadialGradient(x, y, 0, x, y, R0); R.addColorStop(0, `rgba(226,236,245,${a})`); R.addColorStop(1, 'rgba(226,236,245,0)');
          g.save(); g.translate(x, y); g.scale(1, 0.22); g.translate(-x, -y); g.fillStyle = R; g.beginPath(); g.arc(x, y, R0, 0, Math.PI * 2); g.fill(); g.restore();
        });
      }
      // ===== Base de la nube, cúmulos y burbuja de aire caliente que sube =====
      const yb = yz(Math.min(zb, ZM)), xn = w * 0.6;
      g.setLineDash([5, 5]); g.strokeStyle = 'rgba(232,241,248,0.55)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, yb); g.lineTo(w, yb); g.stroke(); g.setLineDash([]);
      const fP = fase; fase = (fase + dt / 4) % 1;
      if (fase < fP) estela = [];
      const zt = Math.min(zb, ZM) * fase, yp = yz(zt) - 12, xp = xn - 6 + Math.sin(fase * 9) * 4;
      estela.push([xp, yp]); if (estela.length > 24) estela.shift();
      estela.forEach(([x, y], k) => { g.fillStyle = `rgba(255,170,90,${0.28 * k / estela.length})`; g.beginPath(); g.arc(x, y, 1.5 + 5 * k / estela.length, 0, Math.PI * 2); g.fill(); });
      const Bp = g.createRadialGradient(xp - 4, yp - 4, 1, xp, yp, 13);
      Bp.addColorStop(0, 'rgba(255,232,195,0.95)'); Bp.addColorStop(0.6, 'rgba(255,160,80,0.55)'); Bp.addColorStop(1, 'rgba(255,140,60,0.12)');
      g.fillStyle = Bp; g.beginPath(); g.arc(xp, yp, 12, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,202,128,0.9)'; g.lineWidth = 1.2; g.stroke();
      if (zb > 250) {
        const cre = clamp((zb - 200) / 900, 0.25, 1), sN = clamp(w * 0.03, 10, 18) * (0.7 + 0.5 * cre), al = 0.5 + 0.47 * luz;
        nubeBella(g, xn - sN * 3.4, yb - sN * 0.2, sN * 0.62, al * 0.9, 0.25);
        nubeBella(g, xn + sN * 3.2, yb - sN * 0.25, sN * 0.75, al * 0.9, 0.2);
        nubeBella(g, xn, yb - sN * 0.3, sN, al, 0.12);
      }
      // ===== Rótulos de la escena (medidos) =====
      chip(g, estrecho ? `🕒 ${horaTexto(hh)} · HR ${num(HR, 0)} %` : `🕒 ${horaTexto(hh)} · ${num(T, 1)} °C · HR ${num(HR, 0)} %`, 8, 16, { alinear: 'left', color: '#ffca80', w: w - 150 });
      rotuloEsquema(g, w, 'modelo ilustrativo');
      [500, 1000, 1500].forEach((z) => halo(g, `${num(z, 0)} m`, w - 6, yz(z), { tam: 9.5, color: 'rgba(232,241,248,0.75)', alinear: 'right', peso: 600 }));
      halo(g, `base de la nube ≈ ${num(zb, 0)} m`, 8, yb - 10, { tam: 10.5, color: '#e8f1f8', w: w - 50 });
      const tB = T - 9.8 * zt / 1000, tdB = Td - 1.8 * zt / 1000;
      if (zb >= 250) halo(g, estrecho ? `${num(tB, 1)} / ${num(tdB, 1)} °C` : `burbuja ${num(tB, 1)} °C · su rocío ${num(tdB, 1)} °C`, xp + 18, yp, { tam: 10, color: '#ffd9b0', w: w - 58 });
      if (zb < 250) halo(g, 'neblina y rocío', 8, esc - 7, { tam: 10.5, color: '#e8f1f8' });
      // ===== Gráfica del día (abajo) =====
      const gx0 = 40, gx1 = w - 42, gy0 = esc + 18, gy1 = h - 20;
      const Pn = g.createLinearGradient(0, esc, 0, h); Pn.addColorStop(0, 'rgba(4,14,26,0.96)'); Pn.addColorStop(1, '#020912');
      g.fillStyle = Pn; g.fillRect(0, esc, w, h - esc);
      g.strokeStyle = 'rgba(118,237,219,0.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, esc + 0.5); g.lineTo(w, esc + 0.5); g.stroke();
      const X = (hr) => lerp(gx0, gx1, hr / 24), YT = (v) => lerp(gy1, gy0, (v - 15) / 20), YH = (v) => lerp(gy1, gy0, v / 100);
      g.strokeStyle = 'rgba(148,163,184,0.14)';
      for (let v = 15; v <= 35; v += 5) { g.beginPath(); g.moveTo(gx0, YT(v)); g.lineTo(gx1, YT(v)); g.stroke(); texto(g, `${v}°`, gx0 - 6, YT(v), { tam: 9, alinear: 'right', color: '#94a3b8' }); }
      for (let v = 0; v <= 100; v += 50) texto(g, `${v}%`, gx1 + 6, YH(v), { tam: 9, color: '#c4b5fd' });
      for (let hr = 0; hr <= 24; hr += 6) texto(g, `${hr} h`, X(hr), gy1 + 11, { tam: 9, alinear: 'center', color: '#94a3b8' });
      // franja T − Td (cuanto más ancha, más seco el aire y más alta la base de la nube)
      g.beginPath(); curva.forEach((p, i) => (i ? g.lineTo(X(p.h), YT(p.T)) : g.moveTo(X(p.h), YT(p.T))));
      for (let i = curva.length - 1; i >= 0; i--) g.lineTo(X(curva[i].h), YT(curva[i].Td));
      g.closePath(); g.fillStyle = 'rgba(167,139,250,0.16)'; g.fill();
      const linea = (campo, Y, color, guion) => {
        g.save(); g.beginPath(); curva.forEach((p, i) => (i ? g.lineTo(X(p.h), Y(p[campo])) : g.moveTo(X(p.h), Y(p[campo]))));
        if (!guion) { g.globalAlpha = 0.25; g.strokeStyle = color; g.lineWidth = 6; g.stroke(); g.globalAlpha = 1; }
        g.strokeStyle = color; g.lineWidth = 2.2; g.setLineDash(guion || []); g.stroke(); g.restore();
      };
      linea('HR', YH, '#a78bfa', [5, 4]); linea('T', YT, '#fb923c'); linea('Td', YT, '#22d3ee');
      g.save(); g.shadowColor = '#ffca80'; g.shadowBlur = 6; g.strokeStyle = '#ffca80'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(X(hh), gy0); g.lineTo(X(hh), gy1); g.stroke(); g.restore();
      [[T, YT, '#fb923c'], [Td, YT, '#22d3ee'], [HR, YH, '#a78bfa']].forEach(([v, Y, c]) => {
        g.fillStyle = c; g.strokeStyle = '#020912'; g.lineWidth = 2; g.beginPath(); g.arc(X(hh), Y(v), 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
      });
      let lx = gx0 + 4;
      [['— T', '#fb923c'], ['— Td (rocío)', '#22d3ee'], ['- - HR', '#a78bfa']].concat(estrecho ? [] : [['▮ T − Td', '#c4b5fd']]).forEach(([s2, c]) => { lx += halo(g, s2, lx, esc + 9, { tam: 10, color: c }) + 12; });
      vineta(g, w, esc, 0.3);
      const est = `${horaTexto(hh)} · ${zb < 250 ? 'neblina y rocío' : `base de nube ≈ ${num(zb, 0)} m`}`;
      if (est !== ultEst) { ultEst = est; sal('estado').textContent = est; }
    });
  }

  /* ==========================================================================
   * 8. SECCIÓN 4 — ¿POR QUÉ LLUEVE DOS VECES AL AÑO?
   * ========================================================================== */
  function seccionLluvia(cuerpo, cx) {
    const s = seccion(cuerpo, {
      id: 'lluvia', icono: '🌧️', kicker: 'Ciclo del agua y temporadas', titulo: 'Lluvias: ¿por qué llueve dos veces al año en Cartago?',
      cotidiano: [
        { ico: '🪞', t: 'El espejo del baño', d: 'Después de una ducha caliente el espejo se empaña: el vapor invisible toca el vidrio frío y se vuelve gotitas. Así nacen las nubes.' },
        { ico: '🍲', t: 'La olla con tapa', d: 'El agua hierve, el vapor sube, se pega a la tapa, forma gotas y vuelven a caer a la olla. ¡Es el ciclo del agua en tu cocina!' },
        { ico: '🥤', t: 'El vaso que «suda»', d: 'Un vaso de jugo frío se moja por fuera. No se sale el jugo: es el vapor del aire que se condensa al enfriarse.' },
      ],
      idea: `<p>El agua da vueltas sin parar: el Sol la ${pal('evapora', 'el agua líquida se vuelve vapor, un gas invisible, al calentarse.')} de mares, ríos y plantas; el vapor sube, se enfría y se ${pal('condensa', 'el vapor se vuelve gotitas de agua líquida al enfriarse, como en el espejo del baño.')} en nubes; las gotas crecen y caen como lluvia.</p>
        <p>Cerca del ecuador, los vientos del norte y del sur se encuentran en una franja de nubes de tormenta: la ${pal('ZCIT', 'Zona de Convergencia Intertropical: franja donde se encuentran los vientos alisios, el aire sube y llueve mucho.')}. Esa franja sigue al Sol: sube hacia el norte a mitad de año y baja a fin de año. Por eso <b>pasa dos veces</b> sobre Cartago y tenemos dos temporadas de lluvia: <b>marzo–mayo</b> y <b>septiembre–noviembre</b>.</p>`,
      extra: `<div class="ed-ciclo" role="list" aria-label="Ciclo del agua"><span role="listitem">☀️ Evaporación</span><i aria-hidden="true">→</i><span role="listitem">⬆️ El aire sube y se enfría</span><i aria-hidden="true">→</i><span role="listitem">☁️ Condensación</span><i aria-hidden="true">→</i><span role="listitem">🌧️ Lluvia</span><i aria-hidden="true">→</i><span role="listitem">🏞️ Escorrentía (río Cauca → Magdalena → Caribe)</span></div>`,
      teoria: [
        { ico: '♻️', t: 'El ciclo del agua', html: '<ol><li><b>Evaporación</b>: el Sol calienta el agua y la vuelve vapor. Las plantas también «sudan» vapor (transpiración).</li><li><b>Condensación</b>: el vapor sube, se enfría y forma gotitas: nubes.</li><li><b>Precipitación</b>: las gotas se juntan, pesan y caen (lluvia o granizo).</li><li><b>Escorrentía e infiltración</b>: el agua corre a los ríos o se mete en el suelo, y vuelve a empezar.</li></ol>' },
        { ico: '☁️', t: 'Tipos de nubes', html: '<ul><li><b>Cúmulos</b>: motas blancas de algodón; buen tiempo.</li><li><b>Estratos</b>: capa gris y plana, como una sábana; llovizna o neblina.</li><li><b>Cirros</b>: hilos finos y altos, hechos de hielo.</li><li><b>Cumulonimbos</b>: torres enormes y oscuras: aguaceros, rayos y a veces granizo.</li></ul>' },
        { ico: '🌦️', t: 'Tres maneras de llover', html: '<ul><li><b>Convectiva</b>: el Sol calienta el suelo, el aire sube rápido y forma tormentas por la tarde. Es la más común aquí.</li><li><b>Orográfica</b>: el viento choca con una montaña, sube, se enfría y llueve en la ladera.</li><li><b>Frontal</b>: una masa de aire frío empuja a una caliente y la levanta. Es típica de otras latitudes y rara en Colombia.</li></ul>' },
        { ico: '📅', t: 'Las temporadas de Cartago', clase: 'ed-dato', html: `<p>Según la normal 1991-2020 del IDEAM (estación Palmasola), <b>abril</b> es el mes más lluvioso (196,6 mm) y <b>enero</b> el más seco (79,6 mm). Hay dos «picos»: abril y octubre-noviembre.</p><p>A esto se le llama régimen <b>bimodal</b>: dos temporadas de lluvia y dos más secas en el año. Mira el climograma de abajo.</p>` },
      ],
      actividades: `${hueco('orden-ciclo')}${hueco('vf-lluvia')}${voltear('¿Qué nube es?', [
        { ico: '⛅', t: 'Cúmulo', frente: 'Motas de algodón', dorso: 'Nubes blancas, abultadas, de base plana. Suelen indicar buen tiempo, pero pueden crecer por la tarde.' },
        { ico: '🌫️', t: 'Estrato', frente: 'Una sábana gris', dorso: 'Capa baja, plana y uniforme. Trae llovizna o neblina, como en las madrugadas del valle.' },
        { ico: '🪶', t: 'Cirro', frente: 'Hilos finos y altos', dorso: 'Nubes muy altas hechas de cristales de hielo. No dan lluvia.' },
        { ico: '⛈️', t: 'Cumulonimbo', frente: 'Una torre gigante', dorso: 'La nube de tormenta: aguaceros, rayos, ráfagas y a veces granizo. Puede medir más de 10 km de alto.' },
      ])}`,
      aprendi: [
        'El agua da vueltas: evaporación, condensación, lluvia y escorrentía.',
        'Las nubes son gotitas de agua o cristales de hielo, no vapor.',
        'Puede llover por convección (calor), por montañas (orográfica) o por frentes.',
        'La ZCIT pasa dos veces al año sobre Cartago: dos temporadas de lluvia.',
        'Abril es el mes más lluvioso de Cartago (IDEAM, normal 1991-2020).',
      ],
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto" role="img" aria-label="Corte sur-norte de la Amazonía al mar Caribe: el Sol cenital, los alisios y la franja de tormentas de la ZCIT se desplazan con los meses y pasan dos veces sobre Cartago; abajo, la lluvia normal de cada mes en Cartago"></canvas></div>
        <div class="ed-controles">
          ${barraSim('▶ Recorrer el año')}
          ${deslizador('ed-mes', '📅 Mes', 1, 12.95, 0.05, 4.5)}
        </div>
        <div class="ed-lecturas">
          <div><small>ZCIT (aprox.)</small><b data-ed="lat">—</b></div>
          <div><small>Lluvia normal del mes</small><b data-ed="mm">—</b></div>
          <div><small>En Cartago (dato)</small><b data-ed="cartago">—</b></div>
        </div>
        <p class="ed-nota-sim">La franja de nubes es un esquema cualitativo de la posición de la ZCIT; la lluvia del mes es la normal 1991-2020 de Palmasola (IDEAM), comparada con su promedio mensual (≈ 122 mm).</p>`,
      despues: `<div class="ed-tarjeta ed-climo">
          <h3>📈 Climograma de Cartago</h3>
          <div class="ed-graf ed-graf-alta"><canvas aria-label="Climograma: lluvia mensual en barras y temperatura media en línea"></canvas></div>
          <p class="ed-nota-sim">Barras: lluvia mensual — ${FUENTE.lluvia}; en gris, ${FUENTE.lluvia81} (haz clic en la leyenda para mostrarla u ocultarla). Línea: temperatura media mensual — ${FUENTE.temp}.</p>
        </div>`,
      sabias: `<p><b>Abril</b> es el mes más lluvioso (196,6 mm) y <b>enero</b> el más seco (79,6 mm) en la normal 1991-2020 de Palmasola. Entre las normales 1981-2010 y 1991-2020, abril pasó de 179,1 a 196,6 mm.</p>
        <p>La temperatura casi no cambia en el año (de 23,7 a 24,9 °C): en el trópico las «estaciones» las marca la <b>lluvia</b>, no el frío.</p>`,
      pregunta: {
        enunciado: 'Según la normal 1991-2020 de Palmasola, ¿cuáles son los meses más lluviosos de cada temporada?',
        opciones: ['Enero y julio', 'Abril y noviembre', 'Junio y diciembre', 'Agosto y septiembre'],
        correcta: 1,
        explicacion: 'Abril (196,6 mm) en la primera temporada y noviembre (149,6 mm) en la segunda: los dos pasos de la ZCIT.',
      },
    });
    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
    ordenar(s.querySelector('[data-act="orden-ciclo"]'), 'Ordena el viaje de una gota', 'Empieza en el río Cauca (1) y termina de nuevo en el río.', [
      '🏞️ La gota está en el río Cauca',
      '☀️ El Sol la calienta y se evapora: se vuelve vapor',
      '⬆️ El vapor sube con el aire caliente y se enfría',
      '☁️ Se condensa en una gotita dentro de una nube',
      '🌧️ Se junta con otras, pesa y cae como lluvia',
      '⛰️ Corre por la ladera y vuelve al río (escorrentía)',
    ], 23);
    vf(s.querySelector('[data-act="vf-lluvia"]'), '¿Verdadero o falso?', [
      { a: 'Las nubes están hechas de vapor de agua.', v: false, e: 'El vapor es invisible. Las nubes son gotitas de agua líquida o cristales de hielo.' },
      { a: 'El vaso frío «suda» porque el jugo se sale por el vidrio.', v: false, e: 'Es vapor del aire que se condensa al tocar el vidrio frío.' },
      { a: 'En Cartago hay dos temporadas de lluvia al año.', v: true, e: 'Régimen bimodal: marzo-mayo y septiembre-noviembre, por los dos pasos de la ZCIT.' },
      { a: 'En el trópico, las estaciones las marca más la lluvia que el frío.', v: true, e: 'En Cartago la temperatura media casi no cambia en el año (de 23,7 a 24,9 °C).' },
    ]);
    figuraDetalle(s, 'ciclo-agua.html', 'Figura en detalle: el ciclo del agua');
    const st = { v: 4.5, play: false };

    // Climograma (Chart.js)
    const colores = (i) => LLUVIA_9120.map((_, k) => (k === i ? '#38bdf8' : 'rgba(56,189,248,0.45)'));
    const graf = cx.grafica(s.querySelector('.ed-climo canvas'), {
      type: 'bar',
      data: {
        labels: MESES,
        datasets: [
          { type: 'bar', label: 'Lluvia 1991-2020 (mm)', data: LLUVIA_9120, backgroundColor: colores(3), borderRadius: 6, yAxisID: 'y', order: 2 },
          { type: 'bar', label: 'Lluvia 1981-2010 (mm)', data: LLUVIA_8110, backgroundColor: 'rgba(148,163,184,0.35)', borderRadius: 6, yAxisID: 'y', order: 3, hidden: true },
          { type: 'line', label: 'Temperatura media (°C)', data: TEMP_MES, borderColor: '#fb923c', backgroundColor: '#fb923c', tension: 0.35, pointRadius: 4, yAxisID: 'y2', order: 1 },
        ],
      },
      options: {
        interaction: { mode: 'index', intersect: false },
        plugins: { tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${num(c.parsed.y, 1)}` } } },
        scales: {
          x: {},
          y: { beginAtZero: true, title: { display: true, text: 'Lluvia (mm)' } },
          y2: { position: 'right', min: 18, max: 30, title: { display: true, text: 'Temperatura (°C)' }, grid: { drawOnChartArea: false } },
        },
      },
    });

    let mesPintado = -1;
    const mesCtrl = conectar(s, 'ed-mes', (v) => `${MESES_L[Math.floor(v) - 1] || 'diciembre'}`, (v) => {
      st.v = v;
      // El estado de Cartago sale del DATO (normal del mes frente al promedio mensual), no del esquema.
      const i = clamp(Math.floor(v) - 1, 0, 11), lat = Math.round(F.zcit(v));
      sal('lat').textContent = `≈ ${Math.abs(lat)}° ${lat > 0 ? 'N' : lat < 0 ? 'S' : ''} (esquema)`;
      if (i === mesPintado) return;                  // el resto solo cambia de un mes a otro
      mesPintado = i;
      sal('mm').textContent = `${num(LLUVIA_9120[i], 1)} mm`;
      sal('cartago').textContent = LLUVIA_9120[i] >= PROM_MES ? '🌧️ más lluvioso que el promedio' : '🌤️ menos lluvioso que el promedio';
      if (graf) { graf.data.datasets[0].backgroundColor = colores(i); graf.update('none'); }
    });
    const pintarPlay = botonPlay(sal('play'), st, '▶ Recorrer el año');
    sal('reiniciar').onclick = () => { st.play = false; pintarPlay(); mesCtrl.fijar(4.5); };

    // ---- Lienzo: corte sur–norte de la Amazonía al Caribe (esquema cualitativo; la lluvia del mes es dato) ----
    const rnd = azar(23);
    const gotas = Array.from({ length: cant(80) }, () => ({ x: rnd(), y: rnd(), v: 0.7 + rnd() * 0.6 }));
    const vapor = Array.from({ length: cant(60) }, () => ({ lat: -20 + rnd() * 45, f: rnd(), v: 0.1 + rnd() * 0.12 }));
    const hadley = Array.from({ length: cant(56) }, () => ({ f: rnd(), lado: rnd() < 0.5 ? -1 : 1, d: 0.72 + rnd() * 0.45, v: 0.7 + rnd() * 0.6 }));
    const polvo = Array.from({ length: 30 }, () => [rnd(), rnd() * 0.22, rnd()]);
    const arboles = Array.from({ length: 46 }, () => ({ lat: -19.5 + rnd() * 20, s: 0.7 + rnd() * 0.6 }));
    let rayo = 0, semRayo = 1, ultEst = '', pulso = 0;
    const LAT0 = -20, LAT1 = 25, MAXMM = Math.max(...LLUVIA_9120);
    animarLienzo(cx, s.querySelector('.ed-sim canvas'), (g, w, h, t, dt) => {
      if (st.play) { let v = st.v + dt * 0.9; if (v >= 12.95) v = 1; mesCtrl.fijar(v); }
      const X = (lat) => lerp(20, w - 20, (lat - LAT0) / (LAT1 - LAT0));
      const latDe = (x) => lerp(LAT0, LAT1, (x - 20) / (w - 40));
      const top = 30, sueloY = Math.round(h * 0.72), estrecho = w < 520, alto = sueloY - top;
      fondoNoche(g, w, h, t, polvo, [0.5, 0.05]);
      const hz = g.createLinearGradient(0, top, 0, sueloY); hz.addColorStop(0, 'rgba(121,207,255,0)'); hz.addColorStop(1, 'rgba(121,207,255,0.22)');
      g.fillStyle = hz; g.fillRect(0, 0, w, sueloY);
      // Sol cenital con su haz
      const dec = F.declinacion(st.v), xs = X(clamp(dec, LAT0 + 1, LAT1 - 1)), ys = 20;
      const haz = g.createLinearGradient(0, ys, 0, sueloY); haz.addColorStop(0, 'rgba(255,202,128,0.16)'); haz.addColorStop(1, 'rgba(255,202,128,0)');
      g.fillStyle = haz; g.beginPath(); g.moveTo(xs - 6, ys); g.lineTo(xs + 6, ys); g.lineTo(xs + 28, sueloY); g.lineTo(xs - 28, sueloY); g.closePath(); g.fill();
      const sol = g.createRadialGradient(xs, ys, 1, xs, ys, 28); sol.addColorStop(0, 'rgba(255,248,222,1)'); sol.addColorStop(0.28, 'rgba(255,202,128,0.9)'); sol.addColorStop(1, 'rgba(255,202,128,0)');
      g.fillStyle = sol; g.beginPath(); g.arc(xs, ys, 28, 0, Math.PI * 2); g.fill();
      // Relieve: Amazonía al sur, Andes con el Nevado del Ruiz cerca de Cartago, mar Caribe al norte
      const tierra = (lat) => {
        if (lat > 11.5) return sueloY + 8;
        let a = 6;
        if (lat > -5 && lat < 9) a += 0.16 * alto * Math.exp(-(((lat - 4.2) / 2.4) ** 2)) + 8 * Math.sin(lat * 2.3) ** 2 + 0.06 * alto * Math.exp(-(((lat - 4.9) / 0.45) ** 2));
        return sueloY - a;
      };
      // cordillera lejana (perspectiva aérea)
      g.beginPath(); g.moveTo(X(-6), sueloY);
      for (let x = X(-6); x <= X(11); x += 4) { const la = latDe(x); g.lineTo(x, sueloY - 4 - 0.22 * alto * Math.exp(-(((la - 3.5) / 3.2) ** 2)) - 6 * Math.sin(la * 3.1) ** 2); }
      g.lineTo(X(11), sueloY); g.closePath(); g.fillStyle = 'rgba(110,140,165,0.42)'; g.fill();
      // mar Caribe
      const xm = X(11.6);
      const marG = g.createLinearGradient(0, sueloY + 8, 0, h); marG.addColorStop(0, '#1d6fa3'); marG.addColorStop(1, '#06233d');
      g.fillStyle = marG; g.fillRect(xm, sueloY + 8, w - xm, h - sueloY - 8);
      g.strokeStyle = 'rgba(232,241,248,0.5)'; g.lineWidth = 1; g.beginPath();
      for (let x = xm; x <= w; x += 4) g.lineTo(x, sueloY + 8 + Math.sin(x / 9 + t * 2));
      g.stroke();
      // tierra en corte: suelo café y pasto con luz desde arriba
      const camino = () => { for (let x = 0; x <= xm + 2; x += 3) g.lineTo(x, tierra(latDe(x))); };
      g.beginPath(); g.moveTo(0, h); camino(); g.lineTo(xm + 2, h); g.closePath();
      const suelo = g.createLinearGradient(0, sueloY - 0.25 * alto, 0, h); suelo.addColorStop(0, '#5a4630'); suelo.addColorStop(1, '#17110b');
      g.fillStyle = suelo; g.fill();
      g.beginPath(); g.moveTo(0, tierra(LAT0)); camino();
      g.strokeStyle = '#2f6b3a'; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke();
      g.strokeStyle = 'rgba(140,210,120,0.55)'; g.lineWidth = 1.5; g.stroke();
      // nieve del Nevado del Ruiz
      const xN = X(4.9), yN = tierra(4.9);
      g.fillStyle = '#eef5fb'; g.beginPath(); g.moveTo(xN - 6, yN + 6); g.lineTo(xN, yN - 1); g.lineTo(xN + 6, yN + 6); g.lineTo(xN + 2, yN + 4); g.lineTo(xN - 2, yN + 7); g.closePath(); g.fill();
      // selva amazónica: copas con luz desde arriba a la izquierda
      arboles.forEach((a) => {
        const x = X(a.lat), y = tierra(a.lat) - 3, r = clamp(w * 0.007, 2.6, 4.5) * a.s;
        const G = g.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.1, x, y, r);
        G.addColorStop(0, '#7bc96f'); G.addColorStop(1, '#1f5a2c');
        g.fillStyle = G; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      });

      // ===== Celdas de Hadley: alisios que convergen abajo y aire que diverge arriba =====
      const zc = F.zcit(st.v), xz = X(zc);
      const Rh = w * 0.3, cyH = (top + 30 + sueloY - 22) / 2, ryH = (sueloY - 22 - top - 30) / 2;
      g.lineCap = 'round';
      const colaH = new Path2D(), cabH = new Path2D();
      hadley.forEach((p) => {
        p.f = (p.f + dt * 0.06 * p.v) % 1;
        const P = (f) => { const ph = Math.PI / 2 + 2 * Math.PI * f, cc = xz + p.lado * Rh / 2; return [cc + p.lado * (Rh / 2) * p.d * Math.cos(ph), cyH + ryH * p.d * Math.sin(ph)]; };
        const [x, y] = P(p.f), [x1, y1] = P(p.f - 0.018), [x0, y0] = P(p.f - 0.036);
        if (x < 2 || x > w - 2) return;
        colaH.moveTo(x0, y0); colaH.lineTo(x1, y1); cabH.moveTo(x1, y1); cabH.lineTo(x, y);
      });
      g.lineWidth = 1.3; g.strokeStyle = 'rgba(232,241,248,0.2)'; g.stroke(colaH);
      g.lineWidth = 1.6; g.strokeStyle = 'rgba(232,241,248,0.6)'; g.stroke(cabH);
      // ===== Vapor que se evapora y converge hacia la ZCIT =====
      const nb = top + alto * 0.5, sN = clamp(w * 0.026, 9, 16), altoN = nb - top - 22;
      // vapor: dos tandas (cerca del suelo, más visible; cerca de la nube, más tenue) en dos trazos
      const vBajo = new Path2D(), vAlto = new Path2D();
      vapor.forEach((p) => {
        p.f += dt * p.v; if (p.f > 1) { p.f = 0; p.lat = -20 + rnd() * 45; }
        const xA = X(p.lat), yA = tierra(p.lat) - 3, q = p.f, q2 = Math.max(0, q - 0.05), P2 = q < 0.5 ? vBajo : vAlto;
        P2.moveTo(lerp(xA, xz, q2 ** 1.6), lerp(yA, nb + 6, q2)); P2.lineTo(lerp(xA, xz, q ** 1.6), lerp(yA, nb + 6, q));
      });
      g.lineWidth = 1.4; g.strokeStyle = 'rgba(118,237,219,0.5)'; g.stroke(vBajo);
      g.strokeStyle = 'rgba(118,237,219,0.22)'; g.stroke(vAlto);
      // ===== ZCIT: torre de tormenta, lluvia y rayos =====
      g.lineWidth = 1.2; g.strokeStyle = 'rgba(160,210,255,0.65)'; g.beginPath();
      gotas.forEach((d) => {
        d.y += dt * d.v * 1.4; if (d.y > 1) { d.y = 0; d.x = rnd(); }
        const x = xz + (d.x - 0.5) * sN * 4.4, y = lerp(nb + sN * 0.4, tierra(latDe(x)), d.y);
        g.moveTo(x, y); g.lineTo(x - 1.5, y + 8);
      });
      g.stroke();
      nubeBella(g, xz - sN * 3.2, nb - sN * 0.2, sN * 0.6, 0.9, 0.35);
      cumulonimbo(g, xz, nb, altoN, sN, 0.97);
      rayo -= dt;
      if (rayo <= 0 && rnd() < dt * 0.4) { rayo = 0.13; semRayo = 1 + Math.floor(rnd() * 999); }
      if (rayo > 0) rayoDe(g, xz + sN * 0.4, nb + sN * 0.3, tierra(latDe(xz)) - 2, semRayo);
      // ===== Escorrentía: el agua vuelve al Caribe por el Cauca y el Magdalena =====
      g.save(); g.beginPath(); for (let la = 4.75; la <= 11.6; la += 0.25) { const x = X(la), y = tierra(la) + 7; if (la === 4.75) g.moveTo(x, y); else g.lineTo(x, y); }
      g.strokeStyle = 'rgba(121,207,255,0.25)'; g.lineWidth = 5; g.stroke();
      g.strokeStyle = 'rgba(121,207,255,0.95)'; g.lineWidth = 2; g.setLineDash([7, 6]); g.lineDashOffset = -t * 22; g.stroke(); g.restore();
      // ===== Cartago =====
      const xcA = X(4.75), ycA = tierra(4.75), cerca = Math.abs(zc - 4.75) < 3;
      if (cerca) { pulso = (pulso + dt * 0.8) % 1; g.strokeStyle = `rgba(255,202,128,${1 - pulso})`; g.lineWidth = 2; g.beginPath(); g.arc(xcA, ycA - 4, 6 + pulso * 18, 0, Math.PI * 2); g.stroke(); }
      g.save(); g.shadowColor = '#ffca80'; g.shadowBlur = 10; g.fillStyle = '#ffca80'; g.beginPath(); g.arc(xcA, ycA - 4, 4.5, 0, Math.PI * 2); g.fill(); g.restore();

      // ===== Lluvia normal de Cartago (dato IDEAM) en una mini gráfica =====
      const i = clamp(Math.floor(st.v) - 1, 0, 11);
      const px = 8, py = sueloY + 4, pw = Math.min(estrecho ? 150 : 200, X(1) - 14), phh = h - 18 - py;
      if (phh > 30 && pw > 90) {
        g.save(); g.fillStyle = 'rgba(4,14,26,0.8)'; g.strokeStyle = 'rgba(118,237,219,0.35)'; g.lineWidth = 1;
        g.beginPath(); if (g.roundRect) g.roundRect(px, py, pw, phh, 8); else g.rect(px, py, pw, phh); g.fill(); g.stroke(); g.restore();
        halo(g, estrecho ? `${MESES_L[i]}: ${num(LLUVIA_9120[i], 0)} mm` : `Cartago, ${MESES_L[i]}: ${num(LLUVIA_9120[i], 1)} mm (IDEAM)`, px + 7, py + 9, { tam: 9.5, color: '#bfe3ff', w: px + pw });
        const b0 = py + phh - 4, bh = phh - 22, bw = (pw - 12) / 12;
        LLUVIA_9120.forEach((mm, k) => {
          const x = px + 6 + k * bw, hh = bh * mm / MAXMM;
          const G = g.createLinearGradient(0, b0 - hh, 0, b0);
          G.addColorStop(0, k === i ? '#ffca80' : '#79cfff'); G.addColorStop(1, k === i ? 'rgba(255,202,128,0.35)' : 'rgba(121,207,255,0.22)');
          g.fillStyle = G; g.fillRect(x + 1, b0 - hh, Math.max(1, bw - 2), hh);
        });
        const yp = b0 - bh * PROM_MES / MAXMM;
        g.setLineDash([3, 3]); g.strokeStyle = 'rgba(232,241,248,0.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px + 6, yp); g.lineTo(px + pw - 6, yp); g.stroke(); g.setLineDash([]);
      }

      // ===== Rótulos medidos =====
      rotuloEsquema(g, w);
      halo(g, `Sol cenital ${num(Math.abs(dec), 0)}° ${dec >= 0 ? 'N' : 'S'}`, xs, ys + 24, { tam: 10, color: '#ffca80', alinear: 'center', w });
      chip(g, 'ZCIT', xz + sN * 2.3, nb + 2, { alinear: 'left', color: '#ffca80', w });
      halo(g, 'Cartago', xcA, ycA - 18, { tam: 10.5, peso: 800, color: '#ffca80', alinear: 'center', w });
      halo(g, 'alisios del SE →', 8, sueloY - 34, { tam: 10, color: '#e8f1f8' });
      if (!estrecho) {
        halo(g, '← alisios del NE', w - 8, sueloY - 34, { tam: 10, color: '#e8f1f8', alinear: 'right', w });
        halo(g, 'evaporación ↑', X(18), sueloY - 12, { tam: 10, color: '#76eddb', alinear: 'center', w });
      }
      halo(g, estrecho ? 'escorrentía' : 'escorrentía → Caribe', X(8.2), sueloY + 14, { tam: 9.5, color: '#79cfff', alinear: 'center', w });
      halo(g, 'mar Caribe', X(18.5), sueloY + 44, { tam: 10, color: '#bfe3ff', alinear: 'center', w });
      for (let lat = -20; lat <= 25; lat += estrecho ? 10 : 5) {
        if (X(lat) < px + pw + 16 && lat < 2) continue;   // bajo la mini gráfica no se rotula
        halo(g, lat === 0 ? '0° ecuador' : `${Math.abs(lat)}° ${lat > 0 ? 'N' : 'S'}`, X(lat), h - 7, { tam: 9, color: '#94a3b8', alinear: 'center', peso: 600, w });
      }
      vineta(g, w, h, 0.35);
      const est = `${MESES_L[i]} · ZCIT ≈ ${Math.abs(Math.round(zc))}° ${zc >= 0 ? 'N' : 'S'}${cerca ? ' · ZCIT cerca de Cartago (esquema)' : ''}`;
      if (est !== ultEst) { ultEst = est; sal('estado').textContent = est; }
    });
  }

  /* ==========================================================================
   * 9. SECCIÓN 5 — EL NIÑO Y LA NIÑA
   * ========================================================================== */
  /** Clasificación ONI (umbral ±0,5 °C de la NOAA). Usa Datos.clasificarOni si existe. */
  function clasificar(v) {
    if (typeof Datos !== 'undefined' && Datos.clasificarOni) return Datos.clasificarOni(v);
    const a = Math.abs(v);
    if (a < 0.5) return { fase: 'Neutral', intensidad: '' };
    return { fase: v > 0 ? 'El Niño' : 'La Niña', intensidad: a >= 2 ? 'muy fuerte' : a >= 1.5 ? 'fuerte' : a >= 1 ? 'moderado' : 'débil' };
  }
  const colorOni = (v) => (v >= 0.5 ? '#ef4444' : v <= -0.5 ? '#3b82f6' : '#64748b');

  function seccionEnso(cuerpo, cx) {
    const serie = cx.datos?.oni?.serie || [];
    const max = serie.reduce((m, x) => (x.oni > (m?.oni ?? -Infinity) ? x : m), null);
    const min = serie.reduce((m, x) => (x.oni < (m?.oni ?? Infinity) ? x : m), null);
    const ultimo = serie[serie.length - 1];
    const s = seccion(cuerpo, {
      id: 'enso', icono: '🌊', kicker: 'Océano y atmósfera', titulo: 'El Niño y La Niña',
      cotidiano: [
        { ico: '🛁', t: 'El agua de la tina empujada', d: 'Si soplas sobre una tina, el agua tibia de encima se amontona al otro lado. Los alisios soplan sobre el Pacífico y amontonan el agua caliente cerca de Asia.' },
        { ico: '🔁', t: 'Un columpio', d: 'El Pacífico «se columpia» cada pocos años entre caliente (El Niño) y frío (La Niña), pasando por neutral.' },
      ],
      idea: `<p>Normalmente los ${pal('alisios', 'vientos constantes que soplan hacia el ecuador desde el noreste y el sureste.')} empujan el agua caliente del Pacífico ecuatorial hacia Asia y frente a Suramérica aflora agua fría. Si los alisios se debilitan, el agua cálida se corre al este: es <b>El Niño</b>. Si se refuerzan, el Pacífico oriental se enfría más: es <b>La Niña</b>.</p>
        <p>En Colombia (IDEAM): <b>El Niño</b> → menos lluvia y más calor (sequías, incendios); <b>La Niña</b> → más lluvia, crecientes y deslizamientos.</p>`,
      formula: `<div class="ed-ecuacion">$$ \\mathrm{ONI}_k = \\frac{1}{3}\\sum_{j=k-1}^{k+1} \\Delta T_{\\text{mar},\\,j} $$</div>
        <ul class="ed-vars"><li>\\(\\Delta T_{\\text{mar},\\,j}\\): anomalía mensual de la temperatura superficial del mar en la región Niño 3.4, en \\(\\mathrm{°C}\\) (media móvil de 3 meses)</li><li>\\(\\mathrm{ONI} \\ge +0{,}5\\ \\mathrm{°C}\\) → El Niño · \\(\\mathrm{ONI} \\le -0{,}5\\ \\mathrm{°C}\\) → La Niña (umbral NOAA)</li><li>Se declara un episodio cuando se sostiene ≥ 5 temporadas seguidas.</li></ul>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto" role="img" aria-label="Corte del Pacífico ecuatorial de Asia a Suramérica: agua cálida, termoclina, afloramiento de agua fría, alisios y circulación de Walker con nubes de tormenta, que cambian con el índice ONI"></canvas></div>
        <div class="ed-controles">
          ${barraSim('▶ Recorrer un ciclo')}
          ${deslizador('ed-oni', '🌡️ ONI', -3, 3, 0.05, ultimo ? clamp(Math.round(ultimo.oni * 20) / 20, -3, 3) : 0)}
          <div class="ed-chips" role="group" aria-label="Fases"><button type="button" class="ed-chip" data-oni="-1.5">🔵 La Niña</button><button type="button" class="ed-chip" data-oni="0">⚪ Neutral</button><button type="button" class="ed-chip" data-oni="1.5">🔴 El Niño</button>${ultimo ? `<button type="button" class="ed-chip" data-oni="${ultimo.oni}">📡 Actual (${ultimo.temporada} ${ultimo.anio})</button>` : ''}</div>
        </div>
        <div class="ed-lecturas">
          <div><small>Fase</small><b data-ed="fase">—</b></div>
          <div class="ed-ancho"><small>Efecto típico en Colombia</small><b data-ed="efecto">—</b></div>
        </div>`,
      despues: `<div class="ed-tarjeta">
          <h3>📉 ONI de los últimos ~10 años <span class="ed-etq-dato">dato real</span></h3>
          <div class="ed-graf ed-graf-alta"><canvas aria-label="Serie del índice ONI: barras rojas El Niño, azules La Niña"></canvas></div>
          <p class="ed-oni-resumen" data-ed="resumen"></p>
          <p class="ed-nota-sim">${FUENTE.oni}. Rojo ≥ +0,5 °C (El Niño), azul ≤ −0,5 °C (La Niña), gris neutral. Las intensidades (débil…muy fuerte) son una convención de uso común, no oficial de la NOAA.</p>
        </div>`,
      actividades: `${hueco('vf-enso')}${voltear('Las caras del Pacífico', [
        { ico: '🔴', t: 'El Niño', frente: 'Pacífico más caliente', dorso: 'Los alisios se debilitan y el agua cálida se corre hacia Suramérica. En Colombia: menos lluvia, más calor, riesgo de sequía e incendios.' },
        { ico: '🔵', t: 'La Niña', frente: 'Pacífico más frío', dorso: 'Los alisios se refuerzan. En Colombia: más lluvia, crecientes de ríos y deslizamientos.' },
        { ico: '⚪', t: 'Neutral', frente: 'Ni lo uno ni lo otro', dorso: 'La temperatura del mar está cerca de lo normal: lluvias parecidas a las de siempre.' },
        { ico: '📏', t: 'Índice ONI', frente: '¿Cómo se sabe?', dorso: 'La NOAA mide cuánto se aleja la temperatura del mar de lo normal. Desde +0,5 °C es El Niño; desde −0,5 °C, La Niña.' },
      ])}`,
      sabias: max && min
        ? `<p>En la serie del ONI desde ${serie[0].anio}, el valor más alto es <b>${sig(max.oni, 2)} °C</b> (${max.temporada} ${max.anio}) y el más bajo <b>${sig(min.oni, 2)} °C</b> (${min.temporada} ${min.anio}).</p><p>El valor más reciente es <b>${sig(ultimo.oni, 2)} °C</b> (${ultimo.temporada} ${ultimo.anio}): ${clasificar(ultimo.oni).fase}${clasificar(ultimo.oni).intensidad ? ` ${clasificar(ultimo.oni).intensidad}` : ''}. ${fuente(FUENTE.oni)}</p>`
        : '<p>El Niño y La Niña son dos caras del mismo fenómeno acoplado océano–atmósfera: ENOS (El Niño–Oscilación del Sur).</p>',
      aprendi: [
        'Los alisios empujan el agua caliente del Pacífico hacia Asia.',
        'El Niño: el Pacífico se calienta; en Colombia suele llover menos y hacer más calor.',
        'La Niña: el Pacífico se enfría; en Colombia suele llover más.',
        'El índice ONI de la NOAA dice en qué fase estamos (umbral ±0,5 °C).',
      ],
      pregunta: {
        enunciado: 'Si el ONI vale −1,2 °C durante seis temporadas seguidas, ¿qué esperarías en Cartago?',
        opciones: ['Más lluvia, crecientes y riesgo de deslizamientos', 'Sequía y más calor', 'Ningún cambio', 'Más sismos'],
        correcta: 0,
        explicacion: '−1,2 °C ≤ −0,5 °C sostenido: es un episodio de La Niña, que en Colombia suele traer más lluvia. (ENOS no tiene relación con los sismos.)',
      },
    });
    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
    vf(s.querySelector('[data-act="vf-enso"]'), '¿Verdadero o falso?', [
      { a: 'El Niño suele traer más lluvia a Colombia.', v: false, e: 'Suele traer menos lluvia y más calor; La Niña trae más lluvia.' },
      { a: 'El Niño y La Niña empiezan en el océano Pacífico.', v: true, e: 'Son cambios en la temperatura del Pacífico ecuatorial y en los vientos alisios.' },
      { a: 'El Niño puede causar sismos.', v: false, e: 'No: es un fenómeno del océano y la atmósfera; los sismos vienen de las placas.' },
    ]);
    const st = { oni: 0, vis: 0, play: false, ciclo: 0 };

    // Gráfica de los últimos 120 valores (≈10 años)
    const ult = serie.slice(-120);
    if (ult.length) {
      const lineas = (v, etiqueta) => ({ type: 'line', label: etiqueta, data: ult.map(() => v), borderColor: 'rgba(226,232,240,0.45)', borderDash: [5, 4], borderWidth: 1.2, pointRadius: 0, fill: false });
      cx.grafica(s.querySelector('.ed-tarjeta canvas'), {
        type: 'bar',
        data: {
          labels: ult.map((x) => `${x.temporada} ${x.anio}`),
          datasets: [
            { type: 'bar', label: 'ONI (°C)', data: ult.map((x) => x.oni), backgroundColor: ult.map((x) => colorOni(x.oni)), borderRadius: 2, barPercentage: 1, categoryPercentage: 0.92 },
            lineas(0.5, 'Umbral +0,5 °C'), lineas(-0.5, 'Umbral −0,5 °C'),
          ],
        },
        options: {
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${sig(c.parsed.y, 2)} °C` } } },
          scales: { x: { ticks: { maxTicksLimit: 10, maxRotation: 0 } }, y: { title: { display: true, text: 'ONI (°C)' } } },
        },
      });
      const nN = ult.filter((x) => x.oni >= 0.5).length, nA = ult.filter((x) => x.oni <= -0.5).length;
      sal('resumen').innerHTML = `De ${ult.length} temporadas (${ult[0].temporada} ${ult[0].anio} → ${ultimo.temporada} ${ultimo.anio}): <b style="color:#fca5a5">${nN} en condición El Niño</b>, <b style="color:#93c5fd">${nA} en condición La Niña</b> y ${ult.length - nN - nA} neutrales.`;
    } else {
      sal('resumen').textContent = 'La serie del ONI no está disponible en este momento.';
    }

    const ctrl = conectar(s, 'ed-oni', (v) => `${sig(v, 2)} °C`, (v) => {
      st.oni = v;
      const c = clasificar(v);
      const f = sal('fase'); f.textContent = `${c.fase}${c.intensidad ? ` (${c.intensidad})` : ''}`; f.style.color = colorOni(v) === '#64748b' ? '' : colorOni(v);
      sal('efecto').textContent = v >= 0.5 ? '☀️ Menos lluvia, más calor; riesgo de sequía e incendios forestales'
        : v <= -0.5 ? '🌧️ Más lluvia; crecientes de ríos y deslizamientos' : '⛅ Lluvias cercanas a lo normal';
    });
    s.querySelectorAll('[data-oni]').forEach((b) => { b.onclick = () => ctrl.fijar(clamp(+b.dataset.oni, -3, 3)); });
    if (ultimo) ctrl.fijar(clamp(ultimo.oni, -3, 3));   // arranca en el valor real (el <input> lo redondearía al paso)

    // ---- Lienzo: corte del Pacífico ecuatorial (esquema cualitativo) ----
    const rnd = azar(3);
    const walker = Array.from({ length: cant(64) }, () => ({ f: rnd(), v: 0.75 + rnd() * 0.5, d: 0.8 + rnd() * 0.4 }));
    const tibia = Array.from({ length: cant(56) }, () => ({ x: rnd(), y: 0.08 + rnd() * 0.84, v: 0.5 + rnd() }));
    const fria = Array.from({ length: cant(24) }, () => ({ f: rnd(), x: rnd(), v: 0.6 + rnd() * 0.6 }));
    const gotasC = Array.from({ length: cant(46) }, () => ({ x: rnd(), y: rnd(), v: 0.7 + rnd() * 0.6 }));
    const polvo = Array.from({ length: 36 }, () => [rnd(), rnd() * 0.3, rnd()]);
    let rayo = 0, semRayo = 1, ultEst = '';
    const pintarPlay = botonPlay(sal('play'), st, '▶ Recorrer un ciclo');
    // Al arrancar, el ciclo continúa desde el valor actual del deslizador (sin saltos)
    sal('play').addEventListener('click', () => { if (st.play) st.ciclo = Math.asin(clamp(st.oni / 2.2, -1, 1)); });
    sal('reiniciar').onclick = () => { st.play = false; pintarPlay(); ctrl.fijar(ultimo ? clamp(ultimo.oni, -3, 3) : 0); };
    animarLienzo(cx, s.querySelector('.ed-sim canvas'), (g, w, h, t, dt) => {
      if (st.play) { st.ciclo += dt * 0.25; ctrl.fijar(Math.round(2.2 * Math.sin(st.ciclo) * 20) / 20); }
      st.vis = seguir(st.vis, st.oni, dt, 3);
      const o = st.vis, n = clamp(o / 2.5, -1, 1);
      const top = 34, mar = Math.round(h * 0.47), fondo = h - 4;
      const xo0 = w * 0.07, xo1 = w * 0.9, ancho = xo1 - xo0;
      const estrecho = w < 520;
      fondoNoche(g, w, h, t, polvo, [0.3, 0.15]);
      // Brillo cálido del horizonte sobre la piscina de agua caliente
      const xc = w * clamp(0.25 + 0.3 * n, 0.2, 0.58);   // donde sube el aire (convección)
      const xd = w * 0.84;                                  // donde baja (Pacífico oriental)
      const hz = g.createRadialGradient(xc, mar, 0, xc, mar, w * 0.42);
      hz.addColorStop(0, 'rgba(255,160,90,0.30)'); hz.addColorStop(1, 'rgba(255,160,90,0)');
      g.fillStyle = hz; g.fillRect(0, 0, w, mar);

      // ===== Océano =====
      const tilt = 7 * (1 - 0.9 * n);   // el nivel del mar es más alto al oeste (exagerado)
      const yS = (x) => mar - tilt * (0.5 - (x - xo0) / ancho) + Math.sin(x / 18 + t * 1.6) * 1.2;
      const dl = 0.6 - 0.08 * n, de = clamp(0.2 + 0.3 * n, 0.07, 0.55);
      const yT = (x) => mar + lerp(dl, de, clamp((x - xo0) / ancho, 0, 1) ** 1.3) * (fondo - mar) + Math.sin(x / 40 + t * 0.8) * 1.5;
      const trazo = (f, x0, x1, paso) => { for (let x = x0; paso > 0 ? x <= x1 + 0.1 : x >= x1 - 0.1; x += paso) g.lineTo(x, f(x)); };
      // agua fría profunda
      g.beginPath(); g.moveTo(xo0, fondo); trazo(yS, xo0, xo1, 6); g.lineTo(xo1, fondo); g.closePath();
      const prof = g.createLinearGradient(0, mar, 0, fondo); prof.addColorStop(0, '#0d4a78'); prof.addColorStop(1, '#03101f');
      g.fillStyle = prof; g.fill();
      // capa cálida (de la superficie a la termoclina); su borde se corre al este con El Niño
      const borde = clamp(0.42 + 0.32 * n, 0.12, 0.95);
      g.save();
      g.beginPath(); g.moveTo(xo0, yS(xo0)); trazo(yS, xo0, xo1, 6); trazo(yT, xo1, xo0, -6); g.closePath();
      const cal = g.createLinearGradient(xo0, 0, xo1, 0);
      cal.addColorStop(0, '#ff5a36'); cal.addColorStop(clamp(borde - 0.16, 0.01, 0.97), '#ffa04a');
      cal.addColorStop(clamp(borde + 0.06, 0.02, 0.98), '#2fb7c4'); cal.addColorStop(1, '#1d6fa3');
      g.fillStyle = cal; g.fill(); g.clip();
      const vv = g.createLinearGradient(0, mar - 12, 0, mar + (fondo - mar) * 0.6);
      vv.addColorStop(0, 'rgba(255,255,255,0.22)'); vv.addColorStop(1, 'rgba(2,9,18,0.38)');
      g.fillStyle = vv; g.fillRect(xo0, mar - 20, ancho, fondo - mar + 20);
      // corrientes de agua tibia: al oeste en años normales, al este con El Niño
      const vx = -0.05 * (1 - 1.5 * n);
      g.lineCap = 'round'; g.lineWidth = 1.3; g.strokeStyle = 'rgba(255,240,210,0.38)'; g.beginPath();
      tibia.forEach((p) => {
        p.x += dt * vx * p.v; if (p.x < 0) p.x += 1; if (p.x > 1) p.x -= 1;
        const x = lerp(xo0, xo1, p.x), y = lerp(yS(x) + 3, yT(x) - 3, p.y), L = clamp(vx * p.v * ancho * 0.5, -26, 26);
        g.moveTo(x - L, y); g.lineTo(x, y);
      });
      g.stroke();
      g.restore();
      // afloramiento de agua fría frente a Suramérica (se debilita con El Niño)
      const af = clamp(1 - 0.85 * n, 0.05, 1.8);
      g.lineCap = 'round'; g.lineWidth = 1.7;
      g.strokeStyle = `rgba(118,237,219,${0.6 * Math.min(1, af)})`; g.beginPath();
      fria.forEach((p) => {
        p.f += dt * 0.18 * p.v * af; if (p.f > 1) { p.f = 0; p.x = rnd(); }
        const x = xo1 - 8 - p.x * ancho * 0.13 - p.f * ancho * 0.05, y = lerp(fondo - 8, yS(x) + 4, p.f);
        if (p.f > 0.04 && p.f < 0.96) { g.moveTo(x + 3, y + 13); g.lineTo(x, y); }
      });
      g.stroke();
      // termoclina luminosa y brillo de la superficie
      // termoclina luminosa: halo ancho translúcido + línea fina (sin shadowBlur)
      g.beginPath(); g.moveTo(xo0, yT(xo0)); trazo(yT, xo0, xo1, 6);
      g.strokeStyle = 'rgba(255,202,128,0.22)'; g.lineWidth = 6; g.stroke();
      g.strokeStyle = 'rgba(255,202,128,0.95)'; g.lineWidth = 1.8; g.stroke();
      g.strokeStyle = 'rgba(232,241,248,0.6)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(xo0, yS(xo0)); trazo(yS, xo0, xo1, 6); g.stroke();

      // ===== Tierras: islas de Asia–Oceanía (oeste) y Andes de Suramérica (este) =====
      const roca = (x0, x1) => { const R = g.createLinearGradient(0, mar, 0, fondo); R.addColorStop(0, '#3d3a33'); R.addColorStop(1, '#121212'); g.fillStyle = R; g.fillRect(x0, mar - 2, x1 - x0, fondo - mar + 6); };
      roca(0, xo0); roca(xo1, w);
      g.beginPath(); g.moveTo(0, mar + 2);
      for (let x = 0; x <= xo0 + 4; x += 3) g.lineTo(x, mar - 8 - 7 * Math.sin(x / 9) ** 2);
      g.lineTo(xo0 + 4, mar + 2); g.closePath();
      const verdeO = g.createLinearGradient(0, mar - 20, 0, mar + 2); verdeO.addColorStop(0, '#59a862'); verdeO.addColorStop(1, '#1d4a2b');
      g.fillStyle = verdeO; g.fill();
      palma(g, xo0 * 0.45, mar - 10, clamp(w * 0.03, 10, 18));
      const xa = w * 0.955, ya = mar - (mar - top) * 0.55;
      g.beginPath(); g.moveTo(xo1 - 2, mar + 2); g.lineTo(xo1 + (xa - xo1) * 0.3, mar - 8);
      g.lineTo(xa - 6, ya + 9); g.lineTo(xa, ya); g.lineTo(xa + 6, ya + 7); g.lineTo(w, ya + 22); g.lineTo(w, mar + 2); g.closePath();
      const andes = g.createLinearGradient(xo1, ya, w, mar); andes.addColorStop(0, '#7b8a66'); andes.addColorStop(0.5, '#3f5c3b'); andes.addColorStop(1, '#1d3524');
      g.fillStyle = andes; g.fill();
      g.fillStyle = '#eef5fb'; g.beginPath(); g.moveTo(xa - 5, ya + 8); g.lineTo(xa, ya); g.lineTo(xa + 5, ya + 6); g.lineTo(xa + 2, ya + 9); g.lineTo(xa - 1, ya + 6); g.closePath(); g.fill();

      // ===== Atmósfera: circulación de Walker (partículas con estela) =====
      const k = clamp(1 - 0.75 * n, 0.12, 1.9);
      const cxw = (xc + xd) / 2, rx = (xd - xc) / 2, cy = top + (mar - top) * 0.52, ry = (mar - top) * 0.36;
      const Pw = (f, d) => { const ph = Math.PI / 2 + 2 * Math.PI * f; return [cxw + rx * d * Math.cos(ph), cy + ry * d * Math.sin(ph)]; };
      // estela: cola tenue y cabeza brillante, cada una en un solo trazo
      const cola = [], cabeza = [];
      walker.forEach((p) => {
        p.f = (p.f + dt * 0.07 * p.v * k) % 1;
        const l = 0.035 * Math.min(1.4, k);
        cola.push(Pw(p.f - l, p.d), Pw(p.f - l / 2, p.d)); cabeza.push(Pw(p.f - l / 2, p.d), Pw(p.f, p.d));
      });
      const trazar = (pts, c, an) => { g.strokeStyle = c; g.lineWidth = an; g.beginPath(); for (let q = 0; q < pts.length; q += 2) { g.moveTo(pts[q][0], pts[q][1]); g.lineTo(pts[q + 1][0], pts[q + 1][1]); } g.stroke(); };
      trazar(cola, `rgba(232,241,248,${0.12 + 0.18 * Math.min(1, k)})`, 1.4);
      trazar(cabeza, `rgba(232,241,248,${0.3 + 0.45 * Math.min(1, k)})`, 1.7);
      // Convección: cumulonimbo sobre el agua más caliente, con lluvia y rayos
      const sN = clamp(w * 0.028, 9, 17), yb = top + (mar - top) * 0.6, altoN = (mar - top) * 0.42;
      g.lineWidth = 1.2; g.strokeStyle = 'rgba(160,210,255,0.6)'; g.beginPath();
      gotasC.forEach((d) => {
        d.y += dt * d.v * 1.3; if (d.y > 1) { d.y = 0; d.x = rnd(); }
        const x = xc + (d.x - 0.5) * sN * 3, y = lerp(yb + sN * 0.4, yS(x), d.y);
        g.moveTo(x, y); g.lineTo(x - 1.5, y + 7);
      });
      g.stroke();
      cumulonimbo(g, xc, yb, altoN, sN, 0.97);
      rayo -= dt;
      if (rayo <= 0 && rnd() < dt * 0.35) { rayo = 0.14; semRayo = 1 + Math.floor(rnd() * 999); }
      if (rayo > 0) rayoDe(g, xc + sN * 0.3, yb + sN * 0.3, mar - 2, semRayo);

      // ===== Colombia: efecto típico (esquema) =====
      const xi = w * 0.935, yi = Math.max(top + 4, ya - 30);
      if (o >= 0.5) {
        const sol = g.createRadialGradient(xi, yi, 2, xi, yi, 26);
        sol.addColorStop(0, 'rgba(255,236,170,1)'); sol.addColorStop(0.35, 'rgba(255,202,128,0.75)'); sol.addColorStop(1, 'rgba(255,202,128,0)');
        g.fillStyle = sol; g.beginPath(); g.arc(xi, yi, 26, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(255,202,128,0.7)'; g.lineWidth = 1.5;
        for (let a = 0; a < 8; a++) { const an = a * Math.PI / 4 + t * 0.4; g.beginPath(); g.moveTo(xi + Math.cos(an) * 12, yi + Math.sin(an) * 12); g.lineTo(xi + Math.cos(an) * 18, yi + Math.sin(an) * 18); g.stroke(); }
      } else if (o <= -0.5) {
        g.lineWidth = 1.2;
        for (let q = 0; q < 7; q++) { const y = yi + 6 + ((t * 55 + q * 9) % 22); g.strokeStyle = 'rgba(160,210,255,0.8)'; g.beginPath(); g.moveTo(xi - 12 + q * 4, y); g.lineTo(xi - 13.5 + q * 4, y + 6); g.stroke(); }
        nubeBella(g, xi, yi, 9, 1, 0.8);
      } else nubeBella(g, xi, yi, 8, 0.9, 0.1);

      // ===== Rótulos medidos =====
      const c = clasificar(o), colF = o >= 0.5 ? '#ff9f7a' : o <= -0.5 ? '#79cfff' : '#e8f1f8';
      chip(g, `${c.fase}${c.intensidad && !estrecho ? ` (${c.intensidad})` : ''} · ONI ${sig(o, 2)} °C`, 8, 16, { alinear: 'left', color: colF, w });
      rotuloEsquema(g, w);
      if (!estrecho) halo(g, 'circulación de Walker', cxw, top + 2, { tam: 10.5, color: '#bfe3ff', alinear: 'center', w });
      const tA = k > 1.25 ? 'alisios fuertes' : k < 0.55 ? 'alisios débiles' : 'alisios';
      halo(g, `← ${tA}`, cxw + rx * 0.25, cy + ry - 12, { tam: 10.5, color: '#e8f1f8', alinear: 'center', w });
      halo(g, 'agua cálida', xo0 + 6, mar + 16, { tam: 10.5, color: '#fff3e0' });
      halo(g, 'termoclina', xo0 + 6, yT(xo0) + 13, { tam: 10, color: '#ffca80' });
      halo(g, 'agua fría profunda', (xo0 + xo1) / 2, fondo - 11, { tam: 10, color: '#9fd8ff', alinear: 'center', w });
      if (af > 0.35) halo(g, estrecho ? 'sube agua fría' : 'afloramiento: sube agua fría', xo1 - 6, fondo - 30, { tam: 10, color: '#76eddb', alinear: 'right', w });
      halo(g, estrecho ? 'Asia' : 'Asia · Oceanía', 4, mar - 32, { tam: 10, color: '#d1fae5' });
      halo(g, `Colombia${o >= 0.5 ? ' · seco' : o <= -0.5 ? ' · lluvioso' : ''}`, w - 4, yi + 22, { tam: 10, peso: 800, color: '#d1fae5', alinear: 'right', w });
      vineta(g, w, h, 0.4);
      // Estado (solo cambia el DOM cuando cambia el texto)
      const est = `${c.fase} · ${tA}${af > 0.35 ? ' · aflora agua fría' : ''}`;
      if (est !== ultEst) { ultEst = est; sal('estado').textContent = est; }
    });
  }

  /* ==========================================================================
   * 10. SECCIÓN 6 — ¿QUÉ ES UN SISMO?
   * ========================================================================== */
  function seccionSismos(cuerpo, cx) {
    const s = seccion(cuerpo, {
      id: 'sismos', icono: '🌎', kicker: 'Tierra que se mueve', titulo: '¿Qué es un sismo y qué hago si tiembla?',
      cotidiano: [
        { ico: '🪵', t: 'Un palito que se dobla', d: 'Lo doblas… se dobla… se dobla… ¡crac! Al romperse, tu mano vibra. Las rocas hacen lo mismo: aguantan tensión durante años y se rompen de golpe.' },
        { ico: '💧', t: 'Una piedra en un charco', d: 'Del punto donde cae salen ondas en círculos. Del lugar donde se rompe la roca salen ondas en todas las direcciones.' },
        { ico: '💡', t: 'Un bombillo', d: 'Tiene una sola potencia, pero alumbra más cerca que lejos. La magnitud es la «potencia» del sismo; la intensidad es cuánto lo sientes donde estás.' },
      ],
      idea: `<p>Un <b>sismo</b> (temblor o terremoto) es la sacudida del suelo cuando las rocas, que estaban apretadas, se rompen o se deslizan de golpe en una ${pal('falla', 'grieta grande en las rocas por donde los bloques se pueden mover.')}.</p>
        <p>El punto bajo tierra donde empieza la ruptura es el ${pal('foco o hipocentro', 'lugar bajo tierra donde se rompe la roca y empieza el sismo.')}; el punto de la superficie justo encima es el ${pal('epicentro', 'punto de la superficie que queda justo encima del foco.')}.</p>
        <p>Desde el foco viajan ${pal('ondas sísmicas', 'vibraciones que viajan por dentro de la Tierra y por su superficie, como las ondas en el agua.')}. Primero llega la onda <b>P</b> (un golpe suave) y después la <b>S</b> (la sacudida fuerte). Mueve los deslizadores: entre más lejos estás, más tiempo pasa entre las dos.</p>`,
      teoria: [
        { ico: '🎯', t: 'Foco y epicentro', html: '<p>El <b>foco</b> está bajo tierra: a pocos km (sismos <b>someros</b>) o a más de 70 km (sismos <b>intermedios</b>, muy comunes bajo el Eje Cafetero). El <b>epicentro</b> es su «sombra» en la superficie: es el punto que muestran los mapas.</p>' },
        { ico: '〰️', t: 'Tres clases de ondas', html: '<ul><li><b>P</b>: empuja y jala, como un acordeón. Es la más rápida: el primer golpe.</li><li><b>S</b>: sacude de lado, como una cuerda que agitas. Más lenta; no cruza líquidos.</li><li><b>Superficiales</b>: viajan por la superficie y hacen rodar el suelo como olas. Son las más lentas y las que más daño causan.</li></ul>' },
        { ico: '📏', t: 'Magnitud no es intensidad', html: '<p><b>Magnitud</b>: una sola cifra por sismo; mide la energía que se liberó en el foco. Cada grado más es unas <b>32 veces</b> más energía.</p><p><b>Intensidad</b>: cuánto se sintió y qué daños hubo en <i>cada lugar</i>. Se escribe en números romanos, de I a XII (escala de Mercalli Modificada). Un mismo sismo tiene muchas intensidades.</p>' },
        { ico: '🔮', t: '¿Se pueden predecir?', html: '<p><b>No.</b> Nadie puede decir el día, la hora, el lugar y la magnitud de un sismo futuro. Desconfía de mensajes en cadena que «anuncian» terremotos.</p><p>Sí se sabe <b>dónde</b> son más probables, y algunos países tienen <b>alertas tempranas</b>: detectan un sismo que ya empezó y avisan segundos antes de que llegue la onda S. No es predecir: es ganarle la carrera a la onda.</p>' },
        { ico: '🛡️', t: 'Qué hacer: agáchate, cúbrete, sujétate', clase: 'ed-alerta', html: '<ul><li><b>Antes</b>: plan familiar, morral de emergencia, muebles altos asegurados a la pared.</li><li><b>Durante</b>: <b>agáchate</b>, <b>cúbrete</b> la cabeza y el cuello bajo una mesa firme y <b>sujétate</b> hasta que pare. Lejos de ventanas. No corras por escaleras ni uses ascensores.</li><li><b>Después</b>: sal con calma por la ruta de evacuación, ayuda a los heridos, no prendas fósforos si huele a gas e infórmate por canales oficiales. Emergencias: <b>123</b>.</li></ul>' },
      ],
      actividades: `${hueco('orden-sismo')}${hueco('vf-sismo')}${voltear('Ondas y medidas: ¿qué es cada una?', [
        { ico: '🪗', t: 'Onda P', frente: 'La primera en llegar', dorso: 'Comprime y estira la roca en la dirección en que viaja, como un acordeón. Es la más rápida: unos 6 km cada segundo en la corteza.' },
        { ico: '🪢', t: 'Onda S', frente: 'La sacudida fuerte', dorso: 'Mueve la roca de lado, como una cuerda que agitas. Va a unos 3,5 km/s y no atraviesa líquidos.' },
        { ico: '🌊', t: 'Ondas superficiales', frente: 'Las que más dañan', dorso: 'Viajan por la superficie y hacen rodar el suelo como olas del mar. Son las más lentas y las más destructivas.' },
        { ico: '💪', t: 'Magnitud', frente: 'La «potencia» del sismo', dorso: 'Una sola cifra por sismo: la energía liberada en el foco. Cada grado más ≈ 32 veces más energía.' },
        { ico: '🏠', t: 'Intensidad', frente: '¿Cuánto se sintió aquí?', dorso: 'Lo que se sintió y los daños en cada lugar (I a XII, Mercalli Modificada). Cambia de un pueblo a otro.' },
      ])}`,
      aprendi: [
        'Un sismo es la sacudida que se produce cuando las rocas se rompen de golpe en una falla.',
        'El foco está bajo tierra; el epicentro es el punto de la superficie justo encima.',
        'Primero llega la onda P, después la S y al final las superficiales, que más dañan.',
        'Magnitud: energía del sismo (una cifra). Intensidad: lo que se siente en cada lugar.',
        'Los sismos no se pueden predecir; sí podemos prepararnos: agáchate, cúbrete y sujétate.',
      ],
      formula: `<div class="ed-ecuacion">$$ t_S - t_P = d\\left(\\frac{1}{V_S} - \\frac{1}{V_P}\\right) $$</div>
        <ul class="ed-vars"><li>\\(V_P = ${tn(VP, 1)}\\ \\mathrm{km/s}\\), \\(V_S = ${tn(VS, 1)}\\ \\mathrm{km/s}\\) (promedios corticales supuestos); \\(d\\) en km, tiempos en s</li><li>Despejando: \\(d \\approx 8{,}4\\ \\mathrm{km/s}\\cdot\\left(t_S - t_P\\right)\\)</li></ul>
        <div class="ed-ecuacion ed-ec2">$$ \\begin{aligned} \\log_{10} E &= 1{,}5\\,M + 4{,}8 \\\\ \\frac{E(M+1)}{E(M)} &= 10^{1{,}5} \\approx 31{,}6 \\end{aligned} $$</div>
        <ul class="ed-vars"><li>\\(E\\) en julios (\\(\\mathrm{J}\\)); dos grados: \\(10^{3} = 1000\\) veces más energía</li></ul>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto2" role="img" aria-label="Ondas P y S que viajan desde el foco hasta Cartago y el sismograma que registran"></canvas></div>
        <div class="ed-controles">${barraSim('⏸ Pausar')}</div>
        <div class="ed-controles ed-dos">
          ${deslizador('ed-dist', '📏 Distancia epicentral', 5, 300, 1, 100)}
          ${deslizador('ed-prof', '⬇️ Profundidad del foco', 0, 150, 1, 30)}
        </div>
        <div class="ed-lecturas ed-l4">
          <div><small>Distancia al foco</small><b data-ed="d">—</b></div>
          <div><small>Llega la onda P</small><b data-ed="tp">—</b></div>
          <div><small>Llega la onda S</small><b data-ed="ts">—</b></div>
          <div><small>S − P</small><b data-ed="sp">—</b></div>
        </div>`,
      mas: tarjetaPlano('Tiempos de llegada de las ondas P y S', 'Arrastra el punto amarillo para mover a Cartago más cerca o más lejos del foco. La separación vertical entre las dos rectas es \\(t_S - t_P\\), que crece en proporción a la distancia: así se ubican los sismos con tres o más estaciones.'),
      despues: `<div class="ed-rejilla ed-rejilla-b">
          <div class="ed-tarjeta">
            <h3>💥 ¿Cuánta energía libera un sismo?</h3>
            <div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-bajo" role="img" aria-label="Esferas cuyo volumen es proporcional a la energía de sismos de magnitud M−2, M−1 y M"></canvas></div>
            <div class="ed-controles">${deslizador('ed-mag', '📐 Magnitud M', 3, 9, 0.1, 6)}</div>
            <div class="ed-lecturas">
              <div><small>Energía radiada</small><b data-ed="E">—</b></div>
              <div><small>Equivale a</small><b data-ed="tnt">—</b></div>
              <div><small>Frente a M − 1</small><b>× ${num(10 ** 1.5, 1)}</b></div>
            </div>
            <p class="ed-nota-sim">El <b>tamaño</b> (volumen) de cada esfera representa la energía: de una a la siguiente el volumen crece unas 31,6 veces. 1 t de TNT = 4,184 × 10⁹ J (julios).</p>
          </div>
          <div class="ed-tarjeta">
            <h3>📍 Sismos alrededor de Cartago <span class="ed-etq-dato">dato real</span></h3>
            <div class="ed-sismo-datos" data-ed="local"><p class="ed-nota-sim">Cargando el catálogo…</p></div>
            <div class="ed-graf"><canvas aria-label="Número de sismos por rango de magnitud, escala logarítmica"></canvas></div>
            <p class="ed-nota-sim">${FUENTE.sismos}. Distancias epicentrales (sobre la superficie). Ubicaciones y profundidades del USGS: otras agencias, como el SGC, pueden reportar valores algo distintos para el mismo sismo. Fíjate: por cada grado de magnitud hay muchos menos sismos (ley de Gutenberg–Richter). El catálogo puede estar incompleto para los sismos menores de las primeras décadas.</p>
          </div>
        </div>`,
      sabias: '<p>Colombia está donde se encuentran las placas de <b>Nazca</b>, <b>Suramericana</b> y <b>Caribe</b>. La placa de Nazca se hunde bajo nosotros: por eso hay sismos <b>intermedios</b> (70–300 km de profundidad) que se sienten en zonas muy amplias.</p><p data-ed="destacado"></p>',
      pregunta: {
        enunciado: 'En Cartago, un sismógrafo registra primero un golpe suave y segundos después una sacudida fuerte. ¿Qué onda llegó primero?',
        opciones: ['La onda S', 'La onda P', 'Las ondas superficiales', 'Llegan todas a la vez'],
        correcta: 1,
        explicacion: `La P es más rápida (${num(VP, 1)} km/s contra ${num(VS, 1)} km/s de la S): siempre llega primero.`,
      },
    });
    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
    ordenar(s.querySelector('[data-act="orden-sismo"]'), 'Si tiembla, ¿en qué orden actúo?', 'Pon los pasos en orden, de lo primero (1) a lo último (6).', [
      '🎒 Antes: preparo con mi familia un plan y un morral de emergencia',
      '⬇️ Siento que tiembla: me AGACHO',
      '🪑 Me CUBRO la cabeza y el cuello bajo una mesa firme',
      '✊ Me SUJETO de la mesa hasta que pare la sacudida',
      '🚶 Cuando para, salgo con calma por la ruta de evacuación',
      '📍 Voy al punto de encuentro y sigo las indicaciones oficiales',
    ], 17);
    vf(s.querySelector('[data-act="vf-sismo"]'), '¿Mito o realidad?', [
      { a: 'Hay un «clima de terremoto»: cuando hace mucho calor, va a temblar.', v: false, e: 'Los sismos nacen a kilómetros bajo tierra; el clima no los causa ni los anuncia.' },
      { a: 'La onda P siempre llega antes que la onda S.', v: true, e: 'Es más rápida (unos 6 km/s contra 3,5 km/s de la S).' },
      { a: 'Un sismo de magnitud 6 libera el doble de energía que uno de magnitud 3.', v: false, e: 'Cada grado multiplica la energía por unas 32 veces: de 3 a 6 son unas 31 600 veces más.' },
      { a: 'Un mismo sismo puede sentirse fuerte en Cartago y suave en Bogotá.', v: true, e: 'La magnitud es una sola, pero la intensidad cambia según la distancia y el suelo de cada lugar.' },
      { a: 'Durante la sacudida lo mejor es bajar corriendo por las escaleras.', v: false, e: 'Correr durante el sismo causa caídas y golpes. Agáchate, cúbrete y sujétate; sal cuando pare.' },
    ], ['✔ Realidad', '✘ Mito']);
    figuraDetalle(s, 'sismografo.html', 'Figura en detalle: el sismógrafo');
    const st = { x: 100, z: 30, tau: 0, M: 6, Mvis: 6, play: true };
    botonPlay(sal('play'), st, '▶ Reproducir');
    sal('reiniciar').onclick = () => { st.tau = 0; };

    const geom = () => { const d = Math.hypot(st.x, st.z); return { d, tp: d / VP, ts: d / VS, sp: F.sMenosP(d) }; };
    const actOndas = () => {
      const k = geom();
      sal('d').textContent = `${num(k.d, 0)} km`;
      sal('tp').textContent = `${num(k.tp, 1)} s`;
      sal('ts').textContent = `${num(k.ts, 1)} s`;
      sal('sp').textContent = `${num(k.sp, 1)} s`;
      st.tau = 0;
      if (actPlano) actPlano(k);
    };
    let actPlano = null;   // se define abajo si hay plano interactivo
    const ctrlDist = conectar(s, 'ed-dist', (v) => `${num(v, 0)} km`, (v) => { st.x = v; actOndas(); });
    conectar(s, 'ed-prof', (v) => `${num(v, 0)} km`, (v) => { st.z = v; actOndas(); });

    // ---- Plano de dromocronas t_P(d) y t_S(d) con punto arrastrable (si js/plano.js está disponible) ----
    const plano = planoEn(sal('plano'), { x: [-10, 360], y: [-5, 110], ejeX: 'distancia al foco d (km)', ejeY: 'tiempo de llegada t (s)', titulo: 'Curvas de tiempo de viaje (dromocronas)', alto: 340 });
    if (plano) {
      sal('plano-caja').hidden = false;
      plano.funcion((d) => d / VP, { color: '#38bdf8', grosor: 3, nombre: `t_P = d / ${num(VP, 1)} km/s`, dominio: [0, 360] });
      plano.funcion((d) => d / VS, { color: '#fb923c', grosor: 3, nombre: `t_S = d / ${num(VS, 1)} km/s`, dominio: [0, 360] });
      let guia = null, eti = null, manija = null, arrastrando = false;
      actPlano = (k) => {
        quitar(guia); quitar(eti);
        guia = plano.segmento([k.d, k.tp], [k.d, k.ts], { color: '#a78bfa', grosor: 3, nombre: 'S − P' });
        eti = plano.texto([k.d + 6, (k.tp + k.ts) / 2], `S − P = ${num(k.sp, 1)} s`, { color: '#ddd6fe' });
        if (!arrastrando) {
          quitar(manija);
          manija = plano.punto([k.d, k.ts], {
            arrastrable: true, color: '#fbbf24', radio: 7, nombre: 'Cartago (llegada de la S)',
            // La distancia al foco que elige el punto se convierte en distancia epicentral: x = √(d² − h²)
            alMover: ([d]) => { arrastrando = true; ctrlDist.fijar(clamp(Math.round(Math.sqrt(Math.max(0, d * d - st.z * st.z))), 5, 300)); arrastrando = false; },
          });
        }
      };
      actPlano(geom());
    }

    // ---- Animación de ondas P y S + sismograma ----
    animarLienzo(cx, s.querySelector('.ed-sim canvas'), (g, w, h, t, dt) => {
      const k = geom(), Tmax = k.ts * 1.35 + 2;
      if (st.play !== false) st.tau += dt * (Tmax / 6.5);   // el recorrido completo dura ≈ 6,5 s reales
      if (st.tau > Tmax + Tmax * 0.25) st.tau = 0;      // pausa breve y repite
      const tau = Math.min(st.tau, Tmax);
      const arriba = h * 0.6, sup = 40, m = 36;
      const kmPx = Math.min((w - 2 * m) / Math.max(st.x, 20), (arriba - sup - 16) / Math.max(st.z, 10));
      const fx = m, fy = sup + st.z * kmPx, ex = fx, sx = fx + st.x * kmPx;
      // Corte del terreno: cielo nocturno, estratos con luz desde arriba y textura de roca
      capaFija(g, w, h, 'estratos', (g) => {
      const cieloS = g.createLinearGradient(0, 0, 0, sup); cieloS.addColorStop(0, '#081929'); cieloS.addColorStop(1, '#17334a');
      g.fillStyle = cieloS; g.fillRect(0, 0, w, sup);
      const capas = [['#7a5a33', '#5f4427'], ['#5a4127', '#47331f'], ['#46301d', '#382617'], ['#33231a', '#241812']];
      capas.forEach(([c0, c1], i) => {
        const y0 = lerp(sup, arriba, i / capas.length), y1 = lerp(sup, arriba, (i + 1) / capas.length);
        const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, y0 + (i ? 4 * Math.sin(i * 2) : 0));
        for (let x = 0; x <= w; x += 12) g.lineTo(x, y0 + (i ? 4 * Math.sin(x / 47 + i * 2) : 0));
        g.lineTo(w, y1 + 4); g.lineTo(0, y1 + 4); g.closePath(); g.fill();
      });
      g.fillStyle = 'rgba(255,255,255,0.04)';
      for (let i = 0; i < 70; i++) { const x = (i * 97.3) % w, y = sup + ((i * 53.7) % (arriba - sup)); g.fillRect(x, y, 2, 1.4); }
      const pasto = g.createLinearGradient(0, sup - 5, 0, sup + 2); pasto.addColorStop(0, '#5fae6b'); pasto.addColorStop(1, '#2f6b3d');
      g.fillStyle = pasto; g.fillRect(0, sup - 5, w, 6);
      });
      const est = st.play ? `▶ t = ${num(tau, 1)} s` : `⏸ en pausa · t = ${num(tau, 1)} s`;
      if (est !== st.ultEst) { sal('estado').textContent = est; st.ultEst = est; }
      // Frentes de onda con brillo (solo bajo la superficie)
      g.save(); g.beginPath(); g.rect(0, sup, w, arriba - sup); g.clip();
      const frente = (r, color, ancho, brillo) => {
        if (r <= 0) return;
        g.save(); g.strokeStyle = color; g.lineWidth = ancho;   // el brillo lo da el trazo ancho translúcido (sin shadowBlur: rendimiento)
        g.beginPath(); g.arc(fx, fy, r * kmPx, 0, Math.PI * 2); g.stroke(); g.restore();
      };
      frente(VP * tau, 'rgba(121,207,255,0.95)', 2.5, 'rgba(121,207,255,0.9)'); frente(VP * tau - 4, 'rgba(121,207,255,0.25)', 7, 'transparent');
      frente(VS * tau, 'rgba(251,146,60,0.95)', 3, 'rgba(251,146,60,0.9)'); frente(VS * tau - 3, 'rgba(251,146,60,0.25)', 8, 'transparent');
      g.restore();
      // Foco que brilla al romperse la roca
      const pulso = 0.6 + 0.4 * Math.exp(-tau * 0.8);
      const brilloF = g.createRadialGradient(fx, fy, 0, fx, fy, 22);
      brilloF.addColorStop(0, `rgba(255,244,214,${pulso})`); brilloF.addColorStop(0.35, `rgba(255,202,128,${0.7 * pulso})`); brilloF.addColorStop(1, 'rgba(255,202,128,0)');
      g.fillStyle = brilloF; g.beginPath(); g.arc(fx, fy, 22, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffca80'; g.beginPath(); g.arc(fx, fy, 5, 0, Math.PI * 2); g.fill();
      halo(g, `foco (${num(st.z, 0)} km)`, fx + 12, fy + 2, { tam: 10.5, peso: 800, color: '#ffe0b0', w });
      g.fillStyle = '#ffca80'; g.beginPath(); g.moveTo(ex, sup - 5); g.lineTo(ex - 6, sup - 15); g.lineTo(ex + 6, sup - 15); g.fill();
      halo(g, 'epicentro', ex, sup - 23, { tam: 10, color: '#ffe0b0', alinear: 'center', w });
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(fx, fy); g.lineTo(sx, sup); g.stroke(); g.setLineDash([]);
      // Casa de Cartago con sombra; tiembla al llegar las ondas
      const temblor = tau >= k.ts ? 3 * Math.exp(-(tau - k.ts) * 0.6) * Math.sin(t * 60) : tau >= k.tp ? 1 * Math.sin(t * 70) : 0;
      sombraSuelo(g, sx + 3, sup - 4, 16, 3, 0.55);
      const muro = g.createLinearGradient(sx - 9, 0, sx + 9, 0); muro.addColorStop(0, '#f8fafc'); muro.addColorStop(1, '#cbd5e1');
      g.fillStyle = muro; g.fillRect(sx - 9 + temblor, sup - 17, 18, 12);
      g.fillStyle = '#c2410c'; g.beginPath(); g.moveTo(sx - 11 + temblor, sup - 17); g.lineTo(sx + temblor, sup - 26); g.lineTo(sx + 11 + temblor, sup - 17); g.fill();
      g.fillStyle = '#ffca80'; g.fillRect(sx - 3 + temblor, sup - 13, 4, 4);
      halo(g, 'Cartago', sx, sup - 34, { tam: 11, peso: 800, alinear: 'center', color: '#ffca80', w });
      halo(g, `${num(k.d, 0)} km`, (fx + sx) / 2 + 6, (fy + sup) / 2 - 8, { tam: 10, color: '#e8f1f8', w });
      const corto = w < 480;
      const anS = halo(g, corto ? '● S' : '● onda S (lenta)', w - 10, arriba - 12, { tam: 10.5, peso: 800, color: '#fb923c', alinear: 'right' });
      halo(g, corto ? '● P' : '● onda P (rápida)', w - 24 - anS, arriba - 12, { tam: 10.5, peso: 800, color: '#38bdf8', alinear: 'right' });
      // ---- Sismograma ----
      const g0 = arriba + 10, g1 = h - 18, gm = (g0 + g1) / 2, X = (tt) => lerp(40, w - 14, tt / Tmax);
      // Sismógrafo de tambor: cilindro de papel con luz desde arriba, tapas metálicas y plumilla
      const fondoB = g.createLinearGradient(0, arriba, 0, h); fondoB.addColorStop(0, '#081929'); fondoB.addColorStop(1, '#020912');
      g.fillStyle = fondoB; g.fillRect(0, arriba, w, h - arriba);
      sombraSuelo(g, (36 + w - 10) / 2, g1 + 9, (w - 46) / 2, 7, 0.55);
      const tambor = g.createLinearGradient(0, g0 - 5, 0, g1 + 5);
      tambor.addColorStop(0, '#8f9aa6'); tambor.addColorStop(0.14, '#e6ebf0'); tambor.addColorStop(0.42, '#ffffff'); tambor.addColorStop(0.86, '#d9e0e7'); tambor.addColorStop(1, '#7d8894');
      g.fillStyle = tambor; g.beginPath(); g.roundRect ? g.roundRect(36, g0 - 5, w - 46, g1 - g0 + 10, 9) : g.rect(36, g0 - 5, w - 46, g1 - g0 + 10); g.fill();
      [36, w - 10].forEach((xt) => {
        const tapa = g.createLinearGradient(xt - 6, 0, xt + 6, 0); tapa.addColorStop(0, '#475569'); tapa.addColorStop(0.5, '#cbd5e1'); tapa.addColorStop(1, '#334155');
        g.fillStyle = tapa; g.beginPath(); g.ellipse(xt, (g0 + g1) / 2, 6, (g1 - g0) / 2 + 6, 0, 0, Math.PI * 2); g.fill();
      });
      g.strokeStyle = 'rgba(15,23,42,0.07)'; g.lineWidth = 1;
      for (let tt = 0; tt <= Tmax; tt += 5) { g.beginPath(); g.moveTo(X(tt), g0); g.lineTo(X(tt), g1); g.stroke(); }
      for (let r = 1; r < 6; r++) { const y = lerp(g0, g1, r / 6); g.beginPath(); g.moveTo(40, y); g.lineTo(w - 14, y); g.stroke(); }
      halo(g, 'sismógrafo de tambor', w / 2, h - 9, { tam: 9.5, color: '#94a3b8', alinear: 'center', w });
      g.strokeStyle = '#0f172a'; g.lineWidth = 1.3; g.beginPath();
      const A = (g1 - g0) * 0.42;
      let yPluma = gm;
      for (let tt = 0; tt <= tau; tt += Tmax / 900) {
        let y = 0.03 * Math.sin(tt * 37) * Math.sin(tt * 5.3);
        if (tt >= k.tp) y += 0.28 * Math.exp(-(tt - k.tp) * 0.5) * Math.sin((tt - k.tp) * 25);
        if (tt >= k.ts) y += 0.95 * Math.exp(-(tt - k.ts) * 0.3) * Math.sin((tt - k.ts) * 13) * Math.min(1, (tt - k.ts) * 3);
        yPluma = gm - y * A;
        tt ? g.lineTo(X(tt), yPluma) : g.moveTo(X(tt), yPluma);
      }
      g.stroke();
      // Plumilla: brazo desde el soporte superior hasta la punta que escribe
      const xp = X(tau);
      g.strokeStyle = '#94a3b8'; g.lineWidth = 3; g.beginPath(); g.moveTo(40, arriba + 3); g.lineTo(w - 14, arriba + 3); g.stroke();
      g.strokeStyle = '#cbd5e1'; g.lineWidth = 2; g.beginPath(); g.moveTo(Math.min(w - 16, xp + 26), arriba + 3); g.lineTo(xp, yPluma); g.stroke();
      g.fillStyle = '#dc2626'; g.beginPath(); g.arc(xp, yPluma, 3, 0, Math.PI * 2); g.fill();
      const marca = (tt, et, c) => { g.strokeStyle = c; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(tt), g0); g.lineTo(X(tt), g1); g.stroke(); texto(g, et, X(tt) + 3, g0 + 8, { tam: 10, peso: 800, color: c }); };
      if (tau >= k.tp) marca(k.tp, 'P', '#0284c7');
      if (tau >= k.ts) {
        marca(k.ts, 'S', '#ea580c');
        flecha(g, X(k.tp), g1 - 8, X(k.ts), g1 - 8, '#7c3aed', 1.5, 6);
        texto(g, `S − P = ${num(k.sp, 1)} s`, (X(k.tp) + X(k.ts)) / 2, g1 - 18, { tam: 10.5, peso: 800, alinear: 'center', color: '#6d28d9' });
      }
      texto(g, '0 s', X(0), g1 + 9, { tam: 9, alinear: 'center', color: '#94a3b8' });
      texto(g, `${num(Tmax, 0)} s`, X(Tmax), g1 + 9, { tam: 9, alinear: 'right', color: '#94a3b8' });
    });

    // ---- Magnitud y energía ----
    conectar(s, 'ed-mag', (v) => num(v, 1), (M) => {
      st.M = M;
      const E = F.energia(M);
      sal('E').textContent = `${cien(E, 2)} J`;
      const tnt = E / (typeof Geo !== 'undefined' ? Geo.TNT_J : 4.184e9);
      sal('tnt').textContent = tnt >= 1e6 ? `${num(tnt / 1e6, 1)} millones de t de TNT` : tnt >= 1e3 ? `${num(tnt / 1e3, 1)} mil t de TNT` : `${num(tnt, 1)} t de TNT`;
    });
    animarLienzo(cx, s.querySelector('.ed-bajo'), (g, w, h, t, dt) => {
      st.Mvis = lerp(st.Mvis, st.M, 1 - Math.exp(-dt * 6));
      const Rmax = Math.min(h * 0.36, w * 0.2), radios = [Rmax / 10, Rmax / Math.sqrt(10), Rmax];
      const xs = [w * 0.14, w * 0.36, w * 0.7], yc = h * 0.48;
      const fondo = g.createLinearGradient(0, 0, 0, h); fondo.addColorStop(0, '#120d1f'); fondo.addColorStop(1, '#1f1430');
      g.fillStyle = fondo; g.fillRect(0, 0, w, h);
      [st.Mvis - 2, st.Mvis - 1, st.Mvis].forEach((M, i) => {
        const r = radios[i] * (1 + 0.03 * Math.sin(t * 3 + i)), x = xs[i];
        const glow = g.createRadialGradient(x, yc, r * 0.2, x, yc, r * 1.6);
        glow.addColorStop(0, 'rgba(249,115,22,0.35)'); glow.addColorStop(1, 'rgba(249,115,22,0)');
        g.fillStyle = glow; g.beginPath(); g.arc(x, yc, r * 1.6, 0, Math.PI * 2); g.fill();
        const esf = g.createRadialGradient(x - r * 0.35, yc - r * 0.35, r * 0.1, x, yc, r);
        esf.addColorStop(0, '#fde68a'); esf.addColorStop(0.45, '#f97316'); esf.addColorStop(1, '#7c2d12');
        g.fillStyle = esf; g.beginPath(); g.arc(x, yc, Math.max(2, r), 0, Math.PI * 2); g.fill();
        texto(g, `M ${num(M, 1)}`, x, yc + Rmax + 16, { tam: 12, peso: 800, alinear: 'center' });
        texto(g, `${cien(F.energia(M), 1)} J`, x, yc + Rmax + 32, { tam: 10, alinear: 'center', color: '#fdba74' });
        if (i < 2) {
          const xa = x + radios[i] + 8, xb = xs[i + 1] - radios[i + 1] - 8;
          if (xb - xa > 24) { flecha(g, xa, yc, xb, yc, 'rgba(226,232,240,0.6)', 1.5, 6); texto(g, '× 31,6', (xa + xb) / 2, yc - 11, { tam: 10.5, peso: 800, alinear: 'center', color: '#e9d5ff' }); }
        }
      });
    });

    // ---- Datos reales del catálogo ----
    const pintarLocal = () => {
      const feats = (cx.datos?.sismos?.features || []).filter((f) => Number.isFinite(f.properties?.mag) && f.properties.mag >= 4);
      const caja = sal('local');
      if (!feats.length) { caja.innerHTML = '<p class="ed-nota-sim">El catálogo de sismos no está disponible en este momento.</p>'; return; }
      const P = (f) => f.properties;
      const fuerte = feats.reduce((a, f) => (P(f).mag > P(a).mag ? f : a));
      const cerca = feats.reduce((a, f) => (P(f).dist_km < P(a).dist_km ? f : a));
      const someros = feats.filter((f) => P(f).prof_km < 70).length, inter = feats.filter((f) => P(f).prof_km >= 70 && P(f).prof_km <= 300).length;
      const fecha = (ms) => new Date(ms).toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Bogota' });
      const anio0 = Math.min(...feats.map((f) => P(f).anio));
      caja.innerHTML = `
        <div class="ed-kpis">
          <div><b>${num(feats.length, 0)}</b><small>sismos M ≥ 4 a 200 km desde ${anio0}</small></div>
          <div><b>${num(someros, 0)}</b><small>someros (&lt; 70 km)</small></div>
          <div><b>${num(inter, 0)}</b><small>intermedios (70–300 km)</small></div>
        </div>
        <p class="ed-sismo-fila">💪 <b>El más fuerte:</b> M ${num(P(fuerte).mag, 1)} · <span data-ed="l1"></span> · ${fecha(P(fuerte).tiempo)} · ${num(P(fuerte).prof_km, 0)} km de profundidad · a ${num(P(fuerte).dist_km, 0)} km de Cartago</p>
        <p class="ed-sismo-fila">📍 <b>El epicentro más cercano:</b> M ${num(P(cerca).mag, 1)} · <span data-ed="l2"></span> · ${fecha(P(cerca).tiempo)} · a ${num(P(cerca).dist_km, 0)} km · ${num(P(cerca).prof_km, 0)} km de profundidad</p>`;
      caja.querySelector('[data-ed="l1"]').textContent = P(fuerte).lugar || 'sin nombre';
      caja.querySelector('[data-ed="l2"]').textContent = P(cerca).lugar || 'sin nombre';
      // Histograma por magnitud (escala logarítmica)
      const bins = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5];
      const cuentas = bins.map((b, i) => feats.filter((f) => P(f).mag >= b && (i === bins.length - 1 || P(f).mag < bins[i + 1])).length);
      cx.grafica(s.querySelector('.ed-sismo-datos + .ed-graf canvas'), {
        type: 'bar',
        data: { labels: bins.map((b, i) => (i === bins.length - 1 ? `≥ ${num(b, 1)}` : `${num(b, 1)}–${num(bins[i + 1] - 0.1, 1)}`)), datasets: [{ label: 'Número de sismos', data: cuentas.map((c) => c || null), backgroundColor: 'rgba(249,115,22,0.75)', borderRadius: 5 }] },
        options: {
          plugins: { legend: { display: false } },
          scales: { x: { title: { display: true, text: 'Magnitud' } }, y: { type: 'logarithmic', min: 0.5, title: { display: true, text: 'Sismos (escala log)' } } },
        },
      });
    };
    pintarLocal();
    cx.alVolverDatos(pintarLocal);
    // Evento destacado (con fuente) si existe en los datos de la app
    const ev = (cx.datos?.destacados || [])[0];
    if (ev?.sgc) {
      sal('destacado').innerHTML = `El <b>${ev.nombre}</b> tuvo magnitud ${num(ev.magnitud, 1)} y su foco estuvo a unos ${num(ev.sgc.profundidad_km, 0)} km de profundidad: un sismo intermedio. ${fuente(ev.sgc.fuente)}`;
    }
  }

  /* ==========================================================================
   * 11. RETO FINAL — componente montable (lo usa el modo Docente: ModoEducativo.montarReto)
   * ========================================================================== */
  const RETO = [
    { enunciado: 'Cartago está a ≈ 917 m. ¿Cuál es aproximadamente la presión atmosférica típica allí?', opciones: ['≈ 1 013 hPa', '≈ 910 hPa', '≈ 700 hPa', '≈ 500 hPa'], correcta: 1,
      explicacion: 'Al subir 917 m queda menos aire encima. El modelo isotermo da ≈ 903 hPa y el valor típico es ≈ 910 hPa.' },
    { enunciado: 'Si \\(T = 30\\ \\mathrm{°C}\\) y el punto de rocío es \\(T_d = 22\\ \\mathrm{°C}\\), ¿a qué altura se forma la base de las nubes (Espy)?', opciones: ['≈ 125 m', '≈ 500 m', '≈ 1 000 m', '≈ 3 750 m'], correcta: 2,
      explicacion: '\\( z_{\\text{base}} \\approx 125\\ \\mathrm{m}\\cdot(30-22) = 1000\\ \\mathrm{m} \\)' },
    { enunciado: '¿Por qué Cartago tiene dos temporadas de lluvia al año?', opciones: ['Por los vientos que bajan del Nevado del Ruiz', 'Porque la ZCIT pasa dos veces sobre nosotros al seguir al Sol', 'Por los dos ríos de la ciudad', 'Por El Niño y La Niña, que se alternan cada año'], correcta: 1,
      explicacion: 'La ZCIT sube hacia el norte a mitad de año y baja a fin de año: cruza Cartago dos veces (régimen bimodal).' },
    { enunciado: 'El ONI vale +1,6 °C durante varias temporadas seguidas. ¿Qué fase es y qué se espera en Colombia?', opciones: ['La Niña: más lluvias', 'El Niño: menos lluvia y más calor', 'Neutral: lluvias normales', 'El Niño: más lluvias'], correcta: 1,
      explicacion: '+1,6 °C ≥ +0,5 °C sostenido es El Niño (fuerte por convención). En Colombia suele reducir la lluvia y aumentar la temperatura.' },
    { enunciado: 'Un sismógrafo en Cartago mide \\(t_S - t_P = 10\\ \\mathrm{s}\\). ¿A qué distancia aproximada está el foco?', opciones: ['≈ 10 km', '≈ 35 km', '≈ 84 km', '≈ 600 km'], correcta: 2,
      explicacion: '\\( d = \\dfrac{\\Delta t}{\\frac{1}{3{,}5} - \\frac{1}{6{,}0}} \\approx 10\\ \\mathrm{s}\\times 8{,}4\\ \\mathrm{km/s} \\approx 84\\ \\mathrm{km} \\)' },
    { enunciado: '¿Cuántas veces más energía libera un sismo M 6 que uno M 4?', opciones: ['2 veces', '20 veces', '≈ 63 veces', '≈ 1 000 veces'], correcta: 3,
      explicacion: 'Cada grado multiplica por \\(10^{1{,}5} \\approx 31{,}6\\); dos grados: \\(\\left(10^{1{,}5}\\right)^2 = 10^{3} = 1000\\) veces.' },
  ];
  const CLAVE = 'cv360.edu';
  const leerMejor = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || '{}').mejor ?? null; } catch { return null; } };
  const guardarMejor = (n) => { try { const d = JSON.parse(localStorage.getItem(CLAVE) || '{}'); d.mejor = n; d.fecha = new Date().toISOString(); localStorage.setItem(CLAVE, JSON.stringify(d)); } catch { /* sin almacenamiento */ } };

  let nReto = 0;
  /**
   * Monta el Reto final (6 preguntas, puntaje, barra de progreso, explicaciones,
   * «↺ Reiniciar» y mejor puntaje en localStorage 'cv360.edu') en cualquier
   * contenedor. No depende de la ventana del modo Educativo: el envoltorio
   * .ed-cuaderno trae las variables y estilos ed-. Devuelve el envoltorio.
   */
  function montarReto(el) {
    if (!el) return null;
    const caja = document.createElement('div');
    caja.className = 'ed-cuaderno ed-reto-montado';
    el.appendChild(caja);
    construirReto(caja);
    tex(caja);
    return caja;
  }

  function construirReto(cuerpo) {
    const hId = `ed-reto-h-${++nReto}`;
    const s = document.createElement('section');
    s.className = 'ed-sec ed-t-reto';
    s.setAttribute('aria-labelledby', hId);
    s.innerHTML = `
      <header class="ed-sec-cab"><span class="ed-num" aria-hidden="true">🏆</span><div><p class="ed-kicker">Evalúate · clima y sismos de Cartago</p><h2 id="${hId}">Reto final</h2></div></header>
      <div class="ed-marcador">
        <div class="ed-marcador-txt" aria-live="polite"><b data-ed="puntos">0 / ${RETO.length}</b><small data-ed="prog">Respondidas: 0 de ${RETO.length}</small></div>
        <div class="ed-barra" aria-hidden="true"><i data-ed="barra"></i></div>
        <div class="ed-mejor">🥇 Mejor puntaje: <b data-ed="mejor">—</b></div>
        <button type="button" class="ed-mini" data-ed="reiniciar">↺ Reiniciar</button>
      </div>
      <div class="ed-reto-lista"></div>
      <div class="ed-final" data-ed="final" aria-live="polite" hidden></div>`;
    colocar(cuerpo, s);
    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
    let puntos = 0, respondidas = 0;
    const mostrarMejor = () => { const m = leerMejor(); sal('mejor').textContent = m == null ? '—' : `${m} / ${RETO.length}`; };
    const actualizar = () => {
      sal('puntos').textContent = `${puntos} / ${RETO.length}`;
      sal('prog').textContent = `Respondidas: ${respondidas} de ${RETO.length}`;
      sal('barra').style.width = `${(100 * respondidas) / RETO.length}%`;
      if (respondidas === RETO.length) {
        const m = leerMejor();
        if (m == null || puntos > m) guardarMejor(puntos);
        mostrarMejor();
        const f = sal('final'); f.hidden = false;
        f.innerHTML = puntos === RETO.length ? `🎉 <b>¡Perfecto! ${puntos}/${RETO.length}.</b> Dominas el clima y los sismos de tu territorio.`
          : puntos >= 4 ? `👏 <b>¡Muy bien! ${puntos}/${RETO.length}.</b> Revisa las explicaciones de las que fallaste.`
            : `💪 <b>${puntos}/${RETO.length}.</b> Vuelve a las simulaciones y reintenta: ¡aprender es iterar!`;
      }
    };
    const iniciar = () => {
      puntos = 0; respondidas = 0;
      sal('final').hidden = true;
      const lista = s.querySelector('.ed-reto-lista');
      lista.innerHTML = RETO.map((_, i) => `<div class="ed-reto-item"><span class="ed-reto-n">${i + 1}</span><div class="ed-quiz"></div></div>`).join('');
      lista.querySelectorAll('.ed-quiz').forEach((c, i) => pregunta(c, RETO[i], { alResponder: (ok) => { respondidas++; if (ok) puntos++; actualizar(); } }));
      actualizar();
    };
    sal('reiniciar').onclick = iniciar;
    mostrarMejor();
    iniciar();
  }

  /* ==========================================================================
   * 12. SECCIÓN 7 — GLOSARIO Y FUENTES
   * ========================================================================== */
  const GLOSARIO = [
    ['Presión atmosférica', 'Fuerza que ejerce el peso del aire por unidad de área. Se mide en hectopascales (hPa).'],
    ['Altura de escala (H)', 'Altura en la que la presión se divide por e ≈ 2,72 en una atmósfera isoterma; cerca de 8 km.'],
    ['Humedad relativa', 'Porcentaje del vapor que contiene el aire frente al máximo que admitiría a esa temperatura.'],
    ['Punto de rocío', 'Temperatura a la que hay que enfriar el aire (sin cambiar su vapor) para que se sature.'],
    ['ZCIT', 'Zona de Convergencia Intertropical: franja donde se encuentran los alisios y se forman tormentas.'],
    ['Régimen bimodal', 'Clima con dos temporadas de lluvia y dos más secas en el año.'],
    ['ONI', 'Índice Oceánico de El Niño: anomalía de la temperatura del mar en la región Niño 3.4, promediada en 3 meses.'],
    ['Termoclina', 'Capa del océano donde la temperatura baja rápidamente con la profundidad.'],
    ['Hipocentro y epicentro', 'Punto bajo tierra donde empieza la ruptura, y el punto de la superficie justo encima.'],
    ['Ondas P y S', 'Ondas sísmicas de compresión (rápidas) y de corte (más lentas, no cruzan líquidos).'],
    ['Magnitud e intensidad', 'Magnitud: energía en la fuente (una cifra por sismo). Intensidad: efectos en cada lugar.'],
    ['Ondas superficiales', 'Ondas sísmicas que viajan por la superficie; son las más lentas y las que más daño causan.'],
    ['Placa tectónica', 'Pedazo enorme de la capa rígida de la Tierra que se mueve unos centímetros al año.'],
    ['Subducción', 'Hundimiento de una placa bajo otra; frente a Colombia, la de Nazca bajo la Suramericana.'],
    ['Magma y lahar', 'Magma: roca derretida bajo tierra. Lahar: flujo de lodo y rocas que baja por los ríos desde un volcán.'],
    ['Brisa de valle y de montaña', 'De día el aire sube por las laderas calientes; de noche baja porque se enfría y pesa más.'],
    ['Vendaval', 'Ráfagas fuertes y cortas que salen de una nube de tormenta.'],
    ['Tiempo y clima', 'Tiempo: lo que pasa hoy. Clima: el promedio de al menos 30 años (Organización Meteorológica Mundial).'],
    ['Pisos térmicos', 'Franjas de la montaña con clima parecido según la altura: cálido, templado, frío, páramo y nieves.'],
  ];
  function seccionFuentes(cuerpo) {
    const s = document.createElement('section');
    s.id = 'educativo-fuentes';
    s.className = 'ed-sec ed-t-fuentes';
    s.innerHTML = `
      <header class="ed-sec-cab"><span class="ed-num" aria-hidden="true">${numDe('fuentes')}</span><div><p class="ed-kicker">📚 Para saber más</p><h2>Glosario y fuentes</h2></div></header>
      <div class="ed-rejilla ed-rejilla-b">
        <details class="ed-tarjeta ed-plegable" open><summary>📖 Glosario</summary>
          <dl class="ed-glosario">${GLOSARIO.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl>
        </details>
        <details class="ed-tarjeta ed-plegable" open><summary>🔗 Fuentes de los datos</summary>
          <ul class="ed-fuentes">
            <li>${FUENTE.lluvia}; ${FUENTE.lluvia81}.</li>
            <li>${FUENTE.temp}. Humedad relativa media 74,8 % (misma estación y periodo).</li>
            <li>${FUENTE.dia}: mínima 19,9 °C (6 a. m.) y máxima 32,8 °C (2 p. m.).</li>
            <li>${FUENTE.normales}: Bogotá (El Dorado, 2 547 m) 13,9 °C; Manizales (La Nubia, 2 104 m) 17,3 °C.</li>
            <li>${FUENTE.oni}: serie trimestral desde 1950; umbral ±0,5 °C.</li>
            <li>${FUENTE.sismos}.</li>
            <li>${FUENTE.clima}: valores «ahora» de Cartago.</li>
            <li>IPCC (2021), Sexto Informe de Evaluación (AR6), Grupo de Trabajo I, Resumen para responsables de políticas: calentamiento de la superficie global de unos 1,1 °C en 2011-2020 frente a 1850-1900.</li>
            <li>Dziewonski, A. M. y Anderson, D. L. (1981), «Preliminary Reference Earth Model» (PREM): capas internas de la Tierra.</li>
            <li>Organización Meteorológica Mundial: el clima se describe con promedios de 30 años (normales climatológicas).</li>
            <li>Placa de Nazca: unos 5–6 cm/año frente a Colombia (orden de magnitud medido con GPS) y 100–150 km de profundidad bajo el Eje Cafetero (como en el modo Científico).</li>
            <li>Volcanes y alertas: Servicio Geológico Colombiano (SGC). Recomendaciones ante sismos («agáchate, cúbrete, sujétate»): gestión del riesgo de desastres.</li>
            <li>Altitudes de referencia: cabecera de Cartago ≈ 917 m y cumbre del Nevado del Ruiz ≈ 5 321 m (valores de referencia del material de física del curso).</li>
            <li>Fórmulas: atmósfera isoterma (H ≈ 8 km); gradiente de 6,5 °C/km de la atmósfera estándar; Magnus (a = 17,62; b = 243,12 °C); Espy (125 m/°C); \\(\\log_{10}E = 1{,}5\\,M + 4{,}8\\); \\(V_P = 6{,}0\\) y \\(V_S = 3{,}5\\ \\mathrm{km/s}\\).</li>
          </ul>
          <p class="ed-nota-sim">Los dibujos de la ZCIT, del Pacífico y del día típico son <b>esquemas cualitativos</b> o <b>modelos ilustrativos</b>: sirven para entender, no para pronosticar.</p>
        </details>
      </div>`;
    colocar(cuerpo, s);
  }

  /* ==========================================================================
   * SECCIÓN — VIENTOS: brisas del valle, alisios y vendavales
   * ========================================================================== */
  function seccionVientos(cuerpo, cx) {
    const s = seccion(cuerpo, {
      id: 'vientos', icono: '🌬️', kicker: 'Aire en movimiento', titulo: 'Vientos: el aire que va de donde sobra a donde falta',
      cotidiano: [
        { ico: '🎈', t: 'Un globo que se desinfla', d: 'Adentro el aire está apretado (alta presión); afuera, menos. Al soltarlo, el aire sale disparado: eso es viento.' },
        { ico: '🚌', t: 'Una buseta llena que abre la puerta', d: 'La gente sale del bus apretado hacia el andén vacío. El aire hace igual: va de donde hay más a donde hay menos.' },
        { ico: '🧊', t: 'La puerta de la nevera', d: 'Al abrirla sientes en los pies el aire frío que sale: el aire frío es más pesado y baja; el caliente sube.' },
      ],
      idea: `<p>El aire pesa y empuja: eso es la ${pal('presión', 'el empuje del aire sobre cada pedacito de superficie. Se mide con un barómetro, en hectopascales (hPa).')}. Donde el aire está más apretado hay <b>alta presión</b>; donde está más suelto, <b>baja presión</b>.</p>
        <p>El <b>viento</b> es aire que se mueve de la alta a la baja presión. ¿Y qué crea esas diferencias? <b>El Sol</b>: calienta unas zonas más que otras; el aire caliente se expande y sube, y el de al lado corre a ocupar su lugar.</p>
        <p>En Cartago lo vemos cada día: de día el aire <b>sube</b> por las laderas de las cordilleras (${pal('brisa de valle', 'viento suave que de día sube desde el valle por las laderas calentadas por el Sol.')}) y de noche <b>baja</b> (${pal('brisa de montaña', 'viento que de noche baja por las laderas porque el aire de arriba se enfría y pesa más.')}). Mueve la hora y mira la estación meteorológica.</p>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto2" role="img" aria-label="Corte del valle del Cauca entre las cordilleras: de día el aire sube por las laderas y de noche baja; una estación con veleta y anemómetro muestra el viento"></canvas></div>
        <div class="ed-controles">
          ${barraSim('▶ Animar el día')}
          ${deslizador('ed-vi-hora', '🕒 Hora del día', 0, 24, 0.25, 14)}
        </div>
        <div class="ed-lecturas ed-l4">
          <div><small>Hora</small><b data-ed="hora">—</b></div>
          <div><small>Brisa</small><b data-ed="brisa">—</b></div>
          <div><small>Veleta: viene del</small><b data-ed="dir">—</b></div>
          <div><small>Anemómetro (esquema)</small><b data-ed="fuerza">—</b></div>
        </div>
        <p class="ed-nota-sim">Esquema cualitativo de la circulación de valle y montaña: muestra el sentido del viento y cuándo es más fuerte, no velocidades medidas. La veleta señala <b>de dónde viene</b> el viento (así se nombran los vientos).</p>`,
      teoria: [
        { ico: '⬆️', t: 'Alta y baja presión', html: '<p>En el pronóstico verás una <b>A</b> (alta presión: aire que baja, cielo despejado) y una <b>B</b> (baja presión: aire que sube, nubes y lluvia). El viento corre de la A hacia la B; entre más grande la diferencia, más fuerte sopla.</p>' },
        { ico: '⛰️', t: 'Brisas del valle del Cauca', html: '<p><b>De día</b> el Sol calienta las laderas de las cordilleras Occidental y Central; el aire pegado a ellas se calienta, sube y arrastra aire del valle: la <b>brisa de valle</b>. Arriba se forman cúmulos por la tarde.</p><p><b>De noche</b> las laderas se enfrían rápido; el aire frío, más pesado, <b>baja</b> hacia el valle: la <b>brisa de montaña</b>. Al amanecer puede dejar neblina abajo.</p>' },
        { ico: '🌐', t: 'Los vientos alisios', html: '<p>Son vientos constantes que soplan hacia el ecuador: del <b>noreste</b> en el hemisferio norte y del <b>sureste</b> en el sur. Por el giro de la Tierra no van rectos sino desviados hacia el oeste.</p><p>Donde se encuentran, el aire sube y hay tormentas: la <b>ZCIT</b>, que trae nuestras dos temporadas de lluvia.</p>' },
        { ico: '🌪️', t: 'Vendavales', clase: 'ed-alerta', html: '<p>Son ráfagas fuertes y cortas que salen de una nube de tormenta: el aire frío cae de golpe y se riega por el suelo. Pueden tumbar árboles y levantar techos.</p><p><b>Qué hacer:</b> entrar a un lugar firme, alejarse de árboles, vallas y cables, y asegurar tejas y objetos sueltos antes de la temporada de lluvias.</p>' },
        { ico: '🧭', t: 'Cómo se mide el viento', html: '<ul><li><b>Veleta</b>: gira y apunta hacia <i>de dónde viene</i> el viento. «Viento del norte» es el que viene del norte.</li><li><b>Anemómetro</b>: unas cazoletas que giran más rápido cuando el viento es más fuerte.</li><li>El IDEAM tiene estaciones automáticas con estos instrumentos en todo el país.</li></ul>', clase: 'ed-dato' },
      ],
      actividades: `${hueco('qp-viento')}${hueco('vf-viento')}${voltear('Tarjetas del viento', [
        { ico: '🅰️', t: 'Alta presión', frente: '¿Qué tiempo trae?', dorso: 'Aire que baja y se calienta: casi siempre cielo despejado y poco viento.' },
        { ico: '🅱️', t: 'Baja presión', frente: '¿Qué tiempo trae?', dorso: 'Aire que sube, se enfría y forma nubes: lluvias y vientos que llegan desde los lados.' },
        { ico: '☀️', t: 'Brisa de valle', frente: '¿Cuándo y hacia dónde?', dorso: 'De día, del valle hacia arriba por las laderas calientes. Más fuerte en la tarde.' },
        { ico: '🌙', t: 'Brisa de montaña', frente: '¿Cuándo y hacia dónde?', dorso: 'De noche, de las montañas hacia abajo: el aire frío pesa más y baja al valle.' },
        { ico: '🌐', t: 'Alisios', frente: '¿De dónde vienen?', dorso: 'Del noreste y del sureste, hacia el ecuador. Se encuentran en la ZCIT.' },
        { ico: '🌪️', t: 'Vendaval', frente: '¿Qué lo produce?', dorso: 'El aire frío que cae de golpe desde una nube de tormenta y se riega con fuerza por el suelo.' },
      ])}`,
      sabias: '<p>Los vientos se nombran por el lugar <b>de donde vienen</b>: un «viento del occidente» sopla desde el occidente hacia el oriente. Por eso la veleta apunta contra el viento.</p><p>El aire caliente sube porque se <b>expande</b> y queda más liviano que el aire de alrededor, como el aire caliente de un globo de feria.</p>',
      pregunta: {
        enunciado: 'Son las 3 de la tarde en Cartago y el Sol calienta fuerte las laderas. ¿Hacia dónde sopla la brisa?',
        opciones: ['Baja de las montañas al valle', 'Sube del valle por las laderas', 'No hay viento', 'Gira en círculos sobre la ciudad'],
        correcta: 1,
        explicacion: 'De día las laderas se calientan, el aire pegado a ellas sube y arrastra aire del valle: es la brisa de valle.',
      },
      aprendi: [
        'El aire pesa y empuja: eso es la presión atmosférica.',
        'El viento va de la alta presión a la baja presión.',
        'El Sol crea las diferencias de presión al calentar unas zonas más que otras.',
        'En el valle del Cauca, de día la brisa sube por las laderas y de noche baja.',
        'Los alisios se encuentran en la ZCIT; los vendavales salen de nubes de tormenta.',
      ],
    });
    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);

    // ---- «¿Qué pasaría si…?»: diferencia de presión → viento (esquema cualitativo) ----
    const qp = s.querySelector('[data-act="qp-viento"]');
    qp.innerHTML = `<h4>🎚️ ¿Qué pasaría si… aumenta la diferencia de presión?</h4>
      <p class="ed-act-ayuda">Mueve el deslizador: compara dos lugares cercanos (esquema cualitativo, sin cifras reales).</p>
      ${deslizador('ed-vi-dp', '↔️ Diferencia de presión', 0, 10, 1, 3)}
      <div class="ed-qp-escena" aria-hidden="true"><span class="ed-qp-a">A<small>alta</small></span><span class="ed-qp-flechas" data-ed="qpf"></span><span class="ed-qp-b">B<small>baja</small></span></div>
      <p class="ed-calc-res" data-ed="qpt" aria-live="polite"></p>`;
    conectar(qp, 'ed-vi-dp', (v) => ['ninguna', 'muy pequeña', 'muy pequeña', 'pequeña', 'pequeña', 'mediana', 'mediana', 'grande', 'grande', 'muy grande', 'enorme'][Math.round(v)], (v) => {
      const n = Math.round(v);
      qp.querySelector('[data-ed="qpf"]').textContent = n ? '➜'.repeat(Math.ceil(n / 2)) : '·';
      qp.querySelector('[data-ed="qpf"]').style.setProperty('--ed-vel', `${Math.max(0.25, 2.2 - n * 0.2)}s`);
      qp.querySelector('[data-ed="qpt"]').innerHTML = n === 0 ? 'Sin diferencia de presión <b>no hay viento</b>: el aire queda quieto.'
        : n <= 4 ? '<b>Brisa suave</b>: se mueven las hojas y el humo se inclina.'
          : n <= 7 ? '<b>Viento fuerte</b>: se mueven ramas grandes; cuesta caminar contra él.'
            : '<b>Ventarrón</b>: como en un vendaval; puede tumbar árboles y levantar tejas.';
    });
    vf(s.querySelector('[data-act="vf-viento"]'), '¿Verdadero o falso?', [
      { a: 'El viento va de la baja presión hacia la alta presión.', v: false, e: 'Al revés: va de donde el aire está más apretado (alta) a donde está más suelto (baja).' },
      { a: 'El aire caliente sube porque queda más liviano que el aire que lo rodea.', v: true, e: 'Al calentarse se expande: el mismo aire ocupa más espacio y «flota».' },
      { a: 'Un «viento del norte» sopla hacia el norte.', v: false, e: 'Los vientos se nombran por donde vienen: el viento del norte sopla desde el norte.' },
      { a: 'De noche, en el valle del Cauca, el aire frío baja por las laderas.', v: true, e: 'Es la brisa de montaña: el aire frío pesa más y baja.' },
    ]);

    // ---- Simulación: valle del Cauca con estación meteorológica ----
    const st = { h: 14, play: false, ang: 0, veleta: 0, b: 0 };
    const rnd = azar(29);
    const polvo = Array.from({ length: 50 }, () => [rnd(), rnd() * 0.45, rnd()]);
    const parts = Array.from({ length: cant(90) }, () => ({ lado: rnd() < 0.5 ? -1 : 1, s: rnd(), capa: rnd() < 0.72 ? 0 : 1, v: 0.6 + rnd() * 0.6, tr: [] }));
    const cumbres = [0.12, 0.9];
    /** Brisa (esquema): + de día (sube la ladera), − de noche (baja); máxima hacia las 3 p. m. */
    const brisa = (h) => Math.sin((2 * Math.PI * (h - 9)) / 24);
    let ultEst = '';
    const pintarPlay = botonPlay(sal('play'), st, '▶ Animar el día');
    const hora = conectar(s, 'ed-vi-hora', horaTexto, (h) => {
      st.h = h; const b = brisa(h);
      sal('hora').textContent = horaTexto(h);
      sal('brisa').textContent = Math.abs(b) < 0.15 ? '🔄 cambiando' : b > 0 ? '☀️ de valle (sube)' : '🌙 de montaña (baja)';
      sal('dir').textContent = Math.abs(b) < 0.15 ? 'variable' : b > 0 ? 'occidente (valle)' : 'oriente (montaña)';
      sal('fuerza').textContent = Math.abs(b) < 0.15 ? 'casi en calma' : Math.abs(b) < 0.6 ? 'suave' : 'moderada';
    });
    sal('reiniciar').onclick = () => { st.play = false; pintarPlay(); hora.fijar(6); };

    animarLienzo(cx, s.querySelector('.ed-sim canvas'), (g, w, h, t, dt) => {
      if (st.play) hora.fijar((st.h + dt * 1.2) % 24);
      const hh = st.h;
      st.b = seguir(st.b, brisa(hh), dt, 3);
      const v = st.b;
      const luz = clamp(Math.sin((Math.PI * (hh - 6)) / 12), 0, 1);
      const mez = (a, c) => a.map((x, i) => Math.round(lerp(x, c[i], luz)));
      // Cielo: noche azul (#020912 → #17334a) que se aclara de día
      const cielo = g.createLinearGradient(0, 0, 0, h);
      cielo.addColorStop(0, `rgb(${mez([2, 9, 18], [40, 110, 180])})`); cielo.addColorStop(0.7, `rgb(${mez([23, 51, 74], [150, 205, 240])})`); cielo.addColorStop(1, `rgb(${mez([8, 25, 41], [190, 225, 245])})`);
      g.fillStyle = cielo; g.fillRect(0, 0, w, h);
      if (luz < 0.4) polvo.forEach(([x, y, f]) => { g.fillStyle = `rgba(220,235,255,${(0.4 - luz) * (0.5 + 0.5 * Math.sin(t + f * 9))})`; g.fillRect(x * w, y * h, 1.4, 1.4); });
      // Sol o luna
      const dia = hh >= 6 && hh <= 18, u = dia ? (hh - 6) / 12 : ((hh + 6) % 24) / 12;
      const ax = lerp(w * 0.06, w * 0.94, u), ay = h * 0.62 - Math.sin(u * Math.PI) * h * 0.5;
      const astro = g.createRadialGradient(ax, ay, 2, ax, ay, dia ? 46 : 26);
      if (dia) { astro.addColorStop(0, 'rgba(255,244,214,1)'); astro.addColorStop(0.3, 'rgba(255,202,128,0.6)'); astro.addColorStop(1, 'rgba(255,202,128,0)'); }
      else { astro.addColorStop(0, 'rgba(226,232,240,0.95)'); astro.addColorStop(0.4, 'rgba(226,232,240,0.3)'); astro.addColorStop(1, 'rgba(226,232,240,0)'); }
      g.fillStyle = astro; g.beginPath(); g.arc(ax, ay, dia ? 46 : 26, 0, Math.PI * 2); g.fill();
      // Relieve: cordillera Occidental (izq.), valle del Cauca, cordillera Central (der.)
      const base = h * 0.9;
      const alt = (x) => { const q = x / w; return h * (0.5 * Math.exp(-(((q - 0.05) / 0.2) ** 2)) + 0.6 * Math.exp(-(((q - 0.97) / 0.22) ** 2)) + 0.02 * Math.sin(q * 40)); };
      const Y = (x) => base - alt(x);
      g.fillStyle = `rgba(${mez([30, 50, 70], [120, 160, 190])},0.55)`;   // montañas lejanas (perspectiva aérea)
      g.beginPath(); g.moveTo(0, base); for (let x = 0; x <= w; x += 6) g.lineTo(x, base - alt(x) * 0.8 - 30 - 10 * Math.sin(x / 37)); g.lineTo(w, base); g.closePath(); g.fill();
      const mont = g.createLinearGradient(0, base - h * 0.6, 0, base);
      mont.addColorStop(0, `rgb(${mez([24, 48, 40], [74, 130, 84])})`); mont.addColorStop(1, `rgb(${mez([10, 28, 22], [40, 90, 52])})`);
      g.fillStyle = mont; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 4) g.lineTo(x, Y(x)); g.lineTo(w, h); g.closePath(); g.fill();
      // Laderas soleadas: brillan de día (allí se calienta el aire)
      if (luz > 0.05) {
        g.save(); g.globalAlpha = 0.4 * luz; g.strokeStyle = '#ffca80'; g.lineWidth = 3;
        g.beginPath(); for (let x = 0; x <= w * 0.36; x += 4) (x ? g.lineTo(x, Y(x)) : g.moveTo(x, Y(x))); g.stroke();
        g.beginPath(); g.moveTo(w * 0.66, Y(w * 0.66)); for (let x = w * 0.66; x <= w; x += 4) g.lineTo(x, Y(x)); g.stroke();
        g.restore();
      }
      // río Cauca y Cartago
      g.strokeStyle = 'rgba(121,207,255,0.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w * 0.47, h); g.quadraticCurveTo(w * 0.5, base + 4, w * 0.47, base - 2); g.stroke();
      const xc = w * 0.42, yc = Y(xc);
      for (let k = 0; k < 6; k++) { const xx = xc - 20 + k * 8, hk = 6 + (k % 3) * 4; g.fillStyle = luz > 0.3 ? '#e2e8f0' : '#ffca80'; g.fillRect(xx, yc - hk, 6, hk); }
      // Neblina al amanecer en el fondo del valle
      const nebl = clamp(1 - Math.abs(hh - 6) / 2.5, 0, 1);
      if (nebl > 0) { const n = g.createLinearGradient(0, base - 50, 0, base); n.addColorStop(0, 'rgba(226,232,240,0)'); n.addColorStop(1, `rgba(226,232,240,${0.5 * nebl})`); g.fillStyle = n; g.fillRect(w * 0.25, base - 50, w * 0.5, 50); }

      // Partículas de aire con estela: capa pegada a la ladera y flujo de retorno arriba
      // Estelas agrupadas por antigüedad: 9 trazos por capa en vez de cientos (rendimiento)
      const capasT = [Array.from({ length: 9 }, () => new Path2D()), Array.from({ length: 9 }, () => new Path2D())];
      parts.forEach((p) => {
        const dir = p.capa === 0 ? 1 : -0.6;
        p.s += dt * 0.09 * p.v * v * dir;
        if (p.s > 1) { p.s = 0; p.tr = []; } else if (p.s < 0) { p.s = 1; p.tr = []; }
        const x = p.lado < 0 ? lerp(w * 0.4, w * 0.06, p.s) : lerp(w * 0.5, w * 0.94, p.s);
        const y = p.capa === 0 ? Y(x) - 10 - 6 * Math.sin(p.v * 9) : Y(x) - 60 - p.s * 20 - 14 * p.v;
        p.tr.unshift([x, y]); if (p.tr.length > 9) p.tr.pop();
        p.tr.forEach(([tx, ty], k) => { const r0 = (p.capa ? 1.4 : 2) * (1 - k / 12); capasT[p.capa][k].moveTo(tx + r0, ty); capasT[p.capa][k].arc(tx, ty, r0, 0, Math.PI * 2); });
      });
      const colT = v > 0 ? '255,202,128' : '121,207,255';
      capasT.forEach((arr, capa) => arr.forEach((P2, k) => { g.fillStyle = `rgba(${colT},${(capa ? 0.35 : 0.85) * Math.min(1, Math.abs(v) * 1.6) * (1 - k / 9)})`; g.fill(P2); }));
      // Cúmulos sobre las cumbres en la tarde
      const cum = clamp((v - 0.3) / 0.7, 0, 1);
      if (cum > 0.02) cumbres.forEach((q) => { const x = q * w, y = Y(x) - 70; nube(g, x, y - 10 * cum, 10 + 14 * cum, 0.85 * cum, '241,245,249'); });

      // Estación meteorológica (ladera baja de la cordillera Central)
      const xs = w * 0.62, ys = Y(xs);
      sombraSuelo(g, xs + 6, ys, 22, 5, 0.5);
      const mastil = g.createLinearGradient(xs - 3, 0, xs + 3, 0); mastil.addColorStop(0, '#e2e8f0'); mastil.addColorStop(1, '#64748b');
      g.fillStyle = mastil; g.fillRect(xs - 2, ys - 86, 4, 86);
      g.fillStyle = '#e2e8f0'; g.fillRect(xs - 10, ys - 26, 20, 16);   // caseta de instrumentos
      g.fillStyle = '#94a3b8'; g.fillRect(xs - 12, ys - 28, 24, 3);
      // Anemómetro: tres cazoletas que giran (en perspectiva; las de atrás se dibujan primero)
      st.ang += dt * (0.6 + 9 * Math.abs(v));
      const ay2 = ys - 88;
      g.strokeStyle = '#cbd5e1'; g.lineWidth = 1.6;
      [0, 1, 2].map((k) => st.ang + (k * 2 * Math.PI) / 3).sort((a, c) => Math.sin(a) - Math.sin(c)).forEach((a) => {
        const cxx = xs + Math.cos(a) * 16, cyy = ay2 + Math.sin(a) * 4;
        g.beginPath(); g.moveTo(xs, ay2); g.lineTo(cxx, cyy); g.stroke();
        const cz = g.createRadialGradient(cxx - 1, cyy - 1, 0, cxx, cyy, 5); cz.addColorStop(0, '#fff'); cz.addColorStop(1, '#64748b');
        g.fillStyle = cz; g.beginPath(); g.arc(cxx, cyy, 4.2, 0, Math.PI * 2); g.fill();
      });
      // Veleta: la punta señala DE DÓNDE viene el viento (de día, del occidente = izquierda)
      st.veleta = seguir(st.veleta, v >= 0 ? -1 : 1, dt, 2.5);
      const vy = ys - 66, lv = 20 * st.veleta, sg = Math.sign(lv) || 1;
      g.strokeStyle = '#ffca80'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(xs - lv * 0.6, vy); g.lineTo(xs + lv, vy); g.stroke();
      g.fillStyle = '#ffca80'; g.beginPath(); g.moveTo(xs + lv + 7 * sg, vy); g.lineTo(xs + lv, vy - 4); g.lineTo(xs + lv, vy + 4); g.closePath(); g.fill();
      g.fillStyle = '#76eddb'; g.beginPath(); g.moveTo(xs - lv * 0.6, vy); g.lineTo(xs - lv * 0.9, vy - 7); g.lineTo(xs - lv * 0.9, vy + 7); g.closePath(); g.fill();

      // Rótulos medidos (los secundarios solo en lienzos anchos)
      halo(g, 'Cartago', xc, yc - 22, { tam: 11, peso: 800, color: '#ffca80', alinear: 'center', w });
      halo(g, 'estación', xs, ys - 104, { tam: 10, color: '#e8f1f8', alinear: 'center', w });
      if (w > 520) {
        halo(g, 'Cordillera Occidental', w * 0.04, Y(w * 0.04) - 18, { tam: 10, color: '#d1fae5', w });
        halo(g, 'Cordillera Central', w * 0.97, Y(w * 0.97) - 18, { tam: 10, color: '#d1fae5', alinear: 'right', w });
        halo(g, 'río Cauca', w * 0.5, h - 12, { tam: 10, color: '#bae6fd', alinear: 'center', w });
      }
      const titulo = Math.abs(v) < 0.15 ? 'el viento cambia de sentido' : v > 0 ? '☀ brisa de valle: el aire SUBE por las laderas' : '☾ brisa de montaña: el aire BAJA al valle';
      chip(g, titulo, w / 2, 44, { color: v > 0 ? '#ffca80' : '#79cfff', w, tam: 11 });
      halo(g, horaTexto(hh), 12, h - 14, { tam: 11, peso: 800, color: '#fff' });
      rotuloEsquema(g, w);
      vineta(g, w, h, 0.35);
      const est = st.play ? '▶ el día avanza' : '⏸ mueve la hora o pulsa ▶';
      if (est !== ultEst) { sal('estado').textContent = est; ultEst = est; }
    });
  }
  /* ==========================================================================
   * SECCIÓN — CLIMAS: tiempo vs. clima, pisos térmicos, El Niño y cambio climático
   * ========================================================================== */
  const PISOS = [
    { id: 'calido', n: 'Cálido', z0: 0, z1: 1000, c0: '#c9a227', c1: '#8fae3a', ej: 'caña, cacao, mango, ganadería', ico: '🌴' },
    { id: 'templado', n: 'Templado', z0: 1000, z1: 2000, c0: '#5f9e45', c1: '#3f8a4a', ej: 'café, plátano, frutales', ico: '☕' },
    { id: 'frio', n: 'Frío', z0: 2000, z1: 3000, c0: '#2f7356', c1: '#285f55', ej: 'papa, hortalizas, bosque de niebla', ico: '🥔' },
    { id: 'paramo', n: 'Páramo', z0: 3000, z1: 4800, c0: '#7b7a4a', c1: '#6b6a5a', ej: 'frailejones y pajonales: fábrica de agua', ico: '🌾' },
    { id: 'nieve', n: 'Nieves', z0: 4800, z1: 6000, c0: '#e8f1f8', c1: '#ffffff', ej: 'hielo y nieve de los nevados (en retroceso)', ico: '🏔️' },
  ];
  const pisoDe = (z) => PISOS.find((p) => z < p.z1) || PISOS[PISOS.length - 1];

  function seccionClimas(cuerpo, cx) {
    const s = seccion(cuerpo, {
      id: 'climas', icono: '🏔️', kicker: 'Tiempo, clima y altura', titulo: 'Climas: del valle caliente al páramo frío',
      cotidiano: [
        { ico: '🙂', t: 'Tu ánimo y tu forma de ser', d: 'Hoy puedes estar de mal genio (eso es el tiempo), pero en general eres alegre (eso es el clima). El tiempo cambia en horas; el clima es lo de siempre.' },
        { ico: '🚌', t: 'El viaje a Manizales', d: 'Sales de Cartago en camiseta y al llegar necesitas chaqueta. No cambió el mes: cambió la altura. Cada piso de la montaña tiene su clima.' },
        { ico: '🧥', t: 'La cobija de la Tierra', d: 'Algunos gases del aire funcionan como una cobija que guarda calor. Si la cobija se hace más gruesa, la Tierra se calienta: eso pasa hoy.' },
      ],
      idea: `<p>El ${pal('tiempo', 'el estado del aire en un momento y lugar: si hoy llueve, hace sol o hace viento.')} es lo que pasa hoy: sol, lluvia, viento. El ${pal('clima', 'el promedio del tiempo de un lugar durante muchos años (al menos 30, según la Organización Meteorológica Mundial).')} es lo que suele pasar en un lugar, promediando muchos años.</p>
        <p>En Colombia el clima depende sobre todo de la <b>altura</b>: al subir, el aire se enfría unos <b>6,5 °C por cada kilómetro</b>. Así se forman los ${pal('pisos térmicos', 'franjas de la montaña con temperatura y vegetación parecidas según la altura: cálido, templado, frío, páramo y nieves.')}. Cartago, a unos 917 m, está en el piso <b>cálido</b>, muy cerca del templado.</p>
        <p>Sube la montaña con el deslizador y mira cómo cambian la temperatura y el paisaje.</p>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto2" role="img" aria-label="Montaña de los Andes con los pisos térmicos de colores, una persona que sube y un termómetro que baja con la altura"></canvas></div>
        <div class="ed-controles">
          ${barraSim('▶ Subir la montaña')}
          ${deslizador('ed-cl-z', '⛰️ Altura', 0, 5400, 1, 917)}
          <div class="ed-chips" role="group" aria-label="Lugares">${LUGARES.map((l) => `<button type="button" class="ed-chip" data-z="${l.z}">${l.ico} ${l.nombre}</button>`).join('')}</div>
        </div>
        <div class="ed-lecturas ed-l4">
          <div><small>Altura</small><b data-ed="z">—</b></div>
          <div><small>Piso térmico</small><b data-ed="piso">—</b></div>
          <div><small>Temperatura (modelo)</small><b data-ed="t">—</b></div>
          <div><small>Paisaje típico</small><b data-ed="ej">—</b></div>
        </div>
        <p class="ed-comparar" data-ed="real"></p>
        <p class="ed-nota-sim">Temperatura estimada con el gradiente medio de 6,5 °C/km desde Cartago (24,3 °C a 943 m, IDEAM): es un modelo. Los límites de los pisos son los usuales en Colombia (cálido &lt; 1 000 m, templado 1 000–2 000 m, frío 2 000–3 000 m, páramo &gt; 3 000 m); la franja de nieves es un esquema.</p>`,
      teoria: [
        { ico: '⏱️', t: 'Tiempo no es clima', html: '<p><b>Tiempo</b>: «hoy llovió a las 3 p. m.». Cambia de una hora a otra.</p><p><b>Clima</b>: «en abril llueve mucho en Cartago». Es el promedio de al menos <b>30 años</b>. El IDEAM calcula las <i>normales climatológicas</i>, por ejemplo la de 1991-2020.</p>' },
        { ico: '🌡️', t: '¿Por qué hace más frío arriba?', html: '<p>El Sol calienta primero el <b>suelo</b>, y el suelo calienta el aire de abajo. Arriba hay menos aire encima; el aire que sube se <b>expande</b> y al expandirse se enfría (como el gas de un desodorante en aerosol, que sale frío).</p>' },
        { ico: '🗺️', t: 'Los pisos térmicos', html: '<ul><li><b>Cálido</b> (menos de 1 000 m): Cartago, La Virginia.</li><li><b>Templado</b> (1 000–2 000 m): la zona cafetera.</li><li><b>Frío</b> (2 000–3 000 m): Bogotá, Manizales en su parte alta.</li><li><b>Páramo</b> (más de 3 000 m): frailejones que guardan el agua que bebemos.</li><li><b>Nieves</b>: las cumbres de los nevados.</li></ul>' },
        { ico: '🌊', t: 'El Niño y La Niña cambian el año', html: '<p>Cada pocos años el océano Pacífico se calienta (<b>El Niño</b>: menos lluvia y más calor en Colombia) o se enfría (<b>La Niña</b>: más lluvia). No es el clima de siempre: es una variación de él. Lo verás en la sección siguiente.</p>' },
        { ico: '🔥', t: 'Cambio climático documentado', clase: 'ed-alerta', html: '<p>Según el IPCC (informe AR6, 2021), la temperatura media de la superficie del planeta en 2011-2020 fue unos <b>1,1 °C</b> más alta que en 1850-1900, y la causa principal son los gases que emitimos al quemar carbón, petróleo y gas.</p><p>En Colombia, el IDEAM documenta que los nevados han perdido gran parte de su hielo en las últimas décadas. Ahorrar energía, sembrar árboles y cuidar los páramos ayuda.</p>' },
      ],
      actividades: `${hueco('vf-tiempo')}${hueco('orden-pisos')}${voltear('Cada piso, su paisaje', PISOS.map((p) => ({ ico: p.ico, t: p.n, frente: p.id === 'nieve' ? 'las cumbres' : p.id === 'paramo' ? 'más de 3 000 m' : p.id === 'calido' ? 'menos de 1 000 m' : `${num(p.z0, 0)} – ${num(p.z1, 0)} m`, dorso: `Temperatura estimada (modelo): ${p.id === 'nieve' ? 'bajo 0 °C' : `de ${num(F.tempAltura(p.z1), 0)} a ${num(F.tempAltura(p.z0), 0)} °C`}. Típico: ${p.ej}.` })))}`,
      sabias: '<p>Con el gradiente de 6,5 °C por km, desde los 24,3 °C de Cartago se estiman 13,9 °C para Bogotá (2 547 m), y la normal medida en El Dorado es 13,9 °C (IDEAM).</p><p>Los páramos son «fábricas de agua»: los frailejones atrapan la neblina y la sueltan poco a poco a los ríos.</p>',
      pregunta: {
        enunciado: '¿Cuál de estas frases habla del CLIMA y no del tiempo?',
        opciones: ['Hoy amaneció nublado en Cartago', 'Ayer cayó un aguacero a las 4 p. m.', 'En Cartago abril suele ser el mes más lluvioso', 'Ahora mismo hace 30 °C'],
        correcta: 2,
        explicacion: 'Habla de lo que suele pasar, promediando muchos años (normal 1991-2020 del IDEAM). Las demás describen un momento: son tiempo.',
      },
      aprendi: [
        'Tiempo es lo que pasa hoy; clima es el promedio de al menos 30 años.',
        'Al subir la montaña la temperatura baja unos 6,5 °C por kilómetro.',
        'Colombia tiene pisos térmicos: cálido, templado, frío, páramo y nieves.',
        'El Niño y La Niña cambian las lluvias de algunos años.',
        'El planeta se ha calentado unos 1,1 °C (IPCC AR6) y nuestros nevados pierden hielo.',
      ],
    });
    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
    vf(s.querySelector('[data-act="vf-tiempo"]'), '¿Tiempo o clima?', [
      { a: '«Mañana lloverá por la tarde en Cartago.»', v: true, e: 'Habla de un momento concreto: es tiempo (un pronóstico).' },
      { a: '«En Cartago hay dos temporadas de lluvia al año.»', v: false, e: 'Describe lo que pasa siempre, promediando muchos años: es clima.' },
      { a: '«Bogotá es más fría que Cartago.»', v: false, e: 'Es una característica que se mantiene por la altura: es clima.' },
      { a: '«Ahora hay mucho viento en el parque.»', v: true, e: 'Es el estado del aire en este momento: tiempo.' },
    ], ['🌦️ Tiempo', '📊 Clima']);
    ordenar(s.querySelector('[data-act="orden-pisos"]'), 'Ordena los pisos térmicos', 'Del más bajo y caliente (1) al más alto y frío (5).', PISOS.map((p) => `${p.ico} ${p.n}`), 31);

    const st = { z: 917, zVis: 917, play: false, tVis: F.tempAltura(917) };
    let ultEst = '';
    const pintarPlay = botonPlay(sal('play'), st, '▶ Subir la montaña');
    const ctrl = conectar(s, 'ed-cl-z', (v) => `${num(v, 0)} m`, (z) => {
      st.z = z;
      const p = pisoDe(z), T = F.tempAltura(z);
      sal('z').textContent = `${num(z, 0)} m`;
      sal('piso').textContent = `${p.ico} ${p.n}`;
      sal('t').textContent = `${num(T, 1)} °C`;
      sal('ej').textContent = p.ej;
      const l = LUGARES.find((x) => Math.abs(x.z - z) < 6);
      sal('real').innerHTML = l?.real ? `📏 <b>${l.nombre}</b>: el modelo estima ${num(T, 1)} °C; lo medido es ${l.real}.` : l ? `📍 <b>${l.nombre}</b> (${num(l.z, 0)} m).` : '';
      s.querySelectorAll('.ed-chip[data-z]').forEach((b) => b.classList.toggle('ed-activo', Math.abs(+b.dataset.z - z) < 6));
    });
    s.querySelectorAll('.ed-chip[data-z]').forEach((b) => { b.onclick = () => { st.play = false; pintarPlay(); ctrl.fijar(+b.dataset.z); }; });
    sal('reiniciar').onclick = () => { st.play = false; pintarPlay(); ctrl.fijar(917); };

    const rnd = azar(53);
    const polvo = Array.from({ length: 30 }, () => [rnd(), rnd() * 0.3, rnd()]);
    const ZM = 5600;
    // Perfil de la montaña: sube de 0 a la cumbre del Ruiz (5 321 m) y baja al otro lado
    const perfil = (q) => 5321 * Math.exp(-(((q - 0.62) / 0.3) ** 2)) * (1 + 0.03 * Math.sin(q * 50)) - 40;
    animarLienzo(cx, s.querySelector('.ed-sim canvas'), (g, w, h, t, dt) => {
      if (st.play) { let z = st.z + dt * 650; if (z > 5321) z = 0; ctrl.fijar(z); }
      st.zVis = seguir(st.zVis, st.z, dt, 5);
      st.tVis = seguir(st.tVis, F.tempAltura(st.z), dt, 4);
      const termW = Math.max(70, w * 0.13), mw = w - termW - 10;     // ancho de la montaña y del termómetro
      const top = 26, bot = h - 18, Y = (z) => bot - (z / ZM) * (bot - top), X = (q) => 10 + q * (mw - 10);
      // Cielo de día con foco suave
      const cielo = g.createLinearGradient(0, 0, 0, h);
      cielo.addColorStop(0, '#0b2741'); cielo.addColorStop(0.55, '#2c6a99'); cielo.addColorStop(1, '#9fd3f0');
      g.fillStyle = cielo; g.fillRect(0, 0, w, h);
      polvo.forEach(([x, y, f]) => { g.fillStyle = `rgba(230,240,255,${0.15 + 0.2 * Math.sin(t + f * 7)})`; g.fillRect(x * w, y * h, 1.3, 1.3); });
      const sol = g.createRadialGradient(w * 0.15, h * 0.16, 2, w * 0.15, h * 0.16, 60);
      sol.addColorStop(0, 'rgba(255,244,214,1)'); sol.addColorStop(0.3, 'rgba(255,202,128,0.5)'); sol.addColorStop(1, 'rgba(255,202,128,0)');
      g.fillStyle = sol; g.beginPath(); g.arc(w * 0.15, h * 0.16, 60, 0, Math.PI * 2); g.fill();
      // Montaña lejana (perspectiva aérea)
      g.fillStyle = 'rgba(120,160,195,0.45)'; g.beginPath(); g.moveTo(0, bot);
      for (let i = 0; i <= 80; i++) { const q = i / 80; g.lineTo(X(q), Y(perfil(q) * 0.62 + 300 * Math.sin(q * 9) ** 2)); }
      g.lineTo(X(1), bot); g.closePath(); g.fill();
      // Montaña principal recortada; dentro, las franjas de los pisos
      g.save();
      g.beginPath(); g.moveTo(X(0), bot);
      for (let i = 0; i <= 160; i++) { const q = i / 160; g.lineTo(X(q), Y(Math.max(0, perfil(q)))); }
      g.lineTo(X(1), bot); g.closePath(); g.clip();
      PISOS.forEach((p) => {
        const gr = g.createLinearGradient(0, Y(p.z1), 0, Y(p.z0));
        gr.addColorStop(0, p.c1); gr.addColorStop(1, p.c0);
        g.fillStyle = gr; g.fillRect(0, Y(p.z1), w, Y(p.z0) - Y(p.z1) + 1);
      });
      // sombreado: luz desde la izquierda, ladera derecha más oscura
      const somb = g.createLinearGradient(X(0.62), 0, X(1), 0); somb.addColorStop(0, 'rgba(0,0,0,0)'); somb.addColorStop(1, 'rgba(0,0,0,0.38)');
      g.fillStyle = somb; g.fillRect(X(0.62), 0, w, h);
      // Vegetación esquemática por piso (detalles pequeños)
      for (let i = 0; i < 46; i++) {
        const q = 0.06 + (i / 46) * 0.52, z = perfil(q) - 60, x = X(q), y = Y(z);
        const p = pisoDe(z);
        if (p.id === 'calido') { g.fillStyle = '#2f5d1f'; g.fillRect(x - 0.8, y - 9, 1.6, 9); g.fillStyle = '#4d7c0f'; g.beginPath(); g.ellipse(x, y - 10, 5, 2.4, 0, 0, Math.PI * 2); g.fill(); }
        else if (p.id === 'templado') { g.fillStyle = '#14532d'; g.beginPath(); g.arc(x, y - 4, 3.6, 0, Math.PI * 2); g.fill(); g.fillStyle = '#b91c1c'; g.fillRect(x + 1, y - 5, 1.4, 1.4); }
        else if (p.id === 'frio') { g.fillStyle = '#0f3d2e'; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x - 4, y); g.lineTo(x + 4, y); g.closePath(); g.fill(); }
        else if (p.id === 'paramo') { g.fillStyle = '#d9d39a'; g.beginPath(); g.arc(x, y - 6, 2.6, 0, Math.PI * 2); g.fill(); g.fillStyle = '#57534e'; g.fillRect(x - 0.7, y - 5, 1.4, 5); }
      }
      g.restore();
      // Líneas de límite de piso con rótulo medido (a la izquierda del termómetro)
      PISOS.slice(0, 4).forEach((p) => {
        const y = Y(p.z1);
        g.setLineDash([4, 5]); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(X(0), y); g.lineTo(mw, y); g.stroke(); g.setLineDash([]);
        halo(g, `${num(p.z1, 0)} m`, mw - 4, y - 8, { tam: 9.5, color: '#e8f1f8', alinear: 'right', w });
      });
      PISOS.forEach((p) => {
        const zc = Math.min((p.z0 + p.z1) / 2, 5000);
        halo(g, `${p.ico} ${p.n}`, 14, Y(zc), { tam: w < 480 ? 10 : 11.5, peso: 800, color: p.id === 'nieve' ? '#e8f1f8' : '#fff', w });
      });
      // Caminante sobre la ladera izquierda (ubicado por bisección sobre el perfil)
      let a = 0, b = 0.62; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (perfil(m) < st.zVis) a = m; else b = m; }
      const px = X((a + b) / 2), py = Y(Math.max(0, st.zVis));
      sombraSuelo(g, px, py, 10, 3, 0.5);
      g.fillStyle = '#ffca80'; g.beginPath(); g.arc(px, py - 15, 4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ffca80'; g.lineWidth = 2.4; g.lineCap = 'round';
      const paso = Math.sin(t * 8) * (st.play ? 3 : 0);
      g.beginPath(); g.moveTo(px, py - 11); g.lineTo(px, py - 5); g.lineTo(px - 3 + paso, py); g.moveTo(px, py - 5); g.lineTo(px + 3 - paso, py); g.moveTo(px - 4, py - 9); g.lineTo(px + 4, py - 9); g.stroke();
      if (st.zVis > 2000) { g.fillStyle = '#76eddb'; g.fillRect(px - 4, py - 12, 8, 5); }   // chaqueta cuando hace frío
      g.setLineDash([3, 4]); g.strokeStyle = 'rgba(255,202,128,0.7)'; g.beginPath(); g.moveTo(px + 8, py - 8); g.lineTo(mw + 4, py - 8); g.stroke(); g.setLineDash([]);
      // Termómetro de vidrio (luz desde la izquierda)
      const tx = mw + termW / 2, t0 = top + 16, t1 = bot - 34, Tt = (T) => lerp(t1, t0, clamp((T + 10) / 45, 0, 1));
      const vidrio = g.createLinearGradient(tx - 9, 0, tx + 9, 0); vidrio.addColorStop(0, 'rgba(255,255,255,0.35)'); vidrio.addColorStop(0.5, 'rgba(255,255,255,0.08)'); vidrio.addColorStop(1, 'rgba(255,255,255,0.25)');
      g.fillStyle = vidrio; g.beginPath(); g.roundRect ? g.roundRect(tx - 9, t0 - 6, 18, t1 - t0 + 20, 9) : g.rect(tx - 9, t0 - 6, 18, t1 - t0 + 20); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.stroke();
      const liq = g.createLinearGradient(tx - 4, 0, tx + 4, 0); liq.addColorStop(0, '#fca5a5'); liq.addColorStop(0.5, '#ef4444'); liq.addColorStop(1, '#991b1b');
      g.fillStyle = liq; g.fillRect(tx - 4, Tt(st.tVis), 8, t1 + 8 - Tt(st.tVis));
      g.beginPath(); g.arc(tx, t1 + 16, 12, 0, Math.PI * 2); g.fill();
      for (let T = -10; T <= 35; T += 5) { const y = Tt(T); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.moveTo(tx + 9, y); g.lineTo(tx + 14, y); g.stroke(); if (T % 10 === 0) halo(g, `${T}°`, tx + 16, y, { tam: 9, color: '#e8f1f8', w }); }
      chip(g, `${num(st.tVis, 1)} °C`, tx, top + 2, { color: '#fca5a5', w, tam: 11 });
      chip(g, `${num(st.zVis, 0)} m · ${pisoDe(st.zVis).n}`, X(0.55), bot - 12, { color: '#ffca80', w: mw, tam: 11 });
      rotuloEsquema(g, mw, 'modelo · 6,5 °C/km');
      vineta(g, w, h, 0.3);
      const est = st.play ? '▶ subiendo…' : '⏸ elige una altura';
      if (est !== ultEst) { sal('estado').textContent = est; ultEst = est; }
    });
  }
  /* ==========================================================================
   * SECCIÓN — PLACAS TECTÓNICAS (maqueta en corte de la subducción de Nazca)
   * ========================================================================== */
  function seccionPlacas(cuerpo, cx) {
    const s = seccion(cuerpo, {
      id: 'placas', icono: '🌋', kicker: 'La piel de la Tierra se mueve', titulo: 'Placas tectónicas: por qué tiembla y hay volcanes',
      cotidiano: [
        { ico: '🥚', t: 'Un huevo duro con la cáscara rota', d: 'La capa de afuera de la Tierra está partida en pedazos, como la cáscara de un huevo golpeado. Cada pedazo es una placa.' },
        { ico: '🍲', t: 'Una olla de sopa hirviendo', d: 'Lo caliente sube, se enfría y baja. Muy despacio, algo parecido pasa en el manto y arrastra las placas.' },
        { ico: '🍪', t: 'Una galleta sobre arequipe tibio', d: 'Si empujas una galleta contra otra, una se monta y la otra se hunde, y se agrietan. Así chocan las placas.' },
      ],
      idea: `<p>La Tierra tiene capas, como una cebolla. La de afuera, dura y delgada, está partida en ${pal('placas tectónicas', 'pedazos enormes de la capa rígida de la Tierra (corteza y parte del manto) que se mueven unos centímetros al año.')}.</p>
        <p>Frente a Colombia, la placa de <b>Nazca</b> (del fondo del océano Pacífico) choca con la placa <b>Suramericana</b> y se mete por debajo. Eso se llama ${pal('subducción', 'cuando una placa se hunde debajo de otra y baja hacia el manto.')}.</p>
        <p>Ese roce produce <b>sismos</b> y, a gran profundidad, derrite roca que sube y forma <b>volcanes</b> como el Nevado del Ruiz.</p>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto2" role="img" aria-label="Maqueta en corte: la placa de Nazca se hunde bajo los Andes; se acumula tensión y ocurren sismos; el magma sube al Nevado del Ruiz"></canvas></div>
        <div class="ed-controles">
          ${barraSim('⏸ Pausar')}
          ${deslizador('ed-pl-vel', '🐢 Velocidad de la maqueta', 0.2, 3, 0.1, 1)}
          <div class="ed-chips" role="group" aria-label="Capas de la maqueta">
            <button type="button" class="ed-chip ed-activo" data-capa="conv" aria-pressed="true">🔥 Corrientes del manto</button>
            <button type="button" class="ed-chip ed-activo" data-capa="magma" aria-pressed="true">🌋 Magma</button>
            <button type="button" class="ed-chip ed-activo" data-capa="sismos" aria-pressed="true">💥 Sismos</button>
          </div>
        </div>
        <div class="ed-lecturas">
          <div><small>Tensión acumulada</small><b data-ed="tension">—</b></div>
          <div><small>Sismos en la maqueta</small><b data-ed="nsis">0</b></div>
          <div><small>Último foco (esquema)</small><b data-ed="foco">—</b></div>
        </div>
        <p class="ed-nota-sim">Esquema cualitativo con relieve exagerado. La placa de Nazca se mueve unos <b>5–6 cm por año</b> (orden de magnitud medido con GPS); bajo el Eje Cafetero ya está a unos <b>100–150 km</b> de profundidad. En la maqueta todo va millones de veces más rápido.</p>`,
      teoria: [
        { ico: '🧅', t: 'Las capas de la Tierra', html: `<ul><li><b>Corteza</b>: la cáscara donde vivimos. Delgada: de unos 5 km bajo el océano a unos 70 km bajo las montañas más altas.</li><li><b>Manto</b>: roca muy caliente que, en millones de años, fluye como plastilina. Llega hasta unos 2 900 km.</li><li><b>Núcleo externo</b>: hierro y níquel <b>líquidos</b> (hasta unos 5 150 km).</li><li><b>Núcleo interno</b>: una bola <b>sólida</b> de hierro; el centro está a 6 371 km.</li></ul><p class="ed-nota-sim">Límites del manto y del núcleo y radio de la Tierra: modelo de referencia PREM (Dziewonski y Anderson, 1981). El grosor de la corteza son valores típicos.</p>` },
        { ico: '↔️', t: 'Tres maneras de encontrarse', html: `<ul><li><b>Convergente</b> (chocan): una se hunde o se arrugan montañas. <i>Es nuestro caso.</i></li><li><b>Divergente</b> (se separan): sale roca nueva del manto, como en las dorsales del fondo del mar.</li><li><b>Transformante</b> (se rozan de lado): se traban y de pronto se sueltan.</li></ul>` },
        { ico: '🇨🇴', t: 'Colombia: tres placas en una esquina', html: `<p>Aquí se encuentran las placas de <b>Nazca</b>, <b>Suramericana</b> y del <b>Caribe</b> (y el bloque Panamá-Chocó). Nazca se hunde hacia el oriente: frente al Pacífico está la ${pal('fosa', 'surco muy profundo del fondo del mar donde una placa empieza a hundirse.')} de Colombia.</p><p>Bajo el Eje Cafetero la placa hundida sigue rompiéndose por dentro: por eso aquí hay muchos <b>sismos intermedios</b> (de 70 a 300 km de profundidad).</p>` },
        { ico: '🌋', t: 'Volcanes de Colombia', html: `<p>Cuando la placa baja a unos 100 km, suelta agua; esa agua hace que la roca de encima se derrita: es el ${pal('magma', 'roca derretida bajo tierra. Cuando sale a la superficie se llama lava.')}. El magma sube y forma volcanes en la cordillera Central.</p><ul><li><b>Nevado del Ruiz</b> (Caldas-Tolima), el más cercano a Cartago.</li><li><b>Cerro Machín</b> (Tolima).</li><li><b>Nevado del Huila</b> y <b>Puracé</b> (Huila-Cauca).</li><li><b>Galeras</b> (Nariño).</li></ul><p>El Servicio Geológico Colombiano (SGC) los vigila día y noche.</p>`, clase: 'ed-dato' },
        { ico: '⚠️', t: 'Armero, 1985: una lección', html: `<p>En noviembre de 1985 una erupción del Nevado del Ruiz derritió parte de su hielo. El agua bajó con barro y rocas (${pal('lahar', 'flujo de lodo, agua y rocas que baja muy rápido por los ríos desde un volcán.')}) por los ríos y sepultó la ciudad de <b>Armero</b> (Tolima). Fue una de las peores tragedias volcánicas del siglo XX.</p><p>Lección: <b>escuchar las alertas</b> del SGC y conocer las rutas de evacuación salva vidas.</p>`, clase: 'ed-alerta' },
      ],
      actividades: `${hueco('capas')}${hueco('vf-placas')}${voltear('¿Cómo se encuentran las placas?', [
        { ico: '➡️⬅️', t: 'Convergente', frente: 'Dos placas que chocan', dorso: 'Una placa se hunde bajo la otra (subducción) o ambas se arrugan y levantan montañas. Así nacieron los Andes.' },
        { ico: '⬅️➡️', t: 'Divergente', frente: 'Dos placas que se separan', dorso: 'Por la grieta sube roca caliente del manto y se forma fondo marino nuevo. Ejemplo: la dorsal en medio del Atlántico.' },
        { ico: '⬆️⬇️', t: 'Transformante', frente: 'Dos placas que se rozan', dorso: 'Se deslizan de lado. Se traban, acumulan tensión y de pronto se sueltan: ¡sismo! Ejemplo: la falla de San Andrés (EE. UU.).' },
        { ico: '🌋', t: 'Volcán de subducción', frente: '¿Por qué el Ruiz está donde está?', dorso: 'Está encima del lugar donde la placa de Nazca llega a unos 100 km de profundidad: allí se forma el magma que sube.' },
      ])}`,
      sabias: `<p>Las placas se mueven más o menos a la velocidad a la que <b>crecen tus uñas</b> (unos pocos centímetros al año). Parece nada, pero en un millón de años 5 cm por año suman ¡50 km!</p><p>Los Andes siguen creciendo y cambiando hoy: el relieve que ves desde Cartago es una «foto» de un proceso que no se detiene.</p>`,
      pregunta: {
        enunciado: '¿Por qué hay sismos y volcanes en el Eje Cafetero?',
        opciones: ['Porque hace mucho calor en el valle', 'Porque la placa de Nazca se hunde bajo la Suramericana', 'Por las lluvias fuertes', 'Porque la Luna atrae las montañas'],
        correcta: 1,
        explicacion: 'La subducción de Nazca acumula tensión (sismos) y, a unos 100 km de profundidad, produce el magma que alimenta volcanes como el Ruiz.',
      },
      mas: `<div class="ed-tarjeta"><h3>🧮 ¿Cuánto avanza una placa?</h3>
          <div class="ed-ecuacion">$$ d = v\\,t \\qquad 1\\ \\tfrac{\\mathrm{cm}}{\\text{año}} \\times 10^{6}\\ \\text{años} = 10^{6}\\ \\mathrm{cm} = 10\\ \\mathrm{km} $$</div>
          ${deslizador('ed-pl-v', '🐌 Velocidad v (cm/año)', 1, 10, 0.5, 5.5)}
          ${deslizador('ed-pl-t', '⏳ Tiempo t (millones de años)', 0.5, 20, 0.5, 1)}
          <p class="ed-calc-res" data-ed="dpl" aria-live="polite"></p>
          <p class="ed-nota-sim">Supuesto: velocidad constante (en millones de años la velocidad y la dirección cambian). 5–6 cm/año es el orden de magnitud medido con GPS para Nazca frente a Colombia.</p></div>`,
      aprendi: [
        'La Tierra tiene capas: corteza, manto, núcleo externo (líquido) y núcleo interno (sólido).',
        'La capa de afuera está partida en placas que se mueven unos centímetros al año.',
        'Las placas chocan (convergentes), se separan (divergentes) o se rozan (transformantes).',
        'Frente a Colombia, Nazca se hunde bajo Suramérica: eso causa nuestros sismos y volcanes.',
        'El SGC vigila volcanes como el Ruiz; seguir sus alertas salva vidas.',
      ],
    });
    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
    ordenar(s.querySelector('[data-act="capas"]'), 'Ordena las capas de la Tierra', 'De afuera (1) hacia el centro (4).', ['🌍 Corteza (donde vivimos)', '🔥 Manto (roca caliente que fluye muy despacio)', '🫗 Núcleo externo (hierro líquido)', '⚙️ Núcleo interno (hierro sólido)'], 11);
    vf(s.querySelector('[data-act="vf-placas"]'), '¿Verdadero o falso?', [
      { a: 'Las placas tectónicas se mueven varios metros cada día.', v: false, e: 'Se mueven unos pocos centímetros por año, como crecen las uñas.' },
      { a: 'El núcleo externo de la Tierra es líquido.', v: true, e: 'Es hierro y níquel fundidos; el núcleo interno, en cambio, es sólido.' },
      { a: 'La placa de Nazca se hunde debajo de la placa Suramericana.', v: true, e: 'Es más densa (oceánica) y se mete por debajo: subducción.' },
      { a: 'Los volcanes de Colombia están repartidos al azar.', v: false, e: 'Forman una fila en la cordillera, encima de donde la placa hundida llega a unos 100 km.' },
    ]);
    figuraDetalle(s, 'subduccion.html', 'Figura en detalle de la subducción');

    // Calculadora d = v·t (panel «Para ir más allá»)
    const calc = { v: 5.5, t: 1 };
    const escribir = () => { sal('dpl').innerHTML = `d = ${num(calc.v, 1)} cm/año × ${num(calc.t, 1)} millones de años = <b>${num(calc.v * calc.t * 10, 0)} km</b>`; };
    conectar(s, 'ed-pl-v', (v) => `${num(v, 1)} cm/año`, (v) => { calc.v = v; escribir(); });
    conectar(s, 'ed-pl-t', (v) => `${num(v, 1)} M años`, (v) => { calc.t = v; escribir(); });

    // ---- Estado de la maqueta ----
    const st = { play: true, vel: 1, avance: 0, tension: 0, nsis: 0, capas: { conv: true, magma: true, sismos: true }, sacudida: 0, erup: 0 };
    const rnd = azar(41);
    const polvo = Array.from({ length: 40 }, () => [rnd(), rnd() * 0.25, rnd()]);
    let ondas = [], gotas = [], humo = [];
    const conv = Array.from({ length: cant(60) }, () => ({ a: rnd() * Math.PI * 2, r: 0.3 + rnd() * 0.7, c: rnd() < 0.5 ? 0 : 1, v: 0.5 + rnd() * 0.5 }));
    botonPlay(sal('play'), st, '▶ Reproducir');
    let ultEstado = '';
    sal('reiniciar').onclick = () => { st.tension = 0; st.nsis = 0; ondas = []; gotas = []; humo = []; sal('nsis').textContent = '0'; sal('foco').textContent = '—'; };
    conectar(s, 'ed-pl-vel', (v) => `× ${num(v, 1)}`, (v) => { st.vel = v; });
    s.querySelectorAll('[data-capa]').forEach((b) => {
      b.onclick = () => { const k = b.dataset.capa; st.capas[k] = !st.capas[k]; b.classList.toggle('ed-activo', st.capas[k]); b.setAttribute('aria-pressed', String(st.capas[k])); };
    });

    // Geometría del corte: u ∈ [0,1] de oeste (océano) a este; profundidades en km.
    const KM = 230;                                                   // profundidad máxima del corte
    const techoNazca = (u) => (u < 0.22 ? 7 + 3 * u : 7.7 + 122 * ((u - 0.22) / 0.5) ** 1.4);   // ≈130 km bajo el Ruiz (u = 0.72)
    const GROSOR = 55;                                                // km, litosfera oceánica (esquema)
    // Relieve sobre el nivel del mar en km (exagerado al dibujar)
    const relieve = (u) => {
      if (u < 0.2) return -4;                                         // fondo oceánico
      if (u < 0.25) return -4 - 3 * Math.sin(((u - 0.2) / 0.05) * Math.PI);   // fosa
      if (u < 0.34) return lerp(-4, 0, (u - 0.25) / 0.09);
      const occ = 3 * Math.exp(-(((u - 0.47) / 0.05) ** 2));
      const cen = 4 * Math.exp(-(((u - 0.72) / 0.06) ** 2));
      const ruiz = 1.4 * Math.exp(-(((u - 0.72) / 0.012) ** 2));
      return 0.9 + occ + cen + ruiz + 0.2 * Math.sin(u * 90) * (u > 0.4 ? 1 : 0);
    };
    const U_CART = 0.6, U_RUIZ = 0.72;

    animarLienzo(cx, s.querySelector('.ed-sim canvas'), (g, w, h, t, dt) => {
      const vel = st.play ? st.vel : 0;
      st.avance += dt * vel;
      // Tensión: crece con el avance; al llenarse, el contacto «se suelta» → sismo
      if (st.play) {
        st.tension += dt * vel * 0.16;
        if (st.tension >= 1) {
          st.tension = 0; st.nsis++;
          const prof = rnd() < 0.45 ? 10 + rnd() * 40 : 70 + rnd() * 120;   // someros en el contacto e intermedios en la placa hundida
          let u = 0.22; while (u < 0.99 && techoNazca(u) < prof) u += 0.002;
          if (st.capas.sismos) { ondas.push({ u, prof: prof + (prof > 60 ? 15 : 0), r: 0 }); st.sacudida = 1; }
          sal('nsis').textContent = String(st.nsis);
          sal('foco').textContent = `≈ ${num(prof, 0)} km · ${prof < 70 ? 'somero' : 'intermedio'}`;
        }
      }
      sal('tension').textContent = `${num(st.tension * 100, 0)} %`;
      st.sacudida = seguir(st.sacudida, 0, dt, 3);

      // Marco de la maqueta (bloque en perspectiva: cara frontal = corte)
      const pie = 8, ox = Math.min(46, w * 0.05), oy = Math.min(30, h * 0.07);
      const x0 = 16, x1 = w - 16 - ox, yMar = h * 0.3, y1 = h - pie;
      const kmPx = (y1 - yMar) / KM, relPx = Math.min(9, h * 0.022);   // relieve exagerado
      const X = (u) => lerp(x0, x1, u), Yp = (km) => yMar + km * kmPx, Ys = (u) => yMar - relieve(u) * relPx;
      const sx = st.sacudida * Math.sin(t * 70) * 2.2;
      fondoNoche(g, w, h, t, polvo, [0.25, 0.1]);
      g.save(); g.translate(sx, 0);

      // ---- Cara superior (paisaje visto desde arriba, en perspectiva) ----
      for (let i = 0; i < 120; i++) {
        const ua = i / 120, ub = (i + 1) / 120;
        const zA = relieve(ua), ag = zA < 0;
        g.fillStyle = ag ? `rgb(${lerp(20, 30, ua)},${lerp(80, 110, ua)},${lerp(140, 170, ua)})` : (zA > 4.6 ? '#8b8f88' : `rgb(${lerp(70, 110, zA / 5)},${lerp(120, 105, zA / 5)},${lerp(70, 80, zA / 5)})`);
        g.beginPath(); g.moveTo(X(ua), ag ? yMar : Ys(ua)); g.lineTo(X(ub), ag ? yMar : Ys(ub)); g.lineTo(X(ub) + ox, (ag ? yMar : Ys(ub)) - oy); g.lineTo(X(ua) + ox, (ag ? yMar : Ys(ua)) - oy); g.closePath(); g.fill();
      }
      // brillo del mar en la cara superior
      g.fillStyle = 'rgba(121,207,255,0.12)';
      g.beginPath(); g.moveTo(X(0), yMar); g.lineTo(X(0.34), yMar); g.lineTo(X(0.34) + ox, yMar - oy); g.lineTo(X(0) + ox, yMar - oy); g.closePath(); g.fill();

      // ---- Cara lateral derecha (más oscura: luz desde arriba a la izquierda) ----
      const lat = g.createLinearGradient(0, yMar, 0, y1);
      lat.addColorStop(0, '#5a3d24'); lat.addColorStop(0.25, '#3a1c12'); lat.addColorStop(1, '#2a0d08');
      g.fillStyle = lat;
      g.beginPath(); g.moveTo(X(1), Ys(1)); g.lineTo(X(1) + ox, Ys(1) - oy); g.lineTo(X(1) + ox, y1 - oy); g.lineTo(X(1), y1); g.closePath(); g.fill();

      // ---- Cara frontal: el corte ----
      g.save();
      g.beginPath(); g.moveTo(X(0), yMar);
      for (let i = 0; i <= 200; i++) { const u = i / 200; g.lineTo(X(u), relieve(u) < 0 ? yMar : Ys(u)); }
      g.lineTo(X(1), y1); g.lineTo(X(0), y1); g.closePath(); g.clip();
      // Manto: degradado cálido que se oscurece con la profundidad
      const manto = g.createLinearGradient(0, yMar, 0, y1);
      manto.addColorStop(0, '#9a3412'); manto.addColorStop(0.35, '#7c2d12'); manto.addColorStop(1, '#3b0a05');
      g.fillStyle = manto; g.fillRect(0, 0, w, h);
      const brasa = g.createRadialGradient(X(0.6), y1, 10, X(0.6), y1, (y1 - yMar) * 1.1);
      brasa.addColorStop(0, 'rgba(251,146,60,0.45)'); brasa.addColorStop(1, 'rgba(251,146,60,0)');
      g.fillStyle = brasa; g.fillRect(0, 0, w, h);
      // Corrientes de convección del manto (partículas con estela)
      if (st.capas.conv) {
        const celdas = [[0.42, 0.72, 0.16, 0.2], [0.86, 0.68, 0.13, 0.22]];
        conv.forEach((p) => {
          const [cu, cv, ru, rv] = celdas[p.c];
          p.a += dt * vel * 0.35 * p.v * (p.c ? -1 : 1);
          for (let k = 0; k < 5; k++) {
            const a = p.a - k * 0.06 * (p.c ? -1 : 1);
            const px = X(cu) + Math.cos(a) * ru * (x1 - x0) * p.r, py = yMar + (cv + Math.sin(a) * rv * p.r) * (y1 - yMar);
            g.fillStyle = `rgba(254,215,170,${0.38 * (1 - k / 5)})`; g.beginPath(); g.arc(px, py, 1.8 - k * 0.25, 0, Math.PI * 2); g.fill();
          }
        });
      }
      // Agua del océano (en el corte)
      g.fillStyle = 'rgba(30,90,150,0.95)';
      g.beginPath(); g.moveTo(X(0), yMar);
      for (let i = 0; i <= 80; i++) { const u = (i / 80) * 0.34; g.lineTo(X(u), Ys(u)); }
      g.lineTo(X(0.34), yMar); g.closePath(); g.fill();
      // Corteza continental (marrón con estratos)
      const grosorCont = (u) => 30 + 22 * Math.exp(-(((u - 0.72) / 0.12) ** 2)) + 12 * Math.exp(-(((u - 0.47) / 0.08) ** 2));
      const cont = g.createLinearGradient(0, yMar - 40, 0, Yp(60));
      cont.addColorStop(0, '#8a6a43'); cont.addColorStop(0.5, '#6b4b2c'); cont.addColorStop(1, '#4a2f1a');
      g.fillStyle = cont; g.beginPath();
      for (let i = 0; i <= 160; i++) { const u = 0.25 + (i / 160) * 0.75; i ? g.lineTo(X(u), Math.max(Ys(u), yMar - 999)) : g.moveTo(X(u), Ys(u)); }
      for (let i = 160; i >= 0; i--) { const u = 0.25 + (i / 160) * 0.75; g.lineTo(X(u), Math.min(Yp(grosorCont(u)), Yp(techoNazca(u)))); }
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,202,128,0.12)'; g.lineWidth = 1;
      for (let k = 1; k < 4; k++) { g.beginPath(); for (let i = 0; i <= 60; i++) { const u = 0.3 + (i / 60) * 0.7; const y = lerp(Ys(u), Yp(grosorCont(u)), k / 4); i ? g.lineTo(X(u), y) : g.moveTo(X(u), y); } g.stroke(); }
      // Placa de Nazca (litosfera oceánica que se hunde), con marcas que avanzan
      const nz = g.createLinearGradient(0, yMar, 0, Yp(180));
      nz.addColorStop(0, '#2f5d7c'); nz.addColorStop(1, '#16324a');
      g.fillStyle = nz; g.beginPath();
      for (let i = 0; i <= 160; i++) { const u = i / 160; i ? g.lineTo(X(u), Yp(techoNazca(u))) : g.moveTo(X(u), Yp(techoNazca(u))); }
      for (let i = 160; i >= 0; i--) { const u = i / 160; g.lineTo(X(u), Yp(techoNazca(u) + GROSOR)); }
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(121,207,255,0.85)'; g.lineWidth = 2;
      g.beginPath(); for (let i = 0; i <= 160; i++) { const u = i / 160; i ? g.lineTo(X(u), Yp(techoNazca(u))) : g.moveTo(X(u), Yp(techoNazca(u))); } g.stroke();
      // marcas de movimiento (bandas que viajan dentro de la placa)
      for (let k = 0; k < 14; k++) {
        const u = (((k / 14) + st.avance * 0.02) % 1);
        const yA = Yp(techoNazca(u) + 6), yB = Yp(techoNazca(u) + GROSOR - 6);
        g.strokeStyle = 'rgba(186,230,253,0.22)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(u), yA); g.lineTo(X(u) - 4, yB); g.stroke();
      }
      // Magma: gotas que suben desde la placa (≈ 100–130 km) hasta el volcán
      if (st.capas.magma) {
        if (st.play && rnd() < dt * 6 * vel) gotas.push({ x: X(U_RUIZ) + (rnd() - 0.5) * 22, y: Yp(techoNazca(U_RUIZ) - 4), v: 0.6 + rnd() * 0.5, tr: [] });
        const cima = Ys(U_RUIZ);
        // conducto
        const cond = g.createLinearGradient(X(U_RUIZ) - 6, 0, X(U_RUIZ) + 6, 0);
        cond.addColorStop(0, 'rgba(251,146,60,0)'); cond.addColorStop(0.5, 'rgba(253,186,116,0.55)'); cond.addColorStop(1, 'rgba(251,146,60,0)');
        g.fillStyle = cond; g.fillRect(X(U_RUIZ) - 6, cima, 12, Yp(40) - cima);
        const cam = g.createRadialGradient(X(U_RUIZ), Yp(45), 2, X(U_RUIZ), Yp(45), 26);
        cam.addColorStop(0, 'rgba(254,240,138,0.95)'); cam.addColorStop(0.4, 'rgba(249,115,22,0.75)'); cam.addColorStop(1, 'rgba(249,115,22,0)');
        g.fillStyle = cam; g.beginPath(); g.arc(X(U_RUIZ), Yp(45), 26, 0, Math.PI * 2); g.fill();
        gotas = gotas.filter((p) => {
          if (st.play) { p.y -= dt * 34 * p.v * vel; p.x = seguir(p.x, X(U_RUIZ), dt, 0.6); }
          p.tr.unshift([p.x, p.y]); if (p.tr.length > 7) p.tr.pop();
          p.tr.forEach(([x, y], k) => { g.fillStyle = `rgba(253,186,116,${0.8 * (1 - k / 7)})`; g.beginPath(); g.arc(x, y, 3 - k * 0.35, 0, Math.PI * 2); g.fill(); });
          if (p.y < Yp(45)) { st.erup = Math.min(1, st.erup + 0.08); return false; }
          return true;
        });
      }
      g.restore();   // fin del recorte del corte

      // Borde superior de la cara frontal (perfil iluminado)
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.2; g.beginPath();
      for (let i = 0; i <= 200; i++) { const u = i / 200; const y = relieve(u) < 0 ? yMar : Ys(u); i ? g.lineTo(X(u), y) : g.moveTo(X(u), y); } g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.18)'; g.strokeRect(X(0), yMar, X(1) - X(0), y1 - yMar);

      // Nieve y humo del Ruiz
      const xr = X(U_RUIZ), yr = Ys(U_RUIZ);
      g.fillStyle = '#f1f5f9'; g.beginPath(); g.moveTo(xr - 12, yr + 9); g.lineTo(xr - 3, yr); g.lineTo(xr + 3, yr); g.lineTo(xr + 13, yr + 10); g.closePath(); g.fill();
      if (st.capas.magma && st.play && rnd() < dt * (2 + 10 * st.erup)) humo.push({ x: xr, y: yr - 2, r: 3, a: 0.5, vx: 6 + rnd() * 8 });
      st.erup = seguir(st.erup, 0, dt, 0.6);
      humo = humo.filter((p) => {
        p.y -= dt * 14; p.x += dt * p.vx; p.r += dt * 6; p.a -= dt * 0.12;
        if (p.a <= 0) return false;
        g.fillStyle = `rgba(203,213,225,${p.a})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
        return true;
      });

      // Ondas de los sismos simulados (anillos que se expanden desde el foco)
      ondas = ondas.filter((o) => {
        o.r += dt * 120;
        if (o.r > 160) return false;
        const fx = X(o.u), fy = Yp(o.prof);
        g.save(); g.beginPath(); g.rect(X(0), yMar - 60, X(1) - X(0), y1 - yMar + 60); g.clip();
        for (let k = 0; k < 3; k++) {
          const r = o.r - k * 16; if (r <= 0) continue;
          g.strokeStyle = `rgba(255,202,128,${0.75 * (1 - o.r / 160)})`; g.lineWidth = 2 - k * 0.5;
          g.beginPath(); g.arc(fx, fy, r, 0, Math.PI * 2); g.stroke();
        }
        g.restore();
        const fl = g.createRadialGradient(fx, fy, 0, fx, fy, 16);
        fl.addColorStop(0, `rgba(255,255,255,${1 - o.r / 160})`); fl.addColorStop(0.4, `rgba(255,202,128,${0.8 * (1 - o.r / 160)})`); fl.addColorStop(1, 'rgba(255,202,128,0)');
        g.fillStyle = fl; g.beginPath(); g.arc(fx, fy, 16, 0, Math.PI * 2); g.fill();
        return true;
      });

      // Cartago y el valle
      const xc = X(U_CART), yc = Ys(U_CART);
      g.fillStyle = '#ffca80'; g.beginPath(); g.arc(xc, yc - 2, 4, 0, Math.PI * 2); g.fill();

      // Flechas de movimiento de las placas
      const fy = Yp(28), fxa = X(0.03), fxb = X(0.17);
      flecha(g, fxa + ((st.avance * 6) % 10), fy, fxb + ((st.avance * 6) % 10), fy, '#79cfff', 3, 10);
      flecha(g, X(0.97), Yp(20), X(0.86), Yp(20), '#ffca80', 3, 10);

      // Escala de profundidad
      for (let km = 0; km <= 200; km += 50) {
        const y = Yp(km);
        g.strokeStyle = 'rgba(232,241,248,0.25)'; g.beginPath(); g.moveTo(X(1), y); g.lineTo(X(1) + 6, y); g.stroke();
        halo(g, `${km} km`, X(1) + 9, y, { tam: 9.5, color: '#cbd5e1', w });
      }
      g.restore();   // fin de la sacudida

      // Rótulos (medidos, sin choques: los secundarios se omiten en lienzos angostos)
      const angosto = w < 560;
      chip(g, w < 560 ? 'NAZCA' : 'PLACA DE NAZCA', X(0.1), Yp(techoNazca(0.1) + GROSOR / 2), { color: '#79cfff', w });
      chip(g, w < 560 ? 'SURAMERICANA' : 'PLACA SURAMERICANA', X(w < 560 ? 0.62 : 0.5), Yp(24), { color: '#ffca80', w });
      halo(g, 'Océano Pacífico', X(0.12), yMar - oy - 10, { tam: 11, color: '#bae6fd', alinear: 'center', w });
      halo(g, 'fosa', X(0.225), Ys(0.225) + 12, { tam: 10, color: '#bae6fd', alinear: 'center', w });
      halo(g, 'Nevado del Ruiz', xr, yr - 26, { tam: 11, peso: 800, color: '#fff', alinear: 'center', w });
      halo(g, 'Cartago', xc, yc - 14, { tam: 11, peso: 800, color: '#ffca80', alinear: 'center', w });
      if (!angosto) {
        halo(g, 'Cordillera Occidental', X(0.47), Ys(0.47) - 14, { tam: 10, color: '#d1fae5', alinear: 'center', w });
        halo(g, 'manto (roca caliente que fluye muy despacio)', X(0.42), Yp(185), { tam: 10.5, color: '#fed7aa', alinear: 'center', w });
        if (st.capas.magma) halo(g, 'magma', X(U_RUIZ) + 34, Yp(70), { tam: 10.5, peso: 800, color: '#fdba74', w });
        halo(g, '≈ 5–6 cm/año', X(0.1), fy - 14, { tam: 10, color: '#79cfff', alinear: 'center', w });
      }
      // Barra de tensión (arriba a la izquierda)
      const bx = 14, by = 14, bw = Math.min(170, w * 0.3);
      halo(g, 'tensión en el contacto', bx, by, { tam: 10, color: '#cbd5e1' });
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.roundRect ? g.roundRect(bx, by + 9, bw, 8, 4) : g.rect(bx, by + 9, bw, 8); g.fill();
      const gb = g.createLinearGradient(bx, 0, bx + bw, 0); gb.addColorStop(0, '#76eddb'); gb.addColorStop(0.7, '#ffca80'); gb.addColorStop(1, '#ef4444');
      g.fillStyle = gb; g.beginPath(); g.roundRect ? g.roundRect(bx, by + 9, Math.max(2, bw * st.tension), 8, 4) : g.rect(bx, by + 9, bw * st.tension, 8); g.fill();
      rotuloEsquema(g, w, 'esquema · relieve exagerado');
      vineta(g, w, h, 0.4);
      const est = st.play ? `▶ en marcha · × ${num(st.vel, 1)}` : '⏸ en pausa';
      if (est !== ultEstado) { sal('estado').textContent = est; ultEstado = est; }
    });
  }

  /* ==========================================================================
   * 13. REGISTRO EN EL MARCO DE MODOS
   * ========================================================================== */
  const SECCIONES = [
    { id: 'portada', titulo: 'Inicio', icono: '🏠', f: seccionPortada },
    { id: 'aire', titulo: 'Presión', largo: 'El aire pesa', d: 'Presión y altura', icono: '🎈', f: seccionAire },
    { id: 'vientos', titulo: 'Vientos', largo: 'Vientos y brisas', d: 'Brisas del valle, alisios, vendavales', icono: '🌬️', f: seccionVientos },
    { id: 'humedad', titulo: 'Nubes', largo: 'Rocío y nubes', d: 'El vapor que no ves', icono: '💧', f: seccionHumedad },
    { id: 'lluvia', titulo: 'Lluvias', largo: 'Lluvias de Cartago', d: 'Ciclo del agua y dos temporadas', icono: '🌧️', f: seccionLluvia },
    { id: 'climas', titulo: 'Climas', largo: 'Tiempo, clima y pisos térmicos', d: 'Del valle al páramo', icono: '🏔️', f: seccionClimas },
    { id: 'enso', titulo: 'El Niño', largo: 'El Niño y La Niña', d: 'El Pacífico decide', icono: '🌊', f: seccionEnso },
    { id: 'placas', titulo: 'Placas', largo: 'Placas tectónicas', d: 'Capas, bordes y volcanes', icono: '🌋', f: seccionPlacas },
    { id: 'sismos', titulo: 'Sismos', largo: '¿Qué es un sismo?', d: 'Ondas, magnitud y qué hacer', icono: '🌎', f: seccionSismos },
    { id: 'fuentes', titulo: 'Fuentes', largo: 'Glosario y fuentes', d: 'Para saber más', icono: '📚', f: seccionFuentes },
  ];

  /*
   * MONTAJE PEREZOSO (rendimiento): al abrir el modo solo se construyen Inicio y la primera
   * sección; las demás son marcadores livianos que se montan al acercarse (IntersectionObserver,
   * margen de 600 px) o justo antes de saltar a ellas desde el índice. Así abrir el cuaderno
   * no bloquea la aplicación.
   */
  function render(cuerpo, cx) {
    cuerpo.classList.add('ed-cuaderno');
    delegar(cuerpo);
    const montadas = new Set();
    SECCIONES.forEach((x) => {
      const ph = document.createElement('section');
      ph.id = `educativo-${x.id}`; ph.className = 'ed-sec ed-pend'; ph.setAttribute('aria-busy', 'true');
      ph.innerHTML = `<p class="ed-pend-txt">${x.icono} ${x.largo || x.titulo}: preparando la sección…</p>`;
      cuerpo.appendChild(ph);
    });
    const raiz = cuerpo.closest('.em-cuerpo');
    let io = null;
    const montar = (x) => {
      if (!x || montadas.has(x.id)) return;
      montadas.add(x.id);
      const ph = [...cuerpo.children].find((n) => n.id === `educativo-${x.id}`);
      if (ph && io) io.unobserve(ph);
      try { x.f(cuerpo, cx); }
      catch (e) {
        console.error(`[modo-educativo] sección ${x.id}:`, e);
        let sec = cuerpo.querySelector(`#educativo-${x.id}`);
        if (!sec) { sec = document.createElement('section'); sec.id = `educativo-${x.id}`; sec.className = 'ed-sec'; cuerpo.appendChild(sec); }
        sec.classList.remove('ed-pend'); sec.removeAttribute('aria-busy');
        const p = document.createElement('p'); p.className = 'ed-error';
        p.textContent = `No se pudo mostrar esta sección (${x.titulo}): ${e.message}`;
        sec.appendChild(p);
      }
      const sec = cuerpo.querySelector(`#educativo-${x.id}`);
      if (sec && montadas.size > 2) { try { (cx.tex || (typeof Modos !== 'undefined' && Modos.tex))?.(sec); } catch { /* sin KaTeX: texto plano */ } }
    };
    const porId = (id) => SECCIONES.find((q) => `educativo-${q.id}` === id || q.id === id);
    SECCIONES.slice(0, 2).forEach(montar);
    if (typeof IntersectionObserver === 'undefined') { SECCIONES.forEach(montar); return; }
    io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) montar(porId(e.target.id)); }), { root: raiz || null, rootMargin: '600px 0px' });
    cuerpo.querySelectorAll(':scope > .ed-pend').forEach((ph) => io.observe(ph));
    // Índice del modo y tarjetas de Inicio: monta el destino antes del desplazamiento y, al terminar, corrige la posición
    // (las secciones intermedias pueden montarse durante el viaje y cambiar de alto).
    document.addEventListener('click', (e) => {
      const b = e.target.closest?.('#espacioModo[data-modo="educativo"] .em-indice button[data-ir], .ed-cuaderno .ed-ind[data-ir]');
      if (!b) return;
      const x = porId(b.dataset.ir);
      montar(x);
      const dest = x && document.getElementById(`educativo-${x.id}`);
      if (!dest || !raiz) return;
      let hecho = false;
      const ajustar = () => { if (hecho) return; hecho = true; const d = dest.getBoundingClientRect().top - raiz.getBoundingClientRect().top; if (Math.abs(d) > 24) raiz.scrollBy({ top: d, behavior: 'instant' }); };
      raiz.addEventListener('scrollend', ajustar, { once: true });
      setTimeout(ajustar, 1400);   // navegadores sin «scrollend»
    }, true);
  }

  if (typeof Modos !== 'undefined') {
    Modos.registrar({
      id: 'educativo',
      titulo: 'Cuaderno: clima y sismos',
      subtitulo: 'Física del aire, la lluvia y los temblores con datos reales de Cartago',
      icono: '🎓',
      secciones: SECCIONES.map(({ id, titulo, icono }) => ({ id, titulo, icono })),
      render,
    });
  }

  return { F, RETO, montarReto, SECCIONES: SECCIONES.map((x) => x.id) };
})();
