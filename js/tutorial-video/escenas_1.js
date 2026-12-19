/**
 * escenas_1.js — Escenas animadas estilo Manim: Capítulos 1 a 5
 * Contrato:
 *  - Cada función draw(c, u, k, lt) usa solo k.b(i, f) y lt (nunca Date.now() ni segundos fijos).
 *  - Todo contenido visual importante queda en y <= 585 (franja de subtítulos >= 595).
 */
(function (root) {
  'use strict';

  const L = (typeof module !== 'undefined' && module.exports)
    ? require('./lib.js')
    : root.CV360_TUTORIAL_LIB;
  const { C, FONT_UI, FONT_MONO, vis, seg, ruta, clic, clamp, lerp } = L;

  const ESCENAS_1 = {
    // =========================================================================
    // CAPÍTULO 1 · Bienvenida y el territorio de Cartago (5 beats)
    // =========================================================================
    cap01(c, u, k, lt) {
      const m = L.ventana(c, { modo: 'ciudadano', tab: 'ia', sismos: true, columnas3d: true, lt });

      // Beat 0: Territorio — Cordilleras, subducción de Nazca y ríos La Vieja y Cauca
      const a0 = vis(u, k, 0, 1);
      if (a0 > 0.01) {
        L.resalta(c, m.cx - 100, m.cy - 90, 200, 180, a0, C.acento, lt);
        L.etiqueta(c, 'Cartago · 8 comunas (21,73 km²)', m.cx + 122, m.cy - 68, m.cx + 42, m.cy - 18, a0, C.acento);
        L.etiqueta(c, 'Ríos Cauca y La Vieja', m.cx - 140, m.cy + 88, m.cx - 58, m.cy + 46, a0, C.azul);
        L.etiqueta(c, 'Subducción placa de Nazca', m.cx + 122, m.cy + 74, m.cx + 52, m.cy + 34, a0, C.naranja);
      }

      // Beat 1: Fuentes dispersas (USGS, NOAA, IDEAM, Copernicus)
      const a1 = vis(u, k, 1, 2);
      if (a1 > 0.01) {
        const bx = 260, by = 220, bw = 610, bh = 250;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a1, titulo: '🌐 Datos científicos abiertos integrados en un solo lugar', borde: C.acento });
        const fuentes = [
          { n: 'USGS ComCat', d: '470 sismos M≥4 (1973–2026)', col: C.naranja },
          { n: 'NOAA CPC', d: '922 trimestres índice ONI', col: C.sol },
          { n: 'IDEAM Colombia', d: 'Normales Palmasola y Zaragoza', col: C.acento },
          { n: 'Copernicus + OSM', d: 'Caudal GloFAS y malla vial', col: C.azul }
        ];
        fuentes.forEach((f, idx) => {
          const fx = bx + 20 + (idx % 2) * 290;
          const fy = by + 56 + Math.floor(idx / 2) * 86;
          L.tarjeta(c, fx, fy, 276, 72, { alpha: a1, bg: 'rgba(15, 31, 46, 0.92)', borde: f.col });
          c.save();
          c.globalAlpha = a1;
          c.font = '700 14px ' + FONT_UI;
          c.fillStyle = f.col;
          c.textBaseline = 'top';
          c.fillText(f.n, fx + 14, fy + 14);
          c.font = '500 12px ' + FONT_UI;
          c.fillStyle = C.texto;
          c.fillText(f.d, fx + 14, fy + 38);
          c.restore();
        });
      }

      // Beat 2: La emergencia en silencio (inclusión)
      const a2 = vis(u, k, 2, 3);
      if (a2 > 0.01) {
        const bx = 300, by = 235, bw = 540, bh = 210;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a2, titulo: '🔇 ¿Y si usted no puede oír la sirena?', borde: C.sol });
        c.save();
        c.globalAlpha = a2;
        L.textoWrap(c, 'Sirenas, radio y perifoneo dependen del oído. Para una estudiante o un vecino sordo, el simulacro y la emergencia ocurren en silencio.', bx + 20, by + 54, bw - 40, 22, { font: '500 15px ' + FONT_UI });
        L.badge(c, bx + 20, by + 150, 'SOLUCIÓN: ALERTA VISUAL + PICTOGRAMAS + VOZ', 'sim', false);
        c.restore();
      }

      // Beat 3: Dos tiempos — Aprender antes -> Actuar durante
      const a3 = vis(u, k, 3, 4);
      if (a3 > 0.01) {
        L.tarjeta(c, 265, 240, 280, 190, { alpha: a3, titulo: '📚 1. Aprender antes', borde: C.acento });
        L.tarjeta(c, 595, 240, 280, 190, { alpha: a3, titulo: '🚨 2. Actuar durante', borde: C.acento2 });
        c.save();
        c.globalAlpha = a3;
        L.textoWrap(c, 'Cuaderno interactivo, laboratorio científico, Python en el navegador, juegos ICFES y guía docente.', 283, 290, 244, 21, { font: '500 13.5px ' + FONT_UI });
        L.textoWrap(c, 'Evacuación animada, alerta visual SeñaSegura, auxilio por voz y aviso rápido por WhatsApp o SMS.', 613, 290, 244, 21, { font: '500 13.5px ' + FONT_UI });
        // Flecha entre tarjetas
        c.strokeStyle = C.sol;
        c.lineWidth = 3;
        c.beginPath(); c.moveTo(552, 335); c.lineTo(586, 335); c.stroke();
        c.beginPath(); c.moveTo(578, 328); c.lineTo(588, 335); c.lineTo(578, 342); c.stroke();
        c.restore();
      }

      // Beat 4: Cabecera con los 4 modos y acciones
      const a4 = vis(u, k, 4, null);
      if (a4 > 0.01) {
        L.resalta(c, m.modoBoxes.ciudadano.x - 4, m.modoBoxes.ciudadano.y - 2, 435, 34, a4, C.acento, lt);
        L.etiqueta(c, '4 modos: Ciudadano · Educativo · Científico · Docente', 340, 192, 515, 134, a4, C.acento);
        const [cx, cy] = ruta(u, [
          [k.b(4, 0.0), m.modoBoxes.ciudadano.x + 30, m.modoBoxes.ciudadano.y + 14],
          [k.b(4, 0.45), m.modoBoxes.docente.x + 40, m.modoBoxes.docente.y + 14],
          [k.b(4, 0.85), m.accBoxes.sena.x + 40, m.accBoxes.sena.y + 14]
        ]);
        L.cursor(c, cx, cy, clic(u, k.b(4, 0.86)), a4);
      }
    },

    // =========================================================================
    // CAPÍTULO 2 · Mapa 3D, capas y sismos reales (5 beats)
    // =========================================================================
    cap02(c, u, k, lt) {
      const anioAnim = u >= k.b(3, 0)
        ? Math.round(lerp(2026, 2050, seg(u, k.b(3, 0.08), k.b(3, 0.72))))
        : 2026;
      const m = L.ventana(c, { modo: 'ciudadano', tab: 'datos', sismos: true, columnas3d: u >= k.b(2, 0), anio: anioAnim, lt });

      // Beat 0: Territorio oficial (8 comunas, 213 barrios, 26 colegios)
      const a0 = vis(u, k, 0, 1);
      if (a0 > 0.01) {
        L.resalta(c, m.cx - 86, m.cy - 64, 174, 146, a0, C.acento, lt);
        L.etiqueta(c, '8 comunas · 213 barrios · 26 colegios · 16 vecinos', m.cx - 180, m.cy - 102, m.cx - 24, m.cy - 44, a0, C.acento);
      }

      // Beat 1: Panel izquierdo Capas y 7 mapas base
      const a1 = vis(u, k, 1, 2);
      if (a1 > 0.01) {
        L.resalta(c, m.capasBox.x, m.capasBox.y, m.capasBox.w, 165, a1, C.acento, lt);
        L.tarjeta(c, 265, 225, 320, 145, { alpha: a1, titulo: '🗺️ 7 mapas base + Relieve 3D', borde: C.azul });
        c.save();
        c.globalAlpha = a1;
        L.textoWrap(c, 'Vías · Satélite · Híbrido · Calles OSM · Calles Esri · Topográfico · Oscuro, con tooltips interactivos.', 281, 270, 288, 20, { font: '500 13px ' + FONT_UI });
        c.restore();
        const [cx, cy] = ruta(u, [
          [k.b(1, 0.0), m.capasBox.x + 80, m.capasBox.y + 42],
          [k.b(1, 0.5), m.capasBox.x + 80, m.capasBox.y + 120]
        ]);
        L.cursor(c, cx, cy, clic(u, k.b(1, 0.52)), a1);
      }

      // Beat 2: 470 sismos USGS desde 1973 coloreados por profundidad
      const a2 = vis(u, k, 2, 3);
      if (a2 > 0.01) {
        L.tarjeta(c, 255, 220, 445, 165, { alpha: a2, titulo: '🌋 470 sismos observados (1973–2026)', etq: { texto: 'Observado', tipo: 'obs' }, borde: C.naranja });
        c.save();
        c.globalAlpha = a2;
        L.textoWrap(c, 'Radio de 200 km alrededor de Cartago (M ≥ 4,0 · USGS ComCat): 223 superficiales (<70 km) y 247 intermedios (70–300 km).', 271, 268, 412, 20, { font: '500 13px ' + FONT_UI });
        L.formula(c, [{ v: 'h' }, { op: '→' }, { n: '0–35', color: C.rojo }, { t: ' · ' }, { n: '35–70', color: C.sol }, { t: ' · ' }, { n: '70–150', color: C.lima }, { u: ' km' }], 271, 352, { size: 14 });
        c.restore();
      }

      // Beat 3: Filtro de años hasta 2050 + Probabilidad de Poisson
      const a3 = vis(u, k, 3, 4);
      if (a3 > 0.01) {
        L.resalta(c, m.capasBox.x + 6, m.capasBox.y + 166, m.capasBox.w - 12, 118, a3, C.acento2, lt);
        L.tarjeta(c, 265, 225, 380, 175, { alpha: a3, titulo: '📊 Estimación de Poisson hasta ' + anioAnim, etq: { texto: 'Modelo', tipo: 'mod' }, borde: C.acento2 });
        c.save();
        c.globalAlpha = a3;
        L.formula(c, [{ v: 'P' }, { t: '(N ≥ 1)' }, { op: '=' }, { n: '1 − e' }, { sup: '−λ·Δt' }], 285, 286, { size: 20 });
        L.textoWrap(c, 'Para M ≥ 6,0 (tasa λ̂ = 0,204/año): en 10 años P(≥1) = 85,9 %. Es estadística a largo plazo, nunca predicción de fecha.', 281, 320, 346, 20, { font: '500 13px ' + FONT_UI });
        c.restore();
      }

      // Beat 4: Las 4 etiquetas de transparencia científica
      const a4 = vis(u, k, 4, null);
      if (a4 > 0.01) {
        const bx = 265, by = 230, bw = 590, bh = 185;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a4, titulo: '🛡️ Honestidad científica en cada cifra', borde: C.acento });
        c.save();
        c.globalAlpha = a4;
        const rows = [
          ['Observado', 'obs', 'Catálogo USGS, ONI de NOAA, cartografía Gobernación e IDEAM'],
          ['Pronóstico', 'pro', 'Tiempo atmosférico a 7 días vía Open-Meteo'],
          ['Modelo', 'mod', 'Caudal Copernicus GloFAS, AR(6) y placa 3D ajustada'],
          ['Simulación', 'sim', 'Ondas P/S homogéneas, evacuación Monte Carlo y alertas']
        ];
        rows.forEach((r, idx) => {
          const ry = by + 54 + idx * 30;
          L.badge(c, bx + 18, ry, r[0], r[1], false);
          c.font = '500 12.5px ' + FONT_UI;
          c.fillStyle = C.texto;
          c.textBaseline = 'middle';
          c.fillText(r[2], bx + 130, ry + 10);
        });
        c.restore();
      }
    },

    // =========================================================================
    // CAPÍTULO 3 · VIVA IA: intérprete científico con herramientas (4 beats)
    // =========================================================================
    cap03(c, u, k, lt) {
      const m = L.ventana(c, { modo: 'ciudadano', tab: 'ia', sismos: true, lt });

      // Contenido simulado del panel derecho ✨ IA
      const dx = m.derBox.x + 12, dy = m.derBox.y + 44, dw = m.derBox.w - 24;
      c.save();
      // Mensaje del usuario
      L.rrect(c, dx + 26, dy + 4, dw - 26, 48, 10);
      c.fillStyle = 'rgba(45, 212, 191, 0.16)';
      c.fill();
      c.strokeStyle = 'rgba(45, 212, 191, 0.35)';
      c.stroke();
      L.textoWrap(c, '«Muéstrame el sismo de Armenia 1999 y simula cómo llegan las ondas»', dx + 34, dy + 12, dw - 42, 16, { font: '600 11px ' + FONT_UI, color: '#e2e8f0' });

      // Chips de herramientas llamadas por VIVA IA
      const aTools = seg(u, k.b(0, 0.25), k.b(0, 0.75));
      if (aTools > 0.01) {
        c.globalAlpha = aTools;
        const tools = ['⚙ buscar_sismos', '⚙ volar_a', '⚙ simular_ondas'];
        let tx = dx;
        tools.forEach((tl) => {
          c.font = '600 9.5px ' + FONT_MONO;
          const tw = c.measureText(tl).width + 12;
          L.rrect(c, tx, dy + 62, tw, 20, 6);
          c.fillStyle = 'rgba(167, 139, 250, 0.22)';
          c.fill();
          c.strokeStyle = 'rgba(167, 139, 250, 0.55)';
          c.stroke();
          c.fillStyle = '#ddd6fe';
          c.textBaseline = 'middle';
          c.fillText(tl, tx + 6, dy + 72);
          tx += tw + 5;
        });
      }

      // Respuesta de VIVA IA con citas verificables
      const aResp = seg(u, k.b(1, 0.2), k.b(1, 0.8));
      if (aResp > 0.01) {
        c.globalAlpha = aResp;
        L.rrect(c, dx, dy + 92, dw, 178, 10);
        c.fillStyle = 'rgba(15, 31, 46, 0.92)';
        c.fill();
        c.strokeStyle = C.borde;
        c.stroke();
        c.font = '700 11px ' + FONT_UI;
        c.fillStyle = C.acento;
        c.textBaseline = 'top';
        c.fillText('✨ VIVA IA · Fuente: USGS ComCat', dx + 10, dy + 102);
        L.textoWrap(c, 'Armenia (25 ene 1999): Mw 6,1, profundidad 17,0 km, a 38,0 km de Cartago (hipocentral 41,6 km). Modelo homogéneo: Onda P en 6,9 s, Onda S en 11,9 s (S−P = 5,0 s).', dx + 10, dy + 122, dw - 20, 16, { font: '500 11px ' + FONT_UI });
        // Botones de acción en respuesta
        c.font = '600 10px ' + FONT_UI;
        c.fillStyle = C.suave;
        c.fillText('⤢ Ampliar   📋 Copiar   🔊 Leer en voz alta', dx + 10, dy + 248);
      }
      c.restore();

      // Beat 0: Foco en VIVA IA + 14 herramientas
      const a0 = vis(u, k, 0, 1);
      if (a0 > 0.01) {
        L.resalta(c, m.derBox.x, m.derBox.y, m.derBox.w, m.derBox.h, a0, C.acento2, lt);
        L.etiqueta(c, '14 herramientas conectadas a datos reales', 575, 250, m.derBox.x, 250, a0, C.acento2);
      }

      // Beats 1 y 2: Animación en vivo de ondas P (turquesa) y S (rojo) desde Armenia hacia Cartago
      const aWaves = vis(u, k, 1, 3);
      if (aWaves > 0.01) {
        const ax = m.cx + 118, ay = m.cy + 44; // Epicentro Armenia
        const pProg = clamp((u - k.b(1, 0.35)) / Math.max(k.b(2, 0.9) - k.b(1, 0.35), 0.01), 0, 1);
        const rP = pProg * 185;
        const rS = pProg * 108;
        c.save();
        c.globalAlpha = aWaves;
        // Onda P
        c.beginPath(); c.arc(ax, ay, rP, 0, Math.PI * 2);
        c.strokeStyle = C.acento; c.lineWidth = 2.6; c.stroke();
        // Onda S
        c.beginPath(); c.arc(ax, ay, rS, 0, Math.PI * 2);
        c.strokeStyle = C.rojo; c.lineWidth = 3.2; c.stroke();
        // Línea epicentro -> Cartago
        c.setLineDash([5, 4]);
        c.strokeStyle = C.sol; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(ax, ay); c.lineTo(m.cx, m.cy); c.stroke();
        c.setLineDash([]);
        c.restore();

        // Tarjeta de cálculo físico en Beat 2
        const a2 = vis(u, k, 2, 3);
        if (a2 > 0.01) {
          L.tarjeta(c, 260, 215, 345, 160, { alpha: a2, titulo: '🌊 Ondas P y S · Armenia 1999', etq: { texto: 'Simulación', tipo: 'sim' }, borde: C.rojo });
          c.save();
          c.globalAlpha = a2;
          L.formula(c, [{ v: 'd' }, { sub: 'hip' }, { op: '=' }, { n: '41,6' }, { u: ' km' }, { t: '  (epi 38,0 km)' }], 276, 270, { size: 16 });
          L.formula(c, [{ v: 't' }, { sub: 'P' }, { op: '=' }, { n: '6,9' }, { u: ' s' }, { t: '   ·   ' }, { v: 't' }, { sub: 'S' }, { op: '=' }, { n: '11,9' }, { u: ' s' }], 276, 304, { size: 17 });
          L.formula(c, [{ v: 'V' }, { sub: 'P' }, { op: '=' }, { n: '6,0' }, { u: ' km/s' }, { t: '  ·  ' }, { v: 'V' }, { sub: 'S' }, { op: '=' }, { n: '3,5' }, { u: ' km/s' }], 276, 340, { size: 14 });
          c.restore();
        }
      }

      // Beat 3: Privacidad y clave local
      const a3 = vis(u, k, 3, null);
      if (a3 > 0.01) {
        L.resalta(c, m.accBoxes.ia.x, m.accBoxes.ia.y, m.accBoxes.ia.w, m.accBoxes.ia.h, a3, C.sol, lt);
        L.tarjeta(c, 265, 240, 390, 140, { alpha: a3, titulo: '🔑 Clave gratuita y privacidad total', borde: C.sol });
        c.save();
        c.globalAlpha = a3;
        L.textoWrap(c, 'Compatible con Google AI Studio (Gemini), Groq y Mistral. Su clave se guarda solo en localStorage; su ubicación nunca se envía a la IA.', 281, 286, 358, 20, { font: '500 13px ' + FONT_UI });
        c.restore();
      }
    },

    // =========================================================================
    // CAPÍTULO 4 · Indicadores en vivo, Datos y Ciencia (4 beats)
    // =========================================================================
    cap04(c, u, k, lt) {
      const m = L.ventana(c, { modo: 'ciudadano', tab: u >= k.b(2, 0) ? 'ciencia' : 'datos', sismos: true, lt });

      // Beat 0: Foco en las 4 tarjetas arrastrables superiores
      const a0 = vis(u, k, 0, 1);
      if (a0 > 0.01) {
        const x0 = m.indBoxes[0].x, y0 = m.indBoxes[0].y;
        const wAll = m.indBoxes[3].x + m.indBoxes[3].w - x0;
        L.resalta(c, x0, y0, wAll, m.indBoxes[0].h, a0, C.acento, lt);
        L.etiqueta(c, 'Tarjetas arrastrables y plegables con fuente en vivo', 340, 232, x0 + wAll / 2, y0 + m.indBoxes[0].h + 4, a0, C.acento);
      }

      // Beat 1: Gráfica ONI histórico NOAA (SON 2026 = +2,73 °C)
      const a1 = vis(u, k, 1, 2);
      if (a1 > 0.01) {
        const bx = 250, by = 215, bw = 640, bh = 325;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a1, titulo: '🌡️ Índice ONI de El Niño / La Niña (NOAA CPC · 1950–2026)', etq: { texto: 'Observado', tipo: 'obs' }, borde: C.naranja });
        const gx = bx + 54, gy = by + 64, gw = bw - 84, gh = 175;
        c.save();
        c.globalAlpha = a1;
        L.ejes(c, gx, gy, gw, gh, { xlabel: 'Año (1950 → 2026)', ylabel: 'ONI (°C)' });
        // Banda neutra ±0,5 °C
        const y0 = gy + gh * 0.56;
        c.fillStyle = 'rgba(148, 163, 184, 0.10)';
        c.fillRect(gx, y0 - 16, gw, 32);
        // Curva representativa histórica culminando en +2,73 °C
        const vals = [-1.1, 0.8, -0.9, 1.5, -1.4, 2.2, -1.6, 2.4, -1.5, 1.2, 2.6, -1.3, 1.8, 2.73];
        const pts = vals.map((v, idx) => [
          gx + (gw * idx) / (vals.length - 1),
          y0 - v * 29
        ]);
        L.curva(c, pts, seg(u, k.b(1, 0.08), k.b(1, 0.72)), C.naranja, 3);
        // Punto máximo SON 2026
        const last = pts[pts.length - 1];
        c.beginPath(); c.arc(last[0], last[1], 6, 0, Math.PI * 2);
        c.fillStyle = C.rojo; c.fill();
        L.etiqueta(c, 'SON 2026: +2,73 °C (#1 histórico)', last[0] - 240, last[1] + 6, last[0], last[1], seg(u, k.b(1, 0.6), k.b(1, 0.85)), C.rojo);
        L.textoWrap(c, '922 trimestres observados · 25 episodios El Niño y 21 La Niña (umbral ±0,5 °C durante ≥ 5 trimestres).', bx + 20, by + 278, bw - 40, 18, { font: '500 12.5px ' + FONT_UI, color: C.suave });
        c.restore();
      }

      // Beat 2: Pestaña Ciencia — 7 guías temáticas
      const a2 = vis(u, k, 2, 3);
      if (a2 > 0.01) {
        L.resalta(c, m.tabBoxes.ciencia.x, m.tabBoxes.ciencia.y, m.tabBoxes.ciencia.w, m.tabBoxes.ciencia.h, a2, C.acento, lt);
        const bx = 250, by = 220, bw = 620, bh = 290;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a2, titulo: '🔬 7 guías científicas con fuentes oficiales', borde: C.acento });
        const temas = [
          '🌎 Sismos y terremotos', '🪨 Fallas geológicas cerca de Cartago',
          '🌡️ El Niño y La Niña', '🌬️ Vendavales',
          '⛰️ Deslizamientos de tierra', '🌊 Crecientes e inundaciones',
          '☀️ Calor y radiación ultravioleta'
        ];
        c.save();
        c.globalAlpha = a2;
        temas.forEach((t, idx) => {
          const tx = bx + 20 + (idx % 2) * 295;
          const ty = by + 56 + Math.floor(idx / 2) * 52;
          L.rrect(c, tx, ty, 280, 40, 9);
          c.fillStyle = 'rgba(15, 31, 46, 0.90)';
          c.fill();
          c.strokeStyle = C.borde;
          c.stroke();
          c.font = '600 13px ' + FONT_UI;
          c.fillStyle = C.texto;
          c.textBaseline = 'middle';
          c.fillText(t, tx + 14, ty + 20);
        });
        c.restore();
      }

      // Beat 3: Laboratorio de energía sísmica (San José del Palmar M 7,4 vs Armenia M 6,1)
      const a3 = vis(u, k, 3, null);
      if (a3 > 0.01) {
        const bx = 245, by = 215, bw = 650, bh = 330;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a3, titulo: '⚡ Laboratorio de energía sísmica radiada', etq: { texto: 'Simulación educativa', tipo: 'sim' }, borde: C.acento2 });
        c.save();
        c.globalAlpha = a3;
        L.formula(c, [{ t: 'log' }, { sub: '10' }, { t: '(' }, { v: 'E' }, { t: ' / J) ≈ ' }, { n: '1,5' }, { op: '·' }, { v: 'M' }, { sub: 'w' }, { op: '+' }, { n: '4,8' }], bx + 24, by + 76, { size: 22 });

        const pBar = seg(u, k.b(3, 0.15), k.b(3, 0.72));
        // Barra Armenia 1999 M 6,1
        c.font = '700 13px ' + FONT_UI;
        c.fillStyle = C.texto;
        c.textBaseline = 'top';
        c.fillText('Armenia (1999) · Mw 6,1  →  8,91 × 10¹³ J (21,3 kt TNT)', bx + 24, by + 126);
        L.rrect(c, bx + 24, by + 150, Math.max(12, 34 * pBar), 28, 6);
        c.fillStyle = C.sol; c.fill();

        // Barra San José del Palmar 2026 M 7,4
        c.fillStyle = C.texto;
        c.fillText('San José del Palmar (2026) · Mw 7,4  →  7,94 × 10¹⁵ J (1,90 Mt TNT)', bx + 24, by + 200);
        L.rrect(c, bx + 24, by + 224, Math.max(12, 580 * pBar), 28, 6);
        const gb = c.createLinearGradient(bx + 24, 0, bx + 604, 0);
        gb.addColorStop(0, C.naranja); gb.addColorStop(1, C.rojo);
        c.fillStyle = gb; c.fill();

        L.badge(c, bx + 24, by + 276, '89,1 VECES MÁS ENERGÍA RADIADA (+1,3 DE MAGNITUD)', 'alerta', false);
        c.restore();
      }
    },

    // =========================================================================
    // CAPÍTULO 5 · Simulador de evacuación y movilidad (4 beats)
    // =========================================================================
    cap05(c, u, k, lt) {
      const m = L.ventana(c, { modo: 'ciudadano', tab: 'evac', sismos: false, ind: false, lt });

      // Ruta animada sobre el mapa (Colegio -> Parque seguro)
      const p0 = [m.cx - 88, m.cy - 48];
      const p1 = [m.cx - 22, m.cy - 34];
      const p2 = [m.cx + 14, m.cy + 18];
      const p3 = [m.cx + 96, m.cy + 42];
      const routePts = [p0, p1, p2, p3];

      // Beat 0: Escenario y origen/destino
      const a0 = vis(u, k, 0, 1);
      if (a0 > 0.01) {
        L.resalta(c, m.tabBoxes.evac.x, m.tabBoxes.evac.y, m.tabBoxes.evac.w, m.tabBoxes.evac.h, a0, C.rojo, lt);
        L.tarjeta(c, m.derBox.x + 12, m.derBox.y + 46, m.derBox.w - 24, 240, { alpha: a0, titulo: '🚨 Simulador de evacuación', borde: C.rojo });
        c.save();
        c.globalAlpha = a0;
        L.textoWrap(c, '1. Escenario: 🌎 Sismo · 🌊 Inundación\n2. Partida: Mi ubicación · Casa · Colegio Nacional Académico\n3. Destino: 🛟 Sitio seguro (espacio abierto POT)', m.derBox.x + 24, m.derBox.y + 92, m.derBox.w - 48, 22, { font: '500 12px ' + FONT_UI });
        c.restore();
      }

      // Beat 1: 4 modos de transporte y auditoría de 561 vías oneway
      const a1 = vis(u, k, 1, 2);
      if (a1 > 0.01) {
        const bx = 250, by = 205, bw = 620, bh = 250;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a1, titulo: '🚦 4 modos de movilidad + Auditoría vial OSM', borde: C.acento });
        const modos = [
          ['🚶 A pie', 'Weidmann · 1,34 m/s'],
          ['🚲 Bici', '0,4× congestión'],
          ['🏍️ Moto', '0,6× congestión'],
          ['🚗 Carro', 'Tope 50 km/h · BPR']
        ];
        c.save();
        c.globalAlpha = a1;
        modos.forEach((md, idx) => {
          const mx = bx + 20 + idx * 148;
          L.rrect(c, mx, by + 60, 136, 86, 10);
          c.fillStyle = 'rgba(15, 31, 46, 0.94)';
          c.fill();
          c.strokeStyle = C.bordeFuerte; c.stroke();
          c.font = '700 14px ' + FONT_UI; c.fillStyle = C.blanco; c.textBaseline = 'top';
          c.fillText(md[0], mx + 12, by + 76);
          c.font = '500 11px ' + FONT_UI; c.fillStyle = C.acento;
          c.fillText(md[1], mx + 12, by + 108);
        });
        L.badge(c, bx + 20, by + 172, 'VERIFICACIÓN ANTI-CONTRAVÍA: 561 VÍAS ONEWAY DE CARTAGO', 'obs', false);
        c.restore();
      }

      // Beat 2: Ecuaciones Weidmann + BPR + Monte Carlo P10–P50–P90
      const a2 = vis(u, k, 2, 3);
      if (a2 > 0.01) {
        const bx = 248, by = 205, bw = 640, bh = 315;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a2, titulo: '📐 Física de tráfico y Monte Carlo (N = 500)', etq: { texto: 'Modelo', tipo: 'mod' }, borde: C.acento2 });
        c.save();
        c.globalAlpha = a2;
        L.formula(c, [{ t: 'Weidmann:  ' }, { v: 'v' }, { t: '(ρ)' }, { op: '=' }, { v: 'v' }, { sub: '0' }, { t: '[1 − exp(−γ(1/ρ − 1/ρ' }, { sub: 'max' }, { t: '))]' }], bx + 22, by + 74, { size: 16 });
        L.formula(c, [{ t: 'BPR:  ' }, { v: 'F' }, { op: '=' }, { n: '1' }, { op: '+' }, { n: '0,15' }, { op: '·' }, { v: 'x' }, { sup: '4' }, { t: '   +   obstrucciones Poisson' }], bx + 22, by + 114, { size: 16 });
        // Distribución P10 / P50 / P90
        const gx = bx + 44, gy = by + 158, gw = 540, gh = 110;
        L.ejes(c, gx, gy, gw, gh, { xlabel: 'Tiempo de evacuación (min)', ylabel: 'Densidad' });
        const pts = [];
        for (let i = 0; i <= 40; i++) {
          const t = i / 40;
          const yv = Math.exp(-Math.pow((t - 0.44) / 0.19, 2));
          pts.push([gx + t * gw, gy + gh - yv * (gh - 12)]);
        }
        L.curva(c, pts, seg(u, k.b(2, 0.15), k.b(2, 0.72)), C.acento, 3);
        const marks = [[0.24, 'P10', C.verde], [0.44, 'P50', C.sol], [0.70, 'P90', C.rojo]];
        marks.forEach((mk) => {
          const mx = gx + mk[0] * gw;
          c.strokeStyle = mk[2]; c.setLineDash([4, 3]); c.lineWidth = 1.6;
          c.beginPath(); c.moveTo(mx, gy + 12); c.lineTo(mx, gy + gh); c.stroke();
          c.setLineDash([]);
          c.font = '700 12px ' + FONT_MONO; c.fillStyle = mk[2];
          c.fillText(mk[1], mx - 12, gy + 2);
        });
        c.restore();
      }

      // Beat 3: Animación del vehículo orientado + guía paso a paso + brújula
      const a3 = vis(u, k, 3, null);
      if (a3 > 0.01) {
        const prog = seg(u, k.b(3, 0.05), k.b(3, 0.85));
        c.save();
        c.globalAlpha = a3;
        L.curva(c, routePts, prog, C.acento, 5);
        // Marcador partida y llegada
        c.beginPath(); c.arc(p0[0], p0[1], 8, 0, Math.PI * 2); c.fillStyle = C.sol; c.fill();
        c.beginPath(); c.arc(p3[0], p3[1], 10, 0, Math.PI * 2); c.fillStyle = C.verde; c.fill();
        L.etiqueta(c, '🏫 Colegio Nacional Académico', p0[0] - 200, p0[1] - 46, p0[0], p0[1], a3, C.sol);
        L.etiqueta(c, '🛟 Parque seguro (POT)', p3[0] + 22, p3[1] + 54, p3[0], p3[1], a3, C.verde);

        // Posición interpolada del vehículo
        const segIdx = Math.min(2, Math.floor(prog * 3));
        const sf = prog * 3 - segIdx;
        const vx = lerp(routePts[segIdx][0], routePts[segIdx + 1][0], sf);
        const vy = lerp(routePts[segIdx][1], routePts[segIdx + 1][1], sf);
        c.beginPath(); c.arc(vx, vy, 11, 0, Math.PI * 2);
        c.fillStyle = C.blanco; c.fill();
        c.strokeStyle = C.acento; c.lineWidth = 3; c.stroke();

        // HUD flotante con brújula
        L.tarjeta(c, m.derBox.x + 12, m.derBox.y + 46, m.derBox.w - 24, 155, { alpha: a3, titulo: '🧭 Guía en vivo · Brújula', borde: C.acento });
        L.textoWrap(c, 'Distancia restante: ' + Math.round((1 - prog) * 620) + ' m\nDirección: Sureste hacia zona abierta\nEn celular: brújula en tiempo real.', m.derBox.x + 24, m.derBox.y + 92, m.derBox.w - 48, 22, { font: '600 12px ' + FONT_MONO, color: C.acento });
        c.restore();
      }
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ESCENAS_1;
  }
  if (root) {
    root.CV360_TUTORIAL_ESCENAS = Object.assign(root.CV360_TUTORIAL_ESCENAS || {}, ESCENAS_1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
