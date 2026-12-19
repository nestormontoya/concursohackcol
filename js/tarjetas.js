/**
 * ============================================================================
 *  MÓDULO: Tarjetas — indicadores arrastrables y colapsables
 * ============================================================================
 *  RESPONSABILIDAD  Cada tarjeta de la franja de indicadores (sismos, El Niño,
 *                   clima, río) se puede:
 *                     · ARRASTRAR a cualquier sitio de la pantalla (ratón o dedo);
 *                     · COLAPSAR a solo su cifra con ▾ y expandir de nuevo;
 *                     · devolver a su lugar con doble clic o con ↺.
 *                   Un botón ⊟ pliega o despliega todas a la vez.
 *  CÓMO             Al soltarla por primera vez la tarjeta pasa a <body> con
 *                   posición fija (la franja usa transform, y un hijo «fixed»
 *                   de un elemento transformado no se posiciona en la pantalla).
 *  ALMACENAMIENTO   localStorage 'cv360.tarjetas' → { id: { left, top, plegada } }
 *                   Solo posición y plegado: ningún dato personal.
 * ============================================================================
 */
const Tarjetas = (() => {
  const LS = 'cv360.tarjetas';
  const UMBRAL_PX = 5;               // movimiento mínimo para que un clic cuente como arrastre
  const leer = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };
  const guardar = (id, cambio) => { const t = leer(); t[id] = { ...t[id], ...cambio }; localStorage.setItem(LS, JSON.stringify(t)); };

  let franja = null;

  function soltarEnPantalla(card, left, top) {
    if (card.parentElement !== document.body) document.body.appendChild(card);
    card.classList.add('suelta');
    const w = card.offsetWidth, h = card.offsetHeight;
    left = Math.min(Math.max(4, left), innerWidth - w - 4);
    top = Math.min(Math.max(4, top), innerHeight - h - 4);
    Object.assign(card.style, { left: `${left}px`, top: `${top}px` });
    return { left, top };
  }

  function devolver(card) {
    card.classList.remove('suelta');
    card.style.left = card.style.top = '';
    // Vuelve a su orden original dentro de la franja.
    const hermanos = [...franja.querySelectorAll('.ind')];
    const sig = hermanos.find((h) => +h.dataset.orden > +card.dataset.orden);
    franja.insertBefore(card, sig || null);
    guardar(card.id, { left: null, top: null });
    actualizarBotonOrden();
  }

  function plegar(card, si) {
    card.classList.toggle('plegada', si);
    card.querySelector('[data-plegar]').textContent = si ? '▸' : '▾';
    card.querySelector('[data-plegar]').title = si ? 'Expandir' : 'Colapsar';
    guardar(card.id, { plegada: si });
  }

  function actualizarBotonOrden() {
    const b = document.getElementById('indOrdenar');
    if (b) b.hidden = !document.querySelector('.ind.suelta');
  }

  function preparar(card, i) {
    card.dataset.orden = i;
    const ctrl = document.createElement('span');
    ctrl.className = 'ind-ctrl';
    ctrl.innerHTML = '<button data-plegar title="Colapsar">▾</button><button data-volver title="Devolver a su lugar">↺</button>';
    card.appendChild(ctrl);
    card.title = 'Arrastra para mover · ▾ colapsa · doble clic la devuelve a su lugar';
    ctrl.querySelector('[data-plegar]').onclick = (e) => { e.stopPropagation(); plegar(card, !card.classList.contains('plegada')); };
    ctrl.querySelector('[data-volver]').onclick = (e) => { e.stopPropagation(); devolver(card); };
    card.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) devolver(card); });

    // Arrastre con Pointer Events (ratón, dedo y lápiz). El movimiento se escucha en la
    // ventana mientras el botón está oprimido: un gesto rápido sale de la tarjeta al instante.
    let a = null;
    const mover = (e) => {
      if (!a || e.pointerId !== a.id) return;
      if (!a.movio) {
        if (Math.hypot(e.clientX - a.x0, e.clientY - a.y0) < UMBRAL_PX) return;
        a.movio = true;
        card.classList.add('moviendo');
      }
      e.preventDefault();
      soltarEnPantalla(card, e.clientX - a.dx, e.clientY - a.dy);
    };
    const fin = (e) => {
      if (!a || e.pointerId !== a.id) return;
      removeEventListener('pointermove', mover, true);
      removeEventListener('pointerup', fin, true);
      removeEventListener('pointercancel', fin, true);
      if (a.movio) {
        card.classList.remove('moviendo');
        guardar(card.id, { left: parseFloat(card.style.left), top: parseFloat(card.style.top) });
        actualizarBotonOrden();
      }
      a = null;
    };
    card.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      const r = card.getBoundingClientRect();
      a = { x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, movio: false, id: e.pointerId };
      addEventListener('pointermove', mover, true);
      addEventListener('pointerup', fin, true);
      addEventListener('pointercancel', fin, true);
    });

    // Estado guardado.
    const t = leer()[card.id] || {};
    if (t.plegada) plegar(card, true);
    if (t.left != null) requestAnimationFrame(() => soltarEnPantalla(card, t.left, t.top));
  }

  function conectar() {
    franja = document.querySelector('.indicadores');
    if (!franja) return;
    const cards = [...franja.querySelectorAll('.ind')];
    cards.forEach(preparar);

    // Botones de la franja: plegar todas y devolver todas a su sitio.
    const barra = document.createElement('div');
    barra.className = 'ind-barra';
    barra.innerHTML = '<button id="indTodas" title="Colapsar o expandir todas las tarjetas">⊟</button><button id="indOrdenar" title="Devolver todas las tarjetas a su lugar" hidden>↺</button>';
    franja.prepend(barra);
    document.getElementById('indTodas').onclick = () => {
      const todas = document.querySelectorAll('.ind');
      const plegarTodas = [...todas].some((c) => !c.classList.contains('plegada'));
      todas.forEach((c) => plegar(c, plegarTodas));
      document.getElementById('indTodas').textContent = plegarTodas ? '⊞' : '⊟';
    };
    document.getElementById('indOrdenar').onclick = () => document.querySelectorAll('.ind.suelta').forEach(devolver);
    actualizarBotonOrden();
    // Si la ventana cambia de tamaño, las tarjetas sueltas no se salen de la pantalla.
    addEventListener('resize', () => document.querySelectorAll('.ind.suelta').forEach((c) => soltarEnPantalla(c, parseFloat(c.style.left), parseFloat(c.style.top))));
  }

  return { conectar };
})();
