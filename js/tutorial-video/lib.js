/**
 * lib.js — Biblioteca de dibujo estilo Manim en <canvas> (1280×720 lógico)
 * Fiel a la paleta, tipografía y arquitectura real de Cartago Viva 360 IA.
 *
 * Reglas de oro del Método Maestro:
 *  - Sincronización exclusivamente con k.b(i, f) y tiempo local lt (nunca Date.now()).
 *  - Nada importante por debajo de y = 595 (zona reservada para subtítulos).
 *  - Fórmulas con variables cursivas, números/unidades redondas (ISO 80000) y '=' vectorial de doble barra.
 */
(function (root) {
  'use strict';

  const W = 1280;
  const H = 720;
  const SUB_Y = 595; // Límite inferior de contenido seguro (franja de subtítulos abajo)

  // Paleta real extraída de css/app.css
  const C = {
    fondo: '#0b1620',
    fondo2: '#0f1f2e',
    vidrio: 'rgba(12, 22, 32, 0.86)',
    vidrioSuave: 'rgba(15, 28, 42, 0.72)',
    borde: 'rgba(148, 163, 184, 0.22)',
    bordeFuerte: 'rgba(148, 163, 184, 0.40)',
    texto: '#e2e8f0',
    suave: '#94a3b8',
    acento: '#2dd4bf',
    acento2: '#a78bfa',
    sol: '#fbbf24',
    rojo: '#ef4444',
    naranja: '#f97316',
    verde: '#4ade80',
    lima: '#a3e635',
    azul: '#38bdf8',
    rosa: '#f472b6',
    blanco: '#ffffff'
  };

  const FONT_UI = '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
  const FONT_MONO = '"JetBrains Mono", Consolas, monospace';
  const FONT_MATH = 'Georgia, "Times New Roman", serif';

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ez = (t) => {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };
  const ezOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

  // Suavizado cúbico entre dos fracciones u en [a, b]
  const seg = (u, a, b) => ez(clamp((u - a) / Math.max(b - a, 1e-6), 0, 1));

  // Visibilidad del Método Maestro: entrada <= 0.45 s y relevo en fundido +-0.15 s
  function vis(u, k, i, j, fa, dur) {
    const D = (k && k.dur) || 30;
    const f0 = fa == null ? 0 : fa;
    const fd = dur == null ? 0.12 : dur;
    const t0 = k.b(i, f0);
    const t1 = Math.min(k.b(i, f0 + fd), t0 + 0.45 / D);
    const entra = seg(u, t0, Math.max(t1, t0 + 1e-6));
    if (j == null) return entra;
    const sale = 1 - seg(u, k.b(j) - 0.15 / D, k.b(j) + 0.15 / D);
    return entra * sale;
  }

  // Ruta interpolada para cursor: puntos [[u0, x0, y0], [u1, x1, y1], ...]
  function ruta(u, pts) {
    if (!pts || !pts.length) return [640, 360];
    if (u <= pts[0][0]) return [pts[0][1], pts[0][2]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (u <= b[0]) {
        const t = ez(clamp((u - a[0]) / Math.max(b[0] - a[0], 1e-6), 0, 1));
        return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
      }
    }
    const last = pts[pts.length - 1];
    return [last[1], last[2]];
  }

  // Pulso de clic [0..1] que dura ~0.45 s desde u = t
  function clic(u, t, dur) {
    const d = dur || 0.018;
    if (u < t || u > t + d) return 0;
    return (u - t) / d;
  }

  // Rectángulo redondeado
  function rrect(c, x, y, w, h, r) {
    const rad = Math.min(r || 10, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  // Fondo base con sutil rejilla científica y halos turquesa/violeta
  function fondo(c, lt) {
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#07111a');
    g.addColorStop(0.55, C.fondo);
    g.addColorStop(1, '#0d192b');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    // Halos ambientales suaves animados con lt
    const dx = Math.sin((lt || 0) * 0.25) * 18;
    const dy = Math.cos((lt || 0) * 0.20) * 12;

    const r1 = c.createRadialGradient(220 + dx, 140 + dy, 10, 220 + dx, 140 + dy, 380);
    r1.addColorStop(0, 'rgba(45, 212, 191, 0.10)');
    r1.addColorStop(1, 'rgba(45, 212, 191, 0)');
    c.fillStyle = r1;
    c.fillRect(0, 0, W, H);

    const r2 = c.createRadialGradient(1060 - dx, 480 - dy, 10, 1060 - dx, 480 - dy, 400);
    r2.addColorStop(0, 'rgba(167, 139, 250, 0.09)');
    r2.addColorStop(1, 'rgba(167, 139, 250, 0)');
    c.fillStyle = r2;
    c.fillRect(0, 0, W, H);

    // Rejilla sutil
    c.save();
    c.strokeStyle = 'rgba(148, 163, 184, 0.045)';
    c.lineWidth = 1;
    for (let x = 40; x < W; x += 40) {
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke();
    }
    for (let y = 40; y < H; y += 40) {
      c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke();
    }
    c.restore();
  }

  // Cabecera normalizada del capítulo (y = 14..68)
  function titulo(c, parte, capitulo, u, opts) {
    const o = opts || {};
    const a = ezOut(clamp(u / 0.04, 0, 1));
    c.save();
    c.globalAlpha = a;

    // Píldora de parte
    c.font = '600 12px ' + FONT_UI;
    const pText = (parte || '').toUpperCase();
    const pw = c.measureText(pText).width + 22;
    rrect(c, 36, 16, pw, 22, 11);
    c.fillStyle = 'rgba(45, 212, 191, 0.14)';
    c.fill();
    c.strokeStyle = 'rgba(45, 212, 191, 0.42)';
    c.lineWidth = 1;
    c.stroke();
    c.fillStyle = '#5eead4';
    c.textBaseline = 'middle';
    c.fillText(pText, 47, 27);

    // Título del capítulo
    c.font = '800 24px ' + FONT_UI;
    c.fillStyle = C.blanco;
    const ic = o.icono ? o.icono + ' ' : '';
    c.fillText(ic + capitulo, 36, 57);

    // Insignia derecha: Cartago Viva 360 IA
    const bx = W - 238;
    rrect(c, bx, 18, 202, 36, 10);
    c.fillStyle = 'rgba(15, 28, 42, 0.85)';
    c.fill();
    c.strokeStyle = C.borde;
    c.stroke();
    // Aro de logo en miniatura
    c.beginPath();
    c.arc(bx + 20, 36, 10, 0, Math.PI * 2);
    c.strokeStyle = C.acento;
    c.lineWidth = 2.2;
    c.stroke();
    c.beginPath();
    c.moveTo(bx + 13, 39); c.lineTo(bx + 18, 32); c.lineTo(bx + 23, 37); c.lineTo(bx + 27, 33);
    c.strokeStyle = C.azul;
    c.lineWidth = 1.6;
    c.stroke();

    c.font = '700 13px ' + FONT_UI;
    c.fillStyle = C.texto;
    c.fillText('Cartago Viva ', bx + 38, 36);
    const w1 = c.measureText('Cartago Viva ').width;
    const gr = c.createLinearGradient(bx + 38 + w1, 26, bx + 190, 44);
    gr.addColorStop(0, C.acento);
    gr.addColorStop(1, C.acento2);
    c.fillStyle = gr;
    c.fillText('360 IA', bx + 38 + w1, 36);

    // Línea divisoria
    c.beginPath();
    c.moveTo(36, 74);
    c.lineTo(W - 36, 74);
    c.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    c.lineWidth = 1;
    c.stroke();

    c.restore();
  }

  // Tarjeta de vidrio genérica
  function tarjeta(c, x, y, w, h, opts) {
    const o = opts || {};
    c.save();
    if (o.alpha != null) c.globalAlpha *= o.alpha;
    rrect(c, x, y, w, h, o.r || 14);
    c.fillStyle = o.bg || C.vidrio;
    c.fill();
    c.strokeStyle = o.borde || C.borde;
    c.lineWidth = o.lw || 1.2;
    c.stroke();
    if (o.titulo) {
      c.font = '700 ' + (o.tSize || 15) + 'px ' + FONT_UI;
      c.fillStyle = o.tColor || C.blanco;
      c.textBaseline = 'top';
      c.fillText(o.titulo, x + 16, y + 13);
    }
    if (o.etq) {
      badge(c, x + w - 14, y + 13, o.etq.texto, o.etq.tipo, true);
    }
    c.restore();
  }

  // Etiqueta de naturaleza de dato (Observado / Pronóstico / Modelo / Simulación)
  function badge(c, x, y, texto, tipo, alignRight) {
    const pal = {
      obs: { bg: 'rgba(45, 212, 191, 0.18)', fg: '#5eead4', bd: 'rgba(45, 212, 191, 0.45)' },
      pro: { bg: 'rgba(251, 191, 36, 0.18)', fg: '#fcd34d', bd: 'rgba(251, 191, 36, 0.45)' },
      mod: { bg: 'rgba(56, 189, 248, 0.18)', fg: '#7dd3fc', bd: 'rgba(56, 189, 248, 0.45)' },
      sim: { bg: 'rgba(167, 139, 250, 0.20)', fg: '#c4b5fd', bd: 'rgba(167, 139, 250, 0.45)' },
      alerta: { bg: 'rgba(239, 68, 68, 0.22)', fg: '#fca5a5', bd: 'rgba(239, 68, 68, 0.55)' }
    }[tipo || 'obs'];
    c.save();
    c.font = '700 10.5px ' + FONT_UI;
    const txt = texto.toUpperCase();
    const tw = c.measureText(txt).width + 14;
    const rx = alignRight ? x - tw : x;
    rrect(c, rx, y, tw, 20, 6);
    c.fillStyle = pal.bg;
    c.fill();
    c.strokeStyle = pal.bd;
    c.lineWidth = 1;
    c.stroke();
    c.fillStyle = pal.fg;
    c.textBaseline = 'middle';
    c.fillText(txt, rx + 7, y + 10.5);
    c.restore();
    return tw;
  }

  // Maqueta fiel de la ventana real de Cartago Viva 360 IA
  // Devuelve coordenadas exactas de zonas clave para que las escenas posicionen cursores y resaltados.
  function ventana(c, o) {
    const opts = o || {};
    const x = opts.x != null ? opts.x : 36;
    const y = opts.y != null ? opts.y : 86;
    const w = opts.w != null ? opts.w : 1208;
    const h = opts.h != null ? opts.h : 494;
    const modo = opts.modo || 'ciudadano'; // ciudadano | educativo | cientifico | docente
    const tab = opts.tab || 'ia'; // ia | datos | ciencia | evac | avisos
    const showCapas = opts.capas !== false;
    const showDer = opts.der !== false;
    const showInd = opts.ind !== false;
    const lt = opts.lt || 0;

    c.save();
    // Marco exterior de navegador/app
    rrect(c, x, y, w, h, 16);
    c.fillStyle = '#09131d';
    c.fill();
    c.strokeStyle = 'rgba(148, 163, 184, 0.26)';
    c.lineWidth = 1.4;
    c.stroke();

    // Clip interior
    c.save();
    rrect(c, x + 1, y + 1, w - 2, h - 2, 15);
    c.clip();

    // Fondo de mapa satelital estilizado de Cartago (Valle del Cauca)
    const mg = c.createLinearGradient(x, y, x + w, y + h);
    mg.addColorStop(0, '#0d2230');
    mg.addColorStop(0.5, '#122b3a');
    mg.addColorStop(1, '#0c1f2c');
    c.fillStyle = mg;
    c.fillRect(x, y, w, h);

    // Curvas de nivel topográficas (Cordilleras Occidental y Central)
    c.strokeStyle = 'rgba(45, 212, 191, 0.08)';
    c.lineWidth = 1;
    for (let k = 0; k < 7; k++) {
      c.beginPath();
      c.ellipse(x + w * 0.16, y + h * 0.55, 80 + k * 34, 150 + k * 28, -0.3, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.ellipse(x + w * 0.84, y + h * 0.58, 90 + k * 36, 160 + k * 30, 0.25, 0, Math.PI * 2);
      c.stroke();
    }

    // Ríos Cauca (oeste) y La Vieja (este-norte de Cartago)
    c.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(x + w * 0.34, y + h);
    c.bezierCurveTo(x + w * 0.36, y + h * 0.72, x + w * 0.42, y + h * 0.42, x + w * 0.46, y + 48);
    c.stroke();

    c.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(x + w * 0.62, y + h * 0.88);
    c.bezierCurveTo(x + w * 0.56, y + h * 0.64, x + w * 0.51, y + h * 0.46, x + w * 0.44, y + h * 0.34);
    c.stroke();

    // Polígonos de las 8 comunas de Cartago (centro del mapa)
    const cx = x + w * 0.46;
    const cy = y + h * 0.54;
    if (opts.comunas !== false) {
      const comunasPts = [
        [[-52, -32], [-18, -42], [-10, -12], [-44, -4]],
        [[-18, -42], [18, -36], [14, -8], [-10, -12]],
        [[18, -36], [52, -24], [44, 4], [14, -8]],
        [[-44, -4], [-10, -12], [-6, 22], [-38, 28]],
        [[-10, -12], [14, -8], [18, 20], [-6, 22]],
        [[14, -8], [44, 4], [50, 34], [18, 20]],
        [[-38, 28], [18, 20], [32, 62], [-28, 60]],
        [[18, 20], [50, 34], [66, 62], [32, 62]]
      ];
      comunasPts.forEach((poly, idx) => {
        c.beginPath();
        poly.forEach((p, pi) => {
          const px = cx + p[0] * 1.15;
          const py = cy + p[1] * 1.05;
          if (pi === 0) c.moveTo(px, py); else c.lineTo(px, py);
        });
        c.closePath();
        c.fillStyle = idx === 6 ? 'rgba(45, 212, 191, 0.22)' : 'rgba(45, 212, 191, 0.14)';
        c.fill();
        c.strokeStyle = 'rgba(45, 212, 191, 0.62)';
        c.lineWidth = 1.2;
        c.stroke();
      });
    }

    // Epicentros sísmicos / columnas 3D opcionales
    if (opts.sismos !== false) {
      const sismos = [
        { dx: 118, dy: 44, col: C.rojo, r: 8, h3d: 46, lbl: 'Armenia 1999 · M 6,1' },
        { dx: -112, dy: -22, col: C.naranja, r: 10, h3d: 72, lbl: 'S. José Palmar · M 7,4' },
        { dx: -48, dy: -74, col: C.sol, r: 5, h3d: 24 },
        { dx: 74, dy: -56, col: C.lima, r: 4.5, h3d: 20 },
        { dx: -82, dy: 68, col: C.azul, r: 5, h3d: 28 },
        { dx: 36, dy: 82, col: C.rojo, r: 5.5, h3d: 32 },
        { dx: -18, dy: -88, col: C.naranja, r: 4.5, h3d: 18 },
        { dx: 132, dy: -20, col: C.azul, r: 4, h3d: 22 }
      ];
      sismos.forEach((s) => {
        const sx = cx + s.dx;
        const sy = cy + s.dy;
        if (opts.columnas3d) {
          c.fillStyle = s.col;
          c.globalAlpha = 0.72;
          c.fillRect(sx - 4, sy - s.h3d, 8, s.h3d);
          c.globalAlpha = 1;
        }
        c.beginPath();
        c.arc(sx, sy, s.r, 0, Math.PI * 2);
        c.fillStyle = s.col;
        c.globalAlpha = 0.85;
        c.fill();
        c.globalAlpha = 1;
        c.strokeStyle = '#ffffff';
        c.lineWidth = 1.2;
        c.stroke();
      });
    }

    // --- CABECERA REAL (.barra.vidrio) ---
    const bh = 44;
    rrect(c, x + 8, y + 8, w - 16, bh, 11);
    c.fillStyle = 'rgba(12, 22, 32, 0.88)';
    c.fill();
    c.strokeStyle = C.borde;
    c.lineWidth = 1;
    c.stroke();

    // Marca izquierda
    c.font = '800 13px ' + FONT_UI;
    c.fillStyle = C.texto;
    c.textBaseline = 'middle';
    c.fillText('Cartago Viva 360 IA', x + 22, y + 25);
    c.font = '600 8px ' + FONT_UI;
    c.fillStyle = C.suave;
    c.fillText('CONOCER · APRENDER · PREVENIR · TRANSFORMAR', x + 22, y + 40);

    // 4 Modos (centro)
    const modos = [
      { id: 'ciudadano', lbl: '🏘️ Ciudadano' },
      { id: 'educativo', lbl: '🎓 Educativo' },
      { id: 'cientifico', lbl: '🔬 Científico' },
      { id: 'docente', lbl: '📋 Docente' }
    ];
    let mx = x + 296;
    const modoBoxes = {};
    modos.forEach((m) => {
      c.font = '600 11.5px ' + FONT_UI;
      const mw = c.measureText(m.lbl).width + 20;
      const act = modo === m.id;
      rrect(c, mx, y + 15, mw, 28, 8);
      if (act) {
        const gm = c.createLinearGradient(mx, y + 15, mx + mw, y + 43);
        gm.addColorStop(0, '#14b8a6');
        gm.addColorStop(1, '#8b5cf6');
        c.fillStyle = gm;
      } else {
        c.fillStyle = 'rgba(148, 163, 184, 0.10)';
      }
      c.fill();
      c.fillStyle = act ? '#ffffff' : C.texto;
      c.fillText(m.lbl, mx + 10, y + 29.5);
      modoBoxes[m.id] = { x: mx, y: y + 15, w: mw, h: 28 };
      mx += mw + 6;
    });

    // Acciones derecha: Avisar, SeñaSegura, Mi perfil, IA, ...
    const accs = [
      { id: 'avisar', lbl: '💬 Avisar', hi: true },
      { id: 'sena', lbl: '🤟 SeñaSegura' },
      { id: 'perfil', lbl: '👤 Perfil' },
      { id: 'ia', lbl: '⚙️ IA' }
    ];
    let ax = x + w - 22;
    const accBoxes = {};
    for (let i = accs.length - 1; i >= 0; i--) {
      const a = accs[i];
      c.font = '600 11px ' + FONT_UI;
      const aw = c.measureText(a.lbl).width + 16;
      ax -= aw;
      rrect(c, ax, y + 16, aw, 26, 7);
      c.fillStyle = a.hi ? 'rgba(45, 212, 191, 0.22)' : 'rgba(148, 163, 184, 0.12)';
      c.fill();
      c.strokeStyle = a.hi ? 'rgba(45, 212, 191, 0.55)' : C.borde;
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = a.hi ? '#5eead4' : C.texto;
      c.fillText(a.lbl, ax + 8, y + 29.5);
      accBoxes[a.id] = { x: ax, y: y + 16, w: aw, h: 26 };
      ax -= 6;
    }

    // --- TIRA DE 4 INDICADORES ---
    const indBoxes = [];
    if (showInd) {
      const inds = [
        { etq: 'OBSERVADO', tipo: 'obs', val: '470', sub: 'sismos M≥4 · USGS' },
        { etq: 'OBSERVADO', tipo: 'obs', val: '+2,73 °C', sub: 'ONI SON 2026 · NOAA', col: C.naranja },
        { etq: 'PRONÓSTICO', tipo: 'pro', val: '29 °C', sub: 'Cartago · Open-Meteo', col: C.sol },
        { etq: 'MODELO', tipo: 'mod', val: '118 m³/s', sub: 'Río La Vieja · GloFAS', col: C.azul }
      ];
      const iw = 148, ih = 52, gap = 8;
      const startX = x + (w - (iw * 4 + gap * 3)) / 2 - 44;
      const iy = y + 60;
      inds.forEach((it, idx) => {
        const ix = startX + idx * (iw + gap);
        rrect(c, ix, iy, iw, ih, 10);
        c.fillStyle = 'rgba(12, 22, 32, 0.86)';
        c.fill();
        c.strokeStyle = C.borde;
        c.lineWidth = 1;
        c.stroke();
        badge(c, ix + 8, iy + 5, it.etq, it.tipo, false);
        c.font = '800 15px ' + FONT_MONO;
        c.fillStyle = it.col || C.blanco;
        c.textBaseline = 'top';
        c.fillText(it.val, ix + 8, iy + 26);
        c.font = '500 9.5px ' + FONT_UI;
        c.fillStyle = C.suave;
        c.fillText(it.sub, ix + 8, iy + 41);
        indBoxes.push({ x: ix, y: iy, w: iw, h: ih });
      });
    }

    // --- PANEL IZQUIERDO: CAPAS ---
    const capasBox = { x: x + 10, y: y + 60, w: 196, h: h - 98 };
    if (showCapas) {
      rrect(c, capasBox.x, capasBox.y, capasBox.w, capasBox.h, 12);
      c.fillStyle = C.vidrio;
      c.fill();
      c.strokeStyle = C.borde;
      c.stroke();
      c.font = '800 11px ' + FONT_UI;
      c.fillStyle = C.acento;
      c.textBaseline = 'top';
      c.fillText('CAPAS', capasBox.x + 12, capasBox.y + 10);

      const items = [
        ['☑ Comunas (8)', C.acento],
        ['☐ Barrios (213)', C.texto],
        ['☑ Colegios (26)', C.rosa],
        ['☑ Epicentros USGS', C.naranja],
        ['☐ Columnas 3D', C.rojo],
        ['☑ Ríos y quebradas', C.azul]
      ];
      items.forEach((it, i) => {
        c.font = '500 11px ' + FONT_UI;
        c.fillStyle = it[1];
        c.fillText(it[0], capasBox.x + 12, capasBox.y + 32 + i * 21);
      });

      // Filtro de sismos
      const fy = capasBox.y + 170;
      c.font = '700 10px ' + FONT_UI;
      c.fillStyle = C.suave;
      c.fillText('FILTRO DE SISMOS', capasBox.x + 12, fy);
      c.font = '600 10.5px ' + FONT_MONO;
      c.fillStyle = C.texto;
      c.fillText('Magnitud ≥ ' + (opts.magMin || '4,0'), capasBox.x + 12, fy + 18);
      // Barra slider magnitud
      rrect(c, capasBox.x + 12, fy + 34, capasBox.w - 24, 5, 3);
      c.fillStyle = 'rgba(148,163,184,0.25)';
      c.fill();
      rrect(c, capasBox.x + 12, fy + 34, 42, 5, 3);
      c.fillStyle = C.acento;
      c.fill();

      const anio = opts.anio || 2026;
      c.fillStyle = C.texto;
      c.fillText('Hasta el año: ' + anio, capasBox.x + 12, fy + 48);
      rrect(c, capasBox.x + 12, fy + 64, capasBox.w - 24, 5, 3);
      c.fillStyle = 'rgba(148,163,184,0.25)';
      c.fill();
      const fracAnio = clamp((anio - 1970) / (2050 - 1970), 0, 1);
      rrect(c, capasBox.x + 12, fy + 64, (capasBox.w - 24) * fracAnio, 5, 3);
      c.fillStyle = anio > 2026 ? C.acento2 : C.acento;
      c.fill();

      // Leyenda profundidad
      const ly = fy + 84;
      c.font = '600 9.5px ' + FONT_UI;
      c.fillStyle = C.suave;
      c.fillText('Profundidad:', capasBox.x + 12, ly);
      const profs = [[C.rojo, '0–35'], [C.sol, '35–70'], [C.lima, '70–150'], [C.azul, '>150']];
      profs.forEach((p, idx) => {
        const px = capasBox.x + 12 + (idx % 2) * 86;
        const py = ly + 16 + Math.floor(idx / 2) * 16;
        c.fillStyle = p[0];
        c.beginPath(); c.arc(px + 4, py + 5, 4, 0, Math.PI * 2); c.fill();
        c.fillStyle = C.texto;
        c.fillText(p[1] + ' km', px + 13, py);
      });
    }

    // --- PANEL DERECHO (5 PESTAÑAS) ---
    const derBox = { x: x + w - 310, y: y + 60, w: 300, h: h - 98 };
    const tabBoxes = {};
    if (showDer) {
      rrect(c, derBox.x, derBox.y, derBox.w, derBox.h, 12);
      c.fillStyle = C.vidrio;
      c.fill();
      c.strokeStyle = C.borde;
      c.stroke();

      const tabs = [
        { id: 'ia', lbl: '✨ IA' },
        { id: 'datos', lbl: '📈 Datos' },
        { id: 'ciencia', lbl: '🔬 Ciencia' },
        { id: 'evac', lbl: '🚨 Evacuar' },
        { id: 'avisos', lbl: '📣 Avisos' }
      ];
      const tw = (derBox.w - 16) / tabs.length;
      tabs.forEach((tb, idx) => {
        const tx = derBox.x + 8 + idx * tw;
        const ty = derBox.y + 8;
        const act = tab === tb.id;
        rrect(c, tx, ty, tw - 3, 26, 7);
        c.fillStyle = act ? 'rgba(45, 212, 191, 0.22)' : 'transparent';
        c.fill();
        if (act) {
          c.strokeStyle = 'rgba(45, 212, 191, 0.55)';
          c.lineWidth = 1;
          c.stroke();
        }
        c.font = '700 9.5px ' + FONT_UI;
        c.fillStyle = act ? '#5eead4' : C.suave;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(tb.lbl, tx + (tw - 3) / 2, ty + 13.5);
        tabBoxes[tb.id] = { x: tx, y: ty, w: tw - 3, h: 26 };
      });
      c.textAlign = 'left';
    }

    // Footer aviso educativo
    rrect(c, x + 218, y + h - 28, w - 540, 20, 6);
    c.fillStyle = 'rgba(12, 22, 32, 0.85)';
    c.fill();
    c.font = '500 9.5px ' + FONT_UI;
    c.fillStyle = C.suave;
    c.textBaseline = 'middle';
    c.fillText('Material educativo. No es alerta oficial ni predice sismos. Emergencias: 123 · UNGRD.', x + 228, y + h - 18);

    c.restore(); // fin clip
    c.restore();

    return { x, y, w, h, cx, cy, modoBoxes, accBoxes, indBoxes, capasBox, derBox, tabBoxes };
  }

  // Recuadro pulsante de foco (un solo foco por frase)
  function resalta(c, x, y, w, h, a, color, lt) {
    if (a <= 0.01) return;
    const col = color || C.acento;
    const pulse = 1 + Math.sin((lt || 0) * 6.0) * 0.018;
    c.save();
    c.globalAlpha = clamp(a, 0, 1);
    const cx = x + w / 2, cy = y + h / 2;
    c.translate(cx, cy);
    c.scale(pulse, pulse);
    c.translate(-cx, -cy);
    rrect(c, x - 4, y - 4, w + 8, h + 8, 12);
    c.strokeStyle = col;
    c.lineWidth = 2.6;
    c.shadowColor = col;
    c.shadowBlur = 14;
    c.stroke();
    c.restore();
  }

  // Rótulo con línea conectora
  function etiqueta(c, texto, x, y, xa, ya, a, color) {
    if (a <= 0.01) return;
    const col = color || C.acento;
    c.save();
    c.globalAlpha = clamp(a, 0, 1);
    c.strokeStyle = col;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(xa, ya);
    c.lineTo(x, y);
    c.stroke();
    c.beginPath();
    c.arc(xa, ya, 4, 0, Math.PI * 2);
    c.fillStyle = col;
    c.fill();

    c.font = '700 13px ' + FONT_UI;
    const tw = c.measureText(texto).width + 20;
    const bx = clamp(x >= xa ? x : x - tw, 44, W - tw - 44);
    const by = clamp(y - 15, 84, SUB_Y - 36);
    rrect(c, bx, by, tw, 30, 8);
    c.fillStyle = 'rgba(11, 22, 32, 0.94)';
    c.fill();
    c.strokeStyle = col;
    c.lineWidth = 1.4;
    c.stroke();
    c.fillStyle = C.blanco;
    c.textBaseline = 'middle';
    c.fillText(texto, bx + 10, by + 15);
    c.restore();
  }

  // Cursor con anillo expansivo al hacer clic
  function cursor(c, x, y, clicProg, a) {
    if (a != null && a <= 0.01) return;
    c.save();
    c.globalAlpha = a == null ? 1 : clamp(a, 0, 1);
    if (clicProg > 0 && clicProg < 1) {
      c.beginPath();
      c.arc(x, y, 6 + clicProg * 28, 0, Math.PI * 2);
      c.strokeStyle = C.acento;
      c.globalAlpha *= 1 - clicProg;
      c.lineWidth = 2.5;
      c.stroke();
      c.globalAlpha = a == null ? 1 : clamp(a, 0, 1);
    }
    c.translate(x, y);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, 22);
    c.lineTo(6, 16);
    c.lineTo(11, 25);
    c.lineTo(14.5, 23.2);
    c.lineTo(9.5, 14.5);
    c.lineTo(17, 14.5);
    c.closePath();
    c.fillStyle = '#ffffff';
    c.fill();
    c.strokeStyle = '#0b1620';
    c.lineWidth = 1.6;
    c.stroke();
    c.restore();
  }

  // Fórmulas término a término (ISO 80000: variables cursivas, números/unidades redondas, '=' vectorial)
  // piezas: [{v:'b'}, {op:'='}, {n:'0,956'}, {op:'±'}, {n:'0,074'}, {u:' km/s'}, {sub:'10'}, {sup:'2'}]
  function formula(c, piezas, x, y, opts) {
    const o = opts || {};
    const size = o.size || 20;
    const col = o.color || C.blanco;
    c.save();
    if (o.alpha != null) c.globalAlpha *= o.alpha;
    let cx = x;
    c.textBaseline = 'middle';

    piezas.forEach((p) => {
      if (p.op === '=') {
        // Dos barras vectoriales separadas para que a 720p/1080p nunca se confunda con '-'
        const bw = size * 0.56;
        const gap = Math.max(2.6, size * 0.14);
        cx += size * 0.22;
        c.fillStyle = p.color || col;
        c.fillRect(cx, y - gap - 1, bw, Math.max(1.8, size * 0.08));
        c.fillRect(cx, y + gap - 1, bw, Math.max(1.8, size * 0.08));
        cx += bw + size * 0.22;
        return;
      }
      if (p.v != null) {
        c.font = 'italic 600 ' + size + 'px ' + FONT_MATH;
        c.fillStyle = p.color || '#5eead4';
        c.fillText(p.v, cx, y);
        cx += c.measureText(p.v).width;
      } else if (p.n != null) {
        c.font = '600 ' + size + 'px ' + FONT_MONO;
        c.fillStyle = p.color || col;
        c.fillText(p.n, cx, y);
        cx += c.measureText(p.n).width;
      } else if (p.u != null) {
        c.font = '500 ' + Math.round(size * 0.88) + 'px ' + FONT_UI;
        c.fillStyle = p.color || '#fcd34d';
        c.fillText(p.u, cx, y);
        cx += c.measureText(p.u).width;
      } else if (p.op != null) {
        c.font = '600 ' + size + 'px ' + FONT_UI;
        c.fillStyle = p.color || C.texto;
        const txt = ' ' + p.op + ' ';
        c.fillText(txt, cx, y);
        cx += c.measureText(txt).width;
      } else if (p.t != null) {
        c.font = '500 ' + size + 'px ' + FONT_UI;
        c.fillStyle = p.color || col;
        c.fillText(p.t, cx, y);
        cx += c.measureText(p.t).width;
      } else if (p.sub != null) {
        c.font = '600 ' + Math.round(size * 0.65) + 'px ' + FONT_MONO;
        c.fillStyle = p.color || col;
        c.fillText(p.sub, cx, y + size * 0.30);
        cx += c.measureText(p.sub).width;
      } else if (p.sup != null) {
        c.font = '700 ' + Math.round(size * 0.65) + 'px ' + FONT_MONO;
        c.fillStyle = p.color || col;
        c.fillText(p.sup, cx, y - size * 0.34);
        cx += c.measureText(p.sup).width;
      }
    });
    c.restore();
    return cx - x;
  }

  // Ejes cartesianos con magnitudes y unidades explícitas
  function ejes(c, x, y, w, h, opts) {
    const o = opts || {};
    c.save();
    // Rejilla interior
    c.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    c.lineWidth = 1;
    const nx = o.nx || 5, ny = o.ny || 4;
    for (let i = 1; i <= nx; i++) {
      const gx = x + (w * i) / nx;
      c.beginPath(); c.moveTo(gx, y); c.lineTo(gx, y + h); c.stroke();
    }
    for (let j = 0; j < ny; j++) {
      const gy = y + (h * j) / ny;
      c.beginPath(); c.moveTo(x, gy); c.lineTo(x + w, gy); c.stroke();
    }
    // Ejes principales
    c.strokeStyle = 'rgba(226, 232, 240, 0.65)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x, y); c.lineTo(x, y + h); c.lineTo(x + w, y + h);
    c.stroke();

    // Etiquetas de ejes
    c.font = '600 11px ' + FONT_UI;
    c.fillStyle = C.suave;
    c.textAlign = 'right';
    c.textBaseline = 'top';
    if (o.xlabel) c.fillText(o.xlabel, x + w, y + h + 6);
    c.textAlign = 'left';
    c.textBaseline = 'bottom';
    if (o.ylabel) c.fillText(o.ylabel, x + 4, y - 4);
    c.restore();
  }

  // Curva animada progresiva (prog en [0..1])
  function curva(c, pts, prog, color, lw) {
    if (!pts || pts.length < 2 || prog <= 0.001) return;
    const maxIdx = clamp(prog, 0, 1) * (pts.length - 1);
    const full = Math.floor(maxIdx);
    const frac = maxIdx - full;
    c.save();
    c.strokeStyle = color || C.acento;
    c.lineWidth = lw || 2.6;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= full; i++) c.lineTo(pts[i][0], pts[i][1]);
    if (full < pts.length - 1 && frac > 0) {
      c.lineTo(lerp(pts[full][0], pts[full + 1][0], frac), lerp(pts[full][1], pts[full + 1][1], frac));
    }
    c.stroke();
    c.restore();
  }

  // Texto multilínea con salto automático (respeta saltos explícitos \n)
  function textoWrap(c, texto, x, y, maxW, lineH, opts) {
    const o = opts || {};
    c.save();
    c.font = o.font || ('500 14px ' + FONT_UI);
    c.fillStyle = o.color || C.texto;
    c.textBaseline = 'top';
    const paragraphs = String(texto || '').split('\n');
    let cy = y;
    paragraphs.forEach((para) => {
      const trimmed = para.trim();
      if (!trimmed) {
        cy += lineH * 0.6;
        return;
      }
      const words = trimmed.split(/\s+/);
      let line = '';
      for (let i = 0; i < words.length; i++) {
        const test = line ? line + ' ' + words[i] : words[i];
        if (c.measureText(test).width > maxW && line) {
          c.fillText(line, x, cy);
          line = words[i];
          cy += lineH;
        } else {
          line = test;
        }
      }
      if (line) {
        c.fillText(line, x, cy);
        cy += lineH;
      }
    });
    c.restore();
    return cy;
  }

  // Franja de subtítulos (y = 606..706) — idéntica en el reproductor y en el MP4
  function subtitulo(c, texto, progresoCap, capIdx, totalCaps) {
    c.save();
    // Banda oscura semitransparente
    rrect(c, 36, 606, W - 72, 92, 14);
    c.fillStyle = 'rgba(7, 14, 22, 0.92)';
    c.fill();
    c.strokeStyle = 'rgba(45, 212, 191, 0.25)';
    c.lineWidth = 1.2;
    c.stroke();

    // Barra de progreso del capítulo en la parte superior de la caja
    rrect(c, 52, 612, (W - 104) * clamp(progresoCap || 0, 0, 1), 3, 2);
    const gp = c.createLinearGradient(52, 0, W - 52, 0);
    gp.addColorStop(0, C.acento);
    gp.addColorStop(1, C.acento2);
    c.fillStyle = gp;
    c.fill();

    // Número de capítulo discreto a la izquierda
    c.font = '700 11px ' + FONT_MONO;
    c.fillStyle = C.suave;
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillText('CAP ' + String((capIdx || 0) + 1).padStart(2, '0') + '/' + String(totalCaps || 10).padStart(2, '0'), 54, 632);

    // Texto de subtítulo centrado (máx 2 líneas limpias)
    if (texto) {
      c.font = '600 20px ' + FONT_UI;
      c.fillStyle = '#f8fafc';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const maxW = W - 160;
      const words = texto.split(/\s+/);
      const lines = [];
      let cur = '';
      words.forEach((w) => {
        const test = cur ? cur + ' ' + w : w;
        if (c.measureText(test).width > maxW && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = test;
        }
      });
      if (cur) lines.push(cur);
      const shown = lines.slice(0, 2);
      if (shown.length === 1) {
        c.fillText(shown[0], W / 2, 658);
      } else {
        c.fillText(shown[0], W / 2, 646);
        c.fillText(shown[1], W / 2, 674);
      }
    }
    c.restore();
  }

  const LIB = {
    W, H, SUB_Y, C, FONT_UI, FONT_MONO, FONT_MATH,
    clamp, lerp, ez, ezOut, seg, vis, ruta, clic,
    rrect, fondo, titulo, tarjeta, badge, ventana,
    resalta, etiqueta, cursor, formula, ejes, curva, textoWrap, subtitulo
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = LIB;
  }
  if (root) {
    root.CV360_TUTORIAL_LIB = LIB;
  }
})(typeof window !== 'undefined' ? window : globalThis);
