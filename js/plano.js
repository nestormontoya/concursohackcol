/* ==========================================================================
   Plano — plano cartesiano estilo GeoGebra (canvas 2D puro, sin librerías)
   Cartago Viva 360 IA · Español de Colombia (coma decimal en los números)

   Uso:   const p = Plano.crear(contenedor, { x:[-10,10], y:[-6,6], titulo, ejeX, ejeY,
                                             alto, igualEscala, logY, tema, id });
   Objetos: p.funcion, p.parametrica, p.puntos, p.barras, p.segmento, p.flecha,
            p.texto, p.franja, p.punto  → manejador { set(opts), quitar(), visible(b) }
   Vista:   p.vista([x0,x1],[y0,y1]) · p.vista() → vista actual · p.ajustar()
   Otros:   p.limpiar() p.redibujar() p.destruir() p.png() p.alCambiarVista(fn)
   Puras:   Plano._puras (tics, formato, transformaciones, zoom, muestreo) — se prueban en Node.
   Regla de diseño: NADA SE SUPERPONE.
   · Márgenes reservados fuera del área de datos: franja superior (título + burbuja del panel),
     margen izquierdo (rótulo del eje y, vertical), franja inferior (rótulo del eje x y leyenda en
     filas; si ocupa más del 28 % del alto va por páginas con «p/n ▸»). El área de datos es lo que queda.
   · Dentro del área de datos: el paso de los tics se ensancha si las etiquetas no caben; los números
     se saltan donde chocarían con el panel abierto o con textos; los textos del usuario y las
     etiquetas de puntos se reubican (o se omiten) si chocan entre sí.
   · El tooltip elige la esquina libre que no tapa título, rótulos, leyenda ni panel.
   · El panel arranca plegado (burbuja en la franja superior); abierto flota sobre los datos.
   ========================================================================== */
const Plano = (() => {
  'use strict';

  /* ======================================================================
     1. FUNCIONES PURAS (sin DOM)
     ====================================================================== */
  const MENOS = '\u2212';           // signo menos tipográfico
  const ESP_MILES = '\u202F';       // espacio fino no separable para los miles (12 345)
  const SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };

  const limpiar = (v) => (Number.isFinite(v) ? parseFloat(v.toPrecision(12)) : v);
  const superindice = (n) => String(n).split('').map((c) => SUP[c] || c).join('');
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const log10 = (v) => Math.log10(v);

  /** Paso «bonito» 1-2-5 × 10ⁿ: el menor que sea ≥ minimo. */
  function pasoBonito(minimo) {
    if (!(minimo > 0) || !Number.isFinite(minimo)) return { paso: 1, mant: 1, exp: 0, subdiv: 5 };
    let exp = Math.floor(log10(minimo));
    const r = minimo / Math.pow(10, exp);
    let mant;
    if (r <= 1 + 1e-9) mant = 1;
    else if (r <= 2 + 1e-9) mant = 2;
    else if (r <= 5 + 1e-9) mant = 5;
    else { mant = 1; exp += 1; }
    return { paso: limpiar(mant * Math.pow(10, exp)), mant, exp, subdiv: mant === 2 ? 4 : 5 };
  }

  /** Tics = múltiplos enteros k·paso en [min, max], sin ruido de coma flotante. */
  function tics(min, max, paso, limite = 2000) {
    const out = [];
    if (!(paso > 0) || !Number.isFinite(min) || !Number.isFinite(max) || max < min) return out;
    const k0 = Math.ceil(min / paso - 1e-9), k1 = Math.floor(max / paso + 1e-9);
    if (k1 - k0 > limite) return out;
    for (let k = k0; k <= k1; k++) out.push(k === 0 ? 0 : limpiar(k * paso));
    return out;
  }

  const agrupar = (entera) => (entera.length < 5 ? entera : entera.replace(/\B(?=(\d{3})+(?!\d))/g, ESP_MILES));
  function aTexto(abs, dec) {
    const [e, d] = abs.toFixed(dec).split('.');
    return agrupar(e) + (d ? ',' + d : '');
  }

  /** Notación científica mantisa×10ⁿ con 'dec' decimales como máximo en la mantisa. */
  function cientifica(v, dec) {
    const neg = v < 0, a = Math.abs(v);
    let e = Math.floor(log10(a));
    let ms = (a / Math.pow(10, e)).toFixed(Math.max(0, dec));
    if (parseFloat(ms) >= 10) { e += 1; ms = (a / Math.pow(10, e)).toFixed(Math.max(0, dec)); }
    if (ms.includes('.')) ms = ms.replace(/0+$/, '').replace(/\.$/, '');
    ms = ms.replace('.', ',');
    const pot = '10' + superindice(e);
    return (neg ? MENOS : '') + (ms === '1' ? pot : ms + '×' + pot);
  }

  /** Etiqueta de un tic: los decimales salen del paso, no del valor. */
  function fmtTic(v, paso) {
    if (!Number.isFinite(v)) return '';
    if (Math.abs(v) < Math.abs(paso) * 1e-7) return '0';
    const ePaso = Math.floor(log10(Math.abs(paso)) + 1e-9);
    const a = Math.abs(v);
    if (a >= 1e6 || ePaso <= -5) return cientifica(v, Math.floor(log10(a) + 1e-12) - ePaso);
    const t = aTexto(a, Math.max(0, -ePaso));
    return /^[0,]+$/.test(t) ? '0' : (v < 0 ? MENOS : '') + t;
  }

  /** Número general (tooltips, etiquetas): 'sig' cifras significativas, coma decimal. */
  function fmtNum(v, sig = 4) {
    if (v === 0) return '0';
    if (v == null || Number.isNaN(v)) return 'indefinido';
    if (v === Infinity) return '∞';
    if (v === -Infinity) return MENOS + '∞';
    const a = Math.abs(v);
    if (a >= 1e6 || a < 1e-4) return cientifica(v, sig - 1);
    let t = a.toFixed(Math.max(0, sig - 1 - Math.floor(log10(a))));
    if (t.includes('.')) t = t.replace(/0+$/, '').replace(/\.$/, '');
    const [e, d] = t.split('.');
    const s = agrupar(e) + (d ? ',' + d : '');
    return s === '0' ? '0' : (v < 0 ? MENOS : '') + s;
  }

  /** Potencia de 10 en escala log: escrita «plana» entre 10⁻³ y 10⁴; si no, 10ⁿ. */
  const fmtPot = (k) => (k >= -3 && k <= 4 ? fmtTic(Math.pow(10, k), Math.pow(10, Math.min(k, 0))) : '10' + superindice(k));
  const fmtLogMenor = (m, k) => (k >= -3 && k <= 3 ? fmtTic(limpiar(m * Math.pow(10, k)), Math.pow(10, Math.min(k, 0))) : m + '×10' + superindice(k));

  /** Tics de escala log para [y0, y1] (y0 > 0) en 'altoPx' píxeles.
   *  { lineal, mayores:[{v,etq}], menores:[{v,etq?}], pxDec, alfaMenor } */
  function ticsLog(y0, y1, altoPx) {
    const res = { lineal: false, mayores: [], menores: [], pxDec: 0, alfaMenor: 0 };
    if (!(y0 > 0) || !(y1 > y0) || !(altoPx > 0)) return res;
    const d0 = log10(y0), d1 = log10(y1), dec = d1 - d0;
    const pxDec = altoPx / dec; res.pxDec = pxDec;
    if (dec < 0.75) {               // muy acercado: tics lineales bonitos (densidad mínima arriba)
      res.lineal = true;
      const pxPorUnidadMin = altoPx / (dec * Math.LN10 * y1);
      const pb = pasoBonito(40 / pxPorUnidadMin);
      res.paso = pb.paso;
      res.mayores = tics(y0, y1, pb.paso).filter((v) => v > 0).map((v) => ({ v, etq: fmtTic(v, pb.paso) }));
      res.menores = tics(y0, y1, limpiar(pb.paso / pb.subdiv)).filter((v) => v > 0).map((v) => ({ v }));
      res.alfaMenor = 1;
      return res;
    }
    const cada = pxDec >= 22 ? 1 : pasoBonito(22 / pxDec).paso;   // una década de cada 1, 2, 5, 10…
    const k0 = Math.floor(d0), k1 = Math.ceil(d1);
    if (k1 - k0 > 4000) return res;
    for (let k = k0; k <= k1; k++) {
      const v = Math.pow(10, k);
      const dentro = v >= y0 * (1 - 1e-9) && v <= y1 * (1 + 1e-9);
      if (k % cada === 0 && dentro) res.mayores.push({ v, etq: fmtPot(k) });
      if (cada === 1 && pxDec >= 14) {
        for (let m = 2; m <= 9; m++) {
          const w = limpiar(m * v);
          if (w < y0 || w > y1) continue;
          const etiq = pxDec >= 420 || (pxDec >= 260 && m % 2 === 0) || (pxDec >= 170 && (m === 2 || m === 5));
          res.menores.push(etiq ? { v: w, etq: fmtLogMenor(m, k) } : { v: w });
        }
      } else if (cada > 1 && k % cada !== 0 && pxDec >= 4 && dentro) res.menores.push({ v });
    }
    res.alfaMenor = cada === 1 ? clamp((pxDec - 14) / 40, 0, 1) : clamp((pxDec - 4) / 8, 0, 1);
    return res;
  }

  /* ---------- Transformaciones mundo ↔ pantalla (con logY se trabaja en log10 y) ---------- */
  const T = (y, logY) => (logY ? (y > 0 ? log10(y) : NaN) : y);
  const Ti = (Y, logY) => (logY ? Math.pow(10, Y) : Y);

  function transformacion(v, W, H, logY = false) {
    const Y0 = T(v.y0, logY), Y1 = T(v.y1, logY);
    const sx = W / (v.x1 - v.x0), sy = H / (Y1 - Y0);
    return {
      sx, sy, W, H,
      aPx: (x) => (x - v.x0) * sx,
      aPy: (y) => H - (T(y, logY) - Y0) * sy,
      deX: (px) => v.x0 + px / sx,
      deY: (py) => Ti(Y0 + (H - py) / sy, logY),
    };
  }

  /** Zoom anclado: u, w = fracción del ancla desde la izquierda / desde abajo; f > 1 acerca. */
  function zoomAnclado(v, fx, fy, u, w, logY = false) {
    const Y0 = T(v.y0, logY), Y1 = T(v.y1, logY);
    const ax = v.x0 + u * (v.x1 - v.x0), ay = Y0 + w * (Y1 - Y0);
    const nx = (v.x1 - v.x0) / fx, ny = (Y1 - Y0) / fy, nY0 = ay - w * ny;
    return { x0: ax - u * nx, x1: ax - u * nx + nx, y0: Ti(nY0, logY), y1: Ti(nY0 + ny, logY) };
  }
  const zoomEnPixel = (v, f, px, py, W, H, logY = false, fy) => zoomAnclado(v, f, fy == null ? f : fy, px / W, 1 - py / H, logY);

  /** Zoom de rueda con animación: el ancla se toma en la vista MOSTRADA y la nueva vista objetivo
   *  conserva esa misma fracción; así la interpolación lineal mantiene fijo el punto bajo el cursor. */
  function zoomObjetivo(mostrada, objetivo, fx, fy, u, w, logY = false) {
    const Y0v = T(mostrada.y0, logY), Y1v = T(mostrada.y1, logY);
    const ax = mostrada.x0 + u * (mostrada.x1 - mostrada.x0), ay = Y0v + w * (Y1v - Y0v);
    const nx = (objetivo.x1 - objetivo.x0) / fx, nY = (T(objetivo.y1, logY) - T(objetivo.y0, logY)) / fy;
    const nY0 = ay - w * nY;
    return { x0: ax - u * nx, x1: ax - u * nx + nx, y0: Ti(nY0, logY), y1: Ti(nY0 + nY, logY) };
  }

  function desplazar(v, dpx, dpy, W, H, logY = false) {
    const Y0 = T(v.y0, logY), Y1 = T(v.y1, logY);
    const dx = -dpx * (v.x1 - v.x0) / W, dY = dpy * (Y1 - Y0) / H;
    return { x0: v.x0 + dx, x1: v.x1 + dx, y0: Ti(Y0 + dY, logY), y1: Ti(Y1 + dY, logY) };
  }

  function interpolar(a, b, t, logY = false) {
    const L = (p, q) => p + (q - p) * t;
    return { x0: L(a.x0, b.x0), x1: L(a.x1, b.x1), y0: Ti(L(T(a.y0, logY), T(b.y0, logY)), logY), y1: Ti(L(T(a.y1, logY), T(b.y1, logY)), logY) };
  }

  /** Reescala un eje por 'factor' (> 1 acerca) dejando fija la coordenada 'ancla' (mundo). */
  function escalarEje(v, eje, factor, ancla, logY = false) {
    if (eje === 'x') return { ...v, x0: ancla + (v.x0 - ancla) / factor, x1: ancla + (v.x1 - ancla) / factor };
    const A = T(ancla, logY);
    return { ...v, y0: Ti(A + (T(v.y0, logY) - A) / factor, logY), y1: Ti(A + (T(v.y1, logY) - A) / factor, logY) };
  }

  /** Igual escala: ajusta el rango y alrededor de su centro para que px/unidad(y) = px/unidad(x). */
  function igualarEscala(v, W, H) {
    const s = W / (v.x1 - v.x0), cy = (v.y0 + v.y1) / 2, h = H / s;
    return { ...v, y0: cy - h / 2, y1: cy + h / 2 };
  }

  const vistaValida = (v, logY) => !!v && [v.x0, v.x1, v.y0, v.y1].every(Number.isFinite)
    && v.x1 - v.x0 > 1e-12 * Math.max(1, Math.abs(v.x0)) && v.x1 - v.x0 < 1e15
    && (logY ? v.y0 > 0 && v.y1 / v.y0 > 1 + 1e-9 && v.y1 / v.y0 < 1e300 : v.y1 - v.y0 > 1e-12 * Math.max(1, Math.abs(v.y0)) && v.y1 - v.y0 < 1e15);

  /* ---------- Rectángulos (para evitar superposiciones) ---------- */
  const choca = (a, b, m = 0) => !!a && !!b && a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
  const chocaAlguna = (r, zonas, m = 0) => zonas.some((z) => choca(r, z, m));
  const solape = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

  /** Elige la primera posición candidata (x, y) cuyo rectángulo w×h cabe en W×H y no choca;
   *  si ninguna sirve, la de menor área solapada. */
  function colocar(cands, w, h, W, H, zonas, m = 2) {
    let mejor = null, area = Infinity;
    for (const [x0, y0] of cands) {
      const r = { x: clamp(x0, 2, Math.max(2, W - w - 2)), y: clamp(y0, 2, Math.max(2, H - h - 2)), w, h };
      if (!chocaAlguna(r, zonas, m)) return r;
      const a = zonas.reduce((s, z) => s + solape(r, z), 0);
      if (a < area) { area = a; mejor = r; }
    }
    return mejor;
  }

  /* ---------- Muestreo adaptativo ---------- */
  const evaluar = (f, x) => { try { return +f(x); } catch (e) { return NaN; } };
  const LIM = 1e5;   // coordenadas de pantalla recortadas a ±1e5 px

  /** y = f(x) en [a, b] → { trazos:[[px,py,…],…], evals, agotado }. Corta en NaN/±∞ y en saltos
   *  (asíntotas, escalones): un salto es una diferencia > 'salto' px que no se reduce al subdividir. */
  function muestrearFuncion(f, a, b, tr, op = {}) {
    const maxEval = op.maxEval || 12000, maxProf = op.maxProf || 12, tol = op.tolerancia || 0.35;
    const saltoPx = op.salto || 40, H = tr.H || 400;
    const ahora = op.ahora || (() => 0), plazo = op.plazo || Infinity;
    const trazos = []; let actual = []; let evals = 0, agotado = false;
    const pa = tr.aPx(a), pb = tr.aPx(b);
    if (!(pb > pa) || !Number.isFinite(pa) || !Number.isFinite(pb)) return { trazos, evals, agotado };
    const pt = (x) => {
      evals++;
      if (evals >= maxEval || ((evals & 255) === 0 && ahora() > plazo)) agotado = true;
      const y = evaluar(f, x);
      const py = Number.isFinite(y) ? tr.aPy(y) : NaN;
      return { x, px: tr.aPx(x), py, ok: Number.isFinite(py) };
    };
    const emitir = (p) => { actual.push(p.px, clamp(p.py, -LIM, LIM)); };
    const cortar = () => { if (actual.length >= 4) trazos.push(actual); actual = []; };
    const fuera = (p, q) => (p.py < -H && q.py < -H) || (p.py > 2 * H && q.py > 2 * H);
    function hoja(p, q, prof) {
      if (!q.ok) { cortar(); return; }
      if (!p.ok) { cortar(); emitir(q); return; }
      const d = Math.abs(q.py - p.py);
      if (!fuera(p, q) && ((prof >= maxProf && d > saltoPx) || (agotado && d > H * 1.2 && Math.sign(q.py - H / 2) !== Math.sign(p.py - H / 2)))) { cortar(); emitir(q); return; }
      emitir(q);
    }
    function refinar(p, q, prof) {
      const minimo = q.px - p.px < 1e-3;
      if (prof >= maxProf || minimo || agotado) { hoja(p, q, prof >= maxProf || minimo ? maxProf : prof); return; }
      if (p.ok && q.ok && fuera(p, q)) { hoja(p, q, 0); return; }
      const m = pt((p.x + q.x) / 2);
      let dividir;
      if (p.ok !== q.ok || !m.ok) dividir = p.ok || q.ok || m.ok;
      else dividir = Math.abs(m.py - (p.py + q.py) / 2) > tol;
      if (!dividir) {
        if (!p.ok && !q.ok && !m.ok) { cortar(); return; }
        hoja(p, m, prof + 1); hoja(m, q, prof + 1); return;
      }
      refinar(p, m, prof + 1); refinar(m, q, prof + 1);
    }
    const n0 = clamp(Math.ceil((pb - pa) / (op.pasoInicial || 4)), 8, 1200);
    let p = pt(a);
    if (p.ok) emitir(p);
    for (let i = 1; i <= n0; i++) { const q = pt(a + (b - a) * (i / n0)); refinar(p, q, 0); p = q; }
    cortar();
    return { trazos, evals, agotado };
  }

  /** Curva paramétrica t → [x, y] en píxeles, con el mismo criterio de cortes. */
  function muestrearParametrica(g, t0, t1, tr, op = {}) {
    const maxEval = op.maxEval || 12000, maxProf = op.maxProf || 10, tol = op.tolerancia || 0.35;
    const saltoPx = op.salto || 40, H = tr.H || 400, W = tr.W || 600;
    const ahora = op.ahora || (() => 0), plazo = op.plazo || Infinity;
    const trazos = []; let actual = []; let evals = 0, agotado = false;
    const pt = (t) => {
      evals++;
      if (evals >= maxEval || ((evals & 255) === 0 && ahora() > plazo)) agotado = true;
      let r; try { r = g(t); } catch (e) { r = null; }
      const x = r ? +r[0] : NaN, y = r ? +r[1] : NaN;
      const px = Number.isFinite(x) ? tr.aPx(x) : NaN, py = Number.isFinite(y) ? tr.aPy(y) : NaN;
      return { t, px, py, ok: Number.isFinite(px) && Number.isFinite(py) };
    };
    const emitir = (p) => { actual.push(clamp(p.px, -LIM, LIM), clamp(p.py, -LIM, LIM)); };
    const cortar = () => { if (actual.length >= 4) trazos.push(actual); actual = []; };
    const dist = (p, q) => Math.hypot(q.px - p.px, q.py - p.py);
    // lados por los que un punto está fuera (bits: izq, der, arriba, abajo, con margen)
    const lado = (o) => (o.px < -W ? 1 : 0) | (o.px > 2 * W ? 2 : 0) | (o.py < -H ? 4 : 0) | (o.py > 2 * H ? 8 : 0);
    function hoja(p, q, prof) {
      if (!q.ok) { cortar(); return; }
      if (!p.ok) { cortar(); emitir(q); return; }
      const d = dist(p, q);
      if (!(lado(p) & lado(q)) && ((prof >= maxProf && d > saltoPx) || (agotado && d > W + H))) { cortar(); emitir(q); return; }
      emitir(q);
    }
    function refinar(p, q, prof) {
      if (prof >= maxProf || agotado) { hoja(p, q, maxProf); return; }
      const m = pt((p.t + q.t) / 2);
      let dividir;
      if (p.ok !== q.ok || !m.ok) dividir = p.ok || q.ok || m.ok;
      else {
        dividir = Math.hypot(m.px - (p.px + q.px) / 2, m.py - (p.py + q.py) / 2) > tol || dist(p, q) > 60;
        if (lado(p) & lado(q) & lado(m)) dividir = false;   // los tres fuera por el mismo lado
      }
      if (!dividir) { hoja(p, m, prof + 1); hoja(m, q, prof + 1); return; }
      refinar(p, m, prof + 1); refinar(m, q, prof + 1);
    }
    const n0 = clamp(op.muestras || 160, 8, 4000);
    let p = pt(t0);
    if (p.ok) emitir(p);
    for (let i = 1; i <= n0; i++) { const q = pt(t0 + (t1 - t0) * (i / n0)); refinar(p, q, 0); p = q; }
    cortar();
    return { trazos, evals, agotado };
  }

  const percentil = (ord, q) => (ord.length ? ord[clamp(Math.round(q * (ord.length - 1)), 0, ord.length - 1)] : NaN);

  /** Elige el paso del eje x: ≥ minPx píxeles y, además, más ancho que la etiqueta más ancha
   *  (medida con 'medir(texto)') + 'hueco' px. Así los números nunca se tocan. */
  function pasoSinChoque(x0, x1, W, medir, minPx = 76, hueco = 14) {
    const pxx = W / (x1 - x0);
    let b = pasoBonito(minPx / pxx);
    for (let i = 0; i < 8; i++) {
      const vals = tics(x0, x1, b.paso);
      let maxW = 0;
      for (const v of vals) maxW = Math.max(maxW, medir(fmtTic(v, b.paso)));
      if (maxW + hueco <= b.paso * pxx) break;
      b = pasoBonito(Math.max(b.paso * 1.0001, (maxW + hueco) / pxx));
    }
    return b;
  }

  const puras = {
    limpiar, superindice, pasoBonito, tics, ticsLog, fmtTic, fmtNum, fmtPot, pasoSinChoque,
    transformacion, zoomAnclado, zoomEnPixel, zoomObjetivo, desplazar, interpolar, escalarEje, igualarEscala, vistaValida,
    muestrearFuncion, muestrearParametrica, choca, colocar,
  };

  /* ======================================================================
     2. TEMAS
     ====================================================================== */
  const FUENTE = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const TEMAS = {
    oscuro: {
      nombre: 'Oscuro', fondo: ['#0f1f2b', '#0a141c'], menor: 'rgba(148,163,184,0.075)', mayor: 'rgba(148,163,184,0.17)',
      eje: '#cbd5e1', texto: '#cbd5e1', suave: '#8ea0b5', halo: 'rgba(10,20,28,0.88)', titulo: '#f1f5f9',
      leyenda: 'rgba(12,22,32,0.82)', leyendaBorde: 'rgba(148,163,184,0.24)', claro: false, brillo: 0,
      paleta: ['#2dd4bf', '#a78bfa', '#fbbf24', '#f472b6', '#60a5fa', '#fb7185', '#4ade80', '#fb923c'],
    },
    claro: {
      nombre: 'Claro', fondo: ['#ffffff', '#f8fafc'], menor: 'rgba(100,116,139,0.10)', mayor: 'rgba(100,116,139,0.26)',
      eje: '#1e293b', texto: '#334155', suave: '#64748b', halo: 'rgba(255,255,255,0.92)', titulo: '#0f172a',
      leyenda: 'rgba(255,255,255,0.9)', leyendaBorde: 'rgba(100,116,139,0.3)', claro: true, brillo: 0,
      paleta: ['#1565c0', '#c62828', '#2e7d32', '#6a1b9a', '#ef6c00', '#00838f', '#ad1457', '#5d4037'],
    },
    pizarra: {
      nombre: 'Pizarra', fondo: ['#21402f', '#16301f'], menor: 'rgba(240,253,244,0.055)', mayor: 'rgba(240,253,244,0.14)',
      eje: '#eef6e8', texto: '#e3ecdc', suave: '#b7c9b0', halo: 'rgba(22,48,31,0.88)', titulo: '#fbfdf8',
      leyenda: 'rgba(20,44,29,0.84)', leyendaBorde: 'rgba(240,253,244,0.22)', claro: false, brillo: 3,
      paleta: ['#fef08a', '#f9a8d4', '#93c5fd', '#fdba74', '#bef264', '#f8fafc', '#c4b5fd', '#fca5a5'],
    },
    papel: {
      nombre: 'Papel', fondo: ['#fcf8ec', '#f6efdc'], menor: 'rgba(205,110,50,0.13)', mayor: 'rgba(205,110,50,0.32)',
      eje: '#3b2f22', texto: '#4a3b2a', suave: '#7c6a55', halo: 'rgba(252,248,236,0.94)', titulo: '#2a2016',
      leyenda: 'rgba(252,248,236,0.92)', leyendaBorde: 'rgba(124,106,85,0.36)', claro: true, brillo: 0,
      paleta: ['#1d4ed8', '#b91c1c', '#15803d', '#7c3aed', '#c2410c', '#0e7490', '#a21caf', '#374151'],
    },
  };
  const ORDEN_TEMAS = ['oscuro', 'claro', 'pizarra', 'papel'];

  /* ======================================================================
     3. ÍCONOS SVG (dibujados a mano; trazo currentColor)
     ====================================================================== */
  const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
  const ICON = {
    mas: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3 20.5 20.5M10.5 7.6v5.8M7.6 10.5h5.8"/>'),
    menos: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3 20.5 20.5M7.6 10.5h5.8"/>'),
    mano: svg('<path d="M8 12.5V6.2a1.5 1.5 0 0 1 3 0v5.3M11 11V4.7a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v6.5M17 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1.2a6 6 0 0 1-4.6-2.2L4 15.1a1.6 1.6 0 0 1 2.4-2.1L8 14.6"/>'),
    casa: svg('<path d="M3.5 11.2 12 4l8.5 7.2"/><path d="M6 9.6V20h4.4v-5.3h3.2V20H18V9.6"/>'),
    encuadrar: svg('<path d="M4 8.5V4h4.5M15.5 4H20v4.5M20 15.5V20h-4.5M8.5 20H4v-4.5"/><path d="m8.5 15 2.6-3.2 2.1 2.1 2.6-3.9"/>'),
    cuadricula: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>'),
    paleta: svg('<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.3 0 1.9-.9 1.9-1.8 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8h2.1a4.2 4.2 0 0 0 4.2-4.2C21 6.9 17 3.5 12 3.5Z"/><circle cx="7.6" cy="11.6" r="1.25" fill="currentColor" stroke="none"/><circle cx="10" cy="7.6" r="1.25" fill="currentColor" stroke="none"/><circle cx="14.6" cy="7.6" r="1.25" fill="currentColor" stroke="none"/>'),
    pincel: svg('<path d="M19.6 3.6c.6.6.6 1.5 0 2.1l-7.4 7.5-2.2-2.2 7.5-7.4c.6-.6 1.5-.6 2.1 0Z"/><path d="M9.6 11.4 12 13.8c.4 2.6-1.4 4.9-4.1 5.6-1.5.4-3 .3-4.4-.2 1.3-.9 1.5-2 1.6-3.3.2-2.6 2.1-4.6 4.5-4.5Z"/>'),
    candado: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.2 10.5V7.6a3.8 3.8 0 0 1 7.6 0v2.9"/><path d="M12 14.4v2.4"/>'),
    descarga: svg('<path d="M12 3.8v11.4M7.4 10.8 12 15.4l4.6-4.6"/><path d="M4.5 16.5v2.2c0 .9.7 1.6 1.6 1.6h11.8c.9 0 1.6-.7 1.6-1.6v-2.2"/>'),
    completa: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
    salirCompleta: svg('<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>'),
    plegar: svg('<path d="M6 12h12"/>'),
    herramientas: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>'),
    agarre: svg('<circle cx="9" cy="7" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="7" r="1.1" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="9" cy="17" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="17" r="1.1" fill="currentColor" stroke="none"/>'),
  };

  /* ======================================================================
     4. ESTADO COMPARTIDO (mientras viva la página)
     ====================================================================== */
  const memoria = new Map();      // clave del plano → { panel, tema, grosor, linea, marcas, cuadricula }
  const porContenedor = new WeakMap();
  let contador = 0;
  const PANEL_MIN_ANCHO = 360;     // por debajo de este ancho del plano, el panel se pliega solo

  const ahoraMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const raf = (fn) => (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(fn) : setTimeout(() => fn(ahoraMs()), 16));
  const caf = (id) => (typeof cancelAnimationFrame !== 'undefined' ? cancelAnimationFrame(id) : clearTimeout(id));
  const arr2 = (a, def) => (Array.isArray(a) && a.length >= 2 && Number.isFinite(+a[0]) && Number.isFinite(+a[1]) ? [+a[0], +a[1]] : def);
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  function mezclarAlfa(col, a) {
    let r = 0, g = 0, b = 0;
    if (/^#/.test(col)) {
      let h = col.slice(1); if (h.length === 3) h = h.split('').map((x) => x + x).join('');
      r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    } else {
      const m = String(col).match(/[\d.]+/g); if (!m || m.length < 3) return col; [r, g, b] = m.map(Number);
    }
    return `rgba(${r},${g},${b},${a})`;
  }

  /* ======================================================================
     5. CREAR UN PLANO
     ====================================================================== */
  function crear(contenedor, opciones) {
    if (!contenedor || !contenedor.appendChild) throw new Error('Plano.crear: contenedor inválido');
    const previo = porContenedor.get(contenedor);
    if (previo) previo.destruir();

    const op = Object.assign({ x: [-10, 10], y: [-6, 6], ejeX: '', ejeY: '', titulo: '', alto: 360, igualEscala: false, logY: false, tema: 'oscuro' }, opciones || {});
    const logY = !!op.logY;
    const clave = op.id || op.titulo || ('plano-' + (++contador));
    const mem = memoria.get(clave) || {};
    memoria.set(clave, mem);

    const st = {
      tema: TEMAS[mem.tema] ? mem.tema : (TEMAS[op.tema] ? op.tema : 'oscuro'),
      cuadricula: mem.cuadricula != null ? mem.cuadricula : true,
      grosor: mem.grosor || 1,
      linea: mem.linea || 'original',
      marcas: mem.marcas != null ? mem.marcas : true,
      igual: !!op.igualEscala && !logY,
      mano: true,
      seccion: null,
    };

    const xi = arr2(op.x, [-10, 10]);
    let yi = arr2(op.y, logY ? [1, 1000] : [-6, 6]);
    if (logY && !(Math.min(...yi) > 0)) yi = [1, 1000];
    let casa = { x0: Math.min(...xi), x1: Math.max(...xi), y0: Math.min(...yi), y1: Math.max(...yi) };
    if (!vistaValida(casa, logY)) casa = logY ? { x0: -10, x1: 10, y0: 1, y1: 1000 } : { x0: -10, x1: 10, y0: -6, y1: 6 };
    let vis = { ...casa };   // vista mostrada
    let obj = { ...casa };   // vista objetivo (animación)

    /* ---------- DOM ---------- */
    const doc = contenedor.ownerDocument || document;
    const raiz = doc.createElement('div');
    raiz.className = 'pl-raiz pl-tema-' + st.tema;
    raiz.style.height = (+op.alto > 0 ? +op.alto : 360) + 'px';
    const lienzo = doc.createElement('canvas');
    lienzo.className = 'pl-lienzo';
    lienzo.setAttribute('role', 'img');
    lienzo.setAttribute('tabindex', '0');
    lienzo.setAttribute('aria-label', (op.titulo ? op.titulo + '. ' : '') + 'Plano cartesiano interactivo: rueda o pellizco para acercar, arrastrar para mover, flechas para desplazar, + y − para el zoom, 0 para restablecer.');
    const capa = doc.createElement('canvas');
    capa.className = 'pl-capa';
    capa.setAttribute('aria-hidden', 'true');
    const tip = doc.createElement('div');
    tip.className = 'pl-tip';
    tip.setAttribute('role', 'status');
    tip.setAttribute('aria-live', 'polite');
    raiz.append(lienzo, capa, tip);
    contenedor.appendChild(raiz);
    const ctx = lienzo.getContext('2d');
    const cty = capa.getContext('2d');

    // CW×CH = lienzo completo; W×H = ÁREA DE DATOS (el lienzo menos los márgenes reservados M).
    // Título (arriba), rótulo del eje y (izquierda, vertical), rótulo del eje x y leyenda (abajo)
    // viven en los márgenes: nunca tapan los datos ni se tapan entre sí.
    let CW = 0, CH = 0, W = 0, H = 0, dpr = 1;
    const M = { izq: 0, arr: 0, aba: 0 };
    let LAY = null;              // maquetación de los márgenes (coordenadas del lienzo completo)
    let vivo = true, rafId = 0, pendiente = false, ultimoT = 0, animando = false;
    let calidad = 'fino', exportando = false;
    const objetos = [];
    let idSec = 0, ciSig = 0;
    const oyentesVista = [];
    let hover = null;
    let rectsLeyenda = [];
    let leyendaPag = 0;          // página visible de la leyenda (si no cabe entera)
    let panel = null;
    let gesto = null;
    const punteros = new Map();

    const tema = () => TEMAS[st.tema];
    const tr = () => transformacion(vis, W, H, logY);
    const colorDe = (o) => o.opts.color || tema().paleta[o.ci % tema().paleta.length];

    function pedir() {
      if (!vivo || pendiente) return;
      pendiente = true;
      rafId = raf(cuadro);
    }
    function irA(v, animar = true) {
      if (!vistaValida(v, logY)) return;
      if (st.igual && W > 0 && H > 0) v = igualarEscala(v, W, H);
      obj = { ...v };
      if (!animar) vis = { ...v };
      pedir();
    }

    /* ---------- bucle bajo demanda (solo mientras algo cambia) ---------- */
    function cuadro(t) {
      pendiente = false;
      if (!vivo || !raiz.isConnected || W <= 0 || H <= 0) return;
      const dt = ultimoT ? Math.min(64, t - ultimoT) : 16; ultimoT = t;
      const ry = T(vis.y1, logY) - T(vis.y0, logY);
      const dif = Math.max(Math.abs(obj.x0 - vis.x0), Math.abs(obj.x1 - vis.x1)) / (vis.x1 - vis.x0)
        + Math.max(Math.abs(T(obj.y0, logY) - T(vis.y0, logY)), Math.abs(T(obj.y1, logY) - T(vis.y1, logY))) / ry;
      if (dif > 2e-4) {
        vis = interpolar(vis, obj, 1 - Math.exp(-dt / 55), logY);
        animando = true; calidad = 'rapido';
        pendiente = true; rafId = raf(cuadro);
      } else {
        if (animando) { vis = { ...obj }; animando = false; }
        calidad = 'fino'; ultimoT = 0;
      }
      dibujarBase();
      dibujarCapa();
      avisarVista();
    }

    let ultimaAvisada = '';
    function avisarVista() {
      if (!oyentesVista.length) return;
      const k = [vis.x0, vis.x1, vis.y0, vis.y1].join('|');
      if (k === ultimaAvisada) return;
      ultimaAvisada = k;
      const info = { x: [vis.x0, vis.x1], y: [vis.y0, vis.y1] };
      oyentesVista.slice().forEach((fn) => { try { fn(info); } catch (e) { console.error(e); } });
    }

    /* ---------- tamaño ---------- */
    function medir() {
      if (!vivo) return;
      const w = Math.round(raiz.clientWidth || 0), h = Math.round(raiz.clientHeight || 0);
      const d = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
      if (w === CW && h === CH && d === dpr) return;
      const CW0 = CW;
      CW = w; CH = h; dpr = d;
      for (const c of [lienzo, capa]) {
        c.width = Math.max(1, Math.round(CW * dpr)); c.height = Math.max(1, Math.round(CH * dpr));
        c.style.width = CW + 'px'; c.style.height = CH + 'px';
      }
      maquetar();
      if (panel) panel.alRedimensionar(CW0, CW);
      if (W > 0 && H > 0 && raiz.isConnected) { dibujarBase(); dibujarCapa(); }
    }
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => medir()); ro.observe(raiz); }
    const alRedimVentana = () => medir();
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', alRedimVentana);

    /* ======================================================================
       DIBUJO BASE
       ====================================================================== */
    const nitido = (p, lw = 1) => { const d = Math.round(lw * dpr); return (Math.round(p * dpr) + (d % 2 ? 0.5 : 0)) / dpr; };

    function textoHalo(c, s, x, y, color, halo, ancho = 3) {
      c.lineJoin = 'round'; c.miterLimit = 2;
      c.strokeStyle = halo; c.lineWidth = ancho; c.strokeText(s, x, y);
      c.fillStyle = color; c.fillText(s, x, y);
    }

    function patron(estilo, g) {
      const e = st.linea !== 'original' ? st.linea : (estilo || 'continua');
      if (e === 'discontinua') return [7 + g * 1.5, 5 + g];
      if (e === 'punteada') return [0.1, 3.2 + g * 1.4];
      return [];
    }

    /** Rectángulo del panel de herramientas en coordenadas del lienzo (con margen). */
    function zonaPanel() {
      if (!panel || exportando) return null;
      const P = panel.el;
      const w = P.offsetWidth, h = P.offsetHeight;
      if (!w || !h) return null;
      return { x: P.offsetLeft - 4, y: P.offsetTop - 4, w: w + 8, h: h + 8 };
    }

    function dibujarBase() {
      if (CW <= 0 || CH <= 0) return;
      maquetar();
      if (W <= 0 || H <= 0) return;
      const c = ctx, th = tema(), t = tr();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.setLineDash([]); c.shadowBlur = 0; c.globalAlpha = 1;
      const gr = c.createLinearGradient(0, 0, 0, CH);
      gr.addColorStop(0, th.fondo[0]); gr.addColorStop(1, th.fondo[1]);
      c.fillStyle = gr; c.fillRect(0, 0, CW, CH);

      // márgenes: título, rótulos de ejes y leyenda (fuera del área de datos)
      dibujarMargenes(c, th);

      // área de datos: origen trasladado y recortado; el panel es la única zona flotante encima
      c.save();
      try { dibujarDatos(c, th, t); } finally { c.restore(); }

      // marco fino del área de datos
      c.strokeStyle = th.mayor; c.lineWidth = 1;
      c.strokeRect(nitido(M.izq), nitido(M.arr), Math.round(W), Math.round(H));
    }

    function dibujarDatos(c, th, t) {
      c.translate(M.izq, M.arr);
      c.beginPath(); c.rect(0, 0, W, H); c.clip();
      const zp = zonaPanel();
      const zonas = zp ? [{ x: zp.x - M.izq, y: zp.y - M.arr, w: zp.w, h: zp.h }] : [];
      // textos del usuario y etiquetas de puntos móviles: se reubican si chocan entre sí o con el panel
      // (o se omiten si no hay sitio); luego son zonas que los números de los tics esquivan
      colocarTextos(c, t, zonas);

      // escalas (el paso de x se ensancha si las etiquetas no caben)
      c.font = `500 11px ${FUENTE}`;
      const bx = pasoSinChoque(vis.x0, vis.x1, W, (s) => c.measureText(s).width);
      const pxx = W / (vis.x1 - vis.x0);
      const ticX = tics(vis.x0, vis.x1, bx.paso);
      const pmx = limpiar(bx.paso / bx.subdiv);
      const alfaMx = clamp((pmx * pxx - 9) / 12, 0, 1);
      let ticY, menY, alfaMy;
      if (logY) {
        const lg = ticsLog(vis.y0, vis.y1, H);
        ticY = lg.mayores; menY = lg.menores; alfaMy = lg.alfaMenor;
      } else {
        const pxy = H / (vis.y1 - vis.y0);
        const by = pasoBonito(52 / pxy);
        ticY = tics(vis.y0, vis.y1, by.paso).map((v) => ({ v, etq: fmtTic(v, by.paso) }));
        const pmy = limpiar(by.paso / by.subdiv);
        menY = tics(vis.y0, vis.y1, pmy).map((v) => ({ v }));
        alfaMy = clamp((pmy * pxy - 9) / 12, 0, 1);
      }

      if (st.cuadricula) {
        c.lineWidth = 1; c.strokeStyle = th.menor;
        if (alfaMx > 0.01) {
          c.globalAlpha = alfaMx; c.beginPath();
          for (const v of tics(vis.x0, vis.x1, pmx)) { const X = nitido(t.aPx(v)); c.moveTo(X, 0); c.lineTo(X, H); }
          c.stroke();
        }
        if (alfaMy > 0.01) {
          c.globalAlpha = alfaMy; c.beginPath();
          for (const o of menY) { const Y = nitido(t.aPy(o.v)); c.moveTo(0, Y); c.lineTo(W, Y); }
          c.stroke();
        }
        c.globalAlpha = 1;
        c.strokeStyle = th.mayor; c.beginPath();
        for (const v of ticX) { const X = nitido(t.aPx(v)); c.moveTo(X, 0); c.lineTo(X, H); }
        for (const o of ticY) { const Y = nitido(t.aPy(o.v)); c.moveTo(0, Y); c.lineTo(W, Y); }
        c.stroke();
      }

      for (const o of objetos) if (o.vis && o.tipo === 'franja') dibFranja(c, t, o, zonas);
      for (const o of objetos) if (o.vis && o.tipo === 'barras') dibBarras(c, t, o);
      dibujarEjes(c, t, th, ticX, bx, ticY, menY, zonas);

      const plazo = ahoraMs() + (calidad === 'rapido' ? 14 : 60);
      for (const o of objetos) {
        if (!o.vis) continue;
        if (o.tipo === 'funcion') dibFuncion(c, t, o, plazo);
        else if (o.tipo === 'parametrica') dibParam(c, t, o, plazo);
      }
      for (const o of objetos) if (o.vis && (o.tipo === 'segmento' || o.tipo === 'flecha')) dibSegmento(c, t, o);
      for (const o of objetos) if (o.vis && o.tipo === 'puntos') dibPuntos(c, t, o, zonas);
      for (const o of objetos) if (o.vis && o.tipo === 'punto') dibPuntoMovil(c, t, o);
      for (const o of objetos) if (o.vis && o.tipo === 'texto') dibTexto(c, t, o);
    }

    function dibujarEjes(c, t, th, ticX, bx, ticY, menY, zonas) {
      const fs = 11, altoN = fs + 2;
      const y0px = logY ? NaN : t.aPy(0), x0px = t.aPx(0);
      const ejeXdentro = Number.isFinite(y0px) && y0px >= 0 && y0px <= H;
      const ejeYdentro = x0px >= 0 && x0px <= W;
      const xArriba = !ejeXdentro && !logY && y0px < 0;      // números de x pegados arriba
      const yIzq = !ejeYdentro ? x0px < 0 : true;            // números de y pegados a la izquierda

      // (los rótulos de los ejes van en los márgenes: ver dibujarMargenes)
      // 1) líneas de los ejes con flecha
      c.lineWidth = 1.4; c.strokeStyle = th.eje;
      if (ejeXdentro) {
        const Y = nitido(y0px, 1.4);
        c.beginPath(); c.moveTo(0, Y); c.lineTo(W - 3, Y); c.stroke();
        flechaPunta(c, W - 1, Y, 1, 0, 9, th.eje);
      }
      if (ejeYdentro) {
        const X = nitido(x0px, 1.4);
        c.beginPath(); c.moveTo(X, H); c.lineTo(X, 3); c.stroke();
        flechaPunta(c, X, 1, 0, -1, 9, th.eje);
      }

      // 3) números de x (sin choques: paso ensanchado + zonas + vecinos)
      c.font = `500 ${fs}px ${FUENTE}`;
      c.textAlign = 'center'; c.textBaseline = 'top';
      const yNum = ejeXdentro ? clamp(y0px + 5, 2, H - altoN - 2) : (xArriba ? 4 : H - altoN - 3);
      let ultimoDer = -Infinity;
      c.beginPath();
      for (const v of ticX) {
        const X = t.aPx(v);
        if (ejeXdentro) { const Xn = nitido(X); c.moveTo(Xn, y0px - 3.5); c.lineTo(Xn, y0px + 3.5); }
        if (v === 0 && ejeYdentro) continue;
        const s = fmtTic(v, bx.paso), w = c.measureText(s).width;
        const r = { x: X - w / 2, y: yNum, w, h: altoN };
        if (r.x < ultimoDer + 8 || r.x < 2 || r.x + w > W - 2) continue;
        if (ejeYdentro && Math.abs(X - x0px) < w / 2 + 5) continue;
        if (chocaAlguna(r, zonas, 2)) continue;
        textoHalo(c, s, X, yNum, th.texto, th.halo);
        ultimoDer = r.x + w;
      }
      c.strokeStyle = th.eje; c.lineWidth = 1.2; c.stroke();

      // 4) números de y
      const izqDelEje = ejeYdentro ? x0px >= 46 : yIzq;
      c.textBaseline = 'middle';
      c.textAlign = (ejeYdentro && izqDelEje) || (!ejeYdentro && !yIzq) ? 'right' : 'left';
      const xNum = ejeYdentro ? (izqDelEje ? x0px - 6 : x0px + 6) : (yIzq ? 5 : W - 5);
      const todos = logY ? ticY.concat(menY.map((o) => ({ ...o, menor: true }))).sort((a, b) => b.v - a.v) : ticY.slice().reverse();
      let ultimoAbajo = -Infinity;
      c.beginPath();
      for (const o of todos) {
        const Y = t.aPy(o.v);
        if (!Number.isFinite(Y)) continue;
        if (ejeYdentro) { const Yn = nitido(Y), l = o.menor ? 2 : 3.5; c.moveTo(x0px - l, Yn); c.lineTo(x0px + l, Yn); }
        if (!o.etq) continue;
        if (!logY && o.v === 0 && ejeXdentro && ejeYdentro) continue;
        const w = c.measureText(o.etq).width;
        const r = { x: c.textAlign === 'right' ? xNum - w : xNum, y: Y - altoN / 2, w, h: altoN };
        if (r.y < 2 || r.y + altoN > H - 2) continue;
        if (r.y < ultimoAbajo + 4) continue;
        if (ejeXdentro && Math.abs(Y - y0px) < altoN) continue;
        if (!ejeXdentro && (xArriba ? r.y < altoN + 6 : r.y + altoN > H - altoN - 6)) continue;   // esquina con los números de x
        if (chocaAlguna(r, zonas, 2)) continue;
        textoHalo(c, o.etq, xNum, Y, o.menor ? th.suave : th.texto, th.halo);
        ultimoAbajo = r.y + altoN;
      }
      c.stroke();

      // 5) «0» del origen
      if (ejeXdentro && ejeYdentro) {
        const r = { x: x0px - 5 - 7, y: y0px + 4, w: 7, h: altoN };
        if (!chocaAlguna(r, zonas, 1)) { c.textAlign = 'right'; c.textBaseline = 'top'; textoHalo(c, '0', x0px - 5, y0px + 4, th.texto, th.halo); }
      }
    }

    function flechaPunta(c, x, y, ux, uy, tam, color) {
      const nx = -uy, ny = ux;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x - ux * tam + nx * tam * 0.42, y - uy * tam + ny * tam * 0.42);
      c.lineTo(x - ux * tam * 0.72, y - uy * tam * 0.72);
      c.lineTo(x - ux * tam - nx * tam * 0.42, y - uy * tam - ny * tam * 0.42);
      c.closePath(); c.fillStyle = color; c.fill();
    }

    function trazar(c, trazos) {
      c.beginPath();
      for (const s of trazos) {
        if (s.length < 2) continue;
        c.moveTo(s[0], s[1]);
        if (s.length === 2) { c.lineTo(s[0] + 0.01, s[1]); continue; }
        for (let i = 2; i < s.length; i += 2) c.lineTo(s[i], s[i + 1]);
      }
    }

    function estiloLinea(c, o, base = 2.5) {
      const g = (o.opts.grosor || base) * st.grosor;
      c.lineWidth = g; c.lineJoin = 'round'; c.lineCap = 'round';
      c.setLineDash(patron(o.opts.estilo, g));
      c.strokeStyle = colorDe(o);
      if (tema().brillo) { c.shadowColor = colorDe(o); c.shadowBlur = tema().brillo; } else c.shadowBlur = 0;
      return g;
    }
    const finEstilo = (c) => { c.setLineDash([]); c.shadowBlur = 0; c.globalAlpha = 1; };

    // los trazos muestreados se guardan por vista: cambiar tema o estilo no vuelve a evaluar f
    const claveMuestreo = (o) => `${vis.x0}|${vis.x1}|${vis.y0}|${vis.y1}|${W}|${H}|${calidad}|${o.ver}`;

    function dibFuncion(c, t, o, plazo) {
      const k = claveMuestreo(o);
      if (o.clave !== k) {
        let a = vis.x0, b = vis.x1;
        const dom = o.opts.dominio && arr2(o.opts.dominio, null);
        if (dom) { a = Math.max(a, Math.min(...dom)); b = Math.min(b, Math.max(...dom)); }
        o.cache = b > a ? muestrearFuncion(o.f, a, b, { aPx: t.aPx, aPy: t.aPy, H, W }, {
          maxEval: calidad === 'rapido' ? 3000 : 16000, maxProf: calidad === 'rapido' ? 7 : 12,
          plazo, ahora: ahoraMs, pasoInicial: calidad === 'rapido' ? 5 : 3,
        }).trazos : [];
        o.clave = k;
      }
      const trazos = o.cache;
      if (o.opts.relleno) {
        const base = logY ? H + 2 : clamp(t.aPy(0), -10, H + 10);
        c.save();
        const pinta = typeof o.opts.relleno === 'string';
        c.fillStyle = pinta ? o.opts.relleno : colorDe(o);
        c.globalAlpha = pinta ? 1 : 0.18;
        for (const s of trazos) {
          if (s.length < 4) continue;
          c.beginPath(); c.moveTo(s[0], base);
          for (let i = 0; i < s.length; i += 2) c.lineTo(s[i], clamp(s[i + 1], -10, H + 10));
          c.lineTo(s[s.length - 2], base); c.closePath(); c.fill();
        }
        c.restore();
      }
      estiloLinea(c, o);
      trazar(c, trazos); c.stroke();
      finEstilo(c);
    }

    function dibParam(c, t, o, plazo) {
      const k = claveMuestreo(o);
      if (o.clave !== k) {
        const tt = arr2(o.opts.t, [0, 2 * Math.PI]);
        o.cache = muestrearParametrica(o.f, tt[0], tt[1], { aPx: t.aPx, aPy: t.aPy, H, W }, {
          maxEval: calidad === 'rapido' ? 3000 : 16000, maxProf: calidad === 'rapido' ? 6 : 10, plazo, ahora: ahoraMs, muestras: o.opts.muestras,
        }).trazos;
        o.clave = k;
      }
      if (o.opts.relleno) {
        c.save();
        const pinta = typeof o.opts.relleno === 'string';
        c.fillStyle = pinta ? o.opts.relleno : colorDe(o); c.globalAlpha = pinta ? 1 : 0.16;
        trazar(c, o.cache); c.fill(); c.restore();
      }
      estiloLinea(c, o);
      trazar(c, o.cache); c.stroke();
      finEstilo(c);
    }

    function forma(c, f, x, y, r) {
      c.beginPath();
      if (f === 'cuadro') c.rect(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76);
      else if (f === 'rombo') { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); }
      else if (f === 'triangulo') { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.1, y + r * 0.8); c.lineTo(x - r * 1.1, y + r * 0.8); c.closePath(); }
      else c.arc(x, y, r, 0, Math.PI * 2);
    }

    function dibPuntos(c, t, o, zonas) {
      const col = colorDe(o), r = (o.opts.radio || 4.5) * Math.sqrt(st.grosor), th = tema();
      const pts = o.datos.map((d) => { const px = t.aPx(+d[0]), py = t.aPy(+d[1]); return Number.isFinite(px) && Number.isFinite(py) ? [px, py] : null; });
      o.cache = pts;
      if (o.opts.unir) {
        estiloLinea(c, o, 2);
        c.beginPath(); let abierto = false;
        for (const p of pts) {
          if (!p) { abierto = false; continue; }
          const X = clamp(p[0], -LIM, LIM), Y = clamp(p[1], -LIM, LIM);
          if (!abierto) { c.moveTo(X, Y); abierto = true; } else c.lineTo(X, Y);
        }
        c.stroke(); finEstilo(c);
      }
      if (st.marcas || !o.opts.unir) {
        c.lineWidth = 1.6;
        for (const p of pts) {
          if (!p || p[0] < -20 || p[0] > W + 20 || p[1] < -20 || p[1] > H + 20) continue;
          forma(c, o.opts.forma, p[0], p[1], r);
          c.fillStyle = col; c.fill();
          c.strokeStyle = th.claro ? 'rgba(255,255,255,0.95)' : 'rgba(5,12,18,0.85)'; c.stroke();
        }
      }
      if (o.opts.etiquetas) {
        // etiquetas sin amontonarse: se omite la que chocaría con otra ya puesta o con una zona
        c.font = `500 11px ${FUENTE}`; c.textAlign = 'left'; c.textBaseline = 'top';
        const puestas = [];
        o.datos.forEach((d, i) => {
          const p = pts[i]; if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) return;
          const s = typeof o.opts.etiquetas === 'function' ? String(o.opts.etiquetas(d, i)) : (d[2] != null ? String(d[2]) : `(${fmtNum(+d[0])}; ${fmtNum(+d[1])})`);
          const w = c.measureText(s).width, h = 13;
          const cands = [[p[0] + r + 3, p[1] - r - h - 1], [p[0] - r - 3 - w, p[1] - r - h - 1], [p[0] + r + 3, p[1] + r + 1], [p[0] - r - 3 - w, p[1] + r + 1]];
          const libre = cands.map(([x, y]) => ({ x, y, w, h })).find((q) => q.x >= 2 && q.x + w <= W - 2 && q.y >= 2 && q.y + h <= H - 2 && !chocaAlguna(q, puestas, 2) && !chocaAlguna(q, zonas, 2));
          if (!libre) return;
          puestas.push(libre);
          textoHalo(c, s, libre.x, libre.y, th.texto, th.halo);
        });
      }
    }

    function anchoBarras(o) {
      if (o.opts.ancho > 0) return o.opts.ancho;
      const xs = o.datos.map((d) => +d[0]).filter(Number.isFinite).sort((a, b) => a - b);
      let m = Infinity;
      for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > 0) m = Math.min(m, xs[i] - xs[i - 1]);
      return Number.isFinite(m) ? m * 0.8 : 0.8;
    }

    function dibBarras(c, t, o) {
      const col = colorDe(o), w = anchoBarras(o);
      const base = logY ? H + 2 : t.aPy(0);
      const rects = o.datos.map((d) => {
        const x = +d[0], y = +d[1];
        const xa = t.aPx(x - w / 2), xb = t.aPx(x + w / 2), py = t.aPy(y);
        if (!Number.isFinite(py) || !Number.isFinite(xa) || !Number.isFinite(xb)) return null;
        return [xa, Math.min(py, base), xb - xa, Math.abs(base - py), d];
      });
      o.cache = rects;
      c.save();
      for (const r of rects) {
        if (!r || r[0] > W || r[0] + r[2] < 0) continue;
        const x = clamp(r[0], -5, W + 5), x2 = clamp(r[0] + r[2], -5, W + 5);
        const y = clamp(r[1], -5, H + 5), y2 = clamp(r[1] + r[3], -5, H + 5);
        if (y2 - y < 0.5) continue;
        const neg = !logY && +r[4][1] < 0;
        const gr = c.createLinearGradient(0, neg ? y2 : y, 0, neg ? y : y2);
        gr.addColorStop(0, col); gr.addColorStop(1, mezclarAlfa(col, 0.5));
        c.fillStyle = gr;
        redondeado(c, x, y, x2 - x, y2 - y, Math.max(0, Math.min(4, (x2 - x) / 3, (y2 - y) / 2)), neg);
        c.fill();
        c.lineWidth = 1; c.strokeStyle = mezclarAlfa(col, 0.95); c.stroke();
      }
      c.restore();
    }

    function redondeado(c, x, y, w, h, r, invertido) {
      c.beginPath();
      if (r <= 0.5 || w < 2 || h < 2) { c.rect(x, y, w, h); return; }
      if (!invertido) {
        c.moveTo(x, y + h); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
        c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h); c.closePath();
      } else {
        c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.closePath();
      }
    }

    function caja(c, x, y, w, h, r) {
      c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
      c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
    }

    function dibFranja(c, t, o, zonas) {
      const col = colorDe(o), a = o.opts.opacidad != null ? +o.opts.opacidad : 0.14;
      let x, y, w, h;
      if (o.rango.y) {
        const p1 = t.aPy(o.rango.y[0]), p2 = t.aPy(o.rango.y[1]);
        const q1 = Number.isFinite(p1) ? p1 : H + 10, q2 = Number.isFinite(p2) ? p2 : H + 10;
        y = clamp(Math.min(q1, q2), -10, H + 10); h = clamp(Math.max(q1, q2), -10, H + 10) - y; x = 0; w = W;
      } else {
        const p1 = t.aPx(o.rango.x[0]), p2 = t.aPx(o.rango.x[1]);
        x = clamp(Math.min(p1, p2), -10, W + 10); w = clamp(Math.max(p1, p2), -10, W + 10) - x; y = 0; h = H;
      }
      o.cache = [x, y, w, h];
      if (w <= 0 || h <= 0) return;
      c.save();
      c.globalAlpha = a; c.fillStyle = col; c.fillRect(x, y, w, h);
      c.globalAlpha = Math.min(1, a * 3.2); c.strokeStyle = col; c.lineWidth = 1; c.setLineDash([5, 4]);
      c.beginPath();
      if (o.rango.y) { c.moveTo(0, nitido(y)); c.lineTo(W, nitido(y)); c.moveTo(0, nitido(y + h)); c.lineTo(W, nitido(y + h)); }
      else { c.moveTo(nitido(x), 0); c.lineTo(nitido(x), H); c.moveTo(nitido(x + w), 0); c.lineTo(nitido(x + w), H); }
      c.stroke(); c.restore();
      if (o.opts.nombre && o.opts.rotulo !== false) {
        const th = tema();
        c.font = `600 11px ${FUENTE}`; c.textBaseline = 'top'; c.textAlign = 'left';
        const s = String(o.opts.nombre), tw = c.measureText(s).width, th2 = 14;
        const cands = o.rango.y ? [[W * 0.5 - tw / 2, y + 4], [8, y + 4], [W - tw - 12, y + 4], [W * 0.5 - tw / 2, y + h - th2 - 4]] : [[x + 5, H * 0.5], [x + 5, H - 60], [x + 5, 60]];
        const r = colocar(cands, tw, th2, W, H, zonas, 2);
        if (r && !chocaAlguna(r, zonas, 2) && r.y >= Math.max(0, y - 2) && r.y + th2 <= Math.min(H, y + h + 2)) { textoHalo(c, s, r.x, r.y, col, th.halo); zonas.push(r); }
      }
    }

    function dibSegmento(c, t, o) {
      const x1 = t.aPx(o.p1[0]), y1 = t.aPy(o.p1[1]), x2 = t.aPx(o.p2[0]), y2 = t.aPy(o.p2[1]);
      if (![x1, y1, x2, y2].every(Number.isFinite)) { o.cache = null; return; }
      const X1 = clamp(x1, -LIM, LIM), Y1 = clamp(y1, -LIM, LIM), X2 = clamp(x2, -LIM, LIM), Y2 = clamp(y2, -LIM, LIM);
      o.cache = [X1, Y1, X2, Y2];
      const g = estiloLinea(c, o, o.tipo === 'flecha' ? 2.2 : 2);
      const L = Math.hypot(X2 - X1, Y2 - Y1);
      const tam = (o.opts.punta || 10) + g * 1.4;
      let sx = X1, sy = Y1, ex = X2, ey = Y2;
      if (o.tipo === 'flecha' && L > 0) {
        ex = X2 - (X2 - X1) / L * tam * 0.7; ey = Y2 - (Y2 - Y1) / L * tam * 0.7;
        if (o.opts.doble) { sx = X1 + (X2 - X1) / L * tam * 0.7; sy = Y1 + (Y2 - Y1) / L * tam * 0.7; }
      }
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
      finEstilo(c);
      if (o.tipo === 'flecha' && L > 0) {
        flechaPunta(c, X2, Y2, (X2 - X1) / L, (Y2 - Y1) / L, tam, colorDe(o));
        if (o.opts.doble) flechaPunta(c, X1, Y1, (X1 - X2) / L, (Y1 - Y2) / L, tam, colorDe(o));
      }
    }

    function dibPuntoMovil(c, t, o) {
      const px = t.aPx(o.pos[0]), py = t.aPy(o.pos[1]);
      if (!Number.isFinite(px) || !Number.isFinite(py)) { o.cache = null; return; }
      o.cache = [px, py];
      const col = colorDe(o), r = (o.opts.radio || 6) * Math.sqrt(st.grosor), th = tema();
      if (o.opts.guias) {
        c.save(); c.setLineDash([4, 4]); c.strokeStyle = mezclarAlfa(col, 0.6); c.lineWidth = 1;
        const ox = clamp(t.aPx(0), 0, W), oy = logY ? H : clamp(t.aPy(0), 0, H);
        c.beginPath(); c.moveTo(px, py); c.lineTo(px, oy); c.moveTo(px, py); c.lineTo(ox, py); c.stroke(); c.restore();
      }
      if (o.opts.arrastrable) { c.beginPath(); c.arc(px, py, r + 5, 0, Math.PI * 2); c.fillStyle = mezclarAlfa(col, o.arrastrando ? 0.35 : 0.18); c.fill(); }
      c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2);
      c.fillStyle = col; c.fill();
      c.lineWidth = 2; c.strokeStyle = th.claro ? '#ffffff' : 'rgba(5,12,18,0.9)'; c.stroke();
      const etq = textoPunto(o);
      if (etq && !o.omitido) {
        c.font = `600 12px ${FUENTE}`; c.textBaseline = 'bottom';
        const izq = px > W - 120, d = o.desp || { dx: 0, dy: 0 };
        c.textAlign = izq ? 'right' : 'left';
        textoHalo(c, etq, px + (izq ? -(r + 6) : r + 6) + d.dx, py - r - 2 + d.dy, col, th.halo, 4);
      }
    }

    /** Texto de la etiqueta de un punto móvil (o '' si no lleva). */
    //   etiqueta: true → «nombre (x; y)»; etiqueta: 'texto' → ese texto; sin etiqueta → nada
    //   (el nombre ya aparece en la leyenda y en el tooltip; así no se amontona junto al punto)
    const textoPunto = (o) => (o.opts.etiqueta === true
      ? `${o.opts.nombre ? o.opts.nombre + ' ' : ''}(${fmtNum(o.pos[0], 3)}; ${fmtNum(o.pos[1], 3)})`
      : (typeof o.opts.etiqueta === 'string' ? o.opts.etiqueta : ''));

    function colocarTextos(c, t, zonas) {
      const puestas = [];
      for (const o of objetos) {
        o.desp = { dx: 0, dy: 0 }; o.omitido = false;
        if (!o.vis || (o.tipo !== 'texto' && o.tipo !== 'punto')) continue;
        const r = rectObjetoTexto(c, t, o);
        if (!r || r.x > W || r.x + r.w < 0 || r.y > H || r.y + r.h < 0) continue;   // fuera de la vista
        const paso = r.h + 2, cands = [];
        for (const dx of [0, -(r.w + 12), r.w * 0.5]) for (const k of [0, -1, 1, -2, 2]) cands.push([dx, k * paso]);
        let elegido = null;
        for (const [dx, dy] of cands) {
          const q = { x: r.x + dx, y: r.y + dy, w: r.w, h: r.h };
          if (q.x < 1 || q.y < 1 || q.x + q.w > W - 1 || q.y + q.h > H - 1) continue;
          if (chocaAlguna(q, puestas, 2) || chocaAlguna(q, zonas, 2)) continue;
          elegido = { dx, dy, q }; break;
        }
        if (!elegido) { o.omitido = true; continue; }
        o.desp = { dx: elegido.dx, dy: elegido.dy };
        puestas.push(elegido.q);
      }
      for (const q of puestas) zonas.push(q);
    }

    /** Rectángulo (área de datos) que ocupa un texto del usuario o la etiqueta de un punto móvil. */
    function rectObjetoTexto(c, t, o) {
      if (o.tipo === 'texto') {
        const px = t.aPx(o.pos[0]), py = t.aPy(o.pos[1]);
        if (!Number.isFinite(px) || !Number.isFinite(py) || !o.texto) return null;
        const tam = o.opts.tam || 12;
        c.font = `${o.opts.negrita ? 700 : 500} ${tam}px ${FUENTE}`;
        const w = c.measureText(o.texto).width + (o.opts.fondo ? 12 : 0), al = o.opts.alinear || 'izq';
        const x = px + (o.opts.dx || 0), y = py + (o.opts.dy || 0), b = o.opts.base || 'middle';
        const x0 = al === 'centro' ? x - w / 2 : al === 'der' ? x - w : x - (o.opts.fondo ? 6 : 0);
        const y0 = b === 'top' || b === 'hanging' ? y : b === 'middle' ? y - tam * 0.65 : y - tam * 1.05;
        return { x: x0, y: y0, w, h: tam * 1.3 };
      }
      if (o.tipo === 'punto') {
        const s = textoPunto(o); if (!s) return null;
        const px = t.aPx(o.pos[0]), py = t.aPy(o.pos[1]);
        if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
        const r = (o.opts.radio || 6) * Math.sqrt(st.grosor);
        c.font = `600 12px ${FUENTE}`;
        const w = c.measureText(s).width, izq = px > W - 120;
        return { x: izq ? px - r - 6 - w : px + r + 6, y: py - r - 2 - 15, w, h: 15 };
      }
      return null;
    }

    function dibTexto(c, t, o) {
      const px = t.aPx(o.pos[0]), py = t.aPy(o.pos[1]);
      if (!Number.isFinite(px) || !Number.isFinite(py)) return;
      const th = tema(), tam = o.opts.tam || 12;
      c.font = `${o.opts.negrita ? 700 : 500} ${tam}px ${FUENTE}`;
      const al = o.opts.alinear || 'izq';
      c.textAlign = al === 'centro' ? 'center' : al === 'der' ? 'right' : 'left';
      c.textBaseline = o.opts.base || 'middle';
      if (o.omitido) return;
      const x = px + (o.opts.dx || 0) + (o.desp ? o.desp.dx : 0), y = py + (o.opts.dy || 0) + (o.desp ? o.desp.dy : 0);
      const col = o.opts.color || th.texto;
      if (o.opts.fondo) {
        const w = c.measureText(o.texto).width, ox = al === 'centro' ? w / 2 : al === 'der' ? w : 0;
        c.fillStyle = th.leyenda; c.strokeStyle = th.leyendaBorde; c.lineWidth = 1;
        caja(c, x - ox - 6, y - tam * 0.8, w + 12, tam * 1.6, 6); c.fill(); c.stroke();
        c.fillStyle = col; c.fillText(o.texto, x, y);
      } else textoHalo(c, o.texto, x, y, col, th.halo);
    }

    /* ---------- título y leyenda: maquetación (reserva zonas) y dibujo ---------- */
    function recortar(c, s, maxW) {
      s = String(s);
      if (c.measureText(s).width <= maxW) return s;
      while (s.length > 1 && c.measureText(s + '…').width > maxW) s = s.slice(0, -1);
      return s.trimEnd() + '…';
    }

    /* Maquetación de los márgenes (coordenadas del lienzo completo CW×CH):
         arriba  → franja fija de 36 px: título (izquierda) y burbuja del panel (derecha)
         izq.    → rótulo del eje y, vertical (−90°), 24 px si hay ejeY
         abajo   → rótulo del eje x (20 px) y la leyenda en filas que se reparten el ancho;
                   si la leyenda pasa del 28 % del alto, va por páginas con la pastilla «p/n ▸».
       El área de datos W×H es lo que queda; nada de esto se dibuja encima de los datos. */
    const FILA_LEY = 18, MUES = 22, FRANJA_SUP = 36;
    function maquetar() {
      const c = ctx, W0 = W, H0 = H;
      const L = { titulo: null, tituloTxt: '', ejeY: null, ejeX: null, filas: [], chip: null, zonaLey: null };
      const zp = zonaPanel();
      M.arr = FRANJA_SUP;     // franja superior fija: título a la izquierda, burbuja del panel a la derecha
      M.izq = op.ejeY ? 24 : 0;
      W = Math.max(0, CW - M.izq);
      // leyenda en filas
      const items = objetos.filter((o) => o.opts.nombre && o.opts.leyenda !== false && o.tipo !== 'texto');
      c.font = `500 12px ${FUENTE}`;
      const x0 = M.izq + 6, disp = Math.max(60, CW - x0 - 8);
      const celdas = items.map((o) => {
        const s = recortar(c, o.opts.nombre, Math.max(30, disp - MUES - 22));
        return { o, s, w: MUES + 6 + c.measureText(s).width + 16 };
      });
      const filas = [];
      let fila = [], ancho = 0;
      for (const cel of celdas) {
        if (fila.length && ancho + cel.w > disp) { filas.push(fila); fila = []; ancho = 0; }
        fila.push(cel); ancho += cel.w;
      }
      if (fila.length) filas.push(fila);
      const maxFilas = Math.max(1, Math.floor((CH * 0.28) / FILA_LEY));
      let mostradas = filas;
      if (filas.length > maxFilas) {
        // leyenda por páginas: cada página cabe en maxFilas filas y la última fila reserva sitio
        // para la pastilla «p/n ▸», que pasa a la página siguiente (nunca invade los datos)
        c.font = `600 11.5px ${FUENTE}`;
        const wChip = c.measureText(`${celdas.length}/${celdas.length} ▸`).width + 18;
        const paginas = [];
        let pag = [], fil = [], anc = 0;
        for (const cel of celdas) {
          const ultimaFila = pag.length === maxFilas - 1;
          const limite = ultimaFila ? disp - wChip : disp;
          if (fil.length && anc + cel.w > limite) {
            pag.push(fil); fil = []; anc = 0;
            if (pag.length === maxFilas) { paginas.push(pag); pag = []; }
          }
          fil.push(cel); anc += cel.w;
        }
        if (fil.length) pag.push(fil);
        if (pag.length) paginas.push(pag);
        leyendaPag = leyendaPag % paginas.length;
        mostradas = paginas[leyendaPag];
        L.chip = { txt: `${leyendaPag + 1}/${paginas.length} ▸`, w: wChip, paginas: paginas.length };
      } else leyendaPag = 0;
      const altoLey = mostradas.length ? mostradas.length * FILA_LEY + 8 : 0;
      M.aba = (op.ejeX ? 20 : 0) + altoLey;
      H = Math.max(0, CH - M.arr - M.aba);
      // título (no llega hasta el panel si este está en la franja de arriba)
      if (op.titulo) {
        c.font = `700 13.5px ${FUENTE}`;
        const limite = zp && zp.y < M.arr ? zp.x - 10 : CW - 12;
        L.tituloTxt = recortar(c, op.titulo, Math.max(30, limite - 12));
        L.titulo = { x: 8, y: 7, w: c.measureText(L.tituloTxt).width + 8, h: 22 };
      }
      if (op.ejeY) {
        c.font = `600 12px ${FUENTE}`;
        const s = recortar(c, op.ejeY, Math.max(20, H - 8));
        const w = c.measureText(s).width;
        L.ejeY = { s, cx: 12, cy: M.arr + H / 2, x: 2, y: M.arr + H / 2 - w / 2, w: 20, h: w };
      }
      if (op.ejeX) {
        c.font = `600 12px ${FUENTE}`;
        const s = recortar(c, op.ejeX, Math.max(20, W - 12));
        const w = c.measureText(s).width;
        const cx = clamp(M.izq + W / 2, M.izq + w / 2 + 4, CW - w / 2 - 4);
        L.ejeX = { s, cx, x: cx - w / 2, y: M.arr + H + 2, w, h: 18 };
      }
      let yF = M.arr + H + (op.ejeX ? 20 : 0) + 4;
      for (const f of mostradas) {
        let x = x0;
        const filaR = [];
        for (const cel of f) { filaR.push({ ...cel, x, y: yF, h: FILA_LEY }); x += cel.w; }
        L.filas.push(filaR);
        yF += FILA_LEY;
      }
      if (L.chip) {
        const ult = L.filas[L.filas.length - 1] || [];
        const fin = ult.length ? ult[ult.length - 1].x + ult[ult.length - 1].w : x0;
        Object.assign(L.chip, { x: fin, y: M.arr + H + (op.ejeX ? 20 : 0) + 4 + (L.filas.length - 1) * FILA_LEY + 1, h: FILA_LEY - 2 });
      }
      if (altoLey) L.zonaLey = { x: 0, y: M.arr + H + (op.ejeX ? 20 : 0), w: CW, h: altoLey };
      LAY = L;
      if (st.igual && W > 0 && H > 0 && (W !== W0 || H !== H0)) { vis = igualarEscala(vis, W, H); obj = igualarEscala(obj, W, H); }
      return L;
    }

    function dibujarMargenes(c, th) {
      const L = LAY; if (!L) return;
      rectsLeyenda = [];
      if (L.titulo) {
        c.font = `700 13.5px ${FUENTE}`; c.textAlign = 'left'; c.textBaseline = 'middle';
        c.fillStyle = th.titulo; c.fillText(L.tituloTxt, 12, FRANJA_SUP / 2);
      }
      if (L.ejeY) {
        c.save(); c.translate(L.ejeY.cx, L.ejeY.cy); c.rotate(-Math.PI / 2);
        c.font = `600 12px ${FUENTE}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = th.titulo; c.fillText(L.ejeY.s, 0, 0);
        c.restore();
      }
      if (L.ejeX) {
        c.font = `600 12px ${FUENTE}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = th.titulo; c.fillText(L.ejeX.s, L.ejeX.cx, L.ejeX.y + 9);
      }
      c.font = `500 12px ${FUENTE}`;
      for (const f of L.filas) for (const cel of f) dibItemLeyenda(c, th, cel);
      if (L.chip) {
        const ch = L.chip;
        c.font = `600 11.5px ${FUENTE}`;
        c.fillStyle = mezclarAlfa(TEMAS[st.tema].paleta[0], 0.16); caja(c, ch.x, ch.y, ch.w, ch.h, ch.h / 2); c.fill();
        c.strokeStyle = mezclarAlfa(TEMAS[st.tema].paleta[0], 0.5); c.lineWidth = 1; c.stroke();
        c.fillStyle = th.texto; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(ch.txt, ch.x + ch.w / 2, ch.y + ch.h / 2 + 0.5);
        rectsLeyenda.push({ x: ch.x, y: ch.y, w: ch.w, h: ch.h, chip: true });
      }
    }

    function dibItemLeyenda(c, th, cel) {
      const o = cel.o, mues = MUES, cy = cel.y + cel.h / 2, mx = cel.x;
      {
        const col = colorDe(o), on = o.vis;
        c.globalAlpha = on ? 1 : 0.38;
        if (o.tipo === 'barras' || o.tipo === 'franja') {
          c.fillStyle = o.tipo === 'franja' ? mezclarAlfa(col, 0.35) : col;
          caja(c, mx + 3, cy - 6, mues - 6, 12, 3); c.fill();
          if (o.tipo === 'franja') { c.strokeStyle = col; c.lineWidth = 1; c.stroke(); }
        } else if (o.tipo === 'puntos' || o.tipo === 'punto') {
          if (o.opts.unir) {
            c.strokeStyle = col; c.lineWidth = 2; c.setLineDash(patron(o.opts.estilo, 2));
            c.beginPath(); c.moveTo(mx, cy); c.lineTo(mx + mues, cy); c.stroke(); c.setLineDash([]);
          }
          forma(c, o.opts.forma, mx + mues / 2, cy, 4.2); c.fillStyle = col; c.fill();
        } else {
          const g = Math.min(4, (o.opts.grosor || 2.5) * st.grosor);
          c.strokeStyle = col; c.lineWidth = g; c.lineCap = 'round'; c.setLineDash(patron(o.opts.estilo, g));
          c.beginPath(); c.moveTo(mx + 1, cy); c.lineTo(mx + mues - 1, cy); c.stroke(); c.setLineDash([]);
        }
        c.font = `500 12px ${FUENTE}`;
        c.fillStyle = th.texto; c.textAlign = 'left'; c.textBaseline = 'middle';
        c.fillText(cel.s, mx + mues + 6, cy);
        if (!on) { const w = c.measureText(cel.s).width; c.strokeStyle = th.texto; c.lineWidth = 1; c.beginPath(); c.moveTo(mx + mues + 6, cy); c.lineTo(mx + mues + 6 + w, cy); c.stroke(); }
        c.globalAlpha = 1;
        rectsLeyenda.push({ x: cel.x, y: cel.y, w: cel.w - 8, h: cel.h, o });
      }
    }

    /* ======================================================================
       CAPA: puntero, tooltip, proyecciones
       ====================================================================== */
    function masCercano(px, py) {
      const t = tr(); let mejor = null;
      const toma = (d, cand) => { if (d < (mejor ? mejor.d : Infinity)) mejor = { d, ...cand }; };
      for (let i = objetos.length - 1; i >= 0; i--) {
        const o = objetos[i];
        if (!o.vis || o.opts.tooltip === false) continue;
        if (o.tipo === 'punto' && o.cache) {
          const d = Math.hypot(o.cache[0] - px, o.cache[1] - py);
          if (d < 16) toma(d - 6, { o, x: o.pos[0], y: o.pos[1], X: o.cache[0], Y: o.cache[1] });
        } else if (o.tipo === 'puntos' && o.cache) {
          o.cache.forEach((p, j) => { if (!p) return; const d = Math.hypot(p[0] - px, p[1] - py); if (d < 16) toma(d - 3, { o, x: +o.datos[j][0], y: +o.datos[j][1], X: p[0], Y: p[1], etq: o.datos[j][2] }); });
        } else if (o.tipo === 'barras' && o.cache) {
          o.cache.forEach((r) => { if (r && px >= r[0] && px <= r[0] + r[2] && py >= r[1] - 6 && py <= r[1] + r[3]) toma(4, { o, x: +r[4][0], y: +r[4][1], X: r[0] + r[2] / 2, Y: r[1], etq: r[4][2], barra: true }); });
        } else if (o.tipo === 'funcion') {
          const x = t.deX(px);
          const dom = o.opts.dominio && arr2(o.opts.dominio, null);
          if (dom && (x < Math.min(...dom) || x > Math.max(...dom))) continue;
          const y = evaluar(o.f, x), Y = Number.isFinite(y) ? t.aPy(y) : NaN;
          if (Number.isFinite(Y) && Math.abs(Y - py) < 22) toma(Math.abs(Y - py), { o, x, y, X: px, Y });
        } else if (o.tipo === 'parametrica' && o.cache) {
          let best = null;
          for (const s of o.cache) for (let k = 0; k < s.length; k += 2) { const d = Math.hypot(s[k] - px, s[k + 1] - py); if (!best || d < best.d) best = { d, X: s[k], Y: s[k + 1] }; }
          if (best && best.d < 16) toma(best.d, { o, x: t.deX(best.X), y: t.deY(best.Y), X: best.X, Y: best.Y });
        }
      }
      return mejor;
    }

    let ultimoTip = '';
    function dibujarCapa() {
      if (W <= 0 || H <= 0) return;
      const c = cty;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, CW, CH);
      c.save();
      c.translate(M.izq, M.arr);
      c.beginPath(); c.rect(0, 0, W, H); c.clip();
      try { capaInterior(c); } finally { c.restore(); }
    }
    function capaInterior(c) {
      const arr = gesto && gesto.tipo === 'punto' ? gesto.o : null;
      if (!hover && !arr) { ocultarTip(); return; }
      const th = tema(), t = tr();
      let info = null;
      if (arr && arr.cache) info = { o: arr, x: arr.pos[0], y: arr.pos[1], X: arr.cache[0], Y: arr.cache[1] };
      else if (hover && !(gesto && /^(pan|pinza|eje)$/.test(gesto.tipo))) info = masCercano(hover.px, hover.py);
      const nx = op.ejeX ? String(op.ejeX).split(/\s*\(/)[0] || 'x' : 'x';
      const ny = op.ejeY ? String(op.ejeY).split(/\s*\(/)[0] || 'y' : 'y';
      if (info) {
        const col = colorDe(info.o);
        if (!info.barra) {
          const ox = clamp(t.aPx(0), 0, W), oy = logY ? H : clamp(t.aPy(0), 0, H);
          c.save(); c.setLineDash([3, 4]); c.lineWidth = 1; c.strokeStyle = mezclarAlfa(col, 0.75);
          c.beginPath(); c.moveTo(info.X, info.Y); c.lineTo(info.X, oy); c.moveTo(info.X, info.Y); c.lineTo(ox, info.Y); c.stroke(); c.restore();
        }
        c.beginPath(); c.arc(info.X, info.Y, 9, 0, Math.PI * 2); c.fillStyle = mezclarAlfa(col, 0.22); c.fill();
        c.beginPath(); c.arc(info.X, info.Y, 4.8, 0, Math.PI * 2); c.fillStyle = col; c.fill();
        c.lineWidth = 2; c.strokeStyle = th.claro ? '#fff' : '#0b1620'; c.stroke();
        const nombre = info.o.opts.nombre ? `<b style="color:${esc(col)}">${esc(info.o.opts.nombre)}</b>` : '';
        const etq = info.etq != null ? `<span class="pl-tip-etq">${esc(String(info.etq))}</span>` : '';
        let cuerpo;
        if (typeof info.o.opts.formatoTip === 'function') { let s; try { s = info.o.opts.formatoTip(info.x, info.y); } catch (e) { s = ''; } cuerpo = esc(String(s)); }
        else cuerpo = `${esc(nx)} = ${fmtNum(info.x)}<br>${esc(ny)} = ${fmtNum(info.y)}`;
        mostrarTip(`${nombre}${nombre && etq ? ' ' : ''}${etq}${nombre || etq ? '<br>' : ''}${cuerpo}`, info.X, info.Y, col, false);
      } else if (hover && !gesto) {
        const x = t.deX(hover.px), y = t.deY(hover.py);
        c.strokeStyle = mezclarAlfa(th.eje, 0.28); c.lineWidth = 1; c.setLineDash([2, 4]);
        c.beginPath(); c.moveTo(nitido(hover.px), 0); c.lineTo(nitido(hover.px), H); c.moveTo(0, nitido(hover.py)); c.lineTo(W, nitido(hover.py)); c.stroke(); c.setLineDash([]);
        mostrarTip(`(${fmtNum(x)}; ${fmtNum(y)})`, hover.px, hover.py, null, true);
      } else ocultarTip();
    }

    /** El tooltip se coloca en la primera esquina libre que no tape leyenda, título ni panel. */
    function mostrarTip(html, X, Y, col, suave) {
      if (html !== ultimoTip) { tip.innerHTML = html; ultimoTip = html; }
      tip.classList.add('pl-visible');
      tip.classList.toggle('pl-tip-suave', !!suave);
      tip.style.borderColor = col ? mezclarAlfa(col, 0.65) : '';
      const tw = tip.offsetWidth || 120, th = tip.offsetHeight || 40;
      // a coordenadas del lienzo completo; esquiva título, rótulos, leyenda y panel
      X += M.izq; Y += M.arr;
      const zonas = LAY ? [LAY.titulo, LAY.ejeY, LAY.ejeX, LAY.zonaLey, zonaPanel()].filter(Boolean) : [];
      const cands = [[X + 14, Y - th - 12], [X - tw - 14, Y - th - 12], [X + 14, Y + 16], [X - tw - 14, Y + 16], [X - tw / 2, Y + 22], [X - tw / 2, Y - th - 22]];
      const r = colocar(cands, tw, th, CW, CH, zonas, 3) || { x: 4, y: 4 };
      tip.style.transform = `translate(${Math.round(r.x)}px, ${Math.round(r.y)}px)`;
    }
    function ocultarTip() { tip.classList.remove('pl-visible'); }

    /* ======================================================================
       INTERACCIÓN (Pointer Events, rueda, teclado)
       ====================================================================== */
    let ultimoClic = 0, ultimoClicPos = null;
    // coordenadas del puntero relativas al ÁREA DE DATOS (pueden ser negativas en los márgenes)
    const posLocal = (e) => { const r = lienzo.getBoundingClientRect(); return { px: e.clientX - r.left - M.izq, py: e.clientY - r.top - M.arr }; };
    const enDatos = (p) => p.px >= 0 && p.px <= W && p.py >= 0 && p.py <= H;

    function ejeCerca(px, py) {
      // márgenes: el del rótulo y (izquierda) reescala y; la fila del rótulo x reescala x
      if (px < 0 && py >= 0 && py <= H) return 'y';
      if (py > H && py <= H + (op.ejeX ? 20 : 6) && px >= 0 && px <= W) return 'x';
      if (!enDatos({ px, py })) return null;
      const t = tr();
      const y0 = logY ? NaN : t.aPy(0), x0 = t.aPx(0);
      const xDentro = Number.isFinite(y0) && y0 >= 0 && y0 <= H, yDentro = x0 >= 0 && x0 <= W;
      if (xDentro && Math.abs(py - y0) <= 7) return 'x';
      if (yDentro && Math.abs(px - x0) <= 7) return 'y';
      // los números pegados al borde también sirven de asa para reescalar
      if (!xDentro && ((!logY && y0 < 0) ? py < 18 : py > H - 18)) return 'x';
      if (!yDentro && (x0 < 0 ? px < 26 : px > W - 26)) return 'y';
      return null;
    }

    function puntoBajo(px, py, tactil) {
      const rad = tactil ? 24 : 14;
      for (let i = objetos.length - 1; i >= 0; i--) {
        const o = objetos[i];
        if (o.tipo === 'punto' && o.vis && o.opts.arrastrable && o.cache && Math.hypot(o.cache[0] - px, o.cache[1] - py) <= rad) return o;
      }
      return null;
    }
    const leyendaBajo = (px, py) => { const X = px + M.izq, Y = py + M.arr; return rectsLeyenda.find((r) => X >= r.x && X <= r.x + r.w && Y >= r.y && Y <= r.y + r.h); };

    function alBajar(e) {
      if (!vivo) return;
      if (e.pointerType === 'mouse' && e.button > 0) return;
      try { lienzo.focus({ preventScroll: true }); } catch (er) { /* nada */ }
      const p = posLocal(e);
      punteros.set(e.pointerId, p);
      try { lienzo.setPointerCapture(e.pointerId); } catch (er) { /* sin captura */ }
      if (punteros.size === 2) {
        const [a, b] = [...punteros.values()];
        if (gesto && gesto.tipo === 'punto') gesto.o.arrastrando = false;
        gesto = { tipo: 'pinza', d: Math.hypot(a.px - b.px, a.py - b.py) || 1, m: { px: (a.px + b.px) / 2, py: (a.py + b.py) / 2 } };
        obj = { ...vis }; hover = null; pedir(); return;
      }
      if (punteros.size > 2) return;
      const ahora = ahoraMs();
      const ley = leyendaBajo(p.px, p.py);
      if (!ley && ahora - ultimoClic < 320 && ultimoClicPos && Math.hypot(ultimoClicPos.px - p.px, ultimoClicPos.py - p.py) < 14) {
        ultimoClic = 0; gesto = { tipo: 'nada' }; restablecer(); return;
      }
      ultimoClic = ahora; ultimoClicPos = p;
      if (ley) {
        if (ley.chip) leyendaPag++; else ley.o.vis = !ley.o.vis;
        gesto = { tipo: 'nada' }; pedir(); return;
      }
      const pm = puntoBajo(p.px, p.py, e.pointerType !== 'mouse');
      if (pm) { gesto = { tipo: 'punto', o: pm }; pm.arrastrando = true; lienzo.style.cursor = 'grabbing'; pedir(); return; }
      const eje = !st.igual && ejeCerca(p.px, p.py);
      if (eje) {
        const t = tr();
        let ancla, refPx;
        if (eje === 'x') { const o = t.aPx(0); ancla = (o > 20 && o < W - 20) ? 0 : t.deX(W / 2); refPx = t.aPx(ancla); }
        else { const o = logY ? NaN : t.aPy(0); ancla = (Number.isFinite(o) && o > 20 && o < H - 20) ? 0 : t.deY(H / 2); refPx = t.aPy(ancla); }
        obj = { ...vis };
        gesto = { tipo: 'eje', eje, v0: { ...vis }, ancla, refPx, p0: p };
        return;
      }
      if (st.mano) { obj = { ...vis }; gesto = { tipo: 'pan', ult: p }; lienzo.style.cursor = 'grabbing'; }
      else { gesto = { tipo: 'explorar' }; hover = p; pedirCapa(); }
    }

    function alMover(e) {
      if (!vivo) return;
      const p = posLocal(e);
      if (punteros.has(e.pointerId)) punteros.set(e.pointerId, p);
      if (!gesto) {
        hover = enDatos(p) ? p : null;
        const pm = puntoBajo(p.px, p.py, false);
        const eje = !pm && !st.igual && ejeCerca(p.px, p.py);
        lienzo.style.cursor = pm ? 'grab' : leyendaBajo(p.px, p.py) ? 'pointer' : eje === 'x' ? 'ew-resize' : eje === 'y' ? 'ns-resize' : (st.mano ? 'grab' : 'crosshair');
        pedirCapa(); return;
      }
      if (gesto.tipo === 'pan') {
        const dx = p.px - gesto.ult.px, dy = p.py - gesto.ult.py; gesto.ult = p;
        const v = desplazar(vis, dx, dy, W, H, logY);
        if (vistaValida(v, logY)) { vis = v; obj = { ...v }; }
        pedir();
      } else if (gesto.tipo === 'punto') {
        const t = tr(), o = gesto.o;
        let np = [t.deX(clamp(p.px, 0, W)), t.deY(clamp(p.py, 0, H))];
        if (typeof o.opts.sobre === 'function') { const y = evaluar(o.opts.sobre, np[0]); if (Number.isFinite(y)) np = [np[0], y]; }
        if (o.opts.paso > 0) np = np.map((v) => limpiar(Math.round(v / o.opts.paso) * o.opts.paso));
        if (typeof o.opts.restringir === 'function') {
          try { const r = o.opts.restringir(np.slice()); if (r && Number.isFinite(+r[0]) && Number.isFinite(+r[1])) np = [+r[0], +r[1]]; } catch (er) { /* ignora */ }
        }
        if (Number.isFinite(np[0]) && Number.isFinite(np[1])) {
          o.pos = np;
          if (typeof o.opts.alMover === 'function') { try { o.opts.alMover(np.slice()); } catch (er) { console.error(er); } }
        }
        hover = p; pedir();
      } else if (gesto.tipo === 'eje') {
        const g = gesto;
        const d0 = g.eje === 'x' ? g.p0.px - g.refPx : g.refPx - g.p0.py;
        const d1 = g.eje === 'x' ? p.px - g.refPx : g.refPx - p.py;
        if (Math.abs(d0) < 4 || d1 * d0 <= 0) return;
        const v = escalarEje(g.v0, g.eje, clamp(d1 / d0, 0.02, 50), g.ancla, logY);
        if (vistaValida(v, logY)) { vis = v; obj = { ...v }; }
        pedir();
      } else if (gesto.tipo === 'pinza' && punteros.size >= 2) {
        const [a, b] = [...punteros.values()];
        const d = Math.hypot(a.px - b.px, a.py - b.py) || 1, m = { px: (a.px + b.px) / 2, py: (a.py + b.py) / 2 };
        let v = desplazar(vis, m.px - gesto.m.px, m.py - gesto.m.py, W, H, logY);
        v = zoomEnPixel(v, d / gesto.d, m.px, m.py, W, H, logY);
        if (vistaValida(v, logY)) { vis = v; obj = { ...v }; }
        gesto.d = d; gesto.m = m; pedir();
      } else if (gesto.tipo === 'explorar') { hover = p; pedirCapa(); }
    }

    function alSubir(e) {
      punteros.delete(e.pointerId);
      try { lienzo.releasePointerCapture(e.pointerId); } catch (er) { /* nada */ }
      if (gesto && gesto.tipo === 'punto') {
        const o = gesto.o; o.arrastrando = false;
        if (typeof o.opts.alSoltar === 'function') { try { o.opts.alSoltar(o.pos.slice()); } catch (er) { console.error(er); } }
      }
      if (gesto && gesto.tipo === 'pinza' && punteros.size === 1) { const [q] = [...punteros.values()]; gesto = { tipo: 'pan', ult: q }; return; }
      if (punteros.size === 0) {
        const eraExplorar = gesto && gesto.tipo === 'explorar';
        gesto = null; lienzo.style.cursor = st.mano ? 'grab' : 'crosshair';
        if (e.pointerType !== 'mouse' && !eraExplorar) hover = null;
        pedir();
      }
    }
    function alSalir(e) { if (!gesto && e.pointerType === 'mouse') { hover = null; pedirCapa(); } }

    let capaPend = false;
    function pedirCapa() {
      if (capaPend || pendiente) return;
      capaPend = true;
      raf(() => { capaPend = false; if (vivo && raiz.isConnected) dibujarCapa(); });
    }

    function alRueda(e) {
      if (!vivo || W <= 0 || H <= 0) return;
      e.preventDefault();
      const p = posLocal(e);
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 33; else if (e.deltaMode === 2) dy *= H;
      const k = e.ctrlKey ? 0.012 : 0.0022;            // ctrl+rueda = pellizco del panel táctil
      const f = Math.exp(-clamp(dy, -400, 400) * k);
      // Mayús + rueda = solo eje x; Alt + rueda = solo eje y (no con escala igual)
      const soloX = !st.igual && e.shiftKey && !e.altKey, soloY = !st.igual && e.altKey && !e.shiftKey;
      const v = zoomObjetivo(vis, obj, soloY ? 1 : f, soloX ? 1 : f, p.px / W, 1 - p.py / H, logY);
      if (vistaValida(v, logY)) { obj = v; pedir(); }
      hover = enDatos(p) ? p : null;
    }

    function zoomBoton(f) {
      const v = zoomAnclado(obj, f, f, 0.5, 0.5, logY);
      if (vistaValida(v, logY)) { obj = v; pedir(); }
    }
    function restablecer() { irA({ ...casa }, true); }

    function alTecla(e) {
      const paso = e.shiftKey ? 0.02 : 0.1;
      let v = null;
      switch (e.key) {
        case 'ArrowLeft': v = desplazar(obj, W * paso, 0, W, H, logY); break;
        case 'ArrowRight': v = desplazar(obj, -W * paso, 0, W, H, logY); break;
        case 'ArrowUp': v = desplazar(obj, 0, H * paso, W, H, logY); break;
        case 'ArrowDown': v = desplazar(obj, 0, -H * paso, W, H, logY); break;
        case '+': case '=': zoomBoton(1.25); e.preventDefault(); return;
        case '-': case '_': zoomBoton(0.8); e.preventDefault(); return;
        case '0': case 'Home': restablecer(); e.preventDefault(); return;
        default: return;
      }
      e.preventDefault();
      if (vistaValida(v, logY)) { obj = v; pedir(); }
    }

    const alDobleClic = (e) => e.preventDefault();
    const alMenu = (e) => { if (gesto) e.preventDefault(); };
    lienzo.addEventListener('pointerdown', alBajar);
    lienzo.addEventListener('pointermove', alMover);
    lienzo.addEventListener('pointerup', alSubir);
    lienzo.addEventListener('pointercancel', alSubir);
    lienzo.addEventListener('pointerleave', alSalir);
    lienzo.addEventListener('wheel', alRueda, { passive: false });
    lienzo.addEventListener('keydown', alTecla);
    lienzo.addEventListener('dblclick', alDobleClic);
    lienzo.addEventListener('contextmenu', alMenu);

    /* ======================================================================
       PANEL DE HERRAMIENTAS (arrastrable, colapsable, redimensionable)
       ====================================================================== */
    panel = (() => {
      const P = doc.createElement('div');
      P.className = 'pl-panel';
      P.setAttribute('role', 'toolbar');
      P.setAttribute('aria-label', 'Herramientas del plano');
      const boton = (id, icono, titulo, extra = '') => `<button type="button" class="pl-btn" data-a="${id}" title="${titulo}" aria-label="${titulo}"${extra}>${ICON[icono]}</button>`;
      P.innerHTML = `
        <div class="pl-cab">
          <span class="pl-agarre" title="Arrastrar el panel" aria-hidden="true">${ICON.agarre}</span>
          <span class="pl-cab-t">Herramientas</span>
          <button type="button" class="pl-mini" data-a="plegar" title="Plegar el panel" aria-label="Plegar el panel">${ICON.plegar}</button>
        </div>
        <div class="pl-cuerpo">
          <div class="pl-btns">
            ${boton('mas', 'mas', 'Acercar (+)')}
            ${boton('menos', 'menos', 'Alejar (−)')}
            ${boton('mano', 'mano', 'Mover el lienzo; apágalo para explorar valores', ' aria-pressed="true"')}
            ${boton('casa', 'casa', 'Restablecer la vista (doble clic)')}
            ${boton('encuadrar', 'encuadrar', 'Encuadrar todo')}
            ${boton('cuadricula', 'cuadricula', 'Cuadrícula sí/no', ' aria-pressed="true"')}
            ${boton('tema', 'paleta', 'Tema de color', ' aria-expanded="false"')}
            ${boton('estilo', 'pincel', 'Estilo de las curvas', ' aria-expanded="false"')}
            ${boton('igual', 'candado', logY ? 'Misma escala (no aplica en escala logarítmica)' : 'Misma escala en x e y', ' aria-pressed="false"' + (logY ? ' disabled' : ''))}
            ${boton('png', 'descarga', 'Descargar imagen PNG')}
            ${boton('completa', 'completa', 'Pantalla completa')}
          </div>
          <div class="pl-sec" data-sec="tema" hidden>
            <div class="pl-sec-t">Tema</div>
            <div class="pl-temas">${ORDEN_TEMAS.map((k) => `<button type="button" class="pl-tema" data-tema="${k}" title="Tema ${TEMAS[k].nombre}" aria-label="Tema ${TEMAS[k].nombre}" style="--a:${TEMAS[k].fondo[0]};--b:${TEMAS[k].paleta[0]};--c:${TEMAS[k].paleta[1]};--d:${TEMAS[k].mayor}"><i></i><span>${TEMAS[k].nombre}</span></button>`).join('')}</div>
          </div>
          <div class="pl-sec" data-sec="estilo" hidden>
            <div class="pl-sec-t">Grosor <output class="pl-gv"></output></div>
            <input class="pl-rango" type="range" min="0.5" max="3" step="0.25" aria-label="Grosor de las curvas">
            <div class="pl-sec-t">Línea</div>
            <div class="pl-seg" role="radiogroup" aria-label="Tipo de línea">
              ${[['original', 'Original'], ['continua', 'Continua'], ['discontinua', 'Discontinua'], ['punteada', 'Punteada']].map(([k, n]) => `<button type="button" role="radio" data-linea="${k}" title="Línea ${n.toLowerCase()}" aria-label="Línea ${n.toLowerCase()}">${n}</button>`).join('')}
            </div>
            <label class="pl-chk"><input type="checkbox" class="pl-marcas"> Marcar los puntos</label>
          </div>
        </div>
        <span class="pl-redim" title="Redimensionar el panel" aria-hidden="true"></span>
        <button type="button" class="pl-burbuja" data-a="desplegar" title="Mostrar las herramientas del plano" aria-label="Mostrar las herramientas del plano">${ICON.herramientas}</button>`;
      raiz.appendChild(P);

      const q = (s) => P.querySelector(s);
      const pm = mem.panel || (mem.panel = { right: 6, top: 2, w: 0, h: 0, plegado: true, porUsuario: false });

      function aplicar() {
        const cw = raiz.clientWidth || W;
        P.classList.toggle('pl-plegado', pm.plegado !== false);
        P.style.width = pm.plegado === false && pm.w ? pm.w + 'px' : '';
        P.style.height = pm.plegado === false && pm.h ? pm.h + 'px' : '';
        const marca = (sel, on, attr = 'aria-pressed') => { const b = q(sel); b.setAttribute(attr, String(on)); b.classList.toggle('pl-on', on); };
        marca('[data-a="mano"]', st.mano);
        marca('[data-a="cuadricula"]', st.cuadricula);
        marca('[data-a="igual"]', st.igual);
        for (const k of ['tema', 'estilo']) { marca(`[data-a="${k}"]`, st.seccion === k, 'aria-expanded'); q(`[data-sec="${k}"]`).hidden = st.seccion !== k; }
        P.querySelectorAll('[data-tema]').forEach((b) => { const on = b.dataset.tema === st.tema; b.classList.toggle('pl-on', on); b.setAttribute('aria-pressed', String(on)); });
        P.querySelectorAll('[data-linea]').forEach((b) => { const on = b.dataset.linea === st.linea; b.classList.toggle('pl-on', on); b.setAttribute('aria-checked', String(on)); });
        q('.pl-rango').value = st.grosor; q('.pl-gv').textContent = '×' + fmtNum(st.grosor, 3);
        q('.pl-marcas').checked = st.marcas;
        const fs = esCompleta(), bc = q('[data-a="completa"]');
        bc.innerHTML = fs ? ICON.salirCompleta : ICON.completa;
        bc.title = fs ? 'Salir de pantalla completa' : 'Pantalla completa'; bc.setAttribute('aria-label', bc.title);
        acomodar();
      }

      function acomodar() {
        // dentro del contenedor (ancla arriba-derecha); el panel nunca es más grande que el plano
        const cw = raiz.clientWidth || W, ch = raiz.clientHeight || H;
        if (!cw || !ch) return;
        P.style.maxWidth = Math.max(44, cw - 8) + 'px';
        if (pm.plegado === false) P.style.maxHeight = Math.max(44, ch - 8) + 'px';
        const pw = P.offsetWidth || 40, ph = P.offsetHeight || 40;
        pm.right = clamp(pm.right, 2, Math.max(2, cw - pw - 2));
        pm.top = clamp(pm.top, 2, Math.max(2, ch - ph - 2));
        P.style.right = pm.right + 'px'; P.style.top = pm.top + 'px';
        if (pm.plegado === false) P.style.maxHeight = Math.max(44, ch - pm.top - 4) + 'px';
        pedir();     // los textos del lienzo esquivan el panel en su nueva posición
      }

      /** Plegado automático: si el plano se vuelve demasiado angosto (o el panel no cabe), se pliega. */
      function alRedimensionar(W0, W1) {
        if (W1 <= 0) return;
        // plegado por defecto (burbuja en la franja superior, fuera de los datos); si el usuario lo
        // abrió, se respeta, salvo que el plano se encoja por debajo de 360 px
        if (!pm.porUsuario) pm.plegado = true;
        else if (pm.plegado === false && W1 < PANEL_MIN_ANCHO && (W0 === 0 || W0 >= PANEL_MIN_ANCHO)) pm.plegado = true;
        if (pm.plegado) st.seccion = null;
        aplicar();
      }

      let arr = null;
      function inicioArrastre(e, desdeBurbuja) {
        if (e.pointerType === 'mouse' && e.button > 0) return;
        if (!desdeBurbuja && e.target.closest('button')) return;
        arr = { id: e.pointerId, x: e.clientX, y: e.clientY, r0: pm.right, t0: pm.top, movido: false, burbuja: desdeBurbuja };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (er) { /* nada */ }
        e.preventDefault();
      }
      function moverArrastre(e) {
        if (!arr || e.pointerId !== arr.id) return;
        const dx = e.clientX - arr.x, dy = e.clientY - arr.y;
        if (!arr.movido && Math.hypot(dx, dy) < 4) return;
        arr.movido = true; P.classList.add('pl-moviendo');
        pm.right = arr.r0 - dx; pm.top = arr.t0 + dy; acomodar();
      }
      function finArrastre(e) {
        if (!arr || e.pointerId !== arr.id) return;
        const abrir = !arr.movido && arr.burbuja;
        P.classList.remove('pl-moviendo');
        arr = null;
        if (abrir) desplegar();
      }
      function desplegar() { pm.plegado = false; pm.porUsuario = true; aplicar(); const b = q('.pl-btn'); if (b && b.focus) b.focus({ preventScroll: true }); }
      const cab = q('.pl-cab'), burbuja = q('.pl-burbuja');
      cab.addEventListener('pointerdown', (e) => inicioArrastre(e, false));
      burbuja.addEventListener('pointerdown', (e) => inicioArrastre(e, true));
      for (const el of [cab, burbuja]) {
        el.addEventListener('pointermove', moverArrastre);
        el.addEventListener('pointerup', finArrastre);
        el.addEventListener('pointercancel', finArrastre);
      }
      burbuja.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); desplegar(); } });

      // redimensionar desde la esquina inferior izquierda (el panel se ancla a la derecha)
      const asa = q('.pl-redim');
      let red = null;
      asa.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        red = { id: e.pointerId, x: e.clientX, y: e.clientY, w: P.offsetWidth, h: P.offsetHeight };
        try { asa.setPointerCapture(e.pointerId); } catch (er) { /* nada */ }
      });
      asa.addEventListener('pointermove', (e) => {
        if (!red || e.pointerId !== red.id) return;
        const cw = raiz.clientWidth || W, ch = raiz.clientHeight || H;
        pm.w = Math.round(clamp(red.w - (e.clientX - red.x), 52, Math.max(60, cw - pm.right - 4)));
        pm.h = Math.round(clamp(red.h + (e.clientY - red.y), 64, Math.max(70, ch - pm.top - 4)));
        P.style.width = pm.w + 'px'; P.style.height = pm.h + 'px';
        pedir();
      });
      const finRed = (e) => { if (red && e.pointerId === red.id) red = null; };
      asa.addEventListener('pointerup', finRed); asa.addEventListener('pointercancel', finRed);

      P.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b || !P.contains(b)) return;
        if (b.dataset.tema) { ponerTema(b.dataset.tema); return; }
        if (b.dataset.linea) { st.linea = mem.linea = b.dataset.linea; aplicar(); return; }
        switch (b.dataset.a) {
          case 'plegar': pm.plegado = true; pm.porUsuario = true; st.seccion = null; aplicar(); setTimeout(() => { try { burbuja.focus({ preventScroll: true }); } catch (er) { /* nada */ } }, 0); break;
          case 'mas': zoomBoton(1.5); break;
          case 'menos': zoomBoton(1 / 1.5); break;
          case 'mano': st.mano = !st.mano; lienzo.style.cursor = st.mano ? 'grab' : 'crosshair'; aplicar(); break;
          case 'casa': restablecer(); break;
          case 'encuadrar': ajustarInterno(true, false); break;
          case 'cuadricula': st.cuadricula = mem.cuadricula = !st.cuadricula; aplicar(); break;
          case 'tema': st.seccion = st.seccion === 'tema' ? null : 'tema'; aplicar(); break;
          case 'estilo': st.seccion = st.seccion === 'estilo' ? null : 'estilo'; aplicar(); break;
          case 'igual': if (!logY) { st.igual = !st.igual; aplicar(); if (st.igual) irA(obj, true); } break;
          case 'png': descargar(); break;
          case 'completa': alternarCompleta(); break;
          default: break;
        }
      });
      q('.pl-rango').addEventListener('input', (e) => { st.grosor = mem.grosor = +e.target.value || 1; q('.pl-gv').textContent = '×' + fmtNum(st.grosor, 3); pedir(); });
      q('.pl-marcas').addEventListener('change', (e) => { st.marcas = mem.marcas = !!e.target.checked; pedir(); });

      return { el: P, aplicar, acomodar, alRedimensionar };
    })();

    function ponerTema(k) {
      if (!TEMAS[k]) return;
      st.tema = mem.tema = k;
      raiz.className = raiz.className.replace(/pl-tema-\S+/, 'pl-tema-' + k);
      panel.aplicar();
    }

    /* ---------- pantalla completa (requestFullscreen sobre la raíz propia) ---------- */
    const esCompleta = () => doc.fullscreenElement === raiz || doc.webkitFullscreenElement === raiz;
    function alternarCompleta() {
      try {
        if (esCompleta()) (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
        else (raiz.requestFullscreen || raiz.webkitRequestFullscreen).call(raiz);
      } catch (e) { /* el navegador no lo permite */ }
    }
    const alCambioCompleta = () => { if (!vivo) return; raiz.classList.toggle('pl-completa', esCompleta()); panel.aplicar(); setTimeout(medir, 40); };
    if (doc.addEventListener) { doc.addEventListener('fullscreenchange', alCambioCompleta); doc.addEventListener('webkitfullscreenchange', alCambioCompleta); }

    /* ---------- PNG (incluye el fondo del tema, título y leyenda; sin panel ni tooltip) ---------- */
    function png() {
      if (W <= 0 || H <= 0) return '';
      const c0 = calidad;
      calidad = 'fino'; exportando = true;
      dibujarBase();
      let url = '';
      try { url = lienzo.toDataURL('image/png'); } catch (e) { url = ''; }
      exportando = false; calidad = c0;
      dibujarBase();
      return url;
    }
    function descargar() {
      const url = png(); if (!url) return;
      const a = doc.createElement('a');
      a.href = url;
      a.download = (String(op.titulo || 'plano').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'plano') + '.png';
      doc.body.appendChild(a); a.click(); a.remove();
    }

    /* ---------- encuadrar todo ---------- */
    function limitesObjetos() {
      const xs = [], ys = [];
      const addY = (y) => { if (Number.isFinite(y) && (!logY || y > 0)) ys.push(y); };
      const addX = (x) => { if (Number.isFinite(x)) xs.push(x); };
      for (const o of objetos) {
        if (!o.vis) continue;
        if (o.tipo === 'puntos') o.datos.forEach((d) => { addX(+d[0]); addY(+d[1]); });
        else if (o.tipo === 'barras') { const w = anchoBarras(o); o.datos.forEach((d) => { addX(+d[0] - w / 2); addX(+d[0] + w / 2); addY(+d[1]); if (!logY) addY(0); }); }
        else if (o.tipo === 'punto' || o.tipo === 'texto') { addX(o.pos[0]); addY(o.pos[1]); }
        else if (o.tipo === 'segmento' || o.tipo === 'flecha') { addX(o.p1[0]); addX(o.p2[0]); addY(o.p1[1]); addY(o.p2[1]); }
        else if (o.tipo === 'franja') { if (o.rango.x) o.rango.x.forEach(addX); else o.rango.y.forEach(addY); }
      }
      const xr = xs.length ? [Math.min(...xs), Math.max(...xs)] : [vis.x0, vis.x1];
      for (const o of objetos) {
        if (!o.vis) continue;
        if (o.tipo === 'funcion') {
          const dom = o.opts.dominio && arr2(o.opts.dominio, null);
          const a = dom ? Math.min(...dom) : xr[0], b = dom ? Math.max(...dom) : xr[1];
          if (dom) { addX(a); addX(b); }
          const vals = [];
          for (let i = 0; i <= 240; i++) { const y = evaluar(o.f, a + (b - a) * i / 240); if (Number.isFinite(y) && (!logY || y > 0)) vals.push(y); }
          vals.sort((p, q) => p - q);
          if (vals.length) { addY(percentil(vals, 0.03)); addY(percentil(vals, 0.97)); }
        } else if (o.tipo === 'parametrica') {
          const tt = arr2(o.opts.t, [0, 2 * Math.PI]);
          const px = [], py = [];
          for (let i = 0; i <= 300; i++) {
            let r; try { r = o.f(tt[0] + (tt[1] - tt[0]) * i / 300); } catch (e) { r = null; }
            if (r && Number.isFinite(+r[0]) && Number.isFinite(+r[1]) && (!logY || +r[1] > 0)) { px.push(+r[0]); py.push(+r[1]); }
          }
          px.sort((p, q) => p - q); py.sort((p, q) => p - q);
          if (px.length) { addX(percentil(px, 0.01)); addX(percentil(px, 0.99)); addY(percentil(py, 0.01)); addY(percentil(py, 0.99)); }
        }
      }
      return { xs, ys };
    }

    function ajustarInterno(animar, comoCasa) {
      const { xs, ys } = limitesObjetos();
      if (!xs.length && !ys.length) { if (!comoCasa) restablecer(); return; }
      let x0 = xs.length ? Math.min(...xs) : vis.x0, x1 = xs.length ? Math.max(...xs) : vis.x1;
      let y0 = ys.length ? Math.min(...ys) : vis.y0, y1 = ys.length ? Math.max(...ys) : vis.y1;
      if (!(x1 > x0)) { const d = Math.abs(x0) * 0.5 || 1; x0 -= d; x1 += d; }
      const mx = (x1 - x0) * 0.08; x0 -= mx; x1 += mx;
      let v;
      if (logY) {
        let L0 = log10(y0), L1 = log10(y1);
        if (!(L1 > L0)) { L0 -= 0.5; L1 += 0.5; }
        const pl = (L1 - L0) * 0.12; v = { x0, x1, y0: Math.pow(10, L0 - pl), y1: Math.pow(10, L1 + pl) };
      } else {
        if (!(y1 > y0)) { const d = Math.abs(y0) * 0.5 || 1; y0 -= d; y1 += d; }
        const my = (y1 - y0) * 0.12; v = { x0, x1, y0: y0 - my, y1: y1 + my };
        if (st.igual && W > 0 && H > 0) {
          const s = Math.min(W / (v.x1 - v.x0), H / (v.y1 - v.y0));
          const cx = (v.x0 + v.x1) / 2, cy = (v.y0 + v.y1) / 2;
          v = { x0: cx - W / s / 2, x1: cx + W / s / 2, y0: cy - H / s / 2, y1: cy + H / s / 2 };
        }
      }
      if (!vistaValida(v, logY)) return;
      if (comoCasa) casa = { ...v };
      irA(v, animar);
    }

    /* ======================================================================
       OBJETOS (API pública)
       ====================================================================== */
    function agregar(tipo, props, opts) {
      const o = Object.assign({ id: ++idSec, tipo, opts: Object.assign({}, opts || {}), vis: true, cache: null, clave: '', ver: 0 }, props);
      if (o.opts.visible === false) o.vis = false;
      o.ci = tipo !== 'texto' && !o.opts.color ? ciSig++ : 0;
      objetos.push(o);
      pedir();
      const m = {
        set(nuevas) {
          if (!nuevas || typeof nuevas !== 'object') return m;
          const n = Object.assign({}, nuevas);
          if (typeof n.f === 'function') { o.f = n.f; } delete n.f;
          if (Array.isArray(n.datos)) { o.datos = listaPuntos(n.datos); } delete n.datos;
          for (const k of ['pos', 'p1', 'p2']) if (k in n) { const p = arr2(n[k], null); if (p) o[k] = p; delete n[k]; }
          if ('texto' in n && tipo === 'texto') { o.texto = String(n.texto); delete n.texto; }
          if ('rango' in n && tipo === 'franja') { const r = normRango(n.rango); if (r) o.rango = r; delete n.rango; }
          if ('visible' in n) o.vis = n.visible !== false;
          Object.assign(o.opts, n);
          o.ver++;
          pedir();
          return m;
        },
        quitar() { const i = objetos.indexOf(o); if (i >= 0) objetos.splice(i, 1); pedir(); },
        visible(b) { if (b === undefined) return o.vis; o.vis = !!b; pedir(); return m; },
        get id() { return o.id; },
        get tipo() { return tipo; },
      };
      if (tipo === 'punto' || tipo === 'texto') m.pos = () => o.pos.slice();
      if (tipo === 'puntos' || tipo === 'barras') m.datos = () => o.datos.map((d) => d.slice());
      return m;
    }

    function normRango(r) {
      if (!r) return null;
      if (r.y) { const a = arr2(r.y, null); return a ? { y: [Math.min(...a), Math.max(...a)] } : null; }
      if (r.x) { const a = arr2(r.x, null); return a ? { x: [Math.min(...a), Math.max(...a)] } : null; }
      return null;
    }
    function listaPuntos(d) { return Array.isArray(d) ? d.filter((p) => Array.isArray(p) && p.length >= 2).map((p) => p.slice()) : []; }

    const api = {
      funcion(f, opts) { if (typeof f !== 'function') throw new Error('Plano.funcion: se esperaba una función'); return agregar('funcion', { f }, opts); },
      parametrica(g, opts) { if (typeof g !== 'function') throw new Error('Plano.parametrica: se esperaba una función'); return agregar('parametrica', { f: g }, opts); },
      puntos(datos, opts) { return agregar('puntos', { datos: listaPuntos(datos) }, opts); },
      barras(datos, opts) { return agregar('barras', { datos: listaPuntos(datos) }, opts); },
      segmento(p1, p2, opts) { return agregar('segmento', { p1: arr2(p1, [0, 0]), p2: arr2(p2, [0, 0]) }, opts); },
      flecha(p1, p2, opts) { return agregar('flecha', { p1: arr2(p1, [0, 0]), p2: arr2(p2, [1, 1]) }, opts); },
      texto(pos, texto, opts) { return agregar('texto', { pos: arr2(pos, [0, 0]), texto: String(texto == null ? '' : texto) }, opts); },
      franja(rango, opts) { const r = normRango(rango); if (!r) throw new Error('Plano.franja: use { y:[a,b] } o { x:[a,b] }'); return agregar('franja', { rango: r }, opts); },
      punto(pos, opts) { return agregar('punto', { pos: arr2(pos, [0, 0]) }, opts); },
      /** Fija la vista (y la vuelve la de «restablecer»). Sin argumentos devuelve { x:[x0,x1], y:[y0,y1] }. */
      vista(xr, yr, o2) {
        if (xr === undefined && yr === undefined) return { x: [obj.x0, obj.x1], y: [obj.y0, obj.y1] };
        const a = arr2(xr, [obj.x0, obj.x1]), b = arr2(yr, [obj.y0, obj.y1]);
        const v = { x0: Math.min(...a), x1: Math.max(...a), y0: Math.min(...b), y1: Math.max(...b) };
        if (!vistaValida(v, logY)) return api;
        casa = { ...v };
        irA(v, !!(o2 && o2.animar));
        return api;
      },
      /** Encuadra todos los objetos visibles y lo toma como vista de «restablecer». */
      ajustar(o2) { ajustarInterno(!!(o2 && o2.animar), true); return api; },
      limpiar() { objetos.length = 0; ciSig = 0; pedir(); return api; },
      /** Redibuja ya, volviendo a evaluar las funciones (por si leen variables externas que cambiaron). */
      redibujar() { if (vivo) { for (const o of objetos) o.ver++; medir(); if (W > 0 && H > 0 && raiz.isConnected) { dibujarBase(); dibujarCapa(); } } return api; },
      destruir() {
        if (!vivo) return;
        vivo = false;
        caf(rafId);
        if (ro) ro.disconnect();
        if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('resize', alRedimVentana);
        if (doc.removeEventListener) { doc.removeEventListener('fullscreenchange', alCambioCompleta); doc.removeEventListener('webkitfullscreenchange', alCambioCompleta); }
        try { if (esCompleta()) (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); } catch (e) { /* nada */ }
        lienzo.removeEventListener('wheel', alRueda);
        objetos.length = 0; oyentesVista.length = 0;
        if (raiz.parentNode) raiz.parentNode.removeChild(raiz);
        if (porContenedor.get(contenedor) === api) porContenedor.delete(contenedor);
      },
      png,
      /** fn({x:[x0,x1], y:[y0,y1]}) en cada cambio de vista; devuelve una función para darse de baja. */
      alCambiarVista(fn) {
        if (typeof fn !== 'function') return () => {};
        oyentesVista.push(fn);
        return () => { const i = oyentesVista.indexOf(fn); if (i >= 0) oyentesVista.splice(i, 1); };
      },
      // —— agregados ——
      tema(k) { if (k === undefined) return st.tema; ponerTema(k); return api; },
      /** [x, y] del mundo → píxeles CSS relativos a la esquina superior izquierda del lienzo. */
      aPantalla(pt) { const t = tr(); return [t.aPx(pt[0]) + M.izq, t.aPy(pt[1]) + M.arr]; },
      /** Píxeles CSS del lienzo → [x, y] del mundo. */
      aMundo(pt) { const t = tr(); return [t.deX(pt[0] - M.izq), t.deY(pt[1] - M.arr)]; },
      /** Rectángulo del área de datos dentro del lienzo { x, y, w, h } (px CSS). */
      areaDatos() { return { x: M.izq, y: M.arr, w: W, h: H }; },
      restablecer() { restablecer(); return api; },
      vivo() { return vivo && raiz.isConnected; },
      get elemento() { return raiz; },
      get lienzo() { return lienzo; },
    };

    porContenedor.set(contenedor, api);
    medir();
    panel.aplicar();
    pedir();
    return api;
  }

  return {
    crear,
    temas: () => ORDEN_TEMAS.slice(),
    formato: fmtNum,
    _puras: puras,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Plano;
