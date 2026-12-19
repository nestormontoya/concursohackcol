/**
 * escenas_2.js — Escenas animadas estilo Manim: Capítulos 6 a 10
 * Contrato:
 *  - Sincronización exclusivamente con k.b(i, f) y lt.
 *  - Todo contenido visual importante en y <= 585 (franja de subtítulos >= 595).
 */
(function (root) {
  'use strict';

  const L = (typeof module !== 'undefined' && module.exports)
    ? require('./lib.js')
    : root.CV360_TUTORIAL_LIB;
  const { C, FONT_UI, FONT_MONO, vis, seg, ruta, clic, clamp, lerp } = L;

  const ESCENAS_2 = {
    // =========================================================================
    // CAPÍTULO 6 · SeñaSegura: inclusión para personas sordas (5 beats)
    // =========================================================================
    cap06(c, u, k, lt) {
      const m = L.ventana(c, { modo: 'ciudadano', tab: 'evac', sismos: false, ind: false, lt });

      // Beat 0: Botón SeñaSegura y propósito inclusivo
      const a0 = vis(u, k, 0, 1);
      if (a0 > 0.01) {
        L.resalta(c, m.accBoxes.sena.x, m.accBoxes.sena.y, m.accBoxes.sena.w, m.accBoxes.sena.h, a0, C.sol, lt);
        L.tarjeta(c, 260, 210, 620, 185, { alpha: a0, titulo: '🤟 SeñaSegura · Emergencias sin silencio', borde: C.sol });
        c.save();
        c.globalAlpha = a0;
        L.textoWrap(c, 'Se abre desde la cabecera o se acopla automáticamente al simulacro de evacuación escolar. Pensada para estudiantes y ciudadanos sordos o con baja audición.', 278, 258, 584, 22, { font: '500 14.5px ' + FONT_UI });
        c.restore();
      }

      // Beat 1: Alerta visual accesible de alto contraste sin destellos + 3 pictogramas
      const a1 = vis(u, k, 1, 2);
      if (a1 > 0.01) {
        const bx = 230, by = 185, bw = 820, bh = 375;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a1, bg: 'rgba(20, 10, 14, 0.96)', borde: C.rojo, lw: 3 });
        c.save();
        c.globalAlpha = a1;
        // Encabezado Nivel 3 de 3 · PELIGRO ALTO (color + forma + texto, SIN destellos)
        L.rrect(c, bx + 20, by + 18, bw - 40, 54, 10);
        c.fillStyle = '#991b1b'; c.fill();
        c.strokeStyle = '#fca5a5'; c.lineWidth = 2; c.stroke();
        c.font = '800 20px ' + FONT_UI; c.fillStyle = '#ffffff'; c.textBaseline = 'middle';
        c.fillText('▲ NIVEL 3 DE 3 · PELIGRO ALTO · SISMO SIMULADO (SIN DESTELLOS)', bx + 38, by + 45);

        // 3 pictogramas vectoriales grandes: Agáchate · Cúbrete · Sujétate
        const pasos = [
          { n: '1. AGÁCHATE', d: 'Baja al suelo sobre manos y rodillas', col: C.sol },
          { n: '2. CÚBRETE', d: 'Protege cabeza y cuello bajo una mesa', col: C.acento },
          { n: '3. SUJÉTATE', d: 'Mantente firme hasta que pase el sismo', col: C.azul }
        ];
        pasos.forEach((p, idx) => {
          const px = bx + 24 + idx * 262;
          const py = by + 92;
          L.rrect(c, px, py, 246, 200, 12);
          c.fillStyle = 'rgba(15, 28, 42, 0.95)'; c.fill();
          c.strokeStyle = p.col; c.lineWidth = 2; c.stroke();
          // Ilustración geométrica clara de postura
          c.strokeStyle = p.col; c.lineWidth = 4; c.lineCap = 'round';
          const ix = px + 123, iy = py + 72;
          c.beginPath(); c.arc(ix, iy - 24, 12, 0, Math.PI * 2); c.stroke();
          if (idx === 0) {
            c.beginPath(); c.moveTo(ix, iy - 10); c.lineTo(ix - 18, iy + 18); c.lineTo(ix + 16, iy + 28); c.stroke();
          } else if (idx === 1) {
            c.beginPath(); c.moveTo(ix - 40, iy - 42); c.lineTo(ix + 40, iy - 42); c.stroke(); // mesa
            c.beginPath(); c.moveTo(ix - 36, iy - 42); c.lineTo(ix - 36, iy + 30); c.moveTo(ix + 36, iy - 42); c.lineTo(ix + 36, iy + 30); c.stroke();
            c.beginPath(); c.moveTo(ix, iy - 10); c.lineTo(ix - 14, iy + 22); c.lineTo(ix + 16, iy + 22); c.stroke();
          } else {
            c.beginPath(); c.moveTo(ix - 34, iy - 38); c.lineTo(ix + 34, iy - 38); c.stroke();
            c.beginPath(); c.moveTo(ix - 30, iy - 38); c.lineTo(ix - 30, iy + 30); c.stroke();
            c.beginPath(); c.moveTo(ix - 8, iy - 8); c.lineTo(ix - 28, iy - 16); c.moveTo(ix - 8, iy - 8); c.lineTo(ix + 12, iy + 24); c.stroke();
          }
          c.font = '800 15px ' + FONT_UI; c.fillStyle = C.blanco; c.textAlign = 'center';
          c.fillText(p.n, ix, py + 138);
          c.font = '500 11.5px ' + FONT_UI; c.fillStyle = C.texto;
          c.fillText(p.d, ix, py + 166);
        });
        c.textAlign = 'left';
        L.badge(c, bx + 24, by + 318, 'VIBRACIÓN TÁCTIL + ALTO CONTRASTE WCAG AAA + BOTÓN «YA PASÓ · CERRAR»', 'sim', false);
        c.restore();
      }

      // Beat 2: Auxilio — pictograma -> voz en alta + voz del rescatista -> texto grande
      const a2 = vis(u, k, 2, 3);
      if (a2 > 0.01) {
        L.tarjeta(c, 240, 200, 380, 290, { alpha: a2, titulo: '🆘 El teléfono habla por usted', borde: C.rojo });
        L.tarjeta(c, 650, 200, 390, 290, { alpha: a2, titulo: '🎙️ Rescatista → Texto grande', borde: C.acento });
        c.save();
        c.globalAlpha = a2;
        const btns = ['🚨 Estoy atrapado/a', '🩹 Necesito atención médica', '💧 Necesito agua', '🤟 Soy persona sorda'];
        btns.forEach((b, i) => {
          L.rrect(c, 260, 254 + i * 52, 340, 42, 9);
          c.fillStyle = i === 0 ? 'rgba(239, 68, 68, 0.28)' : 'rgba(15, 31, 46, 0.9)';
          c.fill();
          c.strokeStyle = i === 0 ? C.rojo : C.borde; c.stroke();
          c.font = '700 14px ' + FONT_UI; c.fillStyle = C.blanco; c.textBaseline = 'middle';
          c.fillText(b + (i === 0 ? '   🔊' : ''), 276, 275 + i * 52);
        });
        L.rrect(c, 670, 264, 350, 145, 12);
        c.fillStyle = 'rgba(15, 31, 46, 0.95)'; c.fill();
        c.strokeStyle = C.acento; c.stroke();
        L.textoWrap(c, '«Mantenga la calma, ya estamos aquí con el equipo de rescate.»', 688, 286, 314, 28, { font: '700 20px ' + FONT_UI, color: '#5eead4' });
        L.badge(c, 670, 430, 'TRANSCRIPCIÓN EN VIVO PARA LECTURA INMEDIATA', 'obs', false);
        c.restore();
      }

      // Beat 3: Vía segura, sismógrafo de bolsillo y Lectura fácil IA
      const a3 = vis(u, k, 3, 4);
      if (a3 > 0.01) {
        const cards = [
          ['🚗 Vía segura', 'Reto «¿Dónde me detengo?»: nunca bajo puentes, redes eléctricas ni taludes.', C.sol],
          ['📈 Sismógrafo de bolsillo', 'Usa el acelerómetro del celular o sacudida simulada (educativo, no calibrado).', C.acento],
          ['📖 Lectura fácil con IA', 'VIVA IA reescribe alertas y recomendaciones en frases cortas y claras.', C.acento2]
        ];
        cards.forEach((cd, idx) => {
          const cx = 220 + idx * 285;
          L.tarjeta(c, cx, 225, 265, 240, { alpha: a3, titulo: cd[0], borde: cd[2] });
          c.save();
          c.globalAlpha = a3;
          L.textoWrap(c, cd[1], cx + 18, 278, 229, 22, { font: '500 13.5px ' + FONT_UI });
          c.restore();
        });
      }

      // Beat 4: Compromiso ético explícito LSC / INSOR / FENASCOL / 123
      const a4 = vis(u, k, 4, null);
      if (a4 > 0.01) {
        L.tarjeta(c, 260, 225, 760, 210, { alpha: a4, titulo: '🤝 Rigor ético e inclusión responsable', borde: C.acento });
        c.save();
        c.globalAlpha = a4;
        L.textoWrap(c, 'La aplicación NO inventa señas en LSC, NO usa avatares artificiales y NO reemplaza al 123 ni a la UNGRD. Las señas oficiales en Lengua de Señas Colombiana se construirán junto con INSOR, FENASCOL y la comunidad sorda de Cartago.', 280, 278, 720, 24, { font: '500 15.5px ' + FONT_UI });
        c.restore();
      }
    },

    // =========================================================================
    // CAPÍTULO 7 · Avisar a mi familia y Mi perfil (4 beats)
    // =========================================================================
    cap07(c, u, k, lt) {
      const m = L.ventana(c, { modo: 'ciudadano', tab: 'ia', sismos: false, ind: false, lt });

      // Modal central de 💬 Avisar a mi familia
      const mx = 260, my = 165, mw = 760, mh = 395;
      L.tarjeta(c, mx, my, mw, mh, { titulo: '💬 Avisar a mi familia · Mensajero de emergencia', borde: C.acento, bg: 'rgba(10, 20, 30, 0.96)' });

      // Beat 0: Por qué WhatsApp y SMS (líneas de voz se saturan)
      const a0 = vis(u, k, 0, 1);
      if (a0 > 0.01) {
        L.resalta(c, m.accBoxes.avisar.x, m.accBoxes.avisar.y, m.accBoxes.avisar.w, m.accBoxes.avisar.h, a0, C.acento, lt);
      }

      // Chips rápidos (siempre visibles dentro del modal)
      const chips = ['✅ Estoy bien', '📍 Me encuentro en…', '🏃 Voy en camino', '🏁 Ya llegué', '🆘 Necesito ayuda', '🪫 Poca batería'];
      c.save();
      chips.forEach((ch, idx) => {
        const cx = mx + 20 + (idx % 3) * 242;
        const cy = my + 56 + Math.floor(idx / 3) * 44;
        const sel = idx === 0 || idx === 1;
        L.rrect(c, cx, cy, 228, 34, 9);
        c.fillStyle = sel ? 'rgba(45, 212, 191, 0.24)' : 'rgba(148, 163, 184, 0.12)';
        c.fill();
        c.strokeStyle = sel ? C.acento : C.borde; c.stroke();
        c.font = '600 12.5px ' + FONT_UI; c.fillStyle = sel ? '#5eead4' : C.texto;
        c.textBaseline = 'middle';
        c.fillText(ch, cx + 12, cy + 17);
      });

      // Vista previa tipo WhatsApp
      L.rrect(c, mx + 20, my + 158, mw - 40, 130, 12);
      c.fillStyle = 'rgba(17, 52, 43, 0.85)'; c.fill();
      c.strokeStyle = 'rgba(74, 222, 128, 0.45)'; c.stroke();
      c.font = '700 12px ' + FONT_UI; c.fillStyle = C.verde; c.textBaseline = 'top';
      c.fillText('👁 Vista previa (usted decide si lo envía):', mx + 34, my + 170);
      L.textoWrap(c, '«Estoy bien. Me encuentro cerca de Cra 6 # 13-50, Barrio Centro, Comuna 4, Cartago. Mapa: openstreetmap.org/...»', mx + 34, my + 196, mw - 68, 22, { font: '500 14px ' + FONT_UI, color: '#ecfdf5' });

      // Botones inferiores del mensajero
      const accs = [
        ['🟢 Abrir WhatsApp', C.verde],
        ['💬 Enviar SMS', C.azul],
        ['📡 Tiempo real', C.acento2],
        ['📞 Llamar 123', C.rojo]
      ];
      accs.forEach((ac, idx) => {
        const ax = mx + 20 + idx * 182;
        L.rrect(c, ax, my + 312, 170, 40, 9);
        c.fillStyle = 'rgba(15, 31, 46, 0.95)'; c.fill();
        c.strokeStyle = ac[1]; c.lineWidth = 1.6; c.stroke();
        c.font = '700 12.5px ' + FONT_UI; c.fillStyle = ac[1]; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(ac[0], ax + 85, my + 332);
      });
      c.textAlign = 'left';
      c.restore();

      // Beat 1: Foco en chips + vista previa
      const a1 = vis(u, k, 1, 2);
      if (a1 > 0.01) {
        L.resalta(c, mx + 16, my + 154, mw - 32, 138, a1, C.verde, lt);
      }

      // Beat 2: Geocodificación local de Mi perfil (1 576 calles OSM en el navegador)
      const a2 = vis(u, k, 2, 3);
      if (a2 > 0.01) {
        L.resalta(c, m.accBoxes.perfil.x, m.accBoxes.perfil.y, m.accBoxes.perfil.w, m.accBoxes.perfil.h, a2, C.acento2, lt);
        L.etiqueta(c, 'Dirección calculada localmente (1 576 calles OSM · sin servidor)', mx + 120, my + 148, m.accBoxes.perfil.x + 30, m.accBoxes.perfil.y + 26, a2, C.acento2);
      }

      // Beat 3: Tiempo real + botón 123
      const a3 = vis(u, k, 3, null);
      if (a3 > 0.01) {
        L.resalta(c, mx + 380, my + 308, 360, 48, a3, C.rojo, lt);
      }
    },

    // =========================================================================
    // CAPÍTULO 8 · Modo Educativo: cuaderno interactivo (4 beats)
    // =========================================================================
    cap08(c, u, k, lt) {
      const m = L.ventana(c, { modo: 'educativo', capas: false, der: false, ind: false, sismos: false, lt });

      // Espacio de trabajo superpuesto #espacioModo
      const ex = 64, ey = 148, ew = 1152, eh = 418;
      L.tarjeta(c, ex, ey, ew, eh, { titulo: '🎓 Cuaderno interactivo: clima y sismos (10 secciones)', borde: C.acento, bg: 'rgba(10, 21, 32, 0.96)' });

      // Chips de las 10 secciones
      const secs = ['🏠 Inicio', '🎈 Presión', '🌬️ Vientos', '💧 Nubes', '🌧️ Lluvias', '🏔️ Climas', '🌊 El Niño', '🌋 Placas', '🌎 Sismos', '📚 Fuentes'];
      c.save();
      let sx = ex + 16;
      secs.forEach((s, idx) => {
        c.font = '600 10.5px ' + FONT_UI;
        const sw = c.measureText(s).width + 16;
        const act = (u < k.b(1, 0) && idx === 0) || (u >= k.b(1, 0) && u < k.b(2, 0) && idx === 1) || (u >= k.b(2, 0) && u < k.b(3, 0) && idx === 4) || (u >= k.b(3, 0) && idx === 8);
        L.rrect(c, sx, ey + 44, sw, 26, 7);
        c.fillStyle = act ? 'rgba(45, 212, 191, 0.24)' : 'rgba(148, 163, 184, 0.10)';
        c.fill();
        c.strokeStyle = act ? C.acento : C.borde; c.stroke();
        c.fillStyle = act ? '#5eead4' : C.suave; c.textBaseline = 'middle';
        c.fillText(s, sx + 8, ey + 57);
        sx += sw + 6;
      });
      c.restore();

      // Beat 0: Panorama del cuaderno con KaTeX
      const a0 = vis(u, k, 0, 1);
      if (a0 > 0.01) {
        L.resalta(c, m.modoBoxes.educativo.x, m.modoBoxes.educativo.y, m.modoBoxes.educativo.w, m.modoBoxes.educativo.h, a0, C.acento, lt);
        L.tarjeta(c, ex + 24, ey + 92, ew - 48, 290, { alpha: a0, titulo: '📖 Teoría rigorosa + Ecuaciones KaTeX + Simulaciones en vivo', borde: C.bordeFuerte });
        c.save();
        c.globalAlpha = a0;
        L.textoWrap(c, 'Diseñado para secundaria y primeros semestres universitarios en Cartago. Cada capítulo combina explicación clara, fórmulas tipografiadas como en libros de texto, experimentos interactivos y preguntas de comprobación.', ex + 44, ey + 146, ew - 88, 26, { font: '500 16px ' + FONT_UI });
        L.badge(c, ex + 44, ey + 265, '10 SECCIONES CON DATOS DE CARTAGO', 'obs', false);
        c.restore();
      }

      // Beat 1: Física atmosférica (Presión 903,5 hPa, gradiente 6,5 °C/km, Magnus)
      const a1 = vis(u, k, 1, 2);
      if (a1 > 0.01) {
        L.tarjeta(c, ex + 24, ey + 90, 540, 295, { alpha: a1, titulo: '🎈 Presión barométrica y gradiente térmico', borde: C.azul });
        L.tarjeta(c, ex + 588, ey + 90, 540, 295, { alpha: a1, titulo: '💧 Humedad, punto de rocío y nubes', borde: C.acento });
        c.save();
        c.globalAlpha = a1;
        L.formula(c, [{ v: 'P' }, { t: '(' }, { v: 'z' }, { t: ')' }, { op: '=' }, { v: 'P' }, { sub: '0' }, { op: '·' }, { t: 'exp(−' }, { v: 'z' }, { t: '/' }, { v: 'H' }, { t: ')' }], ex + 46, ey + 156, { size: 20 });
        L.textoWrap(c, 'Cartago (917 m): 903,5 hPa\nManizales (2 104 m): 778,9 hPa\nBogotá (2 547 m): 737,0 hPa\nGradiente térmico: −6,5 °C/km', ex + 46, ey + 202, 490, 26, { font: '600 14px ' + FONT_MONO, color: C.texto });

        L.formula(c, [{ v: 'z' }, { sub: 'b' }, { op: '=' }, { n: '125' }, { op: '·(' }, { v: 'T' }, { op: '−' }, { v: 'T' }, { sub: 'd' }, { t: ')' }], ex + 610, ey + 156, { size: 20 });
        L.textoWrap(c, 'Magnus–Sonntag (1990) + Espy:\nA T = 30,0 °C y HR = 70 %:\nTd = 23,9 °C  →  base de nube ≈ 759 m.', ex + 610, ey + 206, 490, 26, { font: '600 14px ' + FONT_MONO, color: C.acento });
        c.restore();
      }

      // Beat 2: Régimen bimodal de lluvias IDEAM Palmasola (1 467,8 mm/año)
      const a2 = vis(u, k, 2, 3);
      if (a2 > 0.01) {
        const bx = ex + 24, by = ey + 90, bw = ew - 48, bh = 298;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a2, titulo: '🌧️ Lluvia mensual de Cartago · Normal IDEAM 1991–2020 (Palmasola: 1 467,8 mm/año)', etq: { texto: 'Observado', tipo: 'obs' }, borde: C.azul });
        const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        const mm = [79.6, 91.9, 141.1, 196.6, 173.9, 98.3, 95.6, 87.0, 119.5, 143.6, 149.6, 91.1];
        const gx = bx + 54, gy = by + 62, gw = bw - 90, gh = 175;
        const pBar = seg(u, k.b(2, 0.08), k.b(2, 0.72));
        c.save();
        c.globalAlpha = a2;
        L.ejes(c, gx, gy, gw, gh, { xlabel: 'Mes del año (régimen bimodal)', ylabel: 'mm' });
        const barW = gw / 12 - 14;
        mm.forEach((val, idx) => {
          const bhv = (val / 220) * gh * pBar;
          const rx = gx + idx * (gw / 12) + 8;
          const pico = idx === 3 || idx === 4 || idx === 9 || idx === 10;
          L.rrect(c, rx, gy + gh - bhv, barW, bhv, 5);
          c.fillStyle = pico ? C.acento : C.azul;
          c.fill();
          c.font = '600 11px ' + FONT_UI; c.fillStyle = C.texto; c.textAlign = 'center';
          c.fillText(meses[idx], rx + barW / 2, gy + gh + 16);
        });
        c.textAlign = 'left';
        c.restore();
      }

      // Beat 3: Subducción y método S - P (d ≈ 8,4·Δt)
      const a3 = vis(u, k, 3, null);
      if (a3 > 0.01) {
        const bx = ex + 24, by = ey + 90, bw = ew - 48, bh = 298;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a3, titulo: '🌋 Placa de Nazca bajo el Eje Cafetero y método S − P', borde: C.naranja });
        c.save();
        c.globalAlpha = a3;
        // Esquema limpio de subducción (buzamiento ~25° ESE)
        c.strokeStyle = C.acento; c.lineWidth = 4;
        c.beginPath(); c.moveTo(bx + 40, by + 130); c.lineTo(bx + 540, by + 130); c.stroke(); // Corteza Sudamérica
        c.strokeStyle = C.naranja; c.lineWidth = 10;
        c.beginPath(); c.moveTo(bx + 40, by + 150); c.quadraticCurveTo(bx + 200, by + 155, bx + 480, by + 268); c.stroke();
        c.font = '700 12.5px ' + FONT_UI; c.fillStyle = C.acento; c.fillText('Cartago · Eje Cafetero', bx + 310, by + 108);
        c.fillStyle = C.naranja; c.fillText('Placa de Nazca (buzamiento ~24,7° ESE)', bx + 120, by + 252);

        // Fórmula S - P a la derecha
        L.formula(c, [{ v: 'd' }, { op: '≈' }, { n: '8,40' }, { op: '·' }, { v: 'Δt' }, { sub: 'S−P' }], bx + 610, by + 140, { size: 24 });
        L.textoWrap(c, 'Con Vp = 6,0 km/s y Vs = 3,5 km/s:\nSi el sismograma mide Δt = 5,0 s,\nla distancia hipocentral estimada es ≈ 42 km.', bx + 610, by + 188, 460, 24, { font: '500 14px ' + FONT_UI });
        c.restore();
      }
    },

    // =========================================================================
    // CAPÍTULO 9 · Modo Científico: estadística, series y Python (4 beats)
    // =========================================================================
    cap09(c, u, k, lt) {
      const m = L.ventana(c, { modo: 'cientifico', capas: false, der: false, ind: false, sismos: false, lt });
      const ex = 64, ey = 148, ew = 1152, eh = 418;
      L.tarjeta(c, ex, ey, ew, eh, { titulo: '🔬 Modo Científico · Laboratorio de datos: Tierra y clima (15 secciones)', borde: C.acento2, bg: 'rgba(10, 21, 32, 0.96)' });

      // Beat 0: Foco en las 15 secciones
      const a0 = vis(u, k, 0, 1);
      if (a0 > 0.01) {
        L.resalta(c, m.modoBoxes.cientifico.x, m.modoBoxes.cientifico.y, m.modoBoxes.cientifico.w, m.modoBoxes.cientifico.h, a0, C.acento2, lt);
        const modulos = [
          '📊 Tablero en vivo', '🧩 Deriva continental', '🌋 Tectónica de placas',
          '📐 Estadística sísmica', '🌊 ENSO · AR(p)', '🔮 Pronósticos + IC',
          '🧮 Inferencia (Bootstrap/KS)', '🏢 Resonancia Newmark', '🐍 Laboratorio Python'
        ];
        c.save();
        c.globalAlpha = a0;
        modulos.forEach((md, idx) => {
          const mx = ex + 24 + (idx % 3) * 372;
          const my = ey + 72 + Math.floor(idx / 3) * 102;
          L.tarjeta(c, mx, my, 354, 84, { alpha: a0, bg: 'rgba(15, 31, 46, 0.92)', borde: idx === 8 ? C.sol : C.bordeFuerte });
          c.font = '700 15px ' + FONT_UI; c.fillStyle = C.blanco; c.textBaseline = 'middle';
          c.fillText(md, mx + 18, my + 42);
        });
        c.restore();
      }

      // Beat 1: Gutenberg-Richter (b = 0,956 ± 0,074, Mc = 4,7) + KS Poisson (p = 0,69)
      const a1 = vis(u, k, 1, 2);
      if (a1 > 0.01) {
        L.tarjeta(c, ex + 24, ey + 64, 540, 325, { alpha: a1, titulo: '📐 Gutenberg–Richter (Aki–Utsu · N = 165)', borde: C.acento });
        L.tarjeta(c, ex + 588, ey + 64, 540, 325, { alpha: a1, titulo: '✅ Desagrupamiento Gardner–Knopoff + KS', borde: C.verde });
        c.save();
        c.globalAlpha = a1;
        L.formula(c, [{ t: 'log' }, { sub: '10' }, { v: 'N' }, { t: '(≥' }, { v: 'M' }, { t: ')' }, { op: '=' }, { v: 'a' }, { op: '−' }, { v: 'b' }, { op: '·' }, { v: 'M' }], ex + 46, ey + 120, { size: 19 });
        L.formula(c, [{ v: 'b' }, { op: '=' }, { n: '0,956' }, { op: '±' }, { n: '0,074' }, { t: '   (' }, { v: 'M' }, { sub: 'c' }, { op: '=' }, { n: '4,7' }, { t: ')' }], ex + 46, ey + 154, { size: 17 });
        // Recta GR en ejes log
        const gx = ex + 58, gy = ey + 190, gw = 460, gh = 155;
        L.ejes(c, gx, gy, gw, gh, { xlabel: 'Magnitud Mw', ylabel: 'log₁₀ N' });
        L.curva(c, [[gx + 30, gy + 24], [gx + 420, gy + 142]], seg(u, k.b(1, 0.1), k.b(1, 0.7)), C.acento, 3);

        // Panel derecho: comparación antes/después de quitar 153 réplicas
        L.textoWrap(c, 'Catálogo completo (470 sismos):\n  KS exponencial p = 0,0025 → rechaza Poisson (réplicas)\n\nTras desagrupar 153 réplicas (317 principales):\n  KS exponencial p = 0,6908 → compatible con Poisson.', ex + 610, ey + 124, 495, 28, { font: '600 14px ' + FONT_MONO, color: C.texto });
        L.badge(c, ex + 610, ey + 320, 'IC 95 % GARWOOD + BINOMIAL NEGATIVA DE JEFFREYS', 'mod', false);
        c.restore();
      }

      // Beat 2: Serie de tiempo ONI AR(6) con banda de incertidumbre y hindcast
      const a2 = vis(u, k, 2, 3);
      if (a2 > 0.01) {
        const bx = ex + 24, by = ey + 64, bw = ew - 48, bh = 325;
        L.tarjeta(c, bx, by, bw, bh, { alpha: a2, titulo: '🔮 Pronóstico AR(6) del índice ONI con bandas al 95 % y hindcast (2000–2026)', etq: { texto: 'Modelo', tipo: 'mod' }, borde: C.acento2 });
        const gx = bx + 54, gy = by + 72, gw = 640, gh = 205;
        c.save();
        c.globalAlpha = a2;
        L.ejes(c, gx, gy, gw, gh, { xlabel: 'Horizonte (trimestres)', ylabel: 'ONI (°C)' });
        const hist = [[gx, gy + 150], [gx + 110, gy + 120], [gx + 220, gy + 80], [gx + 330, gy + 45], [gx + 420, gy + 28]];
        L.curva(c, hist, 1, C.naranja, 3);
        const fc = [[gx + 420, gy + 28], [gx + 475, gy + 24], [gx + 530, gy + 34], [gx + 585, gy + 48], [gx + 635, gy + 66]];
        // Banda de incertidumbre 95 %
        c.beginPath();
        c.moveTo(fc[0][0], fc[0][1]);
        fc.forEach((p, i) => c.lineTo(p[0], p[1] - i * 11));
        for (let i = fc.length - 1; i >= 0; i--) c.lineTo(fc[i][0], fc[i][1] + i * 11);
        c.closePath();
        c.fillStyle = 'rgba(167, 139, 250, 0.24)'; c.fill();
        L.curva(c, fc, seg(u, k.b(2, 0.12), k.b(2, 0.72)), C.acento2, 3);

        L.textoWrap(c, 'Selección AIC: p = 6 (σ = 0,102 °C)\nVerificado con Yule–Walker\n\nHindcast h = 1..6:\nAR(6) vence a persistencia y climatología.', bx + 730, by + 110, 340, 26, { font: '600 13.5px ' + FONT_MONO, color: C.texto });
        c.restore();
      }

      // Beat 3: Plano estilo GeoGebra + Newmark + Laboratorio Python (Pyodide)
      const a3 = vis(u, k, 3, null);
      if (a3 > 0.01) {
        const cards = [
          ['📐 Plano estilo GeoGebra', 'Zoom, arrastre, escala logarítmica, 4 temas (Oscuro, Claro, Pizarra, Papel) y PNG.', C.acento],
          ['🏢 Resonancia Newmark', 'Oscilador 1-GDL con Kanai–Tajimi: amplificación Rd = 10,0 con ζ = 5 %.', C.naranja],
          ['🐍 Python en el navegador', 'Pyodide bajo demanda con NumPy, SciPy, SymPy, Pandas y Matplotlib reales.', C.sol]
        ];
        cards.forEach((cd, idx) => {
          const cx = ex + 24 + idx * 372;
          L.tarjeta(c, cx, ey + 78, 354, 290, { alpha: a3, titulo: cd[0], borde: cd[2] });
          c.save();
          c.globalAlpha = a3;
          L.textoWrap(c, cd[1], cx + 18, ey + 132, 318, 24, { font: '500 14.5px ' + FONT_UI });
          if (idx === 2) {
            L.rrect(c, cx + 18, ey + 245, 318, 92, 8);
            c.fillStyle = '#07111a'; c.fill();
            c.font = '500 11.5px ' + FONT_MONO; c.fillStyle = '#5eead4'; c.textBaseline = 'top';
            c.fillText('>>> import numpy as np, scipy', cx + 28, ey + 258);
            c.fillStyle = '#fcd34d';
            c.fillText('>>> b_aki = 0.956  # verificado', cx + 28, ey + 282);
            c.fillStyle = '#a78bfa';
            c.fillText('>>> # 100 % local en Web Worker', cx + 28, ey + 306);
          }
          c.restore();
        });
      }
    },

    // =========================================================================
    // CAPÍTULO 10 · Modo Docente, juegos, PWA y cierre (5 beats)
    // =========================================================================
    cap10(c, u, k, lt) {
      const m = L.ventana(c, { modo: 'docente', capas: false, der: false, ind: false, sismos: false, lt });
      const ex = 64, ey = 148, ew = 1152, eh = 418;
      L.tarjeta(c, ex, ey, ew, eh, { titulo: '📋 Modo Docente · Aula, evaluación y comunidad educativa', borde: C.sol, bg: 'rgba(10, 21, 32, 0.96)' });

      // Beat 0: Semáforo de la jornada + simulacro con cronómetro + rúbrica
      const a0 = vis(u, k, 0, 1);
      if (a0 > 0.01) {
        L.resalta(c, m.modoBoxes.docente.x, m.modoBoxes.docente.y, m.modoBoxes.docente.w, m.modoBoxes.docente.h, a0, C.sol, lt);
        L.tarjeta(c, ex + 24, ey + 68, 540, 310, { alpha: a0, titulo: '🚦 Semáforo de la jornada escolar', borde: C.sol });
        L.tarjeta(c, ex + 588, ey + 68, 540, 310, { alpha: a0, titulo: '⏱️ Simulacro, secuencias y rúbrica', borde: C.acento });
        c.save();
        c.globalAlpha = a0;
        const luces = [
          [C.verde, 'Sismos 7 días: normal', 'Sin eventos M ≥ 5 cercanos'],
          [C.sol, 'Calor y UV: precaución', 'Hidratación y sombra al mediodía'],
          [C.naranja, 'ONI +2,73 °C: El Niño', 'Revisar plan escolar de sequía/lluvia']
        ];
        luces.forEach((lc, i) => {
          const ly = ey + 134 + i * 74;
          c.beginPath(); c.arc(ex + 62, ly + 14, 14, 0, Math.PI * 2); c.fillStyle = lc[0]; c.fill();
          c.font = '700 14px ' + FONT_UI; c.fillStyle = C.blanco; c.textBaseline = 'top';
          c.fillText(lc[1], ex + 90, ly);
          c.font = '500 12px ' + FONT_UI; c.fillStyle = C.suave;
          c.fillText(lc[2], ex + 90, ly + 20);
        });
        L.textoWrap(c, '• Cronómetro de simulacro escolar con lista de verificación.\n• Secuencias didácticas listas para clase.\n• Rúbrica de evaluación e impresión directa.', ex + 610, ey + 130, 495, 32, { font: '500 15px ' + FONT_UI });
        c.restore();
      }

      // Beat 1: Banco de 200 preguntas ICFES + 6 juegos + diploma
      const a1 = vis(u, k, 1, 2);
      if (a1 > 0.01) {
        const juegos = [
          '🎡 Ruleta del saber (1–4 equipos)',
          '🪢 Ahorcado del territorio',
          '🪜 Escalera del saber',
          '📝 Examen tipo ICFES (200 ítems)',
          '🧭 Laberinto de Cartago',
          '🧱 Brigada de rescate + 🎓 Diploma'
        ];
        c.save();
        c.globalAlpha = a1;
        juegos.forEach((j, idx) => {
          const jx = ex + 24 + (idx % 3) * 372;
          const jy = ey + 82 + Math.floor(idx / 3) * 135;
          L.tarjeta(c, jx, jy, 354, 112, { alpha: a1, bg: 'rgba(15, 31, 46, 0.92)', borde: idx === 3 ? C.acento : C.acento2 });
          c.font = '700 15.5px ' + FONT_UI; c.fillStyle = C.blanco; c.textBaseline = 'middle';
          c.fillText(j, jx + 18, jy + 42);
          c.font = '500 12px ' + FONT_UI; c.fillStyle = C.suave;
          c.fillText(idx === 3 ? '7 temas · 3 niveles · 181 cálculos verificados' : 'Audio sintetizado WebAudio · estadísticas CSV', jx + 18, jy + 76);
        });
        c.restore();
      }

      // Beat 2: Pestaña Avisos con VIVA IA + revisión humana
      const a2 = vis(u, k, 2, 3);
      if (a2 > 0.01) {
        L.tarjeta(c, ex + 120, ey + 96, ew - 240, 260, { alpha: a2, titulo: '📣 Comunicados para acudientes redactados con VIVA IA', borde: C.acento });
        c.save();
        c.globalAlpha = a2;
        L.textoWrap(c, 'Selecciona la institución, el público (acudientes, estudiantes o docentes) y el tema con los datos reales del día. VIVA IA redacta el borrador; siempre una persona revisa y autoriza el envío por WhatsApp o correo (CCO).', ex + 144, ey + 152, ew - 288, 26, { font: '500 15.5px ' + FONT_UI });
        L.badge(c, ex + 144, ey + 292, 'SUPERVISIÓN HUMANA OBLIGATORIA EN CADA ENVÍO', 'obs', false);
        c.restore();
      }

      // Beat 3: PWA instalable, sin cuentas ni servidores, privacidad total
      const a3 = vis(u, k, 3, 4);
      if (a3 > 0.01) {
        L.tarjeta(c, ex + 120, ey + 96, ew - 240, 260, { alpha: a3, titulo: '📱 Aplicación Web Progresiva (PWA) · Privacidad por diseño', borde: C.azul });
        c.save();
        c.globalAlpha = a3;
        L.textoWrap(c, '• Instalable en Android, iOS y escritorio sin tiendas de aplicaciones.\n• Sin backend, sin cuentas, sin rastreo y sin llaves en el código fuente.\n• Código abierto con licencia MIT, replicable en cualquier municipio de Colombia.', ex + 144, ey + 150, ew - 288, 30, { font: '500 15.5px ' + FONT_UI });
        c.restore();
      }

      // Beat 4: Cierre emotivo y memorable
      const a4 = vis(u, k, 4, null);
      if (a4 > 0.01) {
        c.save();
        c.globalAlpha = a4;
        L.rrect(c, ex + 80, ey + 78, ew - 160, 290, 20);
        const gc = c.createLinearGradient(ex + 80, ey + 78, ex + ew - 80, ey + 368);
        gc.addColorStop(0, 'rgba(20, 184, 166, 0.22)');
        gc.addColorStop(1, 'rgba(139, 92, 246, 0.22)');
        c.fillStyle = gc; c.fill();
        c.strokeStyle = C.acento; c.lineWidth = 2; c.stroke();

        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = '800 34px ' + FONT_UI; c.fillStyle = C.blanco;
        c.fillText('Cartago Viva 360 IA', 640, ey + 156);
        c.font = '700 20px ' + FONT_UI; c.fillStyle = '#5eead4';
        c.fillText('«Nuestro territorio es nuestro laboratorio.»', 640, ey + 210);
        c.font = '600 18px ' + FONT_UI; c.fillStyle = '#fde68a';
        c.fillText('Que nadie aprenda a protegerse tarde, y que nadie viva la emergencia en silencio.', 640, ey + 258);
        c.font = '600 13px ' + FONT_MONO; c.fillStyle = C.suave;
        c.fillText('TutAIna Hackathon Cartago 2026 · Categoría Educación · Licencia MIT', 640, ey + 318);
        c.textAlign = 'left';
        c.restore();
      }
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ESCENAS_2;
  }
  if (root) {
    root.CV360_TUTORIAL_ESCENAS = Object.assign(root.CV360_TUTORIAL_ESCENAS || {}, ESCENAS_2);
  }
})(typeof window !== 'undefined' ? window : globalThis);
