/* ==========================================================================
   examen-icfes.js — Examen tipo ICFES (Saber 11 · Ciencias Naturales)
   Cartago Viva 360 IA
   --------------------------------------------------------------------------
   API
     ExamenICFES.abrir(config?)   abre la ventana a pantalla completa (configuración)
     ExamenICFES.cerrar()         cierra la ventana y detiene el reloj
     ExamenICFES.generar(config)  devuelve el examen como datos { meta, items[] }
     ExamenICFES.calificar(examen, respuestas, config) → { puntos, total, nota, desempeno, ... }
   Tipos de pregunta: mc (selección múltiple con única respuesta), vf (verdadero
   o falso con justificación), emp (emparejamiento), ord (ordenar secuencia),
   graf (lectura de gráfica o tabla) y num (respuesta numérica con tolerancia).
   Todo el contenido científico sale de BancoPreguntas (cálculos ya verificados);
   las únicas piezas propias son SECUENCIAS (hechos de libro de texto).
   Los datos del estudiante y los intentos se guardan SOLO en este dispositivo.
   ========================================================================== */
const ExamenICFES = (() => {
  const LS_CFGS = 'ex360-configs', LS_ULT = 'ex360-ultima-config', LS_INT = 'ex360-intentos';
  const COMP = { uso: 'Uso comprensivo del conocimiento científico', explicacion: 'Explicación de fenómenos', indagacion: 'Indagación' };
  const TIPOS = {
    mc: { n: 'Selección múltiple con única respuesta', i: '🔘' },
    vf: { n: 'Verdadero o falso con justificación', i: '⚖️' },
    emp: { n: 'Emparejamiento', i: '🔗' },
    ord: { n: 'Ordenar la secuencia', i: '↕️' },
    graf: { n: 'Lectura de gráfica o tabla', i: '📊' },
    num: { n: 'Respuesta numérica', i: '🔢' },
  };
  const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'];
  const banco = () => (typeof BancoPreguntas !== 'undefined' ? BancoPreguntas : (typeof require === 'function' ? require('./banco-preguntas.js') : null));
  const temasBanco = () => Object.keys(banco()?.TEMAS || {});

  const DEF = () => ({
    titulo: 'Simulacro Saber 11 · Ciencias Naturales', institucion: '', temas: temasBanco(), tipos: Object.keys(TIPOS),
    cantidad: 10, tiempo: 0, notaMin: 0, notaMax: 5, notaAprobar: 3, decimales: 1,
    azarPreguntas: true, azarOpciones: true, retro: 'final', intentos: 0, semilla: null,
  });

  /* Secuencias de libro de texto (no son datos medidos). */
  const SECUENCIAS = [
    { id: 'SEQ-01', tema: 'sismos', competencia: 'explicacion', enunciado: 'Ordena lo que ocurre y registra una estación sismológica lejana, desde el inicio del sismo.',
      pasos: ['La roca se rompe en el hipocentro', 'Llegan las ondas P', 'Llegan las ondas S', 'Llegan las ondas superficiales'],
      explicacion: 'Todas las ondas salen del foco a la vez; llegan primero las P (más rápidas), luego las S y al final las superficiales, que son las más lentas.' },
    { id: 'SEQ-02', tema: 'tectonica', competencia: 'uso', enunciado: 'Ordena las capas de la Tierra desde la superficie hacia el centro.',
      pasos: ['Corteza', 'Manto', 'Núcleo externo', 'Núcleo interno'],
      explicacion: 'Modelo de capas por composición y estado: corteza, manto, núcleo externo líquido y núcleo interno sólido.' },
    { id: 'SEQ-03', tema: 'agua', competencia: 'explicacion', enunciado: 'Ordena las etapas del ciclo del agua que alimentan los ríos de Cartago, empezando en el mar.',
      pasos: ['Evaporación del agua de mares y ríos', 'Condensación del vapor en nubes', 'Precipitación en forma de lluvia', 'Escorrentía hacia los ríos La Vieja y Cauca'],
      explicacion: 'El agua se evapora, el vapor se condensa en nubes, cae como precipitación y escurre por las cuencas hasta los ríos.' },
    { id: 'SEQ-04', tema: 'clima', competencia: 'explicacion', enunciado: 'Ordena cómo se forma una nube cuando el aire húmedo sube por la cordillera.',
      pasos: ['Una masa de aire húmedo asciende por la ladera', 'El aire se expande porque la presión disminuye con la altura', 'El aire se enfría hasta alcanzar su punto de rocío', 'El vapor se condensa y se forma la nube'],
      explicacion: 'Al ascender, el aire se expande y se enfría; cuando llega al punto de rocío el vapor se condensa en gotitas: nace la nube.' },
    { id: 'SEQ-05', tema: 'riesgo', competencia: 'uso', enunciado: 'Ordena las acciones recomendadas si tiembla mientras estás en el salón de clase.',
      pasos: ['Agacharte', 'Cubrirte bajo una mesa resistente', 'Sujetarte hasta que termine el movimiento', 'Evacuar con calma por la ruta señalada hasta el punto de encuentro'],
      explicacion: 'Protocolo «agacharse, cubrirse y sujetarse»; solo cuando el movimiento termina se evacúa por la ruta definida en el plan escolar.' },
    { id: 'SEQ-06', tema: 'riesgo', competencia: 'uso', enunciado: 'Ordena los tres procesos de la gestión del riesgo tal como los presenta la Ley 1523 de 2012.',
      pasos: ['Conocimiento del riesgo', 'Reducción del riesgo', 'Manejo de desastres'],
      explicacion: 'La Ley 1523 de 2012 organiza la gestión del riesgo en conocimiento del riesgo, reducción del riesgo y manejo de desastres.' },
  ];

  /* ---------------- utilidades puras ---------------- */
  function rng(semilla) { let a = semilla >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function barajar(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const coma = (x, d = 1) => Number(x).toFixed(d).replace('.', ',');
  function hash(txt) { let h = 0x811c9dc5; for (const ch of String(txt)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } const s = h.toString(36).toUpperCase().padStart(7, '0'); return `EX-${s.slice(0, 4)}-${s.slice(4)}`; }
  const sinLatex = (s) => !/\\\(|\\\[|\$\$/.test(s);
  const numero = (s) => { const t = String(s).replace(/\s/g, '').replace('−', '-').replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NaN; };
  /** «84 km» → { v: 84, u: 'km' } ; null si no es un número con unidad simple. */
  function numUnidad(op) {
    const m = String(op).trim().match(/^(-?\d{1,3}(?:\s\d{3})*(?:,\d+)?|-?\d+(?:,\d+)?)\s*([A-Za-zÁÉÍÓÚáéíóúñ°%/²³·]{0,8}(?:\s?[A-Za-zÁÉÍÓÚáéíóúñ/²³]{1,6})?)$/);
    if (!m) return null; const v = numero(m[1]); return Number.isFinite(v) ? { v, u: m[2].trim() } : null;
  }
  /** Lee una tabla HTML del banco: { cab: [...], filas: [[...]] } */
  function leerTabla(html) {
    const filas = [...String(html).matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<t[hd]>([\s\S]*?)<\/t[hd]>/g)].map((c) => c[1].replace(/<[^>]+>/g, '').trim()));
    return filas.length ? { cab: filas[0], filas: filas.slice(1) } : null;
  }
  /** Serie para barras a partir de la tabla (vertical u horizontal). */
  function serieDeTabla(t) {
    if (!t || !t.filas.length) return null;
    if (t.filas.length === 1 && t.cab.length > 2) { // horizontal: Trimestre | DEF | EFM ...
      const etq = t.cab.slice(1), val = t.filas[0].slice(1).map(numero);
      return val.every(Number.isFinite) ? { titulo: t.filas[0][0], ejeX: t.cab[0], etq, val } : null;
    }
    for (let c = 1; c < t.cab.length; c++) {
      const val = t.filas.map((f) => numero(f[c]));
      if (val.every(Number.isFinite)) return { titulo: t.cab[c], ejeX: t.cab[0], etq: t.filas.map((f) => f[0]), val };
    }
    return null;
  }
  function svgBarras(s) {
    if (!s) return '';
    const W = 520, H = 230, m = { l: 52, r: 14, t: 30, b: 46 }, n = s.val.length;
    const mn = Math.min(0, ...s.val), mx = Math.max(0, ...s.val), rango = (mx - mn) || 1;
    const y = (v) => m.t + (H - m.t - m.b) * (1 - (v - mn) / rango), bw = (W - m.l - m.r) / n;
    const fmt = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
    let g = `<line x1="${m.l}" y1="${y(0)}" x2="${W - m.r}" y2="${y(0)}" class="ex-eje"/>`;
    s.val.forEach((v, i) => {
      const x = m.l + i * bw + bw * 0.18, w = bw * 0.64, y0 = y(Math.max(0, v)), h = Math.abs(y(v) - y(0));
      g += `<rect x="${x.toFixed(1)}" y="${y0.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="3" class="ex-barrita${v < 0 ? ' neg' : ''}"/>`;
      g += `<text x="${(x + w / 2).toFixed(1)}" y="${(v < 0 ? y(v) + 13 : y0 - 5).toFixed(1)}" class="ex-val">${fmt(v)}</text>`;
      g += `<text x="${(x + w / 2).toFixed(1)}" y="${H - m.b + 16}" class="ex-etq">${esc(s.etq[i]).slice(0, 14)}</text>`;
    });
    return `<figure class="ex-grafica"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfica de barras: ${esc(s.titulo)} según ${esc(s.ejeX)}">
      <text x="${m.l}" y="18" class="ex-tit">${esc(s.titulo)}</text>${g}
      <text x="${W / 2}" y="${H - 8}" class="ex-etq">${esc(s.ejeX)}</text></svg>
      <figcaption>Gráfica construida con los datos de la tabla del contexto.</figcaption></figure>`;
  }

  /* ---------------- generación ---------------- */
  function normalizar(c0) {
    const c = { ...DEF(), ...(c0 || {}) };
    c.cantidad = Math.max(5, Math.min(60, Math.round(Number(c.cantidad) || 10)));
    c.notaMin = Number.isFinite(+c.notaMin) ? +c.notaMin : 0;
    c.notaMax = Number.isFinite(+c.notaMax) && +c.notaMax > c.notaMin ? +c.notaMax : c.notaMin + 5;
    c.notaAprobar = Math.min(c.notaMax, Math.max(c.notaMin, Number.isFinite(+c.notaAprobar) ? +c.notaAprobar : 3));
    c.decimales = Math.max(0, Math.min(2, Math.round(+c.decimales || 0)));
    c.tiempo = Math.max(0, Math.min(300, Math.round(+c.tiempo || 0)));
    c.intentos = Math.max(0, Math.round(+c.intentos || 0));
    if (!Array.isArray(c.temas) || !c.temas.length) c.temas = temasBanco();
    if (!Array.isArray(c.tipos) || !c.tipos.length) c.tipos = ['mc'];
    return c;
  }

  function generar(config) {
    const c = normalizar(config);
    const semilla = Number.isFinite(+c.semilla) && c.semilla !== null ? +c.semilla : Math.floor(Math.random() * 2 ** 31);
    const r = rng(semilla);
    const B = banco();
    let pool = B.PREGUNTAS.filter((p) => c.temas.includes(p.tema));
    pool = barajar(pool, r);
    const usados = new Set();
    const toma = (pred) => { const p = pool.find((q) => !usados.has(q.id) && pred(q)); if (p) usados.add(p.id); return p; };
    const opcionesMC = (p) => { const idx = p.opciones.map((_, i) => i); const ord = c.azarOpciones ? barajar(idx, r) : idx; return { opciones: ord.map((i) => p.opciones[i]), correcta: ord.indexOf(p.correcta) }; };
    const base = (p, tipo) => ({ tipo, ref: p.id, tema: p.tema, competencia: p.competencia, nivel: p.nivel, contexto: p.contexto || '', enunciado: p.enunciado, explicacion: p.explicacion, puntos: 1 });

    const fab = {
      mc: () => { const p = toma(() => true); return p && { ...base(p, 'mc'), ...opcionesMC(p) }; },
      graf: () => { const p = toma((q) => /<table/.test(q.contexto)); if (!p) return null; const s = serieDeTabla(leerTabla(p.contexto)); return { ...base(p, 'graf'), ...opcionesMC(p), grafica: s ? svgBarras(s) : '' }; },
      num: () => {
        const p = toma((q) => sinLatex(q.enunciado) && q.opciones.every((o) => numUnidad(o)) && numUnidad(q.opciones[q.correcta])?.u);
        if (!p) return null; const { v, u } = numUnidad(p.opciones[p.correcta]);
        return { ...base(p, 'num'), valor: v, unidad: u, tolerancia: Math.max(Math.abs(v) * 0.02, 0.01) };
      },
      vf: () => {
        const p = toma((q) => q.opciones.every((o) => o.length < 160)); if (!p) return null;
        const verdadera = r() < 0.5; const dis = p.opciones.map((_, i) => i).filter((i) => i !== p.correcta);
        const iAf = verdadera ? p.correcta : dis[Math.floor(r() * dis.length)];
        const m = opcionesMC(p);
        return { ...base(p, 'vf'), afirmacion: p.opciones[iAf], verdadera, opciones: m.opciones, correcta: m.correcta };
      },
      emp: () => {
        const ok = (q) => !q.contexto && sinLatex(q.enunciado + q.opciones[q.correcta]) && q.enunciado.length <= 130 && q.opciones[q.correcta].length <= 90;
        const p0 = pool.find((q) => !usados.has(q.id) && ok(q)); if (!p0) return null;
        const grupo = [p0]; const vistas = new Set([p0.opciones[p0.correcta]]);
        for (const q of pool) { if (grupo.length >= 4) break; if (q !== p0 && !usados.has(q.id) && ok(q) && q.tema === p0.tema && !vistas.has(q.opciones[q.correcta])) { grupo.push(q); vistas.add(q.opciones[q.correcta]); } }
        for (const q of pool) { if (grupo.length >= 4) break; if (!grupo.includes(q) && !usados.has(q.id) && ok(q) && !vistas.has(q.opciones[q.correcta])) { grupo.push(q); vistas.add(q.opciones[q.correcta]); } }
        if (grupo.length < 3) return null; grupo.forEach((q) => usados.add(q.id));
        const der = barajar(grupo.map((_, i) => i), r);
        return { tipo: 'emp', ref: 'EMP:' + grupo.map((q) => q.id).join('+'), tema: p0.tema, competencia: 'uso', nivel: 1, contexto: '', puntos: 1,
          enunciado: 'Relaciona cada pregunta (columna izquierda) con su respuesta correcta (columna derecha).',
          izq: grupo.map((q) => q.enunciado), der: der.map((i) => grupo[i].opciones[grupo[i].correcta]), clave: grupo.map((_, i) => der.indexOf(i)),
          explicacion: grupo.map((q) => q.explicacion).join(' ') };
      },
      ord: () => {
        const cand = barajar(SECUENCIAS.filter((s) => c.temas.includes(s.tema) && !usados.has(s.id)), r);
        const s = cand[0] || barajar(SECUENCIAS.filter((x) => !usados.has(x.id)), r)[0]; if (!s) return null; usados.add(s.id);
        let mezcla = barajar(s.pasos.map((_, i) => i), r); if (mezcla.every((v, i) => v === i)) mezcla = mezcla.reverse();
        return { tipo: 'ord', ref: s.id, tema: s.tema, competencia: s.competencia, nivel: 1, contexto: '', puntos: 1, enunciado: s.enunciado, pasos: s.pasos, inicial: mezcla, explicacion: s.explicacion };
      },
    };

    // reparto: ~15 % gráfica, ~10 % de cada otro tipo, el resto selección múltiple
    const n = c.cantidad, otros = c.tipos.filter((t) => t !== 'mc');
    const cuota = {}; otros.forEach((t) => { cuota[t] = Math.max(1, Math.round(n * (t === 'graf' ? 0.15 : 0.1))); });
    let suma = Object.values(cuota).reduce((a, b) => a + b, 0);
    if (!c.tipos.includes('mc') && otros.length) { let k = 0; while (suma < n) { cuota[otros[k++ % otros.length]]++; suma++; } }
    while (suma > n) { const t = otros.find((x) => cuota[x] > 1) || otros.find((x) => cuota[x] > 0); if (!t) break; cuota[t]--; suma--; }
    let items = [];
    for (const t of otros) for (let k = 0; k < cuota[t]; k++) { const it = fab[t](); if (it) items.push(it); }
    while (items.length < n) { const it = fab.mc() || fab.num() || fab.graf(); if (!it) break; items.push(it); }
    items = c.azarPreguntas ? barajar(items, r) : items.sort((a, b) => Object.keys(TIPOS).indexOf(a.tipo) - Object.keys(TIPOS).indexOf(b.tipo));
    items.forEach((it, i) => { it.n = i + 1; });
    return { meta: { titulo: c.titulo, institucion: c.institucion, semilla, creado: new Date().toISOString(), config: c, banco: B.version || '' }, items };
  }

  /* ---------------- calificación ---------------- */
  /** Fracción 0..1 obtenida en un ítem. */
  function puntuar(it, r) {
    if (r == null) return 0;
    switch (it.tipo) {
      case 'mc': case 'graf': return r === it.correcta ? 1 : 0;
      case 'vf': return (r.v === it.verdadera ? 0.5 : 0) + (r.j === it.correcta ? 0.5 : 0);
      case 'emp': return it.clave.reduce((s, k, i) => s + (r[i] === k ? 1 : 0), 0) / it.clave.length;
      case 'ord': return r.reduce((s, paso, pos) => s + (paso === pos ? 1 : 0), 0) / r.length;
      case 'num': { const x = numero(r); return Number.isFinite(x) && Math.abs(x - it.valor) <= it.tolerancia + 1e-9 ? 1 : 0; }
      default: return 0;
    }
  }
  const respondida = (it, r) => r != null && (it.tipo !== 'vf' || (r.v != null && r.j != null)) && (it.tipo !== 'emp' || r.every((x) => x != null && x !== '')) && (it.tipo !== 'num' || String(r).trim() !== '');
  function redondear(x, d) { const f = 10 ** d; return Math.round((x + Number.EPSILON) * f) / f; }
  /** Escala del Decreto 1290 (referencia 0–5) llevada proporcionalmente a [mín, máx]. */
  function desempeno(nota, c) {
    const a = (v) => c.notaMin + (c.notaMax - c.notaMin) * (v / 5);
    const x = redondear(nota, c.decimales);
    if (x >= redondear(a(4.6), c.decimales)) return { nivel: 'Superior', color: '#4ade80' };
    if (x >= redondear(a(4.0), c.decimales)) return { nivel: 'Alto', color: '#76eddb' };
    if (x >= redondear(a(3.0), c.decimales)) return { nivel: 'Básico', color: '#ffca80' };
    return { nivel: 'Bajo', color: '#f87171' };
  }
  function calificar(ex, resp, config) {
    const c = normalizar(config || ex.meta.config);
    const det = ex.items.map((it, i) => ({ f: puntuar(it, resp[i]), p: it.puntos }));
    const puntos = det.reduce((s, d) => s + d.f * d.p, 0), total = ex.items.reduce((s, it) => s + it.puntos, 0);
    const nota = redondear(c.notaMin + (c.notaMax - c.notaMin) * (total ? puntos / total : 0), c.decimales);
    const agrupa = (k) => { const o = {}; ex.items.forEach((it, i) => { const g = (o[it[k]] ||= { p: 0, t: 0 }); g.p += det[i].f * it.puntos; g.t += it.puntos; }); return o; };
    return { puntos: redondear(puntos, 3), total, nota, desempeno: desempeno(nota, c), aprobado: nota >= c.notaAprobar, porCompetencia: agrupa('competencia'), porTema: agrupa('tema'), detalle: det };
  }

  /* ---------------- almacenamiento ---------------- */
  const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* lleno o bloqueado */ } };

  /* ======================= INTERFAZ ======================= */
  const S = { ov: null, cfg: null, ex: null, est: null, resp: [], marc: new Set(), lock: new Set(), i: 0, t0: 0, tFin: 0, timer: 0, avisado: false, res: null, diploma: null, pantalla: '' };
  const $ = (sel) => S.ov?.querySelector(sel);
  const nomTema = (t) => banco()?.TEMAS?.[t]?.nombre || t;
  const icoTema = (t) => banco()?.TEMAS?.[t]?.icono || '•';
  const tex = (el) => { try { if (typeof Modos !== 'undefined' && Modos.tex) Modos.tex(el); } catch { /* sin KaTeX */ } };
  function aviso(msg) { const t = document.createElement('div'); t.className = 'ex-toast'; t.setAttribute('role', 'status'); t.textContent = msg; S.ov?.appendChild(t); setTimeout(() => t.remove(), 3200); }
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function abrir(config) {
    cerrar();
    S.cfg = normalizar({ ...leer(LS_ULT, {}), ...(config || {}) });
    const ov = document.createElement('div');
    ov.className = 'ex-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Examen tipo ICFES');
    ov.innerHTML = `<div class="ex-ventana">
      <header class="ex-barra"><div class="ex-marca"><span class="ex-logo">📝</span><div><b>Examen tipo ICFES</b><small>Saber 11 · Ciencias Naturales · Cartago Viva 360 IA</small></div></div>
        <nav class="ex-barra-acc"><button type="button" class="ex-b ex-b-sutil" data-x="registro">📋 Registro</button><button type="button" class="ex-b ex-b-sutil" data-x="config">⚙️ Configurar</button><button type="button" class="ex-b ex-cerrar" data-x="cerrar" aria-label="Cerrar el examen">✕ Cerrar</button></nav></header>
      <main class="ex-cuerpo" tabindex="-1"></main></div>`;
    document.body.appendChild(ov); S.ov = ov;
    document.body.classList.add('ex-abierto');
    ov.querySelector('[data-x="cerrar"]').onclick = () => {
      if (S.pantalla === 'examen') {
        if (Date.now() - (S.rehusado || 0) < 1500) return; // evita preguntar dos veces seguidas (p. ej. desde «⌂ Inicio»)
        if (!confirm('Hay un examen en curso. ¿Cerrar sin entregar? Las respuestas se perderán.')) { S.rehusado = Date.now(); return; }
      }
      cerrar();
    };
    ov.querySelector('[data-x="config"]').onclick = () => { if (S.pantalla === 'examen' && !confirm('¿Abandonar el examen en curso?')) return; pantallaConfig(); };
    ov.querySelector('[data-x="registro"]').onclick = () => { if (S.pantalla === 'examen' && !confirm('¿Abandonar el examen en curso?')) return; pantallaRegistro(); };
    document.addEventListener('keydown', teclado, true);
    pantallaConfig();
  }
  function cerrar() {
    clearInterval(S.timer); S.timer = 0;
    document.removeEventListener('keydown', teclado, true);
    S.ov?.remove(); S.ov = null; S.pantalla = '';
    document.body.classList.remove('ex-abierto');
  }
  function poner(html, pantalla) {
    S.pantalla = pantalla; clearInterval(pantalla === 'examen' ? 0 : S.timer); if (pantalla !== 'examen') S.timer = 0;
    const c = $('.ex-cuerpo'); c.innerHTML = html; c.scrollTop = 0; c.focus({ preventScroll: true }); tex(c); return c;
  }

  /* ---------- 1. Configuración ---------- */
  function pantallaConfig() {
    const c = S.cfg, B = banco();
    const guardadas = leer(LS_CFGS, {});
    const chk = (name, val, on, txt) => `<label class="ex-chk"><input type="checkbox" name="${name}" value="${val}" ${on ? 'checked' : ''}><span>${txt}</span></label>`;
    const cuerpo = poner(`
      <section class="ex-hero"><h1>Diseña tu simulacro Saber 11</h1><p>Seis tipos de pregunta, competencias del ICFES, nota en tu escala, diploma o constancia y registro del grupo.</p></section>
      <form class="ex-form" novalidate>
        <fieldset class="ex-tarjeta"><legend>📄 Datos del examen</legend>
          <label class="ex-campo ex-ancho"><span>Título del examen</span><input name="titulo" maxlength="90" value="${esc(c.titulo)}"></label>
          <label class="ex-campo ex-ancho"><span>Institución / curso</span><input name="institucion" maxlength="90" placeholder="Institución educativa · Grado 11-1" value="${esc(c.institucion)}"></label>
          <label class="ex-campo"><span>Cantidad de preguntas (5–60)</span><input name="cantidad" type="number" min="5" max="60" value="${c.cantidad}"></label>
          <label class="ex-campo"><span>Tiempo límite (min, 0 = sin límite)</span><input name="tiempo" type="number" min="0" max="300" value="${c.tiempo}"></label>
          <label class="ex-campo"><span>Intentos por estudiante (0 = ilimitados)</span><input name="intentos" type="number" min="0" max="20" value="${c.intentos}"></label>
        </fieldset>
        <fieldset class="ex-tarjeta"><legend>🎯 Escala de calificación</legend>
          <label class="ex-campo"><span>Nota mínima</span><input name="notaMin" type="number" step="0.1" value="${c.notaMin}"></label>
          <label class="ex-campo"><span>Nota máxima</span><input name="notaMax" type="number" step="0.1" value="${c.notaMax}"></label>
          <label class="ex-campo"><span>Nota para aprobar</span><input name="notaAprobar" type="number" step="0.1" value="${c.notaAprobar}"></label>
          <label class="ex-campo"><span>Decimales</span><select name="decimales">${[0, 1, 2].map((d) => `<option ${d === c.decimales ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
          <p class="ex-nota-ayuda">Nota = mín + (máx − mín) × puntos ÷ puntos posibles. Desempeño (Decreto 1290, escala 0–5 llevada a tu escala): Superior 4,6–5,0 · Alto 4,0–4,5 · Básico 3,0–3,9 · Bajo por debajo de 3,0.</p>
        </fieldset>
        <fieldset class="ex-tarjeta ex-ancho2"><legend>🧭 Temas del banco</legend><div class="ex-chks">${Object.entries(B.TEMAS).map(([k, t]) => chk('temas', k, c.temas.includes(k), `${t.icono} ${t.nombre} <small>(${B.PREGUNTAS.filter((p) => p.tema === k).length})</small>`)).join('')}</div></fieldset>
        <fieldset class="ex-tarjeta ex-ancho2"><legend>🧩 Tipos de pregunta</legend><div class="ex-chks">${Object.entries(TIPOS).map(([k, t]) => chk('tipos', k, c.tipos.includes(k), `${t.i} ${t.n}`)).join('')}</div>
          <p class="ex-nota-ayuda">La selección múltiple con contexto es el núcleo, como en la prueba real; los demás tipos se generan automáticamente a partir del banco (≈ 10–15 % cada uno).</p></fieldset>
        <fieldset class="ex-tarjeta ex-ancho2"><legend>🔀 Presentación</legend><div class="ex-chks">
          ${chk('azarPreguntas', '1', c.azarPreguntas, '🔀 Orden aleatorio de preguntas')}${chk('azarOpciones', '1', c.azarOpciones, '🔀 Orden aleatorio de opciones')}
          <label class="ex-chk"><input type="radio" name="retro" value="final" ${c.retro !== 'instante' ? 'checked' : ''}><span>📊 Retroalimentación al final</span></label>
          <label class="ex-chk"><input type="radio" name="retro" value="instante" ${c.retro === 'instante' ? 'checked' : ''}><span>⚡ Retroalimentación al instante</span></label></div></fieldset>
      </form>
      <div class="ex-acciones">
        <div class="ex-grupo"><select class="ex-sel" aria-label="Configuraciones guardadas"><option value="">— Configuraciones guardadas —</option>${Object.keys(guardadas).map((k) => `<option>${esc(k)}</option>`).join('')}</select>
          <button type="button" class="ex-b ex-b-sutil" data-a="cargar">📂 Cargar</button><button type="button" class="ex-b ex-b-sutil" data-a="guardar">💾 Guardar</button><button type="button" class="ex-b ex-b-sutil" data-a="borrarcfg" title="Borrar la configuración elegida">🗑️</button></div>
        <div class="ex-grupo"><button type="button" class="ex-b ex-b-sutil" data-a="vista">👁️ Vista previa del examen</button><button type="button" class="ex-b ex-b-sutil" data-a="imprimir">🖨️ Imprimir / PDF</button>
          <button type="button" class="ex-b ex-b-oro" data-a="seguir">Continuar ▶ Datos del estudiante</button></div>
      </div>`, 'config');
    const leerForm = () => {
      const f = cuerpo.querySelector('form'), fd = new FormData(f);
      return normalizar({ ...S.cfg, titulo: fd.get('titulo').trim() || DEF().titulo, institucion: fd.get('institucion').trim(), cantidad: fd.get('cantidad'), tiempo: fd.get('tiempo'), intentos: fd.get('intentos'),
        notaMin: fd.get('notaMin'), notaMax: fd.get('notaMax'), notaAprobar: fd.get('notaAprobar'), decimales: fd.get('decimales'), temas: fd.getAll('temas'), tipos: fd.getAll('tipos'),
        azarPreguntas: fd.has('azarPreguntas'), azarOpciones: fd.has('azarOpciones'), retro: fd.get('retro') });
    };
    const fijar = () => { const f = cuerpo.querySelector('form'); if (!f.querySelectorAll('[name=temas]:checked').length) { aviso('Elige al menos un tema.'); return false; } if (+f.notaMax.value <= +f.notaMin.value) { aviso('La nota máxima debe ser mayor que la mínima.'); return false; } S.cfg = leerForm(); guardar(LS_ULT, { ...S.cfg, semilla: null }); return true; };
    const sel = cuerpo.querySelector('.ex-sel');
    cuerpo.querySelector('[data-a="guardar"]').onclick = () => { if (!fijar()) return; const nom = prompt('Nombre para esta configuración:', S.cfg.titulo); if (!nom) return; const g = leer(LS_CFGS, {}); g[nom.slice(0, 60)] = S.cfg; guardar(LS_CFGS, g); pantallaConfig(); aviso('💾 Configuración guardada en este dispositivo'); };
    cuerpo.querySelector('[data-a="cargar"]').onclick = () => { const g = leer(LS_CFGS, {}); if (!sel.value || !g[sel.value]) { aviso('Elige una configuración guardada.'); return; } S.cfg = normalizar(g[sel.value]); pantallaConfig(); aviso('📂 Configuración cargada'); };
    cuerpo.querySelector('[data-a="borrarcfg"]').onclick = () => { const g = leer(LS_CFGS, {}); if (!sel.value) return; if (!confirm(`¿Borrar la configuración «${sel.value}»?`)) return; delete g[sel.value]; guardar(LS_CFGS, g); pantallaConfig(); };
    cuerpo.querySelector('[data-a="vista"]').onclick = () => { if (fijar()) pantallaVista(generar(S.cfg)); };
    cuerpo.querySelector('[data-a="imprimir"]').onclick = () => { if (fijar()) imprimirCuadernillo(generar(S.cfg)); };
    cuerpo.querySelector('[data-a="seguir"]').onclick = () => { if (fijar()) pantallaDatos(); };
  }

  /* ---------- 2. Datos del estudiante ---------- */
  function pantallaDatos() {
    const hoy = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
    const c = S.cfg;
    const cuerpo = poner(`
      <section class="ex-tapa">
        <small>Prueba de práctica · Ciencias Naturales</small><h1>${esc(c.titulo)}</h1>
        <div class="ex-tapa-datos"><span><b>${c.cantidad}</b> preguntas</span><span><b>${c.tiempo ? c.tiempo + ' min' : 'Sin límite'}</b> tiempo</span><span><b>${coma(c.notaMin, c.decimales)}–${coma(c.notaMax, c.decimales)}</b> escala</span><span><b>${coma(c.notaAprobar, c.decimales)}</b> para aprobar</span></div>
        <form class="ex-form ex-form-est" novalidate>
          <label class="ex-campo ex-ancho"><span>Nombre completo *</span><input name="nombre" autocomplete="off" maxlength="80" placeholder="Nombre y apellidos" required></label>
          <label class="ex-campo"><span>Documento (opcional)</span><input name="doc" autocomplete="off" maxlength="20" inputmode="numeric" placeholder="Número de documento"></label>
          <label class="ex-campo"><span>Grado y grupo *</span><input name="grado" maxlength="20" placeholder="Ej.: 11-2" required></label>
          <label class="ex-campo ex-ancho"><span>Institución</span><input name="institucion" maxlength="90" value="${esc(c.institucion)}" placeholder="Institución educativa"></label>
          <label class="ex-campo"><span>Fecha</span><input name="fecha" value="${esc(hoy)}" readonly></label>
          <p class="ex-privado ex-ancho" role="note">🔒 Los datos se guardan solo en este dispositivo.</p>
          <p class="ex-error ex-ancho" aria-live="polite"></p>
        </form>
        <ol class="ex-inst"><li>Lee el contexto con calma: casi siempre trae la clave.</li><li>Atajos: <kbd>A</kbd>–<kbd>D</kbd> o <kbd>1</kbd>–<kbd>4</kbd> responder · <kbd>←</kbd> <kbd>→</kbd> navegar · <kbd>M</kbd> marcar para revisar.</li><li>No hay penalización por responder: no dejes preguntas en blanco.</li></ol>
        <div class="ex-acciones"><button type="button" class="ex-b ex-b-sutil" data-a="volver">◀ Configuración</button><button type="button" class="ex-b ex-b-oro ex-b-grande" data-a="comenzar">▶ Comenzar el examen</button></div>
      </section>`, 'datos');
    const f = cuerpo.querySelector('form');
    f.nombre.focus();
    cuerpo.querySelector('[data-a="volver"]').onclick = pantallaConfig;
    const comenzar = () => {
      const err = cuerpo.querySelector('.ex-error');
      const nombre = f.nombre.value.trim().replace(/\s+/g, ' '), grado = f.grado.value.trim();
      if (nombre.length < 5 || !/\s/.test(nombre)) { err.textContent = 'Escribe tu nombre y al menos un apellido, por favor.'; f.nombre.focus(); return; }
      if (!grado) { err.textContent = 'Indica tu grado y grupo (por ejemplo, 11-2).'; f.grado.focus(); return; }
      if (f.doc.value && !/^[0-9A-Za-z.-]{4,20}$/.test(f.doc.value.trim())) { err.textContent = 'El documento solo admite números o letras (4 a 20).'; f.doc.focus(); return; }
      if (c.intentos > 0) {
        const previos = leer(LS_INT, []).filter((x) => x.nombre.toLowerCase() === nombre.toLowerCase() && x.examen === c.titulo).length;
        if (previos >= c.intentos) { err.textContent = `Ya usaste los ${c.intentos} intento(s) permitidos para este examen en este dispositivo. Habla con tu docente.`; return; }
      }
      S.est = { nombre, doc: f.doc.value.trim(), grado, institucion: f.institucion.value.trim(), fecha: new Date().toISOString() };
      iniciarExamen();
    };
    cuerpo.querySelector('[data-a="comenzar"]').onclick = comenzar;
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); comenzar(); } });
  }

  /* ---------- 3. Presentación del examen ---------- */
  function iniciarExamen(exPre) {
    S.ex = exPre || S.forma || generar(S.cfg); S.forma = null;
    S.resp = S.ex.items.map(() => null);
    S.marc = new Set(); S.lock = new Set(); S.i = 0; S.avisado = false; S.t0 = Date.now();
    S.tFin = S.cfg.tiempo ? S.t0 + S.cfg.tiempo * 60000 : 0;
    if (S.ex.items.length < S.cfg.cantidad) setTimeout(() => aviso(`Con los temas elegidos hay ${S.ex.items.length} preguntas disponibles (se pidieron ${S.cfg.cantidad}).`), 200);
    poner(`
      <div class="ex-examen">
        <header class="ex-cab-saber"><div><small>${esc(S.est.institucion || 'Prueba de práctica')}</small><b>${esc(S.cfg.titulo)}</b></div>
          <div class="ex-cab-est"><span>👤 ${esc(S.est.nombre)}</span><span>🎓 ${esc(S.est.grado)}</span></div>
          <div class="ex-reloj" role="timer" aria-live="off">⏱️ <span>00:00</span></div></header>
        <div class="ex-progreso" role="progressbar" aria-valuemin="0" aria-valuemax="${S.ex.items.length}"><i></i></div>
        <div class="ex-layout"><article class="ex-preg" aria-live="polite"></article>
          <aside class="ex-mapa" aria-label="Mapa de preguntas"><h3>Mapa de preguntas</h3><div class="ex-mapa-grid"></div>
            <ul class="ex-leyenda"><li><i class="r"></i>Respondida</li><li><i class="m"></i>Marcada</li><li><i></i>Sin responder</li></ul>
            <button type="button" class="ex-b ex-b-oro ex-ancho-total" data-a="entregar">📤 Entregar examen</button></aside></div>
        <footer class="ex-nav"><button type="button" class="ex-b ex-b-sutil" data-a="ant" aria-label="Pregunta anterior">◀<span class="ex-largo"> Anterior</span></button><button type="button" class="ex-b ex-b-sutil" data-a="marcar" aria-label="Marcar para revisar">🚩<span class="ex-largo"> Marcar para revisar</span></button><button type="button" class="ex-b" data-a="sig">Siguiente ▶</button></footer>
      </div>`, 'examen');
    $('[data-a="ant"]').onclick = () => ir(S.i - 1);
    $('[data-a="sig"]').onclick = () => (S.i < S.ex.items.length - 1 ? ir(S.i + 1) : resumenEntrega());
    $('[data-a="marcar"]').onclick = () => { S.marc.has(S.i) ? S.marc.delete(S.i) : S.marc.add(S.i); pintarMapa(); pintarPregunta(); };
    $('[data-a="entregar"]').onclick = resumenEntrega;
    clearInterval(S.timer); S.timer = setInterval(tic, 500); tic();
    ir(0);
  }
  function tic() {
    const r = $('.ex-reloj span'); if (!r) return;
    const ahora = Date.now();
    if (!S.tFin) { r.textContent = mmss((ahora - S.t0) / 1000); return; }
    const rest = Math.max(0, (S.tFin - ahora) / 1000); r.textContent = mmss(rest);
    const total = S.cfg.tiempo * 60;
    if (rest <= total * 0.1) { $('.ex-reloj').classList.add('ex-alerta'); if (!S.avisado) { S.avisado = true; aviso(`⏰ Queda el 10 % del tiempo (${mmss(rest)}).`); } }
    if (rest <= 0) { aviso('⏰ ¡Se acabó el tiempo! El examen se entregó automáticamente.'); entregar(); }
  }
  function ir(i) { if (i < 0 || i >= S.ex.items.length) return; S.i = i; pintarPregunta(); pintarMapa(); }
  function pintarMapa() {
    const g = $('.ex-mapa-grid'); if (!g) return;
    g.innerHTML = S.ex.items.map((it, i) => `<button type="button" class="${respondida(it, S.resp[i]) ? 'r' : ''} ${S.marc.has(i) ? 'm' : ''} ${i === S.i ? 'act' : ''}" data-i="${i}" aria-label="Pregunta ${i + 1}${respondida(it, S.resp[i]) ? ', respondida' : ', sin responder'}${S.marc.has(i) ? ', marcada' : ''}">${i + 1}</button>`).join('');
    g.querySelectorAll('button').forEach((b) => { b.onclick = () => ir(+b.dataset.i); });
    const n = S.ex.items.filter((it, i) => respondida(it, S.resp[i])).length;
    const bar = $('.ex-progreso'); bar.setAttribute('aria-valuenow', n); bar.querySelector('i').style.width = `${(100 * n) / S.ex.items.length}%`;
    $('[data-a="marcar"]').classList.toggle('activo', S.marc.has(S.i));
    $('[data-a="sig"]').textContent = S.i < S.ex.items.length - 1 ? 'Siguiente ▶' : 'Revisar y entregar ▶';
  }
  function etiquetas(it) { return `<div class="ex-etiquetas"><span class="ex-tag">${TIPOS[it.tipo].i} ${TIPOS[it.tipo].n}</span><span class="ex-tag ex-tag-comp">🧠 ${COMP[it.competencia] || it.competencia}</span><span class="ex-tag">${icoTema(it.tema)} ${esc(nomTema(it.tema))}</span></div>`; }

  /** HTML del cuerpo de un ítem. modo: 'resp' (interactivo), 'ver' (solo lectura con clave), 'papel' (impresión). */
  function htmlItem(it, i, r, modo) {
    const ver = modo === 'ver', papel = modo === 'papel', lock = ver || (modo === 'resp' && S.lock.has(i));
    let h = `<div class="ex-num">Pregunta ${i + 1}</div>${etiquetas(it)}`;
    if (it.contexto) h += `<div class="ex-contexto">${it.contexto}</div>`;
    if (it.grafica) h += it.grafica;
    h += `<p class="ex-enun">${esc(it.enunciado)}</p>`;
    const ops = (lista, sel, corr, nombre) => `<div class="ex-ops" role="radiogroup">${lista.map((o, k) => `<button type="button" role="radio" aria-checked="${sel === k}" class="ex-op ${sel === k ? 'sel' : ''} ${lock && k === corr ? 'ok' : ''} ${lock && sel === k && k !== corr ? 'mal' : ''}" data-${nombre}="${k}" ${lock || papel ? 'disabled' : ''}><b>${LETRAS[k]}</b><span>${esc(o)}</span></button>`).join('')}</div>`;
    switch (it.tipo) {
      case 'mc': case 'graf': h += ops(it.opciones, r, it.correcta, 'op'); break;
      case 'vf': {
        const v = r?.v, j = r?.j;
        h += `<div class="ex-afirm"><small>Afirmación</small>«${esc(it.afirmacion)}» es la respuesta correcta a la pregunta.</div>
          <div class="ex-vf">${[true, false].map((b) => `<button type="button" class="ex-op ex-vf-b ${v === b ? 'sel' : ''} ${lock && b === it.verdadera ? 'ok' : ''} ${lock && v === b && b !== it.verdadera ? 'mal' : ''}" data-vf="${b}" ${lock || papel ? 'disabled' : ''}>${b ? '✔ Verdadero' : '✘ Falso'}</button>`).join('')}</div>
          <p class="ex-sub">Justifica: ¿cuál es la respuesta correcta a la pregunta?</p>${ops(it.opciones, j, it.correcta, 'jus')}`;
        break;
      }
      case 'emp': {
        h += `<div class="ex-emp">${it.izq.map((q, a) => `<div class="ex-emp-fila"><div class="ex-emp-q"><b>${a + 1}.</b> ${esc(q)}</div>
          ${papel ? '<div class="ex-emp-linea">→ ____</div>' : `<select data-emp="${a}" aria-label="Respuesta para el enunciado ${a + 1}" ${lock ? 'disabled' : ''} class="${lock ? (r?.[a] === it.clave[a] ? 'ok' : 'mal') : ''}"><option value="">Elige…</option>${it.der.map((d, k) => `<option value="${k}" ${r?.[a] === k ? 'selected' : ''}>${LETRAS[k]}</option>`).join('')}</select>`}</div>`).join('')}</div>
          <ol class="ex-emp-der" type="A">${it.der.map((d, k) => `<li><b>${LETRAS[k]}.</b> ${esc(d)}${lock ? ` <small class="ex-clave">(va con ${it.clave.indexOf(k) + 1})</small>` : ''}</li>`).join('')}</ol>`;
        break;
      }
      case 'ord': {
        const orden = r || it.inicial;
        h += `<ol class="ex-ord" aria-label="Lista para ordenar">${orden.map((p, pos) => `<li draggable="${!lock && !papel}" data-pos="${pos}" class="${lock ? (p === pos ? 'ok' : 'mal') : ''}"><span class="ex-asa" aria-hidden="true">⠿</span><span class="ex-ord-t">${esc(it.pasos[p])}</span>
          ${lock || papel ? '' : `<span class="ex-ord-b"><button type="button" data-sube="${pos}" aria-label="Subir «${esc(it.pasos[p])}»" ${pos === 0 ? 'disabled' : ''}>↑</button><button type="button" data-baja="${pos}" aria-label="Bajar «${esc(it.pasos[p])}»" ${pos === orden.length - 1 ? 'disabled' : ''}>↓</button></span>`}</li>`).join('')}</ol>
          ${lock ? `<p class="ex-clave">Orden correcto: ${it.pasos.map((p, k) => `${k + 1}) ${esc(p)}`).join(' · ')}</p>` : papel ? '' : '<p class="ex-sub">Arrastra los pasos o usa ↑ ↓. Se toma como respondida cuando cambias el orden o pulsas «Confirmar orden».</p><button type="button" class="ex-b ex-b-sutil" data-a="confirmaord">✓ Confirmar orden</button>'}`;
        break;
      }
      case 'num':
        h += `<div class="ex-numrta"><label><span>Tu respuesta</span><input type="text" inputmode="decimal" data-num value="${esc(r ?? '')}" ${lock || papel ? 'disabled' : ''} aria-label="Respuesta numérica en ${esc(it.unidad)}"></label><b class="ex-unidad">${esc(it.unidad)}</b></div>
          <p class="ex-sub">Escribe solo el número (usa coma o punto decimal). Se acepta un margen de ±2 %.</p>${lock ? `<p class="ex-clave ${puntuar(it, r) ? 'ok' : 'mal'}">Valor esperado: ${coma(it.valor, it.valor % 1 ? 1 : 0)} ${esc(it.unidad)}</p>` : ''}`;
        break;
      default: break;
    }
    if (lock && !papel) h += `<div class="ex-retro ${puntuar(it, r) >= 1 ? 'ok' : puntuar(it, r) > 0 ? 'parcial' : 'mal'}"><b>${puntuar(it, r) >= 1 ? '✅ Correcta' : puntuar(it, r) > 0 ? `🟡 Parcial (${Math.round(puntuar(it, r) * 100)} %)` : '❌ Incorrecta'}</b> ${esc(it.explicacion)}</div>`;
    return h;
  }

  function pintarPregunta() {
    const it = S.ex.items[S.i], art = $('.ex-preg');
    const instante = S.cfg.retro === 'instante';
    art.innerHTML = htmlItem(it, S.i, S.resp[S.i], 'resp') + (instante && !S.lock.has(S.i) && ['vf', 'emp', 'ord', 'num'].includes(it.tipo) ? '<button type="button" class="ex-b ex-b-oro" data-a="comprobar">✓ Comprobar</button>' : '') + (S.marc.has(S.i) ? '<p class="ex-marcada">🚩 Marcada para revisar</p>' : '');
    tex(art);
    const fijar = (v, auto) => { S.resp[S.i] = v; if (instante && auto) S.lock.add(S.i); pintarPregunta(); pintarMapa(); };
    art.querySelectorAll('[data-op]').forEach((b) => { b.onclick = () => fijar(+b.dataset.op, true); });
    art.querySelectorAll('[data-vf]').forEach((b) => { b.onclick = () => fijar({ ...(S.resp[S.i] || {}), v: b.dataset.vf === 'true' }); });
    art.querySelectorAll('[data-jus]').forEach((b) => { b.onclick = () => fijar({ ...(S.resp[S.i] || {}), j: +b.dataset.jus }); });
    art.querySelectorAll('[data-emp]').forEach((s) => { s.onchange = () => { const a = (S.resp[S.i] || it.izq.map(() => null)).slice(); a[+s.dataset.emp] = s.value === '' ? null : +s.value; S.resp[S.i] = a; pintarMapa(); }; });
    const inp = art.querySelector('[data-num]'); if (inp) { inp.oninput = () => { S.resp[S.i] = inp.value; pintarMapa(); }; }
    const orden = () => (S.resp[S.i] || it.inicial).slice();
    const mover = (a, b) => { const o = orden(); const [x] = o.splice(a, 1); o.splice(b, 0, x); fijar(o); const btn = art.querySelector(`[data-pos="${b}"] button`); btn?.focus(); };
    art.querySelectorAll('[data-sube]').forEach((b) => { b.onclick = () => mover(+b.dataset.sube, +b.dataset.sube - 1); });
    art.querySelectorAll('[data-baja]').forEach((b) => { b.onclick = () => mover(+b.dataset.baja, +b.dataset.baja + 1); });
    let arr = -1;
    art.querySelectorAll('.ex-ord li[draggable="true"]').forEach((li) => {
      li.ondragstart = (e) => { arr = +li.dataset.pos; e.dataTransfer.effectAllowed = 'move'; li.classList.add('arrastra'); };
      li.ondragover = (e) => { e.preventDefault(); li.classList.add('sobre'); };
      li.ondragleave = () => li.classList.remove('sobre');
      li.ondrop = (e) => { e.preventDefault(); if (arr >= 0 && arr !== +li.dataset.pos) mover(arr, +li.dataset.pos); };
    });
    const conf = art.querySelector('[data-a="confirmaord"]'); if (conf) conf.onclick = () => fijar(orden());
    const comp = art.querySelector('[data-a="comprobar"]'); if (comp) comp.onclick = () => { if (!respondida(it, S.resp[S.i])) { aviso('Responde por completo antes de comprobar.'); return; } S.lock.add(S.i); pintarPregunta(); };
  }

  function teclado(e) {
    if (!S.ov) return;
    if (e.key === 'Escape' && S.pantalla !== 'examen') { e.preventDefault(); cerrar(); return; }
    if (S.pantalla !== 'examen' || S.ov.querySelector('.ex-modal')) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea' || e.ctrlKey || e.metaKey || e.altKey) return;
    const it = S.ex.items[S.i], k = e.key.toUpperCase();
    if (e.key === 'ArrowRight') { e.preventDefault(); ir(S.i + 1); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); ir(S.i - 1); return; }
    if (k === 'M') { e.preventDefault(); $('[data-a="marcar"]').click(); return; }
    let idx = '1234'.indexOf(e.key); if (idx < 0) idx = 'ABCD'.indexOf(k);
    if (it.tipo === 'vf' && (k === 'V' || k === 'F')) { e.preventDefault(); $(`[data-vf="${k === 'V'}"]`)?.click(); return; }
    if (idx >= 0) { const b = $(`[data-op="${idx}"]`) || $(`[data-jus="${idx}"]`); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
  }

  function resumenEntrega() {
    const faltan = S.ex.items.map((it, i) => (respondida(it, S.resp[i]) ? -1 : i)).filter((i) => i >= 0);
    const marc = [...S.marc].sort((a, b) => a - b);
    const d = document.createElement('div'); d.className = 'ex-modal'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', 'Resumen antes de entregar');
    d.innerHTML = `<div class="ex-modal-c"><h2>📤 ¿Entregar el examen?</h2>
      <p>${faltan.length ? `Tienes <b>${faltan.length}</b> pregunta(s) sin responder:` : '✅ Respondiste todas las preguntas.'}</p>
      ${faltan.length ? `<div class="ex-chips">${faltan.map((i) => `<button type="button" data-i="${i}">${i + 1}</button>`).join('')}</div>` : ''}
      ${marc.length ? `<p>🚩 Marcadas para revisar:</p><div class="ex-chips m">${marc.map((i) => `<button type="button" data-i="${i}">${i + 1}</button>`).join('')}</div>` : ''}
      <div class="ex-acciones"><button type="button" class="ex-b ex-b-sutil" data-a="no">◀ Seguir respondiendo</button><button type="button" class="ex-b ex-b-oro" data-a="si">📤 Entregar ahora</button></div></div>`;
    S.ov.appendChild(d);
    d.querySelector('[data-a="si"]').focus();
    d.querySelector('[data-a="no"]').onclick = () => d.remove();
    d.querySelector('[data-a="si"]').onclick = () => { d.remove(); entregar(); };
    d.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => { d.remove(); ir(+b.dataset.i); }; });
  }

  function entregar() {
    if (S.pantalla !== 'examen') return;
    clearInterval(S.timer); S.timer = 0;
    S.ov.querySelector('.ex-modal')?.remove();
    const seg = Math.round((Date.now() - S.t0) / 1000);
    const res = calificar(S.ex, S.resp, S.cfg); res.segundos = seg;
    const codigo = hash([S.est.nombre, S.est.grado, S.est.institucion, S.cfg.titulo, res.nota, S.est.fecha].join('|'));
    res.codigo = codigo; S.res = res;
    const reg = leer(LS_INT, []);
    reg.push({ fecha: S.est.fecha, nombre: S.est.nombre, doc: S.est.doc, grado: S.est.grado, institucion: S.est.institucion, examen: S.cfg.titulo,
      nota: res.nota, notaTxt: coma(res.nota, S.cfg.decimales), escala: `${S.cfg.notaMin}-${S.cfg.notaMax}`, desempeno: res.desempeno.nivel, aprobado: res.aprobado, puntos: res.puntos, total: res.total, segundos: seg, codigo,
      det: S.ex.items.map((it, i) => ({ id: it.ref, f: Math.round(res.detalle[i].f * 100) / 100, t: (it.enunciado || '').slice(0, 90) })) });
    guardar(LS_INT, reg.slice(-500));
    S.lock = new Set(S.ex.items.map((_, i) => i));
    pantallaResultados();
  }

  /* ---------- 5. Resultados ---------- */
  function barras(obj, nombre) {
    return Object.entries(obj).map(([k, g]) => { const pct = g.t ? Math.round((100 * g.p) / g.t) : 0; return `<div class="ex-bar"><span>${nombre(k)}</span><div class="ex-bar-t"><i style="width:${pct}%"></i></div><b>${pct} %</b></div>`; }).join('');
  }
  function repasar() {
    return Object.entries(S.res.porTema).filter(([, g]) => g.t && g.p / g.t < 0.6).map(([k]) => nomTema(k));
  }
  function pantallaResultados() {
    const r = S.res, c = S.cfg;
    S.diploma = dibujarDiploma();
    const cuerpo = poner(`
      <section class="ex-res">
        <div class="ex-res-top">
          <div class="ex-nota" style="--c:${r.desempeno.color}"><small>Nota final</small><b>${coma(r.nota, c.decimales)}</b><span>de ${coma(c.notaMax, c.decimales)}</span></div>
          <div class="ex-res-info"><h1>${r.aprobado ? '🏆 ¡Aprobaste!' : '💪 Sigue practicando'}</h1>
            <p class="ex-desemp" style="color:${r.desempeno.color}">Desempeño <b>${r.desempeno.nivel}</b></p>
            <p>${esc(S.est.nombre)} · ${esc(S.est.grado)}${S.est.institucion ? ' · ' + esc(S.est.institucion) : ''}</p>
            <p>Puntos: <b>${coma(r.puntos, 2)}</b> de ${r.total} · Tiempo: <b>${mmss(r.segundos)}</b> · Código: <code>${r.codigo}</code></p>
            ${!r.aprobado && repasar().length ? `<p class="ex-repasa">📚 Repasa: ${repasar().map(esc).join(', ')}</p>` : ''}</div></div>
        <div class="ex-res-graf"><div class="ex-tarjeta"><h3>🧠 Por competencia ICFES</h3>${barras(r.porCompetencia, (k) => COMP[k] || k)}</div>
          <div class="ex-tarjeta"><h3>🧭 Por tema</h3>${barras(r.porTema, (k) => `${icoTema(k)} ${esc(nomTema(k))}`)}</div></div>
        <div class="ex-tarjeta ex-diploma-caja"><h3>${r.aprobado ? '🎓 Diploma de mérito' : '📜 Constancia de participación'}</h3>
          <img class="ex-diploma-img" src="${S.diploma}" alt="${r.aprobado ? 'Diploma de mérito' : 'Constancia de participación'} de ${esc(S.est.nombre)}, nota ${coma(r.nota, c.decimales)}, desempeño ${r.desempeno.nivel}">
          <div class="ex-acciones"><button type="button" class="ex-b ex-b-oro" data-a="pdip">🖨️ Imprimir / PDF</button><button type="button" class="ex-b ex-b-sutil" data-a="png">⬇️ Descargar PNG</button></div></div>
        <div class="ex-tarjeta"><h3>🔎 Revisión pregunta por pregunta</h3><div class="ex-revision">${S.ex.items.map((it, i) => `<div class="ex-rev-item">${htmlItem(it, i, S.resp[i], 'ver')}</div>`).join('')}</div></div>
        <div class="ex-acciones"><button type="button" class="ex-b ex-b-sutil" data-a="pres">🖨️ Imprimir resultados</button><button type="button" class="ex-b ex-b-sutil" data-a="otro">👤 Otro estudiante</button><button type="button" class="ex-b" data-a="registro">📋 Registro del docente</button></div>
      </section>`, 'resultados');
    cuerpo.querySelector('[data-a="png"]').onclick = () => { const a = document.createElement('a'); a.href = S.diploma; a.download = `${r.aprobado ? 'diploma' : 'constancia'}_${S.est.nombre.replace(/[^\wÁÉÍÓÚáéíóúñÑ]+/g, '_')}.png`; document.body.appendChild(a); a.click(); a.remove(); };
    cuerpo.querySelector('[data-a="pdip"]').onclick = () => imprimir(`<img class="ex-p-diploma" src="${S.diploma}" alt="Diploma">`, true);
    cuerpo.querySelector('[data-a="pres"]').onclick = () => imprimir(`<h1>${esc(c.titulo)} · Resultados</h1>${cuerpo.querySelector('.ex-res-top').outerHTML}${cuerpo.querySelector('.ex-res-graf').outerHTML}<h2>Revisión</h2>${cuerpo.querySelector('.ex-revision').outerHTML}`);
    cuerpo.querySelector('[data-a="otro"]').onclick = pantallaDatos;
    cuerpo.querySelector('[data-a="registro"]').onclick = pantallaRegistro;
  }

  /* ---------- 6. Diploma / constancia (canvas) ---------- */
  function envolver(ctx, txt, maxW) { const pal = String(txt).split(/\s+/); const l = []; let a = ''; pal.forEach((p) => { const t = a ? a + ' ' + p : p; if (ctx.measureText(t).width > maxW && a) { l.push(a); a = p; } else a = t; }); if (a) l.push(a); return l; }
  function dibujarDiploma() {
    const W = 1600, H = 1130, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d'), r = S.res, c = S.cfg, e = S.est, ok = r.aprobado;
    const oro = '#ffca80', agua = '#76eddb';
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0b2238'); g.addColorStop(0.55, '#081929'); g.addColorStop(1, '#0d2a3a');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const rad = x.createRadialGradient(W / 2, H * 0.42, 50, W / 2, H * 0.42, 760); rad.addColorStop(0, 'rgba(118,237,219,0.13)'); rad.addColorStop(1, 'rgba(118,237,219,0)'); x.fillStyle = rad; x.fillRect(0, 0, W, H);
    // guilloché sutil
    x.strokeStyle = 'rgba(255,202,128,0.06)'; x.lineWidth = 1;
    for (let k = 0; k < 40; k++) { x.beginPath(); x.ellipse(W / 2, H / 2, 200 + k * 18, 120 + k * 11, 0, 0, Math.PI * 2); x.stroke(); }
    x.strokeStyle = oro; x.lineWidth = 6; x.strokeRect(36, 36, W - 72, H - 72);
    x.strokeStyle = 'rgba(255,202,128,0.55)'; x.lineWidth = 2; x.strokeRect(56, 56, W - 112, H - 112);
    [[56, 56], [W - 56, 56], [56, H - 56], [W - 56, H - 56]].forEach(([cx, cy]) => { x.fillStyle = oro; x.beginPath(); x.moveTo(cx, cy - 22); x.lineTo(cx + 22, cy); x.lineTo(cx, cy + 22); x.lineTo(cx - 22, cy); x.closePath(); x.fill(); x.fillStyle = '#081929'; x.beginPath(); x.arc(cx, cy, 7, 0, Math.PI * 2); x.fill(); });
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = agua; x.font = '600 26px "Segoe UI", system-ui, sans-serif'; x.fillText((e.institucion || 'Prueba de práctica Saber 11').toUpperCase(), W / 2, 130);
    x.fillStyle = oro; x.font = 'italic 700 92px Georgia, "Times New Roman", serif'; x.fillText(ok ? 'Diploma de mérito' : 'Constancia de participación', W / 2, 238);
    x.fillStyle = '#cfe3ef'; x.font = '28px Georgia, serif'; x.fillText(ok ? 'Se otorga a' : 'Se hace constar que', W / 2, 310);
    x.fillStyle = '#ffffff'; let fs = 76; x.font = `700 ${fs}px Georgia, serif`; while (x.measureText(e.nombre).width > W - 300 && fs > 40) { fs -= 4; x.font = `700 ${fs}px Georgia, serif`; } x.fillText(e.nombre, W / 2, 398);
    x.strokeStyle = oro; x.lineWidth = 2; x.beginPath(); x.moveTo(W / 2 - 420, 424); x.lineTo(W / 2 + 420, 424); x.stroke();
    x.fillStyle = '#cfe3ef'; x.font = '28px Georgia, serif';
    const frase = `estudiante del grado ${e.grado}${e.doc ? ` (documento ${e.doc})` : ''}, ${ok ? 'por su destacado desempeño en' : 'presentó'} «${c.titulo}».`;
    envolver(x, frase, W - 360).forEach((l, k) => x.fillText(l, W / 2, 474 + k * 38));
    // nota
    x.save(); x.translate(W / 2, 640); x.fillStyle = 'rgba(255,202,128,0.12)'; x.strokeStyle = oro; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 92, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = '#ffffff'; x.font = '700 64px Georgia, serif'; x.fillText(coma(r.nota, c.decimales), 0, 18); x.fillStyle = oro; x.font = '20px "Segoe UI", sans-serif'; x.fillText(`de ${coma(c.notaMax, c.decimales)}`, 0, 52); x.restore();
    x.fillStyle = r.desempeno.color; x.font = '700 34px "Segoe UI", sans-serif'; x.fillText(`Desempeño ${r.desempeno.nivel}`, W / 2, 776);
    x.fillStyle = '#cfe3ef'; x.font = '22px "Segoe UI", sans-serif';
    const comp = Object.entries(r.porCompetencia).map(([k, v]) => `${COMP[k] || k}: ${Math.round((100 * v.p) / v.t)} %`).join('   ·   ');
    envolver(x, comp, W - 260).forEach((l, k) => x.fillText(l, W / 2, 822 + k * 30));
    let yy = 822 + 30 * envolver(x, comp, W - 260).length + 10;
    if (!ok) { const rep = repasar(); if (rep.length) { x.fillStyle = oro; x.font = 'italic 22px Georgia, serif'; envolver(x, `Recomendación: repasar ${rep.join(', ')}.`, W - 300).slice(0, 2).forEach((l, k) => x.fillText(l, W / 2, yy + k * 30)); } }
    const fecha = new Date(e.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
    x.font = '21px "Segoe UI", sans-serif'; x.fillStyle = '#9fb8c8';
    x.textAlign = 'left'; x.fillText(`Fecha: ${fecha}`, 110, H - 128); x.fillText(`Código de verificación: ${r.codigo}`, 110, H - 96);
    x.textAlign = 'right'; x.strokeStyle = '#9fb8c8'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(W - 470, H - 140); x.lineTo(W - 110, H - 140); x.stroke(); x.fillText('Firma del docente', W - 110, H - 112);
    x.textAlign = 'center'; x.fillStyle = agua; x.font = '600 20px "Segoe UI", sans-serif';
    x.fillText('Cartago Viva 360 IA · Creado por Msc. Néstor Fabio Montoya Palacios y asistido por IA', W / 2, H - 70);
    return cv.toDataURL('image/png');
  }

  /* ---------- Impresión ---------- */
  function imprimir(html, horizontal) {
    document.getElementById('ex-print')?.remove();
    const p = document.createElement('div'); p.id = 'ex-print'; p.innerHTML = html; document.body.appendChild(p);
    const st = document.createElement('style'); st.id = 'ex-print-page'; st.textContent = `@page { size: ${horizontal ? 'A4 landscape' : 'A4 portrait'}; margin: ${horizontal ? '8mm' : '14mm'}; }`; document.head.appendChild(st);
    document.body.classList.add('ex-imprimiendo'); tex(p);
    const fin = () => { document.body.classList.remove('ex-imprimiendo'); p.remove(); st.remove(); window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    setTimeout(() => { try { window.print(); } catch { fin(); } }, 350);
  }
  function htmlCuadernillo(ex) {
    const c = ex.meta.config;
    const clave = (it) => {
      switch (it.tipo) {
        case 'mc': case 'graf': return LETRAS[it.correcta];
        case 'vf': return `${it.verdadera ? 'V' : 'F'} · ${LETRAS[it.correcta]}`;
        case 'emp': return it.clave.map((k, a) => `${a + 1}-${LETRAS[k]}`).join(', ');
        case 'ord': return it.inicial.map((p) => p + 1).join(', ') + ' (número de orden de cada paso, de arriba abajo)';
        case 'num': return `${coma(it.valor, it.valor % 1 ? 1 : 0)} ${it.unidad} (±2 %)`;
        default: return '';
      }
    };
    return `<header class="ex-p-cab"><div><b>${esc(ex.meta.titulo)}</b><br>${esc(ex.meta.institucion || '')}</div><div>Nombre: ______________________________ Grado: ______ Fecha: __________</div></header>
      <p class="ex-p-inst">Escala ${coma(c.notaMin, c.decimales)}–${coma(c.notaMax, c.decimales)} · Aprueba con ${coma(c.notaAprobar, c.decimales)} · ${ex.items.length} preguntas${c.tiempo ? ` · ${c.tiempo} min` : ''} · Forma ${ex.meta.semilla.toString(36).toUpperCase()}</p>
      ${ex.items.map((it, i) => `<section class="ex-p-item">${htmlItem(it, i, null, 'papel')}${it.tipo === 'ord' ? '<p class="ex-sub">Escribe el número de orden (1, 2, 3…) junto a cada paso.</p>' : ''}</section>`).join('')}
      <section class="ex-p-hoja"><h2>Hoja de respuestas</h2><p>Nombre: ________________________________ Grado: ______</p>
        <table><tbody>${ex.items.map((it, i) => `<tr><th>${i + 1}</th><td>${['mc', 'graf'].includes(it.tipo) ? 'Ⓐ Ⓑ Ⓒ Ⓓ' : it.tipo === 'vf' ? 'V ◯ F ◯ · Ⓐ Ⓑ Ⓒ Ⓓ' : '______________________'}</td><td>${TIPOS[it.tipo].n}</td></tr>`).join('')}</tbody></table></section>
      <section class="ex-p-clave"><h2>Clave para el docente</h2><p>Forma ${ex.meta.semilla.toString(36).toUpperCase()} · no entregar a los estudiantes.</p>
        <table><thead><tr><th>#</th><th>Clave</th><th>Competencia</th><th>Tema</th></tr></thead><tbody>${ex.items.map((it, i) => `<tr><th>${i + 1}</th><td>${esc(clave(it))}</td><td>${COMP[it.competencia] || ''}</td><td>${esc(nomTema(it.tema))}</td></tr>`).join('')}</tbody></table></section>`;
  }
  function imprimirCuadernillo(ex) { imprimir(htmlCuadernillo(ex)); }

  /* ---------- Vista previa (docente) ---------- */
  function pantallaVista(ex) {
    const cuerpo = poner(`<section class="ex-vista"><div class="ex-acciones"><button type="button" class="ex-b ex-b-sutil" data-a="volver">◀ Configuración</button><button type="button" class="ex-b ex-b-sutil" data-a="otra">🔁 Otra forma</button><button type="button" class="ex-b ex-b-sutil" data-a="imp">🖨️ Imprimir / PDF</button><button type="button" class="ex-b ex-b-oro" data-a="usar">▶ Aplicar esta forma</button></div>
      <p class="ex-nota-ayuda">Vista previa con la clave visible. Forma ${ex.meta.semilla.toString(36).toUpperCase()} · ${ex.items.length} preguntas · ${Object.entries(ex.items.reduce((o, it) => ((o[it.tipo] = (o[it.tipo] || 0) + 1), o), {})).map(([t, n]) => `${TIPOS[t].i} ${n}`).join(' · ')}</p>
      ${ex.items.map((it, i) => `<div class="ex-tarjeta ex-rev-item">${htmlItem(it, i, null, 'ver').replace(/<div class="ex-retro[^"]*"><b>[^<]*<\/b>/, '<div class="ex-retro"><b>💡 Explicación:</b>')}</div>`).join('')}</section>`, 'vista');
    cuerpo.querySelector('[data-a="volver"]').onclick = pantallaConfig;
    cuerpo.querySelector('[data-a="otra"]').onclick = () => pantallaVista(generar({ ...S.cfg, semilla: null }));
    cuerpo.querySelector('[data-a="imp"]').onclick = () => imprimirCuadernillo(ex);
    cuerpo.querySelector('[data-a="usar"]').onclick = () => { S.forma = ex; pantallaDatos(); };
  }

  /* ---------- 7. Registro del docente ---------- */
  function pantallaRegistro() {
    const reg = leer(LS_INT, []);
    const prom = reg.length ? reg.reduce((s, x) => s + x.nota, 0) / reg.length : 0;
    const apr = reg.length ? (100 * reg.filter((x) => x.aprobado).length) / reg.length : 0;
    const porId = {}; reg.forEach((x) => (x.det || []).forEach((d) => { const g = (porId[d.id] ||= { s: 0, n: 0, t: d.t }); g.s += d.f; g.n++; }));
    const dif = Object.entries(porId).filter(([, g]) => g.n >= 1).sort((a, b) => a[1].s / a[1].n - b[1].s / b[1].n)[0];
    const cuerpo = poner(`<section class="ex-registro"><h1>📋 Registro del docente</h1><p class="ex-privado">🔒 Intentos guardados solo en este dispositivo (${reg.length}).</p>
      <div class="ex-kpis"><div><small>Intentos</small><b>${reg.length}</b></div><div><small>Promedio</small><b>${reg.length ? coma(prom, 2) : '—'}</b></div><div><small>Aprobados</small><b>${reg.length ? Math.round(apr) + ' %' : '—'}</b></div>
        <div class="ex-kpi-ancho"><small>Pregunta más difícil</small><b class="ex-dif">${dif ? `${esc(dif[0])} · ${Math.round((100 * dif[1].s) / dif[1].n)} % de acierto` : '—'}</b>${dif ? `<span>${esc(dif[1].t)}</span>` : ''}</div></div>
      <div class="ex-tabla-caja"><table class="ex-tabla"><thead><tr><th>Fecha</th><th>Nombre</th><th>Grado</th><th>Examen</th><th>Nota</th><th>Desempeño</th><th>Código</th></tr></thead>
        <tbody>${reg.slice().reverse().map((x) => `<tr><td>${new Date(x.fecha).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${esc(x.nombre)}</td><td>${esc(x.grado)}</td><td>${esc(x.examen)}</td><td><b>${esc(x.notaTxt || String(x.nota).replace('.', ','))}</b> <small>(${esc(x.escala)})</small></td><td>${esc(x.desempeno)}${x.aprobado ? ' ✅' : ''}</td><td><code>${esc(x.codigo)}</code></td></tr>`).join('') || '<tr><td colspan="7">Aún no hay intentos guardados.</td></tr>'}</tbody></table></div>
      <div class="ex-acciones"><button type="button" class="ex-b ex-b-sutil" data-a="volver">◀ Configuración</button><button type="button" class="ex-b" data-a="csv" ${reg.length ? '' : 'disabled'}>📥 Exportar CSV</button><button type="button" class="ex-b ex-b-peligro" data-a="borrar" ${reg.length ? '' : 'disabled'}>🗑️ Borrar registro</button></div></section>`, 'registro');
    cuerpo.querySelector('[data-a="volver"]').onclick = pantallaConfig;
    cuerpo.querySelector('[data-a="csv"]').onclick = () => exportarCSV(reg);
    cuerpo.querySelector('[data-a="borrar"]').onclick = () => { if (!confirm(`¿Borrar los ${reg.length} intentos guardados en este dispositivo? No se puede deshacer.`)) return; localStorage.removeItem(LS_INT); pantallaRegistro(); aviso('🗑️ Registro borrado'); };
  }
  function csv(reg) {
    const celda = (v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const cab = ['fecha', 'nombre', 'documento', 'grado', 'institucion', 'examen', 'nota', 'escala', 'desempeno', 'aprobado', 'puntos', 'total', 'tiempo_s', 'codigo'];
    return '\uFEFF' + [cab.join(';'), ...reg.map((x) => [x.fecha, x.nombre, x.doc, x.grado, x.institucion, x.examen, x.notaTxt || String(x.nota).replace('.', ','), x.escala, x.desempeno, x.aprobado ? 'sí' : 'no', String(x.puntos).replace('.', ','), x.total, x.segundos, x.codigo].map(celda).join(';'))].join('\r\n');
  }
  function exportarCSV(reg) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv(reg)], { type: 'text/csv;charset=utf-8' }));
    a.download = `examen_icfes_registro_${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    aviso('📥 CSV exportado');
  }

  return { abrir, cerrar, generar, calificar, TIPOS, COMPETENCIAS: COMP, _puras: { puntuar, desempeno, normalizar, hash, numUnidad, leerTabla, serieDeTabla, csv, htmlCuadernillo, redondear } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ExamenICFES;
