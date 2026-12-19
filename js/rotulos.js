/* =====================================================================
 * js/rotulos.js · Rótulos y leyendas sobre las ilustraciones
 * ---------------------------------------------------------------------
 * · Datos: assets/ilustraciones/rotulos.json → { "<ruta del webp>": { titulo,
 *   puntos: [{ n, x, y, nombre, texto }] } }, con x, y en fracción (0-1) del
 *   ancho y alto de la imagen ORIGINAL. Se descarga una sola vez; si falla
 *   (p. ej. al abrir la app por file://) el módulo no hace nada.
 * · Anfitriones:
 *   - <img src*="assets/ilustraciones/"> con entrada en el JSON: se envuelve en
 *     <span class="rt-caja"> (position: relative, misma caja) y se añade debajo
 *     la leyenda (<ol>) con el botón «🏷️ Rótulos».
 *   - Fondos CSS conocidos (FONDOS, hoy la historieta de SeñaSegura .hs-fondo):
 *     la capa se pone en su contenedor y se sigue el cambio de background-image
 *     con un MutationObserver propio de ese elemento (solo atributo style).
 *   Se excluyen imágenes dentro de controles (button, a, label, role=radio):
 *   no se anidan botones ni se roba el clic de una respuesta.
 * · Los marcadores solo aparecen si la imagen se ve grande (≥ 260 px de ancho);
 *   la posición respeta object-fit (cover/contain), object-position y escala
 *   (transform) y oculta los puntos que quedan fuera del recorte.
 * · Coste: un MutationObserver (solo nodos añadidos) + un ResizeObserver por
 *   imagen rotulada; nada corre en bucle.
 * · Preferencia: localStorage 'cv360.rotulos' ('1' visible por defecto, '0').
 * · Accesible: marcadores <button> con aria-label, leyenda <ol>, globo con
 *   role="tooltip", Esc cierra, foco visible, sin pulso con reduced-motion.
 * API: Rotulos.escanear(raiz), Rotulos.mostrar(bool), Rotulos.datos()
 * ===================================================================== */
const Rotulos = (() => {
  'use strict';
  const URL_DATOS = 'assets/ilustraciones/rotulos.json';
  const LS = 'cv360.rotulos';
  const MIN = 260;                       // ancho mínimo (px) para poner marcadores
  const SEL_IMG = 'img[src*="assets/ilustraciones/"]';
  const FONDOS = ['.hs-fondo'];          // fondos CSS que se rotulan
  const EXCLUIR = 'button, a, label, [role="radio"], [role="button"], .rt-capa';

  let DATOS = null;
  let visible = true;
  try { visible = localStorage.getItem(LS) !== '0'; } catch (e) { /* sin almacenamiento */ }
  const vistos = new WeakSet();          // anfitriones ya registrados
  const anfitriones = new Set();         // instancias activas
  let ro = null, cont = 0;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** Ruta relativa «assets/ilustraciones/…webp» a partir de una URL (src o url()). */
  function clave(url) {
    if (!url) return null;
    const i = url.indexOf('assets/ilustraciones/'); if (i < 0) return null;
    let k = decodeURIComponent(url.slice(i).split(/[?#"')]/)[0]);
    if (!DATOS[k]) k = k.replace(/-claro(\.\w+)$/, '$1');  // variante de tema claro
    return DATOS[k] ? k : null;
  }

  /* ---------- Geometría: (x, y) de la imagen original → px en la caja ---------- */
  function encuadre(W, H, nw, nh, fit, pos, escala) {
    let cw = W, ch = H;
    if (nw && nh && /cover|contain|scale-down/.test(fit)) {
      let s = fit === 'cover' ? Math.max(W / nw, H / nh) : Math.min(W / nw, H / nh);
      if (fit === 'scale-down') s = Math.min(s, 1);
      cw = nw * s; ch = nh * s;
    }
    const p = String(pos || '50% 50%').split(/\s+/);
    const eje = (v, libre) => (/%$/.test(v) ? (parseFloat(v) / 100) * libre : /px$/.test(v) ? parseFloat(v) : libre / 2);
    let ox = eje(p[0] || '50%', W - cw), oy = eje(p[1] || p[0] || '50%', H - ch);
    // escala de transform alrededor del centro de la caja
    if (escala && escala !== 1) { ox = W / 2 + (ox - W / 2) * escala; oy = H / 2 + (oy - H / 2) * escala; cw *= escala; ch *= escala; }
    return (x, y) => [ox + x * cw, oy + y * ch];
  }
  const escalaDe = (cs) => { try { const t = cs.transform; return t && t !== 'none' ? new DOMMatrixReadOnly(t).a : 1; } catch (e) { return 1; } };
  const tam = {};                        // tamaño natural de cada archivo (para fondos)
  function natural(k) {
    if (tam[k]) return tam[k];
    tam[k] = { w: 0, h: 0 };
    const im = new Image(); im.onload = () => { tam[k] = { w: im.naturalWidth, h: im.naturalHeight }; anfitriones.forEach((a) => a.k === k && colocar(a)); };
    im.src = k; return tam[k];
  }

  /* ---------- Construcción ---------- */
  function crear(a) {
    const id = 'rt' + (++cont);
    a.id = id;
    a.capa = document.createElement('div');
    a.capa.className = 'rt-capa';
    a.leyenda = document.createElement('div');
    a.leyenda.className = 'rt-leyenda';
    a.caja.appendChild(a.capa);
    a.despues.after(a.leyenda);
    a.capa.addEventListener('pointerover', (e) => { const b = e.target.closest('.rt-marca'); if (b) activar(a, +b.dataset.n); });
    a.capa.addEventListener('pointerout', (e) => { const b = e.target.closest('.rt-marca'); if (b && !a.fijo) activar(a, 0); });
    a.capa.addEventListener('click', (e) => { const b = e.target.closest('.rt-marca'); if (!b) return; e.stopPropagation(); const n = +b.dataset.n; a.fijo = a.fijo === n ? 0 : n; activar(a, a.fijo || n); });
    a.capa.addEventListener('focusin', (e) => { const b = e.target.closest('.rt-marca'); if (b) activar(a, +b.dataset.n); });
    a.capa.addEventListener('focusout', () => { if (!a.fijo) activar(a, 0); });
    a.leyenda.addEventListener('click', (e) => {
      if (e.target.closest('.rt-boton')) { mostrar(!visible); return; }
      const it = e.target.closest('.rt-item'); if (!it) return;
      const n = +it.dataset.n; a.fijo = a.fijo === n ? 0 : n; activar(a, a.fijo || n);
    });
    a.leyenda.addEventListener('pointerover', (e) => { const it = e.target.closest('.rt-item'); if (it) activar(a, +it.dataset.n); });
    a.leyenda.addEventListener('pointerout', (e) => { if (e.target.closest('.rt-item') && !a.fijo) activar(a, 0); });
    a.leyenda.addEventListener('focusin', (e) => { const it = e.target.closest('.rt-item'); if (it) activar(a, +it.dataset.n); });
    a.leyenda.addEventListener('focusout', () => { if (!a.fijo) activar(a, 0); });
    pintar(a);
  }
  function pintar(a) {
    const d = DATOS[a.k]; a.fijo = 0;
    a.capa.innerHTML = d.puntos.map((p) => `<button type="button" class="rt-marca" data-n="${p.n}" aria-label="Rótulo ${p.n}: ${esc(p.nombre)}. ${esc(p.texto)}" aria-describedby="${a.id}-g">${p.n}</button>`).join('')
      + `<div class="rt-globo" id="${a.id}-g" role="tooltip" hidden></div>`;
    a.leyenda.innerHTML = `<button type="button" class="rt-boton" aria-expanded="${visible}" aria-controls="${a.id}-l">🏷️ Rótulos <span class="rt-cuenta">${d.puntos.length}</span></button>`
      + `<ol class="rt-lista" id="${a.id}-l" aria-label="Rótulos de la ilustración: ${esc(d.titulo || '')}"${visible ? '' : ' hidden'}>`
      + d.puntos.map((p) => `<li><button type="button" class="rt-item" data-n="${p.n}"><span class="rt-num" aria-hidden="true">${p.n}</span><span><b>${esc(p.nombre)}</b> — ${esc(p.texto)}</span></button></li>`).join('') + '</ol>';
    colocar(a);
  }

  /** Recalcula posiciones y visibilidad (llamado por ResizeObserver y al cambiar de fondo). */
  function colocar(a) {
    if (!a.capa) return;
    const el = a.el, W = el.offsetWidth, H = el.offsetHeight;
    const grande = W >= MIN && H > 0;
    a.caja.classList.toggle('rt-sin', !grande || !visible);
    a.leyenda.hidden = !grande;
    if (!grande) return;
    const cs = getComputedStyle(el);
    let nw, nh, fit, pos;
    if (a.tipo === 'img') { nw = el.naturalWidth; nh = el.naturalHeight; fit = cs.objectFit; pos = cs.objectPosition; }
    else { const t = natural(a.k); nw = t.w; nh = t.h; fit = /contain/.test(cs.backgroundSize) ? 'contain' : 'cover'; pos = `${cs.backgroundPositionX || '50%'} ${cs.backgroundPositionY || '50%'}`; }
    const f = encuadre(W, H, nw, nh, fit, pos, a.tipo === 'img' ? 1 : escalaDe(cs));
    const L = el.offsetLeft + (el.clientLeft || 0), T = el.offsetTop + (el.clientTop || 0);
    Object.assign(a.capa.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px' });
    a.capa.querySelectorAll('.rt-marca').forEach((b) => {
      const p = DATOS[a.k].puntos.find((q) => q.n === +b.dataset.n);
      const [x, y] = f(p.x, p.y);
      const fuera = x < 4 || y < 4 || x > W - 4 || y > H - 4;
      b.hidden = fuera;
      b.style.left = x + 'px'; b.style.top = y + 'px';
    });
    a.W = W; a.H = H;
  }

  /** Resalta el rótulo n (0 = ninguno) en la imagen y en la leyenda, con su globo. */
  function activar(a, n) {
    const g = a.capa.querySelector('.rt-globo');
    a.capa.querySelectorAll('.rt-marca').forEach((b) => { const on = +b.dataset.n === n; b.classList.toggle('rt-on', on); b.setAttribute('aria-expanded', on); });
    a.leyenda.querySelectorAll('.rt-item').forEach((b) => b.classList.toggle('rt-on', +b.dataset.n === n));
    const b = n && a.capa.querySelector(`.rt-marca[data-n="${n}"]`);
    if (!n || !b || b.hidden || a.caja.classList.contains('rt-sin')) { g.hidden = true; return; }
    const p = DATOS[a.k].puntos.find((q) => q.n === n);
    g.innerHTML = `<b><span class="rt-num" aria-hidden="true">${p.n}</span> ${esc(p.nombre)}</b><span>${esc(p.texto)}</span>`;
    const W = a.W, H = a.H, x = parseFloat(b.style.left), y = parseFloat(b.style.top);
    g.style.maxWidth = Math.max(140, Math.min(280, W - 16)) + 'px';
    g.style.left = '0px'; g.style.top = '0px'; g.hidden = false;
    const gw = g.offsetWidth, gh = g.offsetHeight, m = 6, d = 22;
    let left = x < W / 2 ? x + d : x - d - gw;            // gira a la izquierda en la mitad derecha
    let top = y < H / 2 ? y + d - 8 : y - d - gh + 8;       // gira hacia arriba en la mitad inferior
    left = Math.max(m, Math.min(left, W - gw - m));
    top = Math.max(m, Math.min(top, H - gh - m));
    g.style.left = left + 'px'; g.style.top = top + 'px';
  }
  function cerrarTodo() { anfitriones.forEach((a) => { a.fijo = 0; if (a.capa) activar(a, 0); }); }

  /** Muestra u oculta marcadores y leyendas en todas las imágenes (se recuerda). */
  function mostrar(v) {
    visible = !!v;
    try { localStorage.setItem(LS, visible ? '1' : '0'); } catch (e) { /* nada */ }
    anfitriones.forEach((a) => {
      if (!a.leyenda) return;
      a.leyenda.querySelector('.rt-boton')?.setAttribute('aria-expanded', visible);
      const l = a.leyenda.querySelector('.rt-lista'); if (l) l.hidden = !visible;
      a.fijo = 0; colocar(a); activar(a, 0);
    });
  }

  /* ---------- Registro de anfitriones ---------- */
  function registrarImg(img) {
    if (vistos.has(img)) return;
    const k = clave(img.getAttribute('src')); if (!k) return;
    if (img.closest(EXCLUIR)) return;
    vistos.add(img);                                   // antes de mover: evita el bucle del observer
    const caja = document.createElement('span');
    caja.className = 'rt-caja';
    const disp = getComputedStyle(img).display;
    caja.style.display = disp === 'inline' || disp === 'inline-block' ? 'inline-block' : 'block';
    img.parentNode.insertBefore(caja, img); caja.appendChild(img);
    const a = { tipo: 'img', el: img, caja, despues: caja, k, fijo: 0 };
    anfitriones.add(a); crear(a);
    if (!img.complete) img.addEventListener('load', () => colocar(a), { once: true });
    ro && ro.observe(img);
  }
  function registrarFondo(el) {
    if (vistos.has(el) || !el.parentElement) return;
    vistos.add(el);
    const a = { tipo: 'fondo', el, caja: el.parentElement, despues: el.parentElement, k: null, fijo: 0 };
    const revisar = () => {
      const k = el.style.backgroundImage ? clave(el.style.backgroundImage) : null;
      if (k === a.k) return;
      a.k = k;
      if (!k) { a.capa?.remove(); a.leyenda?.remove(); a.capa = a.leyenda = null; return; }
      if (!a.capa) crear(a); else pintar(a);
    };
    new MutationObserver(revisar).observe(el, { attributes: true, attributeFilter: ['style'] });
    anfitriones.add(a); revisar();
    ro && ro.observe(el);
  }
  /** Busca ilustraciones rotulables dentro de raiz (por defecto todo el documento). */
  function escanear(raiz = document) {
    if (!DATOS || !raiz.querySelectorAll) return;
    if (raiz.matches?.(SEL_IMG)) registrarImg(raiz);
    raiz.querySelectorAll(SEL_IMG).forEach(registrarImg);
    FONDOS.forEach((s) => { if (raiz.matches?.(s)) registrarFondo(raiz); raiz.querySelectorAll(s).forEach(registrarFondo); });
  }
  function limpiar() {               // instancias cuyo nodo salió del documento
    anfitriones.forEach((a) => { if (!a.el.isConnected) { anfitriones.delete(a); ro && ro.unobserve(a.el); } });
  }

  function iniciar() {
    fetch(URL_DATOS).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((d) => {
      delete d._nota; DATOS = d;
      if ('ResizeObserver' in window) {
        ro = new ResizeObserver((ents) => ents.forEach((e) => anfitriones.forEach((a) => a.el === e.target && colocar(a))));
      }
      escanear(document);
      let pendiente = false;
      new MutationObserver((muts) => {
        for (const m of muts) for (const n of m.addedNodes) {
          if (n.nodeType !== 1 || (n.className && String(n.className).startsWith('rt-'))) continue;
          if (n.tagName === 'IMG' ? n.matches(SEL_IMG) : n.querySelector && (n.querySelector(SEL_IMG) || FONDOS.some((s) => n.querySelector(s)))) escanear(n);
        }
        if (!pendiente) { pendiente = true; setTimeout(() => { pendiente = false; limpiar(); }, 2000); }
      }).observe(document.body, { childList: true, subtree: true });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarTodo(); });
      document.addEventListener('click', (e) => { if (!e.target.closest('.rt-capa, .rt-leyenda')) anfitriones.forEach((a) => { if (a.fijo) { a.fijo = 0; activar(a, 0); } }); });
    }).catch(() => { /* sin datos (file:// o sin red): no se rotula */ });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();

  return { escanear, mostrar, datos: () => DATOS };
})();
