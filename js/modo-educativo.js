/**
 * ============================================================================
 *  MÓDULO: ModoEducativo — Cuaderno interactivo «Clima y sismos»
 * ============================================================================
 *  RESPONSABILIDAD  Pintar el modo 🎓 Educativo dentro del espacio de trabajo de
 *                   js/modos.js: un cuaderno corto (secundaria y primeros
 *                   semestres) con 7 secciones; cada una trae idea clave,
 *                   fórmula con unidades, UNA simulación (canvas + deslizadores),
 *                   «¿Sabías que…?» y una pregunta rápida.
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

  /** Lienzo con devicePixelRatio que se dimensiona en cada cuadro y solo se dibuja si está a la vista. */
  function animarLienzo(cx, canvas, dibujar) {
    const L = { g: canvas.getContext('2d'), w: 0, h: 0, visible: true };
    if (typeof IntersectionObserver !== 'undefined') {
      new IntersectionObserver((es) => { L.visible = es[es.length - 1].isIntersecting; }, { threshold: 0 }).observe(canvas);
    }
    cx.animar((t, dt) => {
      if (!L.visible) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (w !== L.w || h !== L.h || canvas.width !== Math.round(w * dpr)) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); L.w = w; L.h = h;
      }
      L.g.setTransform(dpr, 0, 0, dpr, 0, 0);
      L.g.clearRect(0, 0, w, h);
      dibujar(L.g, w, h, t / 1000, dt);
    });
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

  /* ==========================================================================
   * 4. COMPONENTES: sección estándar y pregunta rápida
   * ========================================================================== */
  function seccion(cuerpo, o) {
    const s = document.createElement('section');
    s.id = `educativo-${o.id}`;
    s.className = `ed-sec ed-t-${o.id}`;
    s.setAttribute('aria-labelledby', `educativo-${o.id}-h`);
    s.innerHTML = `
      <header class="ed-sec-cab">
        <span class="ed-num" aria-hidden="true">${o.num}</span>
        <div><p class="ed-kicker">${o.icono} ${o.kicker}</p><h2 id="educativo-${o.id}-h">${o.titulo}</h2></div>
      </header>
      <div class="ed-rejilla">
        <div class="ed-teoria">
          <div class="ed-idea"><h3>💡 Idea clave</h3>${o.idea}</div>
          ${o.formula ? `<div class="ed-formula" role="group" aria-label="Fórmula">${o.formula}</div>` : ''}
          ${o.extra || ''}
        </div>
        <figure class="ed-sim">${o.sim}</figure>
      </div>
      ${o.despues || ''}
      <div class="ed-pie">
        <aside class="ed-sabias"><h3>🔎 ¿Sabías que…?</h3><div class="ed-sabias-txt">${o.sabias || ''}</div></aside>
        <div class="ed-quiz" role="group" aria-label="Pregunta rápida"></div>
      </div>`;
    cuerpo.appendChild(s);
    if (o.pregunta) pregunta(s.querySelector('.ed-quiz'), o.pregunta, { reintentar: true, titulo: '⚡ Pregunta rápida' });
    return s;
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
  const INDICE = [
    { id: 'aire', ico: '🎈', t: 'El aire pesa', d: 'Presión y altura' },
    { id: 'humedad', ico: '💧', t: 'Rocío y nubes', d: 'Humedad en un día de Cartago' },
    { id: 'lluvia', ico: '🌧️', t: 'Dos temporadas de lluvia', d: 'La ZCIT y el ciclo del agua' },
    { id: 'enso', ico: '🌊', t: 'El Niño y La Niña', d: 'El Pacífico decide' },
    { id: 'sismos', ico: '🌎', t: '¿Qué es un sismo?', d: 'Ondas P, S y magnitud' },
    { id: 'fuentes', ico: '📚', t: 'Glosario y fuentes', d: 'Para saber más' },
  ];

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
          ${INDICE.map((x, i) => `<button type="button" class="ed-ind" data-ir="${x.id}"><span class="ed-ind-ico" aria-hidden="true">${x.ico}</span><span class="ed-ind-n">${i + 2}</span><b>${x.t}</b><small>${x.d}</small></button>`).join('')}
        </nav>
      </div>`;
    cuerpo.appendChild(s);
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
      id: 'aire', num: 2, icono: '🎈', kicker: 'Presión atmosférica', titulo: 'El aire pesa: presión y altura',
      idea: `<p>Sobre tu cabeza hay una columna de aire de decenas de kilómetros. Su <b>peso por unidad de área</b> es la presión atmosférica. Al subir, queda menos aire encima: la presión baja <b>exponencialmente</b> y el aire se enfría unos <b>6,5 °C por kilómetro</b>.</p>`,
      formula: `<div class="ed-ecuacion">$$ P(z) = P_0\\,e^{-z/H} $$</div>
        <ul class="ed-vars"><li>\\(P\\): presión a la altitud \\(z\\), en \\(\\mathrm{hPa}\\)</li><li>\\(P_0 = 1013{,}25\\ \\mathrm{hPa}\\) (nivel del mar)</li><li>\\(H \\approx 8\\ \\mathrm{km}\\): altura de escala</li><li>Media presión: \\(z_{1/2} = H\\ln 2 \\approx 5{,}5\\ \\mathrm{km}\\)</li></ul>
        <p class="ed-supuesto">Supuesto: atmósfera <b>isoterma</b> (temperatura constante). Es un <b>modelo simplificado</b>: para Cartago (917 m) da ≈ 903 hPa, mientras que el valor típico es ≈ 910 hPa; la diferencia viene del supuesto.</p>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto" role="img" aria-label="Columna de aire, montaña de Cartago al Nevado del Ruiz y barómetro que marca la presión según la altitud elegida"></canvas></div>
        <div class="ed-controles">
          ${deslizador('ed-z', '⛰️ Altitud', 0, 6000, 1, 917)}
          <div class="ed-chips" role="group" aria-label="Lugares">${LUGARES.map((l) => `<button type="button" class="ed-chip" data-z="${l.z}">${l.ico} ${l.nombre}</button>`).join('')}</div>
        </div>
        <div class="ed-lecturas">
          <div><small>Presión (modelo)</small><b data-ed="p">—</b></div>
          <div><small>Aire que queda encima</small><b data-ed="frac">—</b></div>
          <div><small>Temperatura estimada</small><b data-ed="t">—</b></div>
        </div>
        <p class="ed-comparar" data-ed="real"></p>`,
      despues: tarjetaPlano('Presión contra altitud', 'Arrastra el punto amarillo (o usa el deslizador): la curva es el modelo \\(P = P_0\\,e^{-z/H}\\); el rombo rosado es el valor típico de Cartago (≈ 910 hPa). Rueda = zoom · arrastrar el fondo = mover · doble clic = restablecer.'),
      sabias: `<p>Con este modelo, la <b>mitad</b> del aire queda por debajo de \\(z = H\\ln 2 \\approx 5{,}5\\ \\mathrm{km}\\). En la cumbre del Nevado del Ruiz (≈ 5 321 m) tendrías casi la mitad de la atmósfera bajo tus pies: por eso cuesta respirar allá arriba.</p>
        <p>El gradiente de 6,5 °C/km funciona muy bien en nuestra región: desde los 24,3 °C de Cartago predice 13,9 °C para Bogotá (2 547 m), y la normal medida en El Dorado es 13,9 °C.</p>`,
      pregunta: {
        enunciado: 'Según el modelo isotermo (H = 8 km), ¿a qué altitud la presión es la mitad de la del nivel del mar?',
        opciones: ['≈ 4 km', '≈ 5,5 km', '≈ 8 km', '≈ 16 km'],
        correcta: 1,
        explicacion: '\\( \\dfrac{P}{P_0} = \\tfrac12 \\Rightarrow e^{-z/H} = \\tfrac12 \\Rightarrow z = H\\ln 2 = 8\\ \\mathrm{km}\\times 0{,}693 \\approx 5{,}5\\ \\mathrm{km} \\)',
      },
    });

    const st = { z: 917, zVis: 917, aguja: F.presion(917) };
    const rnd = azar(5);
    const ZMAX = 6000;
    // Partículas: altura con distribución exponencial truncada en [0, ZMAX] → densidad ∝ e^(−z/H).
    const parts = Array.from({ length: 190 }, () => ({
      z: -F.H * Math.log(1 - rnd() * (1 - Math.exp(-ZMAX / F.H))), x: rnd(), f: rnd() * 6.28, v: 0.5 + rnd(),
    }));
    // Perfil monótono Cartago → Ruiz (para ubicar el marcador por bisección).
    const perfil = (u) => 917 + (5321 - 917) * (0.45 * u + 0.55 * u ** 2.3);
    const uDeZ = (z) => { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (perfil(m) < z) a = m; else b = m; } return (a + b) / 2; };

    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
    let actPlano = null;   // se define abajo si hay plano interactivo
    const ctrl = conectar(s, 'ed-z', (v) => `${num(v, 0)} m`, (z) => {
      st.z = z;
      const P = F.presion(z), T = F.tempAltura(z);
      sal('p').textContent = `${num(P, 0)} hPa`;
      sal('frac').textContent = `${num((100 * P) / F.P0, 1)} %`;
      sal('t').textContent = `${num(T, 1)} °C`;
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

    animarLienzo(cx, s.querySelector('canvas'), (g, w, h, t, dt) => {
      st.zVis = lerp(st.zVis, st.z, 1 - Math.exp(-dt * 8));
      st.aguja = lerp(st.aguja, F.presion(st.z), 1 - Math.exp(-dt * 5));
      const top = 22, bot = h - 24, yz = (z) => bot - (z / ZMAX) * (bot - top);
      // Cielo que se oscurece con la altura
      const cielo = g.createLinearGradient(0, top, 0, bot);
      cielo.addColorStop(0, '#0c1b3a'); cielo.addColorStop(1, '#3a7bb0');
      g.fillStyle = cielo; g.fillRect(0, 0, w, h);
      // Eje de altitud
      for (let z = 0; z <= ZMAX; z += 1000) {
        const y = yz(z);
        g.strokeStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.moveTo(34, y); g.lineTo(w, y); g.stroke();
        texto(g, `${z / 1000} km`, 4, y, { tam: 10, color: 'rgba(226,232,240,0.7)' });
      }
      // Columna de aire
      const x0 = 40, cw = Math.max(46, w * 0.13);
      g.fillStyle = 'rgba(147,197,253,0.08)'; g.fillRect(x0, top, cw, bot - top);
      g.strokeStyle = 'rgba(147,197,253,0.35)'; g.strokeRect(x0, top, cw, bot - top);
      parts.forEach((p) => {
        const y = yz(p.z) + Math.sin(t * 2 * p.v + p.f) * 2, x = x0 + 4 + p.x * (cw - 8) + Math.cos(t * 1.7 * p.v + p.f) * 2.5;
        g.fillStyle = p.z > st.zVis ? 'rgba(186,230,253,0.95)' : 'rgba(148,163,184,0.35)';
        g.beginPath(); g.arc(x, y, 1.7, 0, Math.PI * 2); g.fill();
      });
      texto(g, 'columna', x0 + cw / 2, top + 10, { tam: 10, alinear: 'center', color: '#bae6fd' });
      texto(g, 'de aire', x0 + cw / 2, top + 22, { tam: 10, alinear: 'center', color: '#bae6fd' });
      // Montaña Cartago → Ruiz
      const xm0 = x0 + cw + 14, xm1 = w * 0.66;
      g.beginPath(); g.moveTo(xm0, bot);
      for (let i = 0; i <= 60; i++) { const u = i / 60; g.lineTo(lerp(xm0, xm1, u), yz(perfil(u)) + (i % 7 === 3 ? 3 : 0)); }
      g.lineTo(xm1 + 12, bot); g.closePath();
      const roca = g.createLinearGradient(0, yz(5321), 0, bot);
      roca.addColorStop(0, '#5b6b7d'); roca.addColorStop(0.45, '#3f5e4c'); roca.addColorStop(1, '#2d5a3a');
      g.fillStyle = roca; g.fill();
      // Nieve sobre ~4 800 m
      g.save(); g.clip();
      g.fillStyle = 'rgba(241,245,249,0.9)'; g.fillRect(xm0, 0, xm1 - xm0 + 20, yz(4800) - 0);
      g.restore();
      texto(g, 'Cartago 917 m', xm0 + 2, yz(917) + 12, { tam: 10, sombra: true });
      texto(g, 'Ruiz 5 321 m', xm1, yz(5321) - 10, { tam: 10, alinear: 'right', sombra: true });
      // Línea de altitud y marcador
      const yv = yz(st.zVis);
      g.setLineDash([5, 5]); g.strokeStyle = 'rgba(251,191,36,0.85)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x0, yv); g.lineTo(w * 0.7, yv); g.stroke(); g.setLineDash([]);
      if (st.zVis >= 917 && st.zVis <= 5321) {
        const u = uDeZ(st.zVis), mx = lerp(xm0, xm1, u);
        g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(mx, yv, 6, 0, Math.PI * 2); g.fill();
        texto(g, '🧗', mx - 8, yv - 14, { tam: 16 });
      } else {
        // Globo sobre el valle
        const bx = xm0 + 26, by = yv - 16 + Math.sin(t * 2) * 2;
        g.fillStyle = '#ef4444'; g.beginPath(); g.ellipse(bx, by, 10, 12, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#fde68a'; g.beginPath(); g.moveTo(bx - 6, by + 9); g.lineTo(bx - 3, by + 16); g.moveTo(bx + 6, by + 9); g.lineTo(bx + 3, by + 16); g.stroke();
        g.fillStyle = '#a16207'; g.fillRect(bx - 4, by + 16, 8, 5);
      }
      // Barómetro
      const r = Math.max(40, Math.min(w * 0.13, h * 0.3)), bx = w * 0.835, by = h * 0.47;
      const ang = (p) => Math.PI * 0.75 + ((p - 450) / (1050 - 450)) * Math.PI * 1.5;
      const cara = g.createRadialGradient(bx, by - r * 0.3, r * 0.1, bx, by, r);
      cara.addColorStop(0, '#fef9c3'); cara.addColorStop(1, '#d6c79a');
      g.fillStyle = '#7c5a2b'; g.beginPath(); g.arc(bx, by, r + 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = cara; g.beginPath(); g.arc(bx, by, r, 0, Math.PI * 2); g.fill();
      for (let p = 450; p <= 1050; p += 50) {
        const a = ang(p), l = p % 100 === 0 ? 10 : 5;
        g.strokeStyle = '#3f2d14'; g.lineWidth = p % 100 === 0 ? 2 : 1;
        g.beginPath(); g.moveTo(bx + Math.cos(a) * (r - 3), by + Math.sin(a) * (r - 3)); g.lineTo(bx + Math.cos(a) * (r - 3 - l), by + Math.sin(a) * (r - 3 - l)); g.stroke();
        if (p % 100 === 0 && r > 50) texto(g, String(p), bx + Math.cos(a) * (r - 22), by + Math.sin(a) * (r - 22), { tam: 9, color: '#3f2d14', alinear: 'center' });
      }
      const a = ang(st.aguja);
      g.strokeStyle = '#b91c1c'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(bx - Math.cos(a) * 10, by - Math.sin(a) * 10); g.lineTo(bx + Math.cos(a) * (r - 12), by + Math.sin(a) * (r - 12)); g.stroke();
      g.fillStyle = '#1f2937'; g.beginPath(); g.arc(bx, by, 5, 0, Math.PI * 2); g.fill();
      texto(g, 'hPa', bx, by + r * 0.42, { tam: 10, alinear: 'center', color: '#3f2d14' });
      texto(g, `${num(st.aguja, 0)} hPa`, bx, by + r + 22, { tam: 15, peso: 800, alinear: 'center', color: '#fde68a' });
      texto(g, 'barómetro (modelo)', bx, by - r - 18, { tam: 10, alinear: 'center', color: 'rgba(226,232,240,0.7)' });
    });
  }

  /* ==========================================================================
   * 7. SECCIÓN 3 — HUMEDAD, PUNTO DE ROCÍO Y NUBES
   * ========================================================================== */
  function seccionHumedad(cuerpo, cx) {
    const s = seccion(cuerpo, {
      id: 'humedad', num: 3, icono: '💧', kicker: 'Vapor de agua', titulo: 'Humedad, punto de rocío y nubes',
      idea: `<p>El aire caliente admite más vapor que el frío. La <b>humedad relativa</b> (HR) compara el vapor que hay con el máximo posible. El <b>punto de rocío</b> \\(T_d\\) es la temperatura a la que habría que enfriar el aire para saturarlo: allí aparecen el rocío, la neblina y las nubes.</p>
        <p>Una burbuja de aire que sube se enfría \\(\\approx 9{,}8\\ \\mathrm{°C/km}\\) y su \\(T_d\\) baja solo \\(\\approx 1{,}8\\ \\mathrm{°C/km}\\): se acercan \\(8\\ \\mathrm{°C}\\) por km. Donde se igualan, nace la <b>base de la nube</b>.</p>`,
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
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto2" role="img" aria-label="Un día típico en Cartago: sol, burbuja de aire que sube y forma una nube, y curvas de temperatura, punto de rocío y humedad"></canvas></div>
        <div class="ed-controles">
          ${deslizador('ed-hora', '🕒 Hora', 0, 24, 0.25, 6)}
          <button type="button" class="ed-mini" data-ed="play">▶ Animar el día</button>
        </div>
        <div class="ed-lecturas ed-l4">
          <div><small>Temperatura</small><b data-ed="T">—</b></div>
          <div><small>Punto de rocío</small><b data-ed="Td">—</b></div>
          <div><small>Humedad relativa</small><b data-ed="HR">—</b></div>
          <div><small>Base de nube</small><b data-ed="zb">—</b></div>
        </div>
        <p class="ed-nota-sim">Modelo ilustrativo de un día medio: solo la mínima (19,9 °C, 6 a. m.) y la máxima (32,8 °C, 2 p. m.) son datos (${FUENTE.dia}); \\(T_d\\) se supone casi constante (19,4 → 21,0 °C) y la HR se calcula con Magnus.</p>`,
      despues: tarjetaPlano('Temperatura y punto de rocío durante el día', 'Arrastra el punto amarillo a lo largo del día. El segmento violeta es la diferencia \\(T - T_d\\): cuanto mayor, más baja la HR y más alta la base de la nube (\\(z_{\\text{base}} \\approx 125\\ \\mathrm{m}\\cdot(T-T_d)\\)). Los rombos son la mínima y la máxima medidas.'),
      sabias: `<p>En la madrugada de Cartago la HR roza el <b>97 %</b>: el aire está casi saturado y el pasto amanece mojado de <b>rocío</b>. A las 2 p. m. el vapor es casi el mismo, pero el aire está 13 °C más caliente y la HR cae a ≈ 50 %.</p>
        <p>La humedad relativa media de Cartago es 74,8 % (IDEAM, Zaragoza-AUT, 2005-2023).</p>`,
      pregunta: {
        enunciado: 'A mediodía la humedad relativa baja aunque la cantidad de vapor casi no cambia. ¿Por qué?',
        opciones: ['Porque el sol evapora el vapor', 'Porque al calentarse el aire aumenta el vapor máximo que admite, \\(e_s\\)', 'Porque el viento se lleva la humedad', 'Porque baja la presión atmosférica'],
        correcta: 1,
        explicacion: '\\( \\mathrm{HR} = 100\\,\\dfrac{e}{e_s(T)} \\). Si \\(e\\) casi no cambia y \\(e_s\\) crece con \\(T\\) (≈ 7 % por °C), la HR baja.',
      },
    });

    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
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
    const bPlay = sal('play');
    bPlay.onclick = () => { st.play = !st.play; bPlay.textContent = st.play ? '⏸ Pausar' : '▶ Animar el día'; };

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
            alMover: ([x]) => { arrastrando = true; st.play = false; bPlay.textContent = '▶ Animar el día'; hora.fijar(clamp(x, 0, 24)); arrastrando = false; },
          });
        }
      };
      actPlano(st.h);
    }

    // Curvas del día (precalculadas)
    const curva = Array.from({ length: 97 }, (_, i) => { const h = i / 4, T = F.tempDia(h), Td = F.rocioDia(h); return { h, T, Td, HR: F.hr(T, Td) }; });
    let fase = 0;
    animarLienzo(cx, s.querySelector('canvas'), (g, w, h, t, dt) => {
      if (st.play) hora.fijar((st.h + dt * 1.6) % 24);
      const hh = st.h, T = F.tempDia(hh), Td = F.rocioDia(hh), zb = F.baseNube(T, Td);
      const esc = Math.round(h * 0.6), suelo = esc - 22, ZM = 2000, yz = (z) => suelo - (z / ZM) * (suelo - 18);
      // Cielo según la hora
      const luz = clamp(Math.sin((Math.PI * (hh - 6)) / 12), 0, 1);
      const cielo = g.createLinearGradient(0, 0, 0, esc);
      const mezcla = (a, b) => a.map((v, i) => Math.round(lerp(v, b[i], luz)));
      const c1 = mezcla([9, 16, 40], [56, 132, 200]), c2 = mezcla([28, 40, 74], [170, 214, 240]);
      cielo.addColorStop(0, `rgb(${c1})`); cielo.addColorStop(1, `rgb(${c2})`);
      g.fillStyle = cielo; g.fillRect(0, 0, w, esc);
      // Sol o luna
      const dia = hh >= 6 && hh <= 18, u = dia ? (hh - 6) / 12 : ((hh + 6) % 24) / 12;
      const ax = lerp(w * 0.08, w * 0.92, u), ay = suelo - Math.sin(u * Math.PI) * (suelo - 40);
      if (dia) {
        const halo = g.createRadialGradient(ax, ay, 2, ax, ay, 40);
        halo.addColorStop(0, 'rgba(253,224,71,1)'); halo.addColorStop(0.35, 'rgba(253,224,71,0.5)'); halo.addColorStop(1, 'rgba(253,224,71,0)');
        g.fillStyle = halo; g.beginPath(); g.arc(ax, ay, 40, 0, Math.PI * 2); g.fill();
      } else {
        g.fillStyle = '#e2e8f0'; g.beginPath(); g.arc(ax, ay, 10, 0, Math.PI * 2); g.fill();
        g.fillStyle = `rgb(${c1})`; g.beginPath(); g.arc(ax + 5, ay - 3, 9, 0, Math.PI * 2); g.fill();
      }
      // Escala de altura
      for (let z = 0; z <= ZM; z += 500) texto(g, `${z} m`, w - 6, yz(z), { tam: 9, alinear: 'right', color: 'rgba(255,255,255,0.55)' });
      // Suelo con árboles y casas
      g.fillStyle = '#2f6b3d'; g.fillRect(0, suelo, w, esc - suelo);
      for (let k = 0; k < 9; k++) {
        const x = (k + 0.5) * (w / 9);
        if (k % 3 === 1) { g.fillStyle = '#e2e8f0'; g.fillRect(x - 7, suelo - 10, 14, 10); g.fillStyle = '#b45309'; g.beginPath(); g.moveTo(x - 9, suelo - 10); g.lineTo(x, suelo - 17); g.lineTo(x + 9, suelo - 10); g.fill(); }
        else { g.fillStyle = '#14532d'; g.beginPath(); g.arc(x, suelo - 9, 7, 0, Math.PI * 2); g.fill(); g.fillStyle = '#713f12'; g.fillRect(x - 1.5, suelo - 4, 3, 4); }
      }
      // Neblina si la base está muy baja
      if (zb < 250) {
        const a = 0.55 * (1 - zb / 250);
        const nb = g.createLinearGradient(0, suelo - 40, 0, suelo);
        nb.addColorStop(0, 'rgba(226,232,240,0)'); nb.addColorStop(1, `rgba(226,232,240,${a})`);
        g.fillStyle = nb; g.fillRect(0, suelo - 40, w, 40);
        texto(g, 'neblina y rocío', 10, suelo - 30, { tam: 11, sombra: true });
      }
      // Base de nube y nube
      const yb = yz(Math.min(zb, ZM));
      g.setLineDash([4, 4]); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.moveTo(0, yb); g.lineTo(w * 0.9, yb); g.stroke(); g.setLineDash([]);
      texto(g, `base de nube ≈ ${num(zb, 0)} m`, 10, yb - 9, { tam: 11, peso: 700, sombra: true });
      const xn = w * 0.55;
      if (zb <= ZM) for (let k = 0; k < 3; k++) nube(g, xn - 40 + k * 40, yb - 12 - (k === 1 ? 10 : 0), 16 + (k === 1 ? 6 : 0), 0.92);
      // Burbuja que sube y se condensa
      fase = (fase + dt / 4) % 1;
      const zp = Math.min(zb, ZM) * fase, yp = yz(zp);
      const Tp = T - 9.8 * zp / 1000, Tdp = Td - 1.8 * zp / 1000;
      g.fillStyle = 'rgba(251,146,60,0.25)'; g.strokeStyle = 'rgba(251,146,60,0.9)'; g.lineWidth = 2;
      g.beginPath(); g.arc(xn, yp - 12, 12, 0, Math.PI * 2); g.fill(); g.stroke();
      texto(g, `T ${num(Tp, 1)} °C · Td ${num(Tdp, 1)} °C`, xn + 18, yp - 12, { tam: 10.5, peso: 700, sombra: true, color: '#fed7aa' });
      // ---- Gráfica del día (parte inferior) ----
      const gx0 = 40, gx1 = w - 42, gy0 = esc + 14, gy1 = h - 22;
      g.fillStyle = 'rgba(2,6,23,0.55)'; g.fillRect(0, esc, w, h - esc);
      const X = (hr) => lerp(gx0, gx1, hr / 24), YT = (v) => lerp(gy1, gy0, (v - 15) / 20), YH = (v) => lerp(gy1, gy0, v / 100);
      g.strokeStyle = 'rgba(148,163,184,0.15)'; g.lineWidth = 1;
      for (let v = 15; v <= 35; v += 5) { g.beginPath(); g.moveTo(gx0, YT(v)); g.lineTo(gx1, YT(v)); g.stroke(); texto(g, `${v}°`, gx0 - 6, YT(v), { tam: 9, alinear: 'right', color: '#94a3b8' }); }
      for (let v = 0; v <= 100; v += 50) texto(g, `${v}%`, gx1 + 6, YH(v), { tam: 9, color: '#c4b5fd' });
      for (let hr = 0; hr <= 24; hr += 6) texto(g, `${hr} h`, X(hr), gy1 + 11, { tam: 9, alinear: 'center', color: '#94a3b8' });
      const linea = (campo, Y, color, guion) => {
        g.strokeStyle = color; g.lineWidth = 2.2; g.setLineDash(guion || []);
        g.beginPath(); curva.forEach((p, i) => (i ? g.lineTo(X(p.h), Y(p[campo])) : g.moveTo(X(p.h), Y(p[campo])))); g.stroke(); g.setLineDash([]);
      };
      linea('HR', YH, '#a78bfa', [5, 4]); linea('T', YT, '#fb923c'); linea('Td', YT, '#22d3ee');
      g.strokeStyle = '#fde68a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(hh), gy0); g.lineTo(X(hh), gy1); g.stroke();
      [[T, YT, '#fb923c'], [Td, YT, '#22d3ee'], [F.hr(T, Td), YH, '#a78bfa']].forEach(([v, Y, c]) => { g.fillStyle = c; g.beginPath(); g.arc(X(hh), Y(v), 4.5, 0, Math.PI * 2); g.fill(); });
      texto(g, '— T', gx0 + 4, gy0 + 2, { tam: 10, color: '#fb923c' });
      texto(g, '— Td', gx0 + 40, gy0 + 2, { tam: 10, color: '#22d3ee' });
      texto(g, '- - HR', gx0 + 84, gy0 + 2, { tam: 10, color: '#a78bfa' });
      rotuloEsquema(g, w, 'modelo ilustrativo');
    });
  }

  /* ==========================================================================
   * 8. SECCIÓN 4 — ¿POR QUÉ LLUEVE DOS VECES AL AÑO?
   * ========================================================================== */
  function seccionLluvia(cuerpo, cx) {
    const s = seccion(cuerpo, {
      id: 'lluvia', num: 4, icono: '🌧️', kicker: 'Ciclo del agua y ZCIT', titulo: '¿Por qué llueve dos veces al año en Cartago?',
      idea: `<p>Cerca del ecuador, los vientos <b>alisios</b> del noreste y del sureste convergen en una franja de nubes de tormenta: la <b>Zona de Convergencia Intertropical (ZCIT)</b>. Allí el aire húmedo sube, se enfría, se condensa y llueve.</p>
        <p>La ZCIT sigue al Sol con algo de retraso: va hacia el norte a mitad de año y regresa al sur a fin de año. Por eso <b>pasa dos veces</b> sobre Cartago (≈ 4,7° N) y tenemos un régimen <b>bimodal</b>: lluvias en <b>marzo–mayo</b> y en <b>septiembre–noviembre</b>.</p>`,
      formula: `<div class="ed-ciclo"><span>☀️ Evaporación</span><i>→</i><span>⬆️ Ascenso y enfriamiento</span><i>→</i><span>☁️ Condensación</span><i>→</i><span>🌧️ Precipitación</span><i>→</i><span>🏞️ Escorrentía (río Cauca → Magdalena → Caribe)</span></div>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto" role="img" aria-label="Corte sur-norte por Colombia: la ZCIT se desplaza con los meses y pasa dos veces sobre Cartago"></canvas></div>
        <div class="ed-controles">
          ${deslizador('ed-mes', '📅 Mes', 1, 12.95, 0.05, 4.5)}
          <button type="button" class="ed-mini" data-ed="play">▶ Recorrer el año</button>
        </div>
        <div class="ed-lecturas">
          <div><small>ZCIT (aprox.)</small><b data-ed="lat">—</b></div>
          <div><small>Lluvia normal del mes</small><b data-ed="mm">—</b></div>
          <div><small>En Cartago (dato)</small><b data-ed="estado">—</b></div>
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
      sal('estado').textContent = LLUVIA_9120[i] >= PROM_MES ? '🌧️ más lluvioso que el promedio' : '🌤️ menos lluvioso que el promedio';
      if (graf) { graf.data.datasets[0].backgroundColor = colores(i); graf.update('none'); }
    });
    const bPlay = sal('play');
    bPlay.onclick = () => { st.play = !st.play; bPlay.textContent = st.play ? '⏸ Pausar' : '▶ Recorrer el año'; };

    const rnd = azar(23);
    const gotas = Array.from({ length: 90 }, () => ({ x: rnd(), y: rnd(), v: 0.6 + rnd() * 0.6 }));
    const vapor = Array.from({ length: 70 }, () => ({ lat: -20 + rnd() * 45, f: rnd(), v: 0.08 + rnd() * 0.1 }));
    const LAT0 = -20, LAT1 = 25;
    animarLienzo(cx, s.querySelector('.ed-sim canvas'), (g, w, h, t, dt) => {
      if (st.play) { let v = st.v + dt * 0.9; if (v >= 12.95) v = 1; mesCtrl.fijar(v); }
      const X = (lat) => lerp(20, w - 20, (lat - LAT0) / (LAT1 - LAT0));
      const sueloY = h * 0.74, nubeY = h * 0.3;
      const cielo = g.createLinearGradient(0, 0, 0, sueloY);
      cielo.addColorStop(0, '#0f2742'); cielo.addColorStop(1, '#3b6f99');
      g.fillStyle = cielo; g.fillRect(0, 0, w, sueloY);
      // Sol cenital (declinación)
      const dec = F.declinacion(st.v), xs = X(clamp(dec, LAT0 + 1, LAT1 - 1));
      const halo = g.createRadialGradient(xs, 30, 2, xs, 30, 34);
      halo.addColorStop(0, 'rgba(253,224,71,1)'); halo.addColorStop(0.4, 'rgba(253,224,71,0.4)'); halo.addColorStop(1, 'rgba(253,224,71,0)');
      g.fillStyle = halo; g.beginPath(); g.arc(xs, 30, 34, 0, Math.PI * 2); g.fill();
      texto(g, `Sol cenital ${num(Math.abs(dec), 0)}° ${dec >= 0 ? 'N' : 'S'}`, xs + 18, 30, { tam: 10, color: '#fde68a', sombra: true });
      // Tierra: Suramérica al sur, Andes cerca de Cartago, mar Caribe al norte
      const tierra = (lat) => {
        if (lat > 11.5) return sueloY + 8;
        let alt = 6;
        if (lat > -5 && lat < 9) alt += 34 * Math.exp(-(((lat - 4.2) / 2.4) ** 2)) + 10 * Math.sin(lat * 2.3) ** 2;
        return sueloY - alt;
      };
      g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) { const lat = lerp(LAT0, LAT1, (x - 20) / (w - 40)); g.lineTo(x, tierra(lat)); }
      g.lineTo(w, h); g.closePath();
      const verde = g.createLinearGradient(0, sueloY - 40, 0, h); verde.addColorStop(0, '#3f7a4b'); verde.addColorStop(1, '#1f3d28');
      g.fillStyle = verde; g.fill();
      g.fillStyle = '#1e5a8a'; g.fillRect(X(11.6), sueloY + 8, w - X(11.6), h - sueloY);
      texto(g, 'mar Caribe', X(18), sueloY + 24, { tam: 10, alinear: 'center', color: '#bae6fd' });
      // Evaporación: vapor que sube y converge hacia la ZCIT
      const zc = F.zcit(st.v), xz = X(zc);
      vapor.forEach((p) => {
        p.f += dt * p.v; if (p.f > 1) { p.f = 0; p.lat = -20 + Math.random() * 45; }
        const x = lerp(X(p.lat), xz, p.f ** 1.6), y = lerp(tierra(p.lat) - 4, nubeY + 10, p.f);
        g.fillStyle = `rgba(186,230,253,${0.65 * (1 - p.f)})`; g.beginPath(); g.arc(x, y, 1.8, 0, Math.PI * 2); g.fill();
      });
      // Alisios convergentes cerca de la superficie
      const ya = sueloY - 58;
      for (let k = 0; k < 3; k++) {
        const o = ((t * 28 + k * 45) % 120);
        if (xz - 60 - o > 30) flecha(g, xz - 140 - o, ya, xz - 70 - o, ya, 'rgba(226,232,240,0.6)');
        if (xz + 60 + o < w - 30) flecha(g, xz + 140 + o, ya, xz + 70 + o, ya, 'rgba(226,232,240,0.6)');
      }
      texto(g, 'alisios del SE →', Math.max(24, xz - 220), ya - 14, { tam: 10, color: '#e2e8f0' });
      texto(g, '← alisios del NE', Math.min(w - 24, xz + 220), ya - 14, { tam: 10, color: '#e2e8f0', alinear: 'right' });
      // ZCIT: nubes de tormenta y lluvia
      gotas.forEach((d) => {
        d.y += dt * d.v * 1.4; if (d.y > 1) d.y = 0;
        const x = xz + (d.x - 0.5) * 110, y0 = nubeY + 24, y = lerp(y0, tierra(lerp(LAT0, LAT1, (x - 20) / (w - 40))), d.y);
        g.strokeStyle = 'rgba(147,197,253,0.75)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y + 7); g.stroke();
      });
      for (let k = -2; k <= 2; k++) nube(g, xz + k * 24, nubeY - Math.abs(k) * -4 - (k === 0 ? 18 : 0), 18 - Math.abs(k) * 2, 0.9, '226,232,240');
      nube(g, xz, nubeY - 44, 16, 0.85, '241,245,249');
      texto(g, 'ZCIT', xz, nubeY - 74, { tam: 13, peso: 800, alinear: 'center', color: '#fde68a', sombra: true });
      texto(g, 'condensación', xz + 48, nubeY - 40, { tam: 9.5, color: '#e0f2fe', sombra: true });
      texto(g, 'precipitación', xz + 58, nubeY + 52, { tam: 9.5, color: '#bfdbfe', sombra: true });
      texto(g, 'evaporación ↑', X(-14), sueloY - 18, { tam: 9.5, color: '#bae6fd', sombra: true });
      // Escorrentía: el Cauca corre hacia el norte, al Caribe
      g.strokeStyle = 'rgba(56,189,248,0.85)'; g.lineWidth = 2.5; g.setLineDash([8, 6]); g.lineDashOffset = -t * 20;
      g.beginPath(); g.moveTo(X(4.75), sueloY + 14); g.lineTo(X(11.6), sueloY + 14); g.stroke(); g.setLineDash([]);
      texto(g, 'escorrentía → Caribe', X(8.2), sueloY + 26, { tam: 9.5, alinear: 'center', color: '#7dd3fc' });
      // Ejes y Cartago
      for (let lat = -20; lat <= 25; lat += 5) texto(g, lat === 0 ? '0° ecuador' : `${Math.abs(lat)}° ${lat > 0 ? 'N' : 'S'}`, X(lat), h - 10, { tam: 9, alinear: 'center', color: '#94a3b8' });
      const xc = X(4.75), yc = tierra(4.75);
      g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(xc, yc - 3, 5, 0, Math.PI * 2); g.fill();
      texto(g, 'Cartago 4,7° N', xc, yc - 16, { tam: 10.5, peso: 800, alinear: 'center', sombra: true, color: '#fde68a' });
      texto(g, 'S', 8, sueloY - 4, { tam: 11, peso: 800, color: '#94a3b8' });
      texto(g, 'N', w - 14, sueloY - 4, { tam: 11, peso: 800, color: '#94a3b8' });
      rotuloEsquema(g, w);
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
      id: 'enso', num: 5, icono: '🌊', kicker: 'Océano y atmósfera', titulo: 'El Niño y La Niña',
      idea: `<p>Normalmente los <b>alisios</b> empujan el agua caliente del Pacífico ecuatorial hacia Asia y frente a Suramérica aflora agua fría. Si los alisios se debilitan, el agua cálida se corre al este: es <b>El Niño</b>. Si se refuerzan, el Pacífico oriental se enfría más: es <b>La Niña</b>.</p>
        <p>En Colombia (IDEAM): <b>El Niño</b> → menos lluvia y más calor (sequías, incendios); <b>La Niña</b> → más lluvia, crecientes y deslizamientos.</p>`,
      formula: `<div class="ed-ecuacion">$$ \\mathrm{ONI}_k = \\frac{1}{3}\\sum_{j=k-1}^{k+1} \\Delta T_{\\text{mar},\\,j} $$</div>
        <ul class="ed-vars"><li>\\(\\Delta T_{\\text{mar},\\,j}\\): anomalía mensual de la temperatura superficial del mar en la región Niño 3.4, en \\(\\mathrm{°C}\\) (media móvil de 3 meses)</li><li>\\(\\mathrm{ONI} \\ge +0{,}5\\ \\mathrm{°C}\\) → El Niño · \\(\\mathrm{ONI} \\le -0{,}5\\ \\mathrm{°C}\\) → La Niña (umbral NOAA)</li><li>Se declara un episodio cuando se sostiene ≥ 5 temporadas seguidas.</li></ul>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto" role="img" aria-label="Corte del Pacífico ecuatorial: agua cálida, termoclina, alisios y nubes que cambian con el índice ONI"></canvas></div>
        <div class="ed-controles">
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
      sabias: max && min
        ? `<p>En la serie del ONI desde ${serie[0].anio}, el valor más alto es <b>${sig(max.oni, 2)} °C</b> (${max.temporada} ${max.anio}) y el más bajo <b>${sig(min.oni, 2)} °C</b> (${min.temporada} ${min.anio}).</p><p>El valor más reciente es <b>${sig(ultimo.oni, 2)} °C</b> (${ultimo.temporada} ${ultimo.anio}): ${clasificar(ultimo.oni).fase}${clasificar(ultimo.oni).intensidad ? ` ${clasificar(ultimo.oni).intensidad}` : ''}. ${fuente(FUENTE.oni)}</p>`
        : '<p>El Niño y La Niña son dos caras del mismo fenómeno acoplado océano–atmósfera: ENOS (El Niño–Oscilación del Sur).</p>',
      pregunta: {
        enunciado: 'Si el ONI vale −1,2 °C durante seis temporadas seguidas, ¿qué esperarías en Cartago?',
        opciones: ['Más lluvia, crecientes y riesgo de deslizamientos', 'Sequía y más calor', 'Ningún cambio', 'Más sismos'],
        correcta: 0,
        explicacion: '−1,2 °C ≤ −0,5 °C sostenido: es un episodio de La Niña, que en Colombia suele traer más lluvia. (ENOS no tiene relación con los sismos.)',
      },
    });
    const sal = (k) => s.querySelector(`[data-ed="${k}"]`);
    const st = { oni: 0, vis: 0 };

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

    const rnd = azar(3);
    const viento = Array.from({ length: 26 }, () => ({ x: rnd(), y: rnd(), v: 0.6 + rnd() * 0.5 }));
    animarLienzo(cx, s.querySelector('.ed-sim canvas'), (g, w, h, t, dt) => {
      st.vis = lerp(st.vis, st.oni, 1 - Math.exp(-dt * 3));
      const o = st.vis, mar = h * 0.42, fondo = h - 18;
      // Atmósfera
      const cielo = g.createLinearGradient(0, 0, 0, mar);
      cielo.addColorStop(0, '#0f213b'); cielo.addColorStop(1, '#2f5f86');
      g.fillStyle = cielo; g.fillRect(0, 0, w, mar);
      // Océano: temperatura superficial según la posición del borde de la piscina cálida
      const borde = clamp(0.42 + 0.14 * o, 0.12, 0.95);
      const sup = g.createLinearGradient(0, 0, w, 0);
      sup.addColorStop(0, '#b91c1c'); sup.addColorStop(clamp(borde - 0.12, 0, 1), '#f97316');
      sup.addColorStop(clamp(borde + 0.12, 0, 1), '#0ea5e9'); sup.addColorStop(1, o > 1 ? '#f59e0b' : '#1e40af');
      g.fillStyle = sup; g.fillRect(0, mar, w, 18);
      const prof = g.createLinearGradient(0, mar, 0, fondo);
      prof.addColorStop(0, '#0c4a6e'); prof.addColorStop(1, '#020617');
      g.fillStyle = prof; g.fillRect(0, mar + 18, w, fondo - mar - 18);
      // Termoclina inclinada (profunda al oeste, somera al este); se aplana con El Niño
      const dl = clamp(0.62 - 0.05 * o, 0.3, 0.85), de = clamp(0.22 + 0.13 * o, 0.12, 0.7);
      const yT = (u) => mar + 18 + lerp(dl, de, u) * (fondo - mar - 18);
      g.beginPath(); g.moveTo(0, mar + 18);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, yT(x / w) + Math.sin(x / 30 + t) * 2);
      g.lineTo(w, mar + 18); g.closePath();
      g.fillStyle = 'rgba(249,115,22,0.28)'; g.fill();
      g.strokeStyle = 'rgba(253,186,116,0.9)'; g.lineWidth = 2; g.setLineDash([6, 4]);
      g.beginPath(); for (let x = 0; x <= w; x += 8) (x ? g.lineTo(x, yT(x / w)) : g.moveTo(x, yT(0))); g.stroke(); g.setLineDash([]);
      texto(g, 'termoclina', w * 0.08, yT(0.08) + 12, { tam: 10, color: '#fdba74' });
      texto(g, 'agua cálida', w * 0.1, mar + 34, { tam: 11, peso: 700, color: '#fff', sombra: true });
      texto(g, 'agua fría profunda', w * 0.5, fondo - 12, { tam: 10, color: '#7dd3fc', alinear: 'center' });
      // Afloramiento de agua fría frente a Suramérica (se debilita con El Niño)
      const af = clamp(1 - 0.45 * o, 0, 1.6);
      if (af > 0.15) for (let k = 0; k < 3; k++) {
        const y = lerp(fondo - 20, mar + 22, ((t * 0.4 * af + k / 3) % 1));
        flecha(g, w - 46 - k * 14, y + 16, w - 46 - k * 14, y, `rgba(125,211,252,${0.7 * Math.min(1, af)})`, 2, 6);
      }
      // Convección (nubes y lluvia) sobre la piscina cálida
      const xc = clamp(0.22 + 0.2 * o, 0.1, 0.92) * w;
      for (let k = -2; k <= 2; k++) nube(g, xc + k * 22, mar * 0.36 - (k === 0 ? 10 : 0), 15, 0.88, '226,232,240');
      for (let k = 0; k < 14; k++) {
        const x = xc - 50 + ((k * 37) % 100), y = mar * 0.45 + ((t * 70 + k * 23) % (mar * 0.5));
        g.strokeStyle = 'rgba(147,197,253,0.7)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y + 7); g.stroke();
      }
      flecha(g, xc, mar - 8, xc, mar * 0.22, 'rgba(254,243,199,0.55)', 3, 9);
      // Alisios (este → oeste); se debilitan con El Niño y se refuerzan con La Niña
      const fuerza = clamp(1 - 0.38 * o, -0.25, 2);
      viento.forEach((p) => {
        p.x -= dt * 0.12 * p.v * fuerza; if (p.x < 0) p.x += 1; if (p.x > 1) p.x -= 1;
        const x = p.x * w, y = mar - 14 - p.y * mar * 0.18, l = 22 * Math.abs(fuerza);
        if (l > 3) flecha(g, x + (fuerza > 0 ? l : -l) / 2, y, x - (fuerza > 0 ? l : -l) / 2, y, 'rgba(226,232,240,0.6)', 1.6, 5);
      });
      texto(g, fuerza > 0.15 ? `alisios ${fuerza > 1.25 ? 'reforzados' : fuerza < 0.6 ? 'débiles' : ''} ←` : 'alisios casi detenidos', w * 0.5, mar - 46, { tam: 10.5, alinear: 'center', color: '#e2e8f0', sombra: true });
      // Costas y Colombia
      g.fillStyle = '#3f6b45'; g.fillRect(0, mar - 16, 26, 34); g.fillRect(w - 26, mar - 26, 26, 44);
      texto(g, 'Asia · Oceanía', 6, mar - 26, { tam: 10, color: '#d1fae5' });
      texto(g, 'Colombia', w - 6, mar - 36, { tam: 10.5, peso: 800, alinear: 'right', color: '#d1fae5' });
      const xcol = w - 44, ycol = mar * 0.28;
      if (o >= 0.5) {
        const halo = g.createRadialGradient(xcol, ycol, 2, xcol, ycol, 26);
        halo.addColorStop(0, 'rgba(253,224,71,1)'); halo.addColorStop(1, 'rgba(253,224,71,0)');
        g.fillStyle = halo; g.beginPath(); g.arc(xcol, ycol, 26, 0, Math.PI * 2); g.fill();
        texto(g, 'seco', xcol, ycol + 30, { tam: 10, alinear: 'center', color: '#fde68a' });
      } else if (o <= -0.5) {
        nube(g, xcol, ycol, 12, 0.9, '148,163,184');
        for (let k = 0; k < 6; k++) { const y = ycol + 12 + ((t * 60 + k * 11) % 26); g.strokeStyle = 'rgba(147,197,253,0.85)'; g.beginPath(); g.moveTo(xcol - 12 + k * 5, y); g.lineTo(xcol - 14 + k * 5, y + 6); g.stroke(); }
        texto(g, 'lluvioso', xcol, ycol + 48, { tam: 10, alinear: 'center', color: '#bfdbfe' });
      }
      texto(g, 'OESTE', 32, 14, { tam: 10, color: '#94a3b8', peso: 800 });
      texto(g, 'Pacífico ecuatorial', w * 0.5, 14, { tam: 11, color: '#cbd5e1', alinear: 'center', peso: 700 });
      rotuloEsquema(g, w);
    });
  }

  /* ==========================================================================
   * 10. SECCIÓN 6 — ¿QUÉ ES UN SISMO?
   * ========================================================================== */
  function seccionSismos(cuerpo, cx) {
    const s = seccion(cuerpo, {
      id: 'sismos', num: 6, icono: '🌎', kicker: 'Tierra que se mueve', titulo: '¿Qué es un sismo?',
      idea: `<p>Un sismo es la vibración del terreno cuando las rocas se rompen o deslizan de golpe en una falla. Desde el <b>hipocentro</b> salen ondas: las <b>P</b> (compresión, las más rápidas) y las <b>S</b> (corte, más lentas, no cruzan líquidos). La diferencia de llegada <b>S − P</b> revela la distancia.</p>
        <p>La <b>magnitud</b> mide la energía en la fuente; la escala es logarítmica: cada grado más libera ≈ <b>31,6 veces</b> más energía. Los sismos <b>no se pueden predecir</b>, pero sí podemos prepararnos.</p>`,
      formula: `<div class="ed-ecuacion">$$ t_S - t_P = d\\left(\\frac{1}{V_S} - \\frac{1}{V_P}\\right) $$</div>
        <ul class="ed-vars"><li>\\(V_P = ${tn(VP, 1)}\\ \\mathrm{km/s}\\), \\(V_S = ${tn(VS, 1)}\\ \\mathrm{km/s}\\) (promedios corticales supuestos); \\(d\\) en km, tiempos en s</li><li>Despejando: \\(d \\approx 8{,}4\\ \\mathrm{km/s}\\cdot\\left(t_S - t_P\\right)\\)</li></ul>
        <div class="ed-ecuacion ed-ec2">$$ \\begin{aligned} \\log_{10} E &= 1{,}5\\,M + 4{,}8 \\\\ \\frac{E(M+1)}{E(M)} &= 10^{1{,}5} \\approx 31{,}6 \\end{aligned} $$</div>
        <ul class="ed-vars"><li>\\(E\\) en julios (\\(\\mathrm{J}\\)); dos grados: \\(10^{3} = 1000\\) veces más energía</li></ul>`,
      sim: `<div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-alto2" role="img" aria-label="Ondas P y S que viajan desde el foco hasta Cartago y el sismograma que registran"></canvas></div>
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
      despues: `${tarjetaPlano('Tiempos de llegada de las ondas P y S', 'Arrastra el punto amarillo para mover a Cartago más cerca o más lejos del foco. La separación vertical entre las dos rectas es \\(t_S - t_P\\), que crece en proporción a la distancia: así se ubican los sismos con tres o más estaciones.')}
        <div class="ed-rejilla ed-rejilla-b">
          <div class="ed-tarjeta">
            <h3>💥 ¿Cuánta energía libera un sismo?</h3>
            <div class="ed-lienzo-caja"><canvas class="ed-lienzo ed-bajo" role="img" aria-label="Esferas cuyo volumen es proporcional a la energía de sismos de magnitud M−2, M−1 y M"></canvas></div>
            <div class="ed-controles">${deslizador('ed-mag', '📐 Magnitud M', 3, 9, 0.1, 6)}</div>
            <div class="ed-lecturas">
              <div><small>Energía radiada</small><b data-ed="E">—</b></div>
              <div><small>Equivale a</small><b data-ed="tnt">—</b></div>
              <div><small>Frente a M − 1</small><b>× ${num(10 ** 1.5, 1)}</b></div>
            </div>
            <p class="ed-nota-sim">El <b>volumen</b> de cada esfera es proporcional a la energía (\\(r \\propto E^{1/3}\\)): de una a la siguiente el volumen crece \\(\\times 31{,}6\\) y el radio \\(\\times 10^{0{,}5} \\approx 3{,}16\\). 1 t de TNT = 4,184 × 10⁹ J.</p>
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
    const st = { x: 100, z: 30, tau: 0, M: 6, Mvis: 6 };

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
      st.tau += dt * (Tmax / 6.5);                      // el recorrido completo dura ≈ 6,5 s reales
      if (st.tau > Tmax + Tmax * 0.25) st.tau = 0;      // pausa breve y repite
      const tau = Math.min(st.tau, Tmax);
      const arriba = h * 0.6, sup = 40, m = 36;
      const kmPx = Math.min((w - 2 * m) / Math.max(st.x, 20), (arriba - sup - 16) / Math.max(st.z, 10));
      const fx = m, fy = sup + st.z * kmPx, ex = fx, sx = fx + st.x * kmPx;
      // Corte del terreno
      const tierra = g.createLinearGradient(0, sup, 0, arriba);
      tierra.addColorStop(0, '#6b4f2c'); tierra.addColorStop(0.4, '#4a3a26'); tierra.addColorStop(1, '#2b2118');
      g.fillStyle = '#16314a'; g.fillRect(0, 0, w, sup);
      g.fillStyle = tierra; g.fillRect(0, sup, w, arriba - sup);
      g.fillStyle = '#3f7a4b'; g.fillRect(0, sup - 4, w, 4);
      // Frentes de onda (solo bajo la superficie)
      g.save(); g.beginPath(); g.rect(0, sup, w, arriba - sup); g.clip();
      const frente = (r, color, ancho) => { if (r <= 0) return; g.strokeStyle = color; g.lineWidth = ancho; g.beginPath(); g.arc(fx, fy, r * kmPx, 0, Math.PI * 2); g.stroke(); };
      frente(VP * tau, 'rgba(56,189,248,0.95)', 2.5); frente(VP * tau - 4, 'rgba(56,189,248,0.3)', 6);
      frente(VS * tau, 'rgba(249,115,22,0.95)', 3); frente(VS * tau - 3, 'rgba(249,115,22,0.3)', 7);
      g.restore();
      // Foco, epicentro y estación
      g.fillStyle = '#fde047'; g.beginPath(); g.arc(fx, fy, 6, 0, Math.PI * 2); g.fill();
      texto(g, `foco (${num(st.z, 0)} km)`, fx + 9, fy + 2, { tam: 10.5, peso: 700, sombra: true, color: '#fef08a' });
      g.fillStyle = '#fde047'; g.beginPath(); g.moveTo(ex, sup - 4); g.lineTo(ex - 6, sup - 14); g.lineTo(ex + 6, sup - 14); g.fill();
      texto(g, 'epicentro', ex, sup - 22, { tam: 10, alinear: 'center', color: '#fef08a' });
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(fx, fy); g.lineTo(sx, sup); g.stroke(); g.setLineDash([]);
      const temblor = tau >= k.ts ? 3 * Math.exp(-(tau - k.ts) * 0.6) * Math.sin(t * 60) : tau >= k.tp ? 1 * Math.sin(t * 70) : 0;
      g.fillStyle = '#e2e8f0'; g.fillRect(sx - 9 + temblor, sup - 16, 18, 12);
      g.fillStyle = '#b45309'; g.beginPath(); g.moveTo(sx - 11 + temblor, sup - 16); g.lineTo(sx + temblor, sup - 25); g.lineTo(sx + 11 + temblor, sup - 16); g.fill();
      texto(g, 'Cartago', sx, sup - 33, { tam: 11, peso: 800, alinear: 'center', color: '#fde68a', sombra: true });
      texto(g, `${num(k.d, 0)} km`, (fx + sx) / 2 + 6, (fy + sup) / 2 - 6, { tam: 10, color: '#e2e8f0', sombra: true });
      texto(g, '● P', w - 90, 14, { tam: 11, peso: 800, color: '#38bdf8' });
      texto(g, '● S', w - 50, 14, { tam: 11, peso: 800, color: '#fb923c' });
      texto(g, `t = ${num(tau, 1)} s`, 10, 14, { tam: 11, peso: 700, color: '#e2e8f0' });
      // ---- Sismograma ----
      const g0 = arriba + 10, g1 = h - 18, gm = (g0 + g1) / 2, X = (tt) => lerp(40, w - 14, tt / Tmax);
      g.fillStyle = '#0b1220'; g.fillRect(0, arriba, w, h - arriba);
      g.fillStyle = '#f8fafc'; g.fillRect(36, g0, w - 46, g1 - g0);
      g.strokeStyle = 'rgba(15,23,42,0.08)';
      for (let tt = 0; tt <= Tmax; tt += 5) { g.beginPath(); g.moveTo(X(tt), g0); g.lineTo(X(tt), g1); g.stroke(); }
      texto(g, 'sismograma', 4, g0 + 6, { tam: 9, color: '#94a3b8' });
      g.strokeStyle = '#0f172a'; g.lineWidth = 1.2; g.beginPath();
      const A = (g1 - g0) * 0.42;
      for (let tt = 0; tt <= tau; tt += Tmax / 900) {
        let y = 0.03 * Math.sin(tt * 37) * Math.sin(tt * 5.3);
        if (tt >= k.tp) y += 0.28 * Math.exp(-(tt - k.tp) * 0.5) * Math.sin((tt - k.tp) * 25);
        if (tt >= k.ts) y += 0.95 * Math.exp(-(tt - k.ts) * 0.3) * Math.sin((tt - k.ts) * 13) * Math.min(1, (tt - k.ts) * 3);
        tt ? g.lineTo(X(tt), gm - y * A) : g.moveTo(X(tt), gm - y * A);
      }
      g.stroke();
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
    cuerpo.appendChild(s);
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
  ];
  function seccionFuentes(cuerpo) {
    const s = document.createElement('section');
    s.id = 'educativo-fuentes';
    s.className = 'ed-sec ed-t-fuentes';
    s.innerHTML = `
      <header class="ed-sec-cab"><span class="ed-num" aria-hidden="true">7</span><div><p class="ed-kicker">📚 Para saber más</p><h2>Glosario y fuentes</h2></div></header>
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
            <li>Altitudes de referencia: cabecera de Cartago ≈ 917 m y cumbre del Nevado del Ruiz ≈ 5 321 m (valores de referencia del material de física del curso).</li>
            <li>Fórmulas: atmósfera isoterma (H ≈ 8 km); gradiente de 6,5 °C/km de la atmósfera estándar; Magnus (a = 17,62; b = 243,12 °C); Espy (125 m/°C); \\(\\log_{10}E = 1{,}5\\,M + 4{,}8\\); \\(V_P = 6{,}0\\) y \\(V_S = 3{,}5\\ \\mathrm{km/s}\\).</li>
          </ul>
          <p class="ed-nota-sim">Los dibujos de la ZCIT, del Pacífico y del día típico son <b>esquemas cualitativos</b> o <b>modelos ilustrativos</b>: sirven para entender, no para pronosticar.</p>
        </details>
      </div>`;
    cuerpo.appendChild(s);
  }

  /* ==========================================================================
   * 13. REGISTRO EN EL MARCO DE MODOS
   * ========================================================================== */
  const SECCIONES = [
    { id: 'portada', titulo: 'Inicio', icono: '🏠', f: seccionPortada },
    { id: 'aire', titulo: 'Presión', icono: '🎈', f: seccionAire },
    { id: 'humedad', titulo: 'Humedad', icono: '💧', f: seccionHumedad },
    { id: 'lluvia', titulo: 'Lluvias', icono: '🌧️', f: seccionLluvia },
    { id: 'enso', titulo: 'El Niño', icono: '🌊', f: seccionEnso },
    { id: 'sismos', titulo: 'Sismos', icono: '🌎', f: seccionSismos },
    { id: 'fuentes', titulo: 'Fuentes', icono: '📚', f: seccionFuentes },
  ];

  function render(cuerpo, cx) {
    cuerpo.classList.add('ed-cuaderno');
    SECCIONES.forEach((x) => {
      try { x.f(cuerpo, cx); }
      catch (e) {
        console.error(`[modo-educativo] sección ${x.id}:`, e);
        let sec = cuerpo.querySelector(`#educativo-${x.id}`);
        if (!sec) { sec = document.createElement('section'); sec.id = `educativo-${x.id}`; sec.className = 'ed-sec'; cuerpo.appendChild(sec); }
        const p = document.createElement('p'); p.className = 'ed-error';
        p.textContent = `No se pudo mostrar esta sección (${x.titulo}): ${e.message}`;
        sec.appendChild(p);
      }
    });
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
