/**
 * ============================================================================
 *  MÓDULO: SenaSegura — capa de inclusión para personas sordas o con
 *          discapacidad auditiva (prevención sísmica y seguridad vial)
 * ============================================================================
 *  RESPONSABILIDAD  Una ventana «🤟 SeñaSegura» con cinco partes que REUTILIZAN
 *                   la plataforma (mapa, sismos, evacuación, Mensajero, VIVA IA):
 *                     1. Alerta visual accesible: pantalla completa de alto
 *                        contraste, vibración rítmica, pictogramas «Agáchate ·
 *                        Cúbrete · Sujétate» y nivel de peligro por COLOR + FORMA
 *                        + TEXTO. Se dispara con «Probar alerta», desde el
 *                        simulacro de evacuación (casilla opcional, solo sismo) o
 *                        desde el sismógrafo de bolsillo.
 *                     2. Auxilio bidireccional: pictogramas que el teléfono DICE
 *                        en voz alta (speechSynthesis) y muestra en letra gigante;
 *                        la voz del rescatista se convierte en texto grande
 *                        (SpeechRecognition) o se escribe. «Avisar a la familia»
 *                        abre el Mensajero existente con la plantilla de ayuda.
 *                     3. Vía segura: reglas para conducir durante un sismo, con
 *                        fuente, y el juego «¿Dónde me detengo?» (escenas SVG).
 *                     4. Sismógrafo de bolsillo: acelerómetro del teléfono
 *                        (DeviceMotionEvent) o sacudida simulada en escritorio.
 *                     5. «Explícamelo en lectura fácil»: VIVA IA (IA.redactar)
 *                        explica un sismo o lugar en frases cortas; sin clave hay
 *                        un texto fijo de lectura fácil hecho con los datos.
 *                     6. SOS con gesto (experimental): palma abierta 2 s frente a
 *                        la cámara (MediaPipe Gesture Recognizer, en el
 *                        dispositivo). Es un gesto de ACTIVACIÓN, no traduce LSC.
 *  LÍMITE ÉTICO     NO se inventan señas de la Lengua de Señas Colombiana (LSC)
 *                   ni se anima un «avatar que hace señas». Se usan pictogramas
 *                   de POSTURAS del cuerpo y texto en lectura fácil, y se remite
 *                   al INSOR. Las explicaciones en LSC deben elaborarse y
 *                   validarse con intérpretes y la comunidad sorda (INSOR,
 *                   FENASCOL). Nada de esto es un sistema oficial de alerta: el
 *                   oficial es el Servicio Geológico Colombiano / UNGRD.
 *  ACCESIBILIDAD    Diálogo con foco atrapado y Esc; botones ≥ 48 px; textos
 *                   en vivo con aria-live; sin destellos (pulso ≤ 0,5 Hz, WCAG
 *                   2.3.1) y sin animación con prefers-reduced-motion.
 *  FUENTES (vía)    UNGRD citada por Blu Radio (18-ago-2023); IDIGER en
 *                   bogota.gov.co (13-ago-2026); FEMA Ready.gov «Terremotos».
 *  PRIVACIDAD       No se guarda ni se envía la ubicación. A la IA solo van los
 *                   datos públicos del sismo (USGS) o el nombre de un lugar.
 *                   Preferencias en localStorage['cv360.senasegura'].
 *  DEPENDE DE       Geo, Datos, Mapa (seleccionado), IA (redactar, lista),
 *                   Mensajero (abrir), App (toast) — todos opcionales.
 *  API              SenaSegura.abrir(seccion?), cerrar(), alerta({nivel, origen, contexto}),
 *                   cerrarAlerta(), decir(texto), conectar()
 * ============================================================================
 */
const SenaSegura = (() => {
  const $ = (id) => document.getElementById(id);
  const LS = 'cv360.senasegura';
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pref = (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } })();
  const guardar = () => { try { localStorage.setItem(LS, JSON.stringify(pref)); } catch { /* sin espacio */ } };
  const toast = (m) => (typeof App !== 'undefined' && App.toast ? App.toast(m) : null);
  const movReducido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Enlaces (insor.gov.co y fenascol.org.co respondieron el 19-dic-2026) ---------- */
  const URL_INSOR = 'https://www.insor.gov.co/';
  const URL_FENASCOL = 'https://fenascol.org.co/';
  const AVISO_LSC = 'Las explicaciones en LSC deben ser elaboradas y validadas con intérpretes y la comunidad sorda (INSOR, FENASCOL).';
  const TERMINOS = ['sismo', 'réplica', 'evacuar', 'punto de encuentro', 'auxilio', 'herido', 'peligro', 'puente'];

  /* ---------- Pictogramas SVG (posturas del cuerpo; nunca manos ni señas) ---------- */
  const S = (cuerpo, vb = '0 0 120 120') => `<svg viewBox="${vb}" aria-hidden="true" focusable="false" class="ss-picto-svg">${cuerpo}</svg>`;
  const trazo = 'fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"';
  const PICTO = {
    agachate: S(`<path ${trazo} d="M40 12 V38 M30 28 L40 38 L50 28" opacity=".8"/><circle cx="40" cy="70" r="10" fill="currentColor"/><path ${trazo} d="M50 66 Q66 56 82 72 L60 98 L94 100 M54 64 Q44 50 30 60"/><path ${trazo} d="M12 108 H108" opacity=".55"/>`),
    cubrete: S(`<path ${trazo} d="M8 40 H112 M20 40 V106 M100 40 V106"/><circle cx="42" cy="74" r="9" fill="currentColor"/><path ${trazo} d="M51 70 Q64 62 78 76 L60 98 L88 100 M54 68 Q45 56 33 64"/>`),
    sujetate: S(`<path ${trazo} d="M8 40 H112 M20 40 V106 M100 40 V106"/><circle cx="40" cy="74" r="9" fill="currentColor"/><path ${trazo} d="M49 70 Q62 62 76 76 L58 98 L86 100 M52 68 Q43 56 31 64 M62 70 L98 66"/><circle cx="100" cy="66" r="7" fill="currentColor"/>`),
    atrapado: S(`<path ${trazo} d="M10 34 L110 58 M14 62 L106 40"/><circle cx="58" cy="82" r="9" fill="currentColor"/><path ${trazo} d="M44 104 L58 92 L74 104 M58 92 V96"/><path d="M60 8 l6 12 h-12 z" fill="currentColor"/>`),
    sordo: S(`<path ${trazo} d="M46 92 Q34 92 34 78 Q34 66 44 58 Q38 30 60 26 Q86 24 86 50 Q86 64 72 74 Q66 80 66 90 Q64 104 50 102"/><path ${trazo} d="M56 54 Q62 44 70 52"/><path ${trazo} d="M20 104 L100 20" stroke="#ef4444"/>`),
    herido: S(`<circle cx="60" cy="60" r="44" ${trazo}/><path d="M50 30 h20 v20 h20 v20 h-20 v20 h-20 v-20 h-20 v-20 h20 z" fill="currentColor"/>`),
    agua: S(`<path d="M60 14 C60 14 30 52 30 72 A30 30 0 0 0 90 72 C90 52 60 14 60 14 Z" fill="currentColor"/><path d="M46 74 Q48 88 62 90" fill="none" stroke="#0b1620" stroke-width="6" stroke-linecap="round"/>`),
    bien: S(`<circle cx="60" cy="60" r="44" ${trazo}/><path ${trazo} d="M38 62 L54 78 L84 44" stroke-width="10"/>`),
    llamar: S(`<rect x="34" y="12" width="52" height="96" rx="10" ${trazo}/><text x="60" y="72" text-anchor="middle" font-size="30" font-weight="900" fill="currentColor" font-family="Inter, sans-serif">123</text>`),
    vibra: S(`<rect x="40" y="18" width="40" height="84" rx="8" ${trazo}/><path ${trazo} d="M24 40 l-8 10 l8 10 l-8 10 M96 40 l8 10 l-8 10 l8 10"/>`),
  };

  // Alerta vial: octógono PARE y señal de prohibido sobre puente y ladera.
  const PICTO_PARE = S('<path d="M38 6 H82 L114 38 V82 L82 114 H38 L6 82 V38 Z" fill="#dc2626" stroke="#fff" stroke-width="6"/><text x="60" y="72" text-anchor="middle" font-size="31" font-weight="900" fill="#fff" font-family="Inter, sans-serif">PARE</text>');
  const PICTO_PROHIBIDO = S('<circle cx="60" cy="60" r="52" fill="#fff" stroke="#dc2626" stroke-width="10"/><path d="M18 44 L40 26 L54 40 L40 70 Z" fill="#92400e"/><path d="M26 78 H96 M34 78 Q60 56 86 78" fill="none" stroke="#475569" stroke-width="6"/><path d="M40 82 V96 M80 82 V96" stroke="#475569" stroke-width="6"/><path d="M24 24 L96 96" stroke="#dc2626" stroke-width="10" stroke-linecap="round"/>');

  /* ---------- Niveles de peligro: color + FORMA + texto (no solo color) ---------- */
  const NIVELES = {
    1: { nombre: 'BAJO', frase: 'Movimiento leve', color: '#facc15', forma: '<circle cx="50" cy="50" r="42"/>', simbolo: '1' },
    2: { nombre: 'MEDIO', frase: 'Movimiento fuerte', color: '#fb923c', forma: '<path d="M50 6 L94 50 L50 94 L6 50 Z"/>', simbolo: '2' },
    3: { nombre: 'ALTO', frase: 'Movimiento muy fuerte', color: '#f87171', forma: '<path d="M50 6 L96 90 H4 Z"/>', simbolo: '!' },
  };
  const iconoNivel = (n) => {
    const v = NIVELES[n];
    return `<svg viewBox="0 0 100 100" class="ss-nivel-forma" aria-hidden="true" focusable="false"><g fill="${v.color}" stroke="#fff" stroke-width="4">${v.forma}</g><text x="50" y="${n === 3 ? 76 : 66}" text-anchor="middle" font-size="${n === 3 ? 46 : 44}" font-weight="900" fill="#000" font-family="Inter, sans-serif">${v.simbolo}</text></svg>`;
  };

  /* ---------- Mensajes de auxilio (lo que el teléfono dice en voz alta) ---------- */
  const AUXILIO = [
    { id: 'sordo', etq: 'Soy sordo/a, escríbame', voz: 'Soy una persona sorda. No puedo oírle. Por favor, escríbame o hable frente a la pantalla para que yo lea.', grande: 'SOY SORDO/A. NO OIGO. ESCRÍBAME O HABLE A LA PANTALLA.' },
    { id: 'atrapado', etq: 'Estoy atrapado/a', voz: 'Estoy atrapado. Necesito ayuda para salir.', grande: 'ESTOY ATRAPADO/A. NECESITO AYUDA PARA SALIR.' },
    { id: 'herido', etq: 'Estoy herido/a', voz: 'Estoy herido. Necesito atención médica.', grande: 'ESTOY HERIDO/A. NECESITO ATENCIÓN MÉDICA.' },
    { id: 'agua', etq: 'Necesito agua', voz: 'Necesito agua, por favor.', grande: 'NECESITO AGUA, POR FAVOR.' },
    { id: 'llamar', etq: 'Llame al 123 por mí', voz: 'Por favor, llame al uno, dos, tres por mí. Yo no puedo hablar por teléfono.', grande: 'POR FAVOR, LLAME AL 123 POR MÍ.' },
    { id: 'bien', etq: 'Estoy bien', voz: 'Estoy bien. No estoy herido.', grande: 'ESTOY BIEN. NO ESTOY HERIDO/A.' },
  ];

  /* ---------- Seguridad vial ante sismos (con fuente) ---------- */
  const F_UNGRD = { txt: 'UNGRD, citada por Blu Radio (18-ago-2023)', url: 'https://www.bluradio.com/motor/que-hacer-si-tiembla-y-esta-conduciendo-esto-dicen-las-autoridades-so35' };
  const F_IDIGER = { txt: 'IDIGER, en bogota.gov.co (13-ago-2026)', url: 'https://bogota.gov.co/mi-ciudad/ambiente/antes-durante-y-despues-de-terremoto-o-sismo-medidas-seguridad-bogota' };
  const F_FEMA = { txt: 'FEMA, Ready.gov «Terremotos»', url: 'https://www.ready.gov/es/terremotos' };
  const REGLAS = [
    { ico: '🐢', t: 'Baja la velocidad poco a poco', d: 'No frenes de golpe: el carro puede patinar o te pueden chocar.', f: F_UNGRD },
    { ico: '↘️', t: 'Oríllate en un lugar seguro', d: 'Una bahía, una berma ancha o un carril de emergencia. No te quedes parado en medio del tráfico.', f: F_UNGRD },
    { ico: '🌉', t: 'Lejos de puentes', d: 'No te detengas sobre ni debajo de un puente: puede caer o soltar pedazos.', f: F_FEMA },
    { ico: '⚡', t: 'Lejos de postes y cables', d: 'Los postes y las redes eléctricas pueden caer.', f: F_IDIGER },
    { ico: '🏢', t: 'Lejos de edificios, árboles y vidrios', d: 'Pueden caer vidrios, ramas o pedazos de fachada.', f: F_IDIGER },
    { ico: '⛰️', t: 'No pares junto a laderas', d: 'Barrancos y zonas de derrumbe son peligrosos. Sigue despacio hasta un sitio despejado.', f: F_UNGRD },
    { ico: '🅿️', t: 'Freno de mano', d: 'Cuando pares, sube el freno de mano y espera a que termine el movimiento.', f: F_FEMA },
    { ico: '🔍', t: 'Después: revisa la vía', d: 'Antes de seguir, mira si hay derrumbes, grietas o cables caídos. Infórmate con las autoridades.', f: F_UNGRD },
  ];

  /* ---------- Estado ---------- */
  const est = {
    seccion: pref.seccion || 'lecciones',
    trasAlerta: null,      // función que corre una vez al cerrar la alerta (simulacro)
    focoPrevio: null,
    alerta: null,          // { nivel, origen, intervaloVibra, focoPrevio }
    vibrar: pref.vibrar !== false,
    rec: null, escuchando: false,
    sismo: { activo: false, modo: null, muestras: [], pico: 0, grav: null, raf: 0, sim: null, ultimaAlerta: 0, umbral: pref.umbral || 2.0, hayDatos: false, temporizador: 0 },
    juego: { escena: 0, hechos: new Set(), aciertos: 0, errores: 0 },
  };

  /* ======================================================================
     VOZ: texto a voz (es-CO → es-*) y voz a texto (SpeechRecognition)
     ====================================================================== */
  let voces = [];
  const cargarVoces = () => { if ('speechSynthesis' in window) voces = speechSynthesis.getVoices(); };
  const vozEs = () => voces.find((v) => /^es[-_]CO/i.test(v.lang)) || voces.find((v) => /^es[-_](419|MX|US)/i.test(v.lang)) || voces.find((v) => /^es/i.test(v.lang)) || null;
  function decir(texto) {
    if (!('speechSynthesis' in window)) { toast('Este navegador no puede hablar en voz alta. Muestre la pantalla.'); return false; }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texto);
      const v = vozEs();
      if (v) u.voice = v;
      u.lang = v?.lang || 'es-CO';
      u.rate = 0.92; u.volume = 1;
      speechSynthesis.speak(u);
      return true;
    } catch { return false; }
  }
  const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;

  /* ======================================================================
     VENTANA PRINCIPAL (diálogo accesible)
     ====================================================================== */
  const SECCIONES = [
    { id: 'lecciones', ico: '📚', t: 'Lecciones' },
    { id: 'juegos', ico: '🎮', t: 'Juegos' },
    { id: 'simulacro', ico: '⏱️', t: 'Simulacro' },
    { id: 'lab', ico: '⛰️', t: 'Laboratorio', c: 'Lab' },
    { id: 'dicc', ico: '📕', t: 'Diccionario', c: 'Palabras' },
    { id: 'auxilio', ico: '🆘', t: 'Auxilio' },
    { id: 'alerta', ico: '⚠️', t: 'Alerta' },
    { id: 'sismografo', ico: '📈', t: 'Sismógrafo', c: 'Sensor' },
    { id: 'facil', ico: '📖', t: 'Lectura fácil IA', c: 'Fácil' },
  ];

  function crear() {
    if ($('ssVentana')) return;
    const fondo = document.createElement('div');
    fondo.className = 'ss-fondo'; fondo.id = 'ssFondo'; fondo.hidden = true;
    fondo.innerHTML = `
      <div class="ss-ventana" id="ssVentana" role="dialog" aria-modal="true" aria-labelledby="ssTitulo" aria-describedby="ssAvisoLsc">
        <header class="ss-cab">
          <div class="ss-cab-tit">
            <span class="ss-logo">${logoSVG('ss-logo-cab')}</span>
            <div class="ss-cab-txt"><h2 id="ssTitulo">SeñaSegura</h2><p>Educación vial y prevención sísmica inclusiva</p></div>
          </div>
          <span class="ss-offline" id="ssOffline" role="status" hidden>📴 Sin conexión: funciona lo básico</span>
          <button class="ss-cerrar" data-ss="cerrar" aria-label="Cerrar SeñaSegura">✕</button>
        </header>
        <p class="ss-aviso" id="ssAvisoLsc"><b>⚠️ Importante.</b> ${AVISO_LSC} Esta app <b>no inventa señas</b>: usa pictogramas y lectura fácil. Es <b>material educativo</b>, no un sistema oficial de alerta (el oficial es el <a href="https://www.sgc.gov.co/" target="_blank" rel="noopener">Servicio Geológico Colombiano</a> / <a href="https://portal.gestiondelriesgo.gov.co/" target="_blank" rel="noopener">UNGRD</a>). Emergencias: <b>123</b>.</p>
        <nav class="ss-pestanas" role="tablist" aria-label="Partes de SeñaSegura">
          ${SECCIONES.map((s) => `<button role="tab" id="ssTab-${s.id}" aria-label="${s.t}" aria-controls="ssSec-${s.id}" data-sec="${s.id}"><span aria-hidden="true">${s.ico}</span> ${s.c ? `<b class="ss-tab-largo">${s.t}</b><b class="ss-tab-corto" aria-hidden="true">${s.c}</b>` : s.t}</button>`).join('')}
        </nav>
        <div class="ss-bienvenida" id="ssBienvenida" hidden>
          <div class="ss-bienv-escena">
            <div class="ss-bienv-pj">${typeof SSPersonajes !== 'undefined' ? SSPersonajes.pj('sami', 'saluda') : ''}</div>
            ${logoSVG('ss-logo-bienv')}
            <div class="ss-bienv-pj">${typeof SSPersonajes !== 'undefined' ? SSPersonajes.pj('oscar', 'saluda') : ''}</div>
          </div>
          <h2>SeñaSegura</h2>
          <p class="ss-bienv-sub">Educación vial y prevención sísmica inclusiva</p>
          <p class="ss-bienv-txt">Hola, somos <b>Sami</b> y <b>Don Óscar</b>. Aprende con historietas, juegos y alertas que se <b>ven</b> y se <b>sienten</b>.</p>
          <button class="ss-btn ss-btn-alerta" id="ssEmpezar">Empezar ▶</button>
        </div>
        <div class="ss-cuerpo">
          ${SECCIONES.map((s) => `<section class="ss-sec" role="tabpanel" id="ssSec-${s.id}" aria-labelledby="ssTab-${s.id}" tabindex="-1" hidden></section>`).join('')}
        </div>
        <footer class="ss-pie">
          <span>Términos clave en LSC:</span>
          ${TERMINOS.map((t) => `<a class="ss-termino" href="${URL_INSOR}" target="_blank" rel="noopener" title="Consulte la seña de «${esc(t)}» con el INSOR">${esc(t)}</a>`).join('')}
          <a class="ss-termino ss-dicc" href="${URL_INSOR}" target="_blank" rel="noopener">📘 Consulte las señas en el INSOR</a>
          <a class="ss-termino" href="${URL_FENASCOL}" target="_blank" rel="noopener">FENASCOL</a>
        </footer>
      </div>`;
    document.body.appendChild(fondo);
    pintarAlertaSec(); pintarAuxilio(); pintarVia(); pintarSimulacro(); pintarSismografo(); pintarFacil();
    $('ssEmpezar').onclick = ocultarBienvenida;
    estadoRed();

    fondo.addEventListener('click', (e) => { if (e.target === fondo) cerrar(); });
    fondo.querySelector('[data-ss="cerrar"]').onclick = cerrar;
    fondo.querySelectorAll('[role="tab"]').forEach((b) => b.addEventListener('click', () => mostrar(b.dataset.sec)));
    fondo.querySelector('.ss-pestanas').addEventListener('keydown', (e) => {
      // Flechas entre pestañas (patrón ARIA de pestañas)
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const ids = SECCIONES.map((s) => s.id);
      let i = ids.indexOf(est.seccion);
      i = e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length;
      mostrar(ids[i]); $(`ssTab-${ids[i]}`).focus(); e.preventDefault();
    });
    fondo.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
      if (e.key === 'Tab') atraparFoco(e, $('ssVentana'));
    });
  }

  function atraparFoco(e, cont) {
    const f = [...cont.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const primero = f[0], ultimo = f[f.length - 1];
    if (e.shiftKey && document.activeElement === primero) { ultimo.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { primero.focus(); e.preventDefault(); }
  }

  function mostrar(id) {
    if (!SECCIONES.some((s) => s.id === id)) id = SECCIONES[0].id;
    est.seccion = id; pref.seccion = id; guardar();
    SECCIONES.forEach((s) => {
      const on = s.id === id;
      $(`ssTab-${s.id}`).setAttribute('aria-selected', on);
      $(`ssTab-${s.id}`).tabIndex = on ? 0 : -1;
      $(`ssSec-${s.id}`).hidden = !on;
    });
    $('ssSec-' + id).scrollTop = 0;
    // Llevar la pestaña a la vista solo si la barra desborda (móvil), y en el siguiente cuadro: evita un recálculo de diseño forzado.
    requestAnimationFrame(() => { const t = $(`ssTab-${id}`), nav = t?.parentElement; if (nav && nav.scrollWidth > nav.clientWidth + 1) t.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); });
    if (id !== 'sismografo') detenerSensor();
    if (id !== 'auxilio' && gesto.activo) pararGesto('Cámara apagada.');
    if (id === 'sismografo') dibujarSismo();
    if (id === 'facil') refrescarFacil();
    if (id !== 'simulacro' && sim.reloj) introSimulacro();
    if (typeof SSJuegos !== 'undefined') {
      if (['juegos', 'lab', 'dicc'].includes(id)) SSJuegos.pintar(id, $('ssSec-' + id));
      if (id !== 'juegos') SSJuegos.parar();
    }
  }

  function abrir(seccion) {
    crear();
    if (typeof SSJuegos !== 'undefined') SSJuegos.precargar(); // comprobación única (HEAD) de las ilustraciones opcionales
    est.focoPrevio = document.activeElement;
    $('ssFondo').hidden = false;
    mostrar(seccion || est.seccion);
    let vista = false; try { vista = sessionStorage.getItem('ss.bienvenida') === '1'; } catch { /* privado */ }
    if (!vista && !seccion) {
      $('ssBienvenida').hidden = false;
      if (typeof SSJuegos !== 'undefined') SSJuegos.ranura($('ssBienvenida'), 'bienvenida', 'fondo');
      try { sessionStorage.setItem('ss.bienvenida', '1'); } catch { /* privado */ }
      $('ssEmpezar').focus();
      est.tBienv = setTimeout(ocultarBienvenida, movReducido() ? 6000 : 4000);
    } else $(`ssTab-${est.seccion}`).focus();
  }
  function ocultarBienvenida() {
    clearTimeout(est.tBienv);
    const b = $('ssBienvenida'); if (!b || b.hidden) return;
    b.hidden = true;
    $(`ssTab-${est.seccion}`)?.focus();
  }
  function estadoRed() { if ($('ssOffline')) $('ssOffline').hidden = navigator.onLine !== false; }
  function cerrar() {
    if (!$('ssFondo') || $('ssFondo').hidden) return;
    detenerSensor(); pararEscucha(); if (gesto.activo) pararGesto('Cámara apagada.'); pararReloj(); ocultarBienvenida();
    if (typeof SSJuegos !== 'undefined') SSJuegos.parar();
    $('ssFondo').hidden = true;
    est.focoPrevio?.focus?.();
  }

  /* ======================================================================
     1. ALERTA VISUAL ACCESIBLE
     ====================================================================== */
  function pintarAlertaSec() {
    const vib = 'vibrate' in navigator;
    $('ssSec-alerta').innerHTML = `
      <div class="ss-rejilla2">
        <div class="ss-tarjeta">
          <h3>Una alerta que se VE y se SIENTE</h3>
          <p class="ss-facil">Si hay un sismo, una persona sorda no oye sirenas ni gritos. Esta alerta usa:</p>
          <ul class="ss-lista-ico">
            <li><span aria-hidden="true">🖥️</span> Pantalla completa de <b>alto contraste</b>.</li>
            <li><span aria-hidden="true">📳</span> <b>Vibración rítmica</b> del teléfono: largo · pausa · largo.</li>
            <li><span aria-hidden="true">🧍</span> Dibujos grandes: <b>Agáchate · Cúbrete · Sujétate</b>.</li>
            <li><span aria-hidden="true">🔺</span> Nivel de peligro con <b>color, forma y palabra</b> (sirve también a personas daltónicas).</li>
            <li><span aria-hidden="true">🛡️</span> <b>Sin destellos rápidos</b> (menos de 3 por segundo, norma WCAG 2.3.1).</li>
          </ul>
          <div class="ss-niveles" role="list" aria-label="Niveles de peligro">
            ${[1, 2, 3].map((n) => `<div class="ss-nivel-item" role="listitem">${iconoNivel(n)}<div><b>Nivel ${n}: ${NIVELES[n].nombre}</b><small>${NIVELES[n].frase}</small></div></div>`).join('')}
          </div>
        </div>
        <div class="ss-tarjeta">
          <h3>Probar la alerta</h3>
          <fieldset class="ss-segmento"><legend>Nivel de peligro</legend>
            ${[1, 2, 3].map((n) => `<label><input type="radio" name="ssNivel" value="${n}" ${n === 3 ? 'checked' : ''}> ${NIVELES[n].nombre}</label>`).join('')}
          </fieldset>
          <fieldset class="ss-segmento"><legend>¿Dónde estás?</legend>
            <label><input type="radio" name="ssCtx" value="edificio" ${(pref.contexto || 'edificio') === 'edificio' ? 'checked' : ''}> 🏫 En un edificio</label>
            <label><input type="radio" name="ssCtx" value="via" ${pref.contexto === 'via' ? 'checked' : ''}> 🚗 En la vía</label>
          </fieldset>
          <label class="ss-check"><input type="checkbox" id="ssVibrar" ${est.vibrar ? 'checked' : ''}> 📳 Vibrar el teléfono ${vib ? '' : '<small>(este dispositivo o navegador no permite vibrar: la alerta será solo visual)</small>'}</label>
          <button class="ss-btn ss-btn-alerta" id="ssProbar"><span aria-hidden="true">⚠️</span> Probar alerta</button>
          <h4>Conectada con el simulacro</h4>
          <p class="ss-nota">En <b>🚨 Evacuar</b> hay una casilla «🤟 Alerta visual accesible al iniciar». Si está marcada y el escenario es <b>Sismo</b>, al pulsar «Iniciar simulacro» aparece esta alerta antes de la ruta.</p>
          <label class="ss-check"><input type="checkbox" id="ssEvacPref" ${pref.evac ? 'checked' : ''}> Activar la alerta visual en el simulacro de evacuación</label>
          <p class="ss-nota">El <b>📈 Sismógrafo</b> también la dispara si el teléfono se sacude fuerte por más de 1 segundo.</p>
        </div>
      </div>`;
    $('ssVibrar').onchange = (e) => { est.vibrar = e.target.checked; pref.vibrar = est.vibrar; guardar(); };
    $('ssEvacPref').onchange = (e) => fijarEvac(e.target.checked);
    document.querySelectorAll('input[name="ssCtx"]').forEach((r) => r.onchange = () => { pref.contexto = r.value; guardar(); });
    $('ssProbar').onclick = () => alerta({ nivel: +document.querySelector('input[name="ssNivel"]:checked').value, origen: 'prueba', contexto: document.querySelector('input[name="ssCtx"]:checked').value });
  }

  function fijarEvac(on) {
    pref.evac = !!on; guardar();
    if ($('ssEvacAlerta')) $('ssEvacAlerta').checked = !!on;
    if ($('ssEvacPref')) $('ssEvacPref').checked = !!on;
  }

  const ORIGEN_TXT = {
    prueba: 'PRUEBA de la alerta visual',
    simulacro: 'SIMULACRO de evacuación por sismo',
    sensor: 'DEMOSTRACIÓN: el sismógrafo de bolsillo detectó una sacudida fuerte',
    simulada: 'DEMOSTRACIÓN con sacudida SIMULADA del sismógrafo de bolsillo',
    'simulacro-via': 'SIMULACRO de sismo en la vía',
  };

  /** Muestra la alerta a pantalla completa. opciones: { nivel: 1|2|3, origen } */
  function alerta({ nivel = 3, origen = 'prueba', contexto } = {}) {
    const tras = est.trasAlerta; est.trasAlerta = null;
    cerrarAlerta(true);
    est.trasAlerta = tras;
    const v = NIVELES[nivel] || NIVELES[3];
    // edificio: «Agáchate · Cúbrete · Sujétate»; vía: «PARE en zona segura».
    const ctx = contexto || (origen === 'simulacro' ? 'edificio' : pref.contexto || 'edificio');
    const capa = document.createElement('div');
    capa.className = `ss-alerta nivel-${nivel} ctx-${ctx}`; capa.id = 'ssAlerta';
    capa.setAttribute('role', 'alertdialog'); capa.setAttribute('aria-modal', 'true');
    capa.setAttribute('aria-labelledby', 'ssAlTit'); capa.setAttribute('aria-describedby', 'ssAlDesc');
    capa.style.setProperty('--ss-c', v.color);
    capa.innerHTML = `
      <div class="ss-al-ondas" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="ss-al-banda">${esc(ORIGEN_TXT[origen] || ORIGEN_TXT.prueba)} · demostración educativa · <b>no es una alerta oficial</b> (SGC / UNGRD)</div>
      <div class="ss-al-cuerpo">
        <div class="ss-al-nivel">${iconoNivel(nivel)}<div><span>Nivel ${nivel} de 3</span><b>PELIGRO ${v.nombre}</b><small>${v.frase}</small></div></div>
        ${ctx === 'via' ? `
        <h2 id="ssAlTit">¡SISMO! Deténgase en zona segura</h2>
        <div class="ss-al-pj" aria-hidden="true">${typeof SSPersonajes !== 'undefined' ? SSPersonajes.pj('oscar', 'senala', { boca: 'habla', preocupado: true }) : ''}<p class="ss-al-globo"><b>Don Óscar:</b> ¡Baje la velocidad y busque una berma ancha, lejos de puentes, taludes y cables!</p></div>
        <ol class="ss-al-pasos ss-al-pasos-via" aria-label="Qué hacer ahora">
          <li><div class="ss-al-picto">${PICTO_PARE}</div><b>PARE en el próximo punto seguro</b><small>baje la velocidad poco a poco</small></li>
          <li><div class="ss-al-picto">${PICTO_PROHIBIDO}</div><b>No detenerse bajo puentes ni laderas</b><small>lejos de postes y cables</small></li>
        </ol>
        <ul class="ss-al-desc" id="ssAlDesc">
          <li>Oríllate en una bahía o berma ancha.</li>
          <li>Sube el freno de mano y espera.</li>
          <li>Cuando pare: revisa si hay derrumbes o cables caídos.</li>
          <li>Si necesitas ayuda, toca SOS.</li>
        </ul>` : `
        <h2 id="ssAlTit">¡SISMO! Protégete ya</h2>
        <div class="ss-al-pj" aria-hidden="true">${typeof SSPersonajes !== 'undefined' ? SSPersonajes.pj('sami', 'agacha') : ''}<p class="ss-al-globo"><b>Sami:</b> ¡Me agacho, me cubro y me sujeto!</p></div>
        <ol class="ss-al-pasos" aria-label="Qué hacer ahora">
          <li><div class="ss-al-picto">${PICTO.agachate}</div><b>1. AGÁCHATE</b></li>
          <li><div class="ss-al-picto">${PICTO.cubrete}</div><b>2. CÚBRETE</b><small>bajo una mesa firme</small></li>
          <li><div class="ss-al-picto">${PICTO.sujetate}</div><b>3. SUJÉTATE</b><small>de la pata de la mesa</small></li>
        </ol>
        <ul class="ss-al-desc" id="ssAlDesc">
          <li>Aléjate de ventanas y vidrios.</li>
          <li>No uses el ascensor.</li>
          <li>Cuando pare: sal con calma al punto de encuentro.</li>
          <li>Si vas en carro: baja la velocidad y oríllate lejos de puentes y postes.</li>
        </ul>`}
        <div class="ss-al-botones">
          <button class="ss-btn ss-btn-sos ss-btn-sos-grande" data-al="sos">🆘 SOS</button>
          <button class="ss-btn ss-btn-ubic" data-al="ubic">📍 Compartir ubicación</button>
          <button class="ss-btn ss-btn-ok" data-al="ok">✅ Ya pasó · cerrar</button>
          <button class="ss-btn ss-btn-sec" data-al="vibra" aria-pressed="${est.vibrar}">📳 Vibración: ${est.vibrar ? 'sí' : 'no'}</button>
        </div>
      </div>`;
    document.body.appendChild(capa);
    est.alerta = { nivel, origen, focoPrevio: document.activeElement, intervaloVibra: 0 };
    capa.querySelector('[data-al="ok"]').onclick = () => cerrarAlerta();
    capa.querySelector('[data-al="sos"]').onclick = () => { est.trasAlerta = null; cerrarAlerta(); abrir('auxilio'); };
    capa.querySelector('[data-al="ubic"]').onclick = () => {
      est.trasAlerta = null; cerrarAlerta(true); cerrar();
      if (typeof Mensajero !== 'undefined') Mensajero.abrir({ plantillas: ['aqui'] }); else toast('El Mensajero no está disponible.');
    };
    capa.querySelector('[data-al="vibra"]').onclick = (e) => {
      est.vibrar = !est.vibrar; pref.vibrar = est.vibrar; guardar();
      e.currentTarget.textContent = `📳 Vibración: ${est.vibrar ? 'sí' : 'no'}`; e.currentTarget.setAttribute('aria-pressed', est.vibrar);
      if ($('ssVibrar')) $('ssVibrar').checked = est.vibrar;
      est.vibrar ? vibrarRitmo() : pararVibra();
    };
    capa.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); cerrarAlerta(); }
      if (e.key === 'Tab') atraparFoco(e, capa);
    });
    vibrarRitmo();
    capa.querySelector('[data-al="ok"]').focus();
  }

  // Patrón rítmico: largo · pausa · largo · pausa · largo · silencio (se repite cada 3 s, hasta 60 s).
  const PATRON = [600, 300, 600, 300, 600];
  let vibrando = false;
  // El navegador solo deja vibrar después de que la persona toque la página.
  const puedeVibrar = () => 'vibrate' in navigator && (!navigator.userActivation || navigator.userActivation.hasBeenActive);
  function vibrarRitmo() {
    if (!est.alerta || !est.vibrar || !puedeVibrar()) return;
    pararVibra();
    const inicio = Date.now();
    vibrando = true;
    const pulso = () => { try { navigator.vibrate(PATRON); } catch { /* sin permiso */ } };
    pulso();
    est.alerta.intervaloVibra = setInterval(() => { if (Date.now() - inicio > 60000) pararVibra(); else pulso(); }, 3000);
  }
  function pararVibra() {
    if (est.alerta?.intervaloVibra) { clearInterval(est.alerta.intervaloVibra); est.alerta.intervaloVibra = 0; }
    if (vibrando) { vibrando = false; try { navigator.vibrate(0); } catch { /* nada */ } }
  }
  function cerrarAlerta(silencioso) {
    const capa = $('ssAlerta'); if (!capa) return;
    pararVibra();
    const foco = est.alerta?.focoPrevio;
    capa.remove(); est.alerta = null;
    est.sismo.ultimaAlerta = Date.now();
    if (!silencioso) foco?.focus?.();
    const tras = est.trasAlerta; est.trasAlerta = null;
    if (tras) tras();
  }

  /* ---------- Enganche con el simulacro de evacuación (sin tocar su lógica) ---------- */
  function engancharEvacuacion() {
    const btn = $('btnEvacuar'); if (!btn || $('ssEvacAlerta')) return;
    const lbl = document.createElement('label');
    lbl.className = 'capa ss-evac-check';
    lbl.innerHTML = `<input type="checkbox" id="ssEvacAlerta" ${pref.evac ? 'checked' : ''}> 🤟 Alerta visual accesible al iniciar <small>(SeñaSegura · solo sismo)</small>`;
    btn.closest('.botones')?.insertAdjacentElement('afterend', lbl);
    $('ssEvacAlerta').onchange = (e) => fijarEvac(e.target.checked);
    btn.addEventListener('click', () => {
      if (!pref.evac || btn.disabled) return;
      const esc = document.querySelector('#evacEscenario button.activo')?.dataset.esc;
      if (esc !== 'sismo') return;   // «Agáchate, cúbrete, sujétate» no aplica a inundación
      alerta({ nivel: 3, origen: 'simulacro' });
    });
  }

  /* ======================================================================
     2. AUXILIO BIDIRECCIONAL
     ====================================================================== */
  function pintarAuxilio() {
    const hayVoz = 'speechSynthesis' in window;
    const hayOido = !!SR();
    $('ssSec-auxilio').innerHTML = `
      <div class="ss-rejilla2">
        <div class="ss-tarjeta">
          <h3><span aria-hidden="true">🗣️</span> Yo pido ayuda <small>(el teléfono lo dice en voz alta)</small></h3>
          <p class="ss-facil">Toca un dibujo. El teléfono <b>habla por ti</b> y muestra el mensaje en <b>letra gigante</b> para el rescatista.</p>
          ${hayVoz ? '' : '<p class="ss-nota ss-nota-alerta">Este navegador no puede hablar: el mensaje se mostrará solo en letra grande.</p>'}
          <div class="ss-aux-rejilla">
            ${AUXILIO.map((a) => `<button class="ss-aux" data-aux="${a.id}"><span class="ss-aux-picto">${PICTO[a.id]}</span><b>${esc(a.etq)}</b></button>`).join('')}
          </div>
          <button class="ss-btn ss-btn-familia" id="ssFamilia"><span aria-hidden="true">💬</span> Avisar a la familia (WhatsApp / SMS)</button>
          <p class="ss-nota">Abre el Mensajero de la app con «Necesito ayuda» y «Escríbeme, no me llames». Tú revisas y envías.</p>
        </div>
        <div class="ss-tarjeta">
          <h3><span aria-hidden="true">👂</span> El rescatista responde <small>(su voz se vuelve texto)</small></h3>
          <p class="ss-facil">El rescatista habla cerca del teléfono. Tú lees lo que dice aquí abajo.</p>
          <button class="ss-btn ss-btn-oido" id="ssEscuchar" aria-pressed="false" ${hayOido ? '' : 'disabled'}><span aria-hidden="true">🎙️</span> <span>Escuchar al rescatista</span></button>
          <p class="ss-nota" id="ssOidoEstado">${hayOido ? 'Usa el reconocimiento de voz del navegador (español de Colombia). Necesita permiso del micrófono e internet.' : 'Este navegador no convierte voz en texto. El rescatista puede escribir en el cuadro de abajo.'}</p>
          <div class="ss-transcripcion" id="ssTranscripcion" aria-live="polite" aria-label="Lo que dice el rescatista">…</div>
          <label class="ss-campo">O el rescatista escribe aquí:
            <textarea id="ssEscribe" rows="2" placeholder="Ej.: Quédese quieto. Ya vamos por usted."></textarea>
          </label>
          <div class="ss-fila-btn">
            <button class="ss-btn ss-btn-sec" id="ssVerGrande"><span aria-hidden="true">🔠</span> Ver en grande</button>
            <button class="ss-btn ss-btn-sec" id="ssBorrar"><span aria-hidden="true">🧹</span> Borrar</button>
          </div>
        </div>
      </div>
      <div class="ss-tarjeta ss-gesto">
        <h3><span aria-hidden="true">✋</span> SOS con un gesto <small>(experimental)</small></h3>
        <p class="ss-facil">Si no puedes tocar la pantalla, muestra la <b>palma abierta</b> a la cámara durante <b>2 segundos</b>: el teléfono pide ayuda en voz alta y en letra gigante.</p>
        <p class="ss-rotulo-demo" role="note"><b>Gesto de activación, NO es traducción de LSC.</b> La imagen de la cámara se analiza solo en este dispositivo (MediaPipe) y no se envía a ningún servidor.</p>
        <div class="ss-gesto-cuerpo">
          <video id="ssGestoVideo" class="ss-gesto-video" muted playsinline aria-label="Vista de la cámara" hidden></video>
          <div class="ss-gesto-panel">
            <div class="ss-fila-btn">
              <button class="ss-btn ss-btn-ok" id="ssGestoIr"><span aria-hidden="true">📷</span> Activar SOS con gesto</button>
              <button class="ss-btn ss-btn-sec" id="ssGestoParar" hidden><span aria-hidden="true">⏹</span> Apagar cámara</button>
            </div>
            <div class="ss-gesto-barra" aria-hidden="true"><i id="ssGestoProg"></i></div>
            <p class="ss-nota" id="ssGestoEstado" aria-live="polite">La primera vez descarga el reconocedor (unos 8 MB). Necesita permiso de cámara e internet.</p>
          </div>
        </div>
      </div>`;
    $('ssSec-auxilio').querySelectorAll('[data-aux]').forEach((b) => b.onclick = () => {
      const a = AUXILIO.find((x) => x.id === b.dataset.aux);
      decir(a.voz);
      grande(a.grande, { repetir: a.voz });
    });
    $('ssFamilia').onclick = avisarFamilia;
    $('ssEscuchar').onclick = () => (est.escuchando ? pararEscucha() : escuchar());
    $('ssEscribe').oninput = (e) => { $('ssTranscripcion').textContent = e.target.value || '…'; };
    $('ssVerGrande').onclick = () => { const t = $('ssTranscripcion').textContent.trim(); if (t && t !== '…') grande(t, { rescatista: true }); };
    $('ssBorrar').onclick = () => { $('ssTranscripcion').textContent = '…'; $('ssEscribe').value = ''; };
    $('ssGestoIr').onclick = activarGesto;
    $('ssGestoParar').onclick = () => pararGesto('Cámara apagada.');
  }

  /* ---------- SOS con gesto (MediaPipe Gesture Recognizer, todo en el dispositivo) ---------- */
  // Versión fijada para que la demo no cambie sola. El gesto «Open_Palm» sostenido 2 s activa el SOS.
  const MP_VER = '0.10.14';
  const MP_JS = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.mjs`;
  const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/wasm`;
  const MP_MODELO = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
  const GESTO_S = 2;
  const gesto = { rec: null, flujo: null, raf: 0, desde: 0, ultimoT: -1, activo: false };
  const estadoGesto = (t) => { if ($('ssGestoEstado')) $('ssGestoEstado').textContent = t; };

  async function activarGesto() {
    if (gesto.activo) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { estadoGesto('Este navegador o esta conexión (sin https) no permite usar la cámara.'); return; }
    const b = $('ssGestoIr'); b.disabled = true;
    try {
      if (!gesto.rec) {
        estadoGesto('Descargando el reconocedor de gestos…');
        const vision = await import(MP_JS);
        const archivos = await vision.FilesetResolver.forVisionTasks(MP_WASM);
        gesto.rec = await vision.GestureRecognizer.createFromOptions(archivos, {
          baseOptions: { modelAssetPath: MP_MODELO, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 1,
        });
      }
      estadoGesto('Pidiendo permiso para la cámara…');
      gesto.flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      const v = $('ssGestoVideo');
      v.srcObject = gesto.flujo; v.hidden = false;
      await v.play();
      gesto.activo = true; gesto.desde = 0; gesto.ultimoT = -1;
      $('ssGestoParar').hidden = false;
      estadoGesto('📷 Cámara activa: muestra la palma abierta ✋ durante 2 segundos.');
      bucleGesto();
    } catch (e) {
      const n = e?.name;
      estadoGesto(n === 'NotAllowedError' ? 'No hay permiso para la cámara. Puedes usar los botones de auxilio.'
        : n === 'NotFoundError' ? 'No se encontró cámara en este dispositivo.'
        : 'No se pudo iniciar el reconocedor de gestos (¿sin internet?). Usa los botones de auxilio.');
      pararGesto();
    } finally { b.disabled = false; }
  }

  function bucleGesto() {
    const v = $('ssGestoVideo');
    const paso = () => {
      if (!gesto.activo) return;
      if (v.readyState >= 2 && v.currentTime !== gesto.ultimoT) {
        gesto.ultimoT = v.currentTime;
        let nombre = '', score = 0;
        try {
          const r = gesto.rec.recognizeForVideo(v, performance.now());
          const g = r.gestures?.[0]?.[0];
          if (g) { nombre = g.categoryName; score = g.score; }
        } catch { /* cuadro perdido */ }
        const ahora = performance.now();
        if (nombre === 'Open_Palm' && score > 0.6) { if (!gesto.desde) gesto.desde = ahora; } else gesto.desde = 0;
        const prog = gesto.desde ? Math.min(1, (ahora - gesto.desde) / (GESTO_S * 1000)) : 0;
        if ($('ssGestoProg')) $('ssGestoProg').style.width = `${Math.round(prog * 100)}%`;
        if (prog >= 1) {
          pararGesto('✋ Gesto reconocido: se activó el SOS.');
          const a = AUXILIO.find((x) => x.id === 'sordo');
          const voz = 'Necesito ayuda. ' + a.voz;
          decir(voz);
          grande('NECESITO AYUDA. ' + a.grande, { repetir: voz });
          return;
        }
      }
      gesto.raf = requestAnimationFrame(paso);
    };
    gesto.raf = requestAnimationFrame(paso);
  }

  function pararGesto(msg) {
    gesto.activo = false;
    if (gesto.raf) cancelAnimationFrame(gesto.raf); gesto.raf = 0;
    gesto.flujo?.getTracks().forEach((t) => t.stop()); gesto.flujo = null;
    const v = $('ssGestoVideo'); if (v) { v.srcObject = null; v.hidden = true; }
    if ($('ssGestoParar')) $('ssGestoParar').hidden = true;
    if ($('ssGestoProg')) $('ssGestoProg').style.width = '0%';
    if (msg) estadoGesto(msg);
  }

  function avisarFamilia() {
    if (typeof Mensajero === 'undefined') { toast('El Mensajero no está disponible.'); return; }
    cerrarAlerta(true);
    cerrar();   // el Mensajero (z 40) quedaría detrás de esta ventana
    Mensajero.abrir({ plantillas: ['ayuda', 'escribe'] });
  }

  /** Letra gigante a pantalla completa, para mostrarle el teléfono a otra persona. */
  function grande(texto, { repetir, rescatista } = {}) {
    $('ssGrande')?.remove();
    const capa = document.createElement('div');
    capa.className = 'ss-grande' + (rescatista ? ' rescatista' : ''); capa.id = 'ssGrande';
    capa.setAttribute('role', 'dialog'); capa.setAttribute('aria-modal', 'true'); capa.setAttribute('aria-label', rescatista ? 'Mensaje del rescatista' : 'Mensaje para el rescatista');
    capa.innerHTML = `
      <p class="ss-grande-quien">${rescatista ? '👂 El rescatista dice:' : '🗣️ Mensaje para usted:'}</p>
      <p class="ss-grande-txt" aria-live="assertive">${esc(texto)}</p>
      <div class="ss-al-botones">
        ${repetir ? '<button class="ss-btn ss-btn-ok" data-g="repetir">🔊 Repetir en voz alta</button>' : ''}
        ${!rescatista && SR() ? '<button class="ss-btn ss-btn-sec" data-g="responder">👂 Que me responda</button>' : ''}
        <button class="ss-btn ss-btn-sec" data-g="cerrar">✕ Cerrar</button>
      </div>`;
    document.body.appendChild(capa);
    const foco = document.activeElement;
    const salir = () => { capa.remove(); foco?.focus?.(); };
    capa.querySelector('[data-g="repetir"]')?.addEventListener('click', () => decir(repetir));
    capa.querySelector('[data-g="responder"]')?.addEventListener('click', () => { salir(); escuchar(); });
    capa.querySelector('[data-g="cerrar"]').onclick = salir;
    capa.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); salir(); } if (e.key === 'Tab') atraparFoco(e, capa); });
    capa.querySelector('button').focus();
  }

  function escuchar() {
    const Rec = SR();
    if (!Rec) { $('ssEscribe')?.focus(); return; }
    pararEscucha();
    const rec = new Rec();
    rec.lang = 'es-CO'; rec.continuous = true; rec.interimResults = true;
    let finales = '';
    rec.onresult = (e) => {
      let parcial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finales += t.trim() + '. '; else parcial += t;
      }
      $('ssTranscripcion').textContent = (finales + parcial).trim() || '…';
    };
    rec.onerror = (e) => {
      const motivo = { 'not-allowed': 'no hay permiso para el micrófono', 'service-not-allowed': 'el navegador no permite el servicio de voz', network: 'no hay conexión con el servicio de voz', 'no-speech': 'no se oyó voz', 'audio-capture': 'no se encontró micrófono' }[e.error] || e.error;
      $('ssOidoEstado').textContent = `No se pudo escuchar: ${motivo}. El rescatista puede escribir en el cuadro de abajo.`;
      pararEscucha();
    };
    rec.onend = () => { if (est.escuchando) pararEscucha(); };
    try { rec.start(); } catch { pararEscucha(); return; }
    est.rec = rec; est.escuchando = true;
    const b = $('ssEscuchar');
    if (b) { b.setAttribute('aria-pressed', 'true'); b.classList.add('activo'); b.lastElementChild.textContent = 'Escuchando… (tocar para parar)'; }
    if ($('ssOidoEstado')) $('ssOidoEstado').textContent = '🎙️ Escuchando en español de Colombia…';
  }
  function pararEscucha() {
    est.escuchando = false;
    try { est.rec?.stop(); } catch { /* ya parado */ }
    est.rec = null;
    const b = $('ssEscuchar');
    if (b) { b.setAttribute('aria-pressed', 'false'); b.classList.remove('activo'); b.lastElementChild.textContent = 'Escuchar al rescatista'; }
  }

  /* ======================================================================
     3. VÍA SEGURA: reglas con fuente y juego «¿Dónde me detengo?»
     ====================================================================== */
  // Escenas ilustrativas (no son vías reales). Cada punto: x, y en el viewBox 800×420.
  const ESCENAS = [
    {
      titulo: 'Carretera de montaña', fondo: 'montana',
      puntos: [
        { x: 690, y: 378, seguro: true, n: 'Bahía amplia en terreno plano', d: 'Bien: lugar despejado, fuera del carril y lejos de laderas, puentes y postes.', f: F_UNGRD },
        { x: 705, y: 250, seguro: true, n: 'Potrero abierto y plano', d: 'Bien: zona abierta, lejos de taludes, árboles y cables.', f: F_UNGRD },
        { x: 205, y: 272, seguro: false, n: 'Al pie del talud', d: 'Peligro: con el sismo pueden caer rocas o venir un derrumbe.', f: F_UNGRD },
        { x: 470, y: 318, seguro: false, n: 'Sobre el puente', d: 'Peligro: no te detengas sobre ni debajo de un puente; puede dañarse o soltar pedazos.', f: F_FEMA },
        { x: 318, y: 262, seguro: false, n: 'Junto al poste y los cables', d: 'Peligro: el poste y la red eléctrica pueden caer.', f: F_IDIGER },
        { x: 600, y: 326, seguro: false, n: 'En medio del carril', d: 'Peligro: no te quedes parado en medio del tráfico; oríllate en un lugar seguro.', f: F_UNGRD },
      ],
    },
    {
      titulo: 'Calle de la ciudad', fondo: 'ciudad',
      puntos: [
        { x: 640, y: 330, seguro: true, n: 'Parqueadero abierto', d: 'Bien: espacio abierto, sin edificios, postes ni árboles encima.', f: F_IDIGER },
        { x: 720, y: 258, seguro: true, n: 'Junto a la cancha abierta', d: 'Bien: sitio despejado, lejos de edificios, vidrios, postes y árboles. Oríllate sin bloquear la vía.', f: F_IDIGER },
        { x: 150, y: 250, seguro: false, n: 'Frente al edificio de vidrio', d: 'Peligro: pueden caer vidrios y pedazos de fachada.', f: F_IDIGER },
        { x: 330, y: 230, seguro: false, n: 'Bajo el puente vehicular', d: 'Peligro: no te detengas sobre ni debajo de un puente.', f: F_FEMA },
        { x: 470, y: 250, seguro: false, n: 'Bajo el árbol grande', d: 'Peligro: pueden caer ramas.', f: F_IDIGER },
        { x: 555, y: 235, seguro: false, n: 'Junto al poste de luz', d: 'Peligro: postes y cables pueden caer.', f: F_IDIGER },
        { x: 380, y: 345, seguro: false, n: 'En la mitad del cruce', d: 'Peligro: bloqueas el paso y te pueden chocar. Oríllate.', f: F_UNGRD },
      ],
    },
  ];

  function pintarVia() {
    $('ssSec-lecciones').innerHTML = `
      <div class="ss-tarjeta ss-historia" id="ssHistoria"></div>
      <div class="ss-tarjeta">
        <h3><span aria-hidden="true">🚗</span> Lección: ¿qué hacer si tiembla en carretera?</h3>
        <div id="ssLeccion" class="ss-leccion"></div>
      </div>
      <details class="ss-tarjeta ss-plegable">
        <summary><span aria-hidden="true">📋</span> Todas las reglas con su fuente</summary>
        <div class="ss-reglas">
          ${REGLAS.map((r) => `<article class="ss-regla"><span class="ss-regla-ico" aria-hidden="true">${r.ico}</span><div><b>${esc(r.t)}</b><p>${esc(r.d)}</p><a href="${r.f.url}" target="_blank" rel="noopener">Fuente: ${esc(r.f.txt)}</a></div></article>`).join('')}
        </div>
        <p class="ss-nota">Recomendaciones generales con fines educativos. Sigue siempre las indicaciones de las autoridades de tránsito y de gestión del riesgo.</p>
      </details>
      <details class="ss-tarjeta ss-plegable" id="ssMapaVial">
        <summary><span aria-hidden="true">🗺️</span> Mapa de prevención vial de Cartago (puentes y espacios abiertos)</summary>
        <div id="ssMapaCuerpo"><p class="ss-nota">Cargando datos…</p></div>
      </details>
      <div class="ss-tarjeta">
        <div class="ss-juego-cab">
          <h3><span aria-hidden="true">🎯</span> Juego: ¿Dónde me detengo?</h3>
          <div class="ss-segmento-btn" role="group" aria-label="Escena">
            ${ESCENAS.map((e, i) => `<button data-esc="${i}">${esc(e.titulo)}</button>`).join('')}
          </div>
        </div>
        <p class="ss-facil">Está temblando y vas en carro. <b>Toca los lugares</b> y descubre cuáles son seguros (✔) y cuáles peligrosos (✖). Encuentra los lugares seguros.</p>
        <div class="ss-juego-cuerpo">
          <div class="ss-escena" id="ssEscena"></div>
          <div class="ss-juego-pie">
            <p class="ss-marcador" id="ssMarcador" aria-live="polite"></p>
            <div class="ss-retro" id="ssRetro" aria-live="polite">Toca un círculo blanco en el dibujo (o usa Tab y Enter).</div>
          </div>
        </div>
      </div>`;
    $('ssSec-lecciones').querySelectorAll('[data-esc]').forEach((b) => b.onclick = () => iniciarEscena(+b.dataset.esc));
    // El mapa vial solo descarga sus datos cuando el usuario abre la tarjeta.
    $('ssMapaVial').addEventListener('toggle', () => { if ($('ssMapaVial').open) pintarMapaVial(); });
    iniciarEscena(0);
    pintarLeccion();
    if (typeof SSJuegos !== 'undefined') SSJuegos.historieta($('ssHistoria'));
  }

  /* ======================================================================
     MAPA DE PREVENCIÓN VIAL (punto 5 de los bocetos)
     Dibujo SVG propio (no toca mapa.js). Datos:
       · data/puentes.geojson — tramos de vía marcados como puente en OpenStreetMap
         (© OpenStreetMap contributors, ODbL 1.0), descargados una vez con Overpass.
       · data/espacio_publico.geojson — parques existentes (Gobernación del Valle,
         servicio cartográfico CARTAGO). Se muestran como «espacio abierto de referencia»,
         no como zona segura garantizada. Los parques «propuestos» se excluyen.
       · data/perimetro_urbano.geojson — contorno urbano de referencia.
     No se marcan taludes ni zonas de deslizamiento: no hay datos oficiales cargados.
     ====================================================================== */
  const mapaVial = { datos: null, filtro: 'seguros', sel: null };
  const PEATONAL = new Set(['footway', 'path', 'cycleway', 'steps', 'pedestrian']);

  async function pintarMapaVial() {
    const cuerpo = $('ssMapaCuerpo'); if (!cuerpo) return;
    if (!mapaVial.datos) {
      try {
        const [pu, ep, pe, ri] = await Promise.all(['puentes', 'espacio_publico', 'perimetro_urbano', 'rios']
          .map((n) => fetch(`data/${n}.geojson`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })));
        mapaVial.datos = { pu, ep, pe, ri };
      } catch (e) {
        cuerpo.innerHTML = '<p class="ss-nota">No se pudieron cargar los datos del mapa (¿sin conexión y sin copia guardada?). Las reglas y el juego siguen disponibles.</p>';
        return;
      }
    }
    const { pu, ep, pe, ri } = mapaVial.datos;
    // Encuadre: perímetro urbano con un margen; proyección equirectangular local (x escalado por cos φ).
    const B = [-75.966, 4.684, -75.884, 4.781];
    const kx = Math.cos(4.73 * Math.PI / 180), W = 560;
    const H = Math.round(W * (B[3] - B[1]) / ((B[2] - B[0]) * kx));
    const X = (lon) => ((lon - B[0]) / (B[2] - B[0]) * W).toFixed(1);
    const Y = (lat) => ((B[3] - lat) / (B[3] - B[1]) * H).toFixed(1);
    const dentro = ([lon, lat]) => lon >= B[0] && lon <= B[2] && lat >= B[1] && lat <= B[3];
    const linea = (cs) => 'M' + cs.map(([a, b]) => `${X(a)} ${Y(b)}`).join('L');
    const anillo = (cs) => linea(cs) + 'Z';
    const centro = (g) => (typeof Geo !== 'undefined' && Geo.centroide) ? Geo.centroide(g) : g.coordinates[0][0];

    const puentes = pu.features.filter((f) => f.geometry.coordinates.some(dentro)).map((f, i) => {
      const cs = f.geometry.coordinates; const m = cs[Math.floor(cs.length / 2)];
      const peatonal = PEATONAL.has(f.properties.via);
      return { id: 'p' + i, f, m, peatonal, nombre: f.properties.nombre || (peatonal ? 'Puente peatonal sin nombre' : 'Puente vehicular sin nombre') };
    });
    const parques = ep.features.filter((f) => f.properties.tipo === 'Parque existente').map((f, i) => {
      const c = centro(f.geometry);
      return { id: 'e' + i, f, c, nombre: (f.properties.nombre && !/sin informaci/i.test(f.properties.nombre)) ? f.properties.nombre : `Parque ${i + 1}` };
    }).filter((p) => p.c && dentro(p.c));
    const nVeh = puentes.filter((p) => !p.peatonal).length, nPea = puentes.length - nVeh;

    const svg = `<svg class="ss-mapa-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="ssMapaTit ssMapaDesc">
      <title id="ssMapaTit">Mapa esquemático de Cartago con puentes y espacios abiertos</title>
      <desc id="ssMapaDesc">${nVeh} tramos de puente vehicular en rojo, ${nPea} tramos peatonales en naranja punteado y ${parques.length} parques existentes en verde. El norte está arriba.</desc>
      <rect width="${W}" height="${H}" fill="#0b1622"/>
      ${pe.features.map((f) => `<path d="${anillo(f.geometry.coordinates[0])}" fill="rgba(148,163,184,0.10)" stroke="#64748b" stroke-width="1.5" stroke-dasharray="5 4"/>`).join('')}
      ${ri.features.filter((f) => f.geometry.type === 'LineString' && f.geometry.coordinates.some(dentro)).map((f) => `<path d="${linea(f.geometry.coordinates)}" fill="none" stroke="#38bdf8" stroke-opacity="0.55" stroke-width="2.5"/>`).join('')}
      ${parques.map((p) => `<g class="ss-mv-parque" data-mv="${p.id}">${(p.f.geometry.type === 'Polygon' ? [p.f.geometry.coordinates] : p.f.geometry.coordinates).map((pol) => `<path d="${anillo(pol[0])}"/>`).join('')}<circle cx="${X(p.c[0])}" cy="${Y(p.c[1])}" r="5"/></g>`).join('')}
      ${puentes.map((p) => `<g class="ss-mv-puente ${p.peatonal ? 'peatonal' : ''}" data-mv="${p.id}"><path d="${linea(p.f.geometry.coordinates)}"/><circle cx="${X(p.m[0])}" cy="${Y(p.m[1])}" r="4.5"/></g>`).join('')}
      <g transform="translate(${W - 34} 30)" aria-hidden="true"><path d="M0 -18 L8 6 L0 0 L-8 6 Z" fill="#e2e8f0"/><text y="20" text-anchor="middle" font-size="13" font-weight="800" fill="#e2e8f0" font-family="Inter, sans-serif">N</text></g>
    </svg>`;
    cuerpo.innerHTML = `
      <p class="ss-facil">Aprende a <b>reconocer</b> dónde no conviene detenerse (puentes) y dónde hay <b>espacios abiertos</b> de referencia.</p>
      <div class="ss-mapa-wrap">
        <div class="ss-mapa-lienzo">${svg}
          <ul class="ss-mapa-ley" aria-label="Convenciones">
            <li><i class="l-puente"></i> Puente vehicular · ${nVeh} tramos en OSM · no detenerse encima ni debajo</li>
            <li><i class="l-peatonal"></i> Puente peatonal · ${nPea} tramos en OSM</li>
            <li><i class="l-parque"></i> Parque existente: espacio abierto de referencia (${parques.length})</li>
            <li><i class="l-perim"></i> Perímetro urbano · <i class="l-rio"></i> Ríos</li>
          </ul>
        </div>
        <div class="ss-mapa-panel">
          <div class="ss-segmento-btn" role="group" aria-label="Qué mostrar en la lista">
            <button data-mvf="seguros" aria-pressed="${mapaVial.filtro === 'seguros'}">🟢 Espacios abiertos</button>
            <button data-mvf="puentes" aria-pressed="${mapaVial.filtro === 'puentes'}">🌉 Puentes</button>
            <button data-mvf="guia" aria-pressed="${mapaVial.filtro === 'guia'}">📘 Guía</button>
          </div>
          <div class="ss-mapa-lista" id="ssMapaLista" aria-live="polite"></div>
        </div>
      </div>
      <p class="ss-nota">Fuentes: puentes © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> (licencia ODbL 1.0), consulta Overpass del ${esc((pu.metadata?.descargado || '').slice(0, 10))}; la cobertura de OSM puede ser incompleta. Ríos: OpenStreetMap (ODbL). Parques y perímetro: Gobernación del Valle del Cauca, servicio cartográfico CARTAGO. <b>Ejemplo educativo:</b> un espacio abierto «de referencia» no es un punto seguro certificado; verifique en el sitio (cables, árboles, muros). Este mapa no marca taludes ni zonas de deslizamiento porque no hay datos oficiales cargados: consulte al Servicio Geológico Colombiano y a la UNGRD.</p>`;

    const lista = () => {
      const L = $('ssMapaLista'); if (!L) return;
      if (mapaVial.filtro === 'guia') {
        L.innerHTML = `<ol class="ss-mapa-guia">
          <li>Si tiembla manejando, <b>baja la velocidad poco a poco</b> y enciende las luces de parqueo.</li>
          <li><b>No te detengas</b> sobre ni debajo de los puentes (líneas rojas).</li>
          <li>Busca una berma o bahía <b>lejos de postes, cables, árboles y edificios</b>.</li>
          <li>Si vas a pie, los parques (verde) son espacios abiertos de referencia: aléjate de lo que pueda caer.</li>
          <li>Después del sismo, <b>revisa la vía</b> antes de seguir: grietas, derrumbes, cables caídos.</li>
        </ol><p class="ss-nota">Fuentes: UNGRD (citada por Blu Radio), IDIGER y FEMA Ready.gov — ver «Todas las reglas».</p>`;
        return;
      }
      const items = mapaVial.filtro === 'puentes'
        ? puentes.slice().sort((a, b) => a.peatonal - b.peatonal || a.nombre.localeCompare(b.nombre)).map((p) => [p.id, `${p.peatonal ? '🚶' : '🌉'} ${esc(p.nombre)}`, p.peatonal ? 'Tramo peatonal' : 'Tramo vehicular · no detenerse aquí'])
        : parques.map((p) => [p.id, `🟢 ${esc(p.nombre)}`, 'Espacio abierto de referencia']);
      L.innerHTML = `<ul class="ss-mapa-items">${items.map(([id, t, d]) => `<li><button data-mvi="${id}" aria-pressed="${mapaVial.sel === id}"><b>${t}</b><small>${d}</small></button></li>`).join('')}</ul>`;
      L.querySelectorAll('[data-mvi]').forEach((b) => b.onclick = () => marcar(b.dataset.mvi));
    };
    const marcar = (id, fijo) => {
      mapaVial.sel = fijo ? id : (mapaVial.sel === id ? null : id);
      cuerpo.querySelectorAll('[data-mv]').forEach((g) => g.classList.toggle('sel', g.dataset.mv === mapaVial.sel));
      cuerpo.querySelectorAll('[data-mvi]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mvi === mapaVial.sel));
    };
    cuerpo.querySelectorAll('[data-mvf]').forEach((b) => b.onclick = () => {
      mapaVial.filtro = b.dataset.mvf;
      cuerpo.querySelectorAll('[data-mvf]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      lista();
    });
    cuerpo.querySelectorAll('[data-mv]').forEach((g) => g.addEventListener('click', () => marcar(g.dataset.mv)));
    lista();
    if (mapaVial.sel) marcar(mapaVial.sel, true);
  }

  // Fondo SVG de cada escena (dibujado a mano, ilustrativo)
  function fondoEscena(tipo) {
    if (tipo === 'montana') return `
      <defs>
        <linearGradient id="ssCielo1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e3a5f"/><stop offset=".7" stop-color="#7dd3fc"/><stop offset="1" stop-color="#bae6fd"/></linearGradient>
        <linearGradient id="ssLadera" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4d7c0f"/><stop offset="1" stop-color="#365314"/></linearGradient>
        <linearGradient id="ssRio" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#0369a1"/></linearGradient>
      </defs>
      <rect width="800" height="420" fill="url(#ssCielo1)"/>
      <circle cx="690" cy="60" r="26" fill="#fde68a" opacity=".85"/>
      <path d="M0 190 L110 110 L200 160 L330 80 L460 170 L560 120 L690 180 L800 140 V300 H0 Z" fill="#3f6212" opacity=".5"/>
      <path d="M380 300 L800 300 L800 205 Q700 190 600 212 Q500 232 380 300 Z" fill="#65a30d"/>
      <path d="M440 300 Q460 250 470 215 L486 215 Q480 260 500 300 Z" fill="url(#ssRio)"/>
      <path d="M0 300 L0 120 L120 60 L230 110 L300 300 Z" fill="url(#ssLadera)"/>
      <path d="M160 300 L210 140 L262 150 L300 300 Z" fill="#92400e"/>
      <path d="M190 210 L236 220 M180 250 L250 262 M200 175 L240 186" stroke="#78350f" stroke-width="4"/>
      <g fill="#a8a29e" stroke="#44403c" stroke-width="2"><circle cx="228" cy="200" r="10"/><circle cx="250" cy="240" r="8"/><circle cx="214" cy="292" r="9"/><circle cx="246" cy="290" r="6"/></g>
      <g stroke="#57534e" stroke-width="6" stroke-linecap="round"><path d="M318 300 V170"/><path d="M372 300 V178"/></g>
      <g stroke="#57534e" stroke-width="4"><path d="M302 182 H334"/><path d="M356 190 H388"/></g>
      <path d="M302 182 Q340 200 356 190 M334 182 Q358 204 388 190 M302 182 Q250 160 190 120 M388 190 Q470 196 560 168" stroke="#111827" stroke-width="2" fill="none"/>
      <path d="M560 300 V250 M610 300 V248 M660 300 V246 M760 300 V244 M560 262 H780" stroke="#78350f" stroke-width="3"/>
      <g fill="#166534"><circle cx="540" cy="250" r="22"/><circle cx="560" cy="236" r="18"/></g>
      <rect x="544" y="256" width="7" height="44" fill="#713f12"/>
      <rect x="0" y="350" width="800" height="70" fill="#4d7c0f"/>
      <path d="M440 350 H500 Q520 390 540 420 H420 Q430 390 440 350 Z" fill="url(#ssRio)"/>
      <path d="M600 352 H780 L770 398 H612 Z" fill="#6b7280" stroke="#cbd5e1" stroke-width="2"/>
      <text x="691" y="414" text-anchor="middle" font-size="13" font-weight="800" fill="#f8fafc" font-family="Inter, sans-serif">BAHÍA</text>
      <rect x="0" y="300" width="800" height="52" fill="#374151"/>
      <path d="M0 326 H800" stroke="#facc15" stroke-width="4" stroke-dasharray="26 18"/>
      <rect x="400" y="292" width="140" height="66" fill="none" stroke="#e5e7eb" stroke-width="3"/>
      <g stroke="#e5e7eb" stroke-width="3">${Array.from({ length: 8 }, (_, i) => `<path d="M${408 + i * 18} 284 V296 M${408 + i * 18} 354 V366"/>`).join('')}</g>
      <path d="M400 284 H540 M400 366 H540" stroke="#e5e7eb" stroke-width="3"/>
      <g fill="#9ca3af" stroke="#4b5563" stroke-width="2"><rect x="428" y="366" width="14" height="54"/><rect x="500" y="366" width="14" height="54"/></g>
      <text x="470" y="282" text-anchor="middle" font-size="12" font-weight="800" fill="#f8fafc" font-family="Inter, sans-serif">PUENTE</text>
      <text x="230" y="132" text-anchor="middle" font-size="12" font-weight="800" fill="#fef3c7" font-family="Inter, sans-serif">TALUD</text>`;
    return `
      <defs><linearGradient id="ssCielo2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#60a5fa"/></linearGradient></defs>
      <rect width="800" height="420" fill="url(#ssCielo2)"/>
      <g fill="#1e293b"><rect x="0" y="90" width="80" height="210"/></g>
      <rect x="610" y="226" width="186" height="68" rx="4" fill="#15803d" stroke="#f8fafc" stroke-width="2"/>
      <path d="M703 226 V294" stroke="#f8fafc" stroke-width="2"/><circle cx="703" cy="260" r="12" fill="none" stroke="#f8fafc" stroke-width="2"/>
      <text x="660" y="220" text-anchor="middle" font-size="12" font-weight="800" fill="#f8fafc" font-family="Inter, sans-serif">CANCHA</text>
      <rect x="80" y="60" width="150" height="240" fill="#0e7490" stroke="#164e63" stroke-width="3"/>
      <g fill="#67e8f9" opacity=".7">${Array.from({ length: 18 }, (_, i) => `<rect x="${92 + (i % 3) * 46}" y="${74 + Math.floor(i / 3) * 36}" width="34" height="26"/>`).join('')}</g>
      <rect x="240" y="170" width="190" height="18" fill="#9ca3af" stroke="#4b5563" stroke-width="3"/>
      <g fill="#6b7280"><rect x="255" y="188" width="16" height="112"/><rect x="400" y="188" width="16" height="112"/></g>
      <rect x="0" y="300" width="800" height="120" fill="#374151"/>
      <rect x="0" y="296" width="800" height="8" fill="#9ca3af"/>
      <g fill="#f8fafc">${Array.from({ length: 6 }, (_, i) => `<rect x="${330 + i * 22}" y="318" width="12" height="64"/>`).join('')}</g>
      <rect x="470" y="200" width="10" height="100" fill="#713f12"/>
      <g fill="#15803d"><circle cx="475" cy="190" r="34"/><circle cx="452" cy="205" r="22"/><circle cx="500" cy="208" r="22"/></g>
      <g stroke="#57534e" stroke-width="5"><path d="M555 150 V300"/><path d="M535 162 H575"/></g>
      <path d="M535 162 Q480 182 420 168 M575 162 Q520 186 440 176" stroke="#111827" stroke-width="2" fill="none"/>
      <rect x="590" y="304" width="170" height="70" rx="6" fill="#475569" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="10 8"/>
      <text x="675" y="395" text-anchor="middle" font-size="14" font-weight="700" fill="#f8fafc" font-family="Inter, sans-serif">PARQUEADERO ABIERTO</text>`;
  }

  function iniciarEscena(i) {
    est.juego = { escena: i, hechos: new Set(), aciertos: 0, errores: 0 };
    const e = ESCENAS[i];
    $('ssSec-lecciones').querySelectorAll('[data-esc]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.esc === i));
    $('ssEscena').innerHTML = `
      <svg viewBox="0 0 800 420" role="group" aria-label="Escena: ${esc(e.titulo)} (ilustrativa)" class="ss-escena-svg">
        ${fondoEscena(e.fondo)}
        ${e.puntos.map((p, k) => ({ p, k })).sort((a, b) => a.p.x - b.p.x).map(({ p, k }) => `<g class="ss-punto" data-p="${k}" role="button" tabindex="0" aria-label="${esc(p.n)}" transform="translate(${p.x} ${p.y})">
            <g class="ss-punto-esc"><circle r="24" class="ss-punto-halo"/><circle r="15" class="ss-punto-centro"/><text class="ss-punto-marca" y="7" text-anchor="middle">?</text></g>
          </g>`).join('')}
      </svg>`;
    $('ssEscena').querySelectorAll('.ss-punto').forEach((g) => {
      const elegir = () => tocarPunto(+g.dataset.p, g);
      g.addEventListener('click', elegir);
      g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(); } });
    });
    $('ssRetro').className = 'ss-retro';
    $('ssRetro').textContent = 'Toca un círculo blanco en el dibujo (o usa Tab y Enter).';
    marcador();
  }
  function marcador() {
    const e = ESCENAS[est.juego.escena];
    const seguros = e.puntos.filter((p) => p.seguro).length;
    $('ssMarcador').innerHTML = `✔ Lugares seguros encontrados: <b>${est.juego.aciertos} de ${seguros}</b> · ✖ Peligros descubiertos: <b>${est.juego.errores}</b>`;
  }
  function tocarPunto(k, g) {
    const e = ESCENAS[est.juego.escena];
    const p = e.puntos[k];
    if (!est.juego.hechos.has(k)) {
      est.juego.hechos.add(k);
      if (p.seguro) est.juego.aciertos++; else est.juego.errores++;
      g.classList.add(p.seguro ? 'seguro' : 'peligro');
      g.querySelector('.ss-punto-marca').textContent = p.seguro ? '✔' : '✖';
      g.setAttribute('aria-label', `${p.n}: ${p.seguro ? 'seguro' : 'peligroso'}`);
    }
    const r = $('ssRetro');
    r.className = 'ss-retro ' + (p.seguro ? 'bien' : 'mal');
    r.innerHTML = `<b>${p.seguro ? '✔ SEGURO' : '✖ PELIGRO'} · ${esc(p.n)}.</b> ${esc(p.d)} <a href="${p.f.url}" target="_blank" rel="noopener">Fuente: ${esc(p.f.txt)}</a>`;
    marcador();
    const seguros = e.puntos.filter((x) => x.seguro).length;
    if (est.juego.aciertos === seguros && p.seguro) {
      const otra = (est.juego.escena + 1) % ESCENAS.length;
      r.insertAdjacentHTML('beforeend', ` <span class="ss-gana">🏆 ¡Encontraste todos los lugares seguros!</span> <button class="ss-btn ss-btn-sec ss-btn-mini" data-sig>Siguiente escena: ${esc(ESCENAS[otra].titulo)}</button>`);
      r.querySelector('[data-sig]').onclick = () => iniciarEscena(otra);
    }
  }

  /* ======================================================================
     LOGOTIPO, LECCIÓN VISUAL Y SIMULACRO GAMIFICADO
     ====================================================================== */
  // Logotipo: un sismograma de neón (aguamarina → dorado) que se convierte en el contorno
  // de dos manos abiertas. Es un LOGOTIPO (símbolo de cuidado), no una seña de la LSC.
  let nLogo = 0;
  function logoSVG(clase = '') {
    const id = `ssLg${++nLogo}`;
    const mano = '<path d="M58 120 L58 80 Q56 70 58 62 L56 38 Q56 32 61 32 Q66 32 66 38 L67 60 L68 28 Q68 22 74 22 Q80 22 80 28 L80 58 L82 24 Q82 18 88 18 Q94 18 94 24 L93 60 L97 34 Q98 28 103 29 Q108 30 107 36 L104 72 L114 62 Q119 57 124 61 Q128 65 124 70 L106 94 Q100 104 98 120"/>';
    return `<svg viewBox="0 0 240 130" class="ss-logo-svg ${clase}" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2dd4bf"/><stop offset=".55" stop-color="#67e8f9"/><stop offset="1" stop-color="#fbbf24"/></linearGradient>
        <filter id="${id}f" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <g fill="none" stroke="url(#${id}g)" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" filter="url(#${id}f)">
        <path d="M2 92 H9 L14 82 L19 104 L24 66 L29 116 L33 84 L36 92 H40"/>
        <g transform="translate(-16 0)">${mano}</g>
        <g transform="translate(240 0) scale(-1 1) translate(-16 0)">${mano}</g>
        <path d="M200 92 H204 L207 88 L211 98 L215 90 L218 92 H238"/>
      </g>
    </svg>`;
  }

  /* ---------- Pictogramas viales a color (160×120) ---------- */
  const insignia = (tipo, x = 132, y = 24) => tipo === 'mal'
    ? `<g class="ss-insignia" transform="translate(${x} ${y})"><path d="M0 -19 L19 14 H-19 Z" fill="#dc2626" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><text y="10" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" font-family="Inter, sans-serif">!</text></g>`
    : tipo === 'bien'
      ? `<g class="ss-insignia" transform="translate(${x} ${y})"><circle r="18" fill="#16a34a" stroke="#fff" stroke-width="3"/><path d="M-8 0 L-2 7 L9 -7" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>`
      : '';
  const carro = (x, y, c = '#38bdf8') => `<g transform="translate(${x} ${y})"><path d="M0 14 Q2 4 12 3 L18 -6 Q20 -9 25 -9 H41 Q46 -9 48 -6 L54 3 Q62 4 63 14 V20 H0 Z" fill="${c}" stroke="#0f172a" stroke-width="2.5"/><path d="M21 -4 L25 -6 H34 V2 H18 Z M38 -6 H42 L48 2 H38 Z" fill="#e0f2fe"/><circle cx="14" cy="20" r="6" fill="#111827" stroke="#e5e7eb" stroke-width="2"/><circle cx="50" cy="20" r="6" fill="#111827" stroke="#e5e7eb" stroke-width="2"/></g>`;
  const cielo = '<rect width="160" height="120" rx="14" fill="#0f2538"/>';
  const via = '<rect x="0" y="96" width="160" height="24" fill="#374151"/><path d="M6 108 H154" stroke="#facc15" stroke-width="3" stroke-dasharray="12 9"/>';
  const PV = {
    puente: `${cielo}<path d="M0 70 H160" stroke="#9ca3af" stroke-width="12"/><path d="M0 64 H160" stroke="#e5e7eb" stroke-width="3"/><path d="M14 76 Q80 30 146 76" fill="none" stroke="#9ca3af" stroke-width="7"/><rect x="22" y="76" width="12" height="22" fill="#6b7280"/><rect x="126" y="76" width="12" height="22" fill="#6b7280"/>${via}${carro(48, 80)}${insignia('mal', 136, 28)}`,
    talud: `${cielo}<path d="M0 96 V22 L36 14 L78 52 L92 96 Z" fill="#92400e"/><path d="M0 96 V22 L36 14 L50 30 L18 96 Z" fill="#4d7c0f"/><g fill="#d6d3d1" stroke="#44403c" stroke-width="2"><circle cx="70" cy="56" r="7"/><circle cx="86" cy="76" r="6"/><circle cx="100" cy="88" r="5"/></g><path d="M78 44 l6 -6 M94 66 l6 -6 M106 80 l6 -6" stroke="#fde68a" stroke-width="3" stroke-linecap="round"/>${via}${carro(96, 80, '#a78bfa')}${insignia('mal', 138, 26)}`,
    postes: `${cielo}<path d="M54 96 V22 M34 30 H74 M112 96 V30 M96 36 H128" stroke="#a8a29e" stroke-width="6" stroke-linecap="round"/><path d="M34 30 Q84 52 96 36 M74 30 Q100 58 128 36" fill="none" stroke="#111827" stroke-width="2.5"/><path d="M84 46 l-8 12 h10 l-8 14" fill="none" stroke="#facc15" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${via}${carro(30, 80, '#f472b6')}${insignia('mal', 138, 24)}`,
    abierta: `<rect width="160" height="120" rx="14" fill="#0c4a6e"/><circle cx="128" cy="26" r="11" fill="#fde68a"/><path d="M0 70 Q40 62 80 68 T160 64 V96 H0 Z" fill="#65a30d"/><path d="M0 84 H160" stroke="#4d7c0f" stroke-width="2"/>${via}${carro(48, 66, '#38bdf8')}${insignia('bien', 134, 28)}`,
    despacio: `${cielo}<path d="M30 86 A50 50 0 0 1 130 86" fill="none" stroke="#475569" stroke-width="12"/><path d="M30 86 A50 50 0 0 1 58 44" fill="none" stroke="#22c55e" stroke-width="12"/><path d="M80 86 L52 58" stroke="#f8fafc" stroke-width="6" stroke-linecap="round"/><circle cx="80" cy="86" r="8" fill="#f8fafc"/><path d="M122 22 V50 M112 40 L122 52 L132 40" fill="none" stroke="#38bdf8" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
    freno: `${cielo}<circle cx="80" cy="60" r="34" fill="none" stroke="#a78bfa" stroke-width="7"/><path d="M36 30 Q24 60 36 90 M124 30 Q136 60 124 90" fill="none" stroke="#a78bfa" stroke-width="6" stroke-linecap="round"/><text x="80" y="76" text-anchor="middle" font-size="44" font-weight="900" fill="#f8fafc" font-family="Inter, sans-serif">P</text>`,
    revisa: `${cielo}${via}<path d="M30 96 L42 106 L36 112 L52 120" fill="none" stroke="#111827" stroke-width="3"/><g fill="#a8a29e" stroke="#44403c" stroke-width="2"><circle cx="118" cy="92" r="7"/><circle cx="132" cy="94" r="5"/></g><circle cx="70" cy="50" r="24" fill="rgba(56,189,248,.2)" stroke="#f8fafc" stroke-width="6"/><path d="M88 68 L110 90" stroke="#f8fafc" stroke-width="9" stroke-linecap="round"/>`,
    frenazo: `${cielo}${via}<path d="M10 104 H58 M14 112 H60" stroke="#111827" stroke-width="4" stroke-linecap="round"/>${carro(62, 80, '#f87171')}<path d="M130 70 l10 -10 M134 82 l14 -4" stroke="#fde68a" stroke-width="4" stroke-linecap="round"/>${insignia('mal', 138, 26)}`,
    rapido: `${cielo}${via}<path d="M8 74 H40 M14 86 H44 M4 98 H34" stroke="#e5e7eb" stroke-width="3" stroke-linecap="round"/>${carro(54, 80, '#fb923c')}<path d="M118 80 L136 96 L122 98 Z" fill="#a8a29e" stroke="#44403c" stroke-width="2"/>${insignia('mal', 138, 26)}`,
  };
  const pv = (k, clase = '') => `<svg viewBox="0 0 160 120" class="ss-pv ${clase}" aria-hidden="true" focusable="false">${PV[k]}</svg>`;

  /* ---------- Lección visual «¿Qué hacer si tiembla en carretera?» ---------- */
  const LECCION = [
    { pic: 'puente', c: '#ef4444', t: 'Evitar puentes', d: 'No te detengas sobre ni debajo de un puente: puede dañarse o soltar pedazos.', f: F_FEMA },
    { pic: 'talud', c: '#f97316', t: 'Evitar taludes y laderas', d: 'Las laderas pueden soltar rocas y tierra. Sigue despacio hasta un sitio despejado.', f: F_UNGRD },
    { pic: 'postes', c: '#facc15', t: 'Lejos de postes y cables', d: 'Los postes y las redes eléctricas pueden caer.', f: F_IDIGER },
    { pic: 'abierta', c: '#22c55e', t: 'Zona abierta y plana', d: 'Oríllate en una bahía o una berma ancha, lejos de todo lo que pueda caer.', f: F_UNGRD },
    { pic: 'despacio', c: '#38bdf8', t: 'Baja la velocidad poco a poco', d: 'No frenes de golpe: el carro puede patinar o te pueden chocar.', f: F_UNGRD },
    { pic: 'freno', c: '#a78bfa', t: 'Freno de mano y espera', d: 'Cuando pares, sube el freno de mano y espera a que termine el movimiento.', f: F_FEMA },
    { pic: 'revisa', c: '#2dd4bf', t: 'Después: revisa la vía', d: 'Antes de seguir, mira si hay derrumbes, grietas o cables caídos.', f: F_UNGRD },
  ];
  let pasoLeccion = 0;
  function pintarLeccion() {
    const n = LECCION.length, L = LECCION[pasoLeccion];
    const cont = $('ssLeccion'); if (!cont) return;
    cont.innerHTML = `
      <div class="ss-lec-prog"><span>Paso <b>${pasoLeccion + 1}</b> de ${n}</span><div class="ss-lec-barra" role="progressbar" aria-label="Avance de la lección" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${pasoLeccion + 1}"><i style="width:${((pasoLeccion + 1) / n) * 100}%"></i></div></div>
      <article class="ss-lec-tarjeta" style="--c:${L.c}" aria-live="polite">
        <div class="ss-lec-picto">${pv(L.pic)}</div>
        <div class="ss-lec-txt"><h4>${esc(L.t)}</h4><p>${esc(L.d)}</p><a href="${L.f.url}" target="_blank" rel="noopener">Fuente: ${esc(L.f.txt)}</a></div>
      </article>
      <div class="ss-lec-nav">
        <button class="ss-btn ss-btn-sec" data-lec="-1" ${pasoLeccion === 0 ? 'disabled' : ''}>◀ Anterior</button>
        <div class="ss-lec-puntos" aria-hidden="true">${LECCION.map((_, i) => `<i class="${i === pasoLeccion ? 'on' : ''}"></i>`).join('')}</div>
        ${pasoLeccion < n - 1 ? '<button class="ss-btn ss-btn-ok" data-lec="1">Siguiente ▶</button>' : '<button class="ss-btn ss-btn-alerta-mini" data-lec="fin">⏱️ Ir al simulacro</button>'}
      </div>`;
    cont.querySelectorAll('[data-lec]').forEach((b) => b.onclick = () => {
      if (b.dataset.lec === 'fin') { mostrar('simulacro'); return; }
      pasoLeccion = Math.max(0, Math.min(n - 1, pasoLeccion + +b.dataset.lec));
      pintarLeccion();
      cont.querySelector(`[data-lec="${b.dataset.lec}"]`)?.focus() || cont.querySelector('[data-lec]:not([disabled])')?.focus();
    });
  }

  /* ---------- Simulacro gamificado «¿Dónde es seguro detenerte?» ---------- */
  const PREGUNTAS = [
    { e: 'Vas en carro y empieza a temblar fuerte. Adelante hay un puente; a la derecha, una zona abierta.', nivel: 3,
      o: [{ pic: 'puente', t: 'Bajo un puente vehicular', ok: false }, { pic: 'abierta', t: 'Zona abierta y plana', ok: true }],
      x: 'El puente puede dañarse o soltar pedazos. La zona abierta no tiene nada encima.', f: F_FEMA },
    { e: 'Vas por una carretera de montaña. A un lado hay un talud con piedras sueltas.', nivel: 3,
      o: [{ pic: 'talud', t: 'Al pie del talud', ok: false }, { pic: 'abierta', t: 'Bahía amplia, lejos de la ladera', ok: true }],
      x: 'Con el sismo pueden caer rocas o venir un derrumbe. Busca un sitio despejado.', f: F_UNGRD },
    { e: 'Vas por la ciudad. En la orilla hay postes de luz y muchos cables.', nivel: 2,
      o: [{ pic: 'postes', t: 'Junto al poste de luz', ok: false }, { pic: 'abierta', t: 'Berma ancha sin postes ni árboles', ok: true }],
      x: 'Los postes y los cables pueden caer. Detente donde no haya nada encima.', f: F_IDIGER },
    { e: 'Empieza el temblor y vas a buena velocidad. ¿Cómo frenas?', nivel: 2,
      o: [{ pic: 'frenazo', t: 'Frenar de golpe en mitad del carril', ok: false }, { pic: 'despacio', t: 'Bajar la velocidad poco a poco y orillarse', ok: true }],
      x: 'Un frenazo puede hacer patinar el carro o causar un choque. Baja la velocidad con calma.', f: F_UNGRD },
    { e: 'Ya pasó el temblor. ¿Qué haces antes de seguir el viaje?', nivel: 1,
      o: [{ pic: 'rapido', t: 'Arrancar rápido sin mirar', ok: false }, { pic: 'revisa', t: 'Revisar si hay derrumbes, grietas o cables caídos', ok: true }],
      x: 'Después del sismo la vía puede tener daños. Revisa y sigue despacio; infórmate con las autoridades.', f: F_UNGRD },
  ];
  const sim = { i: -1, orden: [], elegida: null, aciertos: 0, t0: 0, reloj: 0, fin: false };
  const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function pintarSimulacro() {
    $('ssSec-simulacro').innerHTML = `
      <div class="ss-tarjeta ss-sim">
        <div class="ss-sim-cab">
          <div class="ss-sim-dato ss-sim-crono"><span>⏱️ Tiempo</span><b id="ssCrono">0:00</b></div>
          <div class="ss-sim-dato" id="ssSimVibra"><span>📳 Vibración</span><b>—</b><small>sin iniciar</small></div>
          <div class="ss-sim-dato"><span>❓ Pregunta</span><b id="ssSimNum">— de ${PREGUNTAS.length}</b></div>
        </div>
        <div class="ss-lec-barra ss-sim-barra" aria-hidden="true"><i id="ssSimProg" style="width:0%"></i></div>
        <div class="ss-sim-banda" aria-hidden="true">
          <div class="ss-sim-pj" id="ssSimPj">${typeof SSPersonajes !== 'undefined' ? SSPersonajes.pj('sami', 'arriba') : ''}</div>
          <div class="ss-sim-onda"><svg viewBox="0 0 400 60" preserveAspectRatio="none"><path d="M0 30 ${Array.from({ length: 40 }, (_, i) => `L${i * 10 + 5} ${(30 + (i % 2 ? -1 : 1) * (6 + 16 * Math.abs(Math.sin(i / 4)))).toFixed(1)}`).join(' ')} L400 30"/></svg><span>Vibración detectada</span></div>
        </div>
        <div id="ssSimCuerpo" class="ss-sim-cuerpo"></div>
      </div>`;
    introSimulacro();
  }
  function introSimulacro() {
    pararReloj();
    Object.assign(sim, { i: -1, aciertos: 0, fin: false, elegida: null });
    $('ssCrono').textContent = '0:00'; $('ssSimNum').textContent = `— de ${PREGUNTAS.length}`; $('ssSimProg').style.width = '0%';
    vibraSim(null);
    $('ssSimCuerpo').innerHTML = `
      <div class="ss-sim-intro">
        ${logoSVG('ss-logo-intro')}
        <h3>Simulacro: ¿Dónde es seguro detenerte?</h3>
        <p class="ss-facil">Vas en la vía y empieza a temblar. Primero verás la <b>alerta visual</b>. Luego eliges, en ${PREGUNTAS.length} situaciones, el lugar o la acción más segura. ¡Contra el reloj!</p>
        <p class="ss-nota">Si activaste el <b>📈 Sismógrafo</b> con el sensor del teléfono, aquí verás la vibración real; si no, la del escenario (simulada).</p>
        <button class="ss-btn ss-btn-alerta" id="ssSimIr">▶ Empezar simulacro</button>
      </div>`;
    $('ssSimIr').onclick = () => {
      // La alerta va primero; al cerrarla empieza el reloj.
      est.trasAlerta = () => { if (est.seccion === 'simulacro') empezarPreguntas(); };
      alerta({ nivel: 3, origen: 'simulacro-via', contexto: 'via' });
    };
  }
  function empezarPreguntas() {
    sim.i = 0; sim.aciertos = 0; sim.t0 = performance.now();
    pararReloj();
    sim.reloj = setInterval(() => { $('ssCrono') && ($('ssCrono').textContent = fmtT((performance.now() - sim.t0) / 1000)); vibraSim(PREGUNTAS[sim.i]?.nivel); }, 250);
    pintarPregunta();
  }
  function pararReloj() { if (sim.reloj) { clearInterval(sim.reloj); sim.reloj = 0; } }
  function vibraSim(nivelSim) {
    const el = $('ssSimVibra'); if (!el) return;
    const s = est.sismo;
    let nivel = nivelSim, fuente = 'simulada';
    if (s.modo === 'sensor' && s.hayDatos) {
      const t = performance.now() / 1000;
      const a = Math.max(0, ...s.muestras.filter((m) => t - m.t <= 1).map((m) => m.a));
      nivel = a < 1 ? 1 : a < 2.5 ? 2 : 3; fuente = `sensor: ${a.toFixed(1)} m/s²`;
    }
    const txt = { 1: 'Leve', 2: 'Moderada', 3: 'Fuerte' }[nivel];
    el.className = `ss-sim-dato ss-vibra-${nivel || 0}`;
    el.querySelector('b').textContent = txt || '—';
    el.querySelector('small').textContent = nivel ? fuente : 'sin iniciar';
  }
  // Si existen las ilustraciones (assets/ilustraciones/sena-segura), se usan en las tarjetas; si no, el pictograma SVG.
  function escenaSim(pic) {
    const n = { puente: 'escena-puente', talud: 'escena-talud', abierta: 'escena-zona-segura' }[pic];
    const im = n && typeof SSJuegos !== 'undefined' ? SSJuegos.img(n, 'ss-sim-img') : '';
    return im || pv(pic);
  }
  function pintarPregunta() {
    const P = PREGUNTAS[sim.i];
    sim.elegida = null;
    sim.orden = Math.random() < 0.5 ? [0, 1] : [1, 0];
    $('ssSimNum').textContent = `${sim.i + 1} de ${PREGUNTAS.length}`;
    $('ssSimProg').style.width = `${(sim.i / PREGUNTAS.length) * 100}%`;
    $('ssSimCuerpo').innerHTML = `
      <p class="ss-sim-escena">${esc(P.e)}</p>
      <div class="ss-sim-opciones" role="radiogroup" aria-label="Elige la opción más segura">
        ${sim.orden.map((k) => `<button class="ss-sim-op" role="radio" aria-checked="false" data-op="${k}">${escenaSim(P.o[k].pic)}<b>${esc(P.o[k].t)}</b><span class="ss-sim-sello" aria-hidden="true"></span></button>`).join('')}
      </div>
      <div class="ss-sim-acc"><button class="ss-btn ss-btn-ok" id="ssSimConf" disabled>✔ Confirmar decisión</button></div>
      <div class="ss-retro" id="ssSimRetro" aria-live="polite" hidden></div>`;
    const ops = $('ssSimCuerpo').querySelectorAll('.ss-sim-op');
    ops.forEach((b) => b.onclick = () => {
      if (sim.elegida === 'hecho') return;
      sim.elegida = +b.dataset.op;
      ops.forEach((x) => x.setAttribute('aria-checked', x === b));
      $('ssSimConf').disabled = false;
    });
    $('ssSimCuerpo').querySelector('.ss-sim-opciones').addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      const lista = [...ops], j = lista.indexOf(document.activeElement);
      const sig = lista[(j + 1) % lista.length]; sig.focus(); sig.click(); e.preventDefault();
    });
    $('ssSimConf').onclick = confirmar;
    ops[0].focus();
  }
  function confirmar() {
    const P = PREGUNTAS[sim.i];
    if (sim.elegida == null || sim.elegida === 'hecho') return;
    const ok = P.o[sim.elegida].ok;
    if (ok) sim.aciertos++;
    $('ssSimCuerpo').querySelectorAll('.ss-sim-op').forEach((b) => {
      const bien = P.o[+b.dataset.op].ok;
      b.classList.add(bien ? 'correcta' : 'incorrecta');
      b.querySelector('.ss-sim-sello').textContent = bien ? '✓' : '✗';
      b.setAttribute('aria-label', `${P.o[+b.dataset.op].t}: ${bien ? 'opción segura' : 'peligro'}`);
      b.disabled = true;
    });
    sim.elegida = 'hecho';
    const r = $('ssSimRetro');
    r.hidden = false; r.className = 'ss-retro ' + (ok ? 'bien' : 'mal');
    r.innerHTML = `<b>${ok ? '✔ ¡Bien!' : '✖ Esa no es segura.'}</b> ${esc(P.x)} <a href="${P.f.url}" target="_blank" rel="noopener">Fuente: ${esc(P.f.txt)}</a>`;
    const ultimo = sim.i === PREGUNTAS.length - 1;
    $('ssSimConf').outerHTML = `<button class="ss-btn ss-btn-ok" id="ssSimSig">${ultimo ? '🏁 Ver resultado' : 'Siguiente ▶'}</button>`;
    $('ssSimSig').onclick = () => { if (ultimo) finSimulacro(); else { sim.i++; pintarPregunta(); } };
    $('ssSimSig').focus();
  }
  function finSimulacro() {
    pararReloj();
    const seg = (performance.now() - sim.t0) / 1000, n = PREGUNTAS.length;
    $('ssSimProg').style.width = '100%';
    vibraSim(null);
    const medalla = sim.aciertos === n ? '🏆' : sim.aciertos >= n - 1 ? '🥈' : '📚';
    $('ssSimCuerpo').innerHTML = `
      <div class="ss-sim-intro">
        <p class="ss-sim-medalla" aria-hidden="true">${medalla}</p>
        <h3>Acertaste ${sim.aciertos} de ${n} en ${fmtT(seg)}</h3>
        <p class="ss-facil">${sim.aciertos === n ? '¡Excelente! Sabes dónde detenerte si tiembla en la vía.' : 'Repasa la lección y vuelve a intentarlo.'}</p>
        <div class="ss-fila-btn ss-centro">
          <button class="ss-btn ss-btn-ok" id="ssSimOtra">🔁 Repetir</button>
          <button class="ss-btn ss-btn-sec" id="ssSimLec">📚 Ver la lección</button>
        </div>
      </div>`;
    $('ssSimOtra').onclick = introSimulacro;
    $('ssSimLec').onclick = () => { pasoLeccion = 0; pintarLeccion(); mostrar('lecciones'); };
    $('ssSimOtra').focus();
  }

  /* ======================================================================
     4. SISMÓGRAFO DE BOLSILLO (acelerómetro o sacudida simulada)
     ====================================================================== */
  const G = 9.81;              // m/s²
  const VENTANA_S = 10;        // segundos visibles en la gráfica
  const SOSTENIDO_S = 1.0;     // la sacudida debe durar ≥ 1 s sobre el umbral

  function pintarSismografo() {
    const seguro = window.isSecureContext;
    const hay = 'DeviceMotionEvent' in window;
    $('ssSec-sismografo').innerHTML = `
      <div class="ss-tarjeta">
        <p class="ss-rotulo-demo" role="note"><b>Demostración educativa.</b> No detecta sismos de forma fiable ni reemplaza las alertas oficiales (SGC / UNGRD). El teléfono también se sacude al caminar o al moverlo con la mano.</p>
        <div class="ss-sis-ctrl">
          <button class="ss-btn ss-btn-ok" id="ssSensor"><span aria-hidden="true">📱</span> Usar el sensor del teléfono</button>
          <button class="ss-btn ss-btn-sec" id="ssSimular"><span aria-hidden="true">〰️</span> Simular sacudida</button>
          <button class="ss-btn ss-btn-sec" id="ssParar"><span aria-hidden="true">⏹</span> Detener</button>
        </div>
        <p class="ss-nota" id="ssSisEstado">${!seguro ? '⚠️ Esta página no está en contexto seguro (https o localhost): el navegador no entrega el sensor ni la vibración. Use «Simular sacudida».' : !hay ? 'Este navegador no tiene acelerómetro: use «Simular sacudida».' : 'En el celular, pulse «Usar el sensor» y ponga el teléfono sobre la mesa. En un computador sin sensor, use «Simular sacudida».'}</p>
        <div class="ss-sis-lienzo"><canvas id="ssCanvas" role="img" aria-label="Gráfica de la aceleración medida en los últimos 10 segundos"></canvas></div>
        <div class="ss-sis-lecturas" aria-live="off">
          <div><span>Aceleración ahora</span><b id="ssAhora">—</b></div>
          <div><span>Pico</span><b id="ssPico">—</b></div>
          <div><span>Fuente</span><b id="ssFuenteDato">—</b></div>
        </div>
        <label class="ss-campo ss-umbral">Umbral de alerta: <output id="ssUmbralOut">${est.sismo.umbral.toFixed(1)} m/s²</output>
          <input type="range" id="ssUmbral" min="0.5" max="6" step="0.1" value="${est.sismo.umbral}">
        </label>
        <p class="ss-nota">Cómo funciona: se mide la aceleración <b>a</b> en m/s² sin la gravedad (g = 9,81 m/s²). Si <b>a</b> supera el umbral durante más de ${SOSTENIDO_S} s, aparece la alerta visual. En la simulación se ve primero la onda P (pequeña) y luego la onda S (más fuerte).</p>
      </div>`;
    $('ssSensor').onclick = activarSensor;
    $('ssSimular').onclick = simularSacudida;
    $('ssParar').onclick = () => { detenerSensor(); estadoSis('Detenido.'); };
    $('ssUmbral').oninput = (e) => { est.sismo.umbral = +e.target.value; pref.umbral = est.sismo.umbral; guardar(); $('ssUmbralOut').textContent = `${est.sismo.umbral.toFixed(1)} m/s²`; dibujarSismo(); };
  }
  const estadoSis = (t) => { if ($('ssSisEstado')) $('ssSisEstado').textContent = t; };

  function agregarMuestra(a, fuente) {
    const s = est.sismo, t = performance.now() / 1000;
    s.muestras.push({ t, a });
    while (s.muestras.length && t - s.muestras[0].t > VENTANA_S) s.muestras.shift();
    s.pico = Math.max(s.pico, a);
    if ($('ssAhora')) {
      $('ssAhora').textContent = `${a.toFixed(2)} m/s² (${(a / G * 100).toFixed(1)} % de g)`;
      $('ssPico').textContent = `${s.pico.toFixed(2)} m/s²`;
      $('ssFuenteDato').textContent = fuente;
    }
    // ¿Sacudida sostenida? Se usa la ENVOLVENTE (máximo de |a| en los 0,25 s previos a cada
    // muestra), porque la señal oscila y cruza por cero; al menos el 60 % de la envolvente
    // del último segundo debe superar el umbral.
    const recientes = s.muestras.filter((m) => t - m.t <= SOSTENIDO_S);
    const duracion = recientes.length ? t - recientes[0].t : 0;
    if (duracion >= SOSTENIDO_S * 0.9 && !est.alerta && Date.now() - s.ultimaAlerta > 5000) {
      const sobre = recientes.filter((m) => s.muestras.some((q) => q.t <= m.t && m.t - q.t <= 0.25 && q.a > s.umbral)).length;
      if (sobre / recientes.length >= 0.6) {
        const amax = Math.max(...recientes.map((m) => m.a));
        const nivel = amax > s.umbral * 2 ? 3 : amax > s.umbral * 1.4 ? 2 : 1;
        alerta({ nivel, origen: s.modo === 'sim' ? 'simulada' : 'sensor' });
      }
    }
  }

  function alMovimiento(e) {
    const s = est.sismo;
    let a = null;
    const lin = e.acceleration;
    if (lin && lin.x != null) a = Math.hypot(lin.x, lin.y, lin.z);
    else if (e.accelerationIncludingGravity?.x != null) {
      // Filtro pasa-altas simple: se estima la gravedad con un promedio móvil y se resta.
      const g = e.accelerationIncludingGravity;
      s.grav = s.grav ? { x: 0.9 * s.grav.x + 0.1 * g.x, y: 0.9 * s.grav.y + 0.1 * g.y, z: 0.9 * s.grav.z + 0.1 * g.z } : { x: g.x, y: g.y, z: g.z };
      a = Math.hypot(g.x - s.grav.x, g.y - s.grav.y, g.z - s.grav.z);
    }
    if (a == null || !isFinite(a)) return;
    s.hayDatos = true;
    agregarMuestra(a, 'sensor real');
  }

  async function activarSensor() {
    detenerSensor();
    if (!window.isSecureContext) { estadoSis('⚠️ Sin contexto seguro (https o localhost) no hay sensor. Use «Simular sacudida».'); return; }
    if (!('DeviceMotionEvent' in window)) { estadoSis('Este navegador no tiene acelerómetro. Use «Simular sacudida».'); return; }
    // iOS 13+: el permiso se pide tras un toque.
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        const r = await DeviceMotionEvent.requestPermission();
        if (r !== 'granted') { estadoSis('Permiso del sensor negado. Puede usar «Simular sacudida».'); return; }
      } catch { estadoSis('No se pudo pedir permiso al sensor. Use «Simular sacudida».'); return; }
    }
    const s = est.sismo;
    Object.assign(s, { activo: true, modo: 'sensor', muestras: [], pico: 0, grav: null, hayDatos: false });
    window.addEventListener('devicemotion', alMovimiento);
    estadoSis('📱 Leyendo el acelerómetro… deje el teléfono quieto y luego sacúdalo.');
    // En escritorio el evento existe pero no llega ningún dato.
    s.temporizador = setTimeout(() => {
      if (s.modo === 'sensor' && !s.hayDatos) {
        detenerSensor();
        estadoSis('Este dispositivo no envió datos del sensor (es normal en un computador). Use «Simular sacudida».');
      }
    }, 1500);
    bucle();
  }

  function simularSacudida() {
    detenerSensor();
    const s = est.sismo;
    Object.assign(s, { activo: true, modo: 'sim', muestras: [], pico: 0 });
    const t0 = performance.now() / 1000;
    estadoSis('〰️ Simulación: onda P (débil) y luego onda S (fuerte), 7 segundos.');
    // Envolvente: P de 0,5 a 2 s (≈ 0,6 m/s²); S de 2 a 5 s (≈ 4 m/s²); luego decae.
    s.sim = setInterval(() => {
      const t = performance.now() / 1000 - t0;
      if (t > 7) { clearInterval(s.sim); s.sim = null; s.activo = false; estadoSis('Simulación terminada. Puede repetirla.'); return; }
      const env = t < 0.5 ? 0.05 : t < 2 ? 0.6 : t < 5 ? 4.2 : 4.2 * Math.exp(-(t - 5) * 1.6);
      const ruido = 0.05 + Math.random() * 0.05;
      const a = Math.abs(env * (Math.sin(2 * Math.PI * (t < 2 ? 7 : 2.5) * t) * 0.7 + Math.sin(2 * Math.PI * 4.3 * t + 1) * 0.3)) + ruido;
      agregarMuestra(a, 'simulación');
    }, 1000 / 50);
    bucle();
  }

  function detenerSensor() {
    const s = est.sismo;
    window.removeEventListener('devicemotion', alMovimiento);
    if (s.sim) { clearInterval(s.sim); s.sim = null; }
    if (s.temporizador) { clearTimeout(s.temporizador); s.temporizador = 0; }
    if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    s.activo = false; s.modo = null;
  }

  function bucle() {
    const s = est.sismo;
    if (s.raf) cancelAnimationFrame(s.raf);
    const paso = () => { dibujarSismo(); s.raf = (s.activo || s.sim) ? requestAnimationFrame(paso) : 0; };
    s.raf = requestAnimationFrame(paso);
  }

  function dibujarSismo() {
    const cv = $('ssCanvas'); if (!cv || cv.offsetParent === null) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const s = est.sismo;
    const izq = 46, der = 10, arr = 12, aba = 26;
    const w = W - izq - der, h = H - arr - aba;
    const amax = Math.max(6, s.umbral * 1.6, s.pico * 1.1);
    const y = (a) => arr + h - (a / amax) * h;
    // Rejilla y ejes
    c.font = '12px Inter, sans-serif'; c.fillStyle = '#cbd5e1'; c.strokeStyle = 'rgba(148,163,184,.25)'; c.lineWidth = 1;
    const pasoA = amax > 12 ? 4 : 2;
    for (let a = 0; a <= amax; a += pasoA) {
      c.beginPath(); c.moveTo(izq, y(a)); c.lineTo(izq + w, y(a)); c.stroke();
      c.textAlign = 'right'; c.fillText(a.toFixed(0), izq - 6, y(a) + 4);
    }
    c.save(); c.translate(12, arr + h / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText('a (m/s²)', 0, 0); c.restore();
    c.textAlign = 'center';
    for (let k = 0; k <= VENTANA_S; k += 2) c.fillText(`${k - VENTANA_S} s`, izq + (k / VENTANA_S) * w, H - 8);
    // Umbral
    c.strokeStyle = '#f87171'; c.setLineDash([8, 6]); c.lineWidth = 2;
    c.beginPath(); c.moveTo(izq, y(s.umbral)); c.lineTo(izq + w, y(s.umbral)); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#fca5a5'; c.textAlign = 'left';
    const etq = `umbral ${s.umbral.toFixed(1)} m/s²`;
    c.fillText(etq, izq + w - c.measureText(etq).width - 6, y(s.umbral) - 6);
    // Señal
    if (s.muestras.length > 1) {
      const ahora = performance.now() / 1000;
      const x = (t) => izq + w - ((ahora - t) / VENTANA_S) * w;
      const gr = c.createLinearGradient(0, arr, 0, arr + h);
      gr.addColorStop(0, '#f87171'); gr.addColorStop(0.5, '#facc15'); gr.addColorStop(1, '#2dd4bf');
      c.strokeStyle = gr; c.lineWidth = 2.5; c.lineJoin = 'round';
      c.beginPath();
      s.muestras.forEach((m, i) => { const px = x(m.t), py = y(Math.min(m.a, amax)); i ? c.lineTo(px, py) : c.moveTo(px, py); });
      c.stroke();
    } else {
      c.fillStyle = '#94a3b8'; c.textAlign = 'center';
      c.fillText('Pulse «Usar el sensor» o «Simular sacudida»', izq + w / 2, arr + h / 2);
    }
  }

  /* ======================================================================
     5. «EXPLÍCAMELO EN LECTURA FÁCIL» con VIVA IA
     ====================================================================== */
  function sismosLocales() { return (typeof Datos !== 'undefined' && Datos.estado?.sismos?.features) || []; }
  function datosSismo(f) {
    if (!f) return null;
    // Propiedades del catálogo local (data/sismos): lugar, mag, prof_km, tiempo, dist_km.
    const p = f.properties || {}, [lon, lat, z] = f.geometry.coordinates;
    const prof = p.prof_km ?? z;
    const ms = p.tiempo ?? p.time;
    let dist = p.dist_km;
    if (dist == null && typeof Geo !== 'undefined' && typeof Datos !== 'undefined') dist = Geo.distanciaKm([lon, lat], Datos.CARTAGO);
    return {
      lugar: p.lugar || p.place || 'sin nombre', magnitud: +(+p.mag).toFixed(1),
      profundidad_km: prof != null && isFinite(prof) ? Math.round(prof) : null,
      fecha: ms ? new Date(ms).toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' }) : null,
      distancia_a_Cartago_km: dist != null && isFinite(dist) ? Math.round(dist) : null, fuente: 'Catálogo USGS',
    };
  }
  function opcionesFacil() {
    const op = [];
    const sel = typeof Mapa !== 'undefined' ? Mapa.seleccionado : null;
    if (sel) op.push({ id: 'sel', t: '🌎 El sismo que elegí en el mapa', d: () => ({ tipo: 'sismo', ...datosSismo(sel) }) });
    const todos = sismosLocales();
    if (todos.length) {
      const fuerte = todos.reduce((m, f) => (f.properties.mag > (m?.properties.mag ?? -1) ? f : m), null);
      op.push({ id: 'fuerte', t: '💥 El sismo más fuerte cerca de Cartago (desde 1970)', d: () => ({ tipo: 'sismo', ...datosSismo(fuerte) }) });
      const t = (f) => f.properties.tiempo ?? f.properties.time ?? 0;
      const reciente = todos.reduce((m, f) => (t(f) > (m ? t(m) : 0) ? f : m), null);
      op.push({ id: 'reciente', t: '🕒 El sismo más reciente del catálogo', d: () => ({ tipo: 'sismo', ...datosSismo(reciente) }) });
    }
    op.push({ id: 'cartago', t: '🏙️ El riesgo de temblor en Cartago', d: () => ({ tipo: 'lugar', lugar: 'Cartago, Valle del Cauca, Colombia', contexto: `Zona de amenaza sísmica alta según la norma colombiana NSR-10. Catálogo USGS: ${todos.length} sismos de magnitud 4 o más a menos de 200 km desde 1970.` }) });
    op.push({ id: 'via', t: '🚗 Qué hacer si tiembla en la carretera', d: () => ({ tipo: 'vía', tema: 'conducir durante un sismo', reglas: REGLAS.map((r) => `${r.t}: ${r.d}`) }) });
    return op;
  }

  function pintarFacil() {
    $('ssSec-facil').innerHTML = `
      <div class="ss-tarjeta">
        <h3><span aria-hidden="true">📖</span> Explícamelo en lectura fácil</h3>
        <p class="ss-facil">VIVA IA explica con <b>frases cortas</b>, <b>sin palabras difíciles</b> y con <b>dibujos sugeridos</b>. Usa solo datos reales de la app.</p>
        <label class="ss-campo">¿Qué quieres entender?
          <select id="ssFacilTema"></select>
        </label>
        <div class="ss-fila-btn">
          <button class="ss-btn ss-btn-ok" id="ssFacilIr"><span aria-hidden="true">✨</span> Explícamelo en lectura fácil</button>
          <button class="ss-btn ss-btn-sec" id="ssFacilLeer" hidden><span aria-hidden="true">🔊</span> Leer en voz alta</button>
        </div>
        <p class="ss-nota" id="ssFacilEstado" aria-live="polite"></p>
        <ol class="ss-facil-lista" id="ssFacilLista" aria-live="polite"></ol>
        <p class="ss-nota">${AVISO_LSC} La IA no traduce a LSC ni describe señas.</p>
      </div>`;
    $('ssFacilIr').onclick = explicarFacil;
    $('ssFacilLeer').onclick = () => decir([...$('ssFacilLista').querySelectorAll('li')].map((li) => li.dataset.texto).join(' '));
  }
  function refrescarFacil() {
    const s = $('ssFacilTema'); if (!s) return;
    const antes = s.value;
    s.innerHTML = opcionesFacil().map((o) => `<option value="${o.id}">${esc(o.t)}</option>`).join('');
    if ([...s.options].some((o) => o.value === antes)) s.value = antes;
  }

  // Texto fijo de lectura fácil (sin IA), hecho solo con los datos
  function facilFijo(d) {
    if (d.tipo === 'sismo') {
      const L = [
        `🌎 Hubo un temblor de magnitud ${String(d.magnitud).replace('.', ',')}.`,
        d.fecha ? `📅 Fue el ${d.fecha}.` : null,
        d.distancia_a_Cartago_km != null ? `📏 Su centro quedó a ${d.distancia_a_Cartago_km} kilómetros de Cartago.` : null,
        d.profundidad_km != null ? `⬇️ Empezó a ${d.profundidad_km} kilómetros bajo la tierra.` : null,
        d.profundidad_km == null ? null : d.profundidad_km > 70 ? '🛡️ Fue profundo: arriba se siente más suave que uno igual poco profundo.' : '⚠️ Fue poco profundo: arriba se siente más fuerte.',
        '🧍 Si tiembla: agáchate, cúbrete y sujétate.',
        '🚪 Cuando pare, sal con calma al punto de encuentro.',
        '☎️ En una emergencia llama o pide que llamen al 123.',
      ];
      return L.filter(Boolean);
    }
    if (d.tipo === 'lugar') return [
      '🏙️ Cartago está en una zona donde tiembla con frecuencia.',
      '🔮 Nadie puede saber cuándo va a temblar.',
      '🎒 Ten lista una maleta con agua, linterna y pito.',
      '🤝 Acuerda con tu familia un punto de encuentro.',
      '📳 Pide que te avisen con luces, vibración o mensajes escritos.',
      '🧍 Si tiembla: agáchate, cúbrete y sujétate.',
      '☎️ En una emergencia llama o pide que llamen al 123.',
    ];
    return REGLAS.map((r) => `${r.ico} ${r.t}.`);
  }

  function pintarListaFacil(lineas) {
    $('ssFacilLista').innerHTML = lineas.map((l) => {
      const m = l.match(/^(\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*)\s*(.*)$/u);
      const ico = m ? m[1] : '•', txt = m ? m[2] : l;
      return `<li data-texto="${esc(txt)}"><span class="ss-facil-ico" aria-hidden="true">${esc(ico)}</span><span>${esc(txt)}</span></li>`;
    }).join('');
    $('ssFacilLeer').hidden = !lineas.length || !('speechSynthesis' in window);
  }

  async function explicarFacil() {
    const op = opcionesFacil().find((o) => o.id === $('ssFacilTema').value) || opcionesFacil()[0];
    const d = op.d();
    const estado = $('ssFacilEstado');
    const hayIA = typeof IA !== 'undefined' && IA.lista && IA.lista();
    if (!hayIA) {
      pintarListaFacil(facilFijo(d));
      estado.innerHTML = 'VIVA IA no está configurada: se muestra una explicación fija hecha con los datos. Para usar la IA, pulse <button class="ss-enlace" id="ssIrClave">⚙️ IA</button> (arriba a la derecha), pegue su clave y guarde.';
      $('ssIrClave').onclick = () => { cerrar(); $('btnClave')?.click(); };
      return;
    }
    const b = $('ssFacilIr'); b.disabled = true;
    estado.textContent = '✨ VIVA IA está escribiendo la explicación…';
    const pedido = `Explica en LECTURA FÁCIL para una persona sorda o con discapacidad auditiva, estudiante en Cartago (Colombia).
Reglas obligatorias:
- Entre 6 y 9 frases. Cada frase en una línea, de máximo 12 palabras.
- Cada línea empieza con UN emoji que sirva de pictograma sugerido, luego un espacio y la frase.
- Palabras sencillas, sin jerga técnica, sin listas con viñetas, sin markdown, sin títulos.
- Usa SOLO estos datos; no inventes cifras ni predigas sismos.
- No describas ni inventes señas de la Lengua de Señas Colombiana.
- Incluye qué hacer: agacharse, cubrirse y sujetarse (o, en la vía, orillarse lejos de puentes, postes y laderas).
- La última línea: "☎️ En una emergencia, pide que llamen al 123."
Datos: ${JSON.stringify(d)}`;
    try {
      const txt = await IA.redactar(pedido);
      const lineas = String(txt || '').split(/\n+/).map((l) => l.replace(/^[\s*\-•\d.)]+/, '').replace(/\*\*/g, '').trim()).filter(Boolean).slice(0, 10);
      if (!lineas.length) throw new Error('vacío');
      pintarListaFacil(lineas);
      estado.textContent = '✨ Explicación de VIVA IA con datos del catálogo USGS. Revísela con un docente o intérprete.';
    } catch (e) {
      pintarListaFacil(facilFijo(d));
      estado.textContent = e.message === 'SIN_CLAVE'
        ? 'VIVA IA no está configurada: se muestra una explicación fija hecha con los datos.'
        : 'VIVA IA no respondió (servicio saturado o sin conexión). Se muestra una explicación fija hecha con los datos.';
    } finally { b.disabled = false; }
  }

  /* ======================================================================
     CONEXIÓN
     ====================================================================== */
  let conectado = false;
  function conectar() {
    if (conectado) return; conectado = true;
    cargarVoces();
    if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', cargarVoces);
    $('btnSenaSegura')?.addEventListener('click', () => abrir());
    engancharEvacuacion();
    window.addEventListener('resize', () => { if (est.seccion === 'sismografo' && $('ssFondo') && !$('ssFondo').hidden) dibujarSismo(); });
    window.addEventListener('online', estadoRed); window.addEventListener('offline', estadoRed);
    // Rendimiento y privacidad: si la pestaña se oculta, se apagan sensor, micrófono, cámara y reloj.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'hidden') return;
      detenerSensor(); pararEscucha(); if (gesto.activo) pararGesto('Cámara apagada al salir de la pestaña.');
    });
  }
  // Se conecta solo: no depende del mapa ni de App.
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar);
    else conectar();
  }

  return { abrir, cerrar, alerta, cerrarAlerta, decir, grande, pv, PICTO, conectar, NIVELES, AUXILIO, REGLAS };
})();
if (typeof module !== 'undefined') module.exports = SenaSegura;
