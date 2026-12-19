/* ============================================================================
 *  Cartago Viva 360 IA · SeñaSegura · HISTORIETA, MINI JUEGOS, LABORATORIO
 *  GEOTÉCNICO Y DICCIONARIO DE EMERGENCIAS
 * ----------------------------------------------------------------------------
 *  Responsabilidad  Contenido lúdico de SeñaSegura (se pinta solo cuando el
 *                   usuario abre la pestaña correspondiente):
 *                     · historieta(cont)  Sami viaja de Cartago a Pereira y tiembla.
 *                     · pintar('juegos'|'lab'|'dicc', cont)
 *                     · parar()           detiene relojes y animaciones.
 *  Límite ético     No se inventan señas de la LSC. El diccionario muestra
 *                   pictogramas de CONCEPTOS y enlaza al INSOR para ver la seña
 *                   oficial. Nada aquí es una alerta oficial (SGC / UNGRD).
 *  Fuentes          Reglas viales: UNGRD (citada por Blu Radio, 2023), IDIGER,
 *                   FEMA Ready.gov. Kit de emergencia: Ready.gov «Kit de
 *                   suministros». Laboratorio: modelo de talud infinito de
 *                   js/riesgos.js (Riesgos.F.fs), valores ilustrativos.
 *  Accesibilidad    Todo lo que se arrastra también se puede tocar o activar con
 *                   teclado; todo sonido tiene equivalente visual; controles
 *                   ≥ 44 px; aria-live en la retroalimentación.
 *  Rendimiento      Solo transform/opacity; relojes con setInterval que se
 *                   detienen al salir; nada se carga al abrir la app.
 *  Dependencias     SSPersonajes, SenaSegura (decir, grande, pv, PICTO).
 * ========================================================================== */
const SSJuegos = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PJ = (n, p, o) => (typeof SSPersonajes !== 'undefined' ? SSPersonajes.pj(n, p, o) : '');
  const SS = () => (typeof SenaSegura !== 'undefined' ? SenaSegura : null);
  const mezclar = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const URL_INSOR = 'https://www.insor.gov.co/';
  const F = {
    ungrd: { txt: 'UNGRD (Blu Radio, 2023)', url: 'https://www.bluradio.com/motor/que-hacer-si-tiembla-y-esta-conduciendo-esto-dicen-las-autoridades-so35' },
    fema: { txt: 'FEMA, Ready.gov «Terremotos»', url: 'https://www.ready.gov/es/terremotos' },
    kit: { txt: 'Ready.gov «Kit de suministros para emergencias»', url: 'https://www.ready.gov/es/kit' },
  };
  const relojes = new Set();
  const intervalo = (fn, ms) => { const id = setInterval(fn, ms); relojes.add(id); return id; };
  const limpiar = (id) => { clearInterval(id); relojes.delete(id); };
  function parar() { relojes.forEach((id) => clearInterval(id)); relojes.clear(); }
  const vigilar = (r) => typeof SSPersonajes !== 'undefined' && SSPersonajes.vigilar(r);

  /* ---------- Ranuras de ilustración (opcionales) ----------
     Si existe assets/ilustraciones/sena-segura/<nombre>.webp se muestra en su
     escena; si no, quedan los dibujos SVG. Se comprueba con HEAD una sola vez
     por nombre y se guarda el resultado. Las imágenes nunca se rotulan como señas. */
  const RUTA_ILUS = 'assets/ilustraciones/sena-segura/';
  const ILUS = {};
  const ALT = {
    'bienvenida': 'Ilustración de bienvenida de SeñaSegura',
    'sami': 'Ilustración de Sami, la protagonista',
    'don-oscar': 'Ilustración de Don Óscar, rescatista vial con chaleco naranja',
    'escena-carretera': 'Ilustración de un bus en una carretera de montaña',
    'escena-puente': 'Ilustración de un puente vehicular sobre un río',
    'escena-talud': 'Ilustración de un talud con rocas junto a la vía',
    'escena-zona-segura': 'Ilustración de una zona abierta y plana junto a la vía',
    'kit-emergencia': 'Ilustración de un kit de emergencia en una mochila',
    'laboratorio-talud': 'Ilustración de un talud con lluvia y riesgo de deslizamiento',
  };
  const ILUS_OK = {};            // resultado ya conocido (síncrono) de cada comprobación
  let CAT = null;                // textos alternativos de assets/ilustraciones/CATALOGO.json
  const catalogo = () => (CAT = CAT || fetch('assets/ilustraciones/CATALOGO.json').then((r) => r.json())
    .then((d) => Object.fromEntries((d.sena_segura || []).map((x) => [x.archivo.split('/').pop().replace(/\.webp$/, ''), x.alt])))
    .catch(() => ({})));
  function hayIlus(n) {
    if (!(n in ILUS)) {
      ILUS[n] = fetch(RUTA_ILUS + n + '.webp', { method: 'HEAD' })
        .then((r) => r.ok && /image/.test(r.headers.get('content-type') || 'image'))
        .catch(() => false)
        .then((ok) => { ILUS_OK[n] = ok; if (ok) creditos(); return ok; });
    }
    return ILUS[n];
  }
  /** Comprueba (una vez) todas las ilustraciones; se llama al abrir SeñaSegura. */
  function precargar() { catalogo(); return Promise.all(Object.keys(ALT).map(hayIlus)); }
  const altDe = (n) => ALT[n] || 'Ilustración';
  /** <img> síncrono si la ilustración ya se comprobó y existe; si no, cadena vacía. */
  function img(n, clase = 'ssj-ilus') {
    if (!ILUS_OK[n]) return '';
    return `<img class="${clase}" data-ilus="${n}" src="${RUTA_ILUS}${n}.webp" alt="${esc(altDe(n))}" loading="lazy" decoding="async">`;
  }
  /** Inserta la ilustración «n» en el contenedor si existe (modo 'tarjeta' o 'fondo'). */
  async function ranura(cont, n, modo = 'tarjeta') {
    if (!cont || !(await hayIlus(n)) || !cont.isConnected) return false;
    const cat = await catalogo(); if (cat[n]) ALT[n] = cat[n];
    // Fondo con URL absoluta: una URL relativa dentro de una variable CSS se resolvería contra css/.
    if (modo === 'fondo') { cont.style.setProperty('--ss-ilus', `url("${new URL(RUTA_ILUS + n + '.webp', document.baseURI).href}")`); cont.classList.add('con-ilus'); }
    else if (!cont.querySelector(`img[data-ilus="${n}"]`)) cont.insertAdjacentHTML('afterbegin', `<img class="ssj-ilus" data-ilus="${n}" src="${RUTA_ILUS}${n}.webp" alt="${esc(ALT[n] || 'Ilustración')}" loading="lazy" decoding="async">`);
    creditos();
    return true;
  }
  function creditos() {
    const pie = document.querySelector('#ssFondo .ss-pie'); if (!pie || pie.querySelector('.ssj-cred')) return;
    pie.insertAdjacentHTML('beforeend', '<span class="ssj-cred">Ilustraciones: Msc. Néstor Fabio Montoya Palacios con Gemini (Google AI Studio)</span>');
  }

  /* ---------- Logros, niveles, sonido y confeti ---------- */
  const LS = 'cv360.senasegura.logros';
  const LOGROS = { historia: 'Historieta', detente: '¿Dónde me detengo?', kit: 'Kit de emergencia', reflejos: 'Agáchate · Cúbrete · Sujétate', memoria: 'Memoria', lab: 'Laboratorio geotécnico', dicc: 'Diccionario' };
  const NIVELES = ['Alerta visual', 'Prevención vial', 'Brigadista escolar', 'Guardián SeñaSegura'];
  let logros = {}; try { logros = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { logros = {}; }
  const nLogros = () => Object.keys(LOGROS).filter((k) => logros[k]).length;
  const nivel = () => Math.min(NIVELES.length, 1 + Math.floor(nLogros() / 2));
  function lograr(k, estrellas = 1) {
    const antes = nivel();
    logros[k] = Math.max(logros[k] || 0, estrellas);
    try { localStorage.setItem(LS, JSON.stringify(logros)); } catch (e) { /* sin almacenamiento */ }
    document.querySelectorAll('[data-ss-nivel]').forEach(pintarNivel);
    if (nivel() > antes) aviso(`🏅 ¡Subiste al Nivel ${nivel()}: ${NIVELES[nivel() - 1]}!`);
  }
  function pintarNivel(el) {
    const n = nivel(), t = Object.keys(LOGROS).length, k = nLogros();
    el.innerHTML = `<div class="ssj-nivel"><span class="ssj-medalla" aria-hidden="true">🏅</span><div><b>Nivel ${n}: ${NIVELES[n - 1]}</b>
      <div class="ssj-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${t}" aria-valuenow="${k}" aria-label="Logros"><i style="width:${(k / t) * 100}%"></i></div>
      <small>${k} de ${t} logros · ${Object.entries(LOGROS).map(([id, nom]) => `<span class="ssj-chip ${logros[id] ? 'on' : ''}" title="${esc(nom)}">${logros[id] ? '★'.repeat(logros[id]) : '☆'}</span>`).join('')}</small></div></div>`;
  }
  let sonidoOn = false; let ctxAudio = null;
  function tono(ok) {
    if (!sonidoOn) return;
    try {
      ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)();
      const o = ctxAudio.createOscillator(), g = ctxAudio.createGain();
      o.frequency.value = ok ? 880 : 220; o.type = ok ? 'sine' : 'square';
      g.gain.setValueAtTime(0.12, ctxAudio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctxAudio.currentTime + 0.25);
      o.connect(g).connect(ctxAudio.destination); o.start(); o.stop(ctxAudio.currentTime + 0.26);
    } catch (e) { /* sin audio */ }
  }
  function vibrar(p) { try { if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(p); } catch (e) { /* nada */ } }
  function confeti(cont) {
    if (!cont || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const capa = document.createElement('div'); capa.className = 'ssj-confeti'; capa.setAttribute('aria-hidden', 'true');
    const col = ['#facc15', '#2dd4bf', '#f472b6', '#60a5fa', '#4ade80', '#fb923c'];
    capa.innerHTML = Array.from({ length: 36 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${col[i % col.length]};--dx:${(Math.random() * 120 - 60).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;animation-delay:${(Math.random() * 0.3).toFixed(2)}s"></i>`).join('');
    cont.appendChild(capa); setTimeout(() => capa.remove(), 1900);
  }
  function aviso(t) {
    const a = document.createElement('div'); a.className = 'ssj-aviso'; a.setAttribute('role', 'status'); a.textContent = t;
    ($('ssFondo') || document.body).appendChild(a); setTimeout(() => a.remove(), 3200);
  }
  const estrellas = (n) => `<span class="ssj-estrellas" aria-label="${n} de 3 estrellas">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('')}</span>`;
  const globo = (t, quien = 'sami') => `<div class="ssj-globo ${quien}" aria-live="polite">${img(quien === 'oscar' ? 'don-oscar' : 'sami', 'ssj-avatar')}<div>${t}</div></div>`;

  /* ======================================================================
     1. HISTORIETA INTERACTIVA: «Sami en la vía Cartago–Pereira»
     ====================================================================== */
  const H = { paso: 0, errores: 0 };
  function escenaVia() {
    return `<svg class="hs-escena" viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="hsCielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e3a5f"/><stop offset="0.6" stop-color="#3b82a0"/><stop offset="1" stop-color="#f6c48a"/></linearGradient>
        <linearGradient id="hsMonte1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f6b4f"/><stop offset="1" stop-color="#1b4332"/></linearGradient>
        <linearGradient id="hsMonte2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d8f5a"/><stop offset="1" stop-color="#2d6a4f"/></linearGradient>
        <linearGradient id="hsTalud" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b45309"/><stop offset="1" stop-color="#78350f"/></linearGradient>
        <linearGradient id="hsRio" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0ea5e9"/><stop offset="1" stop-color="#0369a1"/></linearGradient>
        <linearGradient id="hsBus" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde047"/><stop offset="1" stop-color="#eab308"/></linearGradient>
      </defs>
      <rect width="800" height="400" fill="url(#hsCielo)"/>
      <circle cx="660" cy="70" r="34" fill="#fde68a" opacity="0.9"/>
      <path d="M0 210 L90 120 L170 180 L260 95 L360 170 L450 110 L560 185 L650 120 L800 190 V260 H0 Z" fill="url(#hsMonte1)"/>
      <path d="M0 240 L120 170 L230 225 L330 160 L430 225 L540 175 L640 230 L800 200 V280 H0 Z" fill="url(#hsMonte2)"/>
      <!-- río bajo el puente -->
      <path d="M250 400 Q290 330 330 300 Q360 285 420 300 Q380 340 380 400 Z" fill="url(#hsRio)"/>
      <!-- talud a la derecha -->
      <path d="M470 290 L520 150 L610 140 L640 290 Z" fill="url(#hsTalud)"/>
      <path d="M520 150 L610 140 L600 175 L540 190 Z" fill="#4d7c0f"/>
      <path d="M548 205 l10 -8 M575 230 l10 -8 M560 258 l10 -8" stroke="#fde68a" stroke-width="3" stroke-linecap="round"/>
      <g class="hs-rocas" fill="#d6d3d1" stroke="#44403c" stroke-width="2"><circle cx="560" cy="200" r="10"/><circle cx="590" cy="226" r="8"/><circle cx="545" cy="240" r="7"/></g>
      <!-- carretera -->
      <path d="M0 300 H800 V350 H0 Z" fill="#374151"/>
      <path d="M0 300 H800" stroke="#9ca3af" stroke-width="3"/>
      <path d="M0 325 H800" stroke="#facc15" stroke-width="4" stroke-dasharray="26 18"/>
      <!-- berma ancha y zona abierta -->
      <path d="M660 350 H800 V378 H640 Z" fill="#a8a29e"/>
      <path d="M640 378 H800 V400 H630 Z" fill="#65a30d"/>
      <!-- puente -->
      <g class="hs-puente"><path d="M250 300 H420" stroke="#9ca3af" stroke-width="10"/><path d="M262 300 Q335 240 408 300" fill="none" stroke="#cbd5e1" stroke-width="8"/><rect x="280" y="306" width="14" height="60" fill="#6b7280"/><rect x="376" y="306" width="14" height="60" fill="#6b7280"/>
        <path class="hs-grieta" d="M330 296 l8 10 l-6 8 l10 12 l-4 10" fill="none" stroke="#111827" stroke-width="3" stroke-linecap="round"/></g>
      <!-- postes -->
      <path d="M140 300 V215 M126 225 H154 M200 300 V220 M188 228 H212" stroke="#a8a29e" stroke-width="5" stroke-linecap="round"/>
      <path d="M126 225 Q170 246 188 228 M154 225 Q180 250 212 228" fill="none" stroke="#111827" stroke-width="2"/>
      <!-- bus -->
      <g class="hs-bus"><g transform="translate(0 252)">
        <rect x="0" y="0" width="120" height="56" rx="12" fill="url(#hsBus)" stroke="#a16207" stroke-width="2"/>
        <rect x="10" y="8" width="22" height="18" rx="4" fill="#bae6fd"/><rect x="38" y="8" width="22" height="18" rx="4" fill="#bae6fd"/><rect x="66" y="8" width="22" height="18" rx="4" fill="#bae6fd"/><rect x="94" y="8" width="18" height="24" rx="4" fill="#bae6fd"/>
        <circle cx="48" cy="17" r="6" fill="#b9774d"/><path d="M42 15 Q48 8 54 15" fill="#2a1a10"/>
        <rect x="0" y="34" width="120" height="5" fill="#0ea5e9"/>
        <circle cx="28" cy="56" r="10" fill="#111827"/><circle cx="28" cy="56" r="4" fill="#9ca3af"/><circle cx="94" cy="56" r="10" fill="#111827"/><circle cx="94" cy="56" r="4" fill="#9ca3af"/>
        <circle cx="117" cy="42" r="3" fill="#fef3c7"/></g></g>
    </svg>`;
  }
  const PASOS_H = [
    { t: 'Capítulo 1 · El viaje', sami: 'saluda', bus: 'inicio', texto: '¡Hola! Soy <b>Sami</b>. Voy en bus de <b>Cartago a Pereira</b>. Uso audífono, pero en la vía casi no oigo los avisos: por eso aprendo a <b>ver</b> las señales de peligro.', ops: [{ t: 'Continuar ▶', ok: true, sig: 1 }] },
    {
      t: 'Capítulo 2 · ¡Tiembla!', sami: 'arriba', bus: 'centro', tiembla: true,
      texto: '📳 <b>¡Está temblando!</b> El conductor debe detenerse. ¿Dónde es <b>más seguro</b> parar?',
      ops: [
        { t: '🌉 Sobre el puente', ok: false, bus: 'puente', clase: 'grieta', oscar: '¡No! Un puente puede <b>dañarse o soltar pedazos</b> con el sismo. Nunca te detengas encima ni debajo.', f: F.fema },
        { t: '⛰️ Junto al talud', ok: false, bus: 'talud', clase: 'rocas', oscar: '¡Cuidado! Del talud pueden <b>caer rocas</b>. Aléjate de laderas y barrancos.', f: F.ungrd },
        { t: '🟩 En la berma ancha, lejos de todo', ok: true, bus: 'berma', oscar: '¡Muy bien! Berma ancha, <b>lejos de puentes, taludes, postes y cables</b>. Freno de mano y a esperar.', f: F.ungrd, sig: 2 },
      ],
    },
    {
      t: 'Capítulo 3 · Ya pasó', sami: 'piensa', bus: 'berma',
      texto: 'El temblor terminó. ¿Qué hacemos <b>ahora</b>?',
      ops: [
        { t: '🏎️ Seguir a toda velocidad', ok: false, oscar: 'Despacio: puede haber <b>grietas, derrumbes o cables caídos</b>. Primero se revisa la vía.', f: F.fema },
        { t: '👀 Mirar la vía y seguir a las autoridades', ok: true, oscar: '¡Exacto! Revisa la vía, avanza despacio y sigue las indicaciones de las autoridades. Puede haber <b>réplicas</b>.', f: F.ungrd, sig: 3 },
        { t: '📸 Ir a mirar el talud de cerca', ok: false, oscar: 'No te acerques: con las <b>réplicas</b> pueden caer más rocas.', f: F.ungrd },
      ],
    },
    { t: 'Capítulo 4 · ¡Lo lograste!', sami: 'celebra', bus: 'berma', final: true },
  ];
  function historieta(cont) {
    if (!cont) return;
    cont.innerHTML = `
      <div class="hs-cab"><h3><span aria-hidden="true">📖</span> Historieta: Sami en la vía Cartago–Pereira</h3><div data-ss-nivel></div></div>
      <div class="hs-prog"><span id="hsCap"></span><div class="ssj-barra"><i id="hsBarra"></i></div></div>
      <div class="hs-marco" id="hsMarco">
        ${escenaVia()}
        <div class="hs-fondo" aria-hidden="true"></div>
        <svg class="hs-efectos" viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
          <path class="hs-ef-grieta" d="M400 150 l18 30 l-14 22 l24 30 l-10 26 l20 34 M418 180 l26 -6 M404 202 l-24 10" fill="none" stroke="#111827" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
          <g class="hs-ef-rocas" fill="#a8a29e" stroke="#292524" stroke-width="3"><circle cx="560" cy="60" r="16"/><circle cx="610" cy="30" r="12"/><circle cx="520" cy="20" r="10"/></g>
        </svg>
        <div class="hs-pj hs-sami" id="hsSami">${PJ('sami', 'saluda')}</div>
        <div class="hs-pj hs-oscar" id="hsOscar" hidden>${PJ('oscar', 'senala')}</div>
        <div class="hs-alerta" id="hsAlerta" hidden aria-hidden="true">📳 ¡SISMO!</div>
      </div>
      <div class="hs-texto" id="hsTexto" aria-live="polite"></div>
      <div class="hs-ops" id="hsOps" role="group" aria-label="¿Qué hace Sami?"></div>
      <p class="ss-nota">Historieta educativa. Los gestos de los personajes son gestos comunes, no señas de la LSC.</p>`;
    cont.querySelectorAll('[data-ss-nivel]').forEach(pintarNivel);
    H.paso = 0; H.errores = 0; pasoH();
    precargar().then(() => { if ($('hsMarco')) { catalogo().then((c) => Object.assign(ALT, c)); busA($('hsMarco').dataset.bus); if (H.paso < 3) $('hsTexto').firstElementChild?.insertAdjacentHTML('afterbegin', $('hsTexto').querySelector('.ssj-avatar') ? '' : img('sami', 'ssj-avatar')); } });
    vigilar(cont);
  }
  function busA(pos) {
    const m = $('hsMarco'); if (!m) return; m.dataset.bus = pos;
    // Con ilustraciones, el fondo cambia según el lugar donde está el bus.
    const n = { puente: 'escena-puente', talud: 'escena-talud', berma: 'escena-zona-segura' }[pos] || 'escena-carretera';
    if (ILUS_OK[n] && ILUS_OK['escena-carretera']) {
      m.classList.add('con-ilus');
      m.querySelector('.hs-fondo').style.backgroundImage = `url("${RUTA_ILUS}${n}.webp")`;
      m.querySelector('.hs-fondo').setAttribute('title', altDe(n));
    }
  }
  function pasoH() {
    const p = PASOS_H[H.paso]; const m = $('hsMarco'); if (!m) return;
    $('hsCap').textContent = `${p.t} · ${H.paso + 1} de ${PASOS_H.length}`;
    $('hsBarra').style.width = `${((H.paso + 1) / PASOS_H.length) * 100}%`;
    m.classList.remove('grieta', 'rocas', 'tiembla'); busA(p.bus);
    $('hsAlerta').hidden = !p.tiembla;
    if (p.tiembla) { m.classList.add('tiembla'); vibrar([300, 120, 300]); }
    $('hsSami').innerHTML = PJ('sami', p.sami); $('hsOscar').hidden = true;
    if (p.final) {
      const est = Math.max(1, 3 - H.errores);
      lograr('historia', est); confeti(m); tono(true);
      $('hsTexto').innerHTML = `<div class="hs-final">${estrellas(est)}<div><b>¡Insignia «Nivel 2: Prevención vial»!</b><p>Sami llegó a Pereira sana y salva. Aprendiste dónde detenerte y qué hacer después del sismo.</p></div></div>`;
      $('hsOps').innerHTML = '<button class="ss-btn ss-btn-alerta" data-h="otra">🔁 Volver a jugar</button>';
      $('hsOps').querySelector('[data-h]').onclick = () => { H.paso = 0; H.errores = 0; pasoH(); };
      vigilar(m); return;
    }
    $('hsTexto').innerHTML = globo(p.texto);
    $('hsOps').innerHTML = p.ops.map((o, i) => `<button class="ss-btn hs-op" data-i="${i}">${o.t}</button>`).join('');
    $('hsOps').querySelectorAll('[data-i]').forEach((b) => b.onclick = () => elegirH(p.ops[+b.dataset.i], b));
    vigilar(m);
  }
  function elegirH(o, btn) {
    const m = $('hsMarco');
    if (!o.oscar) { H.paso = o.sig; pasoH(); return; }
    if (o.bus) busA(o.bus);
    m.classList.remove('tiembla', 'grieta', 'rocas');
    if (o.clase) setTimeout(() => m.classList.add(o.clase), 700);
    $('hsAlerta').hidden = true;
    $('hsOscar').hidden = false;
    $('hsOscar').innerHTML = PJ('oscar', o.ok ? 'saluda' : 'senala', { boca: o.ok ? 'grande' : 'habla' });
    $('hsSami').innerHTML = PJ('sami', o.ok ? 'celebra' : 'susto');
    $('hsTexto').innerHTML = globo(`<b>Don Óscar:</b> ${o.oscar} <a href="${o.f.url}" target="_blank" rel="noopener">Fuente: ${esc(o.f.txt)}</a>`, 'oscar');
    tono(o.ok); vibrar(o.ok ? 80 : [120, 60, 120]);
    if (o.ok) {
      confeti(m);
      $('hsOps').innerHTML = '<button class="ss-btn ss-btn-alerta">Continuar ▶</button>';
      $('hsOps').firstElementChild.onclick = () => { H.paso = o.sig; pasoH(); };
    } else {
      H.errores++;
      btn.classList.add('mal'); btn.disabled = true;
      const r = document.createElement('button'); r.className = 'ss-btn'; r.textContent = '↩ Intentar otra vez';
      r.onclick = () => pasoH();
      $('hsOps').innerHTML = ''; $('hsOps').appendChild(r);
    }
    $('hsOps').firstElementChild?.focus();
    vigilar(m);
  }

  /* ======================================================================
     2. MINI JUEGOS
     ====================================================================== */
  let juegoActual = null;
  function pintarJuegos(cont) {
    cont.innerHTML = `
      <div class="ss-tarjeta ssj-portada">
        <div class="ssj-portada-pj">${PJ('sami', 'saluda')}</div>
        <div class="ssj-portada-txt"><h3>🎮 Mini juegos de 30 a 60 segundos</h3><p>Juega, gana estrellas y sube de nivel. Todo funciona con el dedo, con el ratón o con el teclado.</p>
          <div data-ss-nivel></div>
          <label class="ssj-sonido"><input type="checkbox" id="ssjSonido" ${sonidoOn ? 'checked' : ''}> 🔊 Sonidos (opcional; siempre hay aviso visual)</label></div>
      </div>
      <div class="ssj-menu" role="list">
        ${[['detente', '🚗', '¿Dónde me detengo?', 'Arrastra el carro a la zona segura'], ['kit', '🎒', 'Arma tu kit', 'Mete en la mochila lo que sirve'], ['reflejos', '⚡', 'Agáchate · Cúbrete · Sujétate', 'Reacciona cuando veas la alerta'], ['memoria', '🧠', 'Memoria de emergencias', 'Encuentra las parejas']]
          .map(([id, ico, t, d]) => `<button class="ssj-tarjeta" role="listitem" data-j="${id}"><span class="ssj-ico" aria-hidden="true">${ico}</span><b>${t}</b><small>${d}</small><span class="ssj-est">${logros[id] ? '★'.repeat(logros[id]) : '☆☆☆'}</span></button>`).join('')}
      </div>
      <div class="ss-tarjeta ssj-zona" id="ssjZona" hidden></div>`;
    cont.querySelectorAll('[data-ss-nivel]').forEach(pintarNivel);
    ranura(cont.querySelector('.ssj-portada-txt'), 'sami');
    $('ssjSonido').onchange = (e) => { sonidoOn = e.target.checked; };
    cont.querySelectorAll('[data-j]').forEach((b) => b.onclick = () => abrirJuego(b.dataset.j));
    vigilar(cont);
  }
  function abrirJuego(id) {
    parar(); juegoActual = id;
    const z = $('ssjZona'); z.hidden = false;
    ({ detente: jDetente, kit: jKit, reflejos: jReflejos, memoria: jMemoria })[id](z);
    z.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    vigilar(z);
  }
  function cabJuego(t, extra = '') {
    return `<div class="ssj-cab"><h3>${t}</h3><div class="ssj-datos"><span>⏱️ <b id="ssjT">0</b> s</span><span>⭐ <b id="ssjP">0</b> pts</span>${extra}</div></div>`;
  }
  function finJuego(z, id, est, msg) {
    parar(); lograr(id, est); confeti(z); tono(true);
    const r = document.createElement('div'); r.className = 'ssj-fin'; r.setAttribute('role', 'status');
    r.innerHTML = `${PJ('sami', 'celebra')}<div>${estrellas(est)}<p>${msg}</p><button class="ss-btn ss-btn-alerta" data-otra>🔁 Jugar otra vez</button></div>`;
    z.appendChild(r); r.querySelector('[data-otra]').onclick = () => abrirJuego(id);
    r.querySelector('[data-otra]').focus(); vigilar(r);
    const card = document.querySelector(`[data-j="${id}"] .ssj-est`); if (card) card.textContent = '★'.repeat(logros[id]);
  }
  function reloj(lim, alAcabar) {
    const t0 = performance.now();
    const id = intervalo(() => {
      const s = Math.max(0, lim - Math.floor((performance.now() - t0) / 1000));
      if ($('ssjT')) $('ssjT').textContent = s;
      if (s <= 0) { limpiar(id); alAcabar(); }
    }, 250);
    return () => (performance.now() - t0) / 1000;
  }

  /* ---- 2a. ¿Dónde me detengo? (arrastrar el carro) ---- */
  const ZONAS = [
    { k: 'puente', ok: false, t: 'Sobre el puente', e: 'El puente puede dañarse o soltar pedazos.' },
    { k: 'talud', ok: false, t: 'Junto al talud', e: 'Pueden caer rocas de la ladera.' },
    { k: 'postes', ok: false, t: 'Bajo postes y cables', e: 'Los cables pueden caer.' },
    { k: 'abierta', ok: true, t: 'Zona abierta y plana', e: '¡Sí! Nada puede caerte encima.' },
  ];
  function jDetente(z) {
    const S0 = SS(); let ronda = 0, pts = 0, errores = 0, errRonda = false;
    z.innerHTML = `${cabJuego('🚗 ¿Dónde me detengo?', '<span>Ronda <b id="ssjR">1</b>/3</span>')}
      <p class="ss-facil">¡Tiembla! <b>Arrastra el carro</b> hasta el lugar seguro (o toca el lugar).</p>
      <div class="ssj-mapa" id="ssjMapa"><div class="ssj-via" aria-hidden="true"></div><div class="ssj-zonas" id="ssjZonas"></div>
        <div class="ssj-carro" id="ssjCarro" aria-hidden="true">🚙</div></div>
      <p class="ss-retro" id="ssjRetro" aria-live="polite"></p>`;
    const usado = reloj(40, () => fin());
    const fin = () => finJuego(z, 'detente', errores === 0 ? 3 : errores <= 2 && ronda >= 3 ? 2 : 1, `Hiciste ${pts} puntos con ${errores} error(es).`);
    const pintar = () => {
      $('ssjR').textContent = ronda + 1;
      const zs = mezclar(ZONAS);
      $('ssjZonas').innerHTML = zs.map((q) => `<button class="ssj-z" data-k="${q.k}" aria-label="${q.t}">${S0 ? S0.pv(q.k) : ''}<b>${q.t}</b></button>`).join('');
      const c = $('ssjCarro'); c.style.transform = 'translate(0,0)'; c.classList.remove('ok');
      $('ssjZonas').querySelectorAll('[data-k]').forEach((b) => b.onclick = () => soltar(b));
    };
    const soltar = (b) => {
      const q = ZONAS.find((x) => x.k === b.dataset.k), mapa = $('ssjMapa'), c = $('ssjCarro');
      const rm = mapa.getBoundingClientRect(), rb = b.getBoundingClientRect(), rc0 = c.getBoundingClientRect();
      const base = c.style.transform.match(/-?[\d.]+/g)?.map(Number) || [0, 0];
      c.style.transform = `translate(${rb.left + rb.width / 2 - (rc0.left - base[0]) - rc0.width / 2}px, ${rb.top + rb.height * 0.45 - (rc0.top - base[1]) - rc0.height / 2}px)`;
      b.classList.add(q.ok ? 'bien' : 'mal'); tono(q.ok); vibrar(q.ok ? 60 : [100, 50, 100]);
      $('ssjRetro').innerHTML = `${q.ok ? '✔' : '✖'} <b>${q.t}:</b> ${q.e} <a href="${(q.ok ? F.ungrd : F.fema).url}" target="_blank" rel="noopener">Fuente</a>`;
      if (q.ok) { pts += errRonda ? 60 : 100; errRonda = false; $('ssjP').textContent = pts; c.classList.add('ok'); confeti(mapa); ronda++; if (ronda >= 3) setTimeout(fin, 700); else setTimeout(pintar, 900); }
      else { errores++; errRonda = true; setTimeout(() => { c.style.transform = 'translate(0,0)'; }, 700); }
      void rm; void usado;
    };
    // Arrastre con puntero (ratón o dedo).
    const c = $('ssjCarro'); let drag = null;
    c.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, b: (c.style.transform.match(/-?[\d.]+/g) || [0, 0]).map(Number) }; c.setPointerCapture(e.pointerId); c.classList.add('arrastra'); });
    c.addEventListener('pointermove', (e) => { if (!drag) return; c.style.transform = `translate(${drag.b[0] + e.clientX - drag.x}px, ${drag.b[1] + e.clientY - drag.y}px)`; });
    c.addEventListener('pointerup', (e) => {
      if (!drag) return; drag = null; c.classList.remove('arrastra');
      const hit = [...$('ssjZonas').querySelectorAll('[data-k]')].find((b) => { const r = b.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
      if (hit) soltar(hit); else c.style.transform = 'translate(0,0)';
    });
    pintar();
  }

  /* ---- 2b. Arma tu kit de emergencia ---- */
  const KIT = [
    ['💧', 'Agua', true], ['🥫', 'Comida enlatada', true], ['🔦', 'Linterna', true], ['📻', 'Radio de pilas', true], ['🔋', 'Pilas extra', true],
    ['🩹', 'Botiquín', true], ['📢', 'Silbato', true], ['📄', 'Copias de documentos', true], ['😷', 'Tapabocas', true], ['🔌', 'Cargador del celular', true],
    ['🎮', 'Videojuego', false], ['🧸', 'Peluche gigante', false], ['🛹', 'Patineta', false], ['🧴', 'Perfume', false],
  ];
  function jKit(z) {
    let pts = 0, buenos = 0, errores = 0; const meta = 8;
    z.innerHTML = `${cabJuego('🎒 Arma tu kit de emergencia', `<span>En la mochila: <b id="ssjK">0</b>/${meta}</span>`)}
      <p class="ss-facil"><b>Arrastra</b> a la mochila lo que sirve en una emergencia (o tócalo).</p>
      <div class="ssj-kit"><div class="ssj-objetos" id="ssjObj">${mezclar(KIT).map(([ico, t, ok], i) => `<button class="ssj-obj" data-ok="${ok}" data-i="${i}" data-t="${t}"><span aria-hidden="true">${ico}</span>${t}</button>`).join('')}</div>
        <div class="ssj-mochila" id="ssjMochila" aria-label="Mochila">${mochila()}<div class="ssj-dentro" id="ssjDentro" aria-live="polite"></div></div></div>
      <p class="ss-retro" id="ssjRetro" aria-live="polite"></p>
      <p class="ss-nota">Lista basada en <a href="${F.kit.url}" target="_blank" rel="noopener">${F.kit.txt}</a>.</p>`;
    ranura(z.querySelector('.ssj-mochila'), 'kit-emergencia');
    const fin = () => finJuego(z, 'kit', buenos >= meta && errores === 0 ? 3 : buenos >= meta ? 2 : 1, `Guardaste ${buenos} objetos útiles con ${errores} error(es).`);
    reloj(45, fin);
    const meter = (b) => {
      if (b.disabled) return; const ok = b.dataset.ok === 'true';
      tono(ok); vibrar(ok ? 50 : [100, 50, 100]);
      if (ok) {
        buenos++; pts += 50; b.disabled = true; b.classList.add('dentro');
        $('ssjDentro').insertAdjacentHTML('beforeend', `<span>${b.querySelector('span').textContent}</span>`);
        $('ssjK').textContent = buenos; $('ssjP').textContent = pts;
        $('ssjMochila').classList.remove('salta'); void $('ssjMochila').offsetWidth; $('ssjMochila').classList.add('salta');
        $('ssjRetro').textContent = `✔ ${b.dataset.t}: ¡sirve!`;
        if (buenos >= meta) setTimeout(fin, 500);
      } else {
        errores++; b.classList.add('mal'); setTimeout(() => b.classList.remove('mal'), 500);
        $('ssjRetro').textContent = `✖ ${b.dataset.t}: no ayuda en una emergencia, ocupa espacio.`;
      }
    };
    z.querySelectorAll('.ssj-obj').forEach((b) => {
      b.onclick = () => meter(b);
      let d = null;
      b.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button) return; d = { x: e.clientX, y: e.clientY, mov: false }; b.setPointerCapture(e.pointerId); });
      b.addEventListener('pointermove', (e) => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(dx, dy) > 8) { d.mov = true; b.style.transform = `translate(${dx}px,${dy}px) scale(1.08)`; b.classList.add('arrastra'); } });
      b.addEventListener('pointerup', (e) => {
        if (!d) return; const mov = d.mov; d = null; b.style.transform = ''; b.classList.remove('arrastra');
        if (!mov) return; // fue un toque: lo maneja onclick
        const r = $('ssjMochila').getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) meter(b);
        b.addEventListener('click', (ev) => ev.stopImmediatePropagation(), { once: true, capture: true });
      });
    });
  }
  function mochila() {
    return `<svg viewBox="0 0 160 170" aria-hidden="true" focusable="false"><defs><linearGradient id="ssjMoc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fb923c"/><stop offset="1" stop-color="#c2410c"/></linearGradient></defs>
      <path d="M52 30 Q80 4 108 30" fill="none" stroke="#7c2d12" stroke-width="9" stroke-linecap="round"/>
      <rect x="22" y="30" width="116" height="132" rx="30" fill="url(#ssjMoc)" stroke="#7c2d12" stroke-width="3"/>
      <rect x="40" y="92" width="80" height="54" rx="14" fill="#ea580c" stroke="#7c2d12" stroke-width="3"/>
      <path d="M40 108 H120" stroke="#7c2d12" stroke-width="3"/><rect x="72" y="100" width="16" height="10" rx="3" fill="#fde047"/>
      <path d="M34 48 Q38 40 50 38" stroke="#fff" stroke-opacity=".45" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M58 60 h44 M80 50 v20" stroke="#fff" stroke-width="7" stroke-linecap="round"/></svg>`;
  }

  /* ---- 2c. Agáchate · Cúbrete · Sujétate (reflejos) ---- */
  function jReflejos(z) {
    const S0 = SS(); let ronda = 0, tiempos = [], esperando = false, alerta = false, paso = 0, t0 = 0, tm = 0;
    const PASOS = [['agachate', 'Agáchate'], ['cubrete', 'Cúbrete'], ['sujetate', 'Sujétate']];
    z.innerHTML = `${cabJuego('⚡ Agáchate · Cúbrete · Sujétate', '<span>Ronda <b id="ssjR">1</b>/3</span>')}
      <div class="ssj-reflejo" id="ssjRef"><div class="ssj-ref-pj" id="ssjRefPj">${PJ('sami', 'quieto')}</div>
        <div class="ssj-ref-msg" id="ssjRefMsg" aria-live="assertive">Toca «Empezar» y espera la alerta…</div></div>
      <div class="ssj-ref-btns" id="ssjRefBtns">${PASOS.map(([k, t], i) => `<button class="ssj-ref-b" data-p="${i}" disabled>${S0 ? S0.PICTO[k] : ''}<b>${i + 1}. ${t}</b></button>`).join('')}</div>
      <div class="ss-acciones"><button class="ss-btn ss-btn-alerta" id="ssjRefIr">▶ Empezar</button></div>
      <p class="ss-nota">La alerta es un cambio de color fijo (sin destellos). Protocolo «Agáchate, cúbrete y sujétate» recomendado por la UNGRD y FEMA.</p>`;
    $('ssjT').textContent = '—';
    const ref = $('ssjRef'), msg = $('ssjRefMsg'), btns = [...z.querySelectorAll('[data-p]')];
    const ronda1 = () => {
      esperando = true; alerta = false; paso = 0; ref.classList.remove('alerta', 'listo');
      btns.forEach((b) => { b.disabled = false; b.classList.remove('hecho'); });
      $('ssjRefPj').innerHTML = PJ('sami', 'quieto'); msg.textContent = 'Espera… (no toques todavía)';
      tm = setTimeout(() => {
        alerta = true; t0 = performance.now(); ref.classList.add('alerta'); msg.textContent = '¡SISMO! Agáchate, cúbrete y sujétate';
        $('ssjRefPj').innerHTML = PJ('sami', 'susto'); vibrar([400, 150, 400]); tono(false);
      }, 1200 + Math.random() * 2300);
    };
    btns.forEach((b) => b.onclick = () => {
      if (!esperando) return;
      if (!alerta) { clearTimeout(tm); msg.textContent = '✋ ¡Muy pronto! Espera a ver la alerta.'; tono(false); setTimeout(ronda1, 1000); esperando = false; return; }
      const i = +b.dataset.p;
      if (i !== paso) { msg.textContent = `Sigue el orden: primero «${PASOS[paso][1]}».`; return; }
      b.classList.add('hecho'); paso++; tono(true);
      if (paso === 1) $('ssjRefPj').innerHTML = PJ('sami', 'agacha');
      if (paso < 3) return;
      const t = (performance.now() - t0) / 1000; tiempos.push(t); esperando = false;
      ref.classList.remove('alerta'); ref.classList.add('listo');
      msg.textContent = `✔ ¡Protegida en ${t.toFixed(2)} s!`; $('ssjT').textContent = t.toFixed(1);
      $('ssjP').textContent = Math.round(tiempos.reduce((a, x) => a + Math.max(0, 500 - x * 100), 0));
      ronda++;
      if (ronda >= 3) {
        const prom = tiempos.reduce((a, x) => a + x, 0) / tiempos.length;
        setTimeout(() => finJuego(z, 'reflejos', prom < 2.5 ? 3 : prom < 4 ? 2 : 1, `Tiempo promedio: ${prom.toFixed(2)} s. ¡En un sismo real, protegerse rápido salva vidas!`), 700);
      } else { $('ssjR').textContent = ronda + 1; setTimeout(ronda1, 1400); }
    });
    $('ssjRefIr').onclick = () => { $('ssjRefIr').hidden = true; ronda1(); };
    relojes.add(setInterval(() => { if (!$('ssjRef')) { clearTimeout(tm); } }, 1000));
  }

  /* ---- 2d. Memoria de pictogramas ---- */
  function jMemoria(z) {
    const ids = ['sismo', 'derrumbe', 'punto', 'auxilio', 'herido', 'agua'];
    const cartas = mezclar([...ids, ...ids]); let abiertas = [], pares = 0, movs = 0, bloqueo = false;
    z.innerHTML = `${cabJuego('🧠 Memoria de emergencias', '<span>Parejas <b id="ssjK">0</b>/6</span>')}
      <p class="ss-facil">Toca dos cartas y encuentra las parejas de pictogramas.</p>
      <div class="ssj-memoria" id="ssjMem">${cartas.map((k, i) => `<button class="ssj-carta" data-k="${k}" data-i="${i}" aria-label="Carta ${i + 1}, boca abajo"><span class="ssj-cara ssj-dorso" aria-hidden="true">${logoMini()}</span><span class="ssj-cara ssj-frente" aria-hidden="true">${DIC[k].svg}<b>${DIC[k].t}</b></span></button>`).join('')}</div>`;
    const fin = () => finJuego(z, 'memoria', pares === 6 && movs <= 10 ? 3 : pares === 6 ? 2 : 1, `Encontraste ${pares} parejas en ${movs} intentos.`);
    reloj(60, fin);
    z.querySelectorAll('.ssj-carta').forEach((c) => c.onclick = () => {
      if (bloqueo || c.classList.contains('vuelta')) return;
      c.classList.add('vuelta'); c.setAttribute('aria-label', `${DIC[c.dataset.k].t}`); abiertas.push(c);
      if (abiertas.length < 2) return;
      movs++; const [a, b] = abiertas; abiertas = [];
      if (a.dataset.k === b.dataset.k) {
        pares++; a.classList.add('par'); b.classList.add('par'); a.disabled = b.disabled = true; tono(true); vibrar(60);
        $('ssjK').textContent = pares; $('ssjP').textContent = pares * 100;
        if (pares === 6) setTimeout(fin, 600);
      } else {
        bloqueo = true; tono(false);
        setTimeout(() => { [a, b].forEach((x) => { x.classList.remove('vuelta'); x.setAttribute('aria-label', 'Carta boca abajo'); }); bloqueo = false; }, 850);
      }
    });
  }
  const logoMini = () => '<svg viewBox="0 0 60 60"><path d="M6 32 H16 L21 22 L27 42 L33 18 L39 38 L44 30 H54" fill="none" stroke="#2dd4bf" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ======================================================================
     3. DICCIONARIO DE EMERGENCIAS (conceptos, no señas)
     ====================================================================== */
  const P = (inner, fondo) => `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="50" r="47" fill="${fondo}"/><circle cx="50" cy="50" r="47" fill="url(#ssjBrillo)"/>${inner}</svg>`;
  const DIC = {
    sismo: { t: 'Sismo', d: 'La tierra se mueve. Agáchate, cúbrete y sujétate.', svg: P('<path d="M30 74 V46 L50 30 L70 46 V74 Z" fill="#fef3c7" stroke="#92400e" stroke-width="3"/><rect x="44" y="56" width="12" height="18" fill="#92400e"/><path d="M16 40 l-6 8 l6 8 M84 40 l6 8 l-6 8 M12 80 H88" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>', '#dc2626') },
    derrumbe: { t: 'Derrumbe', d: 'Caen tierra y rocas de una ladera.', svg: P('<path d="M14 80 L40 24 L62 30 L86 80 Z" fill="#b45309"/><path d="M40 24 L62 30 L56 44 L44 42 Z" fill="#65a30d"/><g fill="#e7e5e4" stroke="#44403c" stroke-width="2"><circle cx="64" cy="54" r="7"/><circle cx="76" cy="68" r="6"/><circle cx="56" cy="70" r="5"/></g>', '#78350f') },
    punto: { t: 'Punto seguro', d: 'Lugar abierto donde nos reunimos.', svg: P('<path d="M50 20 V78" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M52 22 L78 32 L52 42 Z" fill="#fff"/><ellipse cx="50" cy="80" rx="22" ry="6" fill="#bbf7d0"/><path d="M36 64 l8 8 l16 -18" stroke="#fde047" stroke-width="5" fill="none" stroke-linecap="round"/>', '#16a34a') },
    auxilio: { t: 'Auxilio', d: 'Necesito ayuda ahora.', svg: P('<rect x="16" y="30" width="68" height="40" rx="12" fill="#fff"/><text x="50" y="59" text-anchor="middle" font-size="24" font-weight="900" fill="#dc2626" font-family="Inter, sans-serif">SOS</text><path d="M30 70 l-6 12 l14 -12" fill="#fff"/>', '#ea580c') },
    herido: { t: 'Herido', d: 'Alguien se lastimó.', svg: P('<path d="M40 18 h20 v22 h22 v20 h-22 v22 h-20 v-22 h-22 v-20 h22 z" fill="#fff"/>', '#e11d48') },
    agua: { t: 'Agua', d: 'Necesito agua para beber.', svg: P('<path d="M50 16 C50 16 26 48 26 64 A24 24 0 0 0 74 64 C74 48 50 16 50 16 Z" fill="#e0f2fe"/><path d="M38 66 Q40 78 52 80" stroke="#0284c7" stroke-width="4" fill="none" stroke-linecap="round"/>', '#0284c7') },
    inundacion: { t: 'Inundación', d: 'El agua sube y cubre calles y casas.', svg: P('<path d="M32 58 V36 L50 22 L68 36 V58 Z" fill="#fef3c7" stroke="#92400e" stroke-width="3"/><path d="M10 62 Q20 54 30 62 T50 62 T70 62 T90 62 V90 H10 Z" fill="#7dd3fc"/><path d="M10 74 Q20 66 30 74 T50 74 T70 74 T90 74" stroke="#fff" stroke-width="3" fill="none"/>', '#1d4ed8') },
    evacuar: { t: 'Evacuar', d: 'Salir con calma hacia el punto seguro.', svg: P('<circle cx="44" cy="24" r="8" fill="#fff"/><path d="M42 34 L36 56 L24 70 M38 52 L52 62 L54 82 M40 38 L56 46 L66 40 M40 38 L28 48" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M66 70 H88 M80 62 L88 70 L80 78" stroke="#fde047" stroke-width="5" fill="none" stroke-linecap="round"/>', '#15803d') },
  };
  async function enCache() {
    try { if (!('caches' in window)) return false; return !!(await caches.match('js/sena-segura.js', { ignoreSearch: true }) || await caches.match(new URL('js/sena-segura.js', location.href).href)); } catch (e) { return false; }
  }
  function pintarDicc(cont) {
    cont.innerHTML = `
      <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><radialGradient id="ssjBrillo" cx="30%" cy="25%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></radialGradient></defs></svg>
      <div class="ss-tarjeta ssj-dic-cab">
        <div class="ssj-dic-pj">${PJ('sami', 'senala')}</div>
        <div><h3>📕 Diccionario de emergencias</h3>
          <p>Toca una tarjeta: la palabra se muestra <b>en grande</b>, se dice en voz alta y el celular vibra. Úsala para comunicarte con quien no conoce la LSC.</p>
          <p class="ssj-dic-etica">🤟 <b>Las señas deben aprenderse de intérpretes y de la comunidad sorda.</b> Por eso aquí no dibujamos señas: el botón «Ver la seña oficial» te lleva al INSOR.</p>
          <p class="ssj-offline" id="ssjOffline">Comprobando si está disponible sin internet…</p></div>
      </div>
      <div class="ssj-dic">${Object.entries(DIC).map(([k, v]) => `<article class="ssj-dic-t"><button class="ssj-dic-b" data-k="${k}" aria-label="${v.t}: ${v.d} Mostrar en grande y decir en voz alta">${v.svg}<b>${v.t}</b><small>${v.d}</small></button>
        <a class="ssj-dic-l" href="${URL_INSOR}" target="_blank" rel="noopener" aria-label="Ver la seña oficial de ${v.t} en el INSOR (sitio externo)">🤟 Ver la seña oficial</a></article>`).join('')}</div>`;
    ranura(cont.querySelector('.ssj-dic-cab > div:last-of-type'), 'don-oscar');
    cont.querySelectorAll('.ssj-dic-b').forEach((b) => b.onclick = () => {
      const v = DIC[b.dataset.k]; const S0 = SS();
      vibrar([200, 100, 200]); b.classList.remove('pulso'); void b.offsetWidth; b.classList.add('pulso');
      if (S0) { S0.decir(v.t); S0.grande(v.t.toUpperCase()); }
      if (!logros.dicc) lograr('dicc', 3);
    });
    (async () => {
      const on = navigator.onLine, c = await enCache(); const el = $('ssjOffline'); if (!el) return;
      el.className = 'ssj-offline ' + (c ? 'si' : 'no');
      el.innerHTML = c ? `✅ <b>Disponible sin internet:</b> esta parte ya está guardada en este dispositivo${on ? '' : ' (ahora estás sin conexión)'}.`
        : `⚠️ <b>Aún no está guardado para usar sin internet.</b> ${on ? 'Abre la app una vez más con conexión para que se guarde.' : 'Estás sin conexión.'}`;
    })();
  }

  /* ======================================================================
     4. LABORATORIO GEOTÉCNICO (simulación educativa)
     ====================================================================== */
  const TALUD_LOCAL = { gamma: 19, gw: 9.81, z: 3, phi: 30 };
  function fsTalud(beta, m, c) {
    if (typeof Riesgos !== 'undefined' && Riesgos.F?.fs) return Riesgos.F.fs({ beta, m, c }).fs;
    const T = TALUD_LOCAL, b = beta * Math.PI / 180, f = T.phi * Math.PI / 180;
    return (c + (T.gamma - m * T.gw) * T.z * Math.cos(b) ** 2 * Math.tan(f)) / (T.gamma * T.z * Math.sin(b) * Math.cos(b));
  }
  function relieve() {
    // Colinas «en terrazas»: cada curva de nivel se dibuja desplazada hacia arriba (efecto 3D).
    const blob = (cx, cy, R, k, fase) => {
      let d = '';
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2, r = R * (1 + 0.13 * Math.sin(3 * a + fase) + 0.07 * Math.sin(5 * a + fase * 2));
        d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a) * 0.55 - k * 11).toFixed(1)}`;
      }
      return d + 'Z';
    };
    const cols = ['#3f6212', '#4d7c0f', '#65a30d', '#84cc16', '#a3a33a', '#a16207', '#92400e', '#78350f'];
    const colina = (cx, cy, R, n, f) => Array.from({ length: n }, (_, k) => `<path d="${blob(cx, cy, R * (1 - k / (n + 0.6)), k, f)}" fill="${cols[Math.min(k, cols.length - 1)]}" stroke="#ecfccb" stroke-opacity="0.45" stroke-width="1.2"/>`).join('');
    return colina(250, 250, 210, 8, 0.4) + colina(560, 230, 190, 7, 1.7);
  }
  function pintarLab(cont) {
    cont.innerHTML = `
      <div class="ss-tarjeta lab-tarjeta">
        <div class="lab-cab"><h3>⛰️ Laboratorio geotécnico</h3><span class="lab-rot">🧪 Simulación educativa</span></div>
        <p class="ss-facil">Mueve la <b>lluvia</b> y la <b>pendiente</b>. Mira cómo cambia el riesgo del talud que está junto a la vía.</p>
        <div class="lab-cuerpo">
          <div class="lab-mapa" id="labMapa">
            <svg viewBox="0 0 800 440" role="img" aria-labelledby="labTit"><title id="labTit">Mapa topográfico ilustrado con una vía serpenteante y un talud resaltado</title>
              <defs><linearGradient id="labCielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1622"/><stop offset="1" stop-color="#13314a"/></linearGradient></defs>
              <rect width="800" height="440" fill="url(#labCielo)"/>
              ${relieve()}
              <path d="M-10 400 C120 380 160 330 260 340 S420 400 470 330 S600 250 700 290 S790 330 820 320" fill="none" stroke="#1f2937" stroke-width="22" stroke-linecap="round"/>
              <path d="M-10 400 C120 380 160 330 260 340 S420 400 470 330 S600 250 700 290 S790 330 820 320" fill="none" stroke="#facc15" stroke-width="2.5" stroke-dasharray="14 10"/>
              <g class="lab-talud"><path d="M450 300 L500 196 L572 204 L530 312 Z" fill="#dc2626" fill-opacity="0.35" stroke="#f87171" stroke-width="3" stroke-dasharray="8 5"/>
                <text x="512" y="186" text-anchor="middle" font-size="15" font-weight="800" fill="#fecaca" font-family="Inter, sans-serif">Talud</text></g>
              <g class="lab-rocas" fill="#d6d3d1" stroke="#44403c" stroke-width="2"><circle cx="520" cy="240" r="9"/><circle cx="540" cy="262" r="7"/><circle cx="505" cy="268" r="6"/></g>
              <g class="lab-lluvia" aria-hidden="true">${Array.from({ length: 3 }, (_, g) => `<g class="lab-ll lab-ll${g}">${Array.from({ length: 30 }, () => `<path d="M${(Math.random() * 840).toFixed(0)} ${(Math.random() * 440 - 150).toFixed(0)} l-6 18"/>`).join('')}</g>`).join('')}</g>
              <g transform="translate(40 40)"><rect width="150" height="30" rx="8" fill="rgba(0,0,0,.55)"/><text x="75" y="20" text-anchor="middle" font-size="13" font-weight="700" fill="#e2e8f0" font-family="Inter, sans-serif">Vía de montaña (ejemplo)</text></g>
            </svg>
            <div class="lab-oscar" id="labOscar">${PJ('oscar', 'quieto')}</div>
            <div class="lab-globo" id="labGlobo" aria-live="polite"></div>
          </div>
          <div class="lab-panel">
            <label class="lab-ctrl">🌧️ Lluvia / agua en el suelo: <b id="labMv">20 %</b><input type="range" id="labM" min="0" max="100" value="20"></label>
            <label class="lab-ctrl">📐 Pendiente del talud: <b id="labBv">30°</b><input type="range" id="labB" min="15" max="45" value="30"></label>
            <div class="lab-riesgo" id="labRiesgo"></div>
            <details class="lab-mas"><summary>¿Cómo se calcula?</summary>
              <p>Modelo de <b>talud infinito</b> (el mismo del módulo de riesgos): FS = [c′ + (γ − m·γ<sub>w</sub>)·z·cos²β·tanφ′] / (γ·z·sinβ·cosβ), con c′ = 8 kPa, φ′ = 30°, γ = 19 kN/m³, γ<sub>w</sub> = 9,81 kN/m³ y z = 3 m (valores ilustrativos). m es la fracción del suelo con agua.</p>
              <p>FS ≥ 1,5: riesgo <b>bajo</b>; 1 ≤ FS &lt; 1,5: <b>medio</b>; FS &lt; 1: <b>alto</b> (lo que empuja supera a lo que sostiene). Un estudio real mide el suelo en laboratorio. Consulte los mapas del Servicio Geológico Colombiano.</p></details>
          </div>
        </div>
      </div>`;
    const act = () => {
      const m = +$('labM').value / 100, b = +$('labB').value, fs = fsTalud(b, m, 8);
      $('labMv').textContent = `${Math.round(m * 100)} %`; $('labBv').textContent = `${b}°`;
      const n = fs < 1 ? 3 : fs < 1.5 ? 2 : 1, R = ['', 'BAJO', 'MEDIO', 'ALTO'][n];
      const mapa = $('labMapa'); mapa.dataset.riesgo = n; mapa.dataset.lluvia = m < 0.25 ? 0 : m < 0.6 ? 1 : m < 0.85 ? 2 : 3;
      $('labRiesgo').className = `lab-riesgo r${n}`;
      $('labRiesgo').innerHTML = `<span>Factor de seguridad</span><b>FS = ${fs.toFixed(2).replace('.', ',')}</b><em>Riesgo ${R}</em>`;
      const g = n === 3 ? '⚠️ <b>¡Alerta geológica en ruta! Riesgo ALTO.</b> No te detengas cerca del talud.' : n === 2 ? 'Atención: con más lluvia este talud puede fallar. Pasa sin detenerte.' : 'Talud estable por ahora. Igual, nunca te detengas junto a una ladera.';
      $('labGlobo').innerHTML = `<b>Don Óscar:</b> ${g}`; $('labGlobo').className = `lab-globo r${n}`;
      const pose = n === 3 ? 'senala' : n === 2 ? 'piensa' : 'saluda';
      if ($('labOscar').dataset.pose !== pose) { $('labOscar').dataset.pose = pose; $('labOscar').innerHTML = PJ('oscar', pose, { boca: n === 3 ? 'habla' : undefined, preocupado: n === 3 }); vigilar(cont); }
      if (n === 3 && !logros.lab) lograr('lab', 3);
    };
    ranura(cont.querySelector('.lab-tarjeta'), 'laboratorio-talud', 'fondo');
    $('labM').oninput = act; $('labB').oninput = act; act(); vigilar(cont);
  }

  /* ---------- Despacho ---------- */
  const pintado = {};
  function pintar(id, cont) {
    if (!cont) return;
    if (pintado[id] && cont.childElementCount) { cont.querySelectorAll('[data-ss-nivel]').forEach(pintarNivel); return; }
    pintado[id] = true;
    if (id === 'juegos') pintarJuegos(cont);
    else if (id === 'lab') pintarLab(cont);
    else if (id === 'dicc') pintarDicc(cont);
  }

  return { historieta, pintar, parar, pintarNivel, lograr, ranura, hayIlus, precargar, img, DIC, F: { fsTalud } };
})();
