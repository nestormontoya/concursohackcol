/* =====================================================================
 * js/temas.js · Temas de color: «Oscuro» (por defecto), «Claro» y «Alto contraste»
 * ---------------------------------------------------------------------
 * · Guarda la elección en localStorage 'cv360.tema'. Sin elección el tema es
 *   SIEMPRE «Oscuro» (no se sigue prefers-color-scheme del sistema).
 * · Un guion mínimo en <head> (index.html) aplica data-tema antes del primer
 *   pintado; este módulo mantiene el estado, el botón «🎨 Tema» del menú ⋯,
 *   las figuras con variante «-claro», los colores de Chart.js y
 *   <meta name="theme-color">. Emite el evento 'cv360:tema' en window.
 * · Estilos: css/temas.css (todo prefijado con [data-tema=…]).
 * API: Temas.aplicar(nombre), Temas.actual(), Temas.lista, Temas.siguiente()
 * ===================================================================== */
const Temas = (() => {
  const CLAVE = 'cv360.tema';
  const lista = [
    { id: 'oscuro', nombre: 'Oscuro', ico: '🌙', meta: '#0b1620' },
    { id: 'claro', nombre: 'Claro', ico: '☀️', meta: '#e8eef3' },
    { id: 'contraste', nombre: 'Alto contraste', ico: '◐', meta: '#000000' },
  ];
  const ids = lista.map((t) => t.id);
  const raiz = document.documentElement;

  function guardado() { try { return localStorage.getItem(CLAVE); } catch { return null; } }
  function actual() { const t = raiz.getAttribute('data-tema'); return ids.includes(t) ? t : 'oscuro'; }
  const info = (id) => lista.find((t) => t.id === id) || lista[0];

  /* ---------- Figuras con variante clara (iframes data-fig de js/modo-educativo.js) ---------- */
  const existeClaro = new Map(); // archivo → Promise<boolean>
  function hayVariante(url) {
    if (!existeClaro.has(url)) {
      existeClaro.set(url, typeof fetch === 'function'
        ? fetch(url, { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok).catch(() => false)
        : Promise.resolve(false));
    }
    return existeClaro.get(url);
  }
  function ajustarFigura(f) {
    const src = f.getAttribute('src') || '';
    const m = src.match(/^(.*?)(-claro)?\.html(.*)$/);
    if (!m) return;
    const base = `${m[1]}.html`, claro = `${m[1]}-claro.html`;
    if (actual() === 'claro') {
      if (m[2]) return;
      hayVariante(claro).then((ok) => { if (ok && actual() === 'claro' && f.getAttribute('src') === src) f.setAttribute('src', claro + m[3]); });
    } else if (m[2]) f.setAttribute('src', base + m[3]);
  }
  const ajustarFiguras = (raizBusq = document) => raizBusq.querySelectorAll?.('iframe[data-fig]').forEach(ajustarFigura);

  /* ---------- Chart.js: texto y rejilla legibles en cada tema ---------- */
  function ajustarGraficas() {
    if (typeof Chart === 'undefined' || !Chart.defaults) return;
    const t = actual();
    const texto = t === 'claro' ? '#334155' : t === 'contraste' ? '#ffffff' : '#94a3b8';
    const rejilla = t === 'claro' ? 'rgba(15, 23, 42, 0.12)' : t === 'contraste' ? 'rgba(255, 255, 255, 0.45)' : 'rgba(148, 163, 184, 0.15)';
    const anterior = { texto: Chart.defaults.color, rejilla: Chart.defaults.borderColor };
    Chart.defaults.color = texto;
    Chart.defaults.borderColor = rejilla;
    // Gráficas ya dibujadas: se cambian solo los colores que seguían el tema anterior
    Object.values(Chart.instances || {}).forEach((g) => {
      try {
        const esc = g.options?.scales || {};
        Object.values(esc).forEach((s) => {
          if (s.ticks && (s.ticks.color == null || s.ticks.color === anterior.texto)) s.ticks.color = texto;
          if (s.title && (s.title.color == null || s.title.color === anterior.texto)) s.title.color = texto;
          if (s.grid && (s.grid.color == null || s.grid.color === anterior.rejilla)) s.grid.color = rejilla;
        });
        const ley = g.options?.plugins?.legend?.labels;
        if (ley && (ley.color == null || ley.color === anterior.texto)) ley.color = texto;
        g.update('none');
      } catch { /* una gráfica con opciones propias no detiene a las demás */ }
    });
  }

  /* ---------- Botón «🎨 Tema» en el menú ⋯ (sección «Este dispositivo») ---------- */
  let boton = null;
  function pintarBoton() {
    const i = info(actual());
    const sig = info(siguienteId());
    if (typeof UI !== 'undefined' && UI.agregarAlMenu) {
      boton = UI.agregarAlMenu({
        id: 'tmTema', ico: '🎨', txt: `Tema: ${i.nombre}`,
        titulo: `Cambiar el tema de color (ahora: ${i.nombre}; siguiente: ${sig.nombre})`,
        fn: () => siguiente(),
      });
    }
    if (boton) boton.setAttribute('aria-label', `Tema de color: ${i.nombre}. Pulse para cambiar a ${sig.nombre}`);
  }

  function siguienteId() { return ids[(ids.indexOf(actual()) + 1) % ids.length]; }

  /** Aplica un tema ('oscuro' | 'claro' | 'contraste'); guardar=false no lo recuerda. */
  function aplicar(nombre, guardar = true) {
    const id = ids.includes(nombre) ? nombre : 'oscuro';
    if (id === 'oscuro') raiz.removeAttribute('data-tema'); else raiz.setAttribute('data-tema', id);
    if (guardar) { try { localStorage.setItem(CLAVE, id); } catch { /* modo privado */ } }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', info(id).meta);
    ajustarFiguras();
    ajustarGraficas();
    pintarBoton();
    dispatchEvent(new CustomEvent('cv360:tema', { detail: { tema: id } }));
    return id;
  }
  function siguiente() {
    const id = aplicar(siguienteId());
    if (typeof App !== 'undefined' && typeof App.toast === 'function') App.toast(`🎨 Tema: ${info(id).nombre}`);
    return id;
  }

  // Estado inicial: «Oscuro» (identidad de la app) salvo que el usuario haya elegido otro.
  // El guion de <head> ya puso el atributo; aquí se confirma. No se sigue prefers-color-scheme.
  aplicar(guardado() || 'oscuro', false);

  // Figuras creadas después (al abrir el modo Educativo)
  new MutationObserver((muts) => {
    if (actual() !== 'claro' && !document.querySelector('iframe[data-fig][src*="-claro.html"]')) return;
    for (const m of muts) m.addedNodes.forEach((n) => {
      if (n.nodeType !== 1) return;
      if (n.matches?.('iframe[data-fig]')) ajustarFigura(n); else ajustarFiguras(n);
    });
  }).observe(document.body || raiz, { childList: true, subtree: true });

  // El menú ⋯ lo arma js/ui.js: el botón se añade cuando ya existe
  const alListo = () => { pintarBoton(); ajustarGraficas(); };
  if (document.readyState === 'complete') setTimeout(alListo, 0);
  else addEventListener('load', alListo);

  return { aplicar, actual, siguiente, lista };
})();
