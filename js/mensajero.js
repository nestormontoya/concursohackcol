/**
 * ============================================================================
 *  MÓDULO: Mensajero — avisar a la familia por WhatsApp (y SMS) en una emergencia
 * ============================================================================
 *  RESPONSABILIDAD  Una ventana flotante para REDACTAR y ENVIAR el aviso:
 *                     · UN TOQUE: «Estoy bien», «Necesito ayuda», «Voy al punto de
 *                       encuentro» → mensaje con hora y ubicación (si la diste) al
 *                       contacto ⭐ favorito, o al selector de chats de WhatsApp;
 *                     · TARJETA-IMAGEN (canvas 1080×1350) con estado, hora y mini
 *                       mapa de barrios dibujado aquí; se comparte con Web Share
 *                       (imagen + texto) o se descarga/copia como respaldo;
 *                     · destinatarios: la familia de «Mi perfil», favorito ⭐,
 *                       importar de la libreta (Contact Picker, Chrome Android) y
 *                       ENVÍO A VARIOS en cola («Siguiente: …», uno por uno);
 *                     · plantillas por SITUACIÓN (sismo, inundación…) y AUDIENCIA
 *                       (familia, acudientes, vecinos), mis plantillas guardadas y
 *                       «Redactar con VIVA IA» (sin enviar la ubicación a la IA);
 *                     · ubicación: dirección aproximada, barrio, comuna, enlaces de
 *                       Google Maps y OpenStreetMap; seguimiento EN VIVO;
 *                     · vista previa como un chat de WhatsApp (formato renderizado),
 *                       contador de caracteres y partes de SMS;
 *                     · respaldos: SMS, Telegram, copiar, compartir en un grupo,
 *                       aviso sin conexión y llamar al 123.
 *  INVESTIGACIÓN    wa.me/<número sin +>?text=… (faq.whatsapp.com/5913398998672934);
 *                   formato *negrita* _cursiva_ ~tachado~ ```mono``` `código` > cita
 *                   - viñetas 1. listas (faq.whatsapp.com/539178204879377);
 *                   navigator.share({files}) con canShare (MDN, web.dev); sms: RFC 5724;
 *                   t.me/share/url (core.telegram.org/widgets/share). Sin servidor NO
 *                   se puede: enviar sin que la persona toque «Enviar», enviar a un
 *                   grupo de forma automática ni iniciar la ubicación en tiempo real.
 *  PRIVACIDAD       La dirección se calcula EN EL NAVEGADOR (Direcciones.nombrar,
 *                   callejero de OSM). La ubicación solo sale del teléfono dentro
 *                   del mensaje que la persona decide enviar. Nada se envía solo:
 *                   WhatsApp y SMS se abren con el texto listo y la persona pulsa
 *                   «Enviar». Historial, favorito y plantillas: solo en localStorage.
 *  DEPENDE DE       Perfil (contactos y nombre), Direcciones, Datos (barrios y
 *                   comunas), Geo, Mapa (marcador en vivo), Evacuacion
 *                   (contextoMensaje), IA (redactar, opcional), App (toast).
 *  API              Mensajero.abrir({ plantillas?: ['bien', …], simulacro?: bool })
 *                   Mensajero.cerrar(), Mensajero.conectar()
 *                   Mensajero.avisoRapido('bien' | 'ayuda' | 'encuentro')
 *                   Mensajero._puras (componer, formatoWhatsApp, enlaces, mapaURL,
 *                   osmURL, normalizarCO, smsPartes) — Node
 * ============================================================================
 */
const Mensajero = (() => {
  const $ = (id) => document.getElementById(id);
  const LS = 'cv360.mensajero';        // preferencias, historial y posición de la ventana
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hora = (d = new Date()) => d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  const min = (s) => Math.max(1, Math.round(s / 60));
  const toast = (m) => (typeof App !== 'undefined' ? App.toast(m) : console.log(m));

  /* ---------- Mensajes rápidos (se pueden combinar; salen en este orden) ---------- */
  // Cada uno recibe el contexto c = { ruta?, nombreDestino?, … } y devuelve su línea.
  const PLANTILLAS = [
    { id: 'bien', icono: '✅', etq: 'Estoy bien', texto: () => '✅ *Estoy bien.* No te preocupes.' },
    { id: 'aqui', icono: '📍', etq: 'Me encuentro en…', ubicacion: true, texto: () => '🙋 *Te comparto dónde estoy* 👇' },
    { id: 'camino', icono: '🏃', etq: 'Voy en camino', texto: (c) => c.ruta
      ? `🏃 *Voy en camino a ${c.ruta.destino.nombre}.* Llego en unos *${min(c.ruta.p50)} min* (entre ${min(c.ruta.p10)} y ${min(c.ruta.p90)}).`
      : '🏃 *Voy en camino.* Te aviso cuando llegue.' },
    { id: 'llegue', icono: '🏁', etq: 'Ya llegué', texto: (c) => `🏁 *Ya llegué${c.ruta ? ` a ${c.ruta.destino.nombre}` : ''}.* Estoy a salvo.` },
    { id: 'evacuando', icono: '🚨', etq: 'Mi ruta de evacuación', soloRuta: true, texto: (c) => c.ruta?.resumen || '' },
    { id: 'encuentro', icono: '🤝', etq: 'Punto de encuentro', texto: (c) => `🤝 *Nos vemos en el punto de encuentro${c.ruta ? `: ${c.ruta.destino.nombre}` : ' que acordamos'}.*` },
    { id: 'ninos', icono: '🏫', etq: 'Voy por los niños', texto: () => '🏫 *Voy a recoger a los niños.* Si llegas primero, espérame con ellos en el punto de encuentro del colegio.' },
    { id: 'ayuda', icono: '🆘', etq: 'Necesito ayuda', ubicacion: true, urgente: true, texto: () => '🆘 *NECESITO AYUDA.* Ven o envía ayuda a mi ubicación. Si no te respondo, llama al *123*.' },
    { id: 'bateria', icono: '🪫', etq: 'Poca batería', texto: (c) => `🪫 *Me queda poca batería.* Si no contesto, estoy bien${c.ruta ? ` y voy a ${c.ruta.destino.nombre}` : ''}.` },
    { id: 'escribe', icono: '📵', etq: 'Escríbeme, no llames', texto: () => '📵 *Escríbeme, no me llames:* después de un sismo las líneas se congestionan y los mensajes sí llegan.' },
  ];

  /** Situación: encabezado del mensaje y un consejo corto de autoprotección. */
  const SITUACIONES = [
    { id: '', icono: '💬', etq: 'General' },
    { id: 'sismo', icono: '🌎', etq: 'Sismo', titulo: 'Sismo en Cartago', consejo: 'Agáchate, cúbrete y sujétate. Espera réplicas lejos de fachadas, vidrios y cables.' },
    { id: 'inundacion', icono: '🌊', etq: 'Inundación', titulo: 'Inundación / creciente', consejo: 'No cruces calles ni puentes con agua corriendo: 30 cm de agua arrastran un carro.' },
    { id: 'deslizamiento', icono: '⛰️', etq: 'Deslizamiento', titulo: 'Deslizamiento de tierra', consejo: 'Aléjate de laderas y del cauce; no regreses hasta que lo autoricen.' },
    { id: 'vendaval', icono: '🌪️', etq: 'Vendaval', titulo: 'Vendaval', consejo: 'Resguárdate bajo techo firme, lejos de árboles, postes y tejas sueltas.' },
    { id: 'colegio', icono: '🏫', etq: 'Evacuación del colegio', titulo: 'Evacuación del colegio', consejo: 'Los estudiantes están con sus docentes en el punto de encuentro.' },
    { id: 'simulacro', icono: '🎓', etq: 'Simulacro', titulo: 'Simulacro', consejo: 'Es un ejercicio: practica la ruta y el punto de encuentro.', simulacro: true },
  ];
  /** Audiencia: saludo y cierre según a quién se escribe. */
  const AUDIENCIAS = [
    { id: 'familia', icono: '👪', etq: 'Familia' },
    { id: 'acudientes', icono: '🧑‍🏫', etq: 'Docente → acudientes', saludo: 'Estimadas familias y acudientes:', cierre: 'Por favor *no llamen al colegio* para no congestionar las líneas: les informaremos por este medio.' },
    { id: 'vecinos', icono: '🏘️', etq: 'Ciudadano → vecinos', saludo: 'Vecinos 👋', cierre: 'Revisemos a adultos mayores, niños y personas con discapacidad de la cuadra.' },
  ];
  /** Los tres botones de un toque. */
  const TOQUES = {
    bien: { plantillas: ['bien'], etq: 'Estoy bien', color: '#22c55e', estado: 'ESTOY BIEN' },
    ayuda: { plantillas: ['ayuda'], etq: 'Necesito ayuda', color: '#ef4444', estado: 'NECESITO AYUDA' },
    encuentro: { plantillas: ['camino', 'encuentro'], etq: 'Voy al punto de encuentro', color: '#fbbf24', estado: 'VOY AL PUNTO DE ENCUENTRO' },
  };

  /* ---------- Estado ---------- */
  const pref = (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } })();
  const guardar = () => { try { localStorage.setItem(LS, JSON.stringify(pref)); } catch { /* sin espacio */ } };
  pref.incluir = { ubicacion: true, hora: true, bateria: false, firma: true, osm: true, consejo: true, ...(pref.incluir || {}) };
  pref.historial = pref.historial || [];
  pref.recordarMin = pref.recordarMin || 10;
  pref.mias = pref.mias || [];          // plantillas propias [{ nombre, texto }]
  if (pref.previa == null) pref.previa = true;

  const est = {
    plantillas: new Set(['bien']),
    para: new Set(),            // teléfonos 57XXXXXXXXXX; '' = elegir en WhatsApp
    simulacro: true,
    situacion: '', audiencia: 'familia',
    editado: false,             // la persona escribió a mano: no se sobrescribe
    pos: null,                  // { p:[lon,lat], precision, t, dir, barrio, comuna }
    vivo: null,                 // { watch, ultimoEnvio, timer, wake }
    bateria: null,
    enviados: new Set(),        // destinatarios que ya abrieron ESTA versión del mensaje
    cola: null,                 // { tels:[…], i } envío a varios, uno por uno
    tarjeta: null,              // { blob, file, url, tipo } última tarjeta generada
    ultimoToque: 'bien',
    marcador: null,
  };

  /* ---------- Funciones puras (probadas en Node) ---------- */
  /**
   * Convierte el formato de WhatsApp a HTML seguro para la vista previa:
   * *negrita* _cursiva_ ~tachado~ ```monoespaciado``` `código` > cita, - viñetas, 1. listas.
   */
  function formatoWhatsApp(t) {
    const mono = [];
    let h = esc(t).replace(/```([\s\S]+?)```/g, (_, m) => `\u0001${mono.push(m) - 1}\u0001`);
    const borde = '(?=[\\s).,:;!?¡¿"]|$)';
    const marca = (s, c, tag) => s.replace(new RegExp(`(^|[\\s(¡¿"])\\${c}(?!\\s)([^${c}\\n]*[^${c}\\s])\\${c}${borde}`, 'gm'), `$1<${tag}>$2</${tag}>`);
    h = h.replace(/(https?:\/\/[^\s<]+)/g, (u) => `\u0002${u}\u0002`);
    h = h.split('\n').map((l) => {
      let pre = '', post = '';
      if (/^&gt; /.test(l)) { pre = '<span class="wa-cita">'; post = '</span>'; l = l.slice(5); }
      else if (/^[-*] /.test(l)) { pre = '<span class="wa-li">•&nbsp;'; post = '</span>'; l = l.slice(2); }
      else if (/^\d{1,2}\. /.test(l)) { const n = l.match(/^\d+/)[0]; pre = `<span class="wa-li">${n}.&nbsp;`; post = '</span>'; l = l.slice(n.length + 2); }
      l = marca(marca(marca(l, '*', 'b'), '_', 'i'), '~', 's');
      l = l.replace(/`([^`\n]+)`/g, '<code>$1</code>');
      return pre + l + post;
    }).join('\n');
    return h
      .replace(/\u0002([^\u0002]+)\u0002/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
      .replace(/\u0001(\d+)\u0001/g, (_, i) => `<code class="wa-mono">${mono[+i]}</code>`)
      .replace(/\n/g, '<br>');
  }
  const mapaURL = ([lon, lat]) => `https://maps.google.com/?q=${lat.toFixed(6)},${lon.toFixed(6)}`;
  const osmURL = ([lon, lat]) => `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lon.toFixed(6)}#map=18/${lat.toFixed(5)}/${lon.toFixed(5)}`;
  const esIOS = () => typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent || '');
  const enlaces = {
    // Formato oficial: número internacional completo, sin «+», ceros ni guiones; sin número = elegir chat.
    whatsapp: (tel, texto) => `https://wa.me/${tel || ''}?text=${encodeURIComponent(texto)}`,
    // RFC 5724: sms:+57…?body=… (Android). En iOS se usa «?&body=», que acepta también Android.
    sms: (tels, texto, ios = esIOS()) => `sms:${tels.map((t) => `+${t}`).join(',')}${ios ? '?&' : '?'}body=${encodeURIComponent(texto)}`,
    // Telegram exige «url»; el texto va como comentario.
    telegram: (url, texto) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(texto)}`,
  };
  /** Celular colombiano → «57XXXXXXXXXX» o null. Acepta 300 000 0000, +57 300…, 0057 300…, 57300… */
  function normalizarCO(t) {
    let d = String(t ?? '').replace(/\D/g, '');
    if (d.startsWith('0057')) d = d.slice(2);
    if (/^3\d{9}$/.test(d)) return `57${d}`;
    if (/^573\d{9}$/.test(d)) return d;
    return null;
  }
  /** Cuántos SMS ocupa un texto: GSM-7 (160/153) o UCS-2 si lleva emojis o tildes (70/67). */
  function smsPartes(t) {
    const gsm = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/.test(t);
    const n = t.length;  // longitud UTF-16 = unidades UCS-2 (un emoji cuenta 2)
    if (!n) return { partes: 0, gsm };
    return { partes: gsm ? (n <= 160 ? 1 : Math.ceil(n / 153)) : (n <= 70 ? 1 : Math.ceil(n / 67)), gsm };
  }
  /**
   * Arma el mensaje completo.
   * @param {object} o { plantillas:[ids], incluir:{ubicacion,hora,bateria,firma,osm,consejo}, simulacro,
   *                     situacion?, audiencia?, pos, ruta, nombre, bateria, ahora }
   */
  function componer(o) {
    const c = { ruta: o.ruta };
    const inc = o.incluir || {};
    const elegidas = PLANTILLAS.filter((p) => o.plantillas.includes(p.id) && (!p.soloRuta || o.ruta));
    const pide = elegidas.some((p) => p.ubicacion);
    const conUbicacion = inc.ubicacion || pide;
    const sit = SITUACIONES.find((s) => s.id && s.id === o.situacion);
    const aud = AUDIENCIAS.find((a) => a.id === o.audiencia);
    const L = [];
    if (o.simulacro) L.push('🎓 *SIMULACRO* · Cartago Viva 360 IA');
    if (elegidas.some((p) => p.urgente)) L.push('‼️ *URGENTE*');
    if (sit && !sit.simulacro) L.push(`${sit.icono} *${sit.titulo}*`);
    if (aud?.saludo) L.push(aud.saludo);
    elegidas.forEach((p) => { const t = p.texto(c); if (t) L.push(t); });
    if (sit?.consejo && inc.consejo !== false) L.push(`💡 _${sit.consejo}_`);
    if (conUbicacion && o.pos) {
      const d = o.pos;
      L.push('');
      L.push(`📍 *Estoy en:* ${d.dir || 'ubicación sin nombre de vía'}${d.barrio ? `, barrio ${d.barrio}` : ''}${d.comuna ? ` (${d.comuna})` : ''}${d.rural ? ` · ${d.rural}` : ''}`);
      L.push(`🗺️ ${mapaURL(d.p)}`);
      if (inc.osm) L.push(`🧭 OSM: ${osmURL(d.p)}`);
      L.push(`🎯 Precisión ± ${Math.round(d.precision || 0)} m · ${hora(new Date(d.t))}${d.vivo ? ' · 📡 actualizo en vivo' : ''}`);
    } else if (pide) {
      L.push('', '📍 (Ubicación aún no disponible)');
    }
    if (aud?.cierre) L.push('', aud.cierre);
    const pie = [];
    if (inc.hora && !(conUbicacion && o.pos)) pie.push(`🕒 ${hora(o.ahora || new Date())}`);
    if (inc.bateria && o.bateria != null) pie.push(`🔋 ${o.bateria} %`);
    if (pie.length) L.push('', pie.join(' · '));
    if (inc.firma && o.nombre) L.push(`— ${o.nombre}`);
    if (o.simulacro) L.push('_Simulacro educativo, no es una alerta oficial. Emergencias: 123._');
    return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ---------- Contexto de la app ---------- */
  const rutaActual = () => (typeof Evacuacion !== 'undefined' && Evacuacion.contextoMensaje ? Evacuacion.contextoMensaje() : null);
  const contactos = () => (typeof Perfil !== 'undefined' ? Perfil.contactos() : []);
  const miNombre = () => (typeof Perfil !== 'undefined' ? Perfil.datos().nombre : '') || '';
  const titulo = (t) => String(t || '').toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());
  const favorito = () => contactos().find((c) => c.tel === pref.favorito) || null;
  const nombreDe = (tel) => contactos().find((c) => c.tel === tel)?.nombre || (tel ? `+${tel}` : 'un chat o grupo');
  const datosBase = (plantillas) => ({
    plantillas, incluir: pref.incluir, simulacro: est.simulacro, situacion: est.situacion, audiencia: est.audiencia,
    pos: est.pos, ruta: rutaActual(), nombre: miNombre(), bateria: est.bateria,
  });

  /** Dirección local + barrio + comuna (sin servicios externos). */
  async function describir(p) {
    const E = Datos.estado;
    let dir = null;
    try { dir = await Direcciones.nombrar(p); } catch { /* sin callejero */ }
    const barrio = E.barrios?.features.find((f) => Geo.dentroDe(p, f.geometry))?.properties;
    const comuna = E.comunas?.features.find((f) => Geo.dentroDe(p, f.geometry))?.properties.nombre || barrio?.comuna || null;
    let rural = null;
    if (!comuna) {
      const c = (E.corregimientos?.features || []).map((f) => ({ f, d: Geo.distanciaKm(p, f.geometry.coordinates) })).sort((a, b) => a.d - b.d)[0];
      if (c && c.d < 3) rural = `cerca de ${c.f.properties.nombre}`;
    }
    const aprox = dir ? `${dir.texto}${dir.precision === 'placa' ? ' (aprox.)' : ''}${dir.distVia > 40 ? ` · a ${dir.distVia} m de la vía` : ''}` : null;
    // Los nombres de la capa ya traen «Barrio …»: se quita para no escribir «barrio Barrio».
    const nombreBarrio = barrio ? titulo(barrio.nombre).replace(/^barrio\s+/i, '') : null;
    return { dir: aprox, barrio: nombreBarrio, comuna, rural };
  }

  /* ---------- Ubicación ---------- */
  const OPC_GPS = { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 };
  async function alRecibirPosicion(pos, vivo) {
    const p = [pos.coords.longitude, pos.coords.latitude];
    const antes = est.pos;
    // En vivo: no recalcular la dirección si me moví menos de 15 m.
    const movido = !antes || Geo.distanciaKm(antes.p, p) * 1000 > 15;
    const info = movido ? await describir(p) : { dir: antes.dir, barrio: antes.barrio, comuna: antes.comuna, rural: antes.rural };
    est.pos = { p, precision: pos.coords.accuracy, t: pos.timestamp || Date.now(), vivo, ...info };
    est.tarjeta = null;
    pintarMarcador();
    pintarUbicacion();
    pintarHero();
    rehacer();
  }
  function errorGPS(e) {
    const txt = e.code === 1 ? 'Permiso de ubicación negado: actívalo en el candado de la barra de direcciones.'
      : e.code === 3 ? 'El GPS tardó demasiado. Sal a un lugar abierto y vuelve a intentar.'
        : 'No se pudo obtener la ubicación.';
    $('msjUbicacion').innerHTML = `<span class="msj-error">⚠️ ${txt}</span>`;
  }
  function pedirUbicacion() {
    if (!navigator.geolocation) { errorGPS({ code: 2 }); return; }
    $('msjUbicacion').innerHTML = '⏳ Buscando tu ubicación…';
    navigator.geolocation.getCurrentPosition((p) => alRecibirPosicion(p, !!est.vivo), errorGPS, OPC_GPS);
  }
  /** Si la evacuación ya tiene mi GPS reciente, se usa como punto de partida. */
  async function ubicacionInicial() {
    if (est.pos) return;
    const r = rutaActual();
    if (r?.gps) {
      est.pos = { p: r.origen.punto, precision: r.gps.precision, t: r.gps.t || Date.now(), vivo: false, ...(await describir(r.origen.punto)) };
      pintarUbicacion(); pintarHero(); rehacer();
    }
  }

  async function activarVivo(on) {
    if (on && !est.vivo) {
      if (!navigator.geolocation) { errorGPS({ code: 2 }); return; }
      est.vivo = { watch: navigator.geolocation.watchPosition((p) => alRecibirPosicion(p, true), errorGPS, OPC_GPS), ultimoEnvio: Date.now(), avisado: false };
      // Mantener la pantalla encendida mientras se comparte (si el navegador lo permite).
      try { est.vivo.wake = await navigator.wakeLock?.request('screen'); } catch { /* no disponible */ }
      est.vivo.timer = setInterval(revisarRecordatorio, 15000);
      toast('📡 Seguimiento en vivo activado: el mensaje se actualiza mientras te mueves.');
    } else if (!on && est.vivo) {
      navigator.geolocation.clearWatch(est.vivo.watch);
      clearInterval(est.vivo.timer);
      est.vivo.wake?.release?.();
      est.vivo = null;
      if (est.pos) est.pos.vivo = false;
      toast('📡 Seguimiento en vivo detenido.');
    }
    $('msjVivo').checked = !!est.vivo;
    $('msjVentana')?.classList.toggle('en-vivo', !!est.vivo);
    pintarUbicacion(); rehacer();
  }
  /** Cada N minutos, recordar enviar la ubicación nueva (WhatsApp no permite enviarla sola). */
  function revisarRecordatorio() {
    if (!est.vivo) return;
    const pasado = (Date.now() - est.vivo.ultimoEnvio) / 60000;
    pintarUbicacion();
    if (pasado >= pref.recordarMin && !est.vivo.avisado) {
      est.vivo.avisado = true;
      toast(`⏰ Han pasado ${Math.round(pasado)} min: envía tu ubicación actualizada.`);
      navigator.vibrate?.([200, 100, 200]);
      $('msjVentana')?.classList.add('recordar');
      if ($('msjVentana')?.hidden) $('msjPildora')?.classList.add('recordar');
    }
  }

  function pintarMarcador() {
    if (typeof Mapa === 'undefined' || !Mapa.map || !est.pos) return;
    if (!est.marcador) {
      const el = document.createElement('div');
      el.className = 'punto-yo msj-yo'; el.title = 'Tu ubicación (Mensajero)';
      est.marcador = new maplibregl.Marker({ element: el }).setLngLat(est.pos.p).addTo(Mapa.map);
    } else est.marcador.setLngLat(est.pos.p);
  }

  /* ---------- Batería (Chrome/Android) ---------- */
  async function leerBateria() {
    try {
      const b = await navigator.getBattery?.();
      if (!b) return;
      const act = () => { est.bateria = Math.round(b.level * 100); if (pref.incluir.bateria) rehacer(); };
      act(); b.addEventListener('levelchange', act);
    } catch { /* no disponible */ }
  }

  /* ---------- Tarjeta-imagen (canvas 1080×1350, solo cuando se pide) ---------- */
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
  /** Ícono vectorial del estado (no depende de la fuente de emojis). */
  function iconoEstado(g, tipo, cx, cy, r) {
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = r * 0.16;
    if (tipo === 'bien') { g.beginPath(); g.moveTo(cx - r * 0.45, cy + r * 0.02); g.lineTo(cx - r * 0.1, cy + r * 0.36); g.lineTo(cx + r * 0.5, cy - r * 0.34); g.stroke(); }
    else if (tipo === 'ayuda') { g.font = `900 ${r * 0.62}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SOS', cx, cy + r * 0.04); }
    else { // pin del punto de encuentro con dos personas
      g.beginPath(); g.arc(cx, cy - r * 0.18, r * 0.32, Math.PI, 0); g.lineTo(cx, cy + r * 0.5); g.closePath(); g.fill();
      g.fillStyle = TOQUES.encuentro.color; g.beginPath(); g.arc(cx, cy - r * 0.2, r * 0.13, 0, 7); g.fill();
    }
    g.restore();
  }
  /** Mini mapa: polígonos de barrios alrededor del punto (capa local), barrio actual resaltado. */
  function miniMapa(g, x, y, w, h, pos) {
    g.save(); rr(g, x, y, w, h, 28); g.clip();
    const fondo = g.createLinearGradient(x, y, x + w, y + h); fondo.addColorStop(0, '#0f2536'); fondo.addColorStop(1, '#0a1a27');
    g.fillStyle = fondo; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(45,212,191,0.07)'; g.lineWidth = 1;
    for (let i = 0; i < w; i += 36) { g.beginPath(); g.moveTo(x + i, y); g.lineTo(x + i, y + h); g.stroke(); }
    for (let j = 0; j < h; j += 36) { g.beginPath(); g.moveTo(x, y + j); g.lineTo(x + w, y + j); g.stroke(); }
    const [lon0, lat0] = pos.p, kx = Math.cos(lat0 * Math.PI / 180);
    const escala = w / (0.012 * kx);  // ≈ 1,3 km de ancho
    const P = ([lo, la]) => [x + w / 2 + (lo - lon0) * kx * escala, y + h / 2 - (la - lat0) * escala];
    const feats = (typeof Datos !== 'undefined' && Datos.estado?.barrios?.features) || [];
    const anillos = (geo) => (geo.type === 'Polygon' ? [geo.coordinates[0]] : geo.type === 'MultiPolygon' ? geo.coordinates.map((p) => p[0]) : []);
    let dibujados = 0;
    feats.forEach((f) => {
      const dentro = typeof Geo !== 'undefined' && Geo.dentroDe(pos.p, f.geometry);
      anillos(f.geometry).forEach((a) => {
        const pts = a.map(P);
        if (!pts.some(([px, py]) => px > x - 50 && px < x + w + 50 && py > y - 50 && py < y + h + 50)) return;
        g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath();
        g.fillStyle = dentro ? 'rgba(45,212,191,0.22)' : 'rgba(148,163,184,0.06)'; g.fill();
        g.strokeStyle = dentro ? 'rgba(45,212,191,0.9)' : 'rgba(148,163,184,0.35)'; g.lineWidth = dentro ? 4 : 1.5; g.stroke();
        dibujados++;
      });
    });
    const [cx, cy] = P(pos.p);
    // Círculo de precisión (con un mínimo visible) y pulso.
    const rPrec = Math.max(14, (pos.precision || 0) / 111320 * escala);
    g.fillStyle = 'rgba(251,191,36,0.16)'; g.beginPath(); g.arc(cx, cy, rPrec, 0, 7); g.fill();
    [52, 34].forEach((rad, i) => { g.strokeStyle = `rgba(251,191,36,${0.35 + i * 0.25})`; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.stroke(); });
    g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(cx, cy - 34, 26, Math.PI * 0.85, Math.PI * 0.15); g.lineTo(cx, cy); g.closePath(); g.fill();
    g.fillStyle = '#0b1620'; g.beginPath(); g.arc(cx, cy - 36, 10, 0, 7); g.fill();
    // Rosa de los vientos y escala aproximada.
    g.fillStyle = 'rgba(226,232,240,0.85)'; g.font = '700 26px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('N ↑', x + w - 46, y + 44);
    const m200 = 200 / 111320 * escala;
    g.strokeStyle = 'rgba(226,232,240,0.8)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + 30, y + h - 30); g.lineTo(x + 30 + m200, y + h - 30); g.stroke();
    g.font = '500 22px Inter, system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('200 m', x + 30, y + h - 42);
    if (!dibujados) { g.fillStyle = 'rgba(148,163,184,0.8)'; g.textAlign = 'right'; g.fillText('fuera de los barrios de la cabecera', x + w - 24, y + h - 30); }
    g.restore();
    g.strokeStyle = 'rgba(45,212,191,0.45)'; g.lineWidth = 2; rr(g, x, y, w, h, 28); g.stroke();
  }
  function lineas(g, texto, maxW) {
    const pal = String(texto).split(/\s+/), out = []; let l = '';
    pal.forEach((p) => { const t = l ? `${l} ${p}` : p; if (g.measureText(t).width > maxW && l) { out.push(l); l = p; } else l = t; });
    if (l) out.push(l); return out;
  }
  /** Dibuja la tarjeta y devuelve el canvas. d = { tipo, simulacro, situacion, pos, nombre, ahora } */
  function dibujarTarjeta(d) {
    const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), T = TOQUES[d.tipo] || TOQUES.bien, F = 'Inter, system-ui, -apple-system, Segoe UI, sans-serif';
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b1620'); bg.addColorStop(0.55, '#0e2233'); bg.addColorStop(1, '#081019');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const brillo = (x, y, r, c) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, c); rg.addColorStop(1, 'transparent'); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
    brillo(900, 120, 420, 'rgba(45,212,191,0.18)'); brillo(120, 560, 380, `${T.color}2e`); brillo(980, 1250, 360, 'rgba(167,139,250,0.14)');
    // Logo: círculo aguamarina con onda sísmica y montaña.
    const lg = g.createLinearGradient(60, 60, 150, 150); lg.addColorStop(0, '#2dd4bf'); lg.addColorStop(1, '#a78bfa');
    g.fillStyle = lg; g.beginPath(); g.arc(110, 110, 48, 0, 7); g.fill();
    g.strokeStyle = '#0b1620'; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath();
    [[72, 118], [90, 118], [100, 92], [112, 138], [124, 104], [134, 118], [148, 118]].forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#f1f5f9'; g.font = `800 44px ${F}`; g.fillText('Cartago Viva 360', 180, 106);
    g.fillStyle = '#2dd4bf'; g.font = `800 44px ${F}`; g.fillText('IA', 180 + g.measureText('Cartago Viva 360 ').width, 106);
    g.fillStyle = '#94a3b8'; g.font = `600 26px ${F}`; g.fillText('AVISO A MI FAMILIA · MENSAJERO DE EMERGENCIA', 182, 146);
    let y0 = 200;
    if (d.simulacro) {
      g.fillStyle = 'rgba(251,191,36,0.16)'; rr(g, 60, y0, W - 120, 64, 32); g.fill(); g.strokeStyle = 'rgba(251,191,36,0.7)'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#fde68a'; g.font = `800 28px ${F}`; g.textAlign = 'center'; g.fillText('SIMULACRO · EJERCICIO EDUCATIVO, NO ES UNA ALERTA OFICIAL', W / 2, y0 + 42);
      y0 += 90;
    } else y0 += 20;
    // Estado grande.
    const cx = 200, cy = y0 + 150;
    brillo(cx, cy, 190, `${T.color}55`);
    g.fillStyle = T.color; g.beginPath(); g.arc(cx, cy, 116, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 134, 0, 7); g.stroke();
    iconoEstado(g, d.tipo, cx, cy, 116);
    g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `900 72px ${F}`;
    const est1 = lineas(g, T.estado, W - 380 - 60);
    est1.slice(0, 3).forEach((l, i) => g.fillText(l, 370, cy - (est1.length - 1) * 40 + i * 80 + 24));
    const sit = SITUACIONES.find((s) => s.id && s.id === d.situacion);
    const ahora = d.ahora || new Date();
    g.fillStyle = '#cbd5e1'; g.font = `600 34px ${F}`;
    const sub = `${sit ? `${sit.titulo} · ` : ''}${hora(ahora)} · ${ahora.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}`;
    const subL = lineas(g, sub, W - 120).slice(0, 2);
    subL.forEach((l, i) => g.fillText(l, 60, cy + 210 + i * 44));
    let yF = cy + 210 + subL.length * 44;
    if (d.nombre) { g.fillStyle = '#fde68a'; g.font = `italic 600 32px ${F}`; g.fillText(`— ${d.nombre}`.slice(0, 44), 60, yF + 4); yF += 48; }
    // Mapa o recuadro sin ubicación: ocupa lo que queda sobre las dos líneas de dirección y el pie.
    const my = yF + 10, mh = Math.max(300, H - 92 - 130 - my);
    if (d.pos) {
      miniMapa(g, 60, my, W - 120, mh, d.pos);
      const p = d.pos;
      g.fillStyle = '#f1f5f9'; g.font = `800 36px ${F}`; g.textAlign = 'left';
      const lugar = [p.barrio && `Barrio ${p.barrio}`, p.comuna].filter(Boolean).join(' · ') || p.rural || 'Ubicación compartida';
      lineas(g, lugar, W - 120).slice(0, 1).forEach((l) => g.fillText(l, 60, my + mh + 52));
      g.fillStyle = '#94a3b8'; g.font = `500 28px ${F}`;
      g.fillText(`${p.dir ? `${p.dir.slice(0, 40)} · ` : ''}lat ${p.p[1].toFixed(5)}, lon ${p.p[0].toFixed(5)} · ± ${Math.round(p.precision || 0)} m`.slice(0, 72), 60, my + mh + 96);
    } else {
      g.fillStyle = 'rgba(148,163,184,0.08)'; rr(g, 60, my, W - 120, 260, 28); g.fill();
      g.strokeStyle = 'rgba(148,163,184,0.35)'; g.setLineDash([12, 10]); g.lineWidth = 2; g.stroke(); g.setLineDash([]);
      g.fillStyle = '#cbd5e1'; g.font = `700 36px ${F}`; g.textAlign = 'center'; g.fillText('Ubicación no incluida', W / 2, my + 120);
      g.fillStyle = '#94a3b8'; g.font = `500 28px ${F}`; g.fillText('La persona decide si la comparte en el mensaje.', W / 2, my + 168);
    }
    // Pie.
    g.fillStyle = 'rgba(2,6,12,0.6)'; g.fillRect(0, H - 92, W, 92);
    g.fillStyle = '#2dd4bf'; g.fillRect(0, H - 92, W, 4);
    g.fillStyle = '#cbd5e1'; g.font = `600 28px ${F}`; g.textAlign = 'center';
    g.fillText('Cartago Viva 360 IA · material educativo · emergencias 123', W / 2, H - 36);
    return cv;
  }
  async function generarTarjeta(tipo) {
    const cv = dibujarTarjeta({ tipo, simulacro: est.simulacro, situacion: est.situacion, pos: est.pos, nombre: pref.incluir.firma ? miNombre() : '' });
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    if (est.tarjeta?.url) URL.revokeObjectURL(est.tarjeta.url);
    const file = typeof File !== 'undefined' ? new File([blob], `aviso-cartago-viva-${tipo}.png`, { type: 'image/png' }) : null;
    est.tarjeta = { blob, file, url: URL.createObjectURL(blob), tipo };
    return est.tarjeta;
  }
  async function abrirTarjeta(tipo = est.ultimoToque) {
    const caja = $('msjTarjetaCaja');
    caja.hidden = false;
    $('msjTarjetaImg').removeAttribute('src');
    $('msjTarjetaInfo').textContent = '🎨 Dibujando tu tarjeta…';
    caja.querySelectorAll('[data-ttipo]').forEach((b) => b.classList.toggle('activo', b.dataset.ttipo === tipo));
    const t0 = performance.now();
    const t = await generarTarjeta(tipo);
    $('msjTarjetaImg').src = t.url;
    const puede = !!(navigator.canShare && t.file && navigator.canShare({ files: [t.file] }));
    $('msjTarjetaInfo').innerHTML = puede
      ? `Lista en ${Math.round(performance.now() - t0)} ms. <b>Compartir</b> abre el menú del teléfono: elige WhatsApp y el chat o grupo.`
      : 'Este navegador no comparte imágenes directo: <b>Copiar imagen</b> y pégala en WhatsApp Web/Escritorio (Ctrl+V), o <b>Descargar</b> y adjúntala con 📎.';
    $('msjTarjetaShare').textContent = puede ? '📤 Compartir imagen + texto' : '🟢 Abrir WhatsApp con el texto';
    $('msjTarjetaCopiar').hidden = !(navigator.clipboard?.write && typeof ClipboardItem !== 'undefined');
  }
  async function compartirTarjeta() {
    const t = est.tarjeta; if (!t) return;
    const texto = $('msjTexto').value.trim();
    if (navigator.canShare && t.file && navigator.canShare({ files: [t.file] })) {
      try { await navigator.share({ files: [t.file], text: texto, title: 'Aviso · Cartago Viva 360 IA' }); registrar('Tarjeta compartida', []); volar($('msjTarjetaShare')); }
      catch (e) { if (e.name !== 'AbortError') toast('No se pudo compartir: descarga la imagen.'); }
      return;
    }
    descargarTarjeta();
    abrirWA(pref.favorito && contactos().some((c) => c.tel === pref.favorito) ? pref.favorito : '', texto);
    toast('🖼️ Imagen descargada: en WhatsApp toca 📎 y adjúntala. El texto ya va listo.');
  }
  function descargarTarjeta() {
    const t = est.tarjeta; if (!t) return;
    const a = document.createElement('a'); a.href = t.url; a.download = t.file?.name || 'aviso.png'; document.body.append(a); a.click(); a.remove();
  }
  async function copiarTarjeta() {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': est.tarjeta.blob })]); toast('📋 Imagen copiada: pégala con Ctrl+V en el chat de WhatsApp Web o Escritorio.'); }
    catch { toast('Este navegador no permite copiar imágenes: usa Descargar.'); }
  }

  /* ---------- Ícono genérico de chat (no es el logotipo de WhatsApp) ---------- */
  const ICONO_CHAT = '<svg class="msj-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5z" fill="currentColor"/><circle cx="8" cy="12" r="1.4" fill="#0b3d24"/><circle cx="12" cy="12" r="1.4" fill="#0b3d24"/><circle cx="16" cy="12" r="1.4" fill="#0b3d24"/></svg>';

  /* ---------- Ventana ---------- */
  function crear() {
    if ($('msjVentana')) return;
    const el = document.createElement('section');
    el.id = 'msjVentana'; el.className = 'msj-ventana'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Mensajero de emergencia');
    const conPicker = 'contacts' in navigator && 'ContactsManager' in window;
    el.innerHTML = `
      <header class="msj-barra" title="Arrastra para mover · doble clic para centrar">
        <span class="msj-titulo">${ICONO_CHAT} <b>Avisar a mi familia</b><i class="msj-vivo-pill">📡 EN VIVO</i></span>
        <span class="msj-acc">
          <button data-m="plegar" title="Colapsar / expandir" aria-label="Colapsar">▾</button>
          <button data-m="min" title="Minimizar" aria-label="Minimizar">—</button>
          <button data-m="cerrar" title="Cerrar" aria-label="Cerrar">✕</button>
        </span>
      </header>
      <div class="msj-cuerpo">
        <div class="msj-offline" id="msjOffline" role="status" hidden>📴 <b>Sin conexión.</b> Tu mensaje queda listo: WhatsApp lo guarda y lo envía cuando vuelva la señal (verás 🕓 en el chat). Mientras tanto prueba <b>SMS</b>.</div>
        <section class="msj-hero" aria-label="Avisos de un toque">
          <div class="msj-hero-dest" id="msjHeroDest"></div>
          <div class="msj-toque">
            <button class="t-bien" data-toque="bien"><i>✅</i><b>Estoy bien</b><small>1 toque</small></button>
            <button class="t-ayuda" data-toque="ayuda"><i>🆘</i><b>Necesito ayuda</b><small>con ubicación</small></button>
            <button class="t-enc" data-toque="encuentro"><i>🤝</i><b>Voy al punto de encuentro</b><small>1 toque</small></button>
          </div>
          <div class="msj-hero-extra">
            <button class="btn-fantasma" id="msjHeroGPS">📍 Agregar mi ubicación</button>
            <button class="btn-fantasma msj-btn-tarjeta" id="msjTarjeta">🖼️ Tarjeta-imagen</button>
          </div>
          <div class="msj-tarjeta-caja" id="msjTarjetaCaja" hidden>
            <div class="msj-tarjeta-tipos" role="group" aria-label="Estado de la tarjeta">
              ${Object.entries(TOQUES).map(([k, v]) => `<button data-ttipo="${k}">${v.etq}</button>`).join('')}
            </div>
            <img id="msjTarjetaImg" alt="Tarjeta-imagen del aviso: estado, hora y mini mapa">
            <p class="msj-tarjeta-info" id="msjTarjetaInfo"></p>
            <div class="msj-tarjeta-acc">
              <button class="msj-wa" id="msjTarjetaShare">📤 Compartir imagen + texto</button>
              <button class="btn-fantasma" id="msjTarjetaCopiar">📋 Copiar imagen</button>
              <button class="btn-fantasma" id="msjTarjetaBajar">⬇️ Descargar</button>
              <button class="btn-fantasma" id="msjTarjetaCerrar" aria-label="Cerrar tarjeta">✕</button>
            </div>
          </div>
        </section>

        <section class="msj-bloque">
          <h4><span>1</span> ¿A quién le aviso? <small>⭐ = favorito del toque</small></h4>
          <div class="msj-para" id="msjPara"></div>
          <form class="msj-nuevo" id="msjNuevo" autocomplete="off">
            <input name="nombre" maxlength="30" placeholder="Nombre (p. ej. Mamá)" aria-label="Nombre del contacto">
            <input name="tel" inputmode="tel" maxlength="20" placeholder="Celular: 300 000 0000" aria-label="Celular" required>
            <button class="msj-mas" title="Agregar a mi familia">＋ Agregar</button>
            <small class="msj-tel-ayuda" id="msjTelAyuda" aria-live="polite"></small>
          </form>
          ${conPicker ? '<button class="btn-fantasma msj-libreta" id="msjLibreta">📇 Importar de mis contactos</button>' : ''}
        </section>

        <section class="msj-bloque">
          <h4><span>2</span> ¿Qué quiero decir? <small>combina los que quieras</small></h4>
          <div class="msj-seg" id="msjSituacion" role="group" aria-label="Situación"></div>
          <div class="msj-seg msj-seg-aud" id="msjAudiencia" role="group" aria-label="A quién escribo"></div>
          <div class="msj-rapidos" id="msjRapidos"></div>
          <div class="msj-mias" id="msjMias"></div>
        </section>

        <section class="msj-bloque msj-ubic">
          <h4><span>3</span> Mi ubicación <small>solo si la autorizas</small></h4>
          <div class="msj-ubic-estado" id="msjUbicacion">Toca «📍 Mi ubicación ahora» para agregarla al mensaje.</div>
          <div class="msj-ubic-botones">
            <button class="btn-fantasma" id="msjGPS">📍 Mi ubicación ahora</button>
            <label class="msj-interruptor" title="Actualiza el mensaje mientras te mueves y te recuerda enviarlo">
              <input type="checkbox" id="msjVivo"><span></span> 📡 En tiempo real
            </label>
            <button class="btn-fantasma" id="msjVerMapa" title="Ver mi ubicación en el mapa" aria-label="Ver mi ubicación en el mapa">🗺️</button>
          </div>
          <div class="msj-vivo-cfg" id="msjVivoCfg">
            Recordarme enviar la ubicación cada
            <select id="msjCada" aria-label="Minutos entre recordatorios">${[5, 10, 15, 30].map((m) => `<option value="${m}">${m} min</option>`).join('')}</select>
            <details class="msj-guia"><summary>¿Ubicación que se mueve sola en WhatsApp?</summary>
              <ol><li>Toca <b>Enviar</b> a un contacto de abajo.</li><li>En WhatsApp: 📎 (o ＋) → <b>Ubicación</b>.</li><li><b>Compartir ubicación en tiempo real</b> → elige 15 min, 1 h u 8 h → enviar.</li></ol>
              <small>Esa función solo la puede iniciar la persona dentro de WhatsApp en el teléfono; ninguna página web puede activarla. Esta app, mientras tanto, actualiza tu mensaje y te recuerda enviarlo.</small>
            </details>
          </div>
        </section>

        <section class="msj-bloque">
          <h4><span>4</span> Revisa y edita
            <span class="msj-incluir" id="msjIncluir">
              <label><input type="checkbox" data-inc="hora"> 🕒 Hora</label>
              <label><input type="checkbox" data-inc="bateria"> 🔋 Batería</label>
              <label><input type="checkbox" data-inc="firma"> ✍️ Firma</label>
              <label><input type="checkbox" data-inc="osm"> 🧭 OSM</label>
              <label><input type="checkbox" data-inc="consejo"> 💡 Consejo</label>
              <label class="msj-sim"><input type="checkbox" id="msjSimulacro"> 🎓 Es un simulacro</label>
            </span>
          </h4>
          <div class="msj-editor">
            <div class="msj-formato" role="toolbar" aria-label="Formato de WhatsApp">
              <button data-f="*" title="Negrita"><b>N</b></button><button data-f="_" title="Cursiva"><i>C</i></button><button data-f="~" title="Tachado"><s>T</s></button><button data-f="\`\`\`" title="Monoespaciado"><code>{ }</code></button><button data-f="> " title="Cita">❝</button><button data-f="- " title="Viñeta">•</button>
              <button class="msj-ia" id="msjIA" title="VIVA IA redacta con tus datos (sin tu ubicación)">✨ Redactar con VIVA IA</button>
            </div>
            <textarea id="msjTexto" rows="7" aria-label="Mensaje"></textarea>
            <div class="msj-editor-pie"><span id="msjCuenta"></span>
              <span><button class="enlace" id="msjRehacer" hidden>↺ Rehacer</button>
              <button class="enlace" id="msjGuardarMia">💾 Guardar como mi plantilla</button>
              <button class="enlace" id="msjVerPrevia">👁 Vista previa</button></span></div>
            <div class="msj-previa" id="msjPrevia">
              <div class="msj-chat-cab"><span class="msj-avatar" id="msjPreviaAv">C</span><span><b id="msjPreviaNom">Contacto de ejemplo</b><small>así se verá en WhatsApp</small></span></div>
              <div class="msj-chat-fondo"><div class="msj-burbuja" id="msjBurbuja"></div></div>
            </div>
          </div>
        </section>

        <section class="msj-bloque msj-enviar">
          <h4><span>5</span> Enviar <small>tú tocas «Enviar» en WhatsApp</small></h4>
          <div class="msj-destinos" id="msjDestinos"></div>
          <div class="msj-otros">
            <button class="btn-fantasma" id="msjCompartir" title="Menú del sistema: WhatsApp, un grupo, Telegram, correo…">👥 Compartir en un grupo</button>
            <button class="btn-fantasma" id="msjSMS" title="Mensaje de texto: sirve aunque los datos fallen">💬 SMS</button>
            <button class="btn-fantasma" id="msjTelegram" title="Telegram (respaldo)">✈️ Telegram</button>
            <button class="btn-fantasma" id="msjCopiar">📋 Copiar</button>
            <a class="btn-fantasma msj-123" href="tel:123" title="Línea única de emergencias">📞 123</a>
          </div>
          <small class="msj-priv">🔒 Tu dirección se calcula en este teléfono (callejero de OpenStreetMap) y solo sale dentro del mensaje que <b>tú</b> envías. WhatsApp no permite enviar solo ni a varios a la vez sin un servidor: por eso se abre cada chat con el texto listo.</small>
          <details class="msj-historial" id="msjHistorial"><summary>🕘 Enviados recientemente</summary><div id="msjHistLista"></div></details>
        </section>
      </div>`;
    const pil = document.createElement('button');
    pil.id = 'msjPildora'; pil.className = 'msj-pildora'; pil.hidden = true;
    document.body.append(el, pil);
    hacerMovible(el);
    conectarControles(el, pil);
    const red = () => { const o = $('msjOffline'); if (o) o.hidden = navigator.onLine !== false; };
    addEventListener('online', red); addEventListener('offline', red); red();
  }

  /** Arrastrar por la barra, plegar, minimizar; posición y tamaño recordados. */
  function hacerMovible(el) {
    const barra = el.querySelector('.msj-barra');
    const ubicar = (l, t) => {
      l = Math.min(Math.max(4, l), innerWidth - Math.min(el.offsetWidth, innerWidth) - 4);
      t = Math.min(Math.max(4, t), innerHeight - 48);
      Object.assign(el.style, { left: `${l}px`, top: `${t}px`, right: 'auto', bottom: 'auto' });
    };
    if (pref.caja?.left != null && innerWidth > 700) {
      if (pref.caja.w) el.style.width = `${pref.caja.w}px`;
      if (pref.caja.h) el.style.height = `${pref.caja.h}px`;
      requestAnimationFrame(() => ubicar(pref.caja.left, pref.caja.top));
    }
    let a = null;
    barra.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || innerWidth <= 700) return;
      const r = el.getBoundingClientRect(); a = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      barra.setPointerCapture(e.pointerId); el.classList.add('moviendo');
    });
    barra.addEventListener('pointermove', (e) => { if (a) ubicar(e.clientX - a.dx, e.clientY - a.dy); });
    const soltar = () => { if (!a) return; a = null; el.classList.remove('moviendo'); pref.caja = { ...(pref.caja || {}), left: parseFloat(el.style.left), top: parseFloat(el.style.top) }; guardar(); };
    barra.addEventListener('pointerup', soltar); barra.addEventListener('pointercancel', soltar);
    barra.addEventListener('dblclick', (e) => { if (e.target.closest('button')) return; ['left', 'top', 'right', 'bottom', 'width', 'height'].forEach((k) => { el.style[k] = ''; }); delete pref.caja; guardar(); });
    let t = null;
    new ResizeObserver(() => {
      if (el.hidden || el.classList.contains('plegado') || !(el.style.width || el.style.height)) return;
      clearTimeout(t); t = setTimeout(() => { pref.caja = { ...(pref.caja || {}), w: el.offsetWidth, h: el.offsetHeight }; guardar(); }, 400);
    }).observe(el);
  }

  function conectarControles(el, pil) {
    el.querySelector('[data-m="plegar"]').onclick = () => el.classList.toggle('plegado');
    el.querySelector('[data-m="min"]').onclick = () => { el.hidden = true; pil.hidden = false; pintarPildora(); };
    el.querySelector('[data-m="cerrar"]').onclick = cerrar;
    pil.onclick = () => { pil.hidden = true; pil.classList.remove('recordar'); el.hidden = false; };

    // Un toque
    el.querySelectorAll('[data-toque]').forEach((b) => { b.onclick = () => avisoRapido(b.dataset.toque, { boton: b }); });
    $('msjHeroGPS').onclick = pedirUbicacion;
    $('msjTarjeta').onclick = () => abrirTarjeta(est.ultimoToque);
    el.querySelectorAll('[data-ttipo]').forEach((b) => { b.onclick = () => abrirTarjeta(b.dataset.ttipo); });
    $('msjTarjetaShare').onclick = compartirTarjeta;
    $('msjTarjetaBajar').onclick = descargarTarjeta;
    $('msjTarjetaCopiar').onclick = copiarTarjeta;
    $('msjTarjetaCerrar').onclick = () => { $('msjTarjetaCaja').hidden = true; };

    // Contactos
    const telIn = $('msjNuevo').tel;
    telIn.oninput = () => {
      const v = telIn.value.trim(), n = normalizarCO(v), ay = $('msjTelAyuda');
      if (!v) { ay.textContent = ''; ay.className = 'msj-tel-ayuda'; return; }
      ay.textContent = n ? `✓ Se guardará como +57 ${n.slice(2, 5)} ${n.slice(5, 8)} ${n.slice(8)}` : `Faltan dígitos: un celular de Colombia tiene 10 y empieza por 3 (${v.replace(/\D/g, '').length}/10).`;
      ay.className = `msj-tel-ayuda ${n ? 'ok' : 'mal'}`;
    };
    $('msjNuevo').onsubmit = (e) => {
      e.preventDefault();
      const f = e.target, nombre = f.nombre.value.trim().slice(0, 30) || 'Contacto';
      const tel = normalizarCO(f.tel.value);
      if (!tel || !Perfil.agregarContacto(nombre, tel.slice(2))) { toast('Escribe un celular colombiano de 10 dígitos (empieza por 3).'); f.tel.focus(); return; }
      est.para.add(tel);
      if (!pref.favorito) { pref.favorito = tel; guardar(); }
      f.reset(); $('msjTelAyuda').textContent = ''; pintarPara(); pintarDestinos(); pintarHero();
      toast(`👤 ${nombre} quedó en tu familia (solo en este navegador).`);
    };
    $('msjLibreta')?.addEventListener('click', importarContactos);

    // Situación y audiencia
    const seg = (caja, lista, clave) => {
      $(caja).innerHTML = lista.map((s) => `<button data-v="${s.id}" aria-pressed="${est[clave] === s.id}" class="${est[clave] === s.id ? 'activo' : ''}">${s.icono} ${s.etq}</button>`).join('');
      $(caja).querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => {
        est[clave] = b.dataset.v;
        if (clave === 'situacion') { const s = SITUACIONES.find((x) => x.id === est.situacion); if (s?.simulacro) { est.simulacro = true; $('msjSimulacro').checked = true; } }
        est.editado = false; $('msjRehacer').hidden = true; est.tarjeta = null;
        seg(caja, lista, clave); rehacer();
      }; });
    };
    est.pintarSeg = () => { seg('msjSituacion', SITUACIONES, 'situacion'); seg('msjAudiencia', AUDIENCIAS, 'audiencia'); };

    $('msjGPS').onclick = pedirUbicacion;
    $('msjVivo').onchange = (e) => activarVivo(e.target.checked);
    $('msjCada').value = String(pref.recordarMin);
    $('msjCada').onchange = (e) => { pref.recordarMin = +e.target.value; guardar(); };
    $('msjVerMapa').onclick = () => {
      if (!est.pos) { pedirUbicacion(); return; }
      Mapa.map?.easeTo({ center: est.pos.p, zoom: 17, duration: 900 });
      if (innerWidth <= 700) el.querySelector('[data-m="min"]').click();
    };
    el.querySelectorAll('[data-inc]').forEach((c) => {
      c.checked = !!pref.incluir[c.dataset.inc];
      c.onchange = () => { pref.incluir[c.dataset.inc] = c.checked; guardar(); if (c.dataset.inc === 'bateria' && c.checked) leerBateria(); rehacer(); };
    });
    $('msjSimulacro').onchange = (e) => { est.simulacro = e.target.checked; est.tarjeta = null; rehacer(); };
    const txt = $('msjTexto');
    txt.oninput = () => { est.editado = true; $('msjRehacer').hidden = false; est.enviados.clear(); est.cola = null; actualizarVista(); };
    $('msjRehacer').onclick = () => { est.editado = false; $('msjRehacer').hidden = true; rehacer(); };
    $('msjVerPrevia').onclick = () => { pref.previa = !pref.previa; guardar(); pintarPrevia(); };
    // Barra de formato: envuelve la selección (o la línea) con la marca de WhatsApp.
    el.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => {
      const m = b.dataset.f, s = txt.selectionStart, e = txt.selectionEnd, v = txt.value;
      if (m.endsWith(' ')) { const ini = v.lastIndexOf('\n', s - 1) + 1; txt.setRangeText(m, ini, ini, 'end'); }
      else { const sel = v.slice(s, e) || 'texto'; txt.setRangeText(`${m}${sel.trim()}${m}`, s, e, 'select'); }
      txt.focus(); txt.dispatchEvent(new Event('input'));
    }; });
    $('msjIA').onclick = redactarIA;
    $('msjGuardarMia').onclick = () => {
      const texto = txt.value.trim(); if (!texto) return;
      const nombre = (prompt('Nombre de tu plantilla (p. ej. «Sismo · abuela»):', '') || '').trim().slice(0, 30);
      if (!nombre) return;
      pref.mias = [{ nombre, texto }, ...pref.mias.filter((x) => x.nombre !== nombre)].slice(0, 8); guardar(); pintarMias();
      toast('💾 Plantilla guardada en este navegador.');
    };
    $('msjSMS').onclick = () => {
      const tels = [...est.para].filter(Boolean);
      if (!tels.length) { toast('Elige al menos un contacto con celular para el SMS.'); return; }
      registrar('SMS', tels); location.href = enlaces.sms(tels, txt.value);
    };
    $('msjTelegram').onclick = () => {
      const url = est.pos ? mapaURL(est.pos.p) : 'https://profenestor.com/cartagoviva/';
      window.open(enlaces.telegram(url, txt.value), '_blank', 'noopener'); registrar('Telegram', []);
    };
    $('msjCopiar').onclick = async () => {
      try { await navigator.clipboard.writeText(txt.value); toast('📋 Mensaje copiado: pégalo en cualquier chat.'); } catch { txt.select(); document.execCommand?.('copy'); toast('📋 Mensaje seleccionado: cópialo.'); }
    };
    $('msjCompartir').onclick = async () => {
      if (navigator.share) { try { await navigator.share({ title: 'Aviso', text: txt.value }); registrar('Compartido', []); return; } catch { return; } }
      abrirWA('', txt.value); toast('👥 En WhatsApp elige el grupo y toca Enviar.');
    };
    $('msjHistorial').ontoggle = pintarHistorial;
  }

  /** Contact Picker API (Chrome Android): la persona elige; solo nombre y teléfono. */
  async function importarContactos() {
    try {
      const sel = await navigator.contacts.select(['name', 'tel'], { multiple: true });
      let ok = 0, malos = 0;
      sel.forEach((c) => {
        const tel = (c.tel || []).map(normalizarCO).find(Boolean);
        if (tel && Perfil.agregarContacto((c.name?.[0] || 'Contacto').slice(0, 30), tel.slice(2))) { ok++; est.para.add(tel); } else malos++;
      });
      pintarPara(); pintarDestinos(); pintarHero();
      toast(`📇 ${ok} contacto(s) agregados${malos ? ` · ${malos} sin celular colombiano válido` : ''}.`);
    } catch { /* la persona canceló */ }
  }

  /** VIVA IA redacta con situación, audiencia y mensajes elegidos; la ubicación se agrega aquí, no va a la IA. */
  async function redactarIA() {
    const b = $('msjIA');
    if (typeof IA === 'undefined' || !IA.redactar) { toast('VIVA IA no está disponible: se usa la plantilla.'); return; }
    const sit = SITUACIONES.find((s) => s.id === est.situacion), aud = AUDIENCIAS.find((a) => a.id === est.audiencia);
    const base = componer({ ...datosBase([...est.plantillas]), pos: null, incluir: { ...pref.incluir, ubicacion: false, firma: false } });
    const pedido = `Reescribe este aviso de WhatsApp para ${aud?.etq || 'la familia'}${sit?.titulo ? ` en la situación «${sit.titulo}»` : ''}. `
      + 'Máximo 6 líneas cortas, tono calmado y claro, usa *negrita* de WhatsApp en lo clave y 2 o 3 emojis con sentido. '
      + 'No inventes datos, lugares, cifras ni enlaces. Conserva la línea de simulacro si existe y recuerda la línea 123. Devuelve solo el mensaje.\n\n'
      + `Borrador:\n${base}`;
    b.disabled = true; b.textContent = '✨ Redactando…';
    try {
      let t = String(await IA.redactar(pedido) || '').trim();
      if (!t) throw new Error('vacío');
      const conUbic = componer({ ...datosBase(['aqui']), incluir: { ...pref.incluir, hora: false, bateria: false, firma: false, consejo: false }, simulacro: false, situacion: '', audiencia: '' });
      if (est.pos) t += `\n\n${conUbic.split('\n').filter((l) => /^(📍|🗺️|🧭|🎯)/.test(l)).join('\n')}`;
      if (pref.incluir.firma && miNombre()) t += `\n— ${miNombre()}`;
      $('msjTexto').value = t; est.editado = true; $('msjRehacer').hidden = false; est.enviados.clear(); actualizarVista();
      toast('✨ VIVA IA redactó el mensaje: revísalo antes de enviar.');
    } catch (e) {
      toast(/SIN_CLAVE/.test(e.message) ? '🔑 Sin clave de IA: configúrala en ⚙️ IA. Se usa la plantilla.' : 'VIVA IA no respondió: se usa la plantilla.');
      est.editado = false; rehacer();
    } finally { b.disabled = false; b.textContent = '✨ Redactar con VIVA IA'; }
  }

  /* ---------- Pintar ---------- */
  function pintarHero() {
    const caja = $('msjHeroDest'); if (!caja) return;
    const fav = favorito(), l = contactos();
    caja.innerHTML = `${fav ? `${ICONO_CHAT} En 1 toque se abre el chat de <b>⭐ ${esc(fav.nombre)}</b>`
      : l.length ? `${ICONO_CHAT} Marca un <b>⭐ favorito</b> abajo; ahora WhatsApp te deja elegir el chat`
        : `${ICONO_CHAT} WhatsApp te dejará elegir el chat o grupo`}
      <span class="msj-hero-ubic">${est.pos ? `📍 con ubicación (± ${Math.round(est.pos.precision)} m)` : '📍 sin ubicación'}</span>`;
    $('msjHeroGPS').hidden = !!est.pos;
  }
  function pintarPara() {
    const l = contactos();
    // Quitar de la selección a quien ya no está en la familia.
    [...est.para].forEach((t) => { if (t && !l.some((c) => c.tel === t)) est.para.delete(t); });
    $('msjPara').innerHTML = `${l.map((c) => `
      <span class="msj-chipw">
        <button class="msj-chip ${est.para.has(c.tel) ? 'activo' : ''}" data-tel="${c.tel}" aria-pressed="${est.para.has(c.tel)}">
          <span class="msj-casilla" aria-hidden="true"></span><span class="msj-avatar">${esc(c.nombre.trim()[0] || '👤').toUpperCase()}</span>${esc(c.nombre)}<small>${c.tel.slice(2, 5)} ••• ${c.tel.slice(-4)}</small></button>
        <button class="msj-estrella ${pref.favorito === c.tel ? 'activo' : ''}" data-fav="${c.tel}" aria-pressed="${pref.favorito === c.tel}" aria-label="Favorito para el aviso de un toque: ${esc(c.nombre)}" title="Favorito del aviso de un toque">${pref.favorito === c.tel ? '★' : '☆'}</button>
      </span>`).join('')}
      <button class="msj-chip msj-grupo ${est.para.has('') ? 'activo' : ''}" data-tel="" aria-pressed="${est.para.has('')}" title="WhatsApp te deja escoger un grupo o cualquier chat">👥 Elegir en WhatsApp (grupo)</button>
      ${l.length > 1 ? `<button class="enlace msj-todos" id="msjTodos">${l.every((c) => est.para.has(c.tel)) ? 'Quitar todos' : 'Marcar todos'}</button>` : ''}
      ${l.length ? '' : '<p class="msj-vacio">Aún no tienes familia registrada: agrégala abajo o en <button class="enlace" data-perfil>👤 Mi perfil</button>.</p>'}`;
    $('msjPara').querySelectorAll('[data-tel]').forEach((b) => { b.onclick = () => { const t = b.dataset.tel; est.para.has(t) ? est.para.delete(t) : est.para.add(t); est.cola = null; pintarPara(); pintarDestinos(); }; });
    $('msjPara').querySelectorAll('[data-fav]').forEach((b) => { b.onclick = () => { pref.favorito = pref.favorito === b.dataset.fav ? null : b.dataset.fav; guardar(); pintarPara(); pintarHero(); }; });
    $('msjTodos')?.addEventListener('click', () => { const todos = l.every((c) => est.para.has(c.tel)); l.forEach((c) => (todos ? est.para.delete(c.tel) : est.para.add(c.tel))); est.cola = null; pintarPara(); pintarDestinos(); });
    $('msjPara').querySelector('[data-perfil]')?.addEventListener('click', () => Perfil.abrir());
  }
  function pintarRapidos() {
    const r = rutaActual();
    $('msjRapidos').innerHTML = PLANTILLAS.filter((p) => !p.soloRuta || r).map((p) => `
      <button class="msj-rapido ${est.plantillas.has(p.id) ? 'activo' : ''} ${p.urgente ? 'urgente' : ''}" data-p="${p.id}" aria-pressed="${est.plantillas.has(p.id)}">
        <span>${p.icono}</span>${p.etq}</button>`).join('');
    $('msjRapidos').querySelectorAll('[data-p]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.p;
        est.plantillas.has(id) ? est.plantillas.delete(id) : est.plantillas.add(id);
        // «Estoy bien» y «Necesito ayuda» se excluyen.
        if (id === 'bien' && est.plantillas.has('bien')) est.plantillas.delete('ayuda');
        if (id === 'ayuda' && est.plantillas.has('ayuda')) est.plantillas.delete('bien');
        const p = PLANTILLAS.find((x) => x.id === id);
        if (p.ubicacion && est.plantillas.has(id) && !est.pos) pedirUbicacion();
        est.editado = false; $('msjRehacer').hidden = true;
        pintarRapidos(); rehacer();
      };
    });
  }
  function pintarMias() {
    const caja = $('msjMias'); if (!caja) return;
    caja.innerHTML = pref.mias.length ? `<small>Mis plantillas:</small> ${pref.mias.map((m, i) => `<span class="msj-mia"><button data-mia="${i}">📝 ${esc(m.nombre)}</button><button data-borrar-mia="${i}" aria-label="Borrar plantilla ${esc(m.nombre)}">✕</button></span>`).join('')}` : '';
    caja.querySelectorAll('[data-mia]').forEach((b) => { b.onclick = () => { $('msjTexto').value = pref.mias[+b.dataset.mia].texto; est.editado = true; $('msjRehacer').hidden = false; est.enviados.clear(); actualizarVista(); }; });
    caja.querySelectorAll('[data-borrar-mia]').forEach((b) => { b.onclick = () => { pref.mias.splice(+b.dataset.borrarMia, 1); guardar(); pintarMias(); }; });
  }
  function pintarUbicacion() {
    const caja = $('msjUbicacion'); if (!caja) return;
    $('msjVivoCfg').classList.toggle('visible', !!est.vivo);
    if (!est.pos) return;
    const d = est.pos, hace = Math.round((Date.now() - d.t) / 1000);
    const prec = d.precision <= 30 ? 'buena' : d.precision <= 100 ? 'media' : 'baja';
    caja.innerHTML = `
      <div class="msj-dir"><b>${esc(d.dir || 'Sin nombre de vía cercana')}</b>
        <span>${[d.barrio && `Barrio ${esc(d.barrio)}`, esc(d.comuna || ''), esc(d.rural || '')].filter(Boolean).join(' · ') || 'Fuera de los barrios de la cabecera'}</span></div>
      <div class="msj-gps"><i class="prec-${prec}"></i> ± ${Math.round(d.precision)} m · ${hace < 60 ? `hace ${hace} s` : `a las ${hora(new Date(d.t))}`}${est.vivo ? ` · <b class="msj-vivo-txt">📡 en vivo</b> · último envío hace ${Math.round((Date.now() - est.vivo.ultimoEnvio) / 60000)} min` : ''}</div>`;
  }
  function pintarDestinos() {
    const caja = $('msjDestinos'); if (!caja) return;
    const sel = [...est.para];
    const tels = sel.filter(Boolean);
    let html = '';
    if (!sel.length) {
      html = `<button class="msj-wa" data-enviar="">${ICONO_CHAT} Abrir WhatsApp y elegir el chat</button>`;
    } else {
      if (tels.length > 1) {
        const c = est.cola;
        const sig = c && c.i < c.tels.length ? c.tels[c.i] : null;
        html += c && !sig
          ? `<button class="msj-wa msj-cola hecho" id="msjCola">✓ Listo: ${c.tels.length} chats abiertos · volver a empezar</button>`
          : `<button class="msj-wa msj-cola" id="msjCola">${ICONO_CHAT} ${sig ? `Siguiente: <b>${esc(nombreDe(sig))}</b> (${c.i + 1}/${c.tels.length})` : `Enviar a todos (${tels.length}) · uno por uno`}</button>
             ${c ? `<div class="msj-progreso" aria-hidden="true"><i style="width:${Math.round(100 * c.i / c.tels.length)}%"></i></div>` : ''}`;
      }
      html += `<div class="msj-uno">${sel.map((t) => {
        const hecho = est.enviados.has(t);
        const nom = esc(t ? nombreDe(t) : 'un grupo o chat');
        return tels.length > 1
          ? `<button class="msj-wa msj-wa-mini ${hecho ? 'hecho' : ''}" data-enviar="${t}" title="${hecho ? 'Ya abierto' : 'Enviar'} a ${nom}">${hecho ? '✓' : ICONO_CHAT} <b>${nom}</b></button>`
          : `<button class="msj-wa ${hecho ? 'hecho' : ''}" data-enviar="${t}">${hecho ? '✓ Abierto' : `${ICONO_CHAT} Enviar`} a <b>${nom}</b></button>`;
      }).join('')}</div>`;
    }
    caja.innerHTML = html;
    caja.querySelectorAll('[data-enviar]').forEach((b) => { b.onclick = () => enviar(b.dataset.enviar, b); });
    $('msjCola')?.addEventListener('click', (e) => siguienteEnCola(e.currentTarget));
  }
  /** Envío a varios: WhatsApp no permite envío masivo sin servidor; se abre un chat por toque. */
  function siguienteEnCola(boton) {
    const tels = [...est.para].filter(Boolean);
    if (!est.cola || est.cola.i >= est.cola.tels.length) est.cola = { tels, i: 0 };
    const t = est.cola.tels[est.cola.i++];
    enviar(t, boton);
  }
  function pintarPildora() {
    $('msjPildora').innerHTML = `${ICONO_CHAT} Avisar a mi familia${est.vivo ? ' · <b>📡 en vivo</b>' : ''}${est.cola && est.cola.i < est.cola.tels.length ? ` · siguiente: ${esc(nombreDe(est.cola.tels[est.cola.i]))}` : ''}`;
  }
  function pintarHistorial() {
    const h = pref.historial;
    $('msjHistLista').innerHTML = h.length ? h.map((x, i) => `
      <div class="msj-hist"><span><b>${esc(x.via)}</b> · ${esc(x.para.join(', ') || 'chat elegido')}<small>${new Date(x.t).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}</small></span>
      <button class="enlace" data-reusar="${i}">Reusar</button></div>`).join('') + '<button class="enlace" id="msjBorrarHist">🗑️ Borrar historial</button>'
      : '<p class="msj-vacio">Todavía no has enviado mensajes.</p>';
    $('msjHistLista').querySelectorAll('[data-reusar]').forEach((b) => { b.onclick = () => { $('msjTexto').value = h[+b.dataset.reusar].texto; est.editado = true; $('msjRehacer').hidden = false; actualizarVista(); }; });
    const borrar = $('msjBorrarHist'); if (borrar) borrar.onclick = () => { pref.historial = []; guardar(); pintarHistorial(); };
  }
  function pintarPrevia() {
    $('msjPrevia').hidden = !pref.previa;
    $('msjVerPrevia').textContent = pref.previa ? '🙈 Ocultar vista previa' : '👁 Vista previa';
    actualizarVista();
  }

  /** Recompone el mensaje (si la persona no lo editó a mano). */
  function rehacer() {
    if (!$('msjTexto')) return;
    if (!est.editado) {
      $('msjTexto').value = componer(datosBase([...est.plantillas]));
      est.enviados.clear();
    }
    actualizarVista();
  }
  function actualizarVista() {
    const t = $('msjTexto').value, s = smsPartes(t);
    const cuenta = $('msjCuenta');
    cuenta.textContent = `${t.length} caracteres · ${t.split('\n').length} líneas · SMS ≈ ${s.partes} parte${s.partes === 1 ? '' : 's'}`;
    cuenta.className = t.length > 1500 ? 'largo' : t.length > 700 ? 'medio' : '';
    if (pref.previa) {
      const fav = [...est.para].filter(Boolean)[0] || pref.favorito;
      const nom = fav ? nombreDe(fav) : 'Contacto de ejemplo';
      $('msjPreviaNom').textContent = nom; $('msjPreviaAv').textContent = (nom.trim()[0] || 'C').toUpperCase();
      $('msjBurbuja').innerHTML = `${formatoWhatsApp(t)}<span class="msj-hora">${hora()} <span class="msj-checks">✓✓</span></span>`;
    }
    pintarDestinos();
  }

  /** Abre wa.me con un gesto de la persona; devuelve false si el navegador bloqueó la ventana. */
  function abrirWA(tel, texto) {
    const w = window.open(enlaces.whatsapp(tel, texto), '_blank');
    if (w) { try { w.opener = null; } catch { /* otra ventana */ } return true; }
    return false;
  }
  /** Animación corta al enviar: la burbuja «vuela». */
  function volar(boton) {
    navigator.vibrate?.(30);
    if (!boton || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    boton.classList.remove('volando'); void boton.offsetWidth; boton.classList.add('volando');
    setTimeout(() => boton.classList.remove('volando'), 900);
  }
  function enviar(tel, boton) {
    const texto = $('msjTexto').value.trim();
    if (!texto) { toast('El mensaje está vacío.'); return; }
    if (!abrirWA(tel, texto)) { toast('El navegador bloqueó la ventana: toca de nuevo el botón verde.'); return; }
    volar(boton);
    est.enviados.add(tel);
    registrar('WhatsApp', tel ? [tel] : []);
    if (est.vivo) { est.vivo.ultimoEnvio = Date.now(); est.vivo.avisado = false; $('msjVentana').classList.remove('recordar'); }
    pintarDestinos(); pintarUbicacion();
  }
  function registrar(via, para) {
    const nombres = para.map((t) => contactos().find((c) => c.tel === t)?.nombre || t);
    pref.historial = [{ t: Date.now(), via, para: nombres, texto: $('msjTexto').value }, ...pref.historial].slice(0, 15);
    guardar();
  }

  /**
   * Aviso de un toque: arma el mensaje y abre WhatsApp al favorito (o el selector de chats).
   * Si no hay gesto de la persona (p. ej. llamado por código) solo deja la ventana lista.
   */
  function avisoRapido(tipo = 'bien', opc = {}) {
    const T = TOQUES[tipo] || TOQUES.bien;
    const visible = $('msjVentana') && !$('msjVentana').hidden;
    if (!visible) abrir({ plantillas: T.plantillas });
    else { est.plantillas = new Set(T.plantillas); est.editado = false; $('msjRehacer').hidden = true; pintarRapidos(); rehacer(); }
    est.ultimoToque = tipo; est.tarjeta = null;
    if (opc.enviar === false) return $('msjTexto').value;
    const destino = favorito()?.tel || '';
    const gesto = navigator.userActivation ? navigator.userActivation.isActive : !!opc.boton;
    if (!gesto) { toast(`Mensaje «${T.etq}» listo: toca el botón verde para abrir WhatsApp.`); return $('msjTexto').value; }
    enviar(destino, opc.boton || $('msjDestinos').querySelector('.msj-wa'));
    if (tipo === 'ayuda' && !est.pos) toast('🆘 Abrí WhatsApp. Cuando llegue tu ubicación, envíala de nuevo desde aquí.');
    return $('msjTexto').value;
  }

  /* ---------- API ---------- */
  /**
   * Abre la ventana. opciones.plantillas: mensajes rápidos preseleccionados;
   * opciones.simulacro: marcar como simulacro (por defecto: sí si hay una simulación de evacuación).
   */
  function abrir(opciones = {}) {
    crear();
    const r = rutaActual();
    if (opciones.plantillas) est.plantillas = new Set(opciones.plantillas);
    est.simulacro = opciones.simulacro ?? !!r;
    $('msjSimulacro').checked = est.simulacro;
    // Por defecto, toda la familia seleccionada la primera vez.
    if (!est.para.size) contactos().forEach((c) => est.para.add(c.tel));
    est.editado = false; $('msjRehacer').hidden = true; est.cola = null;
    est.pintarSeg();
    pintarPara(); pintarRapidos(); pintarMias(); pintarUbicacion(); pintarHero();
    $('msjPrevia').hidden = !pref.previa; $('msjVerPrevia').textContent = pref.previa ? '🙈 Ocultar vista previa' : '👁 Vista previa';
    rehacer();
    ubicacionInicial();
    if (pref.incluir.bateria) leerBateria();
    const el = $('msjVentana');
    el.hidden = false; $('msjPildora').hidden = true;
    // Sin forzar un reflujo síncrono (abrir debe sentirse instantáneo): la animación arranca en el siguiente cuadro.
    el.classList.remove('destello'); requestAnimationFrame(() => el.classList.add('destello'));
    const pideUbicacion = [...est.plantillas].some((id) => PLANTILLAS.find((p) => p.id === id)?.ubicacion);
    // Una ubicación de hace más de 2 min (sin seguimiento en vivo) se renueva al abrir.
    const vieja = est.pos && !est.vivo && Date.now() - est.pos.t > 120000;
    if ((pideUbicacion && !est.pos) || vieja) pedirUbicacion();
  }
  function cerrar() {
    const el = $('msjVentana'); if (!el) return;
    if (est.vivo && !confirm('El seguimiento en vivo está activo. ¿Detenerlo y cerrar?')) return;
    activarVivo(false);
    el.hidden = true; $('msjPildora').hidden = true;
  }
  function conectar() {
    $('btnAvisar')?.addEventListener('click', () => abrir());
    // La ventana se construye en un momento libre para que el primer «Avisar» abra al instante.
    (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => crear(), { timeout: 4000 });
    if (typeof Perfil !== 'undefined' && Perfil.alCambiar) Perfil.alCambiar(() => { if ($('msjVentana') && !$('msjVentana').hidden) { pintarPara(); pintarDestinos(); pintarHero(); rehacer(); } });
  }

  return {
    abrir, cerrar, conectar, avisoRapido, PLANTILLAS, SITUACIONES, AUDIENCIAS,
    _puras: { componer, formatoWhatsApp, enlaces, mapaURL, osmURL, normalizarCO, smsPartes },
    _tarjeta: dibujarTarjeta,
  };
})();
if (typeof module !== 'undefined') module.exports = Mensajero;
