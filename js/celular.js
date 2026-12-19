/**
 * ============================================================================
 *  MÓDULO: Celular — instalar la app y desplazarse cómodo con el dedo
 * ============================================================================
 *  1. 📲 INSTALAR: botón visible «Instalar app» (si aún no está instalada) que abre una
 *     ventana con el camino de cada equipo:
 *       · Android / Chrome / Edge: el aviso nativo de instalación (Movil.instalar()).
 *       · iPhone / iPad (Safari): pasos Compartir → «Agregar a inicio».
 *       · APK firmada y programas de Windows, si están publicados en descargas/.
 *       · En el PC, el código QR para abrirla en el celular.
 *     El botón se puede ocultar (✕) y vuelve a la semana; siempre queda en el menú ⋯.
 *  ⌨️ TECLADO: en pantallas táctiles, botón para apagar o encender el teclado del celular
 *     dentro de la app ('cv360.teclado' = 'off' | 'on').
 *  2. 👆 DESPLAZAMIENTO: las franjas que se deslizan de lado muestran un borde que se
 *     desvanece (señal de que hay más) y se pueden arrastrar también con el ratón; las
 *     zonas largas muestran «⇡ Arriba» al bajar mucho.
 *  No guarda datos personales: solo 'cv360.instalar.oculto' (fecha) en localStorage.
 * ============================================================================
 */
const Celular = (() => {
  /* ---------- 0. ¿Celular, tableta o PC? ¿Android, iPhone/iPad o Windows? ----------
     Se marca en <html>: data-equipo="celular|tableta|pc", data-so="android|ios|windows|mac|linux|otro",
     data-orientacion="vertical|horizontal" y data-tactil="si|no". Se recalcula al girar o
     cambiar el tamaño. Criterio: el lado corto de la pantalla (no el ancho de la ventana)
     y si el puntero principal es el dedo, así un celular horizontal sigue siendo celular. */
  function detectarEquipo() {
    const ua = navigator.userAgent || '';
    const iPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    const so = /android/i.test(ua) ? 'android' : (/iphone|ipad|ipod/i.test(ua) || iPadOS) ? 'ios'
      : /windows/i.test(ua) ? 'windows' : /mac os/i.test(ua) ? 'mac' : /linux|cros/i.test(ua) ? 'linux' : 'otro';
    // Un portátil con pantalla táctil usa sobre todo el touchpad (puntero fino): sigue siendo PC.
    const dedo = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && (so === 'android' || so === 'ios'));
    const corto = Math.min(screen.width || innerWidth, screen.height || innerHeight);
    const uaMovil = /mobi|iphone|ipod|android.+mobile/i.test(ua) || navigator.userAgentData?.mobile === true;
    let equipo;
    if (dedo && (uaMovil || corto < 600)) equipo = 'celular';
    else if (dedo && corto < 1100) equipo = 'tableta';
    else equipo = innerWidth < 600 ? 'celular' : innerWidth < 1024 && dedo ? 'tableta' : 'pc';
    const h = document.documentElement;
    h.dataset.equipo = equipo;
    h.dataset.so = so;
    h.dataset.tactil = dedo ? 'si' : 'no';
    h.dataset.orientacion = innerHeight >= innerWidth ? 'vertical' : 'horizontal';
    /* Alto real visible (la barra del navegador del celular cambia el alto): --cel-alto. */
    h.style.setProperty('--cel-alto', `${(window.visualViewport?.height || innerHeight)}px`);
    return { equipo, so, tactil: dedo, orientacion: h.dataset.orientacion };
  }
  let equipoActual = detectarEquipo();
  const reDetectar = () => {
    const antes = equipoActual.equipo + equipoActual.orientacion;
    equipoActual = detectarEquipo();
    if (antes !== equipoActual.equipo + equipoActual.orientacion) window.dispatchEvent(new CustomEvent('cv360:equipo', { detail: equipoActual }));
  };
  window.addEventListener('resize', reDetectar);
  window.addEventListener('orientationchange', () => setTimeout(reDetectar, 250));
  window.visualViewport?.addEventListener('resize', reDetectar);

  const CLAVE = 'cv360.instalar.oculto';
  const SEMANA = 7 * 24 * 3600 * 1000;
  const esIOS = equipoActual.so === 'ios';
  const esAndroid = equipoActual.so === 'android';
  const tactil = matchMedia('(pointer: coarse)').matches;
  const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let hayAviso = false;
  window.addEventListener('beforeinstallprompt', () => { hayAviso = true; pintarBoton(); });
  window.addEventListener('appinstalled', () => { hayAviso = false; pintarBoton(); cerrar(); });

  const DESCARGAS = [
    { ruta: 'descargas/cartago-viva-360-ia.apk', ico: '🤖', txt: 'APK para Android (firmada)', nota: 'Al abrirla, Android pedirá permitir «instalar apps de esta fuente».' },
    { ruta: 'descargas/cartago-viva-360-ia-instalador.exe', ico: '🪟', txt: 'Instalador para Windows', nota: 'Si aparece «Windows protegió su PC»: «Más información» → «Ejecutar de todas formas».' },
    { ruta: 'descargas/cartago-viva-360-ia-portable.exe', ico: '💼', txt: 'Versión portable para Windows', nota: 'No se instala: se abre con doble clic, incluso desde una USB.' },
  ];
  async function existe(ruta) {
    try { const r = await fetch(ruta, { method: 'HEAD', cache: 'no-store' }); return r.ok && !/text\/html/.test(r.headers.get('content-type') || ''); } catch { return false; }
  }

  /* ---------- 1. Botón y ventana de instalación ---------- */
  let boton = null, ventana = null;
  function oculto() { try { return Date.now() - Number(localStorage.getItem(CLAVE) || 0) < SEMANA; } catch { return false; } }
  /* Barra flotante: [📲 Instalar app ✕] (si falta instalar) y [⌨️] (en pantallas táctiles). */
  function pintarBoton() {
    const conInstalar = !instalada() && !oculto() && (tactil || hayAviso);
    if (!conInstalar && !tactil) { boton?.remove(); boton = null; return; }
    if (!boton) {
      boton = document.createElement('div');
      boton.className = 'cel-barra';
      boton.innerHTML = `<div class="cel-instalar">
          <button type="button" class="cel-instalar-b" aria-haspopup="dialog">📲 Instalar app</button>
          <button type="button" class="cel-instalar-x" aria-label="Ocultar el botón de instalar por una semana">✕</button></div>
        <button type="button" class="cel-teclado" aria-pressed="true"></button>`;
      boton.querySelector('.cel-instalar-b').addEventListener('click', abrir);
      boton.querySelector('.cel-instalar-x').addEventListener('click', () => { try { localStorage.setItem(CLAVE, String(Date.now())); } catch { /* privado */ } pintarBoton(); });
      boton.querySelector('.cel-teclado').addEventListener('pointerdown', (e) => e.preventDefault()); // no robar el foco del campo
      boton.querySelector('.cel-teclado').addEventListener('click', () => teclado(!tecladoOn()));
      document.body.appendChild(boton);
    }
    boton.querySelector('.cel-instalar').hidden = !conInstalar;
    boton.querySelector('.cel-teclado').hidden = !tactil;
    pintarTeclado();
    ubicarBoton();
  }

  /* ---------- ⌨️ Teclado del celular: encender / apagar ----------
     Una página web no manda sobre el teclado del sistema; lo que sí puede es pedir que NO
     aparezca en sus propios campos (inputmode="none") y cerrarlo quitando el foco. Apagado,
     se puede tocar, desplazar y mirar sin que el teclado tape la pantalla. */
  const CLAVE_TEC = 'cv360.teclado';
  const CAMPOS = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=color]):not([type=file]), textarea, [contenteditable="true"]';
  function tecladoOn() { try { return localStorage.getItem(CLAVE_TEC) !== 'off'; } catch { return true; } }
  function aplicarTeclado() {
    const on = tecladoOn();
    document.querySelectorAll(CAMPOS).forEach((c) => {
      if (on) {
        if (c.dataset.celIm !== undefined) { if (c.dataset.celIm) c.setAttribute('inputmode', c.dataset.celIm); else c.removeAttribute('inputmode'); delete c.dataset.celIm; }
      } else if (c.dataset.celIm === undefined) {
        c.dataset.celIm = c.getAttribute('inputmode') || '';
        c.setAttribute('inputmode', 'none');
      }
    });
  }
  function pintarTeclado() {
    const b = boton?.querySelector('.cel-teclado'); if (!b) return;
    const on = tecladoOn();
    b.textContent = on ? '⌨️ Teclado' : '⌨️̸ Sin teclado';
    b.classList.toggle('cel-apagado', !on);
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Apagar el teclado del celular en esta app (para desplazarte y mirar sin que tape la pantalla)' : 'Encender el teclado del celular para escribir';
  }
  function teclado(on) {
    try { localStorage.setItem(CLAVE_TEC, on ? 'on' : 'off'); } catch { /* privado */ }
    aplicarTeclado(); pintarTeclado();
    const activo = document.activeElement;
    if (!on) {
      if (activo && activo.matches?.(CAMPOS)) activo.blur();
      toast('⌨️ Teclado apagado: toca y desplázate sin que aparezca. Vuelve a tocar el botón para escribir.');
    } else {
      const campo = (activo && activo.matches?.(CAMPOS)) ? activo : document.querySelector('.vc-form textarea, .vc-form input, #panelInferior form input, form input[type=text], textarea');
      if (campo && campo.getClientRects().length) { campo.blur(); setTimeout(() => campo.focus(), 30); }
      toast('⌨️ Teclado encendido.');
    }
  }
  function toast(t) { try { if (typeof App !== 'undefined' && App.toast) App.toast(t, 3500); } catch { /* sin aviso */ } }
  /* Centrado bajo la franja de indicadores (o la cabecera), libre de los controles del mapa. */
  function ubicarBoton() {
    if (!boton) return;
    // Bajo los indicadores; si están plegados u ocultos, bajo la cabecera (con su tirador ▴).
    const ind = document.querySelector('.indicadores'), cab = document.querySelector('.barra');
    const ref = ind && ind.getClientRects().length ? ind : cab;
    const b = ref ? ref.getBoundingClientRect().bottom + (ref === cab ? 8 : 0) : 70;
    boton.style.top = `${Math.round(b + 8)}px`;
    /* En el celular: a la derecha del panel «Capas», en columna, sin tapar los controles del mapa. */
    const capas = document.getElementById('panelCapas');
    const angosto = innerWidth < 640 && capas && capas.getClientRects().length;
    boton.classList.toggle('cel-columna', !!angosto);
    boton.style.left = angosto ? `${Math.round(capas.getBoundingClientRect().right + 8)}px` : '';
  }

  async function abrir() {
    cerrar();
    const seguro = window.isSecureContext;
    ventana = document.createElement('div');
    ventana.className = 'cel-velo';
    ventana.innerHTML = `
      <section class="cel-ventana" role="dialog" aria-modal="true" aria-labelledby="celTit">
        <header class="cel-cab"><h2 id="celTit">📲 Instalar Cartago Viva 360 IA</h2>
          <button type="button" class="cel-cerrar" aria-label="Cerrar">✕</button></header>
        <div class="cel-cuerpo">
          ${instalada() ? '<p class="cel-ok">✅ Ya la estás usando como app instalada.</p>' : ''}
          <p class="cel-intro">Queda como un ícono en tu pantalla de inicio, abre a pantalla completa y, después de la primera visita, <b>funciona sin señal</b> (mapa, datos guardados, juegos y simulaciones).</p>
          <div class="cel-opcion ${esIOS ? 'cel-oculta' : ''}">
            <h3>🤖 Android · 🖥️ PC (Chrome o Edge)</h3>
            <button type="button" class="cel-accion" data-cel="nativo" ${seguro ? '' : 'disabled'}>⬇️ Instalar ahora</button>
            <ol class="cel-pasos">
              <li>Si no aparece el aviso: abre el menú <b>⋮</b> del navegador.</li>
              <li>Toca <b>«Instalar aplicación»</b> o <b>«Agregar a la pantalla de inicio»</b>.</li>
              <li>Confirma con <b>«Instalar»</b>. El ícono queda en tu pantalla de inicio.</li>
            </ol>
          </div>
          <div class="cel-opcion ${esAndroid ? 'cel-oculta' : ''}">
            <h3>🍎 iPhone o iPad (Safari)</h3>
            <ol class="cel-pasos">
              <li>Abre esta página en <b>Safari</b>.</li>
              <li>Toca <b>Compartir</b> <span class="cel-ico" aria-hidden="true">⬆︎</span> (abajo en iPhone, arriba en iPad).</li>
              <li>Desliza y toca <b>«Agregar a inicio»</b>, luego <b>«Agregar»</b>.</li>
            </ol>
          </div>
          <div class="cel-opcion cel-descargas" hidden><h3>📦 Descargas</h3><ul></ul></div>
          <div class="cel-opcion cel-qr ${tactil ? 'cel-oculta' : ''}">
            <h3>📷 Ábrela en tu celular</h3>
            <p>Escanea con la cámara:</p>
            <img src="docs/qr/qr_github.png" alt="Código QR con el enlace de la app" width="150" height="150" loading="lazy">
          </div>
          ${seguro ? '' : '<p class="cel-aviso">⚠️ Para instalarla, la página debe abrirse con <b>https</b> (por ejemplo, desde el enlace de GitHub Pages) o en localhost.</p>'}
          <p class="cel-pie">Instalar es gratis y no pide cuentas ni permisos especiales. Para quitarla, mantén presionado el ícono → «Desinstalar».</p>
        </div>
      </section>`;
    ventana.addEventListener('click', (e) => { if (e.target === ventana || e.target.closest('.cel-cerrar')) cerrar(); });
    ventana.querySelector('[data-cel="nativo"]')?.addEventListener('click', () => { if (typeof Movil !== 'undefined') Movil.instalar(); });
    document.addEventListener('keydown', alTeclear);
    document.body.appendChild(ventana);
    ventana.querySelector('.cel-cerrar').focus();
    const lista = ventana.querySelector('.cel-descargas ul');
    const hay = [];
    for (const d of DESCARGAS) if (await existe(d.ruta)) hay.push(d);
    if (hay.length && ventana) {
      lista.innerHTML = hay.map((d) => `<li><a class="cel-accion" href="${d.ruta}" download>${d.ico} ${d.txt}</a><small>${d.nota}</small></li>`).join('');
      lista.parentElement.hidden = false;
    }
  }
  function alTeclear(e) { if (e.key === 'Escape') cerrar(); }
  function cerrar() { if (!ventana) return; ventana.remove(); ventana = null; document.removeEventListener('keydown', alTeclear); }

  /* ---------- 2. Desplazamiento cómodo ---------- */
  const franjas = new WeakSet();
  function marcarFranjas() {
    document.querySelectorAll('.indicadores, .em-indice, [role="tablist"], .ci-tabla-envoltura, #accionesBarra, .sugerencias, .acciones-ia, .cel-x').forEach((el) => {
      const sobra = el.scrollWidth > el.clientWidth + 8 && /auto|scroll/.test(getComputedStyle(el).overflowX);
      el.classList.toggle('cel-desliza', sobra);
      if (!sobra) return;
      bordes(el);
      if (franjas.has(el)) return;
      franjas.add(el);
      el.addEventListener('scroll', () => bordes(el), { passive: true });
      arrastrable(el);
    });
  }
  function bordes(el) {
    el.classList.toggle('cel-ini', el.scrollLeft > 4);
    el.classList.toggle('cel-fin', el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }
  /* Arrastrar con el ratón (en el celular el dedo ya desliza de forma nativa). */
  function arrastrable(el) {
    let x0 = 0, s0 = 0, activo = false, movido = false;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button !== 0) return; activo = true; movido = false; x0 = e.clientX; s0 = el.scrollLeft; });
    window.addEventListener('pointermove', (e) => { if (!activo) return; const dx = e.clientX - x0; if (Math.abs(dx) > 5) { movido = true; el.scrollLeft = s0 - dx; el.classList.add('cel-arrastrando'); } });
    window.addEventListener('pointerup', () => { if (!activo) return; activo = false; el.classList.remove('cel-arrastrando'); });
    el.addEventListener('click', (e) => { if (movido) { e.preventDefault(); e.stopPropagation(); movido = false; } }, true);
    /* Rueda del ratón: si la franja solo se desplaza de lado, la rueda vertical la mueve de lado. */
    el.addEventListener('wheel', (e) => {
      if (el.scrollWidth <= el.clientWidth + 4 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (el.scrollHeight > el.clientHeight + 4) return;
      const antes = el.scrollLeft;
      el.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 32 : 1);
      if (el.scrollLeft !== antes) e.preventDefault();
    }, { passive: false });
  }

  /* «⇡ Arriba» para la zona larga que se está leyendo. */
  let arriba = null, zona = null, tArriba = 0;
  function alDesplazar(e) {
    const el = e.target === document ? null : e.target;
    if (!el || !(el instanceof Element) || el.clientHeight < 260 || el.closest('.maplibregl-map')) return;
    if (el.scrollHeight < el.clientHeight * 2.2) return;
    zona = el;
    if (!arriba) {
      arriba = document.createElement('button');
      arriba.type = 'button';
      arriba.className = 'cel-arriba';
      arriba.textContent = '⇡ Arriba';
      arriba.setAttribute('aria-label', 'Volver al principio de esta sección');
      arriba.addEventListener('click', () => { zona?.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); ocultarArriba(); });
      document.body.appendChild(arriba);
    }
    const r = el.getBoundingClientRect();
    arriba.style.left = `${Math.round(r.right - 14)}px`;
    arriba.style.top = `${Math.round(Math.min(r.bottom, innerHeight) - 14)}px`;
    arriba.classList.toggle('cel-visible', el.scrollTop > 600);
    clearTimeout(tArriba);
    tArriba = setTimeout(ocultarArriba, 4000);
  }
  function ocultarArriba() { arriba?.classList.remove('cel-visible'); }

  let tAjuste = 0;
  function iniciar() {
    pintarBoton();
    aplicarTeclado();
    new MutationObserver(() => { if (!tecladoOn()) aplicarTeclado(); }).observe(document.body, { childList: true, subtree: true });
    marcarFranjas();
    document.addEventListener('scroll', alDesplazar, { capture: true, passive: true });
    window.addEventListener('resize', () => { marcarFranjas(); pintarBoton(); ubicarBoton(); clearTimeout(tAjuste); tAjuste = setTimeout(() => { try { UI.ajustarBarra(); } catch { /* sin cabecera */ } marcarFranjas(); }, 200); });
    document.addEventListener('click', () => setTimeout(marcarFranjas, 400), true);
    setInterval(() => { marcarFranjas(); ubicarBoton(); }, 3000);
    /* Si cambia el ancho (ventana, giro, vista del navegador), la cabecera vuelve a medirse:
       fila completa, solo iconos con desplazamiento horizontal o menú «⋯». */
    let anchoPrevio = innerWidth;
    new ResizeObserver(() => {
      if (innerWidth === anchoPrevio) return;
      anchoPrevio = innerWidth;
      // Se mide dos veces: la cabecera reacomoda los botones de modo justo después del cambio.
      const ajustar = () => { try { UI.ajustarBarra(); } catch { /* sin cabecera */ } marcarFranjas(); ubicarBoton(); };
      ajustar(); requestAnimationFrame(() => requestAnimationFrame(ajustar)); setTimeout(ajustar, 400);
    }).observe(document.documentElement);
    try { if (typeof UI !== 'undefined' && UI.agregarAlMenu) UI.agregarAlMenu({ id: 'celInstalar', ico: '📲', txt: 'Instalar en el celular o PC', titulo: 'Cómo instalar la app en Android, iPhone o Windows', fn: abrir }); } catch { /* menú no disponible */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  return { abrir, cerrar, marcarFranjas, teclado, tecladoOn, equipo: () => ({ ...equipoActual }) };
})();
