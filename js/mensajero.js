/**
 * ============================================================================
 *  MÓDULO: Mensajero — avisar a la familia por WhatsApp (y SMS) en una emergencia
 * ============================================================================
 *  RESPONSABILIDAD  Una ventana flotante para REDACTAR y ENVIAR el aviso:
 *                     · destinatarios: la familia de «Mi perfil» (uno o varios) o
 *                       «elegir en WhatsApp» (un grupo, cualquier chat);
 *                     · mensajes rápidos combinables: «Estoy bien», «Me encuentro
 *                       en…», «Voy en camino…», «Necesito ayuda», etc.;
 *                     · mi ubicación: dirección colombiana aproximada, barrio,
 *                       comuna, enlace de mapa y precisión del GPS;
 *                     · SEGUIMIENTO EN VIVO: el mensaje se actualiza solo mientras
 *                       me muevo y la app recuerda cada N minutos enviar la
 *                       ubicación nueva (con guía para la ubicación en tiempo real
 *                       de WhatsApp, que es la única que se envía sola);
 *                     · vista previa con el formato de WhatsApp (*negrita*,
 *                       _cursiva_), respaldo por SMS (en un sismo las llamadas se
 *                       saturan), copiar, compartir y llamar al 123.
 *  PRIVACIDAD       La dirección se calcula EN EL NAVEGADOR (Direcciones.nombrar,
 *                   callejero de OSM). La ubicación solo sale del teléfono dentro
 *                   del mensaje que la persona decide enviar. Nada se envía solo:
 *                   WhatsApp y SMS se abren con el texto listo y la persona pulsa
 *                   «Enviar». Historial y preferencias: solo en localStorage.
 *  DEPENDE DE       Perfil (contactos y nombre), Direcciones, Datos (barrios y
 *                   comunas), Geo, Mapa (marcador en vivo), Evacuacion
 *                   (contextoMensaje: ruta, destino y tiempo, si hay simulación).
 *  API              Mensajero.abrir({ plantillas?: ['bien', …], simulacro?: bool })
 *                   Mensajero.cerrar(), Mensajero.conectar()
 *                   Mensajero._puras (componer, formatoWhatsApp, enlaces) — Node
 * ============================================================================
 */
const Mensajero = (() => {
  const $ = (id) => document.getElementById(id);
  const LS = 'cv360.mensajero';        // preferencias, historial y posición de la ventana
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hora = (d = new Date()) => d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  const min = (s) => Math.max(1, Math.round(s / 60));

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

  /* ---------- Estado ---------- */
  const pref = (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } })();
  const guardar = () => { try { localStorage.setItem(LS, JSON.stringify(pref)); } catch { /* sin espacio */ } };
  pref.incluir = { ubicacion: true, hora: true, bateria: false, firma: true, ...(pref.incluir || {}) };
  pref.historial = pref.historial || [];
  pref.recordarMin = pref.recordarMin || 10;

  const est = {
    plantillas: new Set(['bien']),
    para: new Set(),            // teléfonos 57XXXXXXXXXX; '' = elegir en WhatsApp
    simulacro: true,
    editado: false,             // la persona escribió a mano: no se sobrescribe
    pos: null,                  // { p:[lon,lat], precision, t, dir, barrio, comuna }
    vivo: null,                 // { watch, ultimoEnvio, timer, wake }
    bateria: null,
    enviados: new Set(),        // destinatarios que ya abrieron ESTA versión del mensaje
    marcador: null,
  };

  /* ---------- Funciones puras (probadas en Node) ---------- */
  /** Convierte el formato de WhatsApp a HTML seguro para la vista previa. */
  function formatoWhatsApp(t) {
    return esc(t)
      .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,:;!?]|$)/gm, '$1<b>$2</b>')
      .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,:;!?]|$)/gm, '$1<i>$2</i>')
      .replace(/(^|[\s(])~([^~\n]+)~(?=[\s).,:;!?]|$)/gm, '$1<s>$2</s>')
      .replace(/\n/g, '<br>');
  }
  const mapaURL = ([lon, lat]) => `https://maps.google.com/?q=${lat.toFixed(6)},${lon.toFixed(6)}`;
  const enlaces = {
    whatsapp: (tel, texto) => `https://wa.me/${tel || ''}?text=${encodeURIComponent(texto)}`,
    // «?&body=» funciona en Android e iOS; varios números separados por coma (Android).
    sms: (tels, texto) => `sms:${tels.map((t) => `+${t}`).join(',')}?&body=${encodeURIComponent(texto)}`,
  };
  /**
   * Arma el mensaje completo.
   * @param {object} o { plantillas:[ids], incluir:{ubicacion,hora,bateria,firma}, simulacro, pos, ruta, nombre, bateria, ahora }
   */
  function componer(o) {
    const c = { ruta: o.ruta };
    const elegidas = PLANTILLAS.filter((p) => o.plantillas.includes(p.id) && (!p.soloRuta || o.ruta));
    const conUbicacion = o.incluir.ubicacion || elegidas.some((p) => p.ubicacion);
    const L = [];
    if (o.simulacro) L.push('🎓 *SIMULACRO* · Cartago Viva 360 IA');
    if (elegidas.some((p) => p.urgente)) L.push('‼️ *URGENTE*');
    elegidas.forEach((p) => { const t = p.texto(c); if (t) L.push(t); });
    if (conUbicacion && o.pos) {
      const d = o.pos;
      L.push('');
      L.push(`📍 *Estoy en:* ${d.dir || 'ubicación sin nombre de vía'}${d.barrio ? `, barrio ${d.barrio}` : ''}${d.comuna ? ` (${d.comuna})` : ''}${d.rural ? ` · ${d.rural}` : ''}`);
      L.push(`🗺️ ${mapaURL(d.p)}`);
      L.push(`🎯 Precisión ± ${Math.round(d.precision || 0)} m · ${hora(new Date(d.t))}${d.vivo ? ' · 📡 actualizo en vivo' : ''}`);
    } else if (conUbicacion) {
      L.push('', '📍 (Ubicación aún no disponible)');
    }
    const pie = [];
    if (o.incluir.hora && !(conUbicacion && o.pos)) pie.push(`🕒 ${hora(o.ahora || new Date())}`);
    if (o.incluir.bateria && o.bateria != null) pie.push(`🔋 ${o.bateria} %`);
    if (pie.length) L.push('', pie.join(' · '));
    if (o.incluir.firma && o.nombre) L.push(`— ${o.nombre}`);
    if (o.simulacro) L.push('_Simulacro educativo, no es una alerta oficial. Emergencias: 123._');
    return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ---------- Contexto de la app ---------- */
  const rutaActual = () => (typeof Evacuacion !== 'undefined' && Evacuacion.contextoMensaje ? Evacuacion.contextoMensaje() : null);
  const contactos = () => (typeof Perfil !== 'undefined' ? Perfil.contactos() : []);
  const miNombre = () => (typeof Perfil !== 'undefined' ? Perfil.datos().nombre : '') || '';
  const titulo = (t) => String(t || '').toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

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
    pintarMarcador();
    pintarUbicacion();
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
      pintarUbicacion(); rehacer();
    }
  }

  async function activarVivo(on) {
    if (on && !est.vivo) {
      if (!navigator.geolocation) { errorGPS({ code: 2 }); return; }
      est.vivo = { watch: navigator.geolocation.watchPosition((p) => alRecibirPosicion(p, true), errorGPS, OPC_GPS), ultimoEnvio: Date.now(), avisado: false };
      // Mantener la pantalla encendida mientras se comparte (si el navegador lo permite).
      try { est.vivo.wake = await navigator.wakeLock?.request('screen'); } catch { /* no disponible */ }
      est.vivo.timer = setInterval(revisarRecordatorio, 15000);
      App.toast('📡 Seguimiento en vivo activado: el mensaje se actualiza mientras te mueves.');
    } else if (!on && est.vivo) {
      navigator.geolocation.clearWatch(est.vivo.watch);
      clearInterval(est.vivo.timer);
      est.vivo.wake?.release?.();
      est.vivo = null;
      if (est.pos) est.pos.vivo = false;
      App.toast('📡 Seguimiento en vivo detenido.');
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
      App.toast(`⏰ Han pasado ${Math.round(pasado)} min: envía tu ubicación actualizada.`);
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

  /* ---------- Ventana ---------- */
  function crear() {
    if ($('msjVentana')) return;
    const el = document.createElement('section');
    el.id = 'msjVentana'; el.className = 'msj-ventana'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Mensajero de emergencia');
    el.innerHTML = `
      <header class="msj-barra" title="Arrastra para mover · doble clic para centrar">
        <span class="msj-titulo">💬 <b>Avisar a mi familia</b><i class="msj-vivo-pill">📡 EN VIVO</i></span>
        <span class="msj-acc">
          <button data-m="plegar" title="Colapsar / expandir" aria-label="Colapsar">▾</button>
          <button data-m="min" title="Minimizar" aria-label="Minimizar">—</button>
          <button data-m="cerrar" title="Cerrar" aria-label="Cerrar">✕</button>
        </span>
      </header>
      <div class="msj-cuerpo">
        <section class="msj-bloque">
          <h4><span>1</span> ¿A quién le aviso?</h4>
          <div class="msj-para" id="msjPara"></div>
          <form class="msj-nuevo" id="msjNuevo" autocomplete="off">
            <input name="nombre" maxlength="30" placeholder="Nombre (p. ej. Mamá)" aria-label="Nombre del contacto">
            <input name="tel" inputmode="tel" maxlength="16" placeholder="Celular: 3XX XXX XXXX" aria-label="Celular" required>
            <button class="msj-mas" title="Agregar a mi familia">＋ Agregar</button>
          </form>
        </section>

        <section class="msj-bloque">
          <h4><span>2</span> ¿Qué quiero decir? <small>combina los que quieras</small></h4>
          <div class="msj-rapidos" id="msjRapidos"></div>
        </section>

        <section class="msj-bloque msj-ubic">
          <h4><span>3</span> Mi ubicación</h4>
          <div class="msj-ubic-estado" id="msjUbicacion">Toca «📍 Mi ubicación ahora» para agregarla al mensaje.</div>
          <div class="msj-ubic-botones">
            <button class="btn-fantasma" id="msjGPS">📍 Mi ubicación ahora</button>
            <label class="msj-interruptor" title="Actualiza el mensaje mientras te mueves y te recuerda enviarlo">
              <input type="checkbox" id="msjVivo"><span></span> 📡 En tiempo real
            </label>
            <button class="btn-fantasma" id="msjVerMapa" title="Ver mi ubicación en el mapa">🗺️</button>
          </div>
          <div class="msj-vivo-cfg" id="msjVivoCfg">
            Recordarme enviar la ubicación cada
            <select id="msjCada" aria-label="Minutos entre recordatorios">${[5, 10, 15, 30].map((m) => `<option value="${m}">${m} min</option>`).join('')}</select>
            <details class="msj-guia"><summary>¿Ubicación que se mueve sola en WhatsApp?</summary>
              <ol><li>Toca <b>Abrir chat</b> en un contacto de abajo.</li><li>En WhatsApp: 📎 (o ＋) → <b>Ubicación</b>.</li><li><b>Compartir ubicación en tiempo real</b> → elige 15 min, 1 h u 8 h → enviar.</li></ol>
              <small>Esa función solo la puede iniciar la persona dentro de WhatsApp; ninguna página web puede activarla. Esta app, mientras tanto, actualiza tu mensaje y te recuerda enviarlo.</small>
            </details>
          </div>
        </section>

        <section class="msj-bloque">
          <h4><span>4</span> Revisa y edita
            <span class="msj-incluir" id="msjIncluir">
              <label><input type="checkbox" data-inc="hora"> 🕒 Hora</label>
              <label><input type="checkbox" data-inc="bateria"> 🔋 Batería</label>
              <label><input type="checkbox" data-inc="firma"> ✍️ Firma</label>
              <label class="msj-sim"><input type="checkbox" id="msjSimulacro"> 🎓 Es un simulacro</label>
            </span>
          </h4>
          <div class="msj-editor">
            <textarea id="msjTexto" rows="7" aria-label="Mensaje"></textarea>
            <div class="msj-editor-pie"><span id="msjCuenta"></span>
              <button class="enlace" id="msjRehacer" hidden>↺ Rehacer con los datos actuales</button>
              <button class="enlace" id="msjVerPrevia">👁 Vista previa</button></div>
            <div class="msj-previa" id="msjPrevia" hidden><div class="msj-burbuja" id="msjBurbuja"></div></div>
          </div>
        </section>

        <section class="msj-bloque msj-enviar">
          <h4><span>5</span> Enviar</h4>
          <div class="msj-destinos" id="msjDestinos"></div>
          <div class="msj-otros">
            <button class="btn-fantasma" id="msjSMS" title="Mensaje de texto: sirve aunque los datos fallen">💬 SMS</button>
            <button class="btn-fantasma" id="msjCopiar">📋 Copiar</button>
            <button class="btn-fantasma" id="msjCompartir">📤 Compartir…</button>
            <a class="btn-fantasma msj-123" href="tel:123" title="Línea única de emergencias">📞 123</a>
          </div>
          <small class="msj-priv">🔒 Tu dirección se calcula en este teléfono (callejero de OpenStreetMap) y solo sale dentro del mensaje que <b>tú</b> envías. WhatsApp y SMS se abren con el texto listo: nada se envía solo.</small>
          <details class="msj-historial" id="msjHistorial"><summary>🕘 Enviados recientemente</summary><div id="msjHistLista"></div></details>
        </section>
      </div>`;
    const pil = document.createElement('button');
    pil.id = 'msjPildora'; pil.className = 'msj-pildora'; pil.hidden = true;
    document.body.append(el, pil);
    hacerMovible(el);
    conectarControles(el, pil);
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

    $('msjNuevo').onsubmit = (e) => {
      e.preventDefault();
      const f = e.target, nombre = f.nombre.value.trim().slice(0, 30) || 'Contacto';
      if (!Perfil.agregarContacto(nombre, f.tel.value)) { App.toast('Escribe un celular colombiano de 10 dígitos (empieza por 3).'); f.tel.focus(); return; }
      est.para.add(Perfil.normalizarCelular(f.tel.value));
      f.reset(); pintarPara(); pintarDestinos();
      App.toast(`👤 ${nombre} quedó en tu familia (solo en este navegador).`);
    };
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
    $('msjSimulacro').onchange = (e) => { est.simulacro = e.target.checked; rehacer(); };
    const txt = $('msjTexto');
    txt.oninput = () => { est.editado = true; $('msjRehacer').hidden = false; est.enviados.clear(); actualizarVista(); };
    $('msjRehacer').onclick = () => { est.editado = false; $('msjRehacer').hidden = true; rehacer(); };
    $('msjVerPrevia').onclick = () => { const p = $('msjPrevia'); p.hidden = !p.hidden; $('msjVerPrevia').textContent = p.hidden ? '👁 Vista previa' : '✏️ Ocultar vista previa'; actualizarVista(); };
    $('msjSMS').onclick = () => {
      const tels = [...est.para].filter(Boolean);
      if (!tels.length) { App.toast('Elige al menos un contacto con celular para el SMS.'); return; }
      registrar('SMS', tels); location.href = enlaces.sms(tels, txt.value);
    };
    $('msjCopiar').onclick = async () => {
      try { await navigator.clipboard.writeText(txt.value); App.toast('📋 Mensaje copiado.'); } catch { txt.select(); document.execCommand?.('copy'); App.toast('📋 Mensaje seleccionado: cópialo.'); }
    };
    $('msjCompartir').onclick = async () => {
      if (navigator.share) { try { await navigator.share({ title: 'Aviso', text: txt.value }); registrar('Compartido', []); return; } catch { return; } }
      $('msjCopiar').click();
    };
    $('msjHistorial').ontoggle = pintarHistorial;
  }

  /* ---------- Pintar ---------- */
  function pintarPara() {
    const l = contactos();
    // Quitar de la selección a quien ya no está en la familia.
    [...est.para].forEach((t) => { if (t && !l.some((c) => c.tel === t)) est.para.delete(t); });
    $('msjPara').innerHTML = `${l.map((c) => `
      <button class="msj-chip ${est.para.has(c.tel) ? 'activo' : ''}" data-tel="${c.tel}" aria-pressed="${est.para.has(c.tel)}">
        <span class="msj-avatar">${esc(c.nombre.trim()[0] || '👤').toUpperCase()}</span>${esc(c.nombre)}<small>${c.tel.slice(2, 5)} ••• ${c.tel.slice(-4)}</small></button>`).join('')}
      <button class="msj-chip msj-grupo ${est.para.has('') ? 'activo' : ''}" data-tel="" aria-pressed="${est.para.has('')}" title="WhatsApp te deja escoger un grupo o cualquier chat">👥 Elegir en WhatsApp (grupo)</button>
      ${l.length ? '' : '<p class="msj-vacio">Aún no tienes familia registrada: agrégala abajo o en <button class="enlace" data-perfil>👤 Mi perfil</button>.</p>'}`;
    $('msjPara').querySelectorAll('[data-tel]').forEach((b) => { b.onclick = () => { const t = b.dataset.tel; est.para.has(t) ? est.para.delete(t) : est.para.add(t); pintarPara(); pintarDestinos(); }; });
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
    const l = contactos(), caja = $('msjDestinos');
    const sel = [...est.para];
    if (!sel.length) {
      caja.innerHTML = `<button class="msj-wa" data-enviar="">🟢 Abrir WhatsApp y elegir el chat</button>`;
    } else {
      caja.innerHTML = sel.map((t) => {
        const c = l.find((x) => x.tel === t), hecho = est.enviados.has(t);
        return `<button class="msj-wa ${hecho ? 'hecho' : ''}" data-enviar="${t}">${hecho ? '✓ Abierto' : '🟢 Enviar'} a <b>${esc(c ? c.nombre : 'un grupo o chat')}</b></button>`;
      }).join('');
    }
    caja.querySelectorAll('[data-enviar]').forEach((b) => { b.onclick = () => enviar(b.dataset.enviar); });
  }
  function pintarPildora() {
    $('msjPildora').innerHTML = `💬 Avisar a mi familia${est.vivo ? ' · <b>📡 en vivo</b>' : ''}`;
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

  /** Recompone el mensaje (si la persona no lo editó a mano). */
  function rehacer() {
    if (!$('msjTexto')) return;
    if (!est.editado) {
      $('msjTexto').value = componer({
        plantillas: [...est.plantillas], incluir: pref.incluir, simulacro: est.simulacro,
        pos: est.pos, ruta: rutaActual(), nombre: miNombre(), bateria: est.bateria,
      });
      est.enviados.clear();
    }
    actualizarVista();
  }
  function actualizarVista() {
    const t = $('msjTexto').value;
    $('msjCuenta').textContent = `${t.length} caracteres${t.length > 1500 ? ' · largo para SMS (se dividirá)' : ''}`;
    if (!$('msjPrevia').hidden) $('msjBurbuja').innerHTML = `${formatoWhatsApp(t)}<span class="msj-hora">${hora()} ✓✓</span>`;
    pintarDestinos();
  }

  function enviar(tel) {
    const texto = $('msjTexto').value.trim();
    if (!texto) { App.toast('El mensaje está vacío.'); return; }
    window.open(enlaces.whatsapp(tel, texto), '_blank', 'noopener');
    est.enviados.add(tel);
    const c = contactos().find((x) => x.tel === tel);
    registrar('WhatsApp', tel ? [c?.nombre || tel] : []);
    if (est.vivo) { est.vivo.ultimoEnvio = Date.now(); est.vivo.avisado = false; $('msjVentana').classList.remove('recordar'); }
    pintarDestinos(); pintarUbicacion();
  }
  function registrar(via, para) {
    const nombres = para.map((t) => contactos().find((c) => c.tel === t)?.nombre || t);
    pref.historial = [{ t: Date.now(), via, para: nombres, texto: $('msjTexto').value }, ...pref.historial].slice(0, 15);
    guardar();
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
    est.editado = false; $('msjRehacer').hidden = true;
    pintarPara(); pintarRapidos(); pintarUbicacion(); rehacer();
    ubicacionInicial();
    if (pref.incluir.bateria) leerBateria();
    const el = $('msjVentana');
    el.hidden = false; $('msjPildora').hidden = true;
    el.classList.remove('destello'); void el.offsetWidth; el.classList.add('destello');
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
    if (typeof Perfil !== 'undefined' && Perfil.alCambiar) Perfil.alCambiar(() => { if ($('msjVentana') && !$('msjVentana').hidden) { pintarPara(); pintarDestinos(); rehacer(); } });
  }

  return { abrir, cerrar, conectar, PLANTILLAS, _puras: { componer, formatoWhatsApp, enlaces, mapaURL } };
})();
if (typeof module !== 'undefined') module.exports = Mensajero;
