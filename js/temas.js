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
 * · Panel «🎨 Apariencia» (css/apariencia.css): tarjetas con vista previa en
 *   vivo, «Automático (según el sistema)», tamaño de letra, reducir movimiento,
 *   textos con más contraste, atajo Alt+T y «Restablecer». Preferencias en
 *   localStorage 'cv360.apariencia' = {letra:0|1|2, movimiento, texto, auto}.
 * API: Temas.aplicar(nombre), Temas.actual(), Temas.lista, Temas.siguiente(),
 *      Temas.abrirPanel()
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

  /* ---------- Preferencias de apariencia ---------- */
  const CLAVE_AP = 'cv360.apariencia';
  const LETRAS = [100, 112, 125]; // % · clases ap-letra-1 / ap-letra-2 (css/apariencia.css)
  const AP_BASE = { letra: 0, movimiento: false, texto: false, auto: false };
  let ap = { ...AP_BASE };
  try { ap = { ...AP_BASE, ...JSON.parse(localStorage.getItem(CLAVE_AP) || '{}') }; } catch { /* JSON dañado */ }
  ap.letra = Math.max(0, Math.min(LETRAS.length - 1, Number(ap.letra) || 0));
  const mqClaro = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;
  const temaSistema = () => (mqClaro?.matches ? 'claro' : 'oscuro');

  function guardarAp() {
    const vacio = !ap.letra && !ap.movimiento && !ap.texto && !ap.auto;
    try { if (vacio) localStorage.removeItem(CLAVE_AP); else localStorage.setItem(CLAVE_AP, JSON.stringify(ap)); } catch { /* modo privado */ }
  }
  function aplicarAp() {
    LETRAS.forEach((_, n) => raiz.classList.toggle(`ap-letra-${n}`, n > 0 && n === ap.letra));
    raiz.classList.toggle('ap-sin-movimiento', !!ap.movimiento);
    raiz.classList.toggle('ap-texto-fuerte', !!ap.texto);
    pintarPanel();
  }
  /** Tema que debe verse: el del sistema si «Automático»; si no, el guardado (o «Oscuro»). */
  const temaEfectivo = () => (ap.auto ? temaSistema() : (guardado() || 'oscuro'));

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
        id: 'tmTema', ico: '🎨', txt: `Apariencia: ${ap.auto ? 'Automático' : i.nombre}`,
        titulo: `Tema de color, letra y movimiento (ahora: ${i.nombre}). Atajo: Alt+T cambia a ${sig.nombre}`,
        fn: () => abrirPanel(),
      });
    }
    if (boton) {
      boton.setAttribute('aria-label', `Apariencia: tema ${ap.auto ? 'automático, ahora ' : ''}${i.nombre}. Abre el panel de apariencia`);
      boton.setAttribute('aria-haspopup', 'dialog');
    }
  }

  function siguienteId() { return ids[(ids.indexOf(actual()) + 1) % ids.length]; }

  /** Aplica un tema ('oscuro' | 'claro' | 'contraste'); guardar=false no lo recuerda. */
  function aplicar(nombre, guardar = true, vistaPrevia = false) {
    const id = ids.includes(nombre) ? nombre : 'oscuro';
    if (id === 'oscuro') raiz.removeAttribute('data-tema'); else raiz.setAttribute('data-tema', id);
    if (guardar) {
      try { localStorage.setItem(CLAVE, id); } catch { /* modo privado */ }
      if (ap.auto) { ap.auto = false; guardarAp(); } // elegir un tema a mano apaga «Automático»
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', info(id).meta);
    if (!vistaPrevia) ajustarFiguras(); // la vista previa no recarga las figuras
    ajustarGraficas();
    pintarBoton();
    pintarPanel();
    dispatchEvent(new CustomEvent('cv360:tema', { detail: { tema: id, vistaPrevia } }));
    return id;
  }
  function siguiente() {
    const id = aplicar(siguienteId());
    if (typeof App !== 'undefined' && typeof App.toast === 'function') App.toast(`🎨 Tema: ${info(id).nombre}`);
    return id;
  }

  /* ---------- Panel «🎨 Apariencia» ---------- */
  let dlg = null, previa = false, origen = null;
  const OPC = [...lista, { id: 'auto', nombre: 'Automático', ico: '🖥️' }];
  const elegidoId = () => (ap.auto ? 'auto' : actual());

  function crearPanel() {
    dlg = document.createElement('dialog');
    dlg.className = 'ap-dlg';
    dlg.id = 'apPanel';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-labelledby', 'apTitulo');
    const mini = (id) => (id === 'auto'
      ? '<span class="ap-mini auto" aria-hidden="true"><i class="m-sol"></i><i class="m-luna"></i></span>'
      : `<span class="ap-mini ${id}" aria-hidden="true"><i class="m-cab"></i><i class="m-pin"></i><i class="m-pin2"></i><i class="m-tarj"></i><i class="m-t1"></i><i class="m-t2"></i><i class="m-t3"></i><i class="m-btn"></i></span>`);
    const interr = (k, tit, des) => `<button type="button" class="ap-interr" role="switch" data-ap="${k}" aria-checked="false"><span class="ap-tx"><b>${tit}</b><small>${des}</small></span><span class="ap-riel" aria-hidden="true"></span></button>`;
    dlg.innerHTML = `
      <div class="ap-cab"><h2 id="apTitulo"><span aria-hidden="true">🎨</span> Apariencia</h2>
        <button type="button" class="ap-cerrar" data-ap="cerrar" aria-label="Cerrar el panel de apariencia">✕</button></div>
      <div class="ap-cuerpo">
        <section class="ap-sec" aria-labelledby="apSecTema"><h3 id="apSecTema">Tema de color</h3>
          <div class="ap-temas" role="radiogroup" aria-labelledby="apSecTema">
            ${OPC.map((t) => `<button type="button" class="ap-tema" role="radio" data-tema-id="${t.id}" aria-checked="false" tabindex="-1">${mini(t.id)}<span>${t.ico} ${t.id === 'auto' ? 'Automático' : t.nombre}</span></button>`).join('')}
          </div>
          <p class="ap-nota">Pase el cursor o el foco por una tarjeta para verla en vivo; haga clic para quedarse con ella. «Automático» sigue el modo claro u oscuro del sistema. Atajo: <kbd>Alt</kbd>+<kbd>T</kbd> cambia de tema.</p>
        </section>
        <section class="ap-sec" aria-labelledby="apSecLetra"><h3 id="apSecLetra">Tamaño de letra de los paneles</h3>
          <div class="ap-letra" role="group" aria-labelledby="apSecLetra">
            <button type="button" class="ap-paso chico" data-ap="menos" aria-label="Letra más pequeña">A−</button>
            <button type="button" class="ap-paso medio" data-ap="normal" aria-label="Letra normal (100 %)">A</button>
            <button type="button" class="ap-paso grande" data-ap="mas" aria-label="Letra más grande">A+</button>
            <output class="ap-valor" aria-live="polite">100 %</output>
          </div>
        </section>
        <section class="ap-sec" aria-label="Comodidad">
          <h3>Comodidad</h3>
          ${interr('movimiento', 'Reducir movimiento', 'Detiene animaciones y transiciones decorativas.')}
          ${interr('texto', 'Más contraste en los textos', 'Los textos grises se vuelven del color principal.')}
        </section>
      </div>
      <div class="ap-pie">
        <button type="button" data-ap="restablecer">↺ Restablecer apariencia</button>
        <button type="button" class="ap-listo" data-ap="cerrar">Listo</button>
      </div>`;
    document.body.appendChild(dlg);

    const tarjetas = [...dlg.querySelectorAll('.ap-tema')];
    const previsualizar = (id) => { previa = true; aplicar(id === 'auto' ? temaSistema() : id, false, true); };
    const restaurar = () => { if (!previa) return; previa = false; aplicar(temaEfectivo(), false); };
    const elegir = (id) => {
      previa = false;
      if (id === 'auto') { ap.auto = true; guardarAp(); try { localStorage.removeItem(CLAVE); } catch { /* */ } aplicar(temaSistema(), false); }
      else aplicar(id, true);
      aviso(`🎨 Tema: ${id === 'auto' ? `Automático (${info(temaSistema()).nombre})` : info(id).nombre}`);
    };
    tarjetas.forEach((b, n) => {
      const id = b.dataset.temaId;
      b.addEventListener('pointerenter', () => previsualizar(id));
      b.addEventListener('focus', () => previsualizar(id));
      b.addEventListener('click', () => elegir(id));
      b.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        tarjetas[(n + d + tarjetas.length) % tarjetas.length].focus();
      });
    });
    const grupo = dlg.querySelector('.ap-temas');
    grupo.addEventListener('pointerleave', () => { if (!grupo.contains(document.activeElement)) restaurar(); });
    grupo.addEventListener('focusout', (e) => { if (!grupo.contains(e.relatedTarget)) restaurar(); });

    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) { cerrarPanel(); return; } // clic en el fondo
      const k = e.target.closest('[data-ap]')?.dataset.ap;
      if (k === 'cerrar') cerrarPanel();
      else if (k === 'menos' || k === 'mas' || k === 'normal') {
        ap.letra = k === 'normal' ? 0 : Math.max(0, Math.min(LETRAS.length - 1, ap.letra + (k === 'mas' ? 1 : -1)));
        guardarAp(); aplicarAp();
        if (typeof UI !== 'undefined' && UI.ajustarBarra) try { UI.ajustarBarra(); } catch { /* */ }
      } else if (k === 'movimiento' || k === 'texto') { ap[k] = !ap[k]; guardarAp(); aplicarAp(); }
      else if (k === 'restablecer') restablecer();
    });
    // Foco atrapado (además del modo modal nativo) y Esc
    dlg.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = [...dlg.querySelectorAll('button:not(:disabled)')].filter((b) => b.tabIndex >= 0 && b.offsetParent !== null);
      if (!f.length) return;
      const pri = f[0], ult = f[f.length - 1];
      if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
      else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
    });
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); cerrarPanel(); });
  }

  function pintarPanel() {
    if (!dlg) return;
    const sel = elegidoId();
    dlg.querySelectorAll('.ap-tema').forEach((b) => {
      const si = b.dataset.temaId === (ap.auto ? 'auto' : (guardado() || 'oscuro'));
      b.setAttribute('aria-checked', String(si));
      b.tabIndex = si ? 0 : -1;
    });
    if (![...dlg.querySelectorAll('.ap-tema')].some((b) => b.tabIndex === 0)) dlg.querySelector(`.ap-tema[data-tema-id="${sel}"]`)?.setAttribute('tabindex', '0');
    const out = dlg.querySelector('.ap-valor'); if (out) out.textContent = `${LETRAS[ap.letra]} %`;
    const menos = dlg.querySelector('[data-ap="menos"]'), mas = dlg.querySelector('[data-ap="mas"]');
    if (menos) menos.disabled = ap.letra === 0;
    if (mas) mas.disabled = ap.letra === LETRAS.length - 1;
    dlg.querySelectorAll('.ap-interr').forEach((b) => b.setAttribute('aria-checked', String(!!ap[b.dataset.ap])));
  }

  function abrirPanel() {
    if (!dlg) crearPanel();
    origen = document.activeElement;
    pintarPanel();
    if (!dlg.open) { try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); } }
    dlg.querySelector('.ap-cerrar')?.focus();
  }
  function cerrarPanel() {
    if (!dlg) return;
    if (previa) { previa = false; aplicar(temaEfectivo(), false); }
    if (dlg.open) { try { dlg.close(); } catch { dlg.removeAttribute('open'); } }
    if (origen && document.contains(origen)) try { origen.focus(); } catch { /* */ }
  }
  function restablecer() {
    ap = { ...AP_BASE };
    guardarAp();
    try { localStorage.removeItem(CLAVE); } catch { /* */ }
    aplicarAp();
    previa = false;
    aplicar('oscuro', false);
    aviso('↺ Apariencia restablecida: tema Oscuro, letra 100 %');
  }
  function aviso(txt) { if (typeof App !== 'undefined' && typeof App.toast === 'function') App.toast(txt); }

  // Atajo Alt+T: rota Oscuro → Claro → Alto contraste
  addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyT') return;
    e.preventDefault();
    previa = false;
    siguiente();
  });
  // «Automático»: escucha los cambios del sistema
  mqClaro?.addEventListener?.('change', () => { if (ap.auto && !previa) aplicar(temaSistema(), false); });

  // Estado inicial: «Oscuro» (identidad de la app) salvo que el usuario haya elegido otro
  // o haya activado «Automático». El guion de <head> ya puso atributo y clases; aquí se confirma.
  aplicarAp();
  aplicar(temaEfectivo(), false);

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

  return { aplicar, actual, siguiente, lista, abrirPanel, cerrarPanel, restablecer };
})();
