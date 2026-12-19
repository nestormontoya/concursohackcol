/**
 * ============================================================================
 *  MÓDULO: Riesgos — aprender DESLIZAMIENTOS, INUNDACIONES y VENDAVALES
 *          desde Cartago (ríos, laderas, temporadas de lluvia, El Niño/La Niña)
 * ============================================================================
 *  RESPONSABILIDAD  Cuaderno corto para estudiantes que saben poco: frases
 *                   cortas, palabras nuevas explicadas, una SIMULACIÓN en canvas
 *                   por fenómeno, «qué hacer» con fuente, una actividad y el
 *                   recuadro «Lo que aprendí». Las fórmulas viven solo en el
 *                   panel plegable «Para ir más allá».
 *  API              Riesgos.montar(elemento, tema) → función de limpieza
 *                     tema: 'deslizamiento' | 'inundacion' | 'vendaval' | 'todos'
 *                   Riesgos.abrir(tema?)  ventana grande propia con pestañas
 *                                         (pantalla completa en celular)
 *                   Riesgos.cerrar()
 *                   Riesgos.F             funciones puras (para verificar)
 *  DEPENDENCIAS     Opcionales: Datos (caudal GloFAS, ráfagas Open-Meteo, ONI),
 *                   Modos.tex (KaTeX). Si faltan, el módulo funciona igual.
 *  MODELOS (simulación educativa, parámetros ILUSTRATIVOS)
 *    Talud infinito: FS = [c' + (γ − m·γw)·z·cos²β·tanφ'] / (γ·z·sinβ·cosβ)
 *      γ = 19 kN/m³, γw = 9,81 kN/m³, z = 3 m, φ' = 30°; raíces → cohesión
 *      aparente c_r = 6 kPa × vegetación.
 *    Inundación: Manning por subsecciones (cauce n = 0,035; llanura n = 0,06),
 *      pendiente S = 0,0005, cauce trapecial de 70 m de fondo, taludes 2:1 y
 *      6 m de banca (≈ 930 m³/s a banca llena). Nivel por bisección.
 *    Vendaval: presión dinámica q = ½·ρ·v², ρ ≈ 1,1 kg/m³ (Cartago, ~917 m,
 *      atmósfera estándar y 24 °C da 1,06 kg/m³); fuerza sobre un techo de
 *      30 m² con coeficiente de succión 1 (ilustrativo). Escala de Beaufort.
 *  DATOS EN VIVO    Caudal: Open-Meteo Flood / GloFAS (Modelo) en la celda más
 *                   cercana a Cartago (Datos.estado.rio). Ráfagas: Open-Meteo
 *                   (Pronóstico, km/h; Datos.estado.clima.Cartago). Si faltan:
 *                   «sin conexión». No se inventan valores.
 *  FUENTES (qué hacer)  Cartilla UNGRD «Temporada de lluvias»; circular UNGRD
 *                   2022; cartilla Cortolima 2021; IFRC; ICBF 2017; IDIGER /
 *                   Alcaldía de Bogotá 2025; IDEAM Comunicado 35 (2024); normales
 *                   IDEAM Palmasola 26100830. Cada recomendación lleva su cita.
 *  RENDIMIENTO      Nada se crea hasta abrir la pestaña del tema. requestAnimationFrame
 *                   solo mientras el lienzo se ve (IntersectionObserver), la pestaña
 *                   del navegador está visible y la simulación está en ▶. DPR máx. 2
 *                   (1,5 en celular); cielo y montañas precalculados fuera de pantalla;
 *                   la mitad de partículas en celulares o equipos de ≤ 4 núcleos.
 *  ACCESIBILIDAD    Diálogo con foco atrapado y Esc; controles ≥ 44 px; lecturas
 *                   con aria-live; sin animación con prefers-reduced-motion
 *                   (arranca en pausa); el arrastre tiene botones ↑ ↓.
 * ============================================================================
 */
const Riesgos = (() => {
  /* ------------------------------------------------------------------ */
  /*  Paleta y utilidades                                                */
  /* ------------------------------------------------------------------ */
  const P = { noche: '#081929', noche2: '#0f2a44', agua: '#76eddb', oro: '#ffca80', rojo: '#f87171', verde: '#4ade80', ambar: '#fbbf24', texto: '#e2e8f0', suave: '#94a3b8' };
  const MENOS_MOV = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Rendimiento: celulares y equipos modestos dibujan menos partículas y con menor densidad de píxeles.
  const MOVIL = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || (typeof innerWidth === 'number' && innerWidth < 700);
  const MODESTO = MOVIL || (navigator.hardwareConcurrency || 8) <= 4;
  const PART = MODESTO ? 0.5 : 1;            // factor de partículas
  const DPR_MAX = MOVIL ? 1.5 : 2;          // densidad de píxeles máxima
  const rad = (g) => (g * Math.PI) / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (n, d = 1) => (n == null || !isFinite(n) ? '—' : Number(n).toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const suave = (x) => x * x * (3 - 2 * x); // smoothstep
  /** Cambia el HTML solo si es distinto (evita maquetar el panel en cada cuadro). */
  const ponerHTML = (el, html) => { if (el && el.__rg !== html) { el.__rg = html; el.innerHTML = html; } };
  const ponerTxt = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  let uid = 0;

  /* ------------------------------------------------------------------ */
  /*  Funciones puras (se exponen en Riesgos.F para verificarlas)         */
  /* ------------------------------------------------------------------ */
  const TALUD = { gamma: 19, gw: 9.81, z: 3, phi: 30, crMax: 6 };
  /** Factor de seguridad de talud infinito. β y φ' en grados, c en kPa, γ en kN/m³, z en m. */
  function fs({ beta, m, c, cr = 0, phi = TALUD.phi, gamma = TALUD.gamma, gw = TALUD.gw, z = TALUD.z }) {
    const b = rad(beta), f = rad(phi);
    const resiste = (c + cr) + (gamma - m * gw) * z * Math.cos(b) ** 2 * Math.tan(f); // kPa
    const actua = gamma * z * Math.sin(b) * Math.cos(b); // kPa
    return { fs: resiste / actua, resiste, actua };
  }

  // Sección transversal del río (m). x = 0 en el centro del cauce; g(x) = cota del terreno.
  const RIO = { n: 0.035, nLl: 0.06, S: 0.0005, medio: 35, talud: 2, banca: 6, xMin: -260, xMax: 260, dx: 0.5 };
  RIO.borde = RIO.medio + RIO.talud * RIO.banca; // 47 m
  function terreno(x) {
    const a = Math.abs(x);
    if (a <= RIO.medio) return 0;
    if (a <= RIO.borde) return (a - RIO.medio) / RIO.talud;
    const ll = RIO.banca + 0.012 * (a - RIO.borde);
    if (x > 0 && a > 200) return RIO.banca + 0.012 * (200 - RIO.borde) + (a - 200) * 0.11; // loma (zona alta)
    return ll;
  }
  const MUESTRAS = (() => { const xs = []; for (let x = RIO.xMin; x <= RIO.xMax + 1e-9; x += RIO.dx) xs.push([x, terreno(x)]); return xs; })();
  const MUESTRAS_2M = MUESTRAS.filter((_, i) => i % 4 === 0); // para dibujar (cada 2 m)
  const MUESTRAS_1M = MUESTRAS.filter((_, i) => i % 2 === 0); // lámina de agua (cada 1 m)
  /** Caudal (m³/s) para un nivel h (m sobre el fondo): Manning por subsecciones (llanura izq., cauce, llanura der.). */
  function caudal(h) {
    const sub = [{ A: 0, P: 0, n: RIO.nLl }, { A: 0, P: 0, n: RIO.n }, { A: 0, P: 0, n: RIO.nLl }];
    for (let i = 0; i < MUESTRAS.length - 1; i++) {
      const [x0, g0] = MUESTRAS[i], [x1, g1] = MUESTRAS[i + 1];
      const xm = (x0 + x1) / 2, k = xm < -RIO.borde ? 0 : xm > RIO.borde ? 2 : 1;
      const d0 = h - g0, d1 = h - g1;
      if (d0 <= 0 && d1 <= 0) continue;
      const frac = d0 > 0 && d1 > 0 ? 1 : Math.max(d0, d1) / (Math.abs(d0) + Math.abs(d1));
      sub[k].A += frac === 1 ? ((d0 + d1) / 2) * RIO.dx : 0.5 * Math.max(d0, d1) * RIO.dx * frac;
      sub[k].P += Math.hypot(RIO.dx, g1 - g0) * frac;
    }
    let Q = 0, A = 0, Pm = 0;
    for (const s of sub) {
      if (s.A <= 0 || s.P <= 0) continue;
      Q += (1 / s.n) * s.A * Math.pow(s.A / s.P, 2 / 3) * Math.sqrt(RIO.S);
      A += s.A; Pm += s.P;
    }
    return { Q, A, P: Pm };
  }
  /** Nivel h (m) para un caudal Q (m³/s), por bisección (Q(h) es creciente). */
  function nivel(Q) {
    let lo = 0, hi = 15.5;
    if (Q <= 0) return { h: 0, A: 0, V: 0, Q: 0, tope: false };
    if (caudal(hi).Q < Q) { const c = caudal(hi); return { h: hi, A: c.A, V: Q / c.A, Q: c.Q, tope: true }; }
    for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (caudal(mid).Q < Q) lo = mid; else hi = mid; }
    const c = caudal(lo);
    return { h: lo, A: c.A, V: Q / c.A, Q: c.Q, tope: false };
  }
  const BANCA_LLENA = caudal(RIO.banca).Q;

  const RHO = 1.1; // kg/m³ (Cartago ~917 m s. n. m.; valor redondeado)
  /** Presión dinámica q = ½ρv² en Pa; v en km/h. */
  const presion = (vkmh, rho = RHO) => 0.5 * rho * (vkmh / 3.6) ** 2;
  const BEAUFORT = [
    [1, 'Calma', 'El humo sube derecho.'], [6, 'Ventolina', 'El humo se inclina.'], [12, 'Brisa muy débil', 'Sientes el aire en la cara; se mueven las hojas.'],
    [20, 'Brisa débil', 'Hojas y ramitas en movimiento constante.'], [29, 'Brisa moderada', 'Se levanta polvo y papeles.'], [39, 'Brisa fresca', 'Se mecen los árboles pequeños.'],
    [50, 'Brisa fuerte', 'Se mueven ramas grandes; silban los cables.'], [62, 'Viento fuerte', 'Se mueven árboles enteros; cuesta caminar.'], [75, 'Temporal', 'Se rompen ramas.'],
    [89, 'Temporal fuerte', 'Daños leves en techos y tejas.'], [103, 'Temporal muy fuerte', 'Árboles arrancados; daños importantes.'], [118, 'Borrasca', 'Daños muy extensos.'], [Infinity, 'Huracán', 'Destrucción.'],
  ];
  /** Número de Beaufort (0-12) para v en km/h (límites superiores en km/h). */
  function beaufort(vkmh) { const i = BEAUFORT.findIndex(([lim]) => vkmh < lim); return { n: i, nombre: BEAUFORT[i][1], efecto: BEAUFORT[i][2] }; }

  /* ------------------------------------------------------------------ */
  /*  Datos en vivo (se leen al abrir y se revisan cada 2-3 s)            */
  /* ------------------------------------------------------------------ */
  function rioHoy() {
    try {
      if (typeof Datos === 'undefined') return null;
      const r = Datos.estado.rio; if (!r || !r.daily) return null;
      const d = r.daily, i = d.time.indexOf(Datos.hoyISO()); if (i < 0) return null;
      const fut = d.river_discharge.slice(i, i + 14).filter((v) => v != null);
      const pas = d.river_discharge.slice(Math.max(0, i - 30), i).filter((v) => v != null);
      if (d.river_discharge[i] == null) return null;
      return { hoy: d.river_discharge[i], max14: fut.length ? Math.max(...fut) : null, max30: pas.length ? Math.max(...pas) : null };
    } catch (e) { return null; }
  }
  function rafagas() {
    try {
      if (typeof Datos === 'undefined' || !Datos.estado.clima) return null;
      const c = Datos.estado.clima.Cartago; if (!c || !c.daily) return null;
      const i = c.daily.time.indexOf(Datos.hoyISO());
      const serie = c.daily.wind_gusts_10m_max || [];
      const prox = i >= 0 ? serie.slice(i, i + 7).filter((v) => v != null) : [];
      return { actual: c.current ? c.current.wind_gusts_10m : null, hoy: i >= 0 ? serie[i] : null, max7: prox.length ? Math.max(...prox) : null };
    } catch (e) { return null; }
  }
  function oni() { try { return typeof Datos !== 'undefined' && Datos.estado.oni ? Datos.oniActual() : null; } catch (e) { return null; } }

  /* ------------------------------------------------------------------ */
  /*  Fuentes: URL comprobadas (HTTP 200) el 19-dic-2026; recomendaciones */
  /*  resumidas con nuestras palabras a partir de esos documentos.        */
  /* ------------------------------------------------------------------ */
  const FU = {
    ungrdLl: { t: 'UNGRD, cartilla «Temporada de lluvias – En zonas de ladera conozco y reduzco los riesgos»', u: 'https://chia-cundinamarca.gov.co/GestiondelRiesgo/Cartilla%20temporada%20de%20lluvias.pdf' },
    ungrd22: { t: 'UNGRD, circular «Preparación y alistamiento ante la segunda temporada de lluvias de 2022» (1-sep-2022)', u: 'https://www.mintic.gov.co/portal/715/articles-239327_recurso_1.pdf' },
    corto: { t: 'Cortolima, cartilla «Amenaza por movimientos en masa» (2021)', u: 'https://binet.cortolima.gov.co/images/Gestion_riesgo_PMGRD/PMGRD_subir/costas_inundacion_2010-2011/cartillas/Cartilla%20Amenaza%20Movimientos%20Masa.pdf' },
    ifrc: { t: 'Cruz Roja internacional (IFRC), mensajes clave «Corrimientos de tierras y flujos de escombros»', u: 'https://www.ifrc.org/sites/default/files/2026-06/PAPE_2.0_ES_CORRIMIENTOS-DE-TIERRAS-Y-FLUJOS-DE-ESCOMBROS_Key_messages.pdf' },
    sgc: { t: 'Servicio Geológico Colombiano, «¿Por qué ocurren tantos movimientos en masa en el país…?» (11-jul-2023)', u: 'https://www2.sgc.gov.co/Noticias/Paginas/Por-que-ocurren-tantos-movimientos-en-masa-en-el-pais-y-que-podemos-hacer-al-respecto.aspx' },
    icbf: { t: 'ICBF, «Cartilla para la prevención de desastres» (2017)', u: 'https://www.icbf.gov.co/sites/default/files/procesos/pu1.p9.gth_cartilla_prevencion_desastres_v1.pdf' },
    idigerLl: { t: 'IDIGER – Alcaldía de Bogotá, recomendaciones en la segunda temporada de lluvias (14-oct-2025)', u: 'https://bogota.gov.co/mi-ciudad/ambiente/recomendaciones-durante-segunda-temporada-de-lluvias-en-bogota' },
    idigerV: { t: 'IDIGER – Alcaldía de Bogotá, «Recomendaciones ante fuertes vientos» (22-jul-2025)', u: 'https://bogota.gov.co/mi-ciudad/ambiente/recomendaciones-por-fuertes-vientos-o-vendavales-en-bogota-2025' },
    bogT: { t: 'Alcaldía de Bogotá, «Qué hacer en caso de tormentas eléctricas o vientos fuertes» (18-mar-2025)', u: 'https://bogota.gov.co/mi-ciudad/ambiente/que-hacer-en-caso-de-tormentas-electricas-o-vientos-fuertes-bogota' },
    ideam35: { t: 'IDEAM, Comunicado Especial N.º 35 «Primera temporada de lluvias» (10-abr-2024)', u: 'https://www.cra.gov.co/sites/default/files/2024-04/Comunicado%20Especial%20No.%2035%20-%20Primera%20temporada%20de%20lluvias%202024.pdf' },
  };
  const citaCon = (pre, ...ks) => `<span class="rg-cita">${pre} ${ks.map((k) => `<a href="${FU[k].u}" target="_blank" rel="noopener">${esc(FU[k].t)}</a>`).join(' · ')}</span>`;
  const cita = (...ks) => citaCon('Fuente:', ...ks);
  const pal = (p, def) => `<button type="button" class="rg-pal" aria-expanded="false" data-def="${esc(def)}">${esc(p)}</button>`;

  /* ------------------------------------------------------------------ */
  /*  Arnés de simulación: canvas nítido, ▶/⏸, bucle que se detiene solo   */
  /* ------------------------------------------------------------------ */
  function crearLienzo(caja, { proporcion, dibujar, alPausar }) {
    const cv = document.createElement('canvas');
    cv.className = 'rg-canvas';
    caja.appendChild(cv);
    const ctx = cv.getContext('2d');
    const est = { w: 0, h: 0, t: 0, jugando: !MENOS_MOV, raf: 0, ultimo: 0, vivo: true, visible: false };
    function medir() {
      const w = Math.max(240, caja.clientWidth || 0);
      const h = Math.round(clamp(proporcion(w) * w, 230, 540));
      const dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1);
      if (w === est.w && h === est.h) return;
      est.w = w; est.h = h;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cv.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pintar(0);
    }
    function pintar(dt) { if (est.w) dibujar(ctx, est.w, est.h, dt, est.t); }
    /*
     * Bucle de animación: solo corre si el lienzo se ve en pantalla (IntersectionObserver),
     * la pestaña del navegador está visible y la simulación está en ▶. Si no, NO se pide
     * otro cuadro: la app no gasta CPU en simulaciones ocultas.
     */
    const debeCorrer = () => est.vivo && est.visible && est.jugando && !document.hidden && cv.isConnected;
    function cuadro(ts) {
      est.raf = 0;
      if (!cv.isConnected) { est.vivo = false; return; }
      if (!debeCorrer()) return;
      const dt = Math.min(0.05, est.ultimo ? (ts - est.ultimo) / 1000 : 0); est.ultimo = ts;
      est.t += dt;
      pintar(dt);
      est.raf = requestAnimationFrame(cuadro);
    }
    function arrancar() { if (!est.raf && debeCorrer()) { est.ultimo = 0; est.raf = requestAnimationFrame(cuadro); } }
    const io = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((ents) => { est.visible = ents.some((e) => e.isIntersecting); if (est.visible) { medir(); arrancar(); } })
      : null;
    if (io) io.observe(cv); else est.visible = true;
    const alCambiarVisibilidad = () => arrancar();
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    // medir() en el cuadro siguiente: cambiar el alto del canvas dentro del callback provocaría el aviso «ResizeObserver loop».
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => requestAnimationFrame(medir)) : null;
    if (ro) ro.observe(caja); else window.addEventListener('resize', medir);
    requestAnimationFrame(() => { medir(); arrancar(); });
    return {
      cv, est,
      redibujar: () => pintar(0),
      alternar(boton) {
        est.jugando = !est.jugando;
        if (boton) { boton.textContent = est.jugando ? '⏸ Pausa' : '▶ Animar'; boton.setAttribute('aria-pressed', String(est.jugando)); }
        if (alPausar) alPausar(est.jugando);
        arrancar();
      },
      destruir() {
        est.vivo = false; cancelAnimationFrame(est.raf); est.raf = 0;
        if (ro) ro.disconnect(); else window.removeEventListener('resize', medir);
        if (io) io.disconnect();
        document.removeEventListener('visibilitychange', alCambiarVisibilidad);
      },
    };
  }

  /** Rótulo con fondo que no se monta sobre otros (prueba arriba/abajo hasta encontrar espacio). */
  function rotulo(ctx, w, h, puestos, txt, x, y, { color = P.texto, fondo = 'rgba(8,25,41,0.78)', borde = 'rgba(118,237,219,0.35)', alinear = 'center', tam = 12 } = {}) {
    ctx.font = `600 ${tam}px Inter, system-ui, sans-serif`;
    const tw = ctx.measureText(txt).width, pw = tw + 12, ph = tam + 8;
    let x0 = alinear === 'center' ? x - pw / 2 : alinear === 'right' ? x - pw : x;
    x0 = clamp(x0, 4, w - pw - 4);
    let y0 = clamp(y - ph / 2, 4, h - ph - 4);
    const choca = (yy) => puestos.some((r) => x0 < r.x + r.w + 3 && x0 + pw + 3 > r.x && yy < r.y + r.h + 3 && yy + ph + 3 > r.y);
    for (let k = 1; choca(y0) && k < 14; k++) {
      const alt = clamp(y - ph / 2 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * (ph + 3), 4, h - ph - 4);
      if (!choca(alt)) { y0 = alt; break; }
    }
    puestos.push({ x: x0, y: y0, w: pw, h: ph });
    ctx.fillStyle = fondo; ctx.strokeStyle = borde; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, pw, ph, 6) : ctx.rect(x0, y0, pw, ph); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, x0 + 6, y0 + ph / 2 + 0.5);
  }
  const tamFuente = (w) => Math.round(clamp(w / 62, 10.5, 13));

  const CACHE_FONDO = new Map();
  /** Fondos estáticos dibujados una sola vez en un lienzo fuera de pantalla y copiados con drawImage. */
  function fondo(ctx, w, h, clave, pintar) {
    const k = `${clave}|${w}|${h}`;
    let c = CACHE_FONDO.get(k);
    if (!c) {
      if (CACHE_FONDO.size > 24) CACHE_FONDO.clear();
      const dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1);
      c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      const cx = c.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0); pintar(cx, w, h);
      CACHE_FONDO.set(k, c);
    }
    ctx.drawImage(c, 0, 0, w, h);
  }
  function cielo(ctx, w, h, oscuro = 0) { fondo(ctx, w, h, `cielo${oscuro > 0.5 ? 1 : 0}`, (cx) => cieloDirecto(cx, w, h, oscuro)); }
  function cieloDirecto(ctx, w, h, oscuro = 0) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, oscuro > 0.5 ? '#050f1a' : P.noche);
    g.addColorStop(0.65, oscuro > 0.5 ? '#0b2035' : P.noche2);
    g.addColorStop(1, '#16395a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  function nubes(ctx, w, t, densidad) {
    for (let i = 0; i < 6; i++) {
      const x = ((i * 0.19 + t * 0.008 * (1 + (i % 3))) % 1.25 - 0.12) * w, y = 18 + (i % 3) * 14, r = 40 + (i % 4) * 16;
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, `rgba(148,163,184,${0.20 + 0.35 * densidad})`); g.addColorStop(1, 'rgba(148,163,184,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  function arbol(ctx, x, y, alto, inclina = 0, raiz = 0, colorHoja = '#2f9e6b') {
    ctx.save(); ctx.translate(x, y);
    if (raiz > 0) {
      ctx.strokeStyle = 'rgba(214,170,120,0.75)'; ctx.lineWidth = 1.3;
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(k * alto * 0.12, raiz * 0.5, k * alto * 0.2, raiz * (0.7 + 0.3 * (1 - Math.abs(k) / 2))); ctx.stroke(); }
    }
    ctx.rotate(inclina);
    ctx.strokeStyle = '#7c5a3a'; ctx.lineWidth = Math.max(2, alto * 0.09); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -alto * 0.55); ctx.stroke();
    const cy = -alto * 0.72, r = alto * 0.34;
    const g = ctx.createRadialGradient(-r * 0.3, cy - r * 0.35, r * 0.1, 0, cy, r * 1.25);
    g.addColorStop(0, '#7ee0a8'); g.addColorStop(0.5, colorHoja); g.addColorStop(1, '#14553a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, cy, r, 0, Math.PI * 2); ctx.arc(-r * 0.7, cy + r * 0.25, r * 0.7, 0, Math.PI * 2); ctx.arc(r * 0.7, cy + r * 0.25, r * 0.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function casa(ctx, x, yBase, ancho, { techo = '#b45309', pared = '#e7d9c4', sinTecho = false, dxTecho = 0, dyTecho = 0, giroTecho = 0 } = {}) {
    const alto = ancho * 0.62;
    const g = ctx.createLinearGradient(x, yBase - alto, x + ancho, yBase);
    g.addColorStop(0, pared); g.addColorStop(1, '#b8a68c');
    ctx.fillStyle = g; ctx.fillRect(x, yBase - alto, ancho, alto);
    ctx.fillStyle = '#3b2f25'; ctx.fillRect(x + ancho * 0.42, yBase - alto * 0.62, ancho * 0.18, alto * 0.62);
    ctx.fillStyle = '#9fd8ff'; ctx.fillRect(x + ancho * 0.1, yBase - alto * 0.7, ancho * 0.2, alto * 0.26); ctx.fillRect(x + ancho * 0.7, yBase - alto * 0.7, ancho * 0.2, alto * 0.26);
    if (sinTecho) {
      ctx.strokeStyle = '#d6a26a'; ctx.lineWidth = 2.5;
      for (let k = 0; k <= 4; k++) { ctx.beginPath(); ctx.moveTo(x - 2 + k * (ancho + 4) / 4, yBase - alto); ctx.lineTo(x + ancho / 2, yBase - alto - ancho * 0.34); ctx.stroke(); }
      return;
    }
    ctx.save(); ctx.translate(x + ancho / 2 + dxTecho, yBase - alto + dyTecho); ctx.rotate(giroTecho);
    const gt = ctx.createLinearGradient(0, -ancho * 0.36, 0, 0);
    gt.addColorStop(0, techo); gt.addColorStop(1, '#5b2a0a');
    ctx.fillStyle = gt; ctx.beginPath(); ctx.moveTo(-ancho / 2 - ancho * 0.08, 0); ctx.lineTo(0, -ancho * 0.36); ctx.lineTo(ancho / 2 + ancho * 0.08, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /*  SIMULACIÓN 1 · Deslizamiento (talud infinito)                       */
  /* ------------------------------------------------------------------ */
  function simDeslizamiento(raiz) {
    const S = { beta: 30, lluvia: 35, m: 0.1, c: 5, veg: 50, p: 0, falla: false, gotas: [], infil: [], rocas: [], polvo: [] };
    raiz.innerHTML = `
      <div class="rg-sim">
        <div class="rg-lienzo-caja">
          <div class="rg-lienzo" data-l></div>
          <div class="rg-barra">
            <button type="button" class="rg-btn" data-play aria-pressed="${!MENOS_MOV}">${MENOS_MOV ? '▶ Animar' : '⏸ Pausa'}</button>
            <button type="button" class="rg-btn rg-sec" data-reset>↺ Reiniciar talud</button>
            <span class="rg-etq rg-sim-etq">Simulación educativa · parámetros ilustrativos</span>
          </div>
        </div>
        <div class="rg-panel">
          <div class="rg-fs" data-fs aria-live="polite"><span>Factor de seguridad</span><b data-fsv>—</b><em data-fse>—</em><div class="rg-medidor"><i data-fsb></i><s style="left:${(1 / 2.5) * 100}%"></s></div></div>
          ${deslizador('beta', 'Pendiente β', 10, 50, 1, S.beta, '°')}
          ${deslizador('lluvia', 'Lluvia', 0, 80, 1, S.lluvia, ' mm/h')}
          ${deslizador('m', 'Agua en el suelo m', 0, 1, 0.01, S.m, '')}
          ${deslizador('c', 'Cohesión del suelo c\'', 0, 15, 0.5, S.c, ' kPa')}
          ${deslizador('veg', 'Vegetación (raíces)', 0, 100, 1, S.veg, ' %')}
          <div class="rg-lect" data-lect aria-live="polite"></div>
        </div>
      </div>`;
    const q = (s) => raiz.querySelector(s);
    const ent = {};
    raiz.querySelectorAll('input[type=range]').forEach((i) => { ent[i.name] = i; i.addEventListener('input', () => { S[i.name] = +i.value; actualizar(); lz.redibujar(); }); });
    function calc() { return fs({ beta: S.beta, m: S.m, c: S.c, cr: (TALUD.crMax * S.veg) / 100 }); }
    function actualizar() {
      const r = calc();
      if (r.fs < 1) S.falla = true;
      ent.m.value = S.m; q('[data-o=m]').textContent = `${fmt(S.m * 100, 0)} %`;
      for (const k of ['beta', 'lluvia', 'c', 'veg']) q(`[data-o=${k}]`).textContent = `${fmt(S[k], k === 'c' ? 1 : 0)}${ent[k].dataset.u}`;
      const col = r.fs < 1 ? P.rojo : r.fs < 1.3 ? P.ambar : P.verde;
      q('[data-fsv]').textContent = fmt(r.fs, 2); q('[data-fsv]').style.color = col;
      q('[data-fse]').textContent = r.fs < 1 ? (S.p > 0.02 ? 'La ladera se desliza' : 'Falla: se va a deslizar') : r.fs < 1.3 ? 'Al límite: vigila las señales' : 'Estable';
      q('[data-fsb]').style.width = `${clamp(r.fs / 2.5, 0, 1) * 100}%`; q('[data-fsb]').style.background = col;
      const cr = (TALUD.crMax * S.veg) / 100;
      ponerHTML(q('[data-lect]'), `
        <div><span>Fuerza que sostiene</span><b>${fmt(r.resiste, 1)} kPa</b></div>
        <div><span>Fuerza que empuja</span><b>${fmt(r.actua, 1)} kPa</b></div>
        <div><span>Cohesión total c' + raíces</span><b>${fmt(S.c + cr, 1)} kPa</b></div>
        <div><span>Profundidad del plano</span><b>${fmt(TALUD.z, 0)} m</b></div>`);
      if (S.falla && !lz.est.jugando) lz.redibujar();
    }
    const lz = crearLienzo(q('[data-l]'), { proporcion: (w) => (w < 600 ? 0.8 : 0.56), dibujar });
    q('[data-play]').addEventListener('click', (e) => lz.alternar(e.currentTarget));
    q('[data-reset]').addEventListener('click', () => { Object.assign(S, { m: 0.1, p: 0, falla: false, rocas: [], polvo: [] }); actualizar(); lz.redibujar(); });

    function dibujar(ctx, w, h, dt, t) {
      // Dinámica del agua en el suelo: la lluvia infiltra y la ladera drena despacio.
      if (dt > 0) {
        const antes = S.m;
        S.m = clamp(S.m + dt * (0.05 * (S.lluvia / 50) * (1 - S.m) - 0.006 * S.m * (1 + S.veg / 100)), 0, 1);
        if (Math.abs(S.m - antes) > 1e-4 && Math.round(S.m * 100) !== Math.round(antes * 100)) actualizar();
        if (S.falla) { const p0 = S.p; S.p = clamp(S.p + dt * 0.22, 0, 1); if (p0 <= 0.02 && S.p > 0.02) actualizar(); }
      }
      const b = rad(S.beta), tb = Math.tan(b);
      const L0 = w * (w < 600 ? 0.6 : 0.5), maxH = h * 0.46;
      let L = L0, H = L0 * tb; if (H > maxH) { H = maxH; L = H / tb; }
      const xMid = w * 0.54, xA = xMid - L / 2, xB = xMid + L / 2, yTop = h * 0.30, yBot = yTop + H;
      const yS = (x) => (x < xA ? yTop : x < xB ? yTop + (x - xA) * tb : yBot);
      const zpx = clamp(h * 0.085, 18, 44), pxm = zpx / TALUD.z;
      const lluviaVis = S.lluvia / 80;
      cielo(ctx, w, h, lluviaVis);
      nubes(ctx, w, t, lluviaVis);
      // Estratos (profundidad vertical bajo la superficie).
      const capa = (d1, d2, c1, c2) => {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) ctx.lineTo(x, yS(x) + d1);
        for (let x = w; x >= 0; x -= 4) ctx.lineTo(x, d2 === Infinity ? h : yS(x) + d2);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, yTop, 0, h); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fill();
      };
      capa(0, zpx * 1.25, '#8a5a3c', '#5e3b26');           // suelo residual
      capa(zpx * 1.25, zpx * 2.5, '#a87d4a', '#7a5a34');   // saprolito (roca meteorizada)
      capa(zpx * 2.5, Infinity, '#5b6b7d', '#334155');     // roca
      // Textura de la roca.
      ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
      for (let x = 10; x < w; x += 26) { const y = yS(x) + zpx * 2.5 + 10 + ((x * 7) % 23); if (y < h - 4) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 12, y + 6); ctx.stroke(); } }
      // Agua en el suelo (nivel freático): sube con m.
      const yW = (x) => yS(x) + zpx * (1 - S.m) + Math.sin(x * 0.04 + t * 1.4) * 1.2;
      // Zona saturada: del nivel freático hasta la base del suelo residual (se desvanece en el saprolito).
      ctx.beginPath(); for (let x = 0; x <= w; x += 4) ctx.lineTo(x, yW(x));
      for (let x = w; x >= 0; x -= 4) ctx.lineTo(x, yS(x) + zpx * 1.25); ctx.closePath();
      ctx.fillStyle = `rgba(118,237,219,${0.10 + 0.14 * S.m})`; ctx.fill();
      ctx.beginPath(); for (let x = 0; x <= w; x += 4) ctx.lineTo(x, yS(x) + zpx * 1.25);
      for (let x = w; x >= 0; x -= 4) ctx.lineTo(x, yS(x) + zpx * 1.9); ctx.closePath();
      ctx.fillStyle = 'rgba(118,237,219,0.10)'; ctx.fill();
      ctx.strokeStyle = 'rgba(118,237,219,0.9)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.4;
      ctx.beginPath(); for (let x = 0; x <= w; x += 4) ctx.lineTo(x, yW(x)); ctx.stroke(); ctx.setLineDash([]);
      // Bloque que puede deslizarse y su plano de falla.
      const x1 = xA + L * 0.14, x2 = xB - L * 0.06;
      const r = calc();
      ctx.strokeStyle = r.fs < 1 ? 'rgba(248,113,113,0.95)' : 'rgba(255,202,128,0.8)'; ctx.lineWidth = 1.6; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(x1, yS(x1)); ctx.lineTo(x1 + zpx * 0.35, yS(x1) + zpx); ctx.lineTo(xB + zpx * 0.4, yS(xB) + zpx); ctx.stroke(); ctx.setLineDash([]);
      const e = suave(S.p);
      const recorrido = ((xB - x2) + 0.45 * (x2 - x1)) / Math.cos(b);
      const s = e * recorrido, dxs = s * Math.cos(b), dys = s * Math.sin(b);
      const mover = (x, y, arriba) => {
        let X = x + dxs, Y = y + dys;
        if (X > xB) {
          const d = X - xB; X = xB + d * 0.72;
          const fondo = yBot + zpx * Math.max(0, 1 - d / (2 * zpx));
          Y = arriba ? Math.min(Y, fondo - zpx * 0.85) : fondo;
          if (arriba) Y = fondo - zpx * 0.85;
        }
        return [X, Y];
      };
      const sup = [], inf = [];
      for (let x = x1; x <= x2; x += 4) sup.push([x, yS(x)]);
      sup.push([x2, yS(x2)]);
      for (let x = x2 + zpx * 0.35; x >= x1 + zpx * 0.35; x -= 4) inf.push([x, yS(x - zpx * 0.35) + zpx]);
      if (S.p > 0) {
        // Hueco que deja la masa (escarpe): se pinta con cielo y se marca la cicatriz.
        ctx.save(); ctx.beginPath(); sup.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); inf.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.closePath(); ctx.clip();
        cielo(ctx, w, h, lluviaVis); ctx.restore();
        ctx.strokeStyle = '#3b2416'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x1, yS(x1)); ctx.lineTo(x1 + zpx * 0.35, yS(x1) + zpx); ctx.lineTo(x2 + zpx * 0.35, yS(x2) + zpx); ctx.stroke();
      }
      // Masa de suelo (con la grieta de tracción que se abre cuando FS se acerca a 1).
      const poli = [...sup.map(([x, y]) => mover(x, y, true)), ...inf.map(([x, y]) => mover(x, y, false))];
      ctx.beginPath(); poli.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
      const gm = ctx.createLinearGradient(0, yTop, 0, yBot + zpx); gm.addColorStop(0, S.p > 0 ? '#b07a4e' : '#9a6744'); gm.addColorStop(1, '#5e3b26');
      ctx.fillStyle = gm; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.fillStyle = `rgba(56,189,248,${0.06 + 0.14 * S.m})`; ctx.fillRect(0, 0, w, h);
      if (S.p > 0) { ctx.fillStyle = 'rgba(40,22,10,0.55)'; for (let k = 0; k < 40; k++) { const [px, py] = poli[(k * 7) % poli.length]; ctx.beginPath(); ctx.arc(px + ((k * 13) % 9) - 4, py + ((k * 5) % 7) - 2, 1.5 + (k % 3), 0, Math.PI * 2); ctx.fill(); } }
      ctx.restore();
      ctx.strokeStyle = S.p > 0 ? '#2a170c' : 'rgba(0,0,0,0.35)'; ctx.lineWidth = S.p > 0 ? 2 : 1; ctx.stroke();
      const grieta = S.p > 0 ? 0 : clamp((1.15 - r.fs) / 0.15, 0, 1); // la grieta de tracción se abre al acercarse a FS = 1
      if (grieta > 0) {
        ctx.strokeStyle = '#1a0f08'; ctx.lineWidth = 1 + grieta * 3;
        ctx.beginPath(); ctx.moveTo(x1, yS(x1)); ctx.lineTo(x1 + zpx * 0.15, yS(x1) + zpx * 0.35 * (0.4 + grieta)); ctx.stroke();
      }
      // Pasto en la superficie.
      ctx.strokeStyle = '#3f8f4f'; ctx.lineWidth = 2.2;
      ctx.beginPath(); for (let x = 0; x <= w; x += 4) { if (S.p > 0 && x > x1 && x < x2) { ctx.stroke(); ctx.beginPath(); continue; } ctx.lineTo(x, yS(x)); } ctx.stroke();
      // Vía en la parte baja.
      ctx.fillStyle = '#2b3440'; ctx.fillRect(xB + 6, yBot - 1, w - xB, 7);
      ctx.strokeStyle = P.oro; ctx.setLineDash([10, 8]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(xB + 10, yBot + 2.5); ctx.lineTo(w, yBot + 2.5); ctx.stroke(); ctx.setLineDash([]);
      // Casa en lo alto, cerca del borde.
      const anchoCasa = clamp(w * 0.07, 34, 70);
      casa(ctx, Math.max(8, xA - anchoCasa - L * 0.04), yTop, anchoCasa);
      // Árboles con raíces (más vegetación = más árboles y raíces más hondas).
      const nArb = Math.round((S.veg / 100) * 7), alto = clamp(h * 0.13, 28, 64);
      for (let k = 0; k < nArb; k++) {
        const f = 0.08 + (k / 7) * 0.86, x = xA + L * f;
        const enBloque = x > x1 && x < x2;
        const [X, Y] = enBloque ? mover(x, yS(x), true) : [x, yS(x)];
        arbol(ctx, X, Y, alto, enBloque ? e * 0.55 : 0, zpx * 1.1 * (S.veg / 100));
      }
      // Lluvia → gotas que caen e infiltran.
      if (dt > 0) {
        const nuevas = Math.round(S.lluvia * dt * 6 * (w / 800) * PART);
        for (let k = 0; k < nuevas; k++) S.gotas.push({ x: Math.random() * (w + 60) - 30, y: -10, v: 380 + Math.random() * 160 });
        for (const g of S.gotas) { g.y += g.v * dt; g.x += g.v * dt * 0.12; if (g.y >= yS(g.x)) { g.fin = true; if (Math.random() < 0.35 && S.infil.length < 220 * PART) S.infil.push({ x: g.x, y: yS(g.x), v: 10 + Math.random() * 14 }); } }
        S.gotas = S.gotas.filter((g) => !g.fin && g.x < w + 30);
        for (const p of S.infil) { p.y += p.v * dt; if (p.y > yW(p.x) + 2) p.fin = true; }
        S.infil = S.infil.filter((p) => !p.fin);
        if (S.p > 0 && S.p < 0.98 && S.rocas.length < 40) {
          const [fx, fy] = mover(x2, yS(x2), true);
          if (Math.random() < 0.5) S.rocas.push({ x: fx, y: fy - 4, vx: 30 + Math.random() * 70, vy: -40 * Math.random(), r: 1.5 + Math.random() * 3.5 });
          if (Math.random() < 0.6) S.polvo.push({ x: fx, y: fy, r: 4, a: 0.5 });
        }
        for (const ro of S.rocas) { ro.vy += 300 * dt; ro.x += ro.vx * dt; ro.y += ro.vy * dt; const piso = yS(ro.x) - ro.r; if (ro.y > piso) { ro.y = piso; ro.vy *= -0.3; ro.vx *= 0.82; } }
        for (const pv of S.polvo) { pv.r += 22 * dt; pv.a -= 0.35 * dt; pv.y -= 6 * dt; }
        S.polvo = S.polvo.filter((p) => p.a > 0);
      }
      ctx.strokeStyle = 'rgba(186,230,253,0.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); for (const g of S.gotas) { ctx.moveTo(g.x, g.y); ctx.lineTo(g.x - 1.5, g.y - 9); } ctx.stroke();
      ctx.fillStyle = 'rgba(118,237,219,0.85)'; for (const p of S.infil) { ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2); ctx.fill(); }
      for (const pv of S.polvo) { ctx.fillStyle = `rgba(180,140,100,${pv.a * 0.5})`; ctx.beginPath(); ctx.arc(pv.x, pv.y, pv.r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#6b4a33'; for (const ro of S.rocas) { ctx.beginPath(); ctx.arc(ro.x, ro.y, ro.r, 0, Math.PI * 2); ctx.fill(); }
      // Rótulos sin choques.
      const tam = tamFuente(w), puestos = [];
      rotulo(ctx, w, h, puestos, `β = ${fmt(S.beta, 0)}°`, xA + L * 0.5 - 30, yS(xA + L * 0.5) - 26, { color: P.oro, tam });
      rotulo(ctx, w, h, puestos, 'Plano de falla (3 m)', clamp(xB - L * 0.05, 90, w - 90), yS(xB) + zpx + 16, { color: r.fs < 1 ? P.rojo : P.oro, tam });
      rotulo(ctx, w, h, puestos, `Agua en el suelo ${fmt(S.m * 100, 0)} %`, w * 0.16, yTop + zpx * (1 - S.m) + 4, { color: P.agua, tam });
      rotulo(ctx, w, h, puestos, 'Roca firme', w * 0.14, Math.min(h - 14, yTop + zpx * 3.4), { tam });
      rotulo(ctx, w, h, puestos, 'Vía', clamp(xB + (w - xB) / 2, 30, w - 30), yBot + 22, { tam });
      if (grieta > 0.15) rotulo(ctx, w, h, puestos, '¡Grieta!', x1, yS(x1) - 20, { color: P.rojo, tam });
      rotulo(ctx, w, h, puestos, 'Esquema, no a escala', w - 8, h - 14, { alinear: 'right', tam: tam - 1, color: P.suave });
    }
    actualizar();
    return () => lz.destruir();
  }

  function deslizador(nombre, etq, min, max, paso, val, u) {
    const id = `rg-${nombre}-${++uid}`;
    return `<label class="rg-desl" for="${id}"><span>${esc(etq)} <output data-o="${nombre}">${val}${u}</output></span>
      <input id="${id}" type="range" name="${nombre}" min="${min}" max="${max}" step="${paso}" value="${val}" data-u="${esc(u)}"></label>`;
  }

  /* ------------------------------------------------------------------ */
  /*  SIMULACIÓN 2 · Inundación (sección transversal + Manning)           */
  /* ------------------------------------------------------------------ */
  function simInundacion(raiz) {
    const S = { Q: 300, onda: null, part: [], troncos: [], gotas: [] };
    const CASAS = [{ x: -175, n: 'Casa A' }, { x: -105, n: 'Casa B' }, { x: 72, n: 'Escuela' }, { x: 125, n: 'Casa C' }, { x: 182, n: 'Casa D' }];
    raiz.innerHTML = `
      <div class="rg-sim">
        <div class="rg-lienzo-caja">
          <div class="rg-lienzo" data-l></div>
          <div class="rg-barra">
            <button type="button" class="rg-btn" data-play aria-pressed="${!MENOS_MOV}">${MENOS_MOV ? '▶ Animar' : '⏸ Pausa'}</button>
            <button type="button" class="rg-btn rg-sec" data-creciente>🌊 Simular creciente</button>
            <span class="rg-etq rg-sim-etq">Nivel: simulación educativa (no medido)</span>
          </div>
        </div>
        <div class="rg-panel">
          <div class="rg-fs" aria-live="polite"><span>Nivel del río</span><b data-hv>—</b><em data-he>—</em><div class="rg-medidor"><i data-hb></i><s style="left:${(RIO.banca / 15.5) * 100}%"></s></div></div>
          ${deslizador('Q', 'Caudal Q', 0, 3000, 10, S.Q, ' m³/s')}
          <div class="rg-vivo" data-vivo></div>
          <div class="rg-lect" data-lect aria-live="polite"></div>
        </div>
      </div>`;
    const q = (s) => raiz.querySelector(s);
    const inp = q('input[name=Q]');
    inp.addEventListener('input', () => { S.Q = +inp.value; S.onda = null; actualizar(); lz.redibujar(); });
    let cache = nivel(S.Q);
    function actualizar() {
      cache = nivel(S.Q);
      inp.value = S.Q;
      q('[data-o=Q]').textContent = `${fmt(S.Q, 0)} m³/s`;
      const des = cache.h > RIO.banca;
      const moj = CASAS.filter((c) => cache.h - terreno(c.x) > 0.05).length;
      q('[data-hv]').textContent = `${fmt(cache.h, 2)} m`; q('[data-hv]').style.color = des ? (moj ? P.rojo : P.ambar) : P.agua;
      q('[data-he]').textContent = cache.tope ? 'Fuera del rango del esquema' : des ? (moj ? `Desborde: ${moj} de ${CASAS.length} edificaciones con agua` : 'Desborde: el agua sale a la llanura') : 'El agua va dentro del cauce';
      q('[data-hb]').style.width = `${clamp(cache.h / 15.5, 0, 1) * 100}%`; q('[data-hb]').style.background = des ? (moj ? P.rojo : P.ambar) : P.agua;
      ponerHTML(q('[data-lect]'), `
        <div><span>Velocidad media V = Q/A</span><b>${fmt(cache.V, 2)} m/s</b></div>
        <div><span>Área mojada A</span><b>${fmt(cache.A, 0)} m²</b></div>
        <div><span>Banca llena (esquema)</span><b>${fmt(BANCA_LLENA, 0)} m³/s</b></div>
        <div><span>Edificaciones con agua</span><b>${moj} / ${CASAS.length}</b></div>`);
    }
    function pintarVivo() {
      const r = rioHoy(), caja = q('[data-vivo]');
      if (!caja) return;
      const firma = r ? `${r.hoy}|${r.max14}` : 'nada';
      if (caja.dataset.firma === firma) return; caja.dataset.firma = firma;
      caja.innerHTML = r
        ? `<p><span class="rg-etq rg-mod">Modelo GloFAS</span> Caudal del río en la celda más cercana a Cartago: <b>hoy ${fmt(r.hoy, 0)} m³/s</b>${r.max14 != null ? (r.max14 > r.hoy + 0.5 ? ` · máximo pronosticado (14 días) ${fmt(r.max14, 0)} m³/s` : ' · en los próximos 14 días no se pronostica un caudal mayor') : ''}${r.max30 != null ? ` · máximo de los últimos 30 días ${fmt(r.max30, 0)} m³/s` : ''}.</p>
           <div class="rg-botones"><button type="button" class="rg-btn" data-usar="hoy">Usar el caudal de hoy</button>${r.max14 != null && r.max14 > r.hoy + 0.5 ? '<button type="button" class="rg-btn rg-sec" data-usar="max">Usar el máximo pronosticado</button>' : ''}${r.max30 != null ? '<button type="button" class="rg-btn rg-sec" data-usar="max30">Usar el máximo de 30 días</button>' : ''}</div>
           <p class="rg-nota">El caudal es dato del modelo; el cauce del dibujo es ilustrativo, así que el nivel es una simulación y no la altura real del río.</p>`
        : '<p><span class="rg-etq rg-sin">Sin conexión</span> El caudal en vivo (GloFAS) no está disponible ahora. Usa el deslizador.</p>';
      caja.querySelectorAll('[data-usar]').forEach((bt) => bt.addEventListener('click', () => { S.Q = Math.round({ hoy: r.hoy, max: r.max14, max30: r.max30 }[bt.dataset.usar]); S.onda = null; actualizar(); lz.redibujar(); }));
    }
    q('[data-creciente]').addEventListener('click', () => { S.onda = { t: 0, base: S.Q }; if (!lz.est.jugando) lz.alternar(q('[data-play]')); });
    const lz = crearLienzo(q('[data-l]'), { proporcion: (w) => (w < 600 ? 0.78 : 0.52), dibujar });
    q('[data-play]').addEventListener('click', (e) => lz.alternar(e.currentTarget));
    let reloj = 0;

    function dibujar(ctx, w, h, dt, t) {
      reloj += dt; if (reloj > 2) { reloj = 0; pintarVivo(); }
      if (S.onda && dt > 0) {
        // Hidrograma de creciente: sube en ~7 s, pico de 2 400 m³/s y baja en ~13 s.
        S.onda.t += dt; const u = S.onda.t, pico = 2400;
        const f = u < 7 ? suave(u / 7) : u < 20 ? 1 - suave((u - 7) / 13) : 0;
        S.Q = Math.round(S.onda.base + (pico - S.onda.base) * f);
        if (u >= 20) { S.Q = S.onda.base; S.onda = null; }
        cache = nivel(S.Q); // el nivel del dibujo sigue la creciente en cada cuadro
        S.reloj = (S.reloj || 0) + dt;
        if (S.reloj > 0.1 || !S.onda) { S.reloj = 0; actualizar(); } // panel a 10 Hz: no se maqueta en cada cuadro
      }
      const hN = cache.h;
      const X = (x) => w * 0.03 + ((x - RIO.xMin) / (RIO.xMax - RIO.xMin)) * w * 0.94;
      const zMin = -1.5, zMax = 16.5, Y = (z) => h * 0.94 - ((z - zMin) / (zMax - zMin)) * h * 0.80;
      const lluvia = S.Q > 1200 || S.onda ? 1 : 0;
      fondo(ctx, w, h, `rio${lluvia}`, (cx) => {
        cieloDirecto(cx, w, h, lluvia ? 0.8 : 0);
        // Montañas lejanas (cordillera).
        cx.fillStyle = 'rgba(30,58,90,0.8)';
        cx.beginPath(); cx.moveTo(0, Y(12)); for (let x = 0; x <= w; x += 20) cx.lineTo(x, Y(12.5 + 2.5 * Math.sin(x * 0.012) + 1.2 * Math.sin(x * 0.031))); cx.lineTo(w, h); cx.lineTo(0, h); cx.fill();
      });
      nubes(ctx, w, t, lluvia ? 0.8 : 0.1);
      // Agua: rectángulo bajo el nivel; el terreno lo tapa donde está más alto.
      const yA = Y(hN);
      const turb = clamp(S.Q / 2000, 0, 1);
      const gw = ctx.createLinearGradient(0, yA, 0, Y(0));
      gw.addColorStop(0, `rgba(${Math.round(118 + 60 * turb)},${Math.round(237 - 80 * turb)},${Math.round(219 - 120 * turb)},0.9)`);
      gw.addColorStop(1, `rgba(${Math.round(8 + 60 * turb)},${Math.round(60 - 10 * turb)},${Math.round(90 - 40 * turb)},0.95)`);
      if (hN > 0.02) {
        ctx.fillStyle = gw;
        ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 3) ctx.lineTo(x, yA + Math.sin(x * 0.05 + t * 3) * (1 + turb * 2));
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      }
      // Partículas en suspensión: el agua viaja hacia ti (sección transversal).
      if (dt > 0 && hN > 0.1) {
        while (S.part.length < 90 * PART) S.part.push({ x: RIO.xMin + Math.random() * (RIO.xMax - RIO.xMin), z: Math.random(), f: Math.random() * 6 });
        for (const p of S.part) p.f += dt * (1 + cache.V);
      }
      for (const p of S.part) {
        const g = terreno(p.x); if (g >= hN) continue;
        const z = g + p.z * (hN - g), px = X(p.x) + Math.sin(p.f) * 3, py = Y(z);
        const a = 0.25 + 0.35 * Math.abs(Math.sin(p.f * 0.7));
        ctx.fillStyle = turb > 0.4 ? `rgba(214,170,120,${a})` : `rgba(230,255,250,${a})`;
        ctx.beginPath(); ctx.arc(px, py, 1.2 + turb, 0, Math.PI * 2); ctx.fill();
      }
      // Terreno (suelo con pasto) encima del agua.
      ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, Y(terreno(RIO.xMin)));
      for (const [x, g] of MUESTRAS_2M) ctx.lineTo(X(x), Y(g));
      ctx.lineTo(w, Y(terreno(RIO.xMax))); ctx.lineTo(w, h); ctx.closePath();
      const gs = ctx.createLinearGradient(0, Y(14), 0, h); gs.addColorStop(0, '#6b4f36'); gs.addColorStop(0.5, '#4a3627'); gs.addColorStop(1, '#2a1f17');
      ctx.fillStyle = gs; ctx.fill();
      ctx.strokeStyle = '#4c9a58'; ctx.lineWidth = 2.5; ctx.beginPath();
      for (const [x, g] of MUESTRAS_2M) { if (Math.abs(x) < RIO.borde - 1) { ctx.stroke(); ctx.beginPath(); continue; } ctx.lineTo(X(x), Y(g)); }
      ctx.stroke();
      // Lámina de agua sobre la llanura (se dibuja encima para que se vea el desborde).
      if (hN > RIO.banca) {
        const mojadas = MUESTRAS_1M.filter(([, g]) => g < hN);
        if (mojadas.length > 1) {
          ctx.beginPath(); ctx.moveTo(X(mojadas[0][0]), yA);
          ctx.lineTo(X(mojadas[mojadas.length - 1][0]), yA);
          for (let i = mojadas.length - 1; i >= 0; i--) ctx.lineTo(X(mojadas[i][0]), Y(mojadas[i][1]));
          ctx.closePath(); ctx.fillStyle = `rgba(${Math.round(118 + 60 * turb)},${Math.round(237 - 70 * turb)},${Math.round(219 - 110 * turb)},0.55)`; ctx.fill();
          ctx.strokeStyle = 'rgba(230,255,250,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X(mojadas[0][0]), yA); ctx.lineTo(X(mojadas[mojadas.length - 1][0]), yA); ctx.stroke();
        }
      }
      // Lecho del cauce (arena y cantos).
      ctx.fillStyle = 'rgba(210,180,120,0.35)';
      for (let x = -RIO.medio; x < RIO.medio; x += 4) { ctx.beginPath(); ctx.arc(X(x + 2), Y(0) + 3, 1.6, 0, Math.PI * 2); ctx.fill(); }
      // Árboles de la ribera.
      const ah = clamp(h * 0.1, 22, 48);
      [-232, -60, 58, 236].forEach((x) => arbol(ctx, X(x), Y(terreno(x)), ah));
      // Casas y escuela: el agua las moja si el nivel supera su piso.
      const anchoC = clamp(w * 0.045, 22, 54);
      const marcas = [];
      for (const c of CASAS) {
        const base = Y(terreno(c.x)), x0 = X(c.x) - anchoC / 2;
        casa(ctx, x0, base, anchoC, { techo: c.n === 'Escuela' ? '#1d4ed8' : '#b45309' });
        const prof = hN - terreno(c.x);
        if (prof > 0) { ctx.fillStyle = 'rgba(118,237,219,0.55)'; ctx.fillRect(x0 - 2, Y(hN), anchoC + 4, base - Y(hN)); }
        if (prof > 0.05) {
          marcas.push({ x: X(c.x), y: base - anchoC * 0.62 - anchoC * 0.55, txt: w < 600 ? `${fmt(prof, 1)} m` : `${c.n}: ${fmt(prof, 1)} m` });
        }
      }
      // Troncos arrastrados cuando el río está alto.
      if (dt > 0) {
        if (S.Q > 900 && S.troncos.length < 4 && Math.random() < dt * 0.8) S.troncos.push({ x: -RIO.medio + Math.random() * RIO.medio * 2, f: 0, vida: 0 });
        for (const tr of S.troncos) { tr.vida += dt; tr.f += dt * 2; }
        S.troncos = S.troncos.filter((tr) => tr.vida < 5 && S.Q > 600);
      }
      for (const tr of S.troncos) {
        const s = clamp(1 - Math.abs(tr.vida - 2.5) / 2.5, 0, 1) * (anchoC * 0.5);
        ctx.save(); ctx.translate(X(tr.x), yA - 2); ctx.rotate(Math.sin(tr.f) * 0.2);
        ctx.fillStyle = '#6b4a33'; ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      // Lluvia.
      if (dt > 0 && lluvia) { for (let k = 0; k < (MODESTO ? 2 : 4); k++) S.gotas.push({ x: Math.random() * w, y: -10 }); }
      for (const g of S.gotas) g.y += 520 * dt;
      S.gotas = S.gotas.filter((g) => g.y < h);
      ctx.strokeStyle = 'rgba(186,230,253,0.45)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const g of S.gotas) { ctx.moveTo(g.x, g.y); ctx.lineTo(g.x - 1, g.y - 8); } ctx.stroke();
      // Regla limnimétrica (mira) en la orilla izquierda.
      const xm = X(-RIO.borde - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(xm - 3, Y(12), 6, Y(RIO.banca) - Y(12) + (Y(0) - Y(RIO.banca)) * 0);
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1;
      for (let z = Math.ceil(RIO.banca); z <= 12; z++) { ctx.beginPath(); ctx.moveTo(xm - 3, Y(z)); ctx.lineTo(xm + (z % 2 ? 0 : 3), Y(z)); ctx.stroke(); }
      // Línea de banca llena.
      ctx.strokeStyle = 'rgba(255,202,128,0.8)'; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(X(-RIO.borde), Y(RIO.banca)); ctx.lineTo(X(RIO.borde), Y(RIO.banca)); ctx.stroke(); ctx.setLineDash([]);
      const tam = tamFuente(w), puestos = [];
      for (const mk of marcas) rotulo(ctx, w, h, puestos, mk.txt, mk.x, mk.y, { color: P.rojo, tam: tam - 1 });
      rotulo(ctx, w, h, puestos, `Nivel ${fmt(hN, 1)} m`, X(0), yA - 16, { color: P.agua, tam });
      rotulo(ctx, w, h, puestos, 'Banca llena', X(RIO.borde) + 6, Y(RIO.banca) - 2, { alinear: 'left', color: P.oro, tam: tam - 1 });
      rotulo(ctx, w, h, puestos, 'Zona alta: punto de encuentro', X(235), Y(terreno(235)) - ah - 12, { color: P.verde, tam: tam - 1 });
      rotulo(ctx, w, h, puestos, 'Llanura de inundación', X(-140), Y(9.5), { tam: tam - 1, color: P.suave });
      const exag = ((h * 0.80) / (zMax - zMin)) / ((w * 0.94) / (RIO.xMax - RIO.xMin));
      rotulo(ctx, w, h, puestos, `Corte del río · vertical exagerada ×${fmt(exag, 0)}`, 8, h - 14, { alinear: 'left', tam: tam - 1, color: P.suave });
    }
    actualizar(); pintarVivo();
    // Los datos en vivo pueden llegar después de abrir: se revisan cada 3 s aunque la animación esté en pausa.
    const iv = setInterval(() => { if (!raiz.isConnected) { clearInterval(iv); return; } pintarVivo(); }, 3000);
    return () => { clearInterval(iv); lz.destruir(); };
  }

  /* ------------------------------------------------------------------ */
  /*  SIMULACIÓN 3 · Vendaval (presión dinámica y Beaufort)               */
  /* ------------------------------------------------------------------ */
  function simVendaval(raiz) {
    const S = { v: 40, amarrado: false, techo: 'puesto', tx: 0, ty: 0, giro: 0, vx: 0, vy: 0, part: [], hojas: [], fase: 0 };
    const AREA = 30; // m² de techo (ilustrativo)
    const limite = () => (S.amarrado ? 800 : 200); // Pa que aguanta el amarre (ilustrativo)
    raiz.innerHTML = `
      <div class="rg-sim">
        <div class="rg-lienzo-caja">
          <div class="rg-lienzo" data-l></div>
          <div class="rg-barra">
            <button type="button" class="rg-btn" data-play aria-pressed="${!MENOS_MOV}">${MENOS_MOV ? '▶ Animar' : '⏸ Pausa'}</button>
            <button type="button" class="rg-btn rg-sec" data-reparar>🔧 Reparar techo</button>
            <span class="rg-etq rg-sim-etq">Simulación educativa · valores ilustrativos</span>
          </div>
        </div>
        <div class="rg-panel">
          <div class="rg-fs" aria-live="polite"><span>Presión del viento</span><b data-qv>—</b><em data-qe>—</em><div class="rg-medidor"><i data-qb></i><s data-qs></s></div></div>
          ${deslizador('v', 'Ráfaga', 0, 150, 1, S.v, ' km/h')}
          <label class="rg-casilla"><input type="checkbox" data-amarre> Techo bien amarrado (más anclajes)</label>
          <div class="rg-beaufort" data-bf aria-hidden="true"></div>
          <div class="rg-vivo" data-vivo></div>
          <div class="rg-lect" data-lect aria-live="polite"></div>
        </div>
      </div>`;
    const q = (s) => raiz.querySelector(s);
    const inp = q('input[name=v]');
    inp.addEventListener('input', () => { S.v = +inp.value; actualizar(); lz.redibujar(); });
    q('[data-amarre]').addEventListener('change', (e) => { S.amarrado = e.target.checked; actualizar(); lz.redibujar(); });
    q('[data-reparar]').addEventListener('click', () => { Object.assign(S, { techo: 'puesto', tx: 0, ty: 0, giro: 0, vx: 0, vy: 0 }); actualizar(); lz.redibujar(); });
    q('[data-bf]').innerHTML = BEAUFORT.map((_, i) => `<i>${i}</i>`).join('');
    function actualizar() {
      const pq = presion(S.v), bf = beaufort(S.v), F = (pq * AREA) / 1000;
      inp.value = S.v; q('[data-o=v]').textContent = `${fmt(S.v, 0)} km/h`;
      const lim = limite(), col = pq > lim ? P.rojo : pq > lim * 0.6 ? P.ambar : P.verde;
      q('[data-qv]').textContent = `${fmt(pq, 0)} Pa`; q('[data-qv]').style.color = col;
      q('[data-qe]').textContent = `Beaufort ${bf.n} · ${bf.nombre}. ${bf.efecto}`;
      q('[data-qb]').style.width = `${clamp(pq / 1000, 0, 1) * 100}%`; q('[data-qb]').style.background = col;
      q('[data-qs]').style.left = `${(lim / 1000) * 100}%`;
      q('[data-bf]').querySelectorAll('i').forEach((el, i) => el.classList.toggle('rg-on', i === bf.n));
      ponerHTML(q('[data-lect]'), `
        <div><span>Velocidad</span><b>${fmt(S.v / 3.6, 1)} m/s</b></div>
        <div><span>Fuerza sobre un techo de ${AREA} m²</span><b>${fmt(F, 1)} kN</b></div>
        <div><span>Como levantar</span><b>${fmt((F * 1000) / 9.81 / 50, 0)} bultos de 50 kg</b></div>
        <div><span>Aguante del amarre</span><b>${fmt(lim, 0)} Pa</b></div>`);
    }
    function pintarVivo() {
      const r = rafagas(), caja = q('[data-vivo]');
      if (!caja) return;
      const firma = r ? `${r.actual}|${r.hoy}|${r.max7}` : 'nada';
      if (caja.dataset.firma === firma) return; caja.dataset.firma = firma;
      caja.innerHTML = r
        ? `<p><span class="rg-etq rg-pron">Pronóstico Open-Meteo</span> Ráfagas en Cartago: <b>ahora ${fmt(r.actual, 1)} km/h</b>${r.hoy != null ? ` · máxima de hoy ${fmt(r.hoy, 1)} km/h` : ''}${r.max7 != null ? ` · máxima en 7 días ${fmt(r.max7, 1)} km/h` : ''}.</p>
           <div class="rg-botones">${r.actual != null ? '<button type="button" class="rg-btn" data-usar="actual">Usar la ráfaga de ahora</button>' : ''}${r.max7 != null ? '<button type="button" class="rg-btn rg-sec" data-usar="max7">Usar la máxima de 7 días</button>' : ''}</div>`
        : '<p><span class="rg-etq rg-sin">Sin conexión</span> El pronóstico de ráfagas no está disponible ahora. Usa el deslizador.</p>';
      caja.querySelectorAll('[data-usar]').forEach((bt) => bt.addEventListener('click', () => { S.v = Math.round(r[bt.dataset.usar]); actualizar(); lz.redibujar(); }));
    }
    const lz = crearLienzo(q('[data-l]'), { proporcion: (w) => (w < 600 ? 0.78 : 0.5), dibujar });
    q('[data-play]').addEventListener('click', (e) => lz.alternar(e.currentTarget));
    let reloj = 0;

    function dibujar(ctx, w, h, dt, t) {
      reloj += dt; if (reloj > 2) { reloj = 0; pintarVivo(); }
      const pq = presion(S.v), fuerza = clamp(pq / 600, 0, 1.6);
      S.fase += dt * (1.5 + S.v / 25);
      const racha = 0.85 + 0.15 * Math.sin(S.fase * 0.9) * Math.sin(S.fase * 0.37 + 1);
      const yS = h * 0.8;
      fondo(ctx, w, h, `viento${S.v > 60 ? 1 : 0}`, (cx) => {
        cieloDirecto(cx, w, h, S.v > 60 ? 0.8 : 0);
        // Cordillera al fondo y potrero.
        cx.fillStyle = 'rgba(30,58,90,0.85)'; cx.beginPath(); cx.moveTo(0, yS);
        for (let x = 0; x <= w; x += 16) cx.lineTo(x, yS - h * 0.18 - h * 0.06 * Math.sin(x * 0.011 + 1) - h * 0.03 * Math.sin(x * 0.03));
        cx.lineTo(w, yS); cx.fill();
        const gs = cx.createLinearGradient(0, yS, 0, h); gs.addColorStop(0, '#2f6b3f'); gs.addColorStop(1, '#173a24');
        cx.fillStyle = gs; cx.fillRect(0, yS, w, h - yS);
      });
      nubes(ctx, w, t * (1 + S.v / 20), S.v > 60 ? 0.7 : 0.2);
      // Poste y cables.
      const xp1 = w * 0.66, xp2 = w * 0.97, alto = h * 0.36;
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3;
      for (const xp of [xp1, xp2]) { ctx.beginPath(); ctx.moveTo(xp, yS); ctx.lineTo(xp, yS - alto); ctx.stroke(); ctx.beginPath(); ctx.moveTo(xp - 10, yS - alto + 6); ctx.lineTo(xp + 10, yS - alto + 6); ctx.stroke(); }
      ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.4;
      for (const dy of [6, 14]) {
        const comba = 14 + 18 * fuerza * racha, lado = 10 * fuerza * Math.sin(S.fase * 2.2);
        ctx.beginPath(); ctx.moveTo(xp1, yS - alto + dy); ctx.quadraticCurveTo((xp1 + xp2) / 2 + lado, yS - alto + dy + comba, xp2, yS - alto + dy); ctx.stroke();
      }
      // Árboles que se mecen (el balanceo crece con la presión).
      const aArb = clamp(h * 0.3, 60, 150);
      [[0.42, 1], [0.86, 0.75], [0.06, 0.6]].forEach(([fx, s], k) => arbol(ctx, w * fx, yS, aArb * s, (0.05 + 0.35 * fuerza) * racha + 0.04 * fuerza * Math.sin(S.fase * 3 + k), 0));
      // Casa con techo débil y casa vecina.
      const ancho = clamp(w * 0.16, 70, 190), xc = w * 0.15;
      casa(ctx, w * 0.5, yS, ancho * 0.8, { techo: '#7f1d1d' });
      const lim = limite();
      if (S.techo === 'puesto' && pq > lim) { S.techo = 'volando'; S.vx = 40; S.vy = -60; }
      if (dt > 0 && S.techo === 'volando') {
        S.vx += (S.v * 2.2 - S.vx) * dt * 1.2; S.vy += (-30 + 60 * Math.sin(S.fase)) * dt; S.tx += S.vx * dt; S.ty += S.vy * dt; S.giro += dt * 2.4;
        if (xc + S.tx > w + ancho || S.ty < -h) S.techo = 'perdido';
      }
      const vibra = S.techo === 'puesto' ? clamp((pq / lim - 0.5) * 2, 0, 1) * 2.5 * Math.sin(S.fase * 9) : 0;
      if (S.techo === 'perdido') casa(ctx, xc, yS, ancho, { sinTecho: true });
      else casa(ctx, xc, yS, ancho, { techo: '#94a3b8', dxTecho: S.tx, dyTecho: S.ty + vibra, giroTecho: S.techo === 'volando' ? S.giro : vibra * 0.01 });
      // Flechas de succión sobre el techo.
      if (S.techo === 'puesto' && pq > 20) {
        const largo = clamp(pq / 18, 6, 46);
        ctx.strokeStyle = pq > lim ? P.rojo : P.oro; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 2;
        for (let k = 1; k <= 3; k++) {
          const x = xc + (ancho * k) / 4, y0 = yS - ancho * 0.62 - ancho * 0.2;
          ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y0 - largo); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x - 4, y0 - largo + 6); ctx.lineTo(x, y0 - largo); ctx.lineTo(x + 4, y0 - largo + 6); ctx.fill();
        }
      }
      // Partículas de viento (estelas) y hojas.
      const vpx = 40 + S.v * 6 * racha;
      if (dt > 0) {
        const meta = Math.round((12 + S.v * 1.6) * PART);
        while (S.part.length < meta) S.part.push({ x: Math.random() * w, y: Math.random() * yS * 0.98, k: 0.6 + Math.random() * 0.8 });
        if (S.part.length > meta) S.part.length = meta;
        for (const p of S.part) { p.x += vpx * p.k * dt; p.y += Math.sin((p.x + t * 50) * 0.02) * 12 * dt; if (p.x > w + 40) { p.x = -40; p.y = Math.random() * yS * 0.98; } }
        if (S.v > 45 && S.hojas.length < 40 * PART && Math.random() < dt * S.v * 0.08) S.hojas.push({ x: w * 0.42, y: yS - aArb * 0.75, vx: vpx * 0.6, vy: -20, r: Math.random() * 6 });
        for (const hj of S.hojas) { hj.x += hj.vx * dt; hj.vy += (Math.sin(hj.x * 0.05) * 60) * dt; hj.y += hj.vy * dt; hj.r += dt * 8; }
        S.hojas = S.hojas.filter((hj) => hj.x < w + 10 && hj.y < yS + 4);
      }
      // Estelas en dos trazos (cola tenue + cabeza brillante): un solo path por capa, sin degradados por partícula.
      const aV = 0.25 + 0.35 * clamp(S.v / 100, 0, 1);
      ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(118,237,219,${aV * 0.35})`; ctx.beginPath();
      for (const p of S.part) { const largo = clamp(vpx * 0.06 * p.k, 4, 40); ctx.moveTo(p.x - largo, p.y); ctx.lineTo(p.x - largo * 0.45, p.y); }
      ctx.stroke();
      ctx.strokeStyle = `rgba(118,237,219,${aV})`; ctx.beginPath();
      for (const p of S.part) { const largo = clamp(vpx * 0.06 * p.k, 4, 40); ctx.moveTo(p.x - largo * 0.45, p.y); ctx.lineTo(p.x, p.y); }
      ctx.stroke();
      for (const hj of S.hojas) { ctx.save(); ctx.translate(hj.x, hj.y); ctx.rotate(hj.r); ctx.fillStyle = '#5bbf7a'; ctx.beginPath(); ctx.ellipse(0, 0, 4, 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      const tam = tamFuente(w), puestos = [];
      rotulo(ctx, w, h, puestos, `→ ${fmt(S.v, 0)} km/h`, w * 0.72, h * 0.12, { color: P.agua, tam: tam + 1 });
      if (S.techo === 'puesto') rotulo(ctx, w, h, puestos, `Succión ${fmt(pq, 0)} Pa`, xc + ancho / 2, yS - ancho * 0.62 - ancho * 0.2 - clamp(pq / 18, 6, 46) - 14, { color: pq > lim ? P.rojo : P.oro, tam });
      else rotulo(ctx, w, h, puestos, '¡El viento arrancó el techo!', xc + ancho / 2, yS - ancho * 1.05, { color: P.rojo, tam });
      rotulo(ctx, w, h, puestos, 'Techo de zinc', xc + ancho / 2, yS + 14, { tam: tam - 1 });
      rotulo(ctx, w, h, puestos, 'Cables', (xp1 + xp2) / 2, yS - alto - 14, { tam: tam - 1, color: P.suave });
    }
    actualizar(); pintarVivo();
    // Los datos en vivo pueden llegar después de abrir: se revisan cada 3 s aunque la animación esté en pausa.
    const iv = setInterval(() => { if (!raiz.isConnected) { clearInterval(iv); return; } pintarVivo(); }, 3000);
    return () => { clearInterval(iv); lz.destruir(); };
  }

  /* ------------------------------------------------------------------ */
  /*  Actividades                                                        */
  /* ------------------------------------------------------------------ */
  function actividadVF(raiz, items) {
    raiz.innerHTML = `<ol class="rg-vf">${items.map((it, i) => `
      <li data-i="${i}"><p>${it.f}</p>
        <div class="rg-botones" role="group" aria-label="Respuesta ${i + 1}">
          <button type="button" class="rg-btn rg-sec" data-r="1">Verdadero</button>
          <button type="button" class="rg-btn rg-sec" data-r="0">Falso</button>
        </div><p class="rg-retro" aria-live="polite"></p></li>`).join('')}</ol>
      <p class="rg-puntaje" aria-live="polite"></p>`;
    let bien = 0, hechas = 0;
    raiz.querySelectorAll('.rg-vf li').forEach((li) => {
      const it = items[+li.dataset.i];
      li.querySelectorAll('[data-r]').forEach((bt) => bt.addEventListener('click', () => {
        if (li.dataset.listo) return; li.dataset.listo = '1';
        const ok = (bt.dataset.r === '1') === it.v; hechas++; if (ok) bien++;
        bt.classList.add(ok ? 'rg-ok' : 'rg-mal');
        li.querySelectorAll('[data-r]').forEach((b) => { b.disabled = true; });
        li.querySelector('.rg-retro').innerHTML = `<b>${ok ? '✔ ¡Bien!' : '✘ No es así.'}</b> Es <b>${it.v ? 'verdadero' : 'falso'}</b>: ${it.e}`;
        raiz.querySelector('.rg-puntaje').textContent = `Llevas ${bien} de ${hechas} correctas (de ${items.length}).`;
      }));
    });
  }

  /** Ordenar pasos: arrastre con Pointer Events (asa ⠿) y botones ↑ ↓ para teclado. */
  function actividadOrden(raiz, pasos) {
    const orden = pasos.map((_, i) => i);
    for (let i = orden.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [orden[i], orden[j]] = [orden[j], orden[i]]; }
    if (orden.every((v, i) => v === i)) orden.reverse();
    raiz.innerHTML = `<p class="rg-nota">Arrastra con el asa ⠿ o usa las flechas para poner los pasos en orden, de primero a último.</p>
      <ol class="rg-orden">${orden.map((i) => `<li data-i="${i}"><button type="button" class="rg-asa" aria-label="Arrastrar">⠿</button><span>${pasos[i]}</span>
        <button type="button" class="rg-btn rg-mini" data-sube aria-label="Subir">↑</button><button type="button" class="rg-btn rg-mini" data-baja aria-label="Bajar">↓</button></li>`).join('')}</ol>
      <div class="rg-botones"><button type="button" class="rg-btn" data-comprobar>Comprobar</button></div><p class="rg-puntaje" aria-live="polite"></p>`;
    const lista = raiz.querySelector('.rg-orden');
    const limpiar = () => { lista.querySelectorAll('li').forEach((li) => li.classList.remove('rg-ok', 'rg-mal')); raiz.querySelector('.rg-puntaje').textContent = ''; };
    lista.addEventListener('click', (e) => {
      const li = e.target.closest('li'); if (!li) return;
      if (e.target.closest('[data-sube]') && li.previousElementSibling) { lista.insertBefore(li, li.previousElementSibling); li.querySelector('[data-sube]').focus(); limpiar(); }
      if (e.target.closest('[data-baja]') && li.nextElementSibling) { lista.insertBefore(li.nextElementSibling, li); li.querySelector('[data-baja]').focus(); limpiar(); }
    });
    lista.querySelectorAll('.rg-asa').forEach((asa) => {
      asa.addEventListener('pointerdown', (e) => {
        const li = asa.closest('li'); e.preventDefault(); asa.setPointerCapture(e.pointerId); li.classList.add('rg-arrastra'); limpiar();
        const mover = (ev) => {
          const prev = li.previousElementSibling, next = li.nextElementSibling;
          if (prev) { const r = prev.getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) lista.insertBefore(li, prev); }
          if (next) { const r = next.getBoundingClientRect(); if (ev.clientY > r.top + r.height / 2) lista.insertBefore(next, li); }
        };
        const soltar = () => { li.classList.remove('rg-arrastra'); asa.removeEventListener('pointermove', mover); asa.removeEventListener('pointerup', soltar); asa.removeEventListener('pointercancel', soltar); };
        asa.addEventListener('pointermove', mover); asa.addEventListener('pointerup', soltar); asa.addEventListener('pointercancel', soltar);
      });
    });
    raiz.querySelector('[data-comprobar]').addEventListener('click', () => {
      let bien = 0;
      lista.querySelectorAll('li').forEach((li, pos) => { const ok = +li.dataset.i === pos; if (ok) bien++; li.classList.toggle('rg-ok', ok); li.classList.toggle('rg-mal', !ok); });
      raiz.querySelector('.rg-puntaje').textContent = bien === pasos.length ? `✔ ¡Perfecto! Los ${bien} pasos están en orden.` : `${bien} de ${pasos.length} en su lugar (verde ✔). Mueve los que están en rojo ✘.`;
      lista.querySelectorAll('li').forEach((li) => { li.querySelector('span').dataset.marca = li.classList.contains('rg-ok') ? '✔' : '✘'; });
    });
  }

  /* ------------------------------------------------------------------ */
  /*  Contenido                                                          */
  /* ------------------------------------------------------------------ */
  const PASOS_INUND = [
    'Averiguo si mi casa o mi colegio están en zona inundable y cuál es la ruta a un lugar alto.',
    'Preparo la mochila de emergencia: documentos, agua, linterna, silbato, botiquín y radio.',
    'Veo que el río sube o baja de golpe, o cambia de color: aviso a todos y me alisto.',
    'Desconecto la luz y el gas, y subo a un lugar alto sin cruzar el agua.',
    'Después: hiervo el agua antes de tomarla y reviso la casa antes de volver a entrar.',
  ];

  const TEMAS = {
    deslizamiento: {
      ico: '⛰️', titulo: 'Deslizamientos', sub: 'Cuando la ladera ya no aguanta',
      gancho: 'Si mojas un castillo de arena, al principio se pega mejor. Pero si le echas mucha agua, se derrumba. Una ladera hace algo parecido.',
      que: `<p>Un <b>deslizamiento</b> es tierra, roca o lodo que baja por una ${pal('ladera', 'Terreno inclinado: el costado de una montaña o loma.')}. Los geólogos lo llaman ${pal('remoción en masa', 'Nombre técnico de todo material (suelo, roca, lodo) que baja por una pendiente empujado por su propio peso.')}.</p>
        <p>La gravedad siempre empuja la tierra hacia abajo. Lo que la sostiene es el roce entre los granos y la ${pal('cohesión', 'La «pega» entre las partículas del suelo, como la de la arcilla húmeda.')}. Las raíces ayudan: amarran el suelo como una malla.</p>
        <p>Con mucha lluvia el agua llena los poros del suelo: sube el ${pal('nivel freático', 'Altura hasta donde el suelo está lleno de agua. Por debajo de ese nivel, los poros están saturados.')}. El agua empuja los granos y los separa. Entonces el suelo pierde agarre y la ladera puede fallar.</p>`,
      causas: ['Lluvia fuerte o lluvia de muchos días seguidos.', 'Pendientes muy inclinadas.', 'Cortes al pie de la ladera, por ejemplo para abrir una vía.', 'Tala de árboles: sin raíces, el suelo queda suelto.', 'Fugas de tubos y aguas que se meten en el terreno.', 'Sismos que sacuden la ladera.'],
      causasCita: citaCon('Explicación general. Para leer más:', 'sgc', 'corto'),
      senales: [['Grietas nuevas en el suelo, en paredes o en los cimientos.', 'ifrc', 'ungrdLl'], ['Puertas o ventanas que de pronto se traban.', 'ifrc'], ['Árboles, postes o muros que se inclinan.', 'ifrc', 'corto'], ['Agua que brota donde antes no había, o quebrada turbia que sube o baja de golpe.', 'ifrc', 'ungrdLl'], ['Un ruido sordo que va creciendo.', 'ifrc']],
      hacer: {
        antes: [['Pregunta en Planeación municipal si tu casa está en zona de deslizamiento.', 'ungrd22'], ['No excaves el pie de la ladera ni hagas cortes o rellenos en pendientes fuertes.', 'corto'], ['Controla el agua: limpia canales y bajantes, y arregla las fugas.', 'ungrdLl', 'corto'], ['Conoce tu ruta de evacuación y ten lista la mochila de emergencia.', 'corto', 'ungrd22']],
        durante: [['Sal de inmediato y aléjate del camino del deslizamiento.', 'ifrc'], ['Avisa a tus vecinos y a los organismos de socorro (Cruz Roja, Bomberos, Defensa Civil).', 'ifrc', 'corto'], ['En carretera, atento a barro, rocas y pavimento roto.', 'ifrc']],
        despues: [['Avisa a las autoridades de grietas y cambios en la ladera.', 'ungrdLl']],
      },
      masAlla: String.raw`<p>Modelo de <b>talud infinito</b>: una capa de suelo de espesor vertical \(z\) sobre un plano paralelo a la superficie. El <b>factor de seguridad</b> compara lo que sostiene con lo que empuja:</p>
        $$FS = \frac{c' + (\gamma - m\,\gamma_w)\, z \cos^2\beta \tan\varphi'}{\gamma\, z \sin\beta \cos\beta}$$
        <ul><li>\(c'\): cohesión efectiva (kPa); las raíces suman una cohesión aparente \(c_r\).</li><li>\(\gamma = 19\ \text{kN/m}^3\): peso unitario del suelo; \(\gamma_w = 9{,}81\ \text{kN/m}^3\): del agua.</li><li>\(m\): fracción de la capa con agua (0 = seca, 1 = saturada). \(\beta\): pendiente. \(\varphi' = 30^\circ\): ángulo de fricción.</li></ul>
        <p><b>Ejemplo resuelto</b> (\(\beta = 30^\circ\), \(z = 3\) m, \(c' + c_r = 5 + 3 = 8\) kPa):</p>
        $$m = 0:\ FS = \frac{8 + 19\cdot 3\cdot 0{,}75\cdot 0{,}577}{19\cdot 3\cdot 0{,}5\cdot 0{,}866} = \frac{32{,}7}{24{,}7} \approx 1{,}32$$
        $$m = 1:\ FS = \frac{8 + 9{,}19\cdot 3\cdot 0{,}75\cdot 0{,}577}{24{,}7} = \frac{19{,}9}{24{,}7} \approx 0{,}81$$
        <p>La misma ladera pasa de estable a fallar <b>solo por el agua</b>. FS = 1 es el límite; los diseños suelen pedir FS ≥ 1,5. Valores ilustrativos: un estudio real mide el suelo en laboratorio.</p>`,
      actividad: { tipo: 'vf', items: [
        { f: 'Si una ladera tiene árboles con raíces profundas, suele ser más estable.', v: true, e: 'las raíces amarran el suelo y le suman cohesión.' },
        { f: 'La lluvia solo moja la superficie; no cambia la estabilidad de la ladera.', v: false, e: 'el agua se infiltra, sube el nivel freático y le quita agarre al suelo.' },
        { f: 'Una puerta que de pronto se traba y grietas nuevas en la pared pueden avisar un deslizamiento.', v: true, e: 'son señales de que el terreno se está moviendo (IFRC).' },
        { f: 'Si el factor de seguridad es 0,8, la ladera es segura.', v: false, e: 'con FS menor que 1 lo que empuja es mayor que lo que sostiene.' },
      ] },
      aprendi: ['La gravedad empuja; la cohesión, el roce y las raíces sostienen.', 'El agua en el suelo le quita agarre: por eso los deslizamientos llegan en temporada de lluvias.', 'Grietas, puertas trabadas y árboles inclinados son señales para avisar y salir.'],
    },
    inundacion: {
      ico: '🌊', titulo: 'Inundaciones', sub: 'Cuando el río ocupa su llanura',
      gancho: 'Si abres mucho la llave del lavamanos y el desagüe no da abasto, el agua se rebosa. Un río hace lo mismo cuando le llega más agua de la que cabe en su cauce.',
      que: `<p>Una <b>inundación</b> ocurre cuando el agua cubre tierras que casi siempre están secas. Cartago está junto a los ríos <b>La Vieja</b> y <b>Cauca</b>.</p>
        <p>El ${pal('caudal', 'Cantidad de agua que pasa por un punto del río cada segundo. Se mide en metros cúbicos por segundo (m³/s).')} crece cuando llueve mucho en la ${pal('cuenca', 'Todo el territorio cuyas lluvias terminan en el mismo río.')}. Si no cabe en el ${pal('cauce', 'El canal por donde corre el río normalmente.')}, el agua sale a la ${pal('llanura de inundación', 'Terreno plano junto al río que se inunda en las crecientes. Es parte del río, aunque pase años seco.')}.</p>
        <p>Una ${pal('creciente súbita', 'Subida muy rápida del nivel de un río o quebrada, a veces en minutos, con lodo, ramas y piedras.')} puede llegar en minutos, sobre todo en quebradas de montaña.</p>`,
      causas: ['Lluvias fuertes o de muchos días en la cuenca, aunque no llueva en la ciudad.', 'Las temporadas de lluvia (marzo a junio y septiembre a noviembre).', 'Basura y escombros que tapan desagües y quebradas.', 'Casas construidas en la llanura de inundación.', 'Suelo ya saturado que no absorbe más agua.'],
      causasCita: citaCon('Explicación general. Para leer más:', 'ungrdLl', 'idigerLl', 'ungrd22'),
      senales: [['El río o la quebrada suben o bajan mucho de repente.', 'ungrdLl', 'ungrd22'], ['El agua cambia de color (se pone turbia o con lodo).', 'ungrdLl', 'ungrd22'], ['Ruidos fuertes que vienen de la cuenca, o caída de material.', 'ungrdLl', 'ungrd22']],
      hacer: {
        antes: [['Averigua si vives en zona inundable; no compres ni construyas en cauces.', 'ungrd22', 'icbf'], ['Traza tu ruta hacia un lugar alto.', 'icbf'], ['Limpia desagües y no botes basura a los caños.', 'icbf', 'idigerLl', 'ungrdLl'], ['Prepara la mochila de emergencia.', 'ungrd22']],
        durante: [['Sube a un lugar alto.', 'icbf'], ['Desconecta luz, gas y agua.', 'icbf'], ['No cruces ríos ni camines por zonas inundadas.', 'icbf'], ['Aléjate del río si ves cambios en el cauce; llama al 123.', 'ungrd22', 'idigerLl']],
        despues: [['Hierve el agua antes de tomarla.', 'icbf'], ['Revisa la casa antes de entrar y sigue a las autoridades.', 'icbf']],
      },
      masAlla: String.raw`<p>La <b>ecuación de Manning</b> relaciona el caudal con la forma del cauce:</p>
        $$Q = \frac{1}{n}\, A\, R^{2/3} S^{1/2}, \qquad R = \frac{A}{P}, \qquad V = \frac{Q}{A}$$
        <ul><li>\(A\): área mojada (m²); \(P\): perímetro mojado (m); \(R\): radio hidráulico.</li><li>\(n\): rugosidad (cauce 0,035; llanura con pasto y casas 0,06). \(S = 0{,}0005\): pendiente del río.</li></ul>
        <p>El esquema usa un cauce trapecial de 70 m de fondo, taludes 2:1 y 6 m de banca. Se calcula \(Q\) para cada nivel y se busca el nivel que da el caudal pedido (bisección). Con la llanura se suman tres partes: llanura izquierda, cauce y llanura derecha.</p>
        <p><b>Ejemplo</b>: dentro del cauce, \(A = (70 + 2h)\,h\) y \(P = 70 + 2h\sqrt{5}\). Para \(Q = 261\ \text{m}^3/\text{s}\) resulta \(h \approx 2{,}85\) m y \(V \approx 1{,}2\) m/s. A banca llena (\(h = 6\) m): \(Q \approx 930\ \text{m}^3/\text{s}\).</p>
        <p>Modelo simplificado: el río real no es un trapecio. El caudal de GloFAS es un modelo global de unos 5 km; no reemplaza las mediciones de la CVC ni las alertas del IDEAM.</p>`,
      actividad: { tipo: 'orden', pasos: PASOS_INUND },
      aprendi: ['El río tiene su cauce y su llanura: la llanura también es del río.', 'Las lluvias en toda la cuenca, no solo en la ciudad, hacen crecer el caudal.', 'Ante una creciente: lugar alto, nunca cruzar el agua, y después hervir el agua.'],
    },
    vendaval: {
      ico: '🌬️', titulo: 'Vendavales', sub: 'Cuando el viento empuja y levanta',
      gancho: 'Saca la mano por la ventana de un bus: a más velocidad, más fuerte te empuja el aire. Un vendaval empuja así las casas, los árboles y los techos.',
      que: `<p>Un <b>vendaval</b> es un viento fuerte y repentino. Casi siempre llega con una tormenta. En la nube, el aire frío cae de golpe y se riega por el suelo como agua que cae al piso: es una ${pal('corriente descendente', 'Chorro de aire frío y pesado que baja desde una nube de tormenta y se esparce al tocar el suelo.')}.</p>
        <p>Una ${pal('ráfaga', 'Aumento corto y brusco de la velocidad del viento: dura segundos.')} es el golpe más fuerte del viento. Al pasar por encima de un techo, el aire lo «chupa» hacia arriba: es la ${pal('succión', 'Fuerza hacia arriba que aparece cuando el aire corre rápido sobre una superficie. Por eso el viento arranca tejas y láminas.')}.</p>
        <p>Lo importante: si el viento va al <b>doble</b> de rápido, empuja <b>cuatro veces</b> más fuerte.</p>`,
      causas: ['Tormentas fuertes, más comunes en las temporadas de lluvia.', 'Diferencias de presión entre zonas cercanas.', 'Techos livianos mal amarrados y objetos sueltos.', 'Árboles enfermos o con raíces débiles.'],
      causasCita: '<span class="rg-cita">Explicación general de meteorología (no tomada de una guía oficial).</span>',
      senales: [['Nubes muy oscuras y altas que crecen rápido, con truenos.', null], ['El viento cambia de dirección y se enfría de golpe.', null], ['Ramas, láminas o tejas que empiezan a sonar o moverse.', null]],
      senalesNota: 'Señales generales de tormenta (no tomadas de una guía oficial). Sigue los avisos del IDEAM.',
      hacer: {
        antes: [['Asegura techo, tejas, láminas de zinc y objetos que el viento pueda arrastrar.', 'ungrd22', 'idigerV'], ['Reporta al 123 los árboles en riesgo.', 'bogT']],
        durante: [['Quédate bajo techo; cierra puertas y ventanas.', 'idigerV'], ['Aléjate de árboles; no te refugies junto a muros ni árboles.', 'idigerV'], ['Aléjate de postes y cables.', 'idigerV']],
        despues: [['Reporta cables caídos y daños a la Línea 123.', 'idigerV'], ['Evita zonas con muchos árboles mientras pasa el viento.', 'bogT']],
      },
      masAlla: String.raw`<p>El viento lleva energía de movimiento. Al frenarse contra una superficie produce la <b>presión dinámica</b>:</p>
        $$q = \tfrac{1}{2}\,\rho\, v^2, \qquad F \approx C_p\, q\, A$$
        <ul><li>\(\rho\): densidad del aire. En Cartago (~917 m s. n. m.) la presión es de unos 90,8 kPa; con 24 °C, \(\rho = p/(R_d T) = 90\,800 / (287 \cdot 297) \approx 1{,}06 \approx 1{,}1\ \text{kg/m}^3\).</li><li>\(v\) en m/s: se divide la velocidad en km/h entre 3,6.</li><li>\(C_p\): coeficiente de presión; aquí se usa 1 (ilustrativo). \(A\): área del techo.</li></ul>
        <p><b>Ejemplo</b>: ráfaga de 90 km/h = 25 m/s.</p>
        $$q = 0{,}5 \cdot 1{,}1 \cdot 25^2 \approx 344\ \text{Pa}, \qquad F = 344 \cdot 30 \approx 10\ \text{kN}$$
        <p>Eso es como el peso de unos 21 bultos de cemento de 50 kg tirando del techo hacia arriba. Con 45 km/h la presión es la cuarta parte: unos 86 Pa.</p>`,
      actividad: { tipo: 'vf', items: [
        { f: 'Si el viento duplica su velocidad, la presión sobre el techo se duplica.', v: false, e: 'q depende de v²: al doble de velocidad, cuatro veces la presión.' },
        { f: 'Durante un vendaval, es buena idea refugiarse bajo un árbol grande.', v: false, e: 'las ramas pueden caer; hay que alejarse de árboles (IDIGER).' },
        { f: 'Amarrar bien las tejas y láminas reduce el riesgo de que el viento se las lleve.', v: true, e: 'el amarre aguanta más succión (UNGRD, IDIGER).' },
        { f: 'Si ves un cable caído, lo correcto es alejarte y reportarlo al 123.', v: true, e: 'un cable caído puede tener corriente; el IDIGER pide vigilar postes y cables y reportar a la Línea 123.' },
      ] },
      aprendi: ['El viento empuja con una presión que crece con el cuadrado de la velocidad.', 'Los techos livianos fallan por succión: el amarre hace la diferencia.', 'En un vendaval: bajo techo, con puertas y ventanas cerradas, y lejos de árboles y cables.'],
    },
  };
  const SIMS = { deslizamiento: simDeslizamiento, inundacion: simInundacion, vendaval: simVendaval };

  /* ------------------------------------------------------------------ */
  /*  Pintar un tema                                                     */
  /* ------------------------------------------------------------------ */
  function htmlTema(id) {
    const T = TEMAS[id];
    const lista = (arr) => `<ul>${arr.map(([txt, ...ks]) => `<li>${esc(txt)}${ks.filter(Boolean).length ? ` <span class="rg-ref">[${ks.filter(Boolean).map((k) => `<a href="${FU[k].u}" target="_blank" rel="noopener" title="${esc(FU[k].t)}">${esc(FU[k].t.split(',')[0])}</a>`).join(', ')}]</span>` : ''}</li>`).join('')}</ul>`;
    return `
      <header class="rg-heroe"><span class="rg-ico" aria-hidden="true">${T.ico}</span><div><h3>${T.titulo}</h3><p class="rg-sub">${T.sub}</p></div></header>
      <p class="rg-gancho">💡 ${T.gancho}</p>
      <section class="rg-caja"><h4>¿Qué es?</h4>${T.que}<p class="rg-nota">Toca las palabras subrayadas para ver qué significan.</p><p class="rg-def" aria-live="polite" hidden></p></section>
      <section class="rg-caja rg-caja-sim"><h4>Simulación</h4><div data-sim></div></section>
      <div class="rg-rejilla">
        <section class="rg-caja"><h4>¿Por qué pasa?</h4><ul>${T.causas.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>${T.causasCita}</section>
        <section class="rg-caja rg-alerta"><h4>⚠️ Señales de alerta</h4>${lista(T.senales)}${T.senalesNota ? `<p class="rg-nota">${esc(T.senalesNota)}</p>` : ''}</section>
      </div>
      <section class="rg-caja"><h4>¿Qué hacer?</h4>
        <div class="rg-tres">
          <div class="rg-fase rg-antes"><h5>Antes</h5>${lista(T.hacer.antes)}</div>
          <div class="rg-fase rg-durante"><h5>Durante</h5>${lista(T.hacer.durante)}</div>
          <div class="rg-fase rg-despues"><h5>Después</h5>${lista(T.hacer.despues)}</div>
        </div>
        <p class="rg-nota">Resumen con nuestras palabras. Emergencias: <b>123</b>. Esta app es material educativo: no emite alertas. Las oficiales son del IDEAM, el SGC, la UNGRD y el Consejo Municipal de Gestión del Riesgo.</p>
      </section>
      <details class="rg-mas"><summary>🔬 Para ir más allá: la física y las fórmulas</summary><div class="rg-mas-cuerpo">${T.masAlla}</div></details>
      <section class="rg-caja"><h4>🎯 Actividad</h4><div data-act></div></section>
      <section class="rg-caja rg-aprendi"><h4>📝 Lo que aprendí</h4><ul>${T.aprendi.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
        <label class="rg-propia">Escribe una idea con tus palabras (no se guarda):<textarea rows="2" placeholder="Hoy aprendí que…"></textarea></label></section>`;
  }

  function htmlInicio() {
    const o = oni();
    const meses = [['Enero', 79.6], ['Abril', 196.6], ['Agosto', 87.0], ['Noviembre', 149.6]];
    return `
      <header class="rg-heroe"><span class="rg-ico" aria-hidden="true">🌧️</span><div><h3>Agua, laderas y viento en Cartago</h3><p class="rg-sub">Tres fenómenos que llegan con la lluvia</p></div></header>
      <p class="rg-gancho">💡 Cartago está en un valle, entre la cordillera Central y la Occidental, junto a los ríos La Vieja y Cauca. Cuando llueve mucho, el agua baja por las laderas y llega a los ríos. Por eso los deslizamientos, las inundaciones y los vendavales suelen llegar juntos.</p>
      <div class="rg-rejilla">
        <section class="rg-caja"><h4>Dos temporadas de lluvia al año</h4>
          <p>En la región Andina llueve más en <b>dos temporadas</b>: la primera, de marzo a junio; la segunda, de septiembre a noviembre. Entre ellas hay meses más secos. A esto se le llama régimen ${pal('bimodal', 'Que tiene dos máximos (dos «jorobas») en el año.')}.</p>
          <div class="rg-barras" role="img" aria-label="Lluvia normal en Cartago: enero 79,6 mm, abril 196,6 mm, agosto 87,0 mm, noviembre 149,6 mm">
            ${meses.map(([m, v]) => `<div><i style="height:${(v / 200) * 100}%"></i><b>${fmt(v, 1)}</b><span>${m}</span></div>`).join('')}
          </div>
          <p class="rg-nota">Lluvia normal 1991-2020 (mm), estación Palmasola, IDEAM 26100830, Cartago. Abril y noviembre: las dos jorobas.</p>
          ${cita('ungrdLl', 'ideam35')}
        </section>
        <section class="rg-caja"><h4>El Niño y La Niña</h4>
          <p>El océano Pacífico cambia de temperatura cada pocos años y eso mueve las lluvias de Colombia.</p>
          <ul><li><b>La Niña</b>: el Pacífico se enfría; en la región Andina suele llover <b>más</b>. Más deslizamientos e inundaciones (como en 2010-2011).</li><li><b>El Niño</b>: el Pacífico se calienta; suele llover <b>menos</b>. Más sequía e incendios.</li></ul><p class="rg-nota">Explicación general de climatología; los datos del ONI están en el modo Científico.</p>
          ${o ? `<p class="rg-oni" style="--c:${o.color}"><span class="rg-etq rg-obs">Observado NOAA</span> Último ONI (trimestre ${esc(String(o.temporada || ''))} ${esc(String(o.anio || ''))}): <b>${fmt(o.oni, 2)} °C</b> → <b>${esc(o.fase)}${o.intensidad ? ` ${esc(o.intensidad)}` : ''}</b>. ${o.fase === 'El Niño' ? 'Suele llover menos, pero un aguacero fuerte puede causar deslizamientos y crecientes igual.' : o.fase === 'La Niña' ? 'Suele llover más: atención a laderas y ríos.' : 'Sin El Niño ni La Niña: lluvias cercanas a lo normal.'}</p>` : '<p class="rg-nota">El índice ONI no está cargado ahora.</p>'}
          <p class="rg-nota">El ONI mide cuánto se aleja del promedio la temperatura del Pacífico central. Más detalles en el modo Científico.</p>
        </section>
      </div>
      <section class="rg-caja"><h4>Elige un fenómeno</h4>
        <div class="rg-tarjetas">${Object.entries(TEMAS).map(([id, T]) => `<button type="button" class="rg-tarjeta" data-ir="${id}"><span aria-hidden="true">${T.ico}</span><b>${T.titulo}</b><em>${T.sub}</em></button>`).join('')}</div>
      </section>`;
  }

  function conectarPalabras(raiz) {
    if (raiz.__rgPal) return; raiz.__rgPal = true; // un solo oyente aunque se monte dos veces
    raiz.addEventListener('click', (e) => {
      const b = e.target.closest('.rg-pal'); if (!b) return;
      const caja = b.closest('.rg-caja'); const def = caja && caja.querySelector('.rg-def');
      raiz.querySelectorAll('.rg-pal[aria-expanded=true]').forEach((x) => { if (x !== b) x.setAttribute('aria-expanded', 'false'); });
      const abierta = b.getAttribute('aria-expanded') === 'true';
      b.setAttribute('aria-expanded', String(!abierta));
      if (def) { def.hidden = abierta; def.innerHTML = abierta ? '' : `<b>${esc(b.textContent)}:</b> ${esc(b.dataset.def)}`; }
      else b.title = b.dataset.def;
    });
  }

  function montarTema(el, id) {
    el.innerHTML = htmlTema(id);
    // La simulación se crea en una tarea aparte, después de pintar el texto: abrir nunca bloquea.
    let destruirSim = null, cancelado = false;
    const caja = el.querySelector('[data-sim]');
    caja.innerHTML = '<p class="rg-nota rg-cargando">Preparando la simulación…</p>';
    setTimeout(() => { if (!cancelado && caja.isConnected) destruirSim = SIMS[id](caja); }, 40); // ~2 cuadros después: el texto ya se pintó
    const destruir = () => { cancelado = true; if (destruirSim) destruirSim(); };
    const A = TEMAS[id].actividad;
    if (A.tipo === 'vf') actividadVF(el.querySelector('[data-act]'), A.items); else actividadOrden(el.querySelector('[data-act]'), A.pasos);
    const det = el.querySelector('.rg-mas');
    const tex = () => { if (typeof Modos !== 'undefined' && Modos.tex) Modos.tex(det); };
    det.addEventListener('toggle', () => { if (det.open) tex(); });
    return destruir;
  }

  const PESTANAS = [['inicio', '🌧️', 'Inicio'], ['deslizamiento', '⛰️', 'Deslizamientos'], ['inundacion', '🌊', 'Inundaciones'], ['vendaval', '🌬️', 'Vendavales']];

  /**
   * Monta el contenido en un elemento. tema = 'deslizamiento' | 'inundacion' | 'vendaval' | 'todos'.
   * Con 'todos' se muestran pestañas (Inicio + los tres fenómenos). Devuelve una función de limpieza.
   * @param {HTMLElement} el
   * @param {string} [tema='todos']
   * @param {string} [inicial] pestaña inicial cuando tema = 'todos'
   */
  function montar(el, tema = 'todos', inicial) {
    if (!el) return () => {};
    const limpiezas = [];
    el.classList.add('rg-raiz');
    conectarPalabras(el);
    if (TEMAS[tema]) { limpiezas.push(montarTema(el, tema)); return () => { limpiezas.forEach((f) => f()); el.innerHTML = ''; }; }
    const n = ++uid;
    el.innerHTML = `<div class="rg-pestanas" role="tablist" aria-label="Fenómenos">${PESTANAS.map(([id, ico, t]) => `<button type="button" role="tab" id="rg-t${n}-${id}" aria-controls="rg-p${n}-${id}" aria-selected="false" tabindex="-1" data-tab="${id}"><span aria-hidden="true">${ico}</span> ${t}</button>`).join('')}</div>
      ${PESTANAS.map(([id]) => `<div class="rg-pagina" role="tabpanel" id="rg-p${n}-${id}" aria-labelledby="rg-t${n}-${id}" hidden></div>`).join('')}`;
    const pintadas = {};
    function mostrar(id, foco) {
      el.querySelectorAll('[role=tab]').forEach((b) => { const s = b.dataset.tab === id; b.setAttribute('aria-selected', String(s)); b.tabIndex = s ? 0 : -1; if (s && foco) b.focus(); });
      el.querySelectorAll('.rg-pagina').forEach((p) => { p.hidden = p.id !== `rg-p${n}-${id}`; });
      const pag = el.querySelector(`#rg-p${n}-${id}`);
      if (!pintadas[id]) {
        pintadas[id] = true;
        if (id === 'inicio') { pag.innerHTML = htmlInicio(); pag.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => { mostrar(b.dataset.ir, true); pag.closest('.rg-cuerpo, .rg-raiz').scrollTop = 0; })); }
        else limpiezas.push(montarTema(pag, id));
      }
      const cuerpo = el.closest('.rg-cuerpo'); if (cuerpo) cuerpo.scrollTop = 0;
    }
    const tabs = el.querySelector('.rg-pestanas');
    tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) mostrar(b.dataset.tab); });
    tabs.addEventListener('keydown', (e) => {
      const ids = PESTANAS.map((p) => p[0]), act = ids.indexOf(tabs.querySelector('[aria-selected=true]').dataset.tab);
      const k = { ArrowRight: 1, ArrowLeft: -1, Home: -act, End: ids.length - 1 - act }[e.key];
      if (k === undefined) return; e.preventDefault(); mostrar(ids[(act + k + ids.length) % ids.length], true);
    });
    mostrar(TEMAS[inicial] || inicial === 'inicio' ? inicial : 'inicio');
    return () => { limpiezas.forEach((f) => f()); el.innerHTML = ''; };
  }

  /* ------------------------------------------------------------------ */
  /*  Ventana propia                                                     */
  /* ------------------------------------------------------------------ */
  let ventana = null;
  function abrir(tema) {
    if (ventana) { ventana.irA(tema); return; }
    const previo = document.activeElement;
    const fondo = document.createElement('div');
    fondo.className = 'rg-fondo';
    fondo.innerHTML = `<div class="rg-ventana" role="dialog" aria-modal="true" aria-labelledby="rgTitulo">
        <div class="rg-cabeza"><h2 id="rgTitulo">🌧️ Riesgos: deslizamientos, inundaciones y vendavales</h2>
          <button type="button" class="rg-cerrar" aria-label="Cerrar">✕</button></div>
        <div class="rg-cuerpo" tabindex="-1"></div></div>`;
    document.body.appendChild(fondo);
    const cuerpo = fondo.querySelector('.rg-cuerpo');
    // Primero aparece la ventana vacía; el contenido se monta en la tarea siguiente.
    let destruirContenido = null, cerrada = false;
    setTimeout(() => { if (!cerrada) destruirContenido = montar(cuerpo, 'todos', tema || 'inicio'); }, 0);
    const destruir = () => { cerrada = true; if (destruirContenido) destruirContenido(); };
    const teclas = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); cerrar(); return; }
      if (e.key !== 'Tab') return;
      const f = [...fondo.querySelectorAll('button:not([disabled]), a[href], input, textarea, summary, [tabindex="0"]')].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    fondo.addEventListener('keydown', teclas);
    fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) cerrar(); });
    fondo.querySelector('.rg-cerrar').addEventListener('click', cerrar);
    ventana = {
      fondo, destruir, previo,
      irA(t) { const b = fondo.querySelector(`[data-tab="${TEMAS[t] ? t : 'inicio'}"]`); if (b) b.click(); else setTimeout(() => ventana && ventana.irA(t), 50); },
    };
    fondo.querySelector('.rg-cerrar').focus();
  }
  function cerrar() {
    if (!ventana) return;
    const { fondo, destruir, previo } = ventana; ventana = null;
    destruir(); fondo.remove();
    if (previo && previo.focus) previo.focus();
  }

  return { montar, abrir, cerrar, F: { fs, caudal, nivel, presion, beaufort, terreno, BANCA_LLENA, RHO, TALUD, RIO } };
})();
