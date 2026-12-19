/**
 * ============================================================================
 *  MÓDULO: Modos — espacio de trabajo de los modos Educativo, Científico y Docente
 * ============================================================================
 *  RESPONSABILIDAD  Dar a cada modo una ventana grande sobre el mapa con:
 *                     · cabecera con título, índice de secciones (chips) y
 *                       resaltado de la sección visible (scroll-spy);
 *                     · 🗺️ «Ver el mapa»: minimiza a una píldora (clic = restaurar);
 *                     · ✕ vuelve al modo Ciudadano.
 *                   El contenido lo pone cada módulo con Modos.registrar().
 *  CONTRATO DE UN MÓDULO
 *     Modos.registrar({
 *       id: 'educativo' | 'cientifico' | 'docente',
 *       titulo, subtitulo, icono,
 *       secciones: [{ id, titulo, icono }],       // el índice de la cabecera
 *       render(cuerpo, ctx)                       // pinta TODO dentro de `cuerpo`
 *     })
 *     Cada sección debe ser un elemento con id `${modulo.id}-${seccion.id}`.
 *     render() se llama UNA vez, la primera vez que se abre el modo.
 *  AYUDAS (ctx)
 *     ctx.datos        Datos.estado (sismos, oni, clima, rio, comunas…)
 *     ctx.grafica(canvas, config)   Chart.js con el tema oscuro de la app
 *     ctx.animar(fn)   bucle requestAnimationFrame que se PAUSA si el modo está
 *                      oculto o minimizado; fn(t_ms, dt_s). Devuelve detener().
 *     ctx.alVolverDatos(fn)  se llama cuando llegan clima/río (son asíncronos)
 *     ctx.toast(msg), ctx.verEnMapa(fn)  minimiza y ejecuta fn() sobre el mapa
 *     ctx.tex(el)      dibuja con KaTeX las ecuaciones de `el`: \( … \) en línea y
 *                      $$ … $$ en bloque. Se llama sola tras render(); úsala cuando
 *                      cambies HTML que tenga ecuaciones. (También Modos.tex.)
 * ============================================================================
 */
const Modos = (() => {
  const registro = {};
  const pintados = new Set();
  const animaciones = new Set();
  const oyentesDatos = [];
  let actual = null;          // id del modo abierto (o null = Ciudadano)
  let minimizado = false;
  const $ = (id) => document.getElementById(id);

  /* ---------- Ayudas para los módulos ---------- */
  const TEMA = { texto: '#cbd5e1', rejilla: 'rgba(148,163,184,0.14)', fuente: "'Inter', system-ui, sans-serif" };
  function grafica(canvas, config) {
    const c = Chart.getChart(canvas); if (c) c.destroy();
    Chart.defaults.color = TEMA.texto;
    Chart.defaults.font.family = TEMA.fuente;
    const o = config.options = config.options || {};
    o.responsive = o.responsive ?? true;
    o.maintainAspectRatio = o.maintainAspectRatio ?? false;
    o.plugins = { legend: { labels: { boxWidth: 12, usePointStyle: true } }, ...o.plugins };
    if (o.scales) Object.values(o.scales).forEach((s) => { s.grid = { color: TEMA.rejilla, ...s.grid }; s.ticks = { color: TEMA.texto, ...s.ticks }; });
    return new Chart(canvas, config);
  }
  function animar(fn) {
    const a = { fn, ultimo: performance.now(), raf: null };
    const paso = (t) => {
      const dt = Math.min(0.1, (t - a.ultimo) / 1000); a.ultimo = t;
      if (visible()) fn(t, dt);
      a.raf = requestAnimationFrame(paso);
    };
    a.raf = requestAnimationFrame(paso);
    animaciones.add(a);
    return () => { cancelAnimationFrame(a.raf); animaciones.delete(a); };
  }
  const visible = () => actual && !minimizado && !document.hidden;
  /** Ecuaciones con KaTeX (se carga con defer desde el CDN; si aún no llegó, se reintenta). */
  function tex(el, intento = 0) {
    if (!el) return;
    if (typeof renderMathInElement !== 'function') { if (intento < 40) setTimeout(() => tex(el, intento + 1), 250); return; }
    try {
      renderMathInElement(el, {
        delimiters: [{ left: '$$', right: '$$', display: true }, { left: '\\(', right: '\\)', display: false }, { left: '\\[', right: '\\]', display: true }],
        throwOnError: false, ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option', 'input'],
      });
    } catch (e) { console.warn('KaTeX', e); }
    ajustarEcuaciones(el);
  }
  /*
   * Las ecuaciones en bloque NUNCA se salen de su caja: si una es más ancha que su
   * contenedor se reduce (hasta 62 %) y, si aún no cabe, se desplaza dentro de su
   * propia caja. Se recalcula cuando cambia el ancho (ResizeObserver).
   */
  function ajustarEcuaciones(raiz) {
    raiz.querySelectorAll('.katex-display').forEach((d) => {
      const k = d.querySelector('.katex'); if (!k) return;
      k.style.fontSize = '';
      const disponible = d.clientWidth, necesario = k.scrollWidth;
      if (!disponible || necesario <= disponible) return;
      k.style.fontSize = `${Math.max(0.62, (disponible - 4) / necesario).toFixed(3)}em`;
    });
  }
  const vigiaAncho = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((entradas) => {
    entradas.forEach((e) => { clearTimeout(e.target._tAjuste); e.target._tAjuste = setTimeout(() => ajustarEcuaciones(e.target), 120); });
  }) : null;
  const ctx = {
    get datos() { return Datos.estado; },
    grafica, animar, tex,
    alVolverDatos: (fn) => oyentesDatos.push(fn),
    toast: (m) => App.toast(m),
    verEnMapa: (fn) => { minimizar(); setTimeout(() => fn?.(), 250); },
  };

  /* ---------- Ventana ---------- */
  function crear() {
    if ($('espacioModo')) return;
    const el = document.createElement('section');
    el.id = 'espacioModo'; el.className = 'espacio-modo vidrio'; el.hidden = true;
    el.innerHTML = `
      <header class="em-cab">
        <div class="em-titulo"><span class="em-ico"></span><div><h2></h2><p></p></div></div>
        <nav class="em-indice" aria-label="Secciones"></nav>
        <div class="em-acciones">
          <button class="btn-fantasma" data-em="min" title="Minimizar y ver el mapa" aria-label="Minimizar y ver el mapa">🗺️ <span>Ver el mapa</span></button>
          <button class="btn-fantasma" data-em="cerrar" title="Volver al modo Ciudadano">✕</button>
        </div>
      </header>
      <div class="em-cuerpo"></div>`;
    const pil = document.createElement('button');
    pil.id = 'espacioModoPildora'; pil.className = 'em-pildora'; pil.hidden = true;
    document.body.append(el, pil);
    el.querySelector('[data-em="min"]').onclick = minimizar;
    el.querySelector('[data-em="cerrar"]').onclick = () => document.querySelector('.modo[data-modo="ciudadano"]')?.click();
    pil.onclick = restaurar;
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && actual && !minimizado && !document.querySelector('dialog[open], .perfil-fondo:not([hidden])')) minimizar(); });
    // Scroll-spy: resalta en el índice la sección visible.
    el.querySelector('.em-cuerpo').addEventListener('scroll', () => {
      const cuerpo = el.querySelector('.em-cuerpo'), top = cuerpo.getBoundingClientRect().top + 90;
      let activa = null;
      cuerpo.querySelectorAll(':scope > [data-seccion], .em-contenido > [data-seccion]').forEach((s) => { if (s.getBoundingClientRect().top <= top) activa = s.dataset.seccion; });
      el.querySelectorAll('.em-indice button').forEach((b) => b.classList.toggle('activo', b.dataset.ir === activa));
    }, { passive: true });
  }

  function abrir(id) {
    const m = registro[id];
    if (!m) { cerrar(); return; }
    crear();
    const el = $('espacioModo'), cuerpo = el.querySelector('.em-cuerpo');
    actual = id; minimizado = false;
    el.dataset.modo = id;
    el.querySelector('.em-ico').textContent = m.icono || '';
    el.querySelector('.em-titulo h2').textContent = m.titulo;
    el.querySelector('.em-titulo p').textContent = m.subtitulo || '';
    el.querySelector('.em-indice').innerHTML = (m.secciones || []).map((s) => `<button data-ir="${s.id}" title="${s.titulo}">${s.icono || ''} <span>${s.titulo}</span></button>`).join('');
    el.querySelectorAll('.em-indice button').forEach((b) => {
      b.onclick = () => document.getElementById(`${id}-${b.dataset.ir}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    // Cada modo tiene su propio contenedor: se pinta una sola vez y se conserva.
    cuerpo.querySelectorAll(':scope > .em-contenido').forEach((c) => { c.hidden = c.dataset.modo !== id; });
    if (!pintados.has(id)) {
      const c = document.createElement('div');
      c.className = 'em-contenido'; c.dataset.modo = id;
      cuerpo.appendChild(c);
      vigiaAncho?.observe(c);
      try { m.render(c, ctx); tex(c); } catch (e) { console.error(e); c.innerHTML = `<p class="nota">No se pudo mostrar este modo: ${e.message}</p>`; }
      (m.secciones || []).forEach((s) => { const sec = document.getElementById(`${id}-${s.id}`); if (sec) sec.dataset.seccion = s.id; });
      pintados.add(id);
    }
    cuerpo.scrollTop = 0;
    el.hidden = false; $('espacioModoPildora').hidden = true;
    document.body.classList.add('con-modo');
    setTimeout(() => window.dispatchEvent(new Event('resize')), 60);   // Chart.js recalcula tamaños
  }
  function minimizar() {
    if (!actual) return;
    minimizado = true;
    $('espacioModo').hidden = true;
    const m = registro[actual], p = $('espacioModoPildora');
    p.innerHTML = `${m.icono} <b>${m.titulo}</b> · restaurar`;
    p.hidden = false;
    document.body.classList.remove('con-modo');
  }
  function restaurar() { if (actual) abrir(actual); }
  function cerrar() {
    actual = null; minimizado = false;
    if ($('espacioModo')) $('espacioModo').hidden = true;
    if ($('espacioModoPildora')) $('espacioModoPildora').hidden = true;
    document.body.classList.remove('con-modo');
  }

  function registrar(m) { registro[m.id] = m; }
  /** App avisa cuando llegan datos asíncronos (clima, río) para refrescar gráficas. */
  function datosActualizados() { oyentesDatos.forEach((f) => { try { f(Datos.estado); } catch (e) { console.warn(e); } }); }

  return { tex, registrar, abrir, minimizar, restaurar, cerrar, datosActualizados, actual: () => actual, ctx };
})();
