/**
 * ============================================================================
 *  MÓDULO: VivaChat — «VIVA», asistente flotante de Cartago Viva 360 IA
 * ============================================================================
 *  RESPONSABILIDAD  Un chat flotante disponible en TODAS las vistas (Ciudadano,
 *                   Educativo, Científico, Docente, SeñaSegura, Laboratorio 3D,
 *                   Riesgos y Pangea), especializado en la propia aplicación:
 *                     · conoce sus modos y secciones (índice NAV) y las abre;
 *                     · sugiere preguntas distintas según la vista activa;
 *                     · con clave de IA usa el motor de js/ia.js (IA.preguntar),
 *                       que llama a las herramientas validadas y mueve el mapa;
 *                     · sin clave responde en «modo local» con datos reales ya
 *                       cargados (Datos.estado) y explicaciones verificadas.
 *  DEPENDENCIAS     IA (motor), App (modo y pestañas), Modos, Datos, Mapa y,
 *                   si existen, Lab3D, Riesgos y SenaSegura. Todas opcionales
 *                   en tiempo de carga: se consultan con `typeof X`.
 *  INTERFAZ         Solo el lanzador (burbuja redonda con el avatar) se crea al
 *                   cargar; la ventana se construye en el primer clic.
 *                   Cabecera: voz on/off, copiar, exportar .txt, clave de IA,
 *                   limpiar, minimizar y cerrar. Entrada con micrófono
 *                   (SpeechRecognition es-CO, si existe) y enviar.
 *  CONOCIMIENTO     data/conocimiento.json (tools/generar_conocimiento.mjs): textos
 *                   del manual y de la teoría de cada módulo en trozos. Se descarga
 *                   al abrir VIVA y se busca con BM25 (sin tildes, sinónimos).
 *                   Sin clave: responde con los trozos y «Abrir esta sección».
 *                   Con clave: 3 trozos van como contexto junto a la pregunta.
 *                   Orden de respuesta: atajo de navegación → temas curados
 *                   (TEMAS, con datos en vivo) → base de conocimiento → índice NAV.
 *  VENTANA          Arrastrable por la cabecera (doble clic = volver a la
 *                   esquina) y redimensionable por la esquina inferior; el
 *                   lanzador también se arrastra (umbral 6 px). Posiciones en
 *                   localStorage 'cv360.viva.pos'. En celular: pantalla completa.
 *  CLAVE            Sin clave aparece «Conecta la IA gratis en 3 pasos» (Google
 *                   AI Studio), que usa IA.probarProveedor/IA.guardarConfig.
 *  PRIVACIDAD       La conversación vive solo en sessionStorage ('vc.historial')
 *                   y se borra al cerrar la pestaña. En localStorage solo se
 *                   guardan posiciones. La clave de IA la gestiona IA.
 *  CONFIGURACIÓN IA El botón 🔑 llama a IA.abrirConfiguracion() si existe; si no,
 *                   abre el diálogo #dlgClave. El subtítulo de estado se actualiza
 *                   con el evento window 'cv360:ia-config'.
 *  ACCESIBILIDAD    role="dialog", aria-live en los mensajes, foco atrapado en la
 *                   ventana, Esc cierra, controles de 44 px como mínimo.
 *  API              VivaChat.abrir(), VivaChat.cerrar(), VivaChat.alternar(),
 *                   VivaChat.preguntar(texto), VivaChat.vista()  (para pruebas)
 * ============================================================================
 */
const VivaChat = (() => {
  'use strict';

  const SS_HIST = 'vc.historial', SS_VOZ = 'vc.voz';
  const LS_POS = 'cv360.viva.pos'; // solo posición y tamaño de la ventana y del lanzador (ningún dato personal)
  const MAX_HIST = 40;
  const pos = {
    leer() { try { return JSON.parse(localStorage.getItem(LS_POS) || '{}') || {}; } catch { return {}; } },
    poner(c) { try { localStorage.setItem(LS_POS, JSON.stringify({ ...pos.leer(), ...c })); } catch { /* sin almacenamiento */ } },
    borrar(k) { const p = pos.leer(); delete p[k]; try { localStorage.setItem(LS_POS, JSON.stringify(p)); } catch { /* nada */ } },
  };
  let lanzador = null, ventana = null, abierto = false, ocupado = false;
  let focoPrevio = null, reconocedor = null, escuchando = false, hablando = null;
  let idSvg = 0;

  const ss = {
    leer(k, d) { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    poner(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } },
  };
  let vozOn = ss.leer(SS_VOZ, false);
  let historial = ss.leer(SS_HIST, []); // [{rol:'yo'|'viva', md, acc:[idNav], modelo?}]

  const hay = { IA: () => typeof IA !== 'undefined', App: () => typeof App !== 'undefined', Modos: () => typeof Modos !== 'undefined', Datos: () => typeof Datos !== 'undefined', Mapa: () => typeof Mapa !== 'undefined', Lab3D: () => typeof Lab3D !== 'undefined', Riesgos: () => typeof Riesgos !== 'undefined', SS: () => typeof SenaSegura !== 'undefined' };

  /* ------------------------------------------------------------------
   *  Avatar original: una montaña sonriente (el logo de la app) con sol
   *  y río, sobre un círculo violeta-índigo. Dibujado a mano en SVG.
   * ------------------------------------------------------------------ */
  function avatar(clase = '') {
    const k = `vcA${++idSvg}`;
    return `<svg class="vc-avatar ${clase}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="${k}f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c6cff"/><stop offset="1" stop-color="#3b2f9e"/></linearGradient>
        <linearGradient id="${k}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9af5e8"/><stop offset="1" stop-color="#2dd4bf"/></linearGradient>
        <clipPath id="${k}c"><circle cx="32" cy="32" r="30"/></clipPath>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#${k}f)"/>
      <g clip-path="url(#${k}c)">
        <circle cx="47" cy="16" r="5.5" fill="#fbbf24"/>
        <path d="M4 58 L25 22 Q32 12 39 22 L60 58 Z" fill="url(#${k}m)"/>
        <path d="M25 22 Q32 12 39 22 L36 26 L32.5 22.5 L29 26.5 Z" fill="#fff" opacity=".95"/>
        <ellipse cx="27.5" cy="35" rx="2.4" ry="3" fill="#081929"/><ellipse cx="37" cy="35" rx="2.4" ry="3" fill="#081929"/>
        <circle cx="28.3" cy="34" r=".9" fill="#fff"/><circle cx="37.8" cy="34" r=".9" fill="#fff"/>
        <circle cx="23.5" cy="40" r="2.4" fill="#f472b6" opacity=".55"/><circle cx="41" cy="40" r="2.4" fill="#f472b6" opacity=".55"/>
        <path d="M28 40.5 Q32.3 45 36.6 40.5" fill="none" stroke="#081929" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M2 53 Q12 48.5 22 53 T42 53 T62 53 V66 H2 Z" fill="#38bdf8" opacity=".9"/>
        <path d="M2 53 Q12 48.5 22 53 T42 53 T62 53" fill="none" stroke="#bae6fd" stroke-width="1.6"/>
      </g>
      <circle cx="32" cy="32" r="30" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1.5"/>
    </svg>`;
  }

  /* ------------------------------------------------------------------
   *  Vista activa: qué está viendo el usuario ahora
   * ------------------------------------------------------------------ */
  const NOMBRE_VISTA = {
    ciudadano: '🏘️ Ciudadano (mapa)', educativo: '🎓 Modo Educativo', cientifico: '🔬 Modo Científico', docente: '📋 Modo Docente',
    senasegura: '🤟 SeñaSegura', lab3d: '🧊 Laboratorio 3D', riesgos: '🌧️ Riesgos', pangea: '🧩 Pangea · deriva continental',
    avisos: '📣 Centro de avisos', juegos: '🎮 Juegos',
  };
  function vista() {
    if (document.querySelector('.l3-fondo')) return 'lab3d';
    if (document.querySelector('.jg-modal-capa, .jg-preg-capa')) return 'juegos';
    const ca = document.getElementById('caFondo');
    if (ca && !ca.hidden) return 'avisos';
    if (document.querySelector('.rg-fondo')) return 'riesgos';
    const s = document.getElementById('ssFondo');
    if (s && !s.hidden) return 'senasegura';
    const m = hay.Modos() ? Modos.actual() : null;
    const em = document.getElementById('espacioModo');
    if (m && em && !em.hidden) {
      if (m === 'cientifico' && em.querySelector('.em-indice button.activo[data-ir="deriva"]')) return 'pangea';
      return m;
    }
    return 'ciudadano';
  }

  const SUGERENCIAS = {
    ciudadano: ['¿Hubo sismos cerca de Cartago?', '¿Cómo está El Niño hoy?', '¿Dónde está el simulador de evacuación?', '¿Qué hago en un sismo?', '¿Cómo está el clima en Cartago?'],
    educativo: ['Explícame las ondas P y S', '¿Por qué llueve en abril?', '¿Qué es el índice ONI?', 'Llévame a la sección de placas'],
    cientifico: ['¿Qué es Gutenberg-Richter?', 'Interpreta el pronóstico ONI', '¿Cómo saco la distancia con S − P?', 'Abre el laboratorio Python'],
    docente: ['Hazme un taller de sismos para noveno', 'Crea un examen tipo ICFES de 20 preguntas sobre El Niño', 'Genera una evaluación de placas con nota sobre 5', 'Arma una guía de 1 hora sobre sismos', '¿Cómo hago un simulacro?'],
    senasegura: ['Activa el modo visual', '¿Qué hago en un sismo?', 'Abre el sismógrafo', 'Explícamelo en lectura fácil'],
    lab3d: ['¿Qué muestra este 3D?', '¿Qué es la zona de Wadati-Benioff?', 'Muéstrame la Tierra en corte'],
    riesgos: ['¿Cuándo hay riesgo de deslizamiento?', '¿Qué hago en una inundación?', '¿Qué es un vendaval?'],
    pangea: ['¿Qué era Pangea?', '¿Qué pruebas tenía Wegener?', '¿Por qué tiembla en Cartago?'],
    avisos: ['¿Qué hago en un sismo?', '¿Cómo está el clima en Cartago?', '¿Cómo está El Niño hoy?', '¿Cómo aviso a mi familia?'],
    juegos: ['Explícame las ondas P y S', '¿Por qué llueve en abril?', '¿Qué es el índice ONI?', '¿Qué es Gutenberg-Richter?'],
  };

  /* ------------------------------------------------------------------
   *  Índice de navegación de la app (lo que VIVA sabe abrir)
   * ------------------------------------------------------------------ */
  const clic = (sel) => { const b = document.querySelector(sel); if (b) b.click(); return !!b; };
  function cerrarCapas() {
    try { if (document.querySelector('.l3-fondo') && hay.Lab3D()) Lab3D.cerrar(); } catch { /* nada */ }
    try { if (document.querySelector('.rg-fondo') && hay.Riesgos()) Riesgos.cerrar(); } catch { /* nada */ }
    try { const s = document.getElementById('ssFondo'); if (s && !s.hidden && hay.SS()) SenaSegura.cerrar(); } catch { /* nada */ }
  }
  function irModo(m) {
    cerrarCapas();
    const actual = hay.App() ? App.modo() : 'ciudadano';
    if (actual !== m) clic(`.modo[data-modo="${m}"]`);
    else if (m !== 'ciudadano' && hay.Modos()) Modos.abrir(m); // estaba minimizado
  }
  function irSeccion(m, sec) {
    irModo(m);
    setTimeout(() => document.getElementById(`${m}-${sec}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 260);
  }
  function irPestana(p) { irModo('ciudadano'); if (hay.App()) App.pestana(p); }
  function verMapa() {
    cerrarCapas();
    if (hay.Modos() && Modos.actual()) Modos.minimizar();
  }

  const NAV = [
    { id: 'evac', t: '🚨 Simulador de evacuación', re: /evacua|ruta(s)? de (salida|escape)|punto de encuentro/, ir: () => irPestana('evac') },
    { id: 'avisos', t: '📣 Avisos a la comunidad', re: /\baviso|comunicado|circular/, ir: () => irPestana('avisos') },
    { id: 'obs', t: '📈 Observatorio de datos', re: /observatorio|pesta[ñn]a (de )?datos|gr[aá]fica(s)? (del|de) (clima|r[ií]o|caudal)/, ir: () => irPestana('obs') },
    { id: 'lab', t: '🔬 Tarjetas y laboratorios de Ciencia', re: /tarjeta(s)? cient|laboratorio de energ|pesta[ñn]a (de )?ciencia/, ir: () => irPestana('lab') },
    { id: 'mapa', t: '🗺️ Mapa (modo Ciudadano)', re: /\bmapa\b|modo ciudadano/, ir: () => irModo('ciudadano') },
    { id: 'mensajero', t: '💬 Avisar a mi familia', re: /mi familia|mensajero|whats ?app|estoy bien/, ir: () => clic('#btnAvisar') },
    { id: 'perfil', t: '👤 Mi perfil', re: /mi perfil|mis lugares/, ir: () => clic('#btnPerfil') },
    { id: 'video', t: '🎬 Video tutorial', re: /video|tutorial/, ir: () => clic('#btnVideoTutorial') },
    { id: 'recorrido', t: '▶ Recorrido de bienvenida', re: /recorrido|tour/, ir: () => { irModo('ciudadano'); clic('#btnTour'); } },
    { id: 'lab3d', t: '🧊 Laboratorio 3D: sismos bajo Cartago', re: /laboratorio 3d|\b3d\b|wadati|benioff|hipocentro/, ir: () => { cerrarCapas(); if (hay.Lab3D()) Lab3D.abrir('sismos'); } },
    { id: 'tierra', t: '🌍 Laboratorio 3D: la Tierra en corte', re: /tierra en corte|capas de la tierra|n[uú]cleo|manto/, ir: () => { cerrarCapas(); if (hay.Lab3D()) Lab3D.abrir('tierra'); } },
    { id: 'ss', t: '🤟 SeñaSegura', re: /se[ñn]a ?segura|sord|pictograma|lengua de se[ñn]as/, ir: () => { cerrarCapas(); if (hay.SS()) SenaSegura.abrir(); } },
    { id: 'ss-alerta', t: '⚠️ Alerta visual (SeñaSegura)', re: /modo visual|alerta visual|probar alerta/, ir: () => { cerrarCapas(); if (hay.SS()) SenaSegura.abrir('alerta'); } },
    { id: 'ss-sismografo', t: '📈 Sismógrafo de bolsillo', re: /sism[oó]grafo|aceler[oó]metro|sensor/, ir: () => { cerrarCapas(); if (hay.SS()) SenaSegura.abrir('sismografo'); } },
    { id: 'ss-facil', t: '📖 Lectura fácil', re: /lectura f[aá]cil/, ir: () => { cerrarCapas(); if (hay.SS()) SenaSegura.abrir('facil'); } },
    { id: 'ss-auxilio', t: '🆘 Auxilio por pictogramas', re: /auxilio|rescatista/, ir: () => { cerrarCapas(); if (hay.SS()) SenaSegura.abrir('auxilio'); } },
    { id: 'rg-desl', t: '⛰️ Riesgos: deslizamientos', re: /deslizamiento|derrumbe|talud|ladera/, ir: () => { cerrarCapas(); if (hay.Riesgos()) Riesgos.abrir('deslizamiento'); } },
    { id: 'rg-inund', t: '🌊 Riesgos: inundaciones', re: /inundaci|creciente|desbord/, ir: () => { cerrarCapas(); if (hay.Riesgos()) Riesgos.abrir('inundacion'); } },
    { id: 'rg-vend', t: '🌪️ Riesgos: vendavales', re: /vendaval|r[aá]faga|beaufort/, ir: () => { cerrarCapas(); if (hay.Riesgos()) Riesgos.abrir('vendaval'); } },
    { id: 'rg', t: '🌧️ Riesgos (los tres fenómenos)', re: /\briesgos?\b/, ir: () => { cerrarCapas(); if (hay.Riesgos()) Riesgos.abrir(); } },
    // Modo Educativo
    { id: 'ed', t: '🎓 Modo Educativo', re: /modo educativo|cuaderno/, ir: () => irModo('educativo') },
    { id: 'ed-aire', t: '🎈 Educativo · Presión del aire', re: /presi[oó]n|el aire pesa/, ir: () => irSeccion('educativo', 'aire') },
    { id: 'ed-vientos', t: '🌬️ Educativo · Vientos y brisas', re: /viento|brisa|alisio/, ir: () => irSeccion('educativo', 'vientos') },
    { id: 'ed-humedad', t: '💧 Educativo · Rocío y nubes', re: /nube|roc[ií]o|humedad|vapor/, ir: () => irSeccion('educativo', 'humedad') },
    { id: 'ed-lluvia', t: '🌧️ Educativo · Lluvias de Cartago', re: /lluvi|llueve|ciclo del agua|temporada(s)? de lluvia/, ir: () => irSeccion('educativo', 'lluvia') },
    { id: 'ed-climas', t: '🏔️ Educativo · Pisos térmicos', re: /piso(s)? t[eé]rmico|p[aá]ramo|tiempo y clima/, ir: () => irSeccion('educativo', 'climas') },
    { id: 'ed-enso', t: '🌊 Educativo · El Niño y La Niña', re: /(el )?ni[ñn]o|la ni[ñn]a|\boni\b|enso/, ir: () => irSeccion('educativo', 'enso') },
    { id: 'ed-placas', t: '🌋 Educativo · Placas tectónicas', re: /placa|volc[aá]n|subducci/, ir: () => irSeccion('educativo', 'placas') },
    { id: 'ed-sismos', t: '🌎 Educativo · ¿Qué es un sismo?', re: /onda(s)? (p|s)\b|ondas s[ií]smicas|qu[eé] es un sismo|magnitud/, ir: () => irSeccion('educativo', 'sismos') },
    { id: 'ed-fuentes', t: '📚 Educativo · Glosario', re: /glosario/, ir: () => irSeccion('educativo', 'fuentes') },
    // Modo Científico
    { id: 'ci', t: '🔬 Modo Científico', re: /modo cient[ií]fico/, ir: () => irModo('cientifico') },
    { id: 'ci-tablero', t: '📊 Científico · Tablero en vivo', re: /tablero/, ir: () => irSeccion('cientifico', 'tablero') },
    { id: 'ci-deriva', t: '🧩 Científico · Pangea y deriva', re: /pangea|deriva|wegener|continente/, ir: () => irSeccion('cientifico', 'deriva') },
    { id: 'ci-tectonica', t: '🌋 Científico · Tectónica de placas', re: /tect[oó]nica/, ir: () => irSeccion('cientifico', 'tectonica') },
    { id: 'ci-estadistica', t: '📐 Científico · Estadística sísmica', re: /gutenberg|richter|estad[ií]stica s[ií]smica|poisson/, ir: () => irSeccion('cientifico', 'estadistica') },
    { id: 'ci-enos', t: '🌊 Científico · ENOS', re: /oscilaci[oó]n del sur|enos/, ir: () => irSeccion('cientifico', 'enos') },
    { id: 'ci-pron', t: '🔮 Científico · Pronósticos con incertidumbre', re: /pron[oó]stico/, ir: () => irSeccion('cientifico', 'pronosticos') },
    { id: 'ci-python', t: '🐍 Científico · Laboratorio Python', re: /python|sympy|matplotlib/, ir: () => irSeccion('cientifico', 'python') },
    { id: 'ci-sim', t: '🏢 Científico · Monte Carlo y resonancia', re: /monte ?carlo|resonancia/, ir: () => irSeccion('cientifico', 'simulacion') },
    { id: 'ci-inf', t: '🧮 Científico · Inferencia estadística', re: /inferencia|intervalo de confianza/, ir: () => irSeccion('cientifico', 'inferencia') },
    { id: 'ci-datos', t: '🗂️ Científico · Datos reales', re: /datos reales|descargar datos|csv/, ir: () => irSeccion('cientifico', 'datos') },
    // Modo Docente
    { id: 'do', t: '📋 Modo Docente', re: /modo docente/, ir: () => irModo('docente') },
    { id: 'do-mat', t: '🧰 Docente · Taller de materiales', re: /taller de materiales|materiales del docente/, ir: () => irSeccion('docente', 'materiales') },
    { id: 'do-taller', t: '📝 Crear taller imprimible', re: /generador de talleres|crear taller/, ir: () => { if (typeof Talleres !== 'undefined') Talleres.abrir(); else irSeccion('docente', 'materiales'); } },
    { id: 'do-examen', t: '🧪 Examen tipo ICFES', re: /examen tipo icfes|simulacro saber/, ir: () => { if (typeof ExamenICFES !== 'undefined') ExamenICFES.abrir(); else irSeccion('docente', 'juegos'); } },
    { id: 'do-hoy', t: '🚦 Docente · Hoy en el aula', re: /hoy en el aula|sem[aá]foro/, ir: () => irSeccion('docente', 'hoy') },
    { id: 'do-guias', t: '🧑‍🏫 Docente · Guías de clase', re: /gu[ií]a(s)?( de clase)?|plan de clase|plan de aula/, ir: () => irSeccion('docente', 'guias') },
    { id: 'do-act', t: '📝 Docente · Actividades y talleres', re: /taller|actividad|sopa de letras|crucigrama/, ir: () => irSeccion('docente', 'actividades') },
    { id: 'do-juegos', t: '🎮 Docente · Juegos y evaluación', re: /juego|ruleta|ahorcado|examen|icfes|diploma/, ir: () => irSeccion('docente', 'juegos') },
    { id: 'do-sim', t: '⏱️ Docente · Simulacro', re: /simulacro/, ir: () => irSeccion('docente', 'simulacro') },
    { id: 'do-sec', t: '📚 Docente · Secuencias didácticas', re: /secuencia/, ir: () => irSeccion('docente', 'secuencias') },
    { id: 'do-rub', t: '✅ Docente · Rúbrica', re: /r[uú]brica|evaluar/, ir: () => irSeccion('docente', 'rubrica') },
    { id: 'do-imp', t: '🖨️ Docente · Imprimir', re: /imprimir|pdf/, ir: () => irSeccion('docente', 'imprimir') },
  ];
  const navPorId = (id) => NAV.find((n) => n.id === id);

  const norm = (s) => String(s || '').toLowerCase();
  const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /** Entradas del índice que coinciden con el texto (máximo 3, la más específica primero). */
  function buscarNav(texto) {
    const t = norm(texto);
    const r = NAV.filter((n) => n.re.test(t) || n.re.test(sinTildes(texto)));
    // Preferir secciones concretas a la entrada general del mismo modo.
    return r.sort((a, b) => b.id.length - a.id.length).slice(0, 3);
  }
  // Con IA conectada solo se toma el atajo para pedidos de ubicación; «abre … con M 7» va a las herramientas.
  const DONDE = /(d[oó]nde (est[aá]|queda|encuentro|veo)|ll[eé]vame|c[oó]mo (llego|abro|entro)|\bir a\b)/;
  const PIDE_IR = /(\babr(e|ir|eme)\b|ll[eé]vame|mu[eé]strame|\bir a\b|vamos a|d[oó]nde (est[aá]|queda|encuentro|veo)|c[oó]mo (llego|abro|entro)|\bactiva\b|ens[eé][ñn]ame la secci|quiero ver)/;

  /* ------------------------------------------------------------------
   *  Respuestas locales (sin clave): conocimiento verificado + datos
   * ------------------------------------------------------------------ */
  const fmt = (x, d = 1) => (x == null || Number.isNaN(+x)) ? '—' : Number(x).toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fechaCO = (ms) => new Date(ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Bogota' });

  function datoSismos() {
    const fs = hay.Datos() ? Datos.estado?.sismos?.features : null;
    if (!fs?.length) return null;
    const rec = [...fs].sort((a, b) => b.properties.tiempo - a.properties.tiempo);
    const hace1 = Date.now() - 365 * 864e5;
    return { total: fs.length, ultimoAnio: fs.filter((f) => f.properties.tiempo >= hace1).length, recientes: rec.slice(0, 4), fuente: Datos.estado.metadatos?.sismos?.fuente || 'USGS Earthquake Catalog' };
  }
  function datoOni() { try { return hay.Datos() ? Datos.oniActual() : null; } catch { return null; } }
  function datoClima() {
    const c = hay.Datos() ? Datos.estado?.clima?.Cartago : null;
    if (!c?.current) return null;
    const i = c.daily?.time?.indexOf(Datos.hoyISO());
    return { t: c.current.temperature_2m, h: c.current.relative_humidity_2m, uv: c.current.uv_index, v: c.current.wind_speed_10m, p: i >= 0 ? c.daily.precipitation_probability_max[i] : null };
  }

  /** Base de conocimiento local. Cada tema: patrón, respuesta (Markdown) y accesos directos. */
  const TEMAS = [
    { re: /^(hola|buen(os|as)|hey|qu[eé] tal)\b/, r: () => `¡Hola! Soy **VIVA**. Estás en **${NOMBRE_VISTA[vista()]}**. Pregúntame por sismos, clima, El Niño o riesgos, o pídeme que te lleve a cualquier sección: «llévame al simulador de evacuación».` },
    { re: /qu[eé] (puedes|sabes) hacer|^ayuda\b|c[oó]mo funciona (esta|la) app|qu[eé] es (esta|la) app/, r: () => `Soy la guía de **Cartago Viva 360 IA**. Puedo:\n- **Llevarte** a cualquier modo o sección (mapa, Educativo, Científico, Docente, SeñaSegura, Laboratorio 3D, Riesgos).\n- Darte **datos reales** de hoy: sismos del USGS, ONI de la NOAA y clima de Open-Meteo.\n- **Explicarte** ondas sísmicas, El Niño, lluvias y qué hacer en una emergencia.\n- Con una clave gratuita de IA (botón 🔑), conversar libremente y **mover el mapa** por ti.`, acc: ['recorrido', 'video'] },
    { re: /sismo(s)? (cerca|reciente|hoy|[uú]ltimo)|hubo (un )?sismo|tembl[oó]|ha temblado/, r: () => {
      const d = datoSismos();
      if (!d) return 'Todavía no se ha cargado el catálogo de sismos. Espera unos segundos y vuelve a preguntar.';
      const l = d.recientes.map((f) => `- **M ${fmt(f.properties.mag)}** · ${fechaCO(f.properties.tiempo)} · ${f.properties.lugar || 'sin nombre'} · a ${fmt(f.properties.dist_km, 0)} km de Cartago, ${fmt(f.properties.prof_km, 0)} km de profundidad`).join('\n');
      return `**Sismos M ≥ 4 a menos de 200 km de Cartago** (dato observado, ${d.fuente}):\n- En el catálogo hay **${d.total}** desde 1970; **${d.ultimoAnio}** en los últimos 12 meses.\n\nLos más recientes:\n${l}\n\nRecuerda: nadie puede predecir sismos; lo útil es **prepararse**.`;
    }, acc: ['sismos-mapa', 'lab3d'] },
    { re: /pron[oó]stico (del )?oni|interpreta/, r: () => `En **Científico → Pronósticos con incertidumbre** el ONI de las próximas temporadas se proyecta con un **modelo autorregresivo AR(p)** (el orden p se elige con el criterio AIC) y una **banda de predicción del 95 %** (\\(\\hat x \\pm 1{,}96\\,\\sigma_h\\)). Léelo así:\n1. Si toda la banda queda sobre +0,5 °C, El Niño es muy probable.\n2. Si la banda cruza el cero, **no hay señal clara**: cualquier fase es posible.\n3. Cuanto más lejos la temporada, más ancha la banda (más incertidumbre).\n\nEs un modelo educativo, no el pronóstico oficial de la NOAA o el IDEAM.`, acc: ['ci-pron', 'ci-enos'] },
    { re: /el ni[ñn]o|la ni[ñn]a|\boni\b|enos|enso/, r: () => {
      const u = datoOni();
      const hoy = u ? `\n\n**Hoy:** ONI = **${u.oni > 0 ? '+' : ''}${fmt(u.oni, 2)} °C** (${u.temporada} ${u.anio}) → **${u.fase} ${u.intensidad || ''}**. Fuente: NOAA CPC (dato observado).` : '';
      return `El **ONI** (Índice Oceánico El Niño) es el promedio móvil de 3 meses de la **anomalía de temperatura** del mar en la región Niño 3.4 del Pacífico central.\n- **El Niño:** ONI ≥ +0,5 °C. En Colombia suele traer **menos lluvia** y más calor.\n- **La Niña:** ONI ≤ −0,5 °C. Suele traer **más lluvia**, crecientes y deslizamientos.\n- Un episodio exige **5 trimestres seguidos** sobre el umbral.${hoy}`;
    }, acc: ['ed-enso', 'ci-enos', 'ci-pron'] },
    { re: /onda(s)? (p|s)\b|ondas s[ií]smicas|onda primaria|onda secundaria/, r: () => `Un sismo libera dos ondas de cuerpo:\n- **Onda P (primaria):** comprime y estira la roca en la dirección del viaje. Es la **más rápida** (≈ 6 km/s en la corteza) y llega primero.\n- **Onda S (secundaria):** sacude la roca de lado a lado. Más lenta (≈ 3,5 km/s) y **no viaja por líquidos**; suele causar más daño.\n\nCon el retraso entre ambas se calcula la distancia:\n$$d = \\Delta t\\,\\frac{V_P V_S}{V_P - V_S} \\approx 8{,}4\\ \\text{km por cada segundo}$$\nEjemplo: Armenia 1999 llegó con S − P ≈ 5,0 s → d ≈ 42 km.`, acc: ['ed-sismos', 'tierra'] },
    { re: /s ?[−-] ?p|distancia (con|del|al) (sismo|epicentro)|triangul/, r: () => `Suponiendo un medio homogéneo con V<sub>P</sub> = 6,0 km/s y V<sub>S</sub> = 3,5 km/s:\n$$t_S - t_P = d\\left(\\frac{1}{V_S}-\\frac{1}{V_P}\\right) \\Rightarrow d = (t_S-t_P)\\frac{V_P V_S}{V_P-V_S}$$\nCon 21/2,5 = **8,4 km por segundo** de retraso. Verificación: Armenia 1999 (hipocentro a 41,5 km) da t<sub>P</sub> = 6,9 s, t<sub>S</sub> = 11,9 s y S − P = 5,0 s → 5,0 × 8,4 = **42 km** ✔. Con **tres** estaciones se ubica el epicentro (trilateración).`, acc: ['lab', 'ed-sismos'] },
    { re: /gutenberg|richter|ley de frecuencia/, r: () => `La **ley de Gutenberg-Richter** dice cuántos sismos hay de cada tamaño:\n$$\\log_{10} N = a - b\\,M$$\n- **N:** número de sismos de magnitud ≥ M en una región y periodo.\n- **b ≈ 1** en casi todo el mundo: por cada sismo M 6 hay unos **10** de M 5 y **100** de M 4.\n- **a** mide la actividad total de la zona.\n\nAdemás, la energía crece más rápido: \\(\\log_{10}(E/\\text{J}) \\approx 1{,}5M + 4{,}8\\), así que **un punto de magnitud ≈ 31,6 veces más energía**. En **Científico → Estadística sísmica** se ajusta con el catálogo USGS real.`, acc: ['ci-estadistica', 'lab'] },
    { re: /magnitud|energ[ií]a (de un|del) sismo|escala/, r: () => `La **magnitud de momento (M<sub>w</sub>)** mide la energía liberada; la **intensidad** mide cuánto se sintió en un lugar. Energía radiada aproximada:\n$$\\log_{10}(E/\\text{J}) \\approx 1{,}5\\,M_w + 4{,}8$$\nUn M 7 libera ≈ 31,6 veces más energía que un M 6 y ≈ 1000 veces más que un M 5.`, acc: ['lab', 'ed-sismos'] },
    { re: /llueve|lluvia|temporada(s)? (de )?lluvia|abril|octubre|invierno/, r: () => `En Cartago y casi toda la región andina el régimen de lluvias es **bimodal**: hay **dos temporadas de lluvia** (marzo-mayo y septiembre-noviembre) y dos más secas.\n\n¿Por qué? Porque la **Zona de Convergencia Intertropical** (franja donde chocan los vientos alisios y el aire sube y forma nubes) **pasa dos veces al año** sobre Colombia: va hacia el norte en abril-mayo y regresa en octubre-noviembre. **Abril** coincide con el primer paso.\n\nEl Niño puede reducir esas lluvias y La Niña aumentarlas. Las normales del IDEAM para Cartago están en **Educativo → Lluvias**.`, acc: ['ed-lluvia', 'obs'] },
    { re: /clima|temperatura|calor|\buv\b|hace fr[ií]o/, r: () => {
      const c = datoClima();
      if (!c) return 'El pronóstico de Open-Meteo todavía no ha llegado (o no hay conexión). Mira la pestaña **📈 Datos** en un momento.';
      return `**Cartago ahora** (pronóstico de modelo, Open-Meteo):\n- Temperatura **${fmt(c.t, 0)} °C**, humedad ${fmt(c.h, 0)} %\n- Viento ${fmt(c.v, 0)} km/h · índice UV ${c.uv ?? '—'}\n- Probabilidad de lluvia hoy: **${c.p ?? '—'} %**\n\n${(c.uv ?? 0) >= 8 ? 'UV muy alto: gorra, agua y sombra entre 10 a. m. y 3 p. m.' : 'Recuerda hidratarte y revisar el pronóstico antes de salir.'}`;
    }, acc: ['obs'] },
    { re: /inundaci|creciente|desbord/, r: () => `**Inundación:** sube a un lugar alto, **no cruces corrientes** (30 cm de agua en movimiento pueden arrastrar un carro), desconecta la electricidad si es seguro y aléjate de los ríos La Vieja y Cauca en crecientes. En **Riesgos → Inundaciones** simulas el nivel del río con la ecuación de Manning y el caudal modelado de GloFAS.`, acc: ['rg-inund', 'evac'] },
    { re: /deslizamiento|derrumbe|ladera|talud/, r: () => `El riesgo de **deslizamiento** sube cuando el suelo se **satura de agua** (temporadas de lluvia y La Niña), en laderas empinadas, sin vegetación o con cortes de vía. Señales: grietas en el terreno o muros, árboles inclinados, agua turbia que brota. En **Riesgos → Deslizamientos** calculas el **factor de seguridad** del talud (FS < 1 = falla).`, acc: ['rg-desl'] },
    { re: /vendaval|r[aá]faga|viento fuerte/, r: () => `Un **vendaval** es un viento fuerte y repentino, a menudo con tormenta. Su empuje crece con el **cuadrado** de la velocidad: \\(q = \\tfrac12\\rho v^2\\); el doble de viento ≈ **cuatro veces** la fuerza sobre un techo. Asegura tejas y objetos sueltos y aléjate de árboles y vallas.`, acc: ['rg-vend', 'ed-vientos'] },
    { re: /qu[eé] hago|qu[eé] hacer|c[oó]mo (me )?protejo|durante un sismo|en un sismo|si tiembla/, r: () => `**Durante el sismo:** 🧎 **Agáchate · cúbrete · sujétate** bajo una mesa firme o junto a un muro interior, lejos de ventanas y objetos que caigan. No corras ni uses ascensores.\n\n**Al terminar:** sal con calma por la ruta señalizada al **punto de encuentro**, revisa si hay olor a gas, no prendas fósforos, aléjate de cables y fachadas, y espera réplicas.\n\n**Emergencias: línea 123.** Avísale a tu familia que estás bien con 💬 Avisar.`, acc: ['evac', 'mensajero', 'ss-alerta'] },
    { re: /pangea|deriva|wegener|continente/, r: () => `Hace unos **250 millones de años** casi todos los continentes estaban unidos en **Pangea**. Alfred **Wegener** (1912) lo propuso por: costas que encajan (Suramérica y África), los mismos **fósiles** (Mesosaurus, Glossopteris) a ambos lados del Atlántico, rocas y huellas de glaciares que coinciden. Hoy lo explica la **tectónica de placas**. En **Científico → Deriva continental** ves el globo 3D de 250 Ma a hoy (modelo Müller et al., 2019).`, acc: ['ci-deriva'] },
    { re: /por qu[eé] tiembla|riesgo s[ií]smico|amenaza s[ií]smica|placa(s)?|subducci|nazca/, r: () => `Colombia está donde se encuentran las placas **Nazca, Caribe y Suramérica**. La placa de **Nazca se hunde (subduce)** bajo Suramérica: por eso bajo el Eje Cafetero hay sismos a **profundidad intermedia** (la zona de Wadati-Benioff) y fallas activas en la corteza, como el sistema Romeral. El sismo de **Armenia (1999, M 6,1, USGS)** fue superficial y muy dañino. Míralo en el Laboratorio 3D.`, acc: ['lab3d', 'ed-placas', 'ci-tectonica'] },
    { re: /wadati|benioff|qu[eé] muestra (este|el) 3d|laboratorio 3d/, r: () => `El **Laboratorio 3D** dibuja los **hipocentros reales** (USGS) bajo un bloque de terreno de la región. Los focos dibujan una **superficie inclinada que se hunde hacia el oriente**: es la **zona de Wadati-Benioff**, la placa de Nazca descendiendo bajo Suramérica. Gira con el ratón y filtra por magnitud y año.`, acc: ['lab3d', 'tierra'] },
    { re: /gu[ií]a (de )?(1|una) hora|plan de clase|guia de clase|arma una gu[ií]a/, r: () => `**Guía de 1 hora: «¿Por qué tiembla en Cartago?»** (grado 8.º-11.º)\n1. **Inicio (10 min):** pregunta detonante: «¿Alguien ha sentido un temblor?». Muestra en el mapa los sismos M ≥ 5.\n2. **Exploración (15 min):** en Educativo → *¿Qué es un sismo?*, simulación de ondas P y S.\n3. **Cálculo (15 min):** con S − P = 5 s y d = Δt·8,4 km/s, estiman la distancia (≈ 42 km, Armenia 1999).\n4. **Aplicación (10 min):** ruta de evacuación del colegio en 🚨 Evacuar.\n5. **Cierre (10 min):** juego de la ruleta o quiz y «lo que aprendí».\n\n**Evidencia:** cálculo correcto y ruta explicada. En **Docente → Guías** hay guías listas con citas del Plan de Área 2027.`, acc: ['do-guias', 'do-juegos', 'evac'] },
    { re: /taller|sopa|crucigrama|actividad/, r: () => `En **Docente → 🧰 Taller de materiales** está el **generador de talleres**: eliges tema, grado (6.º-11.º), duración, profundidad de Webb y número de actividades, y sale un taller imprimible con lectura de Cartago, cálculos, gráfica, experimento, rúbrica y clave. Pídemelo así: «hazme un taller de sismos para noveno». En **Docente → Actividades** siguen la sopa de letras y el crucigrama.`, acc: ['do-taller', 'do-mat', 'do-act'] },
    { re: /examen|icfes|prueba saber/, r: () => `El **examen tipo ICFES** (Docente → 🧰 Taller de materiales) elige preguntas del banco, la cantidad, la nota mínima y máxima, recoge los datos del estudiante y entrega la calificación final. Pídemelo así: «crea un examen tipo ICFES de 20 preguntas sobre El Niño».`, acc: ['do-examen', 'do-mat'] },
    { re: /simulacro/, r: () => `**Simulacro en 5 pasos:** 1) avisa a la comunidad (📣 Avisos), 2) define rutas y punto de encuentro (🚨 Evacuar lo simula), 3) alarma y «agáchate, cúbrete, sujétate», 4) evacuación cronometrada (Docente → Simulacro tiene el cronómetro), 5) conteo y evaluación de mejoras.`, acc: ['do-sim', 'evac', 'avisos'] },
    { re: /r[uú]brica|evaluar/, r: () => `La **rúbrica** de Docente tiene criterios con niveles Superior (4,6-5,0), Alto (4,0-4,5), Básico (3,0-3,9) y Bajo (1,0-2,9). Te la abro.`, acc: ['do-rub'] },
    { re: /modo visual|alerta visual|sord/, r: () => `**SeñaSegura** es la capa de inclusión para personas sordas: alerta visual de pantalla completa con colores, formas y vibración, pictogramas «Agáchate · Cúbrete · Sujétate», auxilio que el teléfono dice en voz alta y sismógrafo de bolsillo. Para ver el modo visual pulsa **«⚠️ Probar alerta»**. No inventa señas de la LSC: usa pictogramas.`, acc: ['ss-alerta', 'ss-auxilio'] },
    { re: /lectura f[aá]cil|expl[ií]camelo (f[aá]cil|en lectura)/, r: () => `En **SeñaSegura → Lectura fácil** VIVA explica un sismo o un lugar con **frases cortas y palabras sencillas**. Funciona incluso sin clave con un texto base hecho con los datos.`, acc: ['ss-facil'] },
  ];
  // Accesos extra que no son secciones pero sí acciones útiles.
  const ACCIONES_EXTRA = {
    'sismos-mapa': { t: '📍 Ver los sismos en el mapa', ir: () => { verMapa(); if (hay.Mapa()) { Mapa.setCapa('sismos', true); const d = datoSismos(); if (d) Mapa.seleccionarSismo(d.recientes[0], true); } } },
  };
  /** Un acceso puede ser el id de NAV/ACCIONES_EXTRA o {kb, t} (trozo de la base de conocimiento). */
  const accion = (id) => {
    if (id && typeof id === 'object') return { t: id.t, ir: async () => { await cargarKB(); const c = KB?.porId.get(id.kb); const f = c && destinoTrozo(c); if (f) f(); } };
    return ACCIONES_EXTRA[id] || navPorId(id);
  };

  /* ------------------------------------------------------------------
   *  Base de conocimiento de la app (data/conocimiento.json) + BM25
   *  Generada por tools/generar_conocimiento.mjs. Se descarga al abrir VIVA
   *  por primera vez y se indexa por partes (sin bloquear la interfaz).
   * ------------------------------------------------------------------ */
  let KB = null, kbPromesa = null;
  const VACIAS = new Set('a al algo como con cual cuales cuando de del desde donde e el ella en entre es esa ese eso esta este esto estan fue ha hay la las le les lo los mas me mi mis muy no o para pero por que quien se si sin sobre son su sus te tiene tu un una uno unos y ya yo puedo puede hace hacer cosa cosas usar uso funciona explica explicame dime decir quiero ver'.split(' '));
  // Sinónimos: cada término de la pregunta suma los de su lista.
  const SINONIMOS = {
    temblor: ['sismo'], terremoto: ['sismo'], tiembla: ['sismo'], temblo: ['sismo'], sismic: ['sismo'], sismica: ['sismo'], sismico: ['sismo'],
    nino: ['enso', 'oni'], nina: ['enso', 'oni'], enos: ['enso'], fenomeno: ['enso'],
    llueve: ['lluvia'], llover: ['lluvia'], lluvioso: ['lluvia'], aguacero: ['lluvia'],
    zcit: ['convergencia', 'intertropical'], evacuar: ['evacuacion', 'ruta'], salir: ['evacuacion'], huir: ['evacuacion'],
    sordo: ['sorda', 'senasegura'], sorda: ['senasegura'], senasegura: ['sorda', 'pictograma'], pictograma: ['senasegura'],
    derrumbe: ['deslizamiento'], creciente: ['inundacion'], desborde: ['inundacion'], ventarron: ['vendaval'],
    clave: ['api', 'key'], llave: ['clave', 'api'], key: ['clave'], ia: ['viva'], chatbot: ['viva'],
    familia: ['avisar', 'mensajero'], whatsapp: ['mensajero', 'avisar'], profesor: ['docente'], maestro: ['docente'], clase: ['docente', 'guia'],
    riesgo: ['amenaza', 'vulnerabilidad'], personal: ['privacidad'], privado: ['privacidad'], guarda: ['privacidad', 'navegador'], placas: ['placa', 'tectonica'], subduccion: ['nazca', 'placa'],
  };
  const raiz = (w) => (w.length > 4 && w.endsWith('es') && !/[aeiou]es$/.test(w.slice(-3)) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
  function tokens(texto) {
    const t = sinTildes(texto).replace(/sena\s+segura/g, 'senasegura').replace(/s\s*-\s*p\b/g, 'sp');
    return (t.match(/[a-z0-9]+/g) || []).filter((w) => w.length > 1 && !VACIAS.has(w)).map(raiz);
  }
  const PESO_FUENTE = (c) => c.fuente === 'Cartago_Viva_360_IA.md' ? 0.55 : c.modo === 'juegos' ? 0.8 : c.modo === 'app' ? 0.75 : 1;

  /** Construye el índice invertido por lotes para no generar tareas largas. */
  function indexar(trozos) {
    return new Promise((ok) => {
      const docs = [], df = new Map();
      let i = 0;
      const lote = () => {
        const fin = Math.min(trozos.length, i + 40);
        for (; i < fin; i++) {
          const c = trozos[i];
          const tk = [...tokens(c.titulo), ...tokens(c.titulo), ...tokens(c.texto)];
          const tf = new Map();
          tk.forEach((w) => tf.set(w, (tf.get(w) || 0) + 1));
          tf.forEach((_, w) => df.set(w, (df.get(w) || 0) + 1));
          docs.push({ c, tf, n: tk.length });
        }
        if (i < trozos.length) setTimeout(lote, 0);
        else ok({ docs, df, N: docs.length, prom: docs.reduce((a, d) => a + d.n, 0) / docs.length, porId: new Map(trozos.map((c) => [c.id, c])) });
      };
      lote();
    });
  }
  function cargarKB() {
    if (!kbPromesa) {
      kbPromesa = fetch('data/conocimiento.json').then((r) => (r.ok ? r.json() : null))
        .then((j) => (j?.trozos?.length ? indexar(j.trozos) : null)).then((k) => { KB = k; return k; })
        .catch(() => null);
    }
    return kbPromesa;
  }
  /** BM25 (k1 = 1,2; b = 0,75) con sinónimos y un pequeño refuerzo para el modo activo. */
  function buscarKB(pregunta, n = 3) {
    if (!KB) return [];
    const base = tokens(pregunta);
    const q = new Set(base);
    base.forEach((w) => (SINONIMOS[w] || []).forEach((x) => q.add(raiz(x))));
    const v = vista(), k1 = 1.2, b = 0.75;
    const res = [];
    for (const d of KB.docs) {
      let s = 0;
      q.forEach((w) => {
        const f = d.tf.get(w); if (!f) return;
        const idf = Math.log(1 + (KB.N - KB.df.get(w) + 0.5) / (KB.df.get(w) + 0.5));
        s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.n / KB.prom));
      });
      if (!s) continue;
      if (v === 'juegos' && d.c.modo === 'juegos') continue; // no «soplar» respuestas en pleno examen
      s *= PESO_FUENTE(d.c) * (d.c.modo === v ? 1.15 : 1);
      res.push({ c: d.c, s });
    }
    res.sort((x, y) => y.s - x.s);
    // Evita repetir la misma sección.
    const vistos = new Set(), out = [];
    for (const r of res) { const k = `${r.c.modo}|${r.c.seccion}`; if (vistos.has(k)) continue; vistos.add(k); out.push(r); if (out.length >= n) break; }
    return out;
  }

  const NOMBRE_MODO = { educativo: 'Modo Educativo', cientifico: 'Modo Científico', docente: 'Modo Docente', senasegura: 'SeñaSegura', riesgos: 'Riesgos', ciencia: 'Pestaña Ciencia', juegos: 'Juegos (Docente)', manual: 'Manual del usuario', proyecto: 'Documento del proyecto', app: 'Funcionamiento de la app' };
  const nombreFuente = (c) => (c.fuente === 'Cartago_Viva_360_IA.md' ? 'Propuesta del proyecto (puede incluir ideas a futuro)' : NOMBRE_MODO[c.modo] || c.modo);
  const NAV_DE_MODULO = { evacuacion: 'evac', movilidad: 'evac', mensajero: 'mensajero', perfil: 'perfil', direcciones: 'perfil', 'sena-segura': 'ss', riesgos: 'rg', lab3d: 'lab3d', pangea3d: 'ci-deriva', 'modo-educativo': 'ed', 'modo-cientifico': 'ci', 'modo-docente': 'do', 'taller-generador': 'do-taller', 'examen-icfes': 'do-examen', juegos: 'do-juegos', 'python-lab': 'ci-python', plano: 'ci-estadistica', avisos: 'avisos', ciencia: 'lab', tarjetas: 'mapa', modos: 'ed', ia: 'mapa' };
  /** Acción «Abrir esta sección» para un trozo de la base de conocimiento. */
  function destinoTrozo(c) {
    switch (c.modo) {
      case 'educativo': case 'cientifico': case 'docente': return c.seccion === 'general' ? () => irModo(c.modo) : () => irSeccion(c.modo, c.seccion);
      case 'senasegura': return () => { cerrarCapas(); if (hay.SS()) SenaSegura.abrir(c.seccion); };
      case 'riesgos': return () => { cerrarCapas(); if (hay.Riesgos()) Riesgos.abrir(c.seccion === 'inicio' ? undefined : c.seccion); };
      case 'ciencia': return () => { irPestana('lab'); try { if (typeof Ciencia !== 'undefined') Ciencia.abrirTema(c.seccion); } catch { /* opcional */ } };
      case 'juegos': return () => irSeccion('docente', 'juegos');
      case 'app': { const n = navPorId(NAV_DE_MODULO[c.seccion]); return n ? n.ir : null; }
      default: { const n = buscarNav(`${c.titulo}`)[0]; return n ? n.ir : null; }
    }
  }
  const etiquetaTrozo = (c) => `📖 ${c.fuente === 'Cartago_Viva_360_IA.md' ? 'Propuesta' : NOMBRE_MODO[c.modo] || c.modo} › ${c.titulo.replace(/^[^›]*›\s*/, '').replace(/^\d+(\.\d+)*\.?\s*(bis\.\s*)?/, '').slice(0, 46)}`;
  /** Resumen: las primeras oraciones hasta ~max caracteres. */
  function resumir(t, max = 420) {
    if (t.length <= max) return t;
    const corte = t.lastIndexOf('. ', max);
    return `${t.slice(0, corte > 120 ? corte + 1 : max).trim()}${corte > 120 ? '' : '…'}`;
  }

  async function respuestaLocal(texto) {
    const t = sinTildes(texto);
    const tema = TEMAS.find((x) => x.re.test(t) || x.re.test(norm(texto)));
    if (tema) return { md: tema.r(), acc: tema.acc || [] };
    await cargarKB();
    const kb = buscarKB(texto, 3);
    if (kb.length && kb[0].s > 4) {
      const [p, ...otros] = kb.filter((r) => r.s > kb[0].s * 0.45);
      let md = `**${p.c.titulo}** · *${nombreFuente(p.c)}*\n\n${resumir(p.c.texto)}`;
      if (otros.length) md += `\n\n**También en la app:**\n${otros.map((r) => `- **${r.c.titulo}** (${nombreFuente(r.c)}): ${resumir(r.c.texto, 150)}`).join('\n')}`;
      md += '\n\nRespuesta tomada del contenido de la app (modo local). Con una clave de IA te la explico a tu medida.';
      // Un botón por destino: dos trozos que abren el mismo sitio no se repiten.
      const destinos = new Set();
      const acc = [p, ...otros].filter((r) => {
        if (!destinoTrozo(r.c)) return false;
        const k = ['app', 'manual', 'proyecto'].includes(r.c.modo) ? (r.c.modo === 'app' ? NAV_DE_MODULO[r.c.seccion] : buscarNav(r.c.titulo)[0]?.id) : `${r.c.modo}|${r.c.seccion}`;
        const k2 = { ss: 'senasegura|lecciones', rg: 'riesgos|inicio' }[k] || k;
        if (destinos.has(k2)) return false;
        destinos.add(k2); return true;
      }).map((r) => ({ kb: r.c.id, t: etiquetaTrozo(r.c) }));
      return { md, acc, fuentes: kb.map((r) => r.c.id) };
    }
    const nav = buscarNav(texto);
    if (nav.length) return { md: `Esto lo encuentras en **${nav[0].t}**. Toca el botón para ir.`, acc: nav.map((n) => n.id) };
    return {
      md: `Estoy en **modo local** (sin clave de IA) y no encontré ese tema en el contenido de la app. Puedo responderte sobre **sismos, ondas P y S, El Niño, lluvias, clima, riesgos, SeñaSegura, el simulador de evacuación** y cómo usar cada módulo, y llevarte a cualquier sección.\n\nPara conversar de **cualquier** tema, conecta una clave **gratuita** (botón 🔑).`,
      acc: [], clave: true,
    };
  }

  /* ------------------------------------------------------------------
   *  Markdown seguro (se escapa antes) + KaTeX si está cargado
   * ------------------------------------------------------------------ */
  const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function markdown(md) {
    // Bloques $$…$$ se protegen para no partirlos por líneas.
    // Fórmulas ($…$, \(…\), $$…$$, \[…\]) se apartan para que el formato no las dañe (js/mate-texto.js).
    const mate = typeof MateTexto !== 'undefined' ? MateTexto.apartar(md) : { texto: String(md || ''), poner: (h) => h };
    let src = mate.texto;
    // Etiquetas mínimas permitidas en el conocimiento local (<sub>, <sup>) se conservan.
    src = escapar(src).replace(/&lt;(\/?)(sub|sup)&gt;/g, '<$1$2>');
    const inline = (s) => s
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>')
      .replace(/`([^`]+?)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    let html = '', lista = null;
    for (const l of src.split('\n')) {
      const ul = l.match(/^\s*[-*•]\s+(.*)/), ol = l.match(/^\s*\d+[.)]\s+(.*)/), h = l.match(/^#{1,4}\s+(.*)/);
      const tipo = ul ? 'ul' : ol ? 'ol' : null;
      if (lista && lista !== tipo) { html += `</${lista}>`; lista = null; }
      if (tipo) { if (!lista) { html += `<${tipo}>`; lista = tipo; } html += `<li>${inline((ul || ol)[1])}</li>`; continue; }
      if (h) html += `<h4>${inline(h[1])}</h4>`;
      else if (l.trim()) html += `<p>${inline(l)}</p>`;
    }
    if (lista) html += `</${lista}>`;
    return mate.poner(html, escapar);
  }
  function tex(el) {
    try {
      if (typeof MateTexto !== 'undefined') { MateTexto.dibujar(el); return; }
      if (hay.Modos() && typeof Modos.tex === 'function') { Modos.tex(el); return; }
      if (typeof renderMathInElement === 'function') renderMathInElement(el, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '\\(', right: '\\)', display: false }], throwOnError: false });
    } catch { /* KaTeX es opcional */ }
  }
  const textoPlano = (md) => String(md || '').replace(/\\\[[\s\S]+?\\\]/g, ' (ver la fórmula en pantalla) ').replace(/\$([^$\n]+?)\$/g, ' ').replace(/\$\$[\s\S]+?\$\$/g, ' (ver la fórmula en pantalla) ').replace(/\\\(.+?\\\)/g, ' ').replace(/<\/?(sub|sup)>/g, '').replace(/[*_`#>]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

  /* ------------------------------------------------------------------
   *  Voz: lectura en voz alta (speechSynthesis) y dictado (SpeechRecognition)
   * ------------------------------------------------------------------ */
  function vozEs() {
    const vs = window.speechSynthesis?.getVoices?.() || [];
    return vs.find((v) => /es[-_]CO/i.test(v.lang)) || vs.find((v) => /es[-_](419|MX|US)/i.test(v.lang)) || vs.find((v) => /^es/i.test(v.lang)) || null;
  }
  function leer(md, boton) {
    if (!('speechSynthesis' in window)) return;
    const s = window.speechSynthesis;
    if (hablando && hablando.boton === boton && s.speaking) { s.cancel(); return; }
    s.cancel();
    const limpio = textoPlano(md).replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim();
    if (!limpio) return;
    const u = new SpeechSynthesisUtterance(limpio.slice(0, 1800));
    u.lang = 'es-CO'; const v = vozEs(); if (v) u.voice = v; u.rate = 1.02;
    hablando = { boton };
    boton?.classList.add('vc-sonando');
    u.onend = u.onerror = () => { boton?.classList.remove('vc-sonando'); if (hablando?.boton === boton) hablando = null; };
    s.speak(u);
  }
  function dictado() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const btn = ventana.querySelector('.vc-mic'), txt = ventana.querySelector('.vc-txt');
    if (escuchando && reconocedor) { reconocedor.stop(); return; }
    reconocedor = new SR();
    reconocedor.lang = 'es-CO'; reconocedor.interimResults = true; reconocedor.maxAlternatives = 1;
    let final = '';
    reconocedor.onresult = (e) => {
      let parcial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) final += r[0].transcript; else parcial += r[0].transcript; }
      txt.value = (final + parcial).trim(); autoAlto();
    };
    reconocedor.onstart = () => { escuchando = true; btn.classList.add('vc-escuchando'); btn.setAttribute('aria-pressed', 'true'); estadoTemporal('Escuchando… habla ahora'); };
    reconocedor.onerror = (e) => estadoTemporal(e.error === 'not-allowed' ? 'Permiso de micrófono denegado' : 'No te escuché bien');
    reconocedor.onend = () => {
      escuchando = false; btn.classList.remove('vc-escuchando'); btn.setAttribute('aria-pressed', 'false');
      if (final.trim()) enviar();
    };
    try { reconocedor.start(); } catch { /* ya estaba activo */ }
  }

  /* ------------------------------------------------------------------
   *  Construcción de la interfaz
   * ------------------------------------------------------------------ */
  function crearLanzador() {
    if (lanzador) return;
    lanzador = document.createElement('button');
    lanzador.type = 'button';
    lanzador.className = 'vc-lanzador';
    lanzador.setAttribute('aria-label', 'Abrir VIVA, el asistente de Cartago Viva');
    lanzador.setAttribute('aria-expanded', 'false');
    lanzador.title = 'VIVA · asistente de ciencia y territorio';
    lanzador.innerHTML = `${avatar()}<span class="vc-lanzador-etq" aria-hidden="true">VIVA</span><span class="vc-lanzador-punto" aria-hidden="true"></span>`;
    let recienMovido = false;
    lanzador.addEventListener('click', () => { if (!recienMovido) alternar(); });
    // El lanzador también se arrastra (umbral de 6 px para no confundirlo con un clic).
    arrastrable(lanzador, {
      umbral: 6,
      inicio: () => lanzador.getBoundingClientRect(),
      mover: (dx, dy, r) => Object.assign(lanzador.style, {
        left: `${limitar(r.left + dx, 4, innerWidth - r.width - 4)}px`, top: `${limitar(r.top + dy, 4, innerHeight - r.height - 4)}px`, right: 'auto', bottom: 'auto',
      }),
      fin: (movio) => {
        if (!movio) return;
        recienMovido = true; setTimeout(() => { recienMovido = false; }, 0);
        lanzador.classList.add('vc-movido');
        const q = lanzador.getBoundingClientRect();
        pos.poner({ lanzador: { x: Math.round(q.left), y: Math.round(q.top) } });
      },
    });
    document.body.appendChild(lanzador);
  }

  const BTN = (cls, ico, etq, extra = '') => `<button type="button" class="vc-ic ${cls}" aria-label="${etq}" title="${etq}" ${extra}><span aria-hidden="true">${ico}</span></button>`;

  function crearVentana() {
    if (ventana) return;
    ventana = document.createElement('section');
    ventana.className = 'vc-ventana';
    ventana.hidden = true;
    ventana.setAttribute('role', 'dialog');
    ventana.setAttribute('aria-modal', 'false');
    ventana.setAttribute('aria-labelledby', 'vcTitulo');
    const haySR = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    ventana.innerHTML = `
      <div class="vc-asa" aria-hidden="true" title="Arrastra para cambiar el tamaño"></div>
      <header class="vc-cab">
        <div class="vc-cab-fila">
          <div class="vc-cab-avatar">${avatar()}<i class="vc-estado-punto" aria-hidden="true"></i></div>
          <div class="vc-cab-txt">
            <h2 id="vcTitulo">VIVA</h2>
            <p class="vc-sub">Asistente de ciencia y territorio · IA</p>
            <p class="vc-estado"><span class="vc-estado-txt">Modo local</span></p>
          </div>
          ${BTN('vc-min', '▁', 'Minimizar')}
          ${BTN('vc-cerrar', '✕', 'Cerrar VIVA')}
        </div>
        <div class="vc-herr" role="toolbar" aria-label="Herramientas de la conversación">
          ${BTN('vc-voz', '🔇', 'Leer las respuestas en voz alta', 'aria-pressed="false"')}
          ${BTN('vc-copiar', '📋', 'Copiar la conversación')}
          ${BTN('vc-exportar', '💾', 'Exportar la conversación (.txt)')}
          ${BTN('vc-clave', '🔑', 'Configurar la IA (proveedor, clave y modelo)')}
          ${BTN('vc-limpiar', '🧹', 'Limpiar la conversación')}
          <span class="vc-contexto" title="Vista activa: VIVA adapta sus sugerencias"></span>
        </div>
      </header>
      <div class="vc-msgs" aria-live="polite" aria-relevant="additions" tabindex="0"></div>
      <div class="vc-sug" aria-label="Sugerencias"></div>
      <form class="vc-form" autocomplete="off">
        <div class="vc-entrada">
          <textarea class="vc-txt" rows="1" placeholder="Escríbele a VIVA…" aria-label="Mensaje para VIVA" maxlength="1500"></textarea>
          ${haySR ? BTN('vc-mic', '🎤', 'Dictar con el micrófono', 'aria-pressed="false"') : ''}
          <button type="submit" class="vc-enviar" aria-label="Enviar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6l.1 6.5L15 12 3.5 13.9z" fill="currentColor"/></svg></button>
        </div>
        <p class="vc-pie">VIVA puede equivocarse: verifica en las fuentes · Emergencias: <b>123</b></p>
      </form>`;
    document.body.appendChild(ventana);

    const q = (s) => ventana.querySelector(s);
    q('.vc-cerrar').onclick = cerrar;
    q('.vc-min').onclick = cerrar;
    q('.vc-voz').onclick = () => { vozOn = !vozOn; ss.poner(SS_VOZ, vozOn); if (!vozOn) window.speechSynthesis?.cancel(); pintarVoz(); estadoTemporal(vozOn ? 'Leeré las respuestas en voz alta' : 'Voz apagada'); };
    q('.vc-copiar').onclick = copiar;
    q('.vc-exportar').onclick = exportar;
    q('.vc-clave').onclick = abrirClave;
    q('.vc-limpiar').onclick = limpiar;
    q('.vc-mic')?.addEventListener('click', dictado);
    q('.vc-form').addEventListener('submit', (e) => { e.preventDefault(); enviar(); });
    const txt = q('.vc-txt');
    txt.addEventListener('input', autoAlto);
    txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } });
    ventana.addEventListener('keydown', teclas);
    conectarArrastre();
    aplicarPosiciones();
    pintarVoz();
    pintarEstado();
    pintarHistorial();
  }

  function pintarVoz() {
    const b = ventana?.querySelector('.vc-voz'); if (!b) return;
    b.querySelector('span').textContent = vozOn ? '🔊' : '🔇';
    b.setAttribute('aria-pressed', String(vozOn));
    b.classList.toggle('vc-on', vozOn);
    b.title = b.ariaLabel = vozOn ? 'Voz activada: pulsa para silenciar' : 'Leer las respuestas en voz alta';
  }

  const PROV = { gemini: 'Google AI Studio', groq: 'Groq', mistral: 'Mistral' };
  function pintarEstado() {
    if (!ventana) return;
    const lista = hay.IA() && IA.lista();
    let t = 'Modo local · sin clave de IA';
    if (lista) {
      const c = IA.config() || {};
      t = `En línea · ${PROV[c.proveedor] || c.proveedor || 'Google AI Studio'}${c.modelo ? ` · ${c.modelo}` : ''}`;
    }
    ventana.querySelector('.vc-estado-txt').textContent = t;
    ventana.classList.toggle('vc-local', !lista);
  }
  let hEstado = 0;
  function estadoTemporal(msg) {
    if (!ventana) return;
    const el = ventana.querySelector('.vc-estado-txt');
    el.textContent = msg;
    clearTimeout(hEstado); hEstado = setTimeout(pintarEstado, 2600);
  }

  function pintarContexto() {
    if (!ventana) return;
    const v = vista();
    ventana.querySelector('.vc-contexto').textContent = `📍 ${NOMBRE_VISTA[v]}`;
    // Conversación vacía: el saludo se adapta a la vista nueva.
    if (!historial.length && ventana.querySelector('.vc-msgs').dataset.vista !== v && !ocupado) pintarHistorial();
    const caja = ventana.querySelector('.vc-sug');
    if (caja.dataset.vista === v) return;
    caja.dataset.vista = v;
    caja.innerHTML = '';
    (SUGERENCIAS[v] || SUGERENCIAS.ciudadano).forEach((s) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'vc-chip'; b.textContent = s;
      b.onclick = () => preguntar(s);
      caja.appendChild(b);
    });
  }

  function autoAlto() {
    const t = ventana.querySelector('.vc-txt');
    t.style.height = 'auto';
    t.style.height = `${Math.min(140, t.scrollHeight)}px`;
  }

  /* ------------------------------------------------------------------
   *  Mensajes
   * ------------------------------------------------------------------ */
  function botonesAccion(ids) {
    const v = (ids || []).map(accion).filter(Boolean);
    if (!v.length) return null;
    const d = document.createElement('div');
    d.className = 'vc-accesos';
    v.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'vc-acceso'; b.textContent = a.t;
      b.onclick = () => { try { a.ir(); } catch (e) { console.warn('VivaChat:', e); } setTimeout(pintarContexto, 400); if (matchMedia('(max-width: 900px)').matches) cerrar(); };
      d.appendChild(b);
    });
    return d;
  }

  function burbuja(m, animar = true) {
    const caja = ventana.querySelector('.vc-msgs');
    const fila = document.createElement('div');
    fila.className = `vc-fila vc-${m.rol}${animar ? ' vc-nueva' : ''}`;
    if (m.rol === 'viva') fila.insertAdjacentHTML('beforeend', `<div class="vc-mini">${avatar()}</div>`);
    const b = document.createElement('div');
    b.className = 'vc-burbuja';
    if (m.rol === 'yo') b.textContent = m.md;
    else {
      b.innerHTML = markdown(m.md);
      const acc = botonesAccion(m.acc);
      if (acc) b.appendChild(acc);
      if (m.clave) {
        const k = document.createElement('button');
        k.type = 'button'; k.className = 'vc-acceso vc-acceso-clave'; k.textContent = '🔑 Conectar la IA gratis';
        k.onclick = mostrarTarjetaClave;
        (acc || b).appendChild(k);
      }
      const pie = document.createElement('div');
      pie.className = 'vc-pie-msg';
      pie.innerHTML = `<button type="button" class="vc-mini-btn vc-leer" aria-label="Leer en voz alta">🔊 Leer</button><button type="button" class="vc-mini-btn vc-cp" aria-label="Copiar respuesta">📋 Copiar</button><small>${m.modelo ? escapar(m.modelo) : 'VIVA · modo local'}</small>`;
      pie.querySelector('.vc-leer').onclick = (e) => leer(m.md, e.currentTarget);
      pie.querySelector('.vc-cp').onclick = () => portapapeles(textoPlano(m.md), 'Respuesta copiada');
      if (!('speechSynthesis' in window)) pie.querySelector('.vc-leer').remove();
      b.appendChild(pie);
      tex(b);
    }
    fila.appendChild(b);
    caja.appendChild(fila);
    caja.scrollTop = caja.scrollHeight;
    return fila;
  }

  function bienvenida() {
    const lista = hay.IA() && IA.lista();
    return {
      rol: 'viva',
      md: `¡Hola! Soy **VIVA**, tu guía de **Cartago Viva 360 IA**. Estás en **${NOMBRE_VISTA[vista()]}**.\n\nPuedo **llevarte a cualquier sección**, darte **datos reales de hoy** (sismos, El Niño, clima) y explicarte la ciencia de tu territorio.${lista ? ' Con la IA conectada también **muevo el mapa** por ti.' : '\n\nAhora estoy en **modo local**: respondo los temas principales sin internet de IA. Con una clave gratuita (🔑) converso de lo que quieras.'}`,
      acc: [],
    };
  }

  function pintarHistorial() {
    const caja = ventana.querySelector('.vc-msgs');
    caja.innerHTML = '';
    burbuja(bienvenida(), false);
    if (!(hay.IA() && IA.lista())) mostrarTarjetaClave(false);
    historial.forEach((m) => burbuja(m, false));
    caja.dataset.vista = vista();
  }

  /* ------------------------------------------------------------------
   *  «Conecta la IA gratis en 3 pasos» (tarjeta dentro del chat)
   *  Usa solo la API pública de IA: probarProveedor/probar y guardarConfig.
   *  La clave NUNCA se muestra ni se registra en consola: va directo a IA.
   * ------------------------------------------------------------------ */
  function mostrarTarjetaClave(enfocar = true) {
    const caja = ventana.querySelector('.vc-msgs');
    let d = caja.querySelector('.vc-tarjeta-clave');
    if (d) { caja.appendChild(d); if (enfocar) d.querySelector('input').focus(); caja.scrollTop = caja.scrollHeight; return; }
    d = document.createElement('div');
    d.className = 'vc-tarjeta-clave';
    d.innerHTML = `
      <h3><span aria-hidden="true">✨</span> Conecta la IA gratis en 3 pasos</h3>
      <ol>
        <li><span class="vc-paso" aria-hidden="true">1</span><div>
          <a class="vc-btn-grande" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">🔑 Obtener mi clave gratis en Google AI Studio</a>
          <small>Entra con tu cuenta de Google y pulsa «Create API key». No pide tarjeta.</small></div></li>
        <li><span class="vc-paso" aria-hidden="true">2</span><div>
          <label class="vc-clave-etq" for="vcClaveIn">Pega aquí tu clave</label>
          <div class="vc-clave-fila"><input id="vcClaveIn" type="password" autocomplete="off" spellcheck="false" placeholder="AIza… o AQ.…">
          <button type="button" class="vc-mini-btn vc-ver" aria-label="Mostrar u ocultar la clave">👁</button>
          ${navigator.clipboard?.readText ? '<button type="button" class="vc-mini-btn vc-pegar">📋 Pegar</button>' : ''}</div></div></li>
        <li><span class="vc-paso" aria-hidden="true">3</span><div>
          <button type="button" class="vc-btn-grande vc-probar">⚡ Probar y guardar</button>
          <p class="vc-clave-estado" role="status" aria-live="polite"></p></div></li>
      </ol>
      <button type="button" class="vc-enlace vc-otro">Usar otro proveedor (Groq, Mistral, OpenRouter…) o elegir el modelo</button>
      <p class="vc-clave-nota">🔒 La clave se guarda solo en este navegador y viaja directo al proveedor. Nunca va al código ni a un servidor propio.</p>`;
    const inp = d.querySelector('input'), est = d.querySelector('.vc-clave-estado'), btn = d.querySelector('.vc-probar');
    d.querySelector('.vc-ver').onclick = () => { inp.type = inp.type === 'password' ? 'text' : 'password'; };
    d.querySelector('.vc-pegar')?.addEventListener('click', async () => {
      try { inp.value = (await navigator.clipboard.readText()).trim(); est.textContent = inp.value ? 'Clave pegada. Ahora pulsa «Probar y guardar».' : 'El portapapeles está vacío.'; }
      catch { est.textContent = 'El navegador no dejó leer el portapapeles: pégala con Ctrl+V.'; }
    });
    d.querySelector('.vc-otro').onclick = abrirClave;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); btn.click(); } });
    btn.onclick = async () => {
      const clave = inp.value.trim();
      d.classList.remove('vc-ok', 'vc-error');
      if (!clave) { est.textContent = 'Primero pega la clave del paso 2.'; inp.focus(); return; }
      if (!hay.IA()) { est.textContent = 'El motor de IA no está cargado.'; return; }
      btn.disabled = true; est.textContent = '⏳ Probando la clave con Google AI Studio…';
      try {
        let txt;
        if (typeof IA.probarProveedor === 'function') {
          const r = await IA.probarProveedor('gemini', { clave });
          if (!r.ok) throw new Error(`${r.error?.titulo || 'No funcionó'}. ${r.error?.detalle || ''}`.trim());
          txt = `✔ Conectado · modelo ${r.modelo} · ${r.ms} ms${r.herramientas === false ? ' · el modelo no usó herramientas en la prueba' : ''}`;
        } else txt = `✔ ${await IA.probar({ proveedor: 'gemini', clave })}`;
        IA.guardarConfig({ proveedor: 'gemini', clave });
        IA.reiniciarModelo?.();
        inp.value = '';
        d.classList.add('vc-ok'); est.textContent = `${txt}. ¡Listo! Ya converso con IA.`;
        pintarEstado();
        setTimeout(() => { d.remove(); }, 4000);
      } catch (e) {
        d.classList.add('vc-error');
        est.textContent = `✖ ${String(e.message || e).replace(/AIza[\w-]+|AQ\.[\w.-]+/g, '••••').slice(0, 260)}`;
      } finally { btn.disabled = false; }
    };
    caja.appendChild(d);
    if (enfocar) { inp.focus(); caja.scrollTop = caja.scrollHeight; }
  }

  function guardar(m) {
    historial.push(m);
    while (historial.length > MAX_HIST) historial.shift();
    ss.poner(SS_HIST, historial);
  }

  function pensando() {
    const caja = ventana.querySelector('.vc-msgs');
    const fila = document.createElement('div');
    fila.className = 'vc-fila vc-viva vc-nueva';
    fila.innerHTML = `<div class="vc-mini">${avatar()}</div><div class="vc-burbuja vc-pensando"><div class="vc-acciones-ia"></div><span class="vc-puntos" aria-label="VIVA está pensando"><i></i><i></i><i></i></span></div>`;
    caja.appendChild(fila);
    caja.scrollTop = caja.scrollHeight;
    return fila;
  }

  /** Envía la pregunta: navegación directa, motor IA (con clave) o respuesta local. */
  /* ------------------------------------------------------------------
   *  Pedidos de MATERIAL para el docente: «hazme un taller de sismos para
   *  noveno», «crea un examen tipo ICFES de 20 preguntas sobre El Niño»,
   *  «genera una evaluación de placas con nota sobre 5». Exige un verbo de
   *  creación (para que «¿cómo hago un taller?» siga siendo una pregunta).
   *  Devuelve { tipo: 'taller'|'examen', tema, temaBanco, grado, n, notaMax, notaMin } o null.
   * ------------------------------------------------------------------ */
  const ORD_GRADO = { sexto: 6, septimo: 7, setimo: 7, octavo: 8, noveno: 9, decimo: 10, once: 11, undecimo: 11, onceavo: 11 };
  const TEMA_PEDIDO = [
    [/deslizamiento|derrumbe|talud|ladera/, 'deslizamientos', 'riesgo'], [/inundaci|creciente|desbord/, 'inundaciones', 'agua'],
    [/vendaval/, 'vendavales', 'riesgo'], [/el nino|la nina|\boni\b|enos|enso/, 'enso', 'enso'], [/placa|tectonic|subducci|pangea|deriva/, 'tectonica', 'tectonica'],
    [/sismo|terremoto|temblor|onda(s)? (p|s|sismica)/, 'sismos', 'sismos'], [/lluvia|precipitaci/, 'lluvias', 'clima'], [/viento|brisa/, 'vientos', 'clima'],
    [/clima|tiempo atmosferico|temperatura/, 'clima', 'clima'], [/\brio(s)?\b|agua|cuenca|caudal/, 'agua', 'agua'],
    [/riesgo|emergencia|evacuaci|desastre/, 'riesgo', 'riesgo'], [/territorio|cartago/, 'territorio', 'territorio'],
  ];
  function pedidoMaterial(texto) {
    const t = sinTildes(texto);
    if (!/\b(haz|hazme|hagame|crea|creame|cree|genera|generame|arma|armame|elabora|elaborame|prepara|preparame|disena|disename|quiero|necesito|dame|construye)\b/.test(t)) return null;
    const esExamen = /\b(examen|evaluacion|prueba|quiz|simulacro saber|icfes)\b/.test(t.replace(/evaluacion (del|de) riesgo/g, ''));
    const esTaller = /\b(taller|guia de trabajo)\b/.test(t);
    if (!esExamen && !esTaller) return null;
    const tm = TEMA_PEDIDO.find(([re]) => re.test(t.replace(/tipo icfes|icfes/g, '')));
    let grado = null;
    const g1 = t.match(/(?:grado|grupo)\s*(\d{1,2})\b/) || t.match(/\b(\d{1,2})\s*(?:\.?\s*[oº°](?![a-z])|mo\b|vo\b|no\b)(?!\s*preg)/);
    if (g1 && +g1[1] >= 6 && +g1[1] <= 11) grado = +g1[1];
    if (!grado) { const k = Object.keys(ORD_GRADO).find((o) => new RegExp(`\\b${o}\\b`).test(t)); if (k) grado = ORD_GRADO[k]; }
    const nm = t.match(/(\d{1,2})\s*(preguntas|items|reactivos|actividades|puntos|ejercicios)/);
    const sobre = t.match(/(?:sobre|maxima de|maximo de|hasta)\s*(\d{1,3}(?:[.,]\d)?)/);
    const rango = t.match(/de\s*(\d{1,3}(?:[.,]\d)?)\s*a\s*(\d{1,3}(?:[.,]\d)?)/);
    const minima = t.match(/(?:nota )?minima (?:de )?(\d{1,3}(?:[.,]\d)?)/);
    const n2 = (x) => (x == null ? null : +String(x).replace(',', '.'));
    let notaMin = n2(minima?.[1]) ?? (rango ? n2(rango[1]) : null), notaMax = n2(sobre?.[1]) ?? (rango ? n2(rango[2]) : null);
    if (notaMin != null && notaMax != null && notaMax <= notaMin) notaMax = null;
    return { tipo: esExamen && !/\btaller\b/.test(t) ? 'examen' : 'taller', tema: tm ? tm[1] : null, temaBanco: tm ? tm[2] : null, grado, n: nm ? +nm[1] : null, notaMax, notaMin };
  }
  const NOMBRE_TEMA_PEDIDO = { sismos: 'sismos', tectonica: 'placas tectónicas', enso: 'El Niño y el ONI', clima: 'tiempo y clima', agua: 'agua y ríos', riesgo: 'gestión del riesgo', territorio: 'Cartago y su territorio', vientos: 'vientos', lluvias: 'lluvias', deslizamientos: 'deslizamientos', inundaciones: 'inundaciones', vendavales: 'vendavales' };
  /** Abre el generador correspondiente y devuelve el mensaje de VIVA (o null si no aplica). */
  function atenderPedidoMaterial(texto) {
    const p = pedidoMaterial(texto);
    if (!p) return null;
    const temaTxt = p.tema ? NOMBRE_TEMA_PEDIDO[p.tema] : null;
    if (p.tipo === 'taller') {
      if (typeof Talleres === 'undefined') return null;
      const cfg = {}; if (p.tema) cfg.tema = p.tema; if (p.grado) cfg.grado = p.grado; if (p.n) cfg.n = Math.min(10, Math.max(3, p.n));
      Talleres.abrir(cfg);
      const c = Talleres.actual?.config || {};
      return { md: `Listo: abrí el **generador de talleres** con el taller de **${NOMBRE_TEMA_PEDIDO[c.tema] || temaTxt || 'sismos'}** para **grado ${c.grado || p.grado || 9}.º** (${c.n || ''} actividades).${p.tema ? '' : ' No entendí el tema, así que dejé el último usado: cámbialo en la lista.'}\n\nIncluye lectura de Cartago, competencias ICFES, cálculo con los modelos de la app, gráfica, experimento casero, rúbrica con la escala institucional y clave para el docente. Puedes imprimirlo, guardarlo en PDF o descargarlo en .html y .doc.${hay.IA() && IA.lista() ? ' Con tu clave de IA aparece **✨ Enriquecer con IA** para una lectura y preguntas nuevas.' : ''}`, acc: ['do-mat'] };
    }
    if (typeof ExamenICFES === 'undefined' || !ExamenICFES.abrir) {
      irSeccion('docente', 'juegos');
      return { md: 'El examen tipo ICFES de la galería de juegos está en **Docente → Juegos y evaluación**. Te llevé allá.', acc: ['do-juegos'] };
    }
    const cfg = {};
    if (p.temaBanco) cfg.temas = [p.temaBanco];
    if (p.n) cfg.cantidad = p.n;
    if (p.notaMax != null) cfg.notaMax = p.notaMax;
    if (p.notaMin != null) cfg.notaMin = p.notaMin;
    if (p.grado) cfg.grado = p.grado;
    if (temaTxt) cfg.titulo = `Simulacro Saber · ${temaTxt.charAt(0).toUpperCase()}${temaTxt.slice(1)}`;
    ExamenICFES.abrir(cfg);
    const det = [p.n ? `**${p.n} preguntas**` : null, temaTxt ? `tema **${temaTxt}**` : null, p.grado ? `grado **${p.grado}.º**` : null, p.notaMax != null ? `nota de **${p.notaMin ?? 0} a ${p.notaMax}**` : null].filter(Boolean);
    return { md: `Listo: abrí el **examen tipo ICFES**${det.length ? ` con ${det.join(', ')}` : ''}. Revisa la configuración (tipos de pregunta, tiempo, nota para aprobar) y pulsa comenzar. Al final entrega la calificación y el diploma o constancia, y guarda el resultado en el registro del docente.`, acc: ['do-mat'] };
  }

  async function preguntar(texto) {
    texto = String(texto || '').trim();
    if (!texto || ocupado) return;
    if (!abierto) abrir();
    const yo = { rol: 'yo', md: texto };
    burbuja(yo); guardar(yo);
    ocupado = true;
    ventana.classList.add('vc-ocupado');
    ventana.querySelector('.vc-enviar').disabled = true;
    const espera = pensando();
    const nav = buscarNav(texto);
    try {
      // 0) Pedido de material del docente (taller o examen): abre el generador, con o sin clave.
      const material = atenderPedidoMaterial(texto);
      if (material) {
        await new Promise((r) => setTimeout(r, 300));
        responder(espera, { rol: 'viva', ...material });
        return;
      }
      // 1) Navegación explícita («llévame a…», «abre…»): inmediata, con o sin clave.
      const conIA = hay.IA() && IA.lista();
      const atajo = conIA ? (DONDE.test(sinTildes(texto)) && texto.length < 70) : PIDE_IR.test(sinTildes(texto));
      if (atajo && nav.length) {
        nav[0].ir();
        await new Promise((r) => setTimeout(r, 350));
        responder(espera, { rol: 'viva', md: `Listo: abrí **${nav[0].t}**.${nav.length > 1 ? ' También te puede servir:' : ''}`, acc: nav.slice(1).map((n) => n.id) });
        setTimeout(pintarContexto, 500);
        return;
      }
      // 2) Con clave: el motor de js/ia.js (herramientas validadas, mueve el mapa).
      if (hay.IA() && IA.lista()) {
        const acc = espera.querySelector('.vc-acciones-ia');
        let mapaVisible = false;
        await cargarKB();
        const kb = buscarKB(texto, 3);
        const contexto = `[Contexto: el usuario escribe desde el asistente flotante VIVA, en la vista «${NOMBRE_VISTA[vista()].replace(/^\S+\s/, '')}» de la app.${kb.length ? ` Responde con base en este contenido de la propia app cuando sea pertinente y cita la sección (p. ej. «Modo Educativo › Lluvias»):\n${kb.map((x, i) => `[${i + 1}] ${NOMBRE_MODO[x.c.modo] || x.c.modo} › ${x.c.titulo}: ${resumir(x.c.texto, 380)}`).join('\n')}` : ''}]\n\nPregunta: `;
        const r = await IA.preguntar(contexto + texto, (etq) => {
          // Las herramientas actúan sobre el mapa: se deja ver minimizando el modo abierto.
          if (!mapaVisible) { mapaVisible = true; verMapa(); }
          const s = document.createElement('span'); s.textContent = etq; acc.appendChild(s);
        });
        const accesos = [...kb.slice(0, 2).filter((x) => destinoTrozo(x.c)).map((x) => ({ kb: x.c.id, t: etiquetaTrozo(x.c) })), ...nav.map((n) => n.id).slice(0, 1)];
        responder(espera, { rol: 'viva', md: r.texto || '(sin texto)', acc: accesos, modelo: `VIVA IA · ${r.modelo || ''}`.trim() });
        return;
      }
      // 3) Sin clave: conocimiento local con datos reales.
      await new Promise((r) => setTimeout(r, 280)); // pausa breve: se percibe la respuesta
      const loc = await respuestaLocal(texto);
      responder(espera, { rol: 'viva', ...loc });
    } catch (e) {
      const msg = String(e?.message || e);
      const loc = await respuestaLocal(texto);
      const aviso = msg === 'SIN_CLAVE' ? '' : `\n\n*No pude usar la IA en línea (${msg.slice(0, 120)}). Te respondo en modo local.*`;
      responder(espera, { rol: 'viva', ...loc, md: loc.md + aviso });
    } finally {
      ocupado = false;
      ventana.classList.remove('vc-ocupado');
      ventana.querySelector('.vc-enviar').disabled = false;
    }
  }

  function responder(espera, m) {
    espera.remove();
    burbuja(m); guardar(m);
    if (vozOn) leer(m.md, null);
  }

  function enviar() {
    const t = ventana.querySelector('.vc-txt');
    const v = t.value;
    t.value = ''; autoAlto();
    preguntar(v);
  }

  /* ------------------------------------------------------------------
   *  Herramientas de la cabecera
   * ------------------------------------------------------------------ */
  function conversacionTxt() {
    const f = new Date().toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Bogota' });
    const cuerpo = historial.map((m) => `${m.rol === 'yo' ? 'Tú' : 'VIVA'}: ${textoPlano(m.md).trim()}`).join('\n\n');
    return `Conversación con VIVA · Cartago Viva 360 IA\n${f}\n${'-'.repeat(48)}\n\n${cuerpo || '(sin mensajes)'}\n\nMaterial educativo: no es una alerta oficial. Emergencias: 123.\n`;
  }
  async function portapapeles(texto, ok) {
    try { await navigator.clipboard.writeText(texto); estadoTemporal(ok); } catch { estadoTemporal('No se pudo copiar'); }
  }
  const copiar = () => portapapeles(conversacionTxt(), 'Conversación copiada');
  function exportar() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([conversacionTxt()], { type: 'text/plain;charset=utf-8' }));
    a.download = `conversacion-viva-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    estadoTemporal('Conversación exportada (.txt)');
  }
  function limpiar() {
    historial = []; ss.poner(SS_HIST, historial);
    window.speechSynthesis?.cancel();
    pintarHistorial();
    estadoTemporal('Conversación limpia');
  }
  function abrirClave() {
    if (hay.IA() && typeof IA.abrirConfiguracion === 'function') { IA.abrirConfiguracion(); return; }
    const b = document.getElementById('btnClave');
    if (b) { b.click(); return; }
    document.getElementById('dlgClave')?.showModal?.();
  }

  /* ------------------------------------------------------------------
   *  Abrir, cerrar, teclado y tamaño
   * ------------------------------------------------------------------ */
  function abrir() {
    crearVentana();
    if (abierto) return;
    abierto = true;
    focoPrevio = document.activeElement;
    cargarKB(); // descarga perezosa de la base de conocimiento
    aplicarPosiciones();
    pintarContexto(); pintarEstado();
    ventana.hidden = false;
    requestAnimationFrame(() => ventana.classList.add('vc-visible'));
    lanzador.setAttribute('aria-expanded', 'true');
    lanzador.classList.add('vc-oculto');
    document.body.classList.add('vc-abierto');
    setTimeout(() => ventana.querySelector('.vc-txt')?.focus({ preventScroll: true }), 60);
    const caja = ventana.querySelector('.vc-msgs'); caja.scrollTop = caja.scrollHeight;
  }
  function cerrar() {
    if (!abierto) return;
    abierto = false;
    if (escuchando && reconocedor) reconocedor.stop();
    ventana.classList.remove('vc-visible');
    lanzador.setAttribute('aria-expanded', 'false');
    lanzador.classList.remove('vc-oculto');
    document.body.classList.remove('vc-abierto');
    setTimeout(() => { if (!abierto) ventana.hidden = true; }, 180);
    if (focoPrevio && document.contains(focoPrevio) && focoPrevio !== document.body) focoPrevio.focus({ preventScroll: true });
    else lanzador.focus({ preventScroll: true });
  }
  function alternar() { abierto ? cerrar() : abrir(); }

  function teclas(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); return; }
    if (e.key !== 'Tab') return;
    const f = [...ventana.querySelectorAll('button:not([disabled]), textarea, a[href], [tabindex="0"]')].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  }

  /* ------------------------------------------------------------------
   *  Arrastre y tamaño (ventana y lanzador) — localStorage 'cv360.viva.pos'
   *  En celular (≤ 600 px) la ventana ocupa toda la pantalla y no se arrastra.
   * ------------------------------------------------------------------ */
  const esMovil = () => matchMedia('(max-width: 600px)').matches;
  const limitar = (x, a, b) => Math.min(Math.max(x, a), Math.max(a, b));
  const BORDE = 8;
  function fijarVentana(x, y, w, h) {
    w = limitar(w, 340, innerWidth - 2 * BORDE); h = limitar(h, 360, innerHeight - 2 * BORDE);
    Object.assign(ventana.style, {
      width: `${Math.round(w)}px`, height: `${Math.round(h)}px`, right: 'auto', bottom: 'auto',
      left: `${Math.round(limitar(x, BORDE, innerWidth - w - BORDE))}px`, top: `${Math.round(limitar(y, BORDE, innerHeight - h - BORDE))}px`,
    });
    ventana.classList.add('vc-libre');
  }
  function soltarVentana() { ['left', 'top', 'right', 'bottom', 'width', 'height'].forEach((k) => ventana.style.removeProperty(k)); ventana.classList.remove('vc-libre'); }
  function guardarPosVentana() { const r = ventana.getBoundingClientRect(); pos.poner({ ventana: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } }); }
  /** Aplica la posición guardada (acotada a la pantalla actual). */
  function aplicarPosiciones() {
    const p = pos.leer();
    if (ventana) { if (p.ventana && !esMovil()) fijarVentana(p.ventana.x, p.ventana.y, p.ventana.w, p.ventana.h); else soltarVentana(); }
    if (lanzador) {
      if (p.lanzador) {
        const t = lanzador.offsetWidth || 52;
        Object.assign(lanzador.style, { left: `${limitar(p.lanzador.x, 4, innerWidth - t - 4)}px`, top: `${limitar(p.lanzador.y, 4, innerHeight - t - 4)}px`, right: 'auto', bottom: 'auto' });
        lanzador.classList.add('vc-movido');
      } else { ['left', 'top', 'right', 'bottom'].forEach((k) => lanzador.style.removeProperty(k)); lanzador.classList.remove('vc-movido'); }
    }
  }
  /** Arrastre genérico con umbral: fn(dx, dy) mientras se mueve; fin(movio) al soltar. */
  function arrastrable(el, { umbral = 0, puede = () => true, inicio, mover, fin }) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !puede(e)) return;
      const x0 = e.clientX, y0 = e.clientY;
      let movio = false;
      const ctx0 = inicio ? inicio(e) : null;
      try { el.setPointerCapture(e.pointerId); } catch { /* nada */ }
      const mv = (ev) => {
        const dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (!movio && Math.hypot(dx, dy) < umbral) return;
        movio = true; mover(dx, dy, ctx0);
      };
      const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); fin && fin(movio, ctx0); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
  }
  function conectarArrastre() {
    const cab = ventana.querySelector('.vc-cab'), asa = ventana.querySelector('.vc-asa');
    arrastrable(cab, {
      umbral: 3,
      puede: (e) => !esMovil() && !e.target.closest('button, a, input, textarea'),
      inicio: () => ventana.getBoundingClientRect(),
      mover: (dx, dy, r) => { ventana.classList.add('vc-moviendo'); fijarVentana(r.left + dx, r.top + dy, r.width, r.height); },
      fin: (movio) => { ventana.classList.remove('vc-moviendo'); if (movio) guardarPosVentana(); },
    });
    cab.addEventListener('dblclick', (e) => {
      if (e.target.closest('button, a, input')) return;
      pos.borrar('ventana'); pos.borrar('lanzador'); aplicarPosiciones();
      estadoTemporal('VIVA volvió a su esquina');
    });
    arrastrable(asa, {
      puede: () => !esMovil(),
      inicio: () => ventana.getBoundingClientRect(),
      mover: (dx, dy, r) => { ventana.classList.add('vc-moviendo'); fijarVentana(r.left, r.top, r.width + dx, r.height + dy); },
      fin: (movio) => { ventana.classList.remove('vc-moviendo'); if (movio) guardarPosVentana(); },
    });
  }

  /* ------------------------------------------------------------------
   *  Arranque: solo el lanzador. Vigilancia ligera del contexto.
   * ------------------------------------------------------------------ */
  let hCtx = 0;
  const refrescarCtx = () => {
    clearTimeout(hCtx);
    hCtx = setTimeout(() => {
      // Con una ventana de módulo abierta el lanzador se encoge a la esquina (ver CSS .vc-sobre-ventana).
      document.body.classList.toggle('vc-sobre-ventana', vista() !== 'ciudadano');
      if (abierto) pintarContexto();
    }, 200);
  };
  function iniciar() {
    crearLanzador();
    // Cambios de vista: clics (modos, botones) y ventanas que se añaden o quitan del <body>.
    document.addEventListener('click', refrescarCtx, true);
    new MutationObserver(refrescarCtx).observe(document.body, { childList: true });
    window.addEventListener('cv360:ia-config', () => { pintarEstado(); if (ventana && hay.IA() && IA.lista()) ventana.querySelector('.vc-tarjeta-clave:not(.vc-ok)')?.remove(); });
    // Esc también cierra VIVA cuando el foco quedó fuera (p. ej. tras arrastrar la cabecera),
    // salvo que haya un diálogo abierto encima (la clave) o el foco esté en otra ventana.
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !abierto || document.querySelector('dialog[open]') || !ventana.getClientRects().length) return;
      const a = document.activeElement;
      if (ventana.contains(a) || !a || a === document.body) { e.preventDefault(); e.stopImmediatePropagation(); cerrar(); }
    }, true);
    let hRes = 0;
    window.addEventListener('resize', () => { clearTimeout(hRes); hRes = setTimeout(aplicarPosiciones, 150); });
    aplicarPosiciones();
    // Si el diálogo de clave se cierra, el estado puede haber cambiado.
    document.getElementById('dlgClave')?.addEventListener('close', () => setTimeout(pintarEstado, 50));
    // Las voces del navegador llegan tarde en Chrome.
    window.speechSynthesis?.addEventListener?.('voiceschanged', () => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  return { abrir, cerrar, alternar, preguntar, vista, _respuestaLocal: respuestaLocal, _pedidoMaterial: pedidoMaterial, _buscarNav: buscarNav, _buscarKB: async (q, n) => { await cargarKB(); return buscarKB(q, n).map((r) => ({ id: r.c.id, modo: r.c.modo, seccion: r.c.seccion, titulo: r.c.titulo, s: +r.s.toFixed(2) })); } };
})();
