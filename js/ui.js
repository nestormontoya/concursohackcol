/* Capa de diseño e interacción (paneles redimensionables, ayuda).
   Cartago Viva 360 IA · equipo de diseño de interfaces.
   - Asas para estirar paneles (ancho) y tarjetas (alto), con mouse, dedo y teclado.
   - Plegado animado, doble clic en la cabecera, pestañas de cajón para restaurar y modo «enfocar mapa» (tecla M).
   - Ventana de ayuda y tutorial: arrastrable, redimensionable, minimizable, Esc para cerrar.
   Solo guarda en localStorage (clave 'cv360.ui') tamaños y la bandera de la ayuda; nunca el estado plegado. */
(() => {
  'use strict';

  /* ---------- Utilidades ---------- */
  const LS = 'cv360.ui';
  const leerEstado = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } };
  const est = leerEstado();
  est.anchos = est.anchos || {};
  est.altos = est.altos || {};
  const guardar = () => { try { localStorage.setItem(LS, JSON.stringify(est)); } catch { /* modo privado */ } };

  const raiz = document.documentElement;
  const body = document.body;
  /* Tres criterios de pantalla (los mismos que usan css/app.css, css/ui.css y css/modos.css):
     · hoja:     celular o tableta en VERTICAL (≤ 900 px de ancho y > 520 px de alto) → panel derecho como hoja inferior.
     · compacto: hoja o celular en HORIZONTAL (≤ 520 px de alto) → sin asas de ancho; paneles fijos.
     · menu:     ≤ 1280 px de ancho o poca altura → los botones de la barra van al menú «⋯». */
  const hoja = matchMedia('(max-width: 900px) and (min-height: 521px)');
  const movil = matchMedia('(max-width: 900px), (max-height: 520px)');
  /* Solo en pantallas angostas (celular) todo va al menú «⋯»; desde 761 px los botones se ven
     y, si no caben, su fila se desplaza de lado (rueda del ratón, arrastre o barra). */
  const conMenu = matchMedia('(max-width: 760px), (max-height: 520px)');
  const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  /** Avisa al mapa y a las gráficas visibles que cambió el espacio disponible. */
  const avisarResize = () => {
    window.dispatchEvent(new Event('resize'));
    setTimeout(() => {
      if (typeof Chart === 'undefined' || !Chart.getChart) return;
      $$('.panel canvas').forEach((c) => { const g = Chart.getChart(c); if (g && c.offsetParent) { try { g.resize(); } catch { /* en reconstrucción */ } } });
    }, 40);
  };
  const toast = (m, ms) => { try { if (typeof App !== 'undefined' && App.toast) App.toast(m, ms); } catch { /* sin App */ } };
  const app = () => (typeof App !== 'undefined' ? App : null);

  function crear(tag, attrs = {}, html = '') {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    if (html) el.innerHTML = html;
    return el;
  }

  /** Arrastre genérico con pointer events (mouse, dedo, lápiz). */
  function arrastrable(el, { inicio, mover, fin, cursor = 'grabbing' }) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('button, input, select, textarea, a') && e.target !== el) return;
      e.preventDefault();
      const x0 = e.clientX, y0 = e.clientY;
      const s = inicio ? inicio(e) : {};
      if (s === false) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
      body.classList.add('ui-arrastrando');
      body.style.setProperty('--ui-cursor', cursor);
      el.classList.add('activa');
      const alMover = (ev) => mover(ev.clientX - x0, ev.clientY - y0, s, ev);
      const alSoltar = (ev) => {
        el.removeEventListener('pointermove', alMover);
        el.removeEventListener('pointerup', alSoltar);
        el.removeEventListener('pointercancel', alSoltar);
        body.classList.remove('ui-arrastrando');
        el.classList.remove('activa');
        if (fin) fin(s, ev);
      };
      el.addEventListener('pointermove', alMover);
      el.addEventListener('pointerup', alSoltar);
      el.addEventListener('pointercancel', alSoltar);
    });
  }

  /* =====================================================================
     1. ANCHO DE LOS PANELES (escritorio) Y ALTO DE LA HOJA (celular)
     ===================================================================== */
  // Tableta horizontal y portátiles pequeños (≤ 1280 px): paneles más angostos para que el mapa respire.
  const ANCHO_DEF = innerWidth <= 1280 ? { izq: 236, der: 340 } : { izq: 262, der: 400 };
  const ANCHO_MIN = 220;
  const pIzq = () => document.getElementById('panelCapas');
  const pDer = () => document.getElementById('panelDer');

  const anchoDe = (lado) => est.anchos[lado] || ANCHO_DEF[lado];
  function maxAncho(lado) {
    const otro = lado === 'izq' ? anchoDe('der') : anchoDe('izq');
    return Math.max(ANCHO_MIN, Math.min(Math.round(innerWidth * 0.6), innerWidth - otro - 160));
  }
  function fijarAncho(lado, w, persistir = true) {
    w = Math.round(limitar(w, ANCHO_MIN, maxAncho(lado)));
    raiz.style.setProperty(`--ui-${lado}`, `${w}px`);
    if (persistir) est.anchos[lado] = w;
    const asa = $(`.ui-asa-x.${lado}`);
    if (asa) { asa.setAttribute('aria-valuenow', w); asa.setAttribute('aria-valuemax', maxAncho(lado)); }
    return w;
  }
  function aplicarAnchos() {
    // Solo ajusta a la ventana actual; el tamaño elegido por el usuario se conserva.
    ['izq', 'der'].forEach((l) => fijarAncho(l, anchoDe(l), false));
  }

  function asaAncho(panel, lado) {
    if (!panel || panel.querySelector(':scope > .ui-asa-x')) return;
    const asa = crear('div', {
      class: `ui-asa-x ${lado}`,
      role: 'separator',
      tabindex: '0',
      'aria-orientation': 'vertical',
      'aria-valuemin': ANCHO_MIN,
      'aria-label': `Ancho del panel ${lado === 'izq' ? 'de capas' : 'derecho'}. Flechas para ajustar, Inicio para restaurar`,
      title: 'Arrastra para estirar o encoger · doble clic: tamaño original',
    }, '<span class="ui-agarre" aria-hidden="true"><i></i><i></i><i></i></span>');
    panel.appendChild(asa);
    arrastrable(asa, {
      cursor: 'ew-resize',
      inicio: () => (movil.matches || panel.classList.contains('plegado') ? false : { w: panel.getBoundingClientRect().width }),
      mover: (dx, dy, s) => fijarAncho(lado, s.w + (lado === 'izq' ? dx : -dx)),
      fin: () => { guardar(); avisarResize(); },
    });
    asa.addEventListener('dblclick', () => { delete est.anchos[lado]; fijarAncho(lado, ANCHO_DEF[lado], false); guardar(); avisarResize(); });
    asa.addEventListener('keydown', (e) => {
      const paso = e.shiftKey ? 48 : 16;
      const signo = lado === 'izq' ? 1 : -1;
      let w = null;
      if (e.key === 'ArrowRight') w = anchoDe(lado) + paso * signo;
      else if (e.key === 'ArrowLeft') w = anchoDe(lado) - paso * signo;
      else if (e.key === 'Home') { delete est.anchos[lado]; fijarAncho(lado, ANCHO_DEF[lado], false); guardar(); avisarResize(); e.preventDefault(); return; }
      if (w === null) return;
      e.preventDefault();
      fijarAncho(lado, w);
      guardar();
      clearTimeout(asa._t); asa._t = setTimeout(avisarResize, 150);
    });
  }

  /* Hoja inferior (celular): asa superior del panel derecho */
  const HOJA_MIN = 130;
  function fijarHoja(h, persistir = true) {
    h = Math.round(limitar(h, HOJA_MIN, innerHeight - 150));
    raiz.style.setProperty('--ui-hoja', `${h}px`);
    if (persistir) est.hoja = h;
    return h;
  }
  function asaHoja(panel) {
    if (!panel || panel.querySelector(':scope > .ui-asa-hoja')) return;
    const asa = crear('div', {
      class: 'ui-asa-hoja',
      role: 'separator',
      tabindex: '0',
      'aria-orientation': 'horizontal',
      'aria-label': 'Altura del panel. Arrastra hacia arriba o hacia abajo',
      title: 'Arrastra para subir o bajar el panel',
    }, '<span aria-hidden="true"></span>');
    panel.prepend(asa);
    arrastrable(asa, {
      cursor: 'ns-resize',
      inicio: () => {
        if (!hoja.matches) return false;
        const plegado = panel.classList.contains('plegado');
        return { h: panel.getBoundingClientRect().height, plegado, plegadoAlInicio: plegado };
      },
      mover: (dx, dy, s) => {
        const h = s.h - dy;
        if (s.plegado && h > 90) { panel.classList.remove('plegado'); s.plegado = false; }
        if (!s.plegado) fijarHoja(Math.max(h, HOJA_MIN));
        s.ultimo = h;
      },
      fin: (s) => {
        // Imán: cerca del tope, la hoja sube a pantalla completa (bajo la cabecera).
        const tope = innerHeight - 150;
        if (s.ultimo !== undefined && s.ultimo > tope - 60 && !panel.classList.contains('plegado')) fijarHoja(tope);
        if (s.ultimo !== undefined && s.ultimo < 100 && !panel.classList.contains('plegado')) {
          panel.classList.add('plegado');
          // Al restaurar, la hoja vuelve a la altura que tenía antes de arrastrarla.
          est.hoja = Math.round(!s.plegadoAlInicio && s.h > 200 ? s.h : innerHeight * 0.52);
          fijarHoja(est.hoja, false);
        }
        guardar();
        avisarResize();
      },
    });
    asa.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      panel.classList.remove('plegado');
      fijarHoja(panel.getBoundingClientRect().height + (e.key === 'ArrowUp' ? 40 : -40));
      guardar();
      avisarResize();
    });
  }

  /* =====================================================================
     2. ALTO DE TARJETAS Y FICHA (asa inferior, en el hueco entre tarjetas)
     ===================================================================== */
  const ALTO_MIN = 90;
  const graficasDe = (t) => (typeof Chart !== 'undefined' && Chart.getChart ? $$('canvas', t).map((c) => Chart.getChart(c)).filter(Boolean) : []);

  /** Con alto propio, las gráficas llenan el espacio libre; sin él, vuelven a su proporción. */
  function ajustarGraficas(t) {
    const libre = t.classList.contains('ui-alto');
    graficasDe(t).forEach((g) => {
      try {
        if (g.options.maintainAspectRatio === !libre) return;
        g.options.maintainAspectRatio = !libre;
        g.resize();
      } catch { /* gráfica en reconstrucción */ }
    });
  }
  if (typeof Chart !== 'undefined' && Chart.register) {
    try {
      Chart.register({
        id: 'uiAltoLibre',
        beforeInit(g) { if (g.canvas && g.canvas.closest('.tarjeta.ui-alto')) g.options.maintainAspectRatio = false; },
      });
    } catch { /* versión sin plugins */ }
  }

  /** Envuelve cada lienzo para que Chart.js mida un contenedor propio (antes de crear las gráficas). */
  function envolverLienzos() {
    $$('.panel .tarjeta canvas').forEach((c) => {
      if (c.parentElement.classList.contains('ui-lienzo')) return;
      if (typeof Chart !== 'undefined' && Chart.getChart && Chart.getChart(c)) return;
      const w = crear('div', { class: 'ui-lienzo' });
      c.before(w);
      w.appendChild(c);
    });
  }

  function claveTarjeta(t) {
    if (t.id) return `#${t.id}`;
    const v = t.closest('.vista, .panel');
    if (!v) return null;
    return `${v.id || 'panel'}:${$$('.tarjeta', v).indexOf(t)}`;
  }
  function fijarAlto(t, h) {
    t.style.height = `${Math.round(h)}px`;
    t.classList.add('ui-alto');
    ajustarGraficas(t);
  }
  function soltarAlto(t) {
    t.style.removeProperty('height');
    t.classList.remove('ui-alto');
    ajustarGraficas(t);
  }

  function asaAlto(t) {
    const sig = t.nextElementSibling;
    if (sig && sig.classList.contains('ui-asa-y')) return;
    const asa = crear('div', {
      class: 'ui-asa-y',
      role: 'separator',
      tabindex: '0',
      'aria-orientation': 'horizontal',
      'aria-label': 'Alto de la tarjeta. Flechas arriba y abajo para ajustar, Inicio para restaurar',
      title: 'Arrastra para estirar o encoger la tarjeta · doble clic: tamaño original',
    }, '<span aria-hidden="true"></span>');
    t.after(asa);
    const k = claveTarjeta(t);
    if (k && est.altos[k] && !t.style.height) fijarAlto(t, est.altos[k]);
    const restaurar = () => { soltarAlto(t); if (k) delete est.altos[k]; guardar(); avisarResize(); };
    arrastrable(asa, {
      cursor: 'ns-resize',
      inicio: () => ({ h: t.getBoundingClientRect().height }),
      mover: (dx, dy, s) => fijarAlto(t, limitar(s.h + dy, ALTO_MIN, 2400)),
      fin: () => { if (k) est.altos[k] = Math.round(t.getBoundingClientRect().height); guardar(); avisarResize(); },
    });
    asa.addEventListener('dblclick', restaurar);
    asa.addEventListener('keydown', (e) => {
      if (e.key === 'Home') { e.preventDefault(); restaurar(); return; }
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      fijarAlto(t, limitar(t.getBoundingClientRect().height + (e.key === 'ArrowDown' ? 30 : -30), ALTO_MIN, 2400));
      if (k) est.altos[k] = Math.round(t.getBoundingClientRect().height);
      guardar();
    });
  }

  let pendienteEquipar = false;
  function equipar() {
    pendienteEquipar = false;
    envolverLienzos();
    $$('.panel .tarjeta, #ficha').forEach(asaAlto);
  }
  const equiparLuego = () => { if (!pendienteEquipar) { pendienteEquipar = true; requestAnimationFrame(equipar); } };

  /* =====================================================================
     3. PLEGAR / RESTAURAR (animado), DOBLE CLIC, CAJONES Y MODO ENFOQUE
     ===================================================================== */
  const altoCache = new WeakMap();
  const animando = new Map();
  const ultimoPlegado = new WeakMap();
  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver((ents) => ents.forEach((en) => { if (!animando.has(en.target)) altoCache.set(en.target, en.target.getBoundingClientRect().height); }))
    : null;

  function animarPlegado(p) {
    if (sinMovimiento.matches || body.classList.contains('ui-enfoque') || body.classList.contains('ui-arrastrando')) return;
    const previa = animando.get(p);
    const desde = previa ? p.getBoundingClientRect().height : altoCache.get(p);
    if (previa) previa.cancel();
    const hasta = p.getBoundingClientRect().height;
    if (!desde || Math.abs(desde - hasta) < 4 || !p.animate) return;
    p.classList.add('ui-animando');
    const a = p.animate([{ height: `${desde}px` }, { height: `${hasta}px` }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
    animando.set(p, a);
    const terminar = () => {
      if (animando.get(p) !== a) return;
      animando.delete(p);
      p.classList.remove('ui-animando');
      altoCache.set(p, p.getBoundingClientRect().height);
    };
    a.onfinish = terminar;
    a.oncancel = terminar;
  }

  function sincronizarPanel(p) {
    const plegado = p.classList.contains('plegado');
    const lado = p.classList.contains('izq') ? 'izq' : 'der';
    body.classList.toggle(`ui-${lado}-plegado`, plegado);
    $$('.plegar', p).forEach((b) => {
      b.textContent = plegado ? '+' : '−';
      b.setAttribute('aria-label', plegado ? 'Restaurar panel' : 'Plegar panel');
      b.setAttribute('aria-expanded', String(!plegado));
      b.title = plegado ? 'Restaurar panel (doble clic en la cabecera)' : 'Plegar panel (doble clic en la cabecera)';
    });
    const cajon = $(`.ui-cajon.${lado}`);
    if (cajon) cajon.setAttribute('aria-hidden', String(!(plegado || body.classList.contains('ui-enfoque'))));
  }

  const obsPlegado = new MutationObserver((muts) => {
    const vistos = new Set(muts.map((m) => m.target));
    vistos.forEach((p) => {
      const ahora = p.classList.contains('plegado');
      if (ultimoPlegado.get(p) === ahora) return;
      ultimoPlegado.set(p, ahora);
      animarPlegado(p);
      sincronizarPanel(p);
      clearTimeout(p._uiT);
      p._uiT = setTimeout(avisarResize, 360);
    });
  });

  function vigilarPanel(p) {
    if (!p || p._uiVigilado) return;
    p._uiVigilado = true;
    ultimoPlegado.set(p, p.classList.contains('plegado'));
    obsPlegado.observe(p, { attributes: true, attributeFilter: ['class'] });
    if (ro) ro.observe(p);
    altoCache.set(p, p.getBoundingClientRect().height);
    sincronizarPanel(p);

    // Doble clic en la cabecera (no en sus botones) para plegar o restaurar.
    const cab = p.querySelector('.panel-cab, .pestanas');
    if (cab) {
      cab.classList.add('ui-cab');
      cab.title = 'Doble clic para plegar o restaurar';
      cab.addEventListener('dblclick', (e) => {
        if (e.target.closest('button, input, select, a')) return;
        p.classList.toggle('plegado');
        window.getSelection?.().removeAllRanges();
      });
    }
  }

  function alternarPanel(p, abrir) {
    if (!p) return;
    if (body.classList.contains('ui-enfoque')) enfoque(false);
    p.classList.toggle('plegado', !abrir);
  }

  function cajones() {
    [['izq', '🗂️', 'Capas', pIzq], ['der', '✨', 'Panel', pDer]].forEach(([lado, ico, txt, panel]) => {
      if ($(`.ui-cajon.${lado}`)) return;
      const b = crear('button', {
        class: `ui-cajon ${lado}`,
        type: 'button',
        'aria-hidden': 'true',
        title: `Restaurar el panel ${lado === 'izq' ? 'de capas' : 'de VIVA IA, Observatorio, Lab y Avisos'}`,
        onclick: () => alternarPanel(panel(), true),
      }, `<span class="ui-cajon-ico" aria-hidden="true">${ico}</span><span class="ui-cajon-txt">${txt}</span>`);
      body.appendChild(b);
    });
  }

  /* Modo «enfocar mapa» */
  let btnEnfoque;
  function enfoque(on = !body.classList.contains('ui-enfoque')) {
    body.classList.toggle('ui-enfoque', on);
    if (btnEnfoque) {
      btnEnfoque.innerHTML = on
        ? '<span aria-hidden="true">↩</span> Mostrar paneles <kbd>M</kbd>'
        : '<span aria-hidden="true">⛶</span> Enfocar mapa <kbd>M</kbd>';
      btnEnfoque.setAttribute('aria-pressed', String(on));
    }
    [pIzq(), pDer()].forEach((p) => p && sincronizarPanel(p));
    if (on) toast('Modo mapa: pulsa M o «Mostrar paneles» para volver.', 2600);
    setTimeout(avisarResize, 380);
  }

  /* Dock inferior: botón de enfoque + pastilla de ayuda minimizada */
  let dock;
  function crearDock() {
    dock = crear('div', { class: 'ui-dock', role: 'toolbar', 'aria-label': 'Vista del mapa' });
    btnEnfoque = crear('button', { class: 'ui-chip', type: 'button', 'aria-pressed': 'false', title: 'Ocultar o mostrar todos los paneles (tecla M)', onclick: () => enfoque() });
    dock.appendChild(btnEnfoque);
    body.appendChild(dock);
    enfoque(false);
  }

  /* =====================================================================
     4. AYUDA Y TUTORIAL
     ===================================================================== */
  const P = 'uiH'; // prefijo de ids SVG (el logo ya usa id="lg")
  const DEFS = `<defs>
    <linearGradient id="${P}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2dd4bf"/><stop offset="1" stop-color="#a78bfa"/></linearGradient>
    <linearGradient id="${P}cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#132a3a"/><stop offset="1" stop-color="#0b1620"/></linearGradient>
    <radialGradient id="${P}brillo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#2dd4bf" stop-opacity=".35"/><stop offset="1" stop-color="#2dd4bf" stop-opacity="0"/></radialGradient>
  </defs>`;
  const svg = (contenido) => `<svg viewBox="0 0 240 140" role="img" aria-hidden="true" focusable="false">${contenido}</svg>`;
  const fondo = `<rect width="240" height="140" rx="14" fill="url(#${P}cielo)"/>`;

  const ILUS = [
    // 1. Bienvenida: territorio + conocer, aprender, prevenir
    svg(`${fondo}
      <circle cx="120" cy="50" r="48" fill="url(#${P}brillo)"/>
      <circle cx="170" cy="24" r="8" fill="#fbbf24"/>
      <path d="M58 76 L90 40 L108 58 L128 30 L166 76 Z" fill="url(#${P}g)" opacity=".9"/>
      <path d="M40 82 Q65 74 90 82 T140 82 T200 82" fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
      <g font-family="Inter, sans-serif" font-size="9" font-weight="700" text-anchor="middle" fill="#e2e8f0">
        <g transform="translate(56 106)"><circle r="11" fill="#0f2a30" stroke="#2dd4bf" stroke-width="1.5"/><path d="M-6 0 Q0 -6 6 0 Q0 6 -6 0Z" fill="none" stroke="#2dd4bf" stroke-width="1.6"/><circle r="1.8" fill="#2dd4bf"/><text y="25">Conocer</text></g>
        <g transform="translate(120 106)"><circle r="11" fill="#211a3a" stroke="#a78bfa" stroke-width="1.5"/><path d="M-6 -4 L0 -2 L6 -4 L6 4 L0 6 L-6 4Z M0 -2 V6" fill="none" stroke="#a78bfa" stroke-width="1.6" stroke-linejoin="round"/><text y="25">Aprender</text></g>
        <g transform="translate(184 106)"><circle r="11" fill="#2a2412" stroke="#fbbf24" stroke-width="1.5"/><path d="M0 -6 L6 -3 L6 1 Q6 5 0 7 Q-6 5 -6 1 L-6 -3Z" fill="none" stroke="#fbbf24" stroke-width="1.6"/><text y="25">Prevenir</text></g>
      </g>`),
    // 2. El mapa: plano inclinado, relieve, giro y capas
    svg(`${fondo}
      <path d="M30 112 L74 50 L206 50 L214 112 Z" fill="#12313d" stroke="#2dd4bf" stroke-opacity=".5"/>
      <g stroke="#2dd4bf" stroke-opacity=".18"><path d="M52 81 L210 81"/><path d="M63 66 L208 66"/><path d="M41 97 L212 97"/><path d="M96 50 L86 112"/><path d="M140 50 L140 112"/><path d="M184 50 L194 112"/></g>
      <path d="M70 100 L100 64 L118 84 L140 58 L176 100 Z" fill="url(#${P}g)" opacity=".85"/>
      <path d="M60 106 Q100 96 130 106 T204 104" fill="none" stroke="#38bdf8" stroke-width="2.5"/>
      <g transform="translate(196 30)" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"><path d="M-14 4 A14 14 0 1 1 6 12"/><path d="M6 12 L10 5 M6 12 L-1 10"/></g>
      <g transform="translate(22 22)"><rect x="0" y="12" width="34" height="9" rx="3" fill="#a78bfa" opacity=".5"/><rect x="0" y="6" width="34" height="9" rx="3" fill="#a78bfa" opacity=".75"/><rect x="0" y="0" width="34" height="9" rx="3" fill="#c4b5fd"/></g>
      <g transform="translate(118 26)"><path d="M0 0 L0 22 L6 17 L10 26 L14 24 L10 15 L18 15 Z" fill="#fff" stroke="#0b1620" stroke-width="1.2"/></g>
      <text x="64" y="32" font-family="Inter, sans-serif" font-size="8.5" fill="#cbd5e1">capas</text>
      <text x="176" y="30" text-anchor="end" font-family="Inter, sans-serif" font-size="8.5" fill="#fcd34d">girar</text>`),
    // 3. Sismos: color = profundidad, tamaño = magnitud, línea de tiempo, columnas
    svg(`${fondo}
      <g opacity=".95">
        <circle cx="52" cy="52" r="22" fill="#ef4444" fill-opacity=".35" stroke="#ef4444" stroke-width="2"/>
        <circle cx="102" cy="40" r="13" fill="#f59e0b" fill-opacity=".35" stroke="#f59e0b" stroke-width="2"/>
        <circle cx="136" cy="66" r="9" fill="#a3e635" fill-opacity=".35" stroke="#a3e635" stroke-width="2"/>
        <circle cx="88" cy="80" r="6" fill="#38bdf8" fill-opacity=".35" stroke="#38bdf8" stroke-width="2"/>
      </g>
      <g transform="translate(168 92)">
        <rect x="0" y="-48" width="9" height="48" rx="2" fill="#ef4444"/><rect x="13" y="-26" width="9" height="26" rx="2" fill="#f59e0b"/><rect x="26" y="-14" width="9" height="14" rx="2" fill="#a3e635"/><rect x="39" y="-8" width="9" height="8" rx="2" fill="#38bdf8"/>
        <text x="24" y="12" text-anchor="middle" font-family="Inter, sans-serif" font-size="8" fill="#cbd5e1">energía 3D</text>
      </g>
      <g transform="translate(26 116)" font-family="Inter, sans-serif" font-size="8" fill="#cbd5e1">
        <rect x="0" y="0" width="128" height="5" rx="2.5" fill="#1e3a46"/><rect x="0" y="0" width="86" height="5" rx="2.5" fill="url(#${P}g)"/><circle cx="86" cy="2.5" r="6" fill="#fff"/>
        <text x="0" y="17">1970</text><text x="128" y="17" text-anchor="end">hoy</text>
        <path d="M60 -10 l7 4 l-7 4z" fill="#2dd4bf"/>
      </g>
      <text x="20" y="22" font-family="Inter, sans-serif" font-size="8.5" fill="#cbd5e1">tamaño = magnitud · color = profundidad</text>`),
    // 4. Observatorio: ONI, clima, caudal y etiquetas
    svg(`${fondo}
      <g transform="translate(18 18)">
        <rect width="124" height="70" rx="8" fill="#0f2230" stroke="#1f3b4b"/>
        <path d="M8 35 L116 35" stroke="#94a3b8" stroke-opacity=".4" stroke-dasharray="3 3"/>
        <path d="M8 35 C20 10 30 12 40 35 C50 58 62 56 72 35 C80 20 92 14 104 22 L116 30" fill="none" stroke="url(#${P}g)" stroke-width="2.6"/>
        <path d="M8 35 C20 10 30 12 40 35 Z" fill="#ef4444" opacity=".35"/><path d="M40 35 C50 58 62 56 72 35 Z" fill="#38bdf8" opacity=".35"/>
        <text x="8" y="64" font-family="Inter, sans-serif" font-size="8" fill="#cbd5e1">ONI · El Niño / La Niña</text>
      </g>
      <g transform="translate(176 40)"><circle cx="-6" cy="-8" r="10" fill="#fbbf24"/><path d="M-14 8 a10 10 0 0 1 8 -14 a12 12 0 0 1 22 4 a8 8 0 0 1 2 16 h-28 a8 8 0 0 1 -4 -6z" fill="#e2e8f0"/><g stroke="#38bdf8" stroke-width="2" stroke-linecap="round"><path d="M-6 16 l-3 7"/><path d="M4 16 l-3 7"/><path d="M14 16 l-3 7"/></g></g>
      <path d="M156 84 Q170 76 184 84 T212 84" fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
      <path d="M156 92 Q170 84 184 92 T212 92" fill="none" stroke="#38bdf8" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/>
      <g font-family="Inter, sans-serif" font-size="7.5" font-weight="700">
        <rect x="18" y="106" width="46" height="14" rx="7" fill="#2dd4bf" fill-opacity=".18"/><text x="41" y="116" text-anchor="middle" fill="#5eead4">OBSERVADO</text>
        <rect x="68" y="106" width="50" height="14" rx="7" fill="#fbbf24" fill-opacity=".18"/><text x="93" y="116" text-anchor="middle" fill="#fcd34d">PRONÓSTICO</text>
        <rect x="122" y="106" width="38" height="14" rx="7" fill="#38bdf8" fill-opacity=".18"/><text x="141" y="116" text-anchor="middle" fill="#7dd3fc">MODELO</text>
        <rect x="164" y="106" width="58" height="14" rx="7" fill="#a78bfa" fill-opacity=".2"/><text x="193" y="116" text-anchor="middle" fill="#c4b5fd">SIMULACIÓN</text>
      </g>`),
    // 5. Laboratorio: fórmula de energía y ondas P y S
    svg(`${fondo}
      <rect x="18" y="14" width="204" height="30" rx="8" fill="#0f2230" stroke="#1f3b4b"/>
      <text x="120" y="34" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" fill="#5eead4">log₁₀(E/J) ≈ 1,5·M + 4,8</text>
      <g transform="translate(18 62)" font-family="Inter, sans-serif" font-size="8.5" font-weight="700">
        <text x="0" y="12" fill="#2dd4bf">P</text>
        <g stroke="#2dd4bf" stroke-width="2">${Array.from({ length: 16 }, (_, i) => `<path d="M${16 + i * 9 + (i % 4 < 2 ? 0 : 2)} 2 V18"/>`).join('')}</g>
        <text x="0" y="50" fill="#a78bfa">S</text>
        <path d="M14 46 q11 -14 22 0 t22 0 t22 0 t22 0 t22 0 t22 0 t22 0 t22 0" fill="none" stroke="#a78bfa" stroke-width="2.4"/>
        <text x="204" y="12" text-anchor="end" fill="#cbd5e1" font-weight="500">6,0 km/s</text>
        <text x="204" y="66" text-anchor="end" fill="#cbd5e1" font-weight="500">3,5 km/s</text>
      </g>`),
    // 6. Evacuar: calles, río con franja simulada, caminante y punto seguro
    svg(`${fondo}
      <path d="M150 0 C140 40 176 70 162 104 C154 122 168 132 172 140 L240 140 L240 0Z" fill="#38bdf8" opacity=".14"/>
      <path d="M190 0 C180 40 214 70 200 104 C194 120 204 132 208 140" fill="none" stroke="#38bdf8" stroke-width="7" stroke-linecap="round" opacity=".85"/>
      <g stroke="#94a3b8" stroke-opacity=".28" stroke-width="7" stroke-linecap="round"><path d="M14 40 H150"/><path d="M14 80 H160"/><path d="M14 118 H150"/><path d="M40 12 V132"/><path d="M90 12 V132"/><path d="M134 12 V132"/></g>
      <path d="M134 96 V80 H90 V40 H52" fill="none" stroke="url(#${P}g)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="8 6"/>
      <g transform="translate(134 100)"><circle r="9" fill="#ef4444"/><circle r="3.5" fill="#fff"/></g>
      <g transform="translate(40 40)"><rect x="-22" y="-18" width="34" height="30" rx="8" fill="#22c55e" fill-opacity=".25" stroke="#22c55e" stroke-width="2"/><path d="M-5 -10 l7 7 l-7 7 l-7 -7z" fill="#4ade80"/></g>
      <g transform="translate(96 66)" fill="#fbbf24"><circle cy="-11" r="4"/><path d="M-2 -6 h5 l3 9 l-3 1 l-2 -5 l-1 6 l4 9 l-3 1 l-4 -8 l-3 8 l-3 -1 l3 -10 z"/></g>
      <text x="14" y="134" font-family="Inter, sans-serif" font-size="8" fill="#cbd5e1">ruta a pie → espacio abierto</text>
      <text x="226" y="20" text-anchor="end" font-family="Inter, sans-serif" font-size="8" fill="#7dd3fc">río</text>`),
    // 7. VIVA IA: chat, clave y mapa que se mueve
    svg(`${fondo}
      <rect x="20" y="18" width="110" height="34" rx="12" fill="url(#${P}g)" opacity=".85"/>
      <text x="30" y="39" font-family="Inter, sans-serif" font-size="9" font-weight="600" fill="#fff">¿Sismos fuertes cerca?</text>
      <rect x="40" y="60" width="124" height="40" rx="12" fill="#152634" stroke="#1f3b4b"/>
      <g font-family="Inter, sans-serif" font-size="7.5" fill="#99f6e4"><rect x="48" y="68" width="48" height="12" rx="6" fill="#2dd4bf" fill-opacity=".15" stroke="#2dd4bf" stroke-opacity=".4"/><text x="54" y="77">✈ volar</text><rect x="100" y="68" width="56" height="12" rx="6" fill="#2dd4bf" fill-opacity=".15" stroke="#2dd4bf" stroke-opacity=".4"/><text x="106" y="77">◉ filtrar</text></g>
      <rect x="48" y="86" width="96" height="5" rx="2.5" fill="#334155"/>
      <g transform="translate(190 40)"><circle r="20" fill="#0f2230" stroke="#fbbf24" stroke-width="2"/><circle cx="-6" cy="-2" r="6" fill="none" stroke="#fbbf24" stroke-width="2.4"/><path d="M0 -2 H12 M8 -2 V4 M12 -2 V3" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"/></g>
      <g transform="translate(196 100)"><path d="M0 -18 C10 -18 14 -10 14 -5 C14 4 0 16 0 16 C0 16 -14 4 -14 -5 C-14 -10 -10 -18 0 -18Z" fill="#ef4444"/><circle cy="-5" r="5" fill="#fff"/></g>
      <path d="M168 86 Q176 70 186 74" fill="none" stroke="#cbd5e1" stroke-dasharray="3 3"/>
      <text x="20" y="124" font-family="Inter, sans-serif" font-size="8.5" fill="#cbd5e1">la clave queda solo en tu navegador</text>`),
    // 8. Avisos: celular con WhatsApp, correo y candado
    svg(`${fondo}
      <rect x="40" y="14" width="66" height="114" rx="12" fill="#0f2230" stroke="#2dd4bf" stroke-width="2"/>
      <rect x="62" y="20" width="22" height="4" rx="2" fill="#1f3b4b"/>
      <rect x="48" y="34" width="50" height="22" rx="7" fill="#22c55e" fill-opacity=".85"/>
      <rect x="53" y="40" width="34" height="3.5" rx="1.75" fill="#fff"/><rect x="53" y="47" width="24" height="3.5" rx="1.75" fill="#fff" opacity=".8"/>
      <rect x="48" y="62" width="44" height="16" rx="7" fill="#1e293b"/><rect x="53" y="68" width="30" height="3.5" rx="1.75" fill="#94a3b8"/>
      <rect x="48" y="84" width="50" height="22" rx="7" fill="#22c55e" fill-opacity=".85"/><rect x="53" y="90" width="38" height="3.5" rx="1.75" fill="#fff"/><rect x="53" y="97" width="18" height="3.5" rx="1.75" fill="#fff" opacity=".8"/>
      <g transform="translate(128 34)"><rect width="62" height="40" rx="6" fill="#152634" stroke="#a78bfa" stroke-width="2"/><path d="M3 4 L31 24 L59 4" fill="none" stroke="#a78bfa" stroke-width="2"/></g>
      <g transform="translate(160 104)"><rect x="-14" y="-6" width="28" height="22" rx="5" fill="#fbbf24"/><path d="M-8 -6 V-12 a8 8 0 0 1 16 0 V-6" fill="none" stroke="#fbbf24" stroke-width="3"/><circle cy="4" r="3" fill="#0b1620"/></g>
      <text x="184" y="126" font-family="Inter, sans-serif" font-size="8" fill="#cbd5e1" text-anchor="middle">Ley 1581</text>`),
    // 9. Seguridad: escudo, 123 y «agáchate, cúbrete, agárrate»
    svg(`${fondo}
      <path d="M80 18 L120 30 L120 64 Q120 98 80 114 Q40 98 40 64 L40 30 Z" fill="url(#${P}g)" opacity=".9"/>
      <path d="M62 66 L76 80 L100 52" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      <g transform="translate(176 54)"><circle r="34" fill="#ef4444" fill-opacity=".18" stroke="#ef4444" stroke-width="2.5"/>
        <text y="9" text-anchor="middle" font-family="Inter, sans-serif" font-size="26" font-weight="800" fill="#fff">123</text></g>
      <text x="120" y="130" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" fill="#cbd5e1">Material educativo · no es alerta oficial</text>`),
  ];

  const etq = (c, t) => `<span class="etq ${c}">${t}</span>`;
  const PASOS = [
    {
      t: 'Bienvenida', h: '¡Bienvenido a Cartago Viva 360 IA!',
      c: `<p>Un <b>atlas vivo</b> de Cartago y el norte del Valle del Cauca con <b>datos reales</b> de sismos, clima, El Niño y ríos, laboratorios y una IA que maneja el mapa.</p>
        <ul class="ui-trio"><li><b>🔎 Conocer</b> tu territorio: comunas, barrios, colegios y amenazas.</li><li><b>🎓 Aprender</b> ciencia con datos de verdad y simulaciones.</li><li><b>🛡️ Prevenir</b> riesgos y preparar a tu familia y a tu colegio.</li></ul>
        <p>Arriba eliges el modo: <b>🏘️ Ciudadano</b>, <b>🎓 Educativo</b>, <b>🔬 Científico</b> o <b>📋 Docente</b>; VIVA IA adapta sus respuestas. El botón <b>▶ Recorrido</b> te da un paseo guiado.</p>
        <p class="ui-atajos"><kbd>M</kbd> enfocar mapa · <kbd>?</kbd> esta ayuda · <kbd>Esc</kbd> cerrar</p>`,
      ir: { sel: '.modos' },
    },
    {
      t: 'El mapa', h: 'Muévete por el mapa en 3D',
      c: `<ul><li><b>Desplazar:</b> arrastra con el mouse o un dedo.</li><li><b>Acercar:</b> rueda del mouse, doble clic o pellizco con dos dedos.</li><li><b>Girar e inclinar:</b> arrastra con <b>clic derecho</b> (o <kbd>Ctrl</kbd> + arrastrar). En el celular, gira con <b>dos dedos</b> y desliza dos dedos hacia arriba o abajo para inclinar.</li><li>La <b>brújula</b> de abajo a la derecha vuelve el mapa al norte.</li></ul>
        <p>En el panel <b>Capas</b> enciendes municipios, comunas, barrios, colegios o reservas; eliges el mapa base (<b>Satélite</b>, <b>Oscuro</b> o <b>Calles</b>) y activas el <b>Relieve 3D</b>. Haz clic en una comuna, un municipio o un colegio para ver su ficha.</p>
        <p class="ui-tip">💡 Estira los paneles desde su borde y las tarjetas desde la raya de abajo. Doble clic en la cabecera de un panel lo pliega.</p>`,
      ir: { sel: '#baseMapa', panel: 'izq' },
    },
    {
      t: 'Sismos', h: 'Sismos reales desde 1970',
      c: `<p>Cada círculo es un epicentro del catálogo del <b>USGS</b> (M ≥ 4, a menos de 200 km).</p>
        <ul class="ui-leyenda"><li><i style="background:#ef4444"></i>0–35 km: superficial</li><li><i style="background:#f59e0b"></i>35–70 km</li><li><i style="background:#a3e635"></i>70–150 km</li><li><i style="background:#38bdf8"></i>más de 150 km</li></ul>
        <ul><li>El <b>color</b> indica la profundidad y el <b>tamaño</b>, la magnitud.</li><li><b>Filtro de sismos:</b> magnitud mínima y «hasta el año».</li><li><b>▶ Reproducir 1970 → hoy</b> muestra cómo aparecieron año a año.</li><li><b>Columnas de energía 3D:</b> la altura crece con la energía liberada.</li><li>Haz clic en un epicentro para abrir su <b>ficha</b>: fecha, profundidad, distancia a Cartago y energía.</li></ul>`,
      ir: { sel: '#filtrosSismos', panel: 'izq' },
    },
    {
      t: 'Observatorio', h: 'Observatorio (pestaña 📈 Datos)',
      c: `<p>En la pestaña <b>📈 Datos</b> del panel derecho:</p>
        <ul><li><b>El Niño / La Niña:</b> índice ONI de la <b>NOAA</b>. Si pasa de +0,5 °C hay condiciones de El Niño; si baja de −0,5 °C, de La Niña.</li><li><b>Clima:</b> pronóstico de <b>Open-Meteo</b> para cada municipio.</li><li><b>Caudal de los ríos:</b> modelo <b>GloFAS</b> de Copernicus.</li></ul>
        <p>Fíjate siempre en la etiqueta de cada dato:</p>
        <dl class="ui-etqs"><dt>${etq('obs', 'Observado')}</dt><dd>medido o registrado por instrumentos (USGS, NOAA).</dd><dt>${etq('pro', 'Pronóstico')}</dt><dd>lo que los modelos del tiempo esperan para los próximos días.</dd><dt>${etq('mod', 'Modelo')}</dt><dd>estimación calculada por computador, no medida en una estación.</dd><dt>${etq('sim', 'Simulación educativa')}</dt><dd>cálculo didáctico con supuestos simplificados.</dd></dl>`,
      ir: { sel: '.pest[data-pest="obs"]', pest: 'obs' },
    },
    {
      t: 'Laboratorio', h: 'Laboratorio: energía y ondas',
      c: `<p><b>Energía de un sismo.</b> Mueve la magnitud y mira la energía radiada:</p>
        <div class="formula">log<sub>10</sub>(E / J) ≈ 1,5·M<sub>w</sub> + 4,8</div>
        <p>Ejemplo: con M<sub>w</sub> = 6,0 → log<sub>10</sub>E = 13,8 → E ≈ 6,3 × 10<sup>13</sup> J. Cada punto de magnitud multiplica la energía por ≈ 31,6; dos puntos, por 1000.</p>
        <p><b>Ondas P y S.</b> La onda P (≈ 6,0 km/s) llega antes que la S (≈ 3,5 km/s). Con la diferencia de tiempos se despeja la distancia: d = (t<sub>S</sub> − t<sub>P</sub>)·V<sub>P</sub>V<sub>S</sub>/(V<sub>P</sub> − V<sub>S</sub>) ≈ 8,4 km por cada segundo. Elige un sismo en el mapa y pulsa <b>🌊 Simular ondas</b>.</p>`,
      ir: { sel: '#vista-lab .tarjeta', pest: 'lab' },
    },
    {
      t: 'Evacuar', h: 'Simulacro de evacuación',
      c: `<p>En la pestaña <b>🚨 Evacuar</b> practicas cómo salir a un lugar seguro, <b>a pie</b>, por calles reales.</p>
        <ol><li>Elige el escenario: <b>🌎 Sismo</b> (buscar un espacio abierto) o <b>🌊 Inundación</b> (alejarse de los ríos hacia terreno más alto).</li><li>Escoge el punto de partida: un colegio o universidad, <b>👆 Tocar en el mapa</b> o <b>📡 Mi ubicación</b>.</li><li>Pulsa <b>🚨 Iniciar simulacro</b>: verás la ruta, el tiempo estimado y un caminante que la recorre.</li></ol>
        <p>Puedes abrir la misma ruta en <b>Google Maps</b>, <b>Waze</b> o <b>Google Earth</b>.</p>
        <p class="ui-tip">${etq('sim', 'Simulación educativa')} Los destinos no son puntos de encuentro oficiales y la franja de inundación es hipotética. Consulta el plan de emergencias de tu colegio y del municipio.</p>`,
      ir: { sel: '.pest[data-pest="evac"]', pest: 'evac' },
    },
    {
      t: 'VIVA IA', h: 'VIVA IA: pregunta y mira el mapa moverse',
      c: `<ol><li>Pulsa <b>⚙️ IA</b> en la barra superior.</li><li>Elige un proveedor con clave gratuita: <b>Google AI Studio</b> (Gemini), <b>Groq</b> o <b>Mistral</b>.</li><li>Pega tu clave, pulsa <b>Probar</b> y luego <b>Guardar</b>.</li></ol>
        <p class="ui-tip">🔒 La clave se guarda <b>solo en este navegador</b> y viaja directo al proveedor.</p>
        <p>Prueba preguntas como:</p>
        <ul class="ui-ejemplos"><li>«Muéstrame los sismos más fuertes cerca de Cartago»</li><li>«Llévame a la Universidad del Valle y dime sus riesgos»</li><li>«Simula cómo llegaron a Cartago las ondas del sismo de 1999»</li></ul>
        <p>Escribe en la pestaña <b>✨ IA</b>. VIVA IA <b>vuela</b> a los lugares, <b>enciende capas</b>, <b>filtra sismos</b> y abre pestañas; cada acción aparece como una etiqueta en su respuesta. Puede equivocarse: verifica en las fuentes.</p>`,
      ir: { sel: '#btnClave', pest: 'ia' },
      extra: { txt: '⚙️ Configurar IA ahora', fn: () => { cerrarAyuda(); $('#btnClave')?.click(); } },
    },
    {
      t: 'Avisos', h: 'Avisos para la comunidad educativa',
      c: `<ol><li>Elige la <b>institución</b>, para quién es (acudientes, estudiantes, docentes) y el <b>tema</b>.</li><li>Pulsa <b>✨ Redactar con VIVA IA</b> o <b>📄 Plantilla con datos de hoy</b> y edita el texto.</li><li>Envíalo con <b>📲 Compartir</b>, <b>🟢 Abrir en WhatsApp</b> o <b>✉️ Correo a todos (CCO)</b>. Tú decides si lo envías.</li></ol>
        <p>Agrega contactos a mano o con un archivo CSV (nombre; rol; celular; correo). Para practicar usa <b>🧪 Contactos ficticios</b>.</p>
        <p class="ui-tip">🔒 Los contactos se guardan <b>solo en este dispositivo</b>. Úsalos con autorización de sus titulares, como pide la <b>Ley 1581 de 2012</b> de protección de datos personales.</p>`,
      ir: { sel: '.pest[data-pest="avisos"]', pest: 'avisos' },
    },
    {
      t: 'Seguridad', h: 'Primero, tu seguridad',
      c: `<p class="ui-alerta">⚠️ Cartago Viva 360 IA es <b>material educativo</b>. <b>No es una alerta oficial</b> y nadie puede predecir los sismos.</p>
        <ul><li>Ante una emergencia llama al <b>123</b>.</li><li>Sigue a la <b>UNGRD</b>, al <b>Consejo Municipal de Gestión del Riesgo</b>, al <b>Servicio Geológico Colombiano</b> y al <b>IDEAM</b>.</li><li>Durante un sismo: <b>agáchate, cúbrete y agárrate</b>; aléjate de ventanas.</li><li>Ten un <b>plan familiar</b>, un kit de emergencia y un punto de encuentro.</li></ul>
        <p class="ui-tip">📥 <b>Sin internet:</b> en una emergencia puede caerse la red. Con <b>⋯ › Descargar para usar sin internet</b> guardas el mapa, los datos y las librerías en este equipo.</p>
        <p>¡Listo! Puedes volver a esta ayuda cuando quieras con el botón <b>❓ Ayuda</b>.</p>`,
      ir: { sel: '.aviso' },
      extra: { txt: '📥 Descargar para usar sin internet', fn: () => { cerrarAyuda(); try { Movil.descargarSinConexion(); } catch { toast('Función no disponible en este navegador.'); } } },
    },
  ];

  let ayuda, fondoAyuda, pastilla, btnAyuda, paso = 0, minimizada = false, abiertaDesde = null;

  function crearAyuda() {
    fondoAyuda = crear('div', { class: 'ui-ayuda-fondo', hidden: '' });
    fondoAyuda.addEventListener('click', () => minimizarAyuda());
    ayuda = crear('section', { class: 'ui-ayuda', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'uiAyudaTitulo', tabindex: '-1', hidden: '' }, `
      <svg width="0" height="0" style="position:absolute" aria-hidden="true">${DEFS}</svg>
      <header class="ui-ayuda-cab" title="Arrastra para mover la ventana">
        <span class="ui-ayuda-logo" aria-hidden="true">?</span>
        <div class="ui-ayuda-tit"><h2 id="uiAyudaTitulo">Ayuda y tutorial</h2><small>Paso <b class="ui-num">1</b> de ${PASOS.length}<span class="ui-solo-esc"> · arrastra esta barra para moverla</span></small></div>
        <button type="button" class="ui-ico" data-acc="min" aria-label="Minimizar ayuda" title="Minimizar">—</button>
        <button type="button" class="ui-ico" data-acc="cerrar" aria-label="Cerrar ayuda" title="Cerrar (Esc)">✕</button>
      </header>
      <div class="ui-ayuda-cuerpo">
        <nav class="ui-indice" aria-label="Pasos del tutorial"><ol>${PASOS.map((p, i) => `<li><button type="button" data-paso="${i}"><span>${i + 1}</span>${p.t}</button></li>`).join('')}</ol></nav>
        <article class="ui-paso" aria-live="polite"></article>
      </div>
      <footer class="ui-ayuda-pie">
        <button type="button" class="btn-fantasma" data-acc="ant">← Anterior</button>
        <div class="ui-puntos" role="tablist" aria-label="Progreso">${PASOS.map((p, i) => `<button type="button" role="tab" data-paso="${i}" aria-label="Paso ${i + 1}: ${p.t}"></button>`).join('')}</div>
        <button type="button" class="btn" data-acc="sig">Siguiente →</button>
      </footer>`);
    body.append(fondoAyuda, ayuda);

    ayuda.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.paso !== undefined) irPaso(+b.dataset.paso);
      const acc = b.dataset.acc;
      if (acc === 'min') minimizarAyuda();
      else if (acc === 'cerrar') cerrarAyuda();
      else if (acc === 'ant') irPaso(paso - 1);
      else if (acc === 'sig') { if (paso < PASOS.length - 1) irPaso(paso + 1); else cerrarAyuda(); }
      else if (acc === 'ir') muestrame();
      else if (acc === 'extra') PASOS[paso].extra?.fn();
    });
    ayuda.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight' && paso < PASOS.length - 1) { e.preventDefault(); irPaso(paso + 1); }
      else if (e.key === 'ArrowLeft' && paso > 0) { e.preventDefault(); irPaso(paso - 1); }
      else if (e.key === 'Tab') atraparFoco(e);
    });

    // Arrastrar por la cabecera.
    const cab = $('.ui-ayuda-cab', ayuda);
    arrastrable(cab, {
      cursor: 'grabbing',
      inicio: () => {
        if (movil.matches) return false;
        const r = ayuda.getBoundingClientRect();
        ayuda.classList.add('ui-libre');
        ayuda.style.left = `${r.left}px`;
        ayuda.style.top = `${r.top}px`;
        return { x: r.left, y: r.top, w: r.width };
      },
      mover: (dx, dy, s) => {
        ayuda.style.left = `${limitar(s.x + dx, 60 - s.w, innerWidth - 60)}px`;
        ayuda.style.top = `${limitar(s.y + dy, 0, innerHeight - 56)}px`;
      },
    });
    cab.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) centrarAyuda(); });

    pastilla = crear('button', { class: 'ui-chip ui-pastilla', type: 'button', hidden: '', title: 'Restaurar la ayuda', onclick: () => abrirAyuda() });
    dock.appendChild(pastilla);
  }

  function centrarAyuda() {
    ayuda.classList.remove('ui-libre');
    ayuda.style.removeProperty('left');
    ayuda.style.removeProperty('top');
  }

  function irPaso(i) {
    const dir = i >= paso ? 1 : -1;
    paso = limitar(i, 0, PASOS.length - 1);
    const p = PASOS[paso];
    const art = $('.ui-paso', ayuda);
    art.style.setProperty('--dir', dir);
    art.classList.remove('entra');
    void art.offsetWidth;
    art.classList.add('entra');
    art.innerHTML = `
      <figure class="ui-ilus">${ILUS[paso]}</figure>
      <h3><span class="ui-paso-n">${paso + 1}</span>${p.h}</h3>
      <div class="ui-texto">${p.c}</div>
      <div class="ui-paso-acc">
        ${p.ir ? '<button type="button" class="btn-fantasma" data-acc="ir">👉 Muéstrame dónde</button>' : ''}
        ${p.extra ? `<button type="button" class="btn-fantasma" data-acc="extra">${p.extra.txt}</button>` : ''}
      </div>`;
    art.scrollTop = 0;
    $('.ui-ayuda-cuerpo', ayuda).scrollTop = 0;
    $('.ui-num', ayuda).textContent = paso + 1;
    $$('[data-paso]', ayuda).forEach((b) => {
      const on = +b.dataset.paso === paso;
      b.classList.toggle('activo', on);
      b.classList.toggle('hecho', +b.dataset.paso < paso);
      if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', String(on));
      else if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    $('[data-acc="ant"]', ayuda).disabled = paso === 0;
    $('[data-acc="sig"]', ayuda).innerHTML = paso === PASOS.length - 1 ? '¡Empezar! ✓' : 'Siguiente →';
    actualizarPastilla();
  }

  function actualizarPastilla() {
    if (pastilla) pastilla.innerHTML = `<span aria-hidden="true">❓</span> Ayuda · ${paso + 1}/${PASOS.length}`;
  }

  function marcarVista() { if (!est.ayudaVista) { est.ayudaVista = true; guardar(); } }

  function abrirAyuda(i) {
    if (!ayuda) return;
    if (!minimizada && ayuda.hidden) abiertaDesde = document.activeElement;
    minimizada = false;
    if (typeof i === 'number') irPaso(i);
    ayuda.hidden = false;
    fondoAyuda.hidden = false;
    pastilla.hidden = true;
    requestAnimationFrame(() => { ayuda.classList.add('ver'); fondoAyuda.classList.add('ver'); });
    btnAyuda?.setAttribute('aria-expanded', 'true');
    marcarVista();
    setTimeout(() => ($('[data-acc="sig"]', ayuda) || ayuda).focus({ preventScroll: true }), 60);
  }

  function ocultarAyuda() {
    ayuda.classList.remove('ver');
    fondoAyuda.classList.remove('ver');
    btnAyuda?.setAttribute('aria-expanded', 'false');
    const t = sinMovimiento.matches ? 0 : 220;
    setTimeout(() => { if (!ayuda.classList.contains('ver')) { ayuda.hidden = true; fondoAyuda.hidden = true; } }, t);
  }

  function minimizarAyuda() {
    if (!ayuda || ayuda.hidden) return;
    minimizada = true;
    ocultarAyuda();
    actualizarPastilla();
    pastilla.hidden = false;
    marcarVista();
    pastilla.classList.remove('pulso'); void pastilla.offsetWidth; pastilla.classList.add('pulso');
  }

  function cerrarAyuda() {
    if (!ayuda) return;
    minimizada = false;
    pastilla.hidden = true;
    if (!ayuda.hidden) ocultarAyuda();
    marcarVista();
    const volver = abiertaDesde && abiertaDesde !== body && document.contains(abiertaDesde) ? abiertaDesde : btnAyuda;
    volver?.focus?.({ preventScroll: true });
  }

  function atraparFoco(e) {
    const f = $$('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', ayuda).filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const primero = f[0], ultimo = f[f.length - 1];
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
  }

  /** «Muéstrame dónde»: minimiza la ayuda, abre lo necesario y resalta el elemento. */
  function muestrame() {
    const ir = PASOS[paso].ir;
    if (!ir) return;
    if (body.classList.contains('ui-enfoque')) enfoque(false);
    if (ir.pest) { try { app()?.pestana(ir.pest); } catch { /* sin App */ } pDer()?.classList.remove('plegado'); }
    if (ir.panel === 'izq') pIzq()?.classList.remove('plegado');
    minimizarAyuda();
    setTimeout(() => {
      const el = $(ir.sel);
      if (!el || el.offsetParent === null) { toast('Esa parte no está visible en esta pantalla.'); return; }
      el.scrollIntoView({ block: 'nearest', behavior: sinMovimiento.matches ? 'auto' : 'smooth' });
      el.classList.remove('ui-resalta'); void el.offsetWidth; el.classList.add('ui-resalta');
      clearTimeout(el._uiR); el._uiR = setTimeout(() => el.classList.remove('ui-resalta'), 3200);
    }, 380);
  }

  function botonAyuda() {
    const acc = $('.barra .acciones');
    if (!acc || $('#btnAyuda')) return;
    btnAyuda = crear('button', { id: 'btnAyuda', class: 'btn-fantasma ui-btn-ayuda', type: 'button', title: 'Ayuda y tutorial (tecla ?)', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: () => (ayuda.hidden || minimizada ? abrirAyuda() : cerrarAyuda()) }, '<span aria-hidden="true">❓</span><span class="ui-btn-txt"> Ayuda</span>');
    acc.prepend(btnAyuda);
  }

  /* =====================================================================
     5. TECLADO GLOBAL
     ===================================================================== */
  function escribiendo(e) {
    const t = e.target;
    return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  }
  document.addEventListener('keydown', (e) => {
    const dlgAbierto = !!$('dialog[open]');
    if (e.key === 'Escape' && ayuda && !ayuda.hidden && !dlgAbierto) { e.preventDefault(); cerrarAyuda(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || escribiendo(e) || dlgAbierto) return;
    if ((e.key === 'm' || e.key === 'M') && !e.repeat) {
      if (ayuda && !ayuda.hidden) return;
      e.preventDefault();
      enfoque();
    } else if (e.key === '?') {
      e.preventDefault();
      if (ayuda.hidden || minimizada) abrirAyuda(); else cerrarAyuda();
    }
  });

  /* =====================================================================
     5b. CABECERA RESPONSIVA: medidas en vivo y menú «⋯»
     ===================================================================== */
  /** Publica en :root el borde inferior real de la barra (--barra-b) y de los indicadores
      (--ind-b): así nada queda debajo de la cabecera aunque crezca (otro botón, otra fila). */
  function medirCabecera() {
    const b = $('.barra'), ind = $('.indicadores');
    if (!b) return;
    const bb = Math.round(b.getBoundingClientRect().bottom);
    raiz.style.setProperty('--barra-b', `${bb}px`);
    requestAnimationFrame(() => {
      const r = ind && getComputedStyle(ind).display !== 'none' ? ind.getBoundingClientRect() : null;
      raiz.style.setProperty('--ind-b', `${Math.round(r && r.height ? r.bottom : bb)}px`);
    });
  }

  let btnMas, menuExtra;
  /** Abre o cierra el menú «⋯». En pantallas con menú, .acciones ES el desplegable;
      en escritorio ancho solo se despliega la sección «Este dispositivo». */
  function menu(abrir) {
    const acc = $('.barra .acciones'); if (!acc || !btnMas) return;
    const on = abrir ?? !acc.classList.contains('abierto');
    acc.classList.toggle('abierto', on);
    btnMas.setAttribute('aria-expanded', String(on));
    btnMas.classList.toggle('activo', on);
    if (on) (acc.querySelector(enMenu() ? 'button' : '.ui-menu-extra button') || acc).focus?.({ preventScroll: true });
  }

  function crearMenu() {
    const barra = $('.barra'), acc = $('.barra .acciones');
    if (!barra || !acc || $('#btnMas')) return;
    acc.id = acc.id || 'accionesBarra';
    // «Avisar a mi familia» queda SIEMPRE a un toque, fuera del menú.
    const avisar = $('#btnAvisar');
    if (avisar && avisar.parentElement === acc) acc.before(avisar);
    btnMas = crear('button', {
      id: 'btnMas', class: 'btn-fantasma ui-mas', type: 'button',
      'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-controls': acc.id,
      'aria-label': 'Más opciones', title: 'Más opciones: ayuda, perfil, IA, instalar la app, pantalla completa…',
      onclick: (e) => { e.stopPropagation(); menu(); },
    }, '<span aria-hidden="true">⋯</span>');
    acc.after(btnMas);
    menuExtra = crear('div', { class: 'ui-menu-extra', role: 'group', 'aria-label': 'Este dispositivo' }, '<p class="ui-menu-tit">📱 Este dispositivo</p>');
    acc.appendChild(menuExtra);
    // Elegir una opción cierra el menú (después de que el botón haga lo suyo).
    acc.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (enMenu() || b.closest('.ui-menu-extra')) setTimeout(() => menu(false), 0);
    });
    document.addEventListener('pointerdown', (e) => { if (acc.classList.contains('abierto') && !e.target.closest('.barra .acciones, #btnMas')) menu(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && acc.classList.contains('abierto')) { menu(false); btnMas.focus(); } });
    conMenu.addEventListener?.('change', () => { menu(false); ajustarBarra(); });
  }

  const enMenu = () => !!$('.barra')?.classList.contains('con-menu');
  /** Escalona la barra según el espacio REAL (no solo por ancho de pantalla):
      texto completo → solo iconos → todo en «⋯». Así ningún botón se monta sobre otro
      aunque otros módulos añadan botones nuevos. */
  function ajustarBarra() {
    const b = $('.barra'); if (!b) return;
    const desborda = () => b.scrollWidth > b.clientWidth + 1;
    b.classList.remove('solo-iconos', 'acciones-desliza');
    if (conMenu.matches) { b.classList.add('con-menu'); medirCabecera(); return; }
    b.classList.remove('con-menu');
    if (desborda()) b.classList.add('solo-iconos');
    if (desborda()) b.classList.add('acciones-desliza');   // fila de iconos con desplazamiento horizontal
    if (desborda()) { b.classList.remove('solo-iconos', 'acciones-desliza'); b.classList.add('con-menu'); }
    medirCabecera();
  }
  let tBarra;
  const ajustarBarraLuego = () => { clearTimeout(tBarra); tBarra = setTimeout(ajustarBarra, 80); };

  /** Separa el emoji del nombre en los botones de modo para la rejilla del celular
      (el texto completo se conserva: «🏘️ Ciudadano»). */
  function partirModos() {
    $$('.modos .modo').forEach((b) => {
      if (b.querySelector('.modo-ico')) return;
      const t = b.textContent.trim(), i = t.indexOf(' ');
      if (i < 1) return;
      b.innerHTML = `<span class="modo-ico" aria-hidden="true">${t.slice(0, i)}</span> <span class="modo-txt">${t.slice(i + 1)}</span>`;
      b.setAttribute('aria-label', t.slice(i + 1));
    });
  }

  /** Separa emoji y texto en los botones de la barra (también los que otros módulos añadan
      después): entre 1281 y 1700 px se muestran solo los iconos, con su nombre en
      aria-label y title; en el menú «⋯» el texto vuelve a verse completo. */
  function partirAcciones() {
    $$('.barra .acciones > button').forEach((b) => {
      if (b.querySelector('.acc-txt, .ui-btn-txt') || [...b.childNodes].some((n) => n.nodeType === 1)) return;
      const t = b.textContent.trim(), i = t.indexOf(' ');
      if (i < 1) return;
      b.innerHTML = `<span class="acc-ico" aria-hidden="true">${t.slice(0, i)}</span><span class="acc-txt"> ${t.slice(i + 1)}</span>`;
      if (!b.hasAttribute('aria-label')) b.setAttribute('aria-label', t.slice(i + 1));
      if (!b.title) b.title = t.slice(i + 1);
    });
  }

  /** API para otros módulos (js/movil.js): añade una opción a la sección «Este dispositivo». */
  function agregarAlMenu({ id, ico = '', txt, titulo = '', fn }) {
    if (!menuExtra) crearMenu();
    if (!menuExtra) return null;
    let b = id ? document.getElementById(id) : null;
    if (!b) {
      b = crear('button', { class: 'btn-fantasma', type: 'button' });
      if (id) b.id = id;
      menuExtra.appendChild(b);
    }
    b.innerHTML = `<span aria-hidden="true">${ico}</span> ${txt}`;
    if (titulo) b.title = titulo;
    b.onclick = fn;
    return b;
  }

  /* =====================================================================
     6. ARRANQUE
     ===================================================================== */
  function iniciar() {
    setTimeout(() => body.classList.add('ui-listo'), 600); // sin animar el ancho guardado al cargar
    partirModos();
    crearMenu();
    partirAcciones();
    const accBarra = $('.barra .acciones');
    if (accBarra) new MutationObserver(() => { partirAcciones(); ajustarBarraLuego(); }).observe(accBarra, { childList: true, subtree: true, characterData: true });
    ajustarBarra();
    document.fonts?.ready?.then(ajustarBarra);
    // En celular la tira de indicadores se desliza con el dedo: no se arrastran tarjetas sueltas.
    document.addEventListener('pointerdown', (e) => {
      if (movil.matches && e.target.closest?.('.indicadores .ind') && !e.target.closest('button')) e.stopPropagation();
    }, true);
    window.addEventListener('resize', ajustarBarra);   // inmediato: sin esperar temporizadores (que el navegador frena en segundo plano)
    medirCabecera();
    if (typeof ResizeObserver !== 'undefined') {
      const roCab = new ResizeObserver(() => medirCabecera());
      [$('.barra'), $('.indicadores')].forEach((x) => x && roCab.observe(x));
    }
    window.addEventListener('orientationchange', () => setTimeout(medirCabecera, 250));
    asaAncho(pIzq(), 'izq');
    asaAncho(pDer(), 'der');
    asaHoja(pDer());
    [pIzq(), pDer()].forEach(vigilarPanel);
    cajones();
    crearDock();
    botonAyuda();
    crearAyuda();
    irPaso(0);
    equipar();

    // Fichas y tarjetas que se crean o reescriben después (p. ej. #ficha con innerHTML).
    [pIzq(), pDer()].filter(Boolean).forEach((p) => new MutationObserver(equiparLuego).observe(p, { childList: true, subtree: true }));

    let tR;
    window.addEventListener('resize', () => {
      clearTimeout(tR);
      tR = setTimeout(() => { medirCabecera(); if (!movil.matches) aplicarAnchos(); else if (est.hoja) fijarHoja(est.hoja, false); }, 120);
    });
    movil.addEventListener?.('change', () => { aplicarAnchos(); [pIzq(), pDer()].forEach((p) => p && altoCache.set(p, p.getBoundingClientRect().height)); });

    // Primera visita: mostrar la ayuda una sola vez, sin insistir.
    if (!est.ayudaVista) setTimeout(() => { if (ayuda.hidden && !$('dialog[open]')) abrirAyuda(0); }, 1400);
  }

  // Envolver lienzos YA (antes de que app.js cree las gráficas al cargar el mapa).
  try { envolverLienzos(); } catch { /* DOM incompleto */ }
  // Tamaños guardados antes de la primera pintura.
  aplicarAnchos();
  if (est.hoja) fijarHoja(est.hoja, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  window.UI = {
    abrirAyuda, cerrarAyuda, minimizarAyuda, enfoque, agregarAlMenu, menu, medirCabecera, ajustarBarra,
    esHoja: () => hoja.matches, esCompacto: () => movil.matches,
    plegar: (lado, on = true) => (lado === 'izq' ? pIzq() : pDer())?.classList.toggle('plegado', on),
    restablecerTamanos: () => { est.anchos = {}; est.altos = {}; delete est.hoja; guardar(); location.reload(); },
  };
})();
