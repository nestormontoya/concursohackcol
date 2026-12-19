/**
 * ============================================================================
 *  MÓDULO: Respuestas — ventana grande para leer las respuestas de VIVA IA
 * ============================================================================
 *  RESPONSABILIDAD  Dar a cada respuesta del chat una barra con
 *                     ⤢ abrir en ventana · 📋 copiar · 🔊 leer en voz alta
 *                   y una ventana modal grande, pensada para proyectar en clase:
 *                     · se mueve arrastrando la cabecera y se estira por la esquina;
 *                     · se MINIMIZA a una píldora flotante y se RESTAURA con un clic;
 *                     · se CIERRA con ✕, con Esc o con clic fuera;
 *                     · recorre el historial de respuestas (◀ ▶);
 *                     · cambia el tamaño de la letra (A− A+);
 *                     · permite seguir preguntando sin salir de la ventana.
 *                   Si el usuario activa «Abrir respuestas en ventana grande»,
 *                   cada respuesta nueva se abre sola en la ventana.
 *  DEPENDENCIAS     App.preguntar (para las preguntas de seguimiento).
 *  ALMACENAMIENTO   localStorage 'cv360.respuestas' → { auto: bool, letra: px }
 *                   El historial vive solo en memoria: no se guarda nada de
 *                   lo conversado.
 *  QUIÉN LA LLAMA   App.preguntar(): esperando() → accion() → registrar() | fallo()
 * ============================================================================
 */
const Respuestas = (() => {
  const LS = 'cv360.respuestas';
  const LETRA = { min: 14, max: 26, paso: 2, inicial: 17 };

  /** Historial de la sesión: { pregunta, html, modelo, acciones[], hora } */
  const historial = [];
  let actual = -1;               // índice que muestra la ventana
  let estado = 'cerrada';        // 'cerrada' | 'abierta' | 'minimizada'
  let esperandoRespuesta = null; // pregunta en curso, si la hay
  let prefs = { auto: false, letra: LETRA.inicial };
  let ventana, pildora;          // elementos del DOM (se crean una sola vez)

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const textoPlano = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.innerText.replace(/\n{3,}/g, '\n\n').trim(); };
  const guardarPrefs = () => localStorage.setItem(LS, JSON.stringify(prefs));

  /* ------------------------------------------------------------------------
   * 1. CONSTRUCCIÓN DEL DOM (ventana, píldora e interruptor del chat)
   * ---------------------------------------------------------------------- */
  function construir() {
    ventana = document.createElement('div');
    ventana.className = 'rv-fondo';
    ventana.hidden = true;
    ventana.innerHTML = `
      <section class="rv-caja" role="dialog" aria-modal="true" aria-labelledby="rvTitulo">
        <header class="rv-cab" title="Arrastra para mover la ventana">
          <span class="rv-logo">✨</span>
          <div class="rv-tit"><b id="rvTitulo">VIVA IA responde</b><small id="rvPregunta"></small></div>
          <div class="rv-herr">
            <span class="rv-grupo">
              <button data-rv="ant" title="Respuesta anterior" aria-label="Respuesta anterior">◀</button>
              <span id="rvPos" class="rv-pos"></span>
              <button data-rv="sig" title="Respuesta siguiente" aria-label="Respuesta siguiente">▶</button>
            </span>
            <span class="rv-grupo">
              <button data-rv="menos" title="Letra más pequeña" aria-label="Letra más pequeña">A−</button>
              <button data-rv="mas" title="Letra más grande" aria-label="Letra más grande">A+</button>
            </span>
            <button data-rv="copiar" title="Copiar la respuesta" aria-label="Copiar la respuesta">📋</button>
            <button data-rv="voz" title="Leer en voz alta" aria-label="Leer en voz alta">🔊</button>
            <button data-rv="min" title="Minimizar" aria-label="Minimizar">—</button>
            <button data-rv="cerrar" class="rv-x" title="Cerrar (Esc)" aria-label="Cerrar">✕</button>
          </div>
        </header>
        <div class="rv-acciones" id="rvAcciones"></div>
        <article class="rv-cuerpo" id="rvCuerpo" tabindex="0"></article>
        <footer class="rv-pie">
          <small id="rvModelo"></small>
          <form id="rvForm" autocomplete="off">
            <textarea id="rvTxt" rows="1" placeholder="Sigue preguntando aquí… (Enter para enviar)"></textarea>
            <button type="submit" class="btn" aria-label="Enviar pregunta">➤</button>
          </form>
        </footer>
      </section>`;
    document.body.appendChild(ventana);

    pildora = document.createElement('div');
    pildora.className = 'rv-pildora';
    pildora.hidden = true;
    pildora.innerHTML = `
      <button class="rv-restaurar" title="Restaurar la ventana"><span class="rv-logo">✨</span><span id="rvPildoraTxt"></span><i class="rv-nueva" hidden>nueva</i></button>
      <button class="rv-x" data-rv="cerrar" title="Cerrar" aria-label="Cerrar">✕</button>`;
    document.body.appendChild(pildora);

    // Interruptor y botón de historial, justo encima de la caja de texto del chat.
    const barra = document.createElement('div');
    barra.className = 'rv-barra-chat';
    barra.innerHTML = `
      <label title="Cada respuesta nueva se abrirá en una ventana grande"><input type="checkbox" id="rvAuto"> Abrir respuestas en ventana grande</label>
      <button type="button" id="rvAbrirUltima" class="btn-fantasma" title="Abrir la última respuesta en la ventana grande" disabled>⤢ Ventana</button>`;
    document.getElementById('formChat').before(barra);
  }

  /* ------------------------------------------------------------------------
   * 2. MOSTRAR, MINIMIZAR, RESTAURAR, CERRAR
   * ---------------------------------------------------------------------- */
  function pintar() {
    const r = historial[actual];
    const cuerpo = document.getElementById('rvCuerpo');
    cuerpo.style.fontSize = `${prefs.letra}px`;
    document.getElementById('rvPos').textContent = historial.length ? `${actual + 1}/${historial.length}` : '';
    ventana.querySelector('[data-rv="ant"]').disabled = actual <= 0;
    ventana.querySelector('[data-rv="sig"]').disabled = actual >= historial.length - 1;

    if (esperandoRespuesta && actual === historial.length) {
      // Pregunta en curso (todavía no está en el historial).
      document.getElementById('rvPregunta').textContent = esperandoRespuesta;
      document.getElementById('rvAcciones').innerHTML = '';
      cuerpo.innerHTML = '<div class="rv-pensando"><i></i><i></i><i></i><span>VIVA IA está pensando y actuando sobre el mapa…</span></div>';
      document.getElementById('rvModelo').textContent = '';
      return;
    }
    if (!r) return;
    document.getElementById('rvPregunta').textContent = r.pregunta;
    document.getElementById('rvAcciones').innerHTML = r.acciones.map((a) => `<span>${esc(a)}</span>`).join('');
    cuerpo.innerHTML = r.html;
    cuerpo.scrollTop = 0;
    document.getElementById('rvModelo').textContent = `VIVA IA · ${r.modelo} · ${r.hora} · puede equivocarse: verifica en las fuentes citadas`;
  }

  function abrir(i = historial.length - 1) {
    if (!historial.length && !esperandoRespuesta) return;
    actual = Math.max(0, Math.min(i, esperandoRespuesta ? historial.length : historial.length - 1));
    estado = 'abierta';
    ventana.hidden = false;
    pildora.hidden = true;
    pildora.querySelector('.rv-nueva').hidden = true;
    centrar();
    pintar();
    document.getElementById('rvCuerpo').focus({ preventScroll: true });
  }

  function minimizar() {
    if (estado !== 'abierta') return;
    detenerVoz();
    estado = 'minimizada';
    ventana.hidden = true;
    const r = historial[actual];
    document.getElementById('rvPildoraTxt').textContent = (r?.pregunta || esperandoRespuesta || 'VIVA IA').slice(0, 48);
    pildora.hidden = false;
  }

  function cerrar() {
    detenerVoz();
    estado = 'cerrada';
    ventana.hidden = true;
    pildora.hidden = true;
  }

  /** Centra la caja en la pantalla (al abrir) salvo que el usuario ya la haya movido. */
  function centrar() {
    const caja = ventana.querySelector('.rv-caja');
    if (caja.dataset.movida) return;
    const r = caja.getBoundingClientRect();
    caja.style.left = `${Math.max(0, (window.innerWidth - r.width) / 2)}px`;
    caja.style.top = `${Math.max(0, (window.innerHeight - r.height) / 2)}px`;
  }

  /* ------------------------------------------------------------------------
   * 3. HERRAMIENTAS: copiar, voz, tamaño de letra, arrastre
   * ---------------------------------------------------------------------- */
  async function copiar(r, boton) {
    if (!r) return;
    const texto = `Pregunta: ${r.pregunta}\n\n${textoPlano(r.html)}\n\n— VIVA IA · Cartago Viva 360 IA (${r.modelo})`;
    try { await navigator.clipboard.writeText(texto); boton.textContent = '✔'; }
    catch { boton.textContent = '✖'; }
    setTimeout(() => { boton.textContent = '📋'; }, 1400);
  }

  function detenerVoz() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    document.querySelectorAll('[data-rv="voz"].hablando').forEach((b) => b.classList.remove('hablando'));
  }

  /** Lee en voz alta con la voz en español del navegador (sin servicios externos). */
  function leer(r, boton) {
    if (!r || !('speechSynthesis' in window)) return;
    if (boton.classList.contains('hablando')) { detenerVoz(); return; }
    detenerVoz();
    const u = new SpeechSynthesisUtterance(textoPlano(r.html));
    const voces = speechSynthesis.getVoices();
    u.voice = voces.find((v) => /es[-_](CO|419|MX|US)/i.test(v.lang)) || voces.find((v) => /^es/i.test(v.lang)) || null;
    u.lang = u.voice?.lang || 'es-CO';
    u.rate = 1;
    u.onend = u.onerror = () => boton.classList.remove('hablando');
    boton.classList.add('hablando');
    speechSynthesis.speak(u);
  }

  function letra(delta) {
    prefs.letra = Math.max(LETRA.min, Math.min(LETRA.max, prefs.letra + delta));
    guardarPrefs();
    document.getElementById('rvCuerpo').style.fontSize = `${prefs.letra}px`;
  }

  /** Arrastre de la ventana por la cabecera (no en pantallas pequeñas). */
  function habilitarArrastre() {
    const caja = ventana.querySelector('.rv-caja');
    const cab = ventana.querySelector('.rv-cab');
    cab.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || window.innerWidth < 700) return;
      const r = caja.getBoundingClientRect();
      const dx = e.clientX - r.left, dy = e.clientY - r.top;
      cab.setPointerCapture(e.pointerId);
      const mover = (ev) => {
        caja.dataset.movida = '1';
        caja.style.left = `${Math.max(8 - r.width + 80, Math.min(window.innerWidth - 80, ev.clientX - dx))}px`;
        caja.style.top = `${Math.max(8, Math.min(window.innerHeight - 60, ev.clientY - dy))}px`;
      };
      const soltar = () => { cab.removeEventListener('pointermove', mover); cab.removeEventListener('pointerup', soltar); };
      cab.addEventListener('pointermove', mover);
      cab.addEventListener('pointerup', soltar);
    });
    // Doble clic en la cabecera: vuelve al centro.
    cab.addEventListener('dblclick', (e) => { if (e.target.closest('button')) return; delete caja.dataset.movida; centrar(); });
  }

  /* ------------------------------------------------------------------------
   * 4. EVENTOS
   * ---------------------------------------------------------------------- */
  function conectarEventos() {
    ventana.addEventListener('click', (e) => {
      if (e.target === ventana) { minimizar(); return; } // clic fuera: minimiza (no se pierde)
      const b = e.target.closest('[data-rv]'); if (!b) return;
      const r = historial[actual];
      ({
        ant: () => { if (actual > 0) { actual--; detenerVoz(); pintar(); } },
        sig: () => { if (actual < historial.length - 1) { actual++; detenerVoz(); pintar(); } },
        menos: () => letra(-LETRA.paso),
        mas: () => letra(+LETRA.paso),
        copiar: () => copiar(r, b),
        voz: () => leer(r, b),
        min: minimizar,
        cerrar,
      })[b.dataset.rv]?.();
    });
    pildora.querySelector('.rv-restaurar').onclick = () => abrir(actual);
    pildora.querySelector('[data-rv="cerrar"]').onclick = cerrar;

    const form = document.getElementById('rvForm'), txt = document.getElementById('rvTxt');
    form.onsubmit = (e) => { e.preventDefault(); const t = txt.value.trim(); if (!t) return; txt.value = ''; App.preguntar(t); };
    txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

    const auto = document.getElementById('rvAuto');
    auto.checked = prefs.auto;
    auto.onchange = () => { prefs.auto = auto.checked; guardarPrefs(); };
    document.getElementById('rvAbrirUltima').onclick = () => abrir();

    document.addEventListener('keydown', (e) => {
      if (estado !== 'abierta') return;
      if (e.key === 'Escape') { e.stopPropagation(); cerrar(); }
      else if (e.target.id !== 'rvTxt' && e.key === 'ArrowLeft') ventana.querySelector('[data-rv="ant"]').click();
      else if (e.target.id !== 'rvTxt' && e.key === 'ArrowRight') ventana.querySelector('[data-rv="sig"]').click();
    }, true);
    habilitarArrastre();
  }

  /* ------------------------------------------------------------------------
   * 5. API PÚBLICA (la usa App.preguntar)
   * ---------------------------------------------------------------------- */
  function conectar() {
    try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(LS) || '{}') }; } catch { /* preferencias por defecto */ }
    construir();
    conectarEventos();
  }

  /** Se envió una pregunta: si la ventana está abierta, muestra «pensando». */
  function esperando(pregunta) {
    esperandoRespuesta = pregunta;
    if (estado === 'abierta' || prefs.auto) abrir(historial.length);
    else if (estado === 'minimizada') document.getElementById('rvPildoraTxt').textContent = `⏳ ${pregunta.slice(0, 44)}`;
  }

  /** VIVA IA ejecutó una acción sobre el mapa (se muestra como etiqueta). */
  function accion(etq) {
    if (estado !== 'abierta' || !esperandoRespuesta) return;
    document.getElementById('rvAcciones').insertAdjacentHTML('beforeend', `<span>${esc(etq)}</span>`);
  }

  /**
   * Llegó una respuesta. Se guarda en el historial, se le pone la barra de
   * herramientas a la burbuja del chat y, si corresponde, se abre la ventana.
   */
  function registrar({ pregunta, html, modelo, acciones = [] }, burbuja) {
    esperandoRespuesta = null;
    historial.push({ pregunta, html, modelo, acciones, hora: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) });
    const i = historial.length - 1;
    document.getElementById('rvAbrirUltima').disabled = false;

    if (burbuja) {
      const barra = document.createElement('div');
      barra.className = 'rv-barra-msg';
      barra.innerHTML = `
        <button data-a="ampliar" title="Abrir en ventana grande">⤢ Ampliar</button>
        <button data-a="copiar" title="Copiar la respuesta">📋</button>
        <button data-a="voz" data-rv="voz" title="Leer en voz alta">🔊</button>`;
      barra.onclick = (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'ampliar') abrir(i);
        else if (b.dataset.a === 'copiar') copiar(historial[i], b);
        else leer(historial[i], b);
      };
      burbuja.appendChild(barra);
    }

    if (estado === 'abierta' || prefs.auto) abrir(i);
    else if (estado === 'minimizada') {
      actual = i;
      document.getElementById('rvPildoraTxt').textContent = pregunta.slice(0, 48);
      pildora.querySelector('.rv-nueva').hidden = false;
    }
  }

  /** La pregunta falló: si la ventana esperaba, muestra el aviso allí también. */
  function fallo(mensaje) {
    if (!esperandoRespuesta) return;
    const pregunta = esperandoRespuesta;
    esperandoRespuesta = null;
    if (estado === 'abierta') {
      document.getElementById('rvPregunta').textContent = pregunta;
      document.getElementById('rvCuerpo').innerHTML = `<p>No pude responder: <code>${esc(String(mensaje).slice(0, 220))}</code></p><p>Revisa la clave en <b>⚙️ IA</b> o prueba otro proveedor.</p>`;
      actual = historial.length; // fuera del historial: las flechas llevan a las anteriores
      ventana.querySelector('[data-rv="ant"]').disabled = !historial.length;
    }
  }

  return { conectar, esperando, accion, registrar, fallo, abrir, minimizar, cerrar, get historial() { return historial.slice(); } };
})();
