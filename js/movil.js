/**
 * ============================================================================
 *  MÓDULO: Movil — recursos del celular (y de la tableta o el PC si los tienen)
 * ============================================================================
 *  RESPONSABILIDAD  Aprovechar lo que ofrece el dispositivo, SIEMPRE con detección
 *                   de soporte y un respaldo claro cuando no existe:
 *    · 🧭 Brújula al destino de evacuación (DeviceOrientation + GPS). Sin brújula,
 *         la flecha se orienta con el norte del MAPA (escritorio).
 *    · 💡 Pantalla encendida (Screen Wake Lock) durante el simulacro y la guía.
 *    · 📳 Vibración en los eventos clave del simulacro (inicio, cada indicación, llegada).
 *    · 📤 Compartir (Web Share; respaldo: copiar al portapapeles) la app, una ficha
 *         del mapa (p. ej. un sismo) o la ruta de evacuación simulada.
 *    · ⬇️ App instalable (manifest.webmanifest + sw.js, red primero) y uso sin señal.
 *    · ⛶ Pantalla completa (Fullscreen API; respaldo: modo «enfocar mapa»).
 *    · 📶 Conexión y 🔋 batería (si el navegador la expone) con recomendaciones.
 *  DEPENDE DE  App.toast, UI.agregarAlMenu / UI.enfoque (js/ui.js),
 *              Evacuacion.contextoMensaje() y el evento 'cv360:evac' (js/evacuacion.js),
 *              Mapa.map (js/mapa.js).
 *  PRIVACIDAD  La ubicación del GPS solo se usa en memoria para orientar la flecha:
 *              no se guarda, no se envía a la IA y nunca va en una URL.
 *  SEGURIDAD   GPS, brújula, pantalla encendida y la app sin conexión exigen
 *              «contexto seguro» (https o localhost). Por http desde la red local
 *              (http://192.168…) el navegador los bloquea: la interfaz lo explica.
 *  SUPUESTOS   La brújula da el norte MAGNÉTICO (la declinación en Cartago es de unos
 *              −3°, no se corrige). El rumbo al destino es el inicial del círculo máximo.
 * ============================================================================
 */
const Movil = (() => {
  /* Medición de rendimiento: tareas largas (> 50 ms) del hilo principal desde que carga este
     archivo. Movil.rendimiento() las resume; Movil.rendimiento(true) reinicia el conteo. */
  const tareasLargas = [];
  try { new PerformanceObserver((l) => tareasLargas.push(...l.getEntries().map((e) => e.duration))).observe({ type: 'longtask', buffered: true }); } catch { /* navegador sin longtask */ }
  function rendimiento(reiniciar = false) {
    const r = { tareas: tareasLargas.length, totalMs: Math.round(tareasLargas.reduce((a, b) => a + b, 0)), maxMs: Math.round(Math.max(0, ...tareasLargas)) };
    if (reiniciar) tareasLargas.length = 0;
    return r;
  }
  'use strict';
  const LS = 'cv360.movil';
  const pref = (() => { try { return { vibrar: true, ...JSON.parse(localStorage.getItem(LS) || '{}') }; } catch { return { vibrar: true }; } })();
  const guardar = () => { try { localStorage.setItem(LS, JSON.stringify(pref)); } catch { /* modo privado */ } };
  const $ = (id) => document.getElementById(id);
  const toast = (m, ms) => { try { App.toast(m, ms); } catch { /* sin App */ } };
  const seguro = window.isSecureContext === true;
  const esIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  const soporte = {
    seguro,
    gps: 'geolocation' in navigator,
    orientacion: 'DeviceOrientationEvent' in window,
    wake: 'wakeLock' in navigator,
    vibrar: typeof navigator.vibrate === 'function',
    compartir: typeof navigator.share === 'function',
    portapapeles: !!navigator.clipboard?.writeText,
    pantalla: !!(document.fullscreenEnabled || document.webkitFullscreenEnabled),
    sw: 'serviceWorker' in navigator && seguro,
    bateria: typeof navigator.getBattery === 'function',
  };

  /* =========================================================================
   * 1. GEOMETRÍA: rumbo y distancia (puntos [lon, lat] en grados)
   * ======================================================================= */
  const rad = (g) => (g * Math.PI) / 180, gra = (r) => (r * 180) / Math.PI;
  /** Rumbo inicial del círculo máximo de a hacia b, en grados desde el norte (0–360, horario). */
  function rumbo(a, b) {
    const f1 = rad(a[1]), f2 = rad(b[1]), dl = rad(b[0] - a[0]);
    const y = Math.sin(dl) * Math.cos(f2);
    const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
    return (gra(Math.atan2(y, x)) + 360) % 360;
  }
  /** Distancia en metros (haversine, R = 6371 km). */
  function distancia(a, b) {
    const f1 = rad(a[1]), f2 = rad(b[1]), df = f2 - f1, dl = rad(b[0] - a[0]);
    const h = Math.sin(df / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  const fmtDist = (m) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1).replace('.', ',')} km` : `${Math.round(m)} m`);
  const PUNTOS = ['norte', 'nororiente', 'oriente', 'suroriente', 'sur', 'suroccidente', 'occidente', 'noroccidente'];
  const cardinal = (g) => PUNTOS[Math.round(((g % 360) + 360) % 360 / 45) % 8];

  /* =========================================================================
   * 2. VIBRACIÓN
   * ======================================================================= */
  const PATRONES = {
    sismo: [500, 120, 500, 120, 900],      // sacudida larga: ¡agáchate, cúbrete, sujétate!
    inundacion: [250, 120, 250, 120, 250],
    indicacion: [70],                       // nueva instrucción de la guía
    llegada: [120, 60, 120, 60, 420],       // llegaste al sitio seguro
    prueba: [120, 80, 120],
  };
  function vibrar(nombre) {
    if (!pref.vibrar || !soporte.vibrar) return false;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;   // el navegador lo bloquearía
    try { return navigator.vibrate(PATRONES[nombre] || nombre); } catch { return false; }
  }

  /* =========================================================================
   * 3. PANTALLA ENCENDIDA (Wake Lock) por motivos: 'evac', 'brujula', 'manual'
   * ======================================================================= */
  const motivos = new Set();
  let candado = null;
  async function pedirCandado() {
    if (!soporte.wake || candado || !motivos.size || document.visibilityState !== 'visible') return;
    try {
      candado = await navigator.wakeLock.request('screen');
      candado.addEventListener('release', () => { candado = null; refrescarMenu(); });
    } catch { candado = null; }
    refrescarMenu();
  }
  function pantallaEncendida(motivo, on) {
    if (on) motivos.add(motivo); else motivos.delete(motivo);
    if (motivos.size) pedirCandado();
    else if (candado) { candado.release().catch(() => {}); candado = null; }
    refrescarMenu();
  }
  // El sistema libera el candado al ocultar la pestaña: se vuelve a pedir al regresar.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pedirCandado(); });

  /* =========================================================================
   * 4. COMPARTIR (Web Share → portapapeles → aviso)
   * ======================================================================= */
  const urlApp = () => `${location.origin}${location.pathname}`;   // sin parámetros ni coordenadas
  async function compartir({ title = 'Cartago Viva 360 IA', text = '', url = urlApp() } = {}) {
    if (soporte.compartir) {
      try { await navigator.share({ title, text, url }); return 'compartido'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancelado'; /* si falla, se copia */ }
    }
    const todo = [text, url].filter(Boolean).join('\n');
    if (soporte.portapapeles) {
      try { await navigator.clipboard.writeText(todo); toast('📋 Copiado: pégalo en WhatsApp, correo o donde quieras.'); return 'copiado'; } catch { /* sin permiso */ }
    }
    toast('Este navegador no permite compartir ni copiar automáticamente.');
    return 'sin-soporte';
  }
  const compartirApp = () => compartir({ text: 'Cartago Viva 360 IA: atlas vivo de Cartago con sismos, clima y ríos reales, simulacros de evacuación y una IA que maneja el mapa. Material educativo.' });
  function compartirRuta() {
    const c = typeof Evacuacion !== 'undefined' ? Evacuacion.contextoMensaje() : null;
    if (!c) { toast('Primero simula una evacuación (pestaña 🚨 Evacuar).'); return; }
    compartir({ title: 'Simulacro de evacuación', text: `🚨 Simulacro de evacuación (simulación educativa)\n${c.resumen}` });
  }

  /** Añade «📤 Compartir» a la ficha del mapa (sismo, comuna, municipio o colegio). */
  function vigilarFicha() {
    const f = $('ficha'); if (!f) return;
    const equipar = () => {
      if (f.classList.contains('oculto') || f.querySelector('.movil-compartir')) return;
      const h = f.querySelector('h3'); if (!h) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn-fantasma movil-compartir';
      b.innerHTML = '<span aria-hidden="true">📤</span> Compartir';
      b.title = 'Compartir esta ficha (WhatsApp, correo, redes…)';
      b.onclick = () => {
        const filas = [...f.querySelectorAll('dl dt')].slice(0, 7).map((dt) => `• ${dt.textContent.trim()}: ${dt.nextElementSibling?.textContent.trim() || ''}`);
        compartir({ title: h.textContent.trim(), text: [`📍 ${h.textContent.trim().replace(/\s+/g, ' ')}`, ...filas, 'Fuente: Cartago Viva 360 IA (material educativo).'].join('\n') });
      };
      (f.querySelector('.botones') || f).appendChild(b);
    };
    new MutationObserver(equipar).observe(f, { childList: true, attributes: true, attributeFilter: ['class'] });
    equipar();
  }

  /* =========================================================================
   * 5. BRÚJULA AL DESTINO DE EVACUACIÓN
   * ======================================================================= */
  const bru = { activa: false, rumboTel: null, fuente: null, ultimo: 0, absoluto: false, pos: null, precision: null, watch: null, t3: null, raf: null };
  function anguloPantalla() { return (screen.orientation && Number.isFinite(screen.orientation.angle)) ? screen.orientation.angle : (Number.isFinite(window.orientation) ? window.orientation : 0); }

  /** Convierte un evento de orientación en rumbo del teléfono (0 = norte, horario). */
  function rumboDeEvento(e) {
    let h = null;
    if (Number.isFinite(e.webkitCompassHeading)) h = e.webkitCompassHeading;                         // iOS: ya es rumbo
    else if (Number.isFinite(e.alpha) && (e.absolute || e.type === 'deviceorientationabsolute')) h = 360 - e.alpha;  // Android: alfa absoluto
    if (h == null) return null;
    return (((h + anguloPantalla()) % 360) + 360) % 360;
  }
  function alOrientar(e) {
    if (e.type === 'deviceorientation' && bru.absoluto && !Number.isFinite(e.webkitCompassHeading)) return; // ya hay datos absolutos
    const h = rumboDeEvento(e);
    if (h == null) return;
    if (e.type === 'deviceorientationabsolute') bru.absoluto = true;
    // Suavizado circular (sin saltos al cruzar 0°/360°).
    bru.rumboTel = bru.rumboTel == null ? h : (bru.rumboTel + ((((h - bru.rumboTel) % 360) + 540) % 360 - 180) * 0.25 + 360) % 360;
    bru.fuente = 'sensor'; bru.ultimo = performance.now();
    pintarBrujula();
  }
  /** Respaldo sin sensor: el «arriba» de la pantalla es el rumbo del mapa. */
  function rumboMapa() { try { return ((Mapa.map.getBearing() % 360) + 360) % 360; } catch { return 0; } }

  function destinoActual() {
    const c = typeof Evacuacion !== 'undefined' ? Evacuacion.contextoMensaje() : null;
    if (!c || !c.destino?.punto) return null;
    return { nombre: c.destino.nombre, punto: c.destino.punto, origen: c.origen?.punto || null };
  }

  function cajaBrujula() {
    let el = $('movilBrujula');
    if (el) return el;
    el = document.createElement('section');
    el.id = 'movilBrujula'; el.className = 'movil-brujula'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Brújula hacia el sitio seguro');
    el.innerHTML = `
      <div class="mb-dial" aria-hidden="true">
        <svg viewBox="-60 -60 120 120">
          <circle r="56" class="mb-aro"/>
          <g class="mb-rosa">
            ${Array.from({ length: 36 }, (_, i) => `<line y1="-56" y2="${i % 9 === 0 ? -47 : -51}" transform="rotate(${i * 10})"/>`).join('')}
            <text y="-36" class="mb-n">N</text><text x="38" y="4">E</text><text y="44">S</text><text x="-38" y="4">O</text>
          </g>
          <g class="mb-flecha"><path d="M0 -44 L13 -6 L5 -9 L5 30 L-5 30 L-5 -9 L-13 -6 Z"/></g>
          <circle r="4" class="mb-centro"/>
        </svg>
      </div>
      <div class="mb-texto">
        <small>🧭 Hacia el sitio seguro</small>
        <b class="mb-destino">—</b>
        <span class="mb-dist">—</span>
        <small class="mb-fuente" aria-live="polite"></small>
        <div class="mb-acc">
          <button type="button" class="btn-fantasma" data-mb="compartir">📤 Ruta</button>
          <button type="button" class="btn-fantasma" data-mb="cerrar" aria-label="Cerrar la brújula">✕</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('[data-mb="cerrar"]').onclick = () => brujula(false);
    el.querySelector('[data-mb="compartir"]').onclick = compartirRuta;
    return el;
  }

  function pintarBrujula() {
    if (!bru.activa) return;
    // Sin requestAnimationFrame: son pocos atributos y así responde también con la pestaña en segundo plano.
    (() => {
      const el = cajaBrujula(), d = destinoActual();
      if (!d) { el.querySelector('.mb-destino').textContent = 'Sin ruta'; el.querySelector('.mb-dist').textContent = 'Simula una evacuación primero.'; return; }
      const desde = bru.pos || d.origen;
      const usarSensor = bru.fuente === 'sensor' && performance.now() - bru.ultimo < 4000;
      const arriba = usarSensor ? bru.rumboTel : rumboMapa();
      const rDest = desde ? rumbo(desde, d.punto) : 0;
      const giro = ((rDest - arriba) % 360 + 360) % 360;
      el.querySelector('.mb-flecha').setAttribute('transform', `rotate(${giro.toFixed(1)})`);
      el.querySelector('.mb-rosa').setAttribute('transform', `rotate(${(-arriba).toFixed(1)})`);
      el.querySelector('.mb-destino').textContent = d.nombre;
      el.querySelector('.mb-dist').textContent = desde ? `${fmtDist(distancia(desde, d.punto))} al ${cardinal(rDest)} (${Math.round(rDest)}°) en línea recta` : '—';
      el.dataset.giro = giro.toFixed(1);
      el.querySelector('.mb-fuente').textContent = [
        usarSensor ? 'Brújula del teléfono: gira hasta que la flecha apunte hacia arriba y camina por la ruta.' : (soporte.seguro ? 'Sin brújula en este equipo: la flecha se orienta con el norte del mapa.' : 'Sin brújula: requiere https o localhost. La flecha usa el norte del mapa.'),
        bru.pos ? `GPS ±${Math.round(bru.precision || 0)} m.` : 'Desde el punto de partida (sin GPS).',
        'Norte magnético; sigue siempre las calles de la ruta.',
      ].join(' ');
    })();
  }

  async function brujula(on = !bru.activa) {
    const el = cajaBrujula();
    if (!on) {
      bru.activa = false; el.hidden = true;
      window.removeEventListener('deviceorientationabsolute', alOrientar);
      window.removeEventListener('deviceorientation', alOrientar);
      if (bru.watch != null) navigator.geolocation.clearWatch(bru.watch);
      bru.watch = null; bru.pos = null; clearTimeout(bru.t3);
      try { Mapa.map.off('rotate', pintarBrujula); } catch { /* sin mapa */ }
      pantallaEncendida('brujula', false);
      refrescarMenu();
      return;
    }
    if (!destinoActual()) { toast('🧭 Primero simula una evacuación (pestaña 🚨 Evacuar): la brújula apunta a su sitio seguro.'); return; }
    bru.activa = true; el.hidden = false; bru.fuente = null; bru.rumboTel = null; bru.absoluto = false;
    // iOS 13+: el permiso del sensor solo se puede pedir tras un toque (este clic).
    if (soporte.orientacion && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try { if (await DeviceOrientationEvent.requestPermission() === 'denied') toast('Sin permiso para la brújula: la flecha usará el norte del mapa.'); } catch { /* respaldo */ }
    }
    if (soporte.orientacion) {
      window.addEventListener('deviceorientationabsolute', alOrientar);
      window.addEventListener('deviceorientation', alOrientar);
    }
    try { Mapa.map.on('rotate', pintarBrujula); } catch { /* sin mapa */ }
    // Si en 3 s no llegan datos del sensor (PC, permiso negado o sin brújula), queda el respaldo.
    clearTimeout(bru.t3);
    bru.t3 = setTimeout(() => { if (bru.activa && bru.fuente !== 'sensor') { bru.fuente = 'mapa'; pintarBrujula(); } }, 3000);
    if (soporte.gps && soporte.seguro) {
      bru.watch = navigator.geolocation.watchPosition((p) => {
        bru.pos = [p.coords.longitude, p.coords.latitude]; bru.precision = p.coords.accuracy; pintarBrujula();
      }, () => { bru.pos = null; pintarBrujula(); }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
    }
    pantallaEncendida('brujula', true);
    pintarBrujula();
    refrescarMenu();
  }

  /* =========================================================================
   * 6. EVENTOS DEL SIMULACRO (js/evacuacion.js → 'cv360:evac')
   * ======================================================================= */
  let chipBrujula = null;
  function mostrarChipBrujula(on) {
    const dock = document.querySelector('.ui-dock');
    if (!dock) return;
    if (!chipBrujula) {
      chipBrujula = document.createElement('button');
      chipBrujula.type = 'button'; chipBrujula.className = 'ui-chip movil-chip-brujula'; chipBrujula.hidden = true;
      chipBrujula.innerHTML = '<span aria-hidden="true">🧭</span> Brújula';
      chipBrujula.title = 'Flecha que apunta al sitio seguro según hacia dónde mira tu teléfono';
      chipBrujula.onclick = () => brujula();
      dock.appendChild(chipBrujula);
    }
    chipBrujula.hidden = !on;
  }
  document.addEventListener('cv360:evac', (e) => {
    const t = e.detail?.tipo;
    if (t === 'inicio') { vibrar(e.detail.escenario === 'inundacion' ? 'inundacion' : 'sismo'); pantallaEncendida('evac', true); }
    else if (t === 'ruta' || t === 'recorrido') { mostrarChipBrujula(true); pantallaEncendida('evac', true); pintarBrujula(); }
    else if (t === 'guia') { pantallaEncendida('evac', true); }
    else if (t === 'llegada') { vibrar('llegada'); pantallaEncendida('evac', false); }
    else if (t === 'fin-guia') { pantallaEncendida('evac', false); }
    else if (t === 'limpiar') { pantallaEncendida('evac', false); mostrarChipBrujula(false); if (bru.activa) brujula(false); }
  });
  /** Vibración corta cada vez que la guía cambia de indicación («gira a la derecha…»). */
  function vigilarGuia() {
    const m = $('mapa'); if (!m) return;
    let ultima = '';
    new MutationObserver(() => {
      const b = document.querySelector('#evacGuia:not([hidden]) .eg-texto b');
      const t = b ? b.textContent.trim() : '';
      if (t && ultima && t !== ultima && !/^Llegaste|Buscando/.test(t)) vibrar('indicacion');
      ultima = t;
    }).observe(m, { childList: true, subtree: true });
  }

  /* =========================================================================
   * 7. PANTALLA COMPLETA Y ORIENTACIÓN
   * ======================================================================= */
  const enPantallaCompleta = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  async function pantallaCompleta(on = !enPantallaCompleta()) {
    if (!soporte.pantalla) {
      // iPhone (Safari) no la permite en páginas web: se ocultan los paneles para ver solo el mapa.
      try { UI.enfoque(on); } catch { /* sin UI */ }
      if (on) toast(esIOS ? 'En iPhone: instala la app (Compartir → «Agregar a inicio») para verla a pantalla completa.' : 'Pantalla completa no disponible: se ocultaron los paneles.', 4500);
      return;
    }
    try {
      if (on) await (document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }) ?? document.documentElement.webkitRequestFullscreen?.());
      else await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.());
    } catch { toast('El navegador no permitió la pantalla completa.'); }
  }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((ev) => document.addEventListener(ev, () => { refrescarMenu(); setTimeout(() => { try { Mapa.map.resize(); } catch { /* sin mapa */ } window.UI?.medirCabecera?.(); }, 200); }));
  // Al girar el teléfono: el mapa y la cabecera se recalculan.
  const alGirar = () => setTimeout(() => { try { Mapa.map.resize(); } catch { /* sin mapa */ } try { UI.medirCabecera(); } catch { /* sin UI */ } pintarBrujula(); }, 300);
  screen.orientation?.addEventListener?.('change', alGirar);
  window.addEventListener('orientationchange', alGirar);

  /* =========================================================================
   * 8. CONEXIÓN Y BATERÍA
   * ======================================================================= */
  function pildoraRed() {
    let p = $('movilRed');
    if (!p) {
      p = document.createElement('div');
      p.id = 'movilRed'; p.className = 'movil-red'; p.setAttribute('role', 'status'); p.hidden = true;
      p.innerHTML = '📴 <b>Sin conexión.</b> La app sigue con lo guardado; el mapa satelital, los datos en vivo y la IA necesitan red. Emergencias: <b>123</b>.';
      document.body.appendChild(p);
    }
    return p;
  }
  function alCambiarRed() {
    pildoraRed().hidden = navigator.onLine;
    if (navigator.onLine) toast('📶 Conexión recuperada.');
    refrescarMenu();
  }
  window.addEventListener('online', alCambiarRed);
  window.addEventListener('offline', alCambiarRed);

  const bat = { nivel: null, cargando: null, avisada: false };
  async function vigilarBateria() {
    if (!soporte.bateria) return;
    try {
      const b = await navigator.getBattery();
      const leer = () => {
        bat.nivel = b.level; bat.cargando = b.charging;
        if (bat.nivel <= 0.2 && !bat.cargando && !bat.avisada) {
          bat.avisada = true;
          toast(`🔋 Batería al ${Math.round(bat.nivel * 100)} %: baja el brillo y cierra otras apps; guárdala para emergencias (llamar al 123, avisar a tu familia).`, 7000);
        }
        refrescarMenu();
      };
      ['levelchange', 'chargingchange'].forEach((ev) => b.addEventListener(ev, leer));
      leer();
    } catch { /* no expuesta */ }
  }

  /* =========================================================================
   * 9. APP INSTALABLE Y SIN CONEXIÓN (service worker: red primero)
   * ======================================================================= */
  let promptInstalar = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptInstalar = e; refrescarMenu(); });
  window.addEventListener('appinstalled', () => { promptInstalar = null; toast('✅ App instalada: ábrela desde tu pantalla de inicio.'); refrescarMenu(); });
  async function instalar() {
    if (promptInstalar) {
      promptInstalar.prompt();
      try { await promptInstalar.userChoice; } catch { /* cancelado */ }
      promptInstalar = null; refrescarMenu(); return;
    }
    if (instalada()) toast('La app ya está instalada.');
    else if (esIOS) toast('En iPhone o iPad: toca Compartir (□↑) y luego «Agregar a inicio».', 6000);
    else if (!seguro) toast('Para instalarla, ábrela con https (o en localhost).', 5000);
    else toast('Usa el menú del navegador: «Instalar app» o «Agregar a la pantalla de inicio».', 5000);
  }
  async function registrarSW() {
    if (!soporte.sw || localStorage.getItem('cv360.sw') === 'off') return null;
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      // Precaché tolerante: lo que la página ya cargó (incluye data/) queda disponible sin señal.
      // Rendimiento: solo en la PRIMERA visita (aún sin control del SW; después la red-primero ya
      // guarda lo que pasa), cuando el navegador esté en reposo y sin archivos pesados (> 1,5 MB,
      // video, modelos 3D, wasm): no compite con la carga inicial ni con las simulaciones.
      const enviar = () => {
        if (navigator.serviceWorker.controller && sessionStorage.getItem('cv360.pre')) return;
        try { sessionStorage.setItem('cv360.pre', '1'); } catch { /* privado */ }
        const urls = performance.getEntriesByType('resource')
          .filter((r) => (r.encodedBodySize || 0) < 1.5e6 && !/\.(mp4|webm|mp3|ogg|glb|gltf|wasm|zip|hdr|ktx2?)(\?|$)/i.test(r.name))
          .map((r) => r.name).concat([urlApp(), new URL('index.html', location.href).href]);
        (reg.active || navigator.serviceWorker.controller)?.postMessage({ tipo: 'precache', urls });
      };
      const enReposo = () => (window.requestIdleCallback ? requestIdleCallback(enviar, { timeout: 20000 }) : setTimeout(enviar, 3000));
      const tras = (ms) => (document.readyState === 'complete' ? setTimeout(enReposo, ms) : addEventListener('load', () => setTimeout(enReposo, ms), { once: true }));
      if (reg.active) tras(8000); else navigator.serviceWorker.ready.then(() => tras(8000));
      return reg;
    } catch (e) { console.warn('Service worker no registrado:', e.message); return null; }
  }
  /** Interruptor de seguridad: quita el modo sin conexión y borra su caché. */
  async function desactivarSinConexion() {
    try { localStorage.setItem('cv360.sw', 'off'); } catch { /* privado */ }
    try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch { /* sin SW */ }
    try { for (const k of await caches.keys()) if (k.startsWith('cv360-') && k !== CACHE_OFF) await caches.delete(k); } catch { /* sin caché */ }
    toast('Modo sin conexión desactivado y caché borrada.');
  }
  async function activarSinConexion() { try { localStorage.removeItem('cv360.sw'); } catch { /* privado */ } await registrarSW(); toast('Modo sin conexión activado.'); }

  /* =========================================================================
   * 9b. «DESCARGAR PARA USAR SIN INTERNET» (paquete de offline-manifest.json)
   *  Lee la lista de archivos y su tamaño, pide confirmación, los guarda en la
   *  caché 'cv360-offline' (la usa sw.js) con barra de progreso y botón Cancelar.
   *  Formatos aceptados de offline-manifest.json: [ "ruta", … ] · [ {ruta|url|path|src, bytes|tamano|size}, … ]
   *  · { archivos|files|recursos: [ … ], total_bytes|total?, version|fecha? }.
   * ======================================================================= */
  const LS_OFF = 'cv360.offline';
  const CACHE_OFF = 'cv360-offline';
  const estadoOff = () => { try { return JSON.parse(localStorage.getItem(LS_OFF) || 'null'); } catch { return null; } };
  const fmtBytes = (b) => (b == null ? '¿?' : b >= 1e9 ? `${(b / 1e9).toFixed(2).replace('.', ',')} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1e3))} kB`);
  const fmtFecha = (t) => new Date(t).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function textoOff() {
    const e = estadoOff();
    if (!e?.fecha) return 'Descargar para usar sin internet';
    return e.fallos ? `Paquete sin conexión incompleto (${fmtFecha(e.fecha)})` : `Disponible sin conexión ✓ (${fmtFecha(e.fecha)})`;
  }
  async function leerManifiesto() {
    let r;
    try { r = await fetch('offline-manifest.json', { cache: 'no-cache' }); } catch { return { error: 'No se pudo leer la lista de archivos (¿sin conexión?).' }; }
    if (!r.ok) return { error: 'El paquete sin conexión aún no está preparado (falta offline-manifest.json en el servidor).' };
    let m; try { m = await r.json(); } catch { return { error: 'offline-manifest.json no es un JSON válido.' }; }
    const lista = Array.isArray(m) ? m : (m.archivos || m.files || m.recursos || []);
    const base = lista.map((x) => (typeof x === 'string' ? { url: x, bytes: null } : { url: x.ruta || x.url || x.path || x.src, bytes: Number(x.bytes ?? x.tamano ?? x.size) || null })).filter((x) => x.url);
    const archivos = await sumarExtras(base);
    const suma = archivos.reduce((a, x) => a + (x.bytes || 0), 0);
    const total = archivos.length === base.length ? (Number(m.total_bytes ?? m.total) || suma || null) : (suma || null);
    return { archivos, total, version: m.version || m.fecha || null };
  }
  /* Archivos que SIEMPRE van en el paquete aunque offline-manifest.json no los liste
     (módulos nuevos). Antes de incluirlos se comprueba que existan (HEAD): un 404 no entra. */
  const EXTRA_OFFLINE = [
    'data/puentes.geojson', 'data/rios.geojson', 'data/perimetro_urbano.geojson', 'data/espacio_publico.geojson',
    'data/paleo_costas.json', 'js/sena-segura.js', 'css/sena-segura.css', 'js/pangea3d.js', 'css/pangea3d.css',
    'css/credito.css', 'js/centro-avisos.js', 'css/centro-avisos.css', 'js/viva-chat.js', 'css/viva-chat.css',
    'js/mapa-colombia.js', 'css/mapa-colombia.css', 'css/ia-config.css', 'js/ia-config.js',
    'js/movil.js', 'sw.js', 'manifest.webmanifest', 'img/icono-192.png', 'img/icono-512.png', 'img/icono-mascara-512.png',
  ];
  async function sumarExtras(archivos) {
    const ya = new Set(archivos.map((a) => new URL(a.url, location.href).href));
    const nuevos = await Promise.all(EXTRA_OFFLINE.filter((u) => !ya.has(new URL(u, location.href).href)).map(async (u) => {
      try {
        const r = await fetch(u, { method: 'HEAD', cache: 'no-cache', headers: { 'X-CV360-Descarga': '1' } });
        return r.ok ? { url: u, bytes: Number(r.headers.get('content-length')) || null } : null;
      } catch { return null; }
    }));
    return archivos.concat(nuevos.filter(Boolean));
  }
  let descarga = null;   // { ctl: AbortController }
  function cajaOff() {
    let p = $('mvOffline');
    if (p) return p;
    p = document.createElement('div');
    p.id = 'mvOffline'; p.className = 'mv-fondo'; p.hidden = true;
    p.innerHTML = `<section class="mv-panel vidrio" role="dialog" aria-modal="true" aria-labelledby="mvOffTit">
      <header><h2 id="mvOffTit">📥 Usar sin internet</h2><button type="button" class="ui-ico" data-off="cerrar" aria-label="Cerrar">✕</button></header>
      <p class="nota">En un sismo o una inundación puede caerse internet. Descarga ahora el mapa, los datos y las librerías para que la app funcione <b>sin señal</b> en este equipo. La IA y los datos en vivo seguirán necesitando conexión.</p>
      <p class="mv-off-estado" aria-live="polite">Revisando…</p>
      <div class="mv-off-barra" hidden><i></i></div>
      <p class="mv-off-detalle fuente-pie"></p>
      <div class="botones">
        <button type="button" class="btn" data-off="descargar" hidden>📥 Descargar</button>
        <button type="button" class="btn-fantasma" data-off="cancelar" hidden>⏹ Cancelar</button>
        <button type="button" class="btn-fantasma" data-off="borrar" hidden>🗑️ Borrar paquete</button>
      </div>
      <p class="fuente-pie">Se guarda solo en este navegador (Cache Storage). Usa wifi si el paquete es grande.</p>
    </section>`;
    document.body.appendChild(p);
    p.addEventListener('click', (e) => {
      if (e.target === p) { if (!descarga) p.hidden = true; return; }
      const a = e.target.closest('[data-off]')?.dataset.off; if (!a) return;
      if (a === 'cerrar') { descarga?.ctl.abort(); p.hidden = true; }
      else if (a === 'descargar') ejecutarDescarga();
      else if (a === 'cancelar') descarga?.ctl.abort();
      else if (a === 'borrar') borrarPaquete();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !p.hidden && !descarga) p.hidden = true; });
    return p;
  }
  let manifiesto = null;
  async function descargarSinConexion() {
    const p = cajaOff(), est = p.querySelector('.mv-off-estado'), det = p.querySelector('.mv-off-detalle');
    const btn = (k) => p.querySelector(`[data-off="${k}"]`);
    p.hidden = false; btn('descargar').hidden = true; btn('cancelar').hidden = true;
    const e = estadoOff();
    btn('borrar').hidden = !e;
    if (!('caches' in window) || !seguro) { est.textContent = 'Este navegador no permite guardar la app sin conexión (requiere https o localhost).'; return; }
    est.textContent = 'Revisando la lista de archivos…'; det.textContent = '';
    manifiesto = await leerManifiesto();
    if (manifiesto.error) { est.textContent = `ℹ️ ${manifiesto.error}`; if (e) det.textContent = `Último paquete: ${e.archivos} archivo(s), ${fmtBytes(e.bytes)}, ${fmtFecha(e.fecha)}.`; return; }
    if (!manifiesto.archivos.length) { est.textContent = 'ℹ️ La lista del paquete está vacía.'; return; }
    est.innerHTML = `${e?.fecha ? `<b>${textoOff()}</b><br>` : ''}Paquete${manifiesto.version ? ` ${manifiesto.version}` : ''}: <b>${manifiesto.archivos.length} archivos</b> · <b>${manifiesto.total ? fmtBytes(manifiesto.total) : 'tamaño no indicado'}</b>. ¿Descargar${e ? ' de nuevo' : ''}?`;
    btn('descargar').hidden = false;
    btn('descargar').focus({ preventScroll: true });
  }
  async function ejecutarDescarga() {
    const p = cajaOff(), est = p.querySelector('.mv-off-estado'), det = p.querySelector('.mv-off-detalle'), barra = p.querySelector('.mv-off-barra');
    const btn = (k) => p.querySelector(`[data-off="${k}"]`);
    if (!manifiesto?.archivos?.length || descarga) return;
    const ctl = new AbortController(); descarga = { ctl };
    btn('descargar').hidden = true; btn('borrar').hidden = true; btn('cancelar').hidden = false; barra.hidden = false;
    pantallaEncendida('descarga', true);
    const cache = await caches.open(CACHE_OFF);
    const lista = manifiesto.archivos, total = manifiesto.total || 0;
    let hechos = 0, bytes = 0, fallos = 0, i = 0;
    const pintar = () => {
      const frac = total ? Math.min(1, bytes / total) : hechos / lista.length;
      barra.querySelector('i').style.width = `${(frac * 100).toFixed(1)}%`;
      est.textContent = `Descargando… ${hechos} de ${lista.length} archivos (${Math.round(frac * 100)} %)`;
      det.textContent = `${fmtBytes(bytes)}${total ? ` de ${fmtBytes(total)}` : ''}${fallos ? ` · ${fallos} con error` : ''}`;
    };
    const trabajador = async () => {
      while (i < lista.length && !ctl.signal.aborted) {
        const a = lista[i++];
        try {
          const url = new URL(a.url, location.href).href;
          // La cabecera le indica a sw.js que no la guarde por su cuenta (evita duplicar espacio).
          const propio = new URL(url).origin === location.origin;   // a un CDN no se le añade la cabecera (evita CORS)
          const r = await fetch(url, { signal: ctl.signal, cache: 'no-cache', ...(propio ? { headers: { 'X-CV360-Descarga': '1' } } : {}) });
          if (!r.ok) throw new Error(r.status);
          const blob = await r.clone().blob();
          await cache.put(url, r);
          bytes += a.bytes || blob.size;
        } catch (err) { if (ctl.signal.aborted) break; fallos++; }
        hechos++; pintar();
      }
    };
    pintar();
    await Promise.all(Array.from({ length: 4 }, trabajador));
    pantallaEncendida('descarga', false);
    btn('cancelar').hidden = true; descarga = null;
    if (ctl.signal.aborted) {
      est.textContent = `⏹ Descarga cancelada (${hechos} de ${lista.length}). Lo descargado se conserva; puedes continuar luego.`;
      btn('descargar').hidden = false; btn('descargar').textContent = '📥 Continuar';
    } else {
      try { localStorage.setItem(LS_OFF, JSON.stringify({ fecha: Date.now(), archivos: hechos - fallos, bytes, fallos, version: manifiesto.version })); } catch { /* privado */ }
      est.innerHTML = fallos ? `⚠️ Terminó con ${fallos} archivo(s) sin descargar. Puedes intentar de nuevo.` : `✅ <b>${textoOff()}</b>`;
      btn('descargar').hidden = !fallos; btn('descargar').textContent = '📥 Reintentar';
      btn('borrar').hidden = false;
      toast(fallos ? '⚠️ Paquete sin conexión incompleto.' : '✅ La app quedó disponible sin conexión en este equipo.');
    }
    refrescarMenu();
  }
  async function borrarPaquete() {
    try { await caches.delete(CACHE_OFF); } catch { /* sin caché */ }
    try { localStorage.removeItem(LS_OFF); } catch { /* privado */ }
    toast('Paquete sin conexión borrado.');
    refrescarMenu();
    descargarSinConexion();
  }

  /* =========================================================================
   * 10. MENÚ «⋯ › Este dispositivo» Y PANEL DE RECURSOS
   * ======================================================================= */
  function refrescarMenu() {
    if (typeof UI === 'undefined' || !UI.agregarAlMenu) return;
    const instalar_b = UI.agregarAlMenu({ id: 'mvInstalar', ico: '⬇️', txt: 'Instalar app', titulo: 'Instalar Cartago Viva como app (funciona sin señal tras la primera visita)', fn: instalar });
    if (instalar_b) instalar_b.hidden = instalada();
    UI.agregarAlMenu({ id: 'mvOfflineBtn', ico: estadoOff()?.fecha && !estadoOff()?.fallos ? '✅' : '📥', txt: textoOff(), titulo: 'Guardar mapa, datos y librerías en este equipo para usar la app aunque se caiga internet', fn: descargarSinConexion });
    UI.agregarAlMenu({ id: 'mvPantalla', ico: enPantallaCompleta() ? '🗗' : '⛶', txt: enPantallaCompleta() ? 'Salir de pantalla completa' : 'Pantalla completa', fn: () => pantallaCompleta() });
    UI.agregarAlMenu({ id: 'mvBrujula', ico: '🧭', txt: bru.activa ? 'Cerrar la brújula' : 'Brújula al sitio seguro', titulo: 'Flecha hacia el destino del simulacro según hacia dónde mira el teléfono', fn: () => brujula() });
    UI.agregarAlMenu({ id: 'mvCompartir', ico: '📤', txt: 'Compartir la app', fn: compartirApp });
    UI.agregarAlMenu({ id: 'mvRecursos', ico: '📱', txt: 'Recursos del celular', titulo: 'GPS, brújula, vibración, batería, conexión y modo sin señal', fn: abrirPanel });
    if ($('mvPanel') && !$('mvPanel').hidden) pintarPanel();
  }

  function filaPanel(ico, nombre, estado, ok, boton = '') {
    return `<li class="${ok === true ? 'ok' : ok === false ? 'no' : 'medio'}"><span class="mv-ico" aria-hidden="true">${ico}</span><div><b>${nombre}</b><small>${estado}</small></div>${boton}</li>`;
  }
  async function pintarPanel() {
    const ul = document.querySelector('#mvPanel .mv-lista'); if (!ul) return;
    const sinSeg = 'requiere https o localhost';
    let cache = 'sin datos';
    try { const ks = (await caches.keys()).filter((k) => k.startsWith('cv360-')); let n = 0; for (const k of ks) n += (await (await caches.open(k)).keys()).length; cache = n ? `${n} archivo(s) guardados para usar sin señal` : 'aún vacía'; } catch { /* sin caché */ }
    const swActivo = !!navigator.serviceWorker?.controller;
    ul.innerHTML = [
      filaPanel('🔒', 'Contexto seguro', seguro ? 'Sí: los sensores pueden funcionar.' : 'No (http): GPS, brújula, pantalla encendida y modo sin señal están bloqueados. Abre la app con https.', seguro),
      filaPanel(navigator.onLine ? '📶' : '📴', 'Conexión', navigator.onLine ? 'En línea.' : 'Sin conexión: se usa lo guardado.', navigator.onLine),
      filaPanel('🔋', 'Batería', bat.nivel == null ? 'El navegador no la informa.' : `${Math.round(bat.nivel * 100)} %${bat.cargando ? ' · cargando' : ''}${bat.nivel <= 0.2 && !bat.cargando ? ' · ahorra batería para emergencias' : ''}`, bat.nivel == null ? null : bat.nivel > 0.2 || bat.cargando),
      filaPanel('📡', 'GPS', !soporte.gps ? 'No disponible.' : seguro ? 'Disponible (pide permiso al usarlo en Evacuar o Avisar).' : `Bloqueado: ${sinSeg}.`, soporte.gps && seguro),
      filaPanel('🧭', 'Brújula', !soporte.orientacion ? 'Este navegador no tiene sensor de orientación.' : bru.fuente === 'sensor' ? `Activa: rumbo ${Math.round(bru.rumboTel)}° (${cardinal(bru.rumboTel)}).` : 'Se prueba al abrirla; en PC usa el norte del mapa.', soporte.orientacion ? (bru.fuente === 'sensor' ? true : null) : false, '<button type="button" class="btn-fantasma" data-mv="brujula">Abrir</button>'),
      filaPanel('📳', 'Vibración', !soporte.vibrar ? 'No disponible (iPhone no la permite en la web).' : pref.vibrar ? 'Activa en el simulacro.' : 'Desactivada.', soporte.vibrar ? pref.vibrar : false, soporte.vibrar ? `<button type="button" class="btn-fantasma" data-mv="vibrar">${pref.vibrar ? 'Apagar' : 'Encender'}</button><button type="button" class="btn-fantasma" data-mv="probar-vib">Probar</button>` : ''),
      filaPanel('💡', 'Pantalla encendida', !soporte.wake ? (seguro ? 'No disponible en este navegador.' : `Bloqueada: ${sinSeg}.`) : candado ? 'Activa: la pantalla no se apagará.' : 'Se activa sola durante el simulacro y la guía.', soporte.wake ? (candado ? true : null) : false, soporte.wake ? `<button type="button" class="btn-fantasma" data-mv="wake">${motivos.has('manual') ? 'Soltar' : 'Mantener'}</button>` : ''),
      filaPanel('📤', 'Compartir', soporte.compartir ? 'Menú nativo del sistema.' : soporte.portapapeles ? 'Se copia al portapapeles.' : 'No disponible.', soporte.compartir || soporte.portapapeles, '<button type="button" class="btn-fantasma" data-mv="compartir">Probar</button>'),
      filaPanel('⛶', 'Pantalla completa', soporte.pantalla ? (enPantallaCompleta() ? 'Activa.' : 'Disponible.') : 'No disponible: se usa «Enfocar mapa».', soporte.pantalla, '<button type="button" class="btn-fantasma" data-mv="pantalla">Alternar</button>'),
      filaPanel('📥', 'Paquete sin internet', estadoOff()?.fecha ? `${textoOff()} · ${estadoOff().archivos} archivo(s), ${fmtBytes(estadoOff().bytes)}.` : 'Aún no descargado: mapa, datos y librerías para usar la app sin señal.', estadoOff()?.fecha ? true : null, '<button type="button" class="btn-fantasma" data-mv="offline">Abrir</button>'),
      filaPanel('⬇️', 'App instalable y sin señal', !soporte.sw ? (seguro ? 'Este navegador no admite modo sin conexión.' : `Bloqueado: ${sinSeg}.`) : `${instalada() ? 'Instalada. ' : ''}${swActivo ? 'Modo sin conexión activo' : 'Modo sin conexión en preparación'} · caché: ${cache}.`, soporte.sw ? swActivo : false, soporte.sw ? (localStorage.getItem('cv360.sw') === 'off' ? '<button type="button" class="btn-fantasma" data-mv="sw-on">Activar</button>' : '<button type="button" class="btn-fantasma" data-mv="sw-off">Borrar caché</button>') : ''),
    ].join('');
  }
  function abrirPanel() {
    let p = $('mvPanel');
    if (!p) {
      p = document.createElement('div');
      p.id = 'mvPanel'; p.className = 'mv-fondo'; p.hidden = true;
      p.innerHTML = `<section class="mv-panel vidrio" role="dialog" aria-modal="true" aria-labelledby="mvTitulo">
        <header><h2 id="mvTitulo">📱 Recursos del celular</h2><button type="button" class="ui-ico" data-mv="cerrar" aria-label="Cerrar">✕</button></header>
        <p class="nota">Lo que este dispositivo y este navegador permiten usar. Todo es opcional y nada se guarda fuera del equipo.</p>
        <ul class="mv-lista"></ul>
        <p class="fuente-pie">Brújula: norte magnético (declinación ≈ −3° en Cartago, sin corregir). En iPhone la brújula pide permiso al primer toque.</p>
      </section>`;
      document.body.appendChild(p);
      p.addEventListener('click', (e) => {
        if (e.target === p) { p.hidden = true; return; }
        const a = e.target.closest('[data-mv]')?.dataset.mv; if (!a) return;
        if (a === 'cerrar') p.hidden = true;
        else if (a === 'brujula') { p.hidden = true; brujula(true); }
        else if (a === 'vibrar') { pref.vibrar = !pref.vibrar; guardar(); }
        else if (a === 'probar-vib') { if (!vibrar('prueba')) toast('El equipo no vibró (sin motor o bloqueado por el navegador).'); }
        else if (a === 'wake') pantallaEncendida('manual', !motivos.has('manual'));
        else if (a === 'compartir') compartirApp();
        else if (a === 'offline') { p.hidden = true; descargarSinConexion(); }
        else if (a === 'pantalla') pantallaCompleta();
        else if (a === 'sw-off') desactivarSinConexion().then(pintarPanel);
        else if (a === 'sw-on') activarSinConexion().then(pintarPanel);
        setTimeout(pintarPanel, 250);
      });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !p.hidden) p.hidden = true; });
    }
    p.hidden = false;
    pintarPanel();
    p.querySelector('[data-mv="cerrar"]').focus({ preventScroll: true });
  }

  /* =========================================================================
   * 11. ARRANQUE
   * ======================================================================= */
  function iniciar() {
    refrescarMenu();
    vigilarFicha();
    vigilarGuia();
    vigilarBateria();
    if (!navigator.onLine) pildoraRed().hidden = false;
    // En pantallas angostas MapLibre abre los créditos del mapa y tapan media pantalla:
    // se recogen al inicio (siguen a un toque en ⓘ).
    const recogerCreditos = () => document.querySelectorAll('.maplibregl-ctrl-attrib.maplibregl-compact-show').forEach((d) => { d.classList.remove('maplibregl-compact-show'); d.removeAttribute('open'); });
    [1500, 4000, 8000].forEach((t) => setTimeout(recogerCreditos, t));
    if (document.readyState === 'complete') registrarSW(); else window.addEventListener('load', () => registrarSW());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();

  return { rendimiento, descargarSinConexion, estadoSinConexion: estadoOff, soporte, rumbo, distancia, vibrar, pantallaEncendida, compartir, compartirApp, compartirRuta, brujula, pantallaCompleta, instalar, abrirPanel, desactivarSinConexion, _rumboDeEvento: rumboDeEvento };
})();
