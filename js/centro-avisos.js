/**
 * ============================================================================
 *  MÓDULO: CentroAvisos — «🔔 Avisos» de sismos ya ocurridos y de clima
 * ============================================================================
 *  RESPONSABILIDAD  Una ventana con los sismos PUBLICADOS por las agencias
 *                   (lista, filtros, detalle con mapa) y avisos educativos de
 *                   clima a partir del pronóstico que ya trae la app.
 *  PRINCIPIO ÉTICO  Los avisos informan eventos YA OCURRIDOS Y PUBLICADOS.
 *                   Nunca son predicción, alerta temprana ni estimación de
 *                   daños. Lo oficial: Servicio Geológico Colombiano (SGC),
 *                   UNGRD e IDEAM. Emergencias: 123.
 *                   (Contrato de UX tomado de SismoLab, del mismo profesor:
 *                   tests/manual/plan_pruebas_ux_alertas.md.)
 *  FUENTES
 *    1. SGC (oficial) por el puente del profesor, con CORS:
 *       https://profenestor.com/sismos/api/sgc.php?feed=five_days_all
 *       Cabeceras X-SGC-Edad (s), X-SGC-Origen (sgc | cache | cache-vencida),
 *       X-SGC-Obtenido (ms). OJO: el SGC entrega coordenadas [lat, lon, prof]
 *       (al revés de GeoJSON) y `utcTime` sin segundos («2026-08-21 11:59»).
 *    2. USGS (respaldo, dominio público): consulta FDSN propia de este módulo
 *       (M ≥ 2,5 a ≤ 1500 km de Cartago, últimos 7 días) y el resumen mundial
 *       M 4,5+ de la semana (para los GLOBALES RELEVANTES M ≥ 6,5). La consulta
 *       de Datos.sismosEnVivo no basta: solo trae M ≥ 4 a ≤ 200 km.
 *    3. Clima: Datos.estado.clima['Cartago'] (Open-Meteo, PRONÓSTICO).
 *  SIN DUPLICADOS   Un evento SGC y uno USGS son el mismo si la distancia entre
 *                   epicentros es < 50 km y |Δt| ≤ 60 s. Como el SGC trunca al
 *                   minuto, su hora real está en [t, t+60 s): se compara con el
 *                   centro de ese minuto (t + 30 s). Se prefiere el SGC (oficial)
 *                   y se conserva el enlace del USGS.
 *  ALCANCE          (distancia de Haversine a Cartago, R = 6371,0088 km)
 *                   CERCA DE CARTAGO ≤ 100 km · REGIÓN ≤ 300 km · COLOMBIA
 *                   (texto «Colombia» o polígono simplificado, aproximado) ·
 *                   GLOBAL RELEVANTE M ≥ 6,5 · lo demás: OTRO LUGAR.
 *  NIVEL            Criterio DE LA APP por magnitud y distancia (no estima
 *                   sacudida ni daños; color + forma + texto):
 *                     CRÍTICO      ≤ 100 km y M ≥ 6,0  ·  ≤ 300 km y M ≥ 6,5
 *                     ADVERTENCIA  ≤ 100 km y M ≥ 4,5  ·  ≤ 300 km y M ≥ 5,5
 *                                  Colombia y M ≥ 6,0  ·  global y M ≥ 7,5
 *                     INFORMATIVO  el resto
 *  AVISOS           Primer sondeo de cada sesión: solo siembra los «vistos»
 *                   (no avisa del histórico). Después, un evento nuevo que
 *                   supera el perfil y el umbral (M ≥ 3,5 por defecto) entra
 *                   al historial (máx. 60, localStorage 'cv360.avisos' con
 *                   schemaVersion). Una revisión con el mismo id actualiza la
 *                   fila sin volver a avisar. Copias vencidas del SGC no avisan.
 *  CONSENTIMIENTO   Sonido, vibración y notificaciones del sistema solo tras un
 *                   toque explícito y NO se guardan (vuelven apagados al
 *                   recargar). La «Simulación» nunca usa notificación del
 *                   sistema y no sobrevive a la recarga.
 *  RENDIMIENTO      Sondeo cada 60 s solo con la pestaña visible; nada se
 *                   dibuja si la ventana está cerrada.
 *  DEPENDE DE       Datos (clima, opcional), Mapa (map, opcional), App (toast,
 *                   opcional), SenaSegura (opcional), maplibregl (opcional).
 *  API              CentroAvisos.abrir(vista?), cerrar(), contarNuevos(),
 *                   actualizar() → Promise; evento window 'cv360:aviso'
 *                   (detail: { tipo: 'nuevo'|'revisado'|'leido'|'simulacion',
 *                   aviso, nuevos }).
 * ============================================================================
 */
const CentroAvisos = (() => {
  const CARTAGO = { lat: 4.7464, lon: -75.9117 };
  const URL_SGC = 'https://profenestor.com/sismos/api/sgc.php?feed=five_days_all';
  const URL_USGS_MUNDO = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson';
  const urlUsgsRegion = () => 'https://earthquake.usgs.gov/fdsnws/event/1/query?' + new URLSearchParams({
    format: 'geojson', latitude: CARTAGO.lat, longitude: CARTAGO.lon, maxradiuskm: 1500,
    minmagnitude: 2.5, starttime: new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 19),
  });
  const URL_IDEAM = 'https://www.ideam.gov.co/';
  const URL_SGC_WEB = 'https://www.sgc.gov.co/';
  const URL_OMS_UV = 'https://www.who.int/news-room/questions-and-answers/item/radiation-the-ultraviolet-(uv)-index';
  const LS_HIST = 'cv360.avisos', LS_CFG = 'cv360.avisos.cfg', LS_CACHE = 'cv360.avisos.cache';
  const ESQUEMA = 1, MAX = 60, SONDEO_MS = 60000, ESPERA_MS = 12000;

  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m) => (typeof App !== 'undefined' && App.toast ? App.toast(m) : null);
  const nf = (v, d = 1) => (Number.isFinite(v) ? v.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');

  const st = {
    eventos: [], hist: [], vistos: new Set(), sembradas: new Set(), cargando: false, ultimoSondeo: 0,
    fuentes: { sgc: { estado: 'pendiente' }, usgs: { estado: 'pendiente' } }, desdeCache: null,
    cfg: { umbral: 3.5, perfil: 'colombia' }, sonido: false, vibrar: false, notif: false,
    limite: 40, vista: 'avisos', filtro: { alcance: 'perfil', fuente: 'todas' }, sel: null, creada: false,
    focoPrevio: null, marcador: null, audio: null, timer: null,
  };

  /* ------------------------------------------------------------------ geo */
  function distKm(lat1, lon1, lat2, lon2) {
    const R = 6371.0088, r = Math.PI / 180;
    const a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  /* Contorno SIMPLIFICADO de Colombia continental [lon, lat] (≈ 45 vértices,
     error de decenas de km en las fronteras). Solo decide la etiqueta COLOMBIA
     cuando el texto del lugar no lo dice; se rotula como aproximado. */
  const COLOMBIA = [[-77.37, 8.67], [-76.9, 8.1], [-76.2, 9.3], [-75.6, 10.4], [-74.8, 11.1], [-74.2, 11.3], [-73.3, 11.3], [-72.2, 12.0],
    [-71.3, 12.4], [-71.1, 11.6], [-72.25, 11.1], [-72.9, 10.4], [-73.0, 9.2], [-72.6, 8.6], [-72.4, 7.9], [-71.0, 7.0], [-70.1, 7.0],
    [-69.4, 6.1], [-67.8, 6.2], [-67.5, 5.5], [-67.8, 4.5], [-67.3, 3.4], [-67.8, 2.8], [-67.2, 2.0], [-66.9, 1.2], [-67.1, 1.1],
    [-68.2, 1.7], [-69.8, 1.7], [-69.4, 0.7], [-70.0, 0.6], [-70.0, -0.2], [-69.4, -1.1], [-69.9, -4.2], [-70.7, -3.8], [-72.0, -2.4],
    [-73.6, -1.3], [-74.8, -0.2], [-75.6, 0.0], [-76.4, 0.4], [-77.4, 0.8], [-78.8, 1.4], [-78.6, 2.5], [-77.6, 3.6], [-77.1, 3.9],
    [-77.4, 5.5], [-77.5, 6.6], [-77.9, 7.2]];
  function dentro(lon, lat, pol) {
    let d = false;
    for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
      const [xi, yi] = pol[i], [xj, yj] = pol[j];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) d = !d;
    }
    return d;
  }
  const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  function enColombia(e) {
    const p = sinTildes(e.lugar);
    if (p.includes('COLOMBIA')) return true;
    if (/ECUADOR|VENEZUELA|PANAMA|PERU|BRA[ZS]IL|COSTA RICA|NICARAGUA|CARIBBEAN|CARIBE/.test(p)) return false;
    return dentro(e.lon, e.lat, COLOMBIA);
  }

  /* ------------------------------------------------------ clasificación */
  const ALCANCES = {
    cerca: 'CERCA DE CARTAGO', region: 'REGIÓN', colombia: 'COLOMBIA', global: 'GLOBAL RELEVANTE', otro: 'OTRO LUGAR',
  };
  const NIVELES = {
    info: { txt: 'INFORMATIVO', color: '#38bdf8', forma: '<circle cx="12" cy="12" r="9"/>' },
    adv: { txt: 'ADVERTENCIA', color: '#f59e0b', forma: '<path d="M12 2 L22 12 L12 22 L2 12 Z"/>' },
    crit: { txt: 'CRÍTICO', color: '#f87171', forma: '<path d="M12 2 L23 21 H1 Z"/>' },
  };
  const icono = (n) => `<svg class="ca-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="${NIVELES[n].color}" stroke="#0b1620" stroke-width="1.5">${NIVELES[n].forma}</g></svg>`;

  function clasificar(e) {
    e.dist = distKm(CARTAGO.lat, CARTAGO.lon, e.lat, e.lon);
    e.colombia = enColombia(e);
    e.alcance = e.dist <= 100 ? 'cerca' : e.dist <= 300 ? 'region' : e.colombia ? 'colombia' : e.mag >= 6.5 ? 'global' : 'otro';
    const d = e.dist, m = e.mag;
    if ((d <= 100 && m >= 6.0) || (d <= 300 && m >= 6.5)) e.nivel = 'crit';
    else if ((d <= 100 && m >= 4.5) || (d <= 300 && m >= 5.5) || (e.colombia && m >= 6.0) || (e.alcance === 'global' && m >= 7.5)) e.nivel = 'adv';
    else e.nivel = 'info';
    return e;
  }
  /** ¿El evento entra en el perfil y supera el umbral? (umbral inclusivo) */
  function relevante(e) {
    if (!(e.mag >= st.cfg.umbral)) return false;
    if (st.cfg.perfil === 'cerca') return e.alcance === 'cerca';
    if (st.cfg.perfil === 'mundo') return true;
    return e.alcance !== 'otro';
  }

  /* ------------------------------------------------------------ lectores */
  const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
  function leerSGC(js) {
    return ((js && js.features) || []).map((f) => {
      const p = f.properties || {}, g = (f.geometry || {}).coordinates || [];
      const lat = num(g[0]), lon = num(g[1]);      // ← el SGC entrega [lat, lon, prof]
      let iso = String(p.utcTime || '').trim().replace(' ', 'T');
      if (/T\d{2}:\d{2}$/.test(iso)) iso += ':00';
      if (iso && !/[Zz]$/.test(iso)) iso += 'Z';
      return {
        id: String(f.id || ''), t: iso ? Date.parse(iso) : NaN, mag: num(p.mag), lat, lon,
        prof: Math.abs(Number.isFinite(num(g[2])) ? num(g[2]) : NaN), lugar: String(p.place || 'Colombia').trim(),
        tipoMag: String(p.magType || '').trim(), fuentes: ['SGC'], idSGC: String(f.id || ''),
        estadoSGC: p.status || 'automatic', cercanos: p.closerTowns || '', precision: 'minuto',
        actualizado: p.updated ? Date.parse(String(p.updated).replace(' ', 'T') + '-05:00') : NaN,
      };
    }).filter((e) => e.id && [e.t, e.mag, e.lat, e.lon].every(Number.isFinite));
  }
  function leerUSGS(js) {
    return ((js && js.features) || []).map((f) => {
      const p = f.properties || {}, g = (f.geometry || {}).coordinates || [];
      return {
        id: String(f.id || ''), t: num(p.time), mag: num(p.mag), lat: num(g[1]), lon: num(g[0]), prof: num(g[2]),
        lugar: String(p.place || 'sin localidad'), tipoMag: p.magType || '', fuentes: ['USGS'], idUSGS: String(f.id || ''),
        urlUSGS: /^https:\/\/earthquake\.usgs\.gov\//.test(p.url || '') ? p.url : null, estadoUSGS: p.status || '',
        precision: 'segundo', actualizado: num(p.updated),
      };
    }).filter((e) => e.id && [e.t, e.mag, e.lat, e.lon].every(Number.isFinite));
  }
  /** Huella común SGC/USGS: < 50 km y |Δt| ≤ 60 s (SGC al centro de su minuto). */
  function mismoEvento(s, u) {
    return Math.abs(u.t - (s.t + 30000)) <= 60000 && distKm(s.lat, s.lon, u.lat, u.lon) < 50;
  }
  function fusionar(sgc, usgs) {
    const porId = new Map();
    usgs.forEach((u) => porId.set(u.id, u));          // el regional y el mundial se solapan
    const libres = [...porId.values()];
    const out = sgc.map((s) => ({ ...s }));
    let duplicados = 0;
    for (const u of libres) {
      const s = out.find((x) => x.fuentes[0] === 'SGC' && !x.idUSGS && mismoEvento(x, u));
      if (s) {
        Object.assign(s, { idUSGS: u.idUSGS, urlUSGS: u.urlUSGS, magUSGS: u.mag, fuentes: ['SGC', 'USGS'] });
        duplicados++;
      } else out.push(u);
    }
    out.forEach(clasificar);
    out.sort((a, b) => b.t - a.t);
    return { eventos: out, duplicados };
  }

  /* -------------------------------------------------------------- red */
  async function traer(url) {
    const c = new AbortController();
    const tm = setTimeout(() => c.abort(), ESPERA_MS);
    try {
      const r = await fetch(url, { signal: c.signal, cache: 'no-store' });
      let js = null; try { js = await r.json(); } catch { /* cuerpo no JSON */ }
      return { r, js };
    } finally { clearTimeout(tm); }
  }

  async function sondear() {
    if (st.cargando) return;
    st.cargando = true; st.ultimoSondeo = Date.now();
    pintarEstado();
    const ahora = Date.now();
    const [rs, rr, rm] = await Promise.allSettled([traer(URL_SGC), traer(urlUsgsRegion()), traer(URL_USGS_MUNDO)]);
    let sgc = [], usgs = [];
    // --- SGC
    if (rs.status === 'fulfilled' && rs.value.r.ok) {
      const h = rs.value.r.headers;
      sgc = leerSGC(rs.value.js);
      st.fuentes.sgc = {
        estado: h.get('X-SGC-Origen') === 'cache-vencida' ? 'vencida' : 'ok', origen: h.get('X-SGC-Origen') || 'sgc',
        edad: Number(h.get('X-SGC-Edad')), obtenido: Number(h.get('X-SGC-Obtenido')) || ahora, n: sgc.length,
      };
    } else {
      const v = rs.status === 'fulfilled' ? rs.value : null;
      st.fuentes.sgc = { estado: 'error', detalle: v ? `${v.js?.detalle || v.js?.error || 'HTTP ' + v.r.status}` : motivo(rs.reason), obtenido: ahora };
    }
    // --- USGS (regional + mundial)
    const partes = [rr, rm].filter((x) => x.status === 'fulfilled' && x.value.r.ok);
    partes.forEach((x) => { usgs = usgs.concat(leerUSGS(x.value.js)); });
    st.fuentes.usgs = partes.length
      ? { estado: partes.length === 2 ? 'ok' : 'parcial', obtenido: ahora, n: new Set(usgs.map((u) => u.id)).size }
      : { estado: 'error', detalle: motivo(rr.reason || rm.reason) || 'sin respuesta', obtenido: ahora };

    if (!sgc.length && !partes.length && st.fuentes.sgc.estado === 'error') {
      // Sin conexión: se conserva lo último guardado, con su antigüedad.
      if (!st.eventos.length) cargarCache();
    } else {
      const f = fusionar(sgc, usgs);
      st.eventos = f.eventos; st.duplicados = f.duplicados; st.desdeCache = null;
      detectar(st.fuentes.sgc.estado === 'vencida');
      if (sgc.length || st.fuentes.sgc.estado === 'ok') st.sembradas.add('SGC');
      if (partes.length) st.sembradas.add('USGS');
      guardarCache();
    }
    st.cargando = false;
    pintarEstado();
    if (abierta()) pintar();
  }
  const motivo = (e) => (e ? (e.name === 'AbortError' ? `sin respuesta en ${ESPERA_MS / 1000} s` : (e.message || String(e))) : '');

  /** Nuevos avisos: compara con los «vistos». La primera respuesta de CADA fuente
      en la sesión solo siembra (así, si el SGC vuelve tras una caída, no inunda). */
  function detectar(sgcVencido) {
    const ahora = Date.now();
    for (const e of st.eventos) {
      const ids = [e.idSGC, e.idUSGS].filter(Boolean);
      const previo = st.hist.find((a) => !a.test && ids.some((i) => a.ids.includes(i)));
      if (previo) {                                   // revisión de la agencia: actualizar sin re-avisar
        if (previo.mag !== e.mag || previo.lat !== e.lat || previo.lon !== e.lon) {
          Object.assign(previo, aviso(e, previo), { revision: (previo.revision || 0) + 1, revisado: true, nuevo: previo.nuevo });
          emitir('revisado', previo);
        }
        ids.forEach((i) => st.vistos.add(i));
        continue;
      }
      const visto = ids.some((i) => st.vistos.has(i));
      ids.forEach((i) => st.vistos.add(i));
      if (visto || e.fuentes.some((f) => !st.sembradas.has(f)) || !relevante(e)) continue;
      if (sgcVencido && e.fuentes.length === 1 && e.fuentes[0] === 'SGC') continue;
      if (ahora - e.t > 24 * 3600e3) continue;          // publicado tarde: queda en la lista, sin aviso
      const a = aviso(e);
      st.hist.unshift(a);
      notificar(a, ahora - e.t <= 30 * 60e3);
    }
    st.hist = st.hist.slice(0, MAX);
    guardarHist();
  }
  function aviso(e, base = {}) {
    return {
      ...base, ids: [e.idSGC, e.idUSGS].filter(Boolean), id: e.id, t: e.t, mag: e.mag, lat: e.lat, lon: e.lon,
      prof: e.prof, lugar: e.lugar, fuentes: e.fuentes, urlUSGS: e.urlUSGS || null, precision: e.precision,
      alcance: e.alcance, nivel: e.nivel, dist: e.dist, colombia: e.colombia, estadoSGC: e.estadoSGC || null,
      avisadoEn: base.avisadoEn || Date.now(), nuevo: base.nuevo ?? true, test: !!base.test, revision: base.revision || 0,
    };
  }

  /* ------------------------------------------------- avisar (con permiso) */
  function notificar(a, reciente) {
    emitir(a.test ? 'simulacion' : 'nuevo', a);
    const txt = `${a.test ? 'SIMULACIÓN · ' : ''}${NIVELES[a.nivel].txt}: sismo M ${nf(a.mag)} · ${a.lugar} · a ${Math.round(a.dist)} km de Cartago`;
    toast(`🔔 ${txt}`);
    if (!reciente) return;
    if (st.sonido) tono(a.nivel);
    if (st.vibrar && navigator.vibrate) navigator.vibrate(a.nivel === 'crit' ? [400, 200, 400, 200, 400] : a.nivel === 'adv' ? [300, 150, 300] : [200]);
    if (st.notif && !a.test && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification('Cartago Viva · sismo publicado', { body: `${txt}. Evento ya ocurrido; no es alerta temprana. Fuente: ${a.fuentes.join(' + ')}.`, tag: a.id });
        n.onclick = () => { window.focus(); abrir('avisos'); seleccionar(a.id, 'hist'); };
      } catch { /* algunos móviles exigen service worker */ }
    }
  }
  function tono(nivel) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      st.audio = st.audio || new AC();
      const c = st.audio; if (c.state === 'suspended') c.resume();
      const notas = nivel === 'crit' ? [880, 660, 880] : nivel === 'adv' ? [560, 720] : [440];
      notas.forEach((f, i) => {
        const t = c.currentTime + i * 0.22, o = c.createOscillator(), g = c.createGain();
        o.frequency.value = f; g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(0.14, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.2);
        o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.22);
      });
    } catch { /* sin audio */ }
  }
  function emitir(tipo, aviso) {
    window.dispatchEvent(new CustomEvent('cv360:aviso', { detail: { tipo, aviso, nuevos: contarNuevos() } }));
  }
  const contarNuevos = () => st.hist.filter((a) => a.nuevo).length;

  /* ---------------------------------------------------------- persistencia */
  function cargarCfg() {
    try {
      const c = JSON.parse(localStorage.getItem(LS_CFG) || '{}');
      if ([2.5, 3, 3.5, 4, 4.5, 5, 6].includes(+c.umbral)) st.cfg.umbral = +c.umbral;
      if (['cerca', 'colombia', 'mundo'].includes(c.perfil)) st.cfg.perfil = c.perfil;
    } catch { /* valores por defecto */ }
  }
  const guardarCfg = () => { try { localStorage.setItem(LS_CFG, JSON.stringify({ schemaVersion: ESQUEMA, ...st.cfg })); } catch { /* lleno */ } };
  /** Lee el historial validando cada elemento; descarta simulaciones y corruptos. */
  function cargarHist() {
    let items = [];
    try {
      const raw = JSON.parse(localStorage.getItem(LS_HIST) || 'null');
      items = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.items) ? raw.items : []);
    } catch { items = []; }
    const vistos = new Set();
    st.hist = items.filter((a) => a && !a.test && typeof a.id === 'string' && [a.t, a.mag, a.lat, a.lon].every((v) => Number.isFinite(+v)))
      .map((a) => {
        const e = clasificar({ lat: +a.lat, lon: +a.lon, mag: +a.mag, lugar: String(a.lugar || 'sin localidad') });
        return { ...a, t: +a.t, mag: +a.mag, lat: +a.lat, lon: +a.lon, ids: Array.isArray(a.ids) ? a.ids.map(String) : [a.id],
          fuentes: Array.isArray(a.fuentes) && a.fuentes.length ? a.fuentes.map(String) : ['fuente no registrada'],
          lugar: e.lugar, dist: e.dist, alcance: e.alcance, nivel: e.nivel, colombia: e.colombia, nuevo: !!a.nuevo, test: false };
      })
      .filter((a) => (vistos.has(a.id) ? false : vistos.add(a.id)))
      .sort((a, b) => b.t - a.t).slice(0, MAX);
    st.hist.forEach((a) => a.ids.forEach((i) => st.vistos.add(i)));
    guardarHist();
  }
  function guardarHist() {
    try { localStorage.setItem(LS_HIST, JSON.stringify({ schemaVersion: ESQUEMA, savedAt: Date.now(), items: st.hist.filter((a) => !a.test) })); } catch { /* lleno */ }
  }
  /** Copia de los últimos eventos para consultar sin conexión (≈ 30 kB). */
  function guardarCache() {
    try { localStorage.setItem(LS_CACHE, JSON.stringify({ schemaVersion: ESQUEMA, savedAt: Date.now(), eventos: st.eventos.slice(0, 200) })); } catch { /* lleno */ }
  }
  function cargarCache() {
    try {
      const c = JSON.parse(localStorage.getItem(LS_CACHE) || 'null');
      if (c && Array.isArray(c.eventos)) {
        st.eventos = c.eventos.filter((e) => [e.t, e.mag, e.lat, e.lon].every(Number.isFinite)).map(clasificar);
        st.desdeCache = c.savedAt;
      }
    } catch { /* sin copia */ }
  }

  /* ------------------------------------------------------------- tiempo */
  const fmtHora = (t) => new Date(t).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function hace(t) {
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 90) return 'hace 1 min';
    if (s < 3600) return `hace ${Math.round(s / 60)} min`;
    if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
    return `hace ${Math.round(s / 86400)} d`;
  }

  /* ================================================================ UI */
  const abierta = () => $('caFondo') && !$('caFondo').hidden;
  function crear() {
    if (st.creada) return;
    st.creada = true;
    const d = document.createElement('div');
    d.className = 'ca-fondo'; d.id = 'caFondo'; d.hidden = true;
    d.innerHTML = `
      <div class="ca-ventana" role="dialog" aria-modal="true" aria-labelledby="caTit">
        <header class="ca-cab">
          <div class="ca-cab-txt"><h2 id="caTit"><span aria-hidden="true">🔔</span> Centro de avisos</h2>
          <p>Sismos <b>ya ocurridos y publicados</b> · clima <b>pronosticado</b></p></div>
          <button type="button" class="ca-cerrar" id="caCerrar" aria-label="Cerrar el centro de avisos">✕</button>
        </header>
        <p class="ca-etica">Informa eventos que ya ocurrieron y fueron publicados por las agencias. <b>No predice sismos, no es alerta temprana ni estima daños.</b>
          Fuentes oficiales: <a href="${URL_SGC_WEB}" target="_blank" rel="noopener">SGC</a>, UNGRD e <a href="${URL_IDEAM}" target="_blank" rel="noopener">IDEAM</a>. Emergencias: <b>123</b>.</p>
        <div class="ca-estado" id="caEstado" aria-live="polite"></div>
        <nav class="ca-tabs" role="tablist" aria-label="Secciones del centro de avisos">
          <button type="button" role="tab" id="caTab-avisos" data-v="avisos">Avisos <span class="ca-num" id="caNum"></span></button>
          <button type="button" role="tab" id="caTab-sismos" data-v="sismos">Sismos<span class="ca-largo"> publicados</span></button>
          <button type="button" role="tab" id="caTab-clima" data-v="clima">Clima</button>
          <button type="button" role="tab" id="caTab-config" data-v="config" aria-label="Configuración"><span class="ca-largo">Configuración</span><span class="ca-corto" aria-hidden="true">Ajustes</span></button>
        </nav>
        <div class="ca-cuerpo" id="caCuerpo">
          <section class="ca-lista" id="caLista" role="tabpanel" tabindex="-1"></section>
          <aside class="ca-detalle" id="caDetalle" aria-live="polite"></aside>
        </div>
      </div>`;
    document.body.appendChild(d);
    $('caCerrar').onclick = cerrar;
    d.addEventListener('click', (ev) => { if (ev.target === d) cerrar(); });
    d.querySelector('.ca-tabs').addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-v]'); if (b) { st.vista = b.dataset.v; st.sel = null; st.limite = 40; pintar(); $('caLista').focus(); }
    });
    d.addEventListener('keydown', teclado);
    $('caCuerpo').addEventListener('click', clicCuerpo);
    $('caCuerpo').addEventListener('change', cambioCuerpo);
  }
  function teclado(ev) {
    if (ev.key === 'Escape') { ev.stopPropagation(); if (st.sel && estrecho()) { st.sel = null; pintar(); } else cerrar(); return; }
    if (ev.key !== 'Tab') return;
    const f = [...$('caFondo').querySelectorAll('button, a[href], select, input, [tabindex="0"]')].filter((x) => x.offsetParent !== null && !x.disabled);
    if (!f.length) return;
    if (ev.shiftKey && document.activeElement === f[0]) { ev.preventDefault(); f[f.length - 1].focus(); }
    else if (!ev.shiftKey && document.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
  }
  const estrecho = () => matchMedia('(max-width: 900px)').matches;

  function abrir(vista) {
    crear();
    if (vista && ['avisos', 'sismos', 'clima', 'config'].includes(vista)) st.vista = vista;
    st.focoPrevio = document.activeElement;
    $('caFondo').hidden = false;
    // Rendimiento: el contenido se pinta en el cuadro siguiente para que abrir
    // no sume a la misma tarea la creación del DOM y el cálculo de estilos.
    requestAnimationFrame(() => {
      pintarEstado(); pintar();
      $('caCerrar').focus({ preventScroll: true });
      if (!st.eventos.length && !st.cargando) sondear();
    });
  }
  function cerrar() {
    if (!abierta()) return;
    $('caFondo').hidden = true;
    st.focoPrevio?.focus?.();
  }

  function pintarEstado() {
    const el = $('caEstado'); if (!el) return;
    const f = st.fuentes;
    const sgc = f.sgc.estado === 'ok' ? `<span class="ca-ok">SGC ✓</span> ${f.sgc.n} eventos (5 días) · dato de ${hace(f.sgc.obtenido - (Number.isFinite(f.sgc.edad) ? f.sgc.edad * 1000 : 0))}${f.sgc.origen === 'cache' ? ' (copia del puente)' : ''}`
      : f.sgc.estado === 'vencida' ? `<span class="ca-mal">SGC: copia vencida</span> (${Math.round((f.sgc.edad || 0) / 60)} min) — no se avisa como novedad`
        : f.sgc.estado === 'error' ? `<span class="ca-mal">SGC no disponible</span>: ${esc(f.sgc.detalle)}.${f.usgs.estado === 'ok' || f.usgs.estado === 'parcial' ? ' Se usa el respaldo USGS.' : ''}`
          : 'SGC: consultando…';
    const usgs = f.usgs.estado === 'ok' || f.usgs.estado === 'parcial' ? `<span class="ca-ok">USGS ✓</span> ${f.usgs.n} eventos${f.usgs.estado === 'parcial' ? ' (respuesta parcial)' : ''} · ${hace(f.usgs.obtenido)}`
      : f.usgs.estado === 'error' ? `<span class="ca-mal">USGS no disponible</span>: ${esc(f.usgs.detalle)}` : 'USGS: consultando…';
    const sinRed = f.sgc.estado === 'error' && f.usgs.estado === 'error';
    el.innerHTML = `${sinRed ? `<p class="ca-sinred" role="status">📴 <b>Sin conexión con las agencias.</b> ${st.desdeCache ? `Se muestran los últimos datos guardados en este equipo (${fmtHora(st.desdeCache)}, ${hace(st.desdeCache)}).` : 'No hay datos guardados todavía.'} Ante un sismo fuerte siga las instrucciones de la UNGRD y llame al 123.</p>` : ''}
      <span>${sgc}</span><span>${usgs}</span>${st.duplicados ? `<span>${st.duplicados} evento(s) unidos SGC + USGS</span>` : ''}
      <button type="button" class="ca-btn ca-btn-sec" id="caRefrescar" ${st.cargando ? 'disabled' : ''}>${st.cargando ? 'Consultando…' : '↻ Actualizar'}</button>`;
    $('caRefrescar').onclick = () => sondear();
    const n = contarNuevos();
    if ($('caNum')) $('caNum').textContent = n ? String(n) : '';
  }

  function pintar() {
    if (!abierta()) return;
    ['avisos', 'sismos', 'clima', 'config'].forEach((v) => {
      const b = $(`caTab-${v}`); b.setAttribute('aria-selected', String(st.vista === v)); b.tabIndex = st.vista === v ? 0 : -1;
    });
    $('caLista').setAttribute('aria-labelledby', `caTab-${st.vista}`);
    const cuerpo = $('caCuerpo');
    cuerpo.classList.toggle('ca-con-detalle', !!st.sel);
    cuerpo.classList.toggle('ca-ancho', st.vista === 'clima' || st.vista === 'config');
    const L = $('caLista');
    if (st.vista === 'avisos') L.innerHTML = vistaLista(st.hist, 'hist');
    else if (st.vista === 'sismos') L.innerHTML = vistaLista(st.eventos, 'ev');
    else if (st.vista === 'clima') L.innerHTML = vistaClima();
    else L.innerHTML = vistaConfig();
    $('caDetalle').innerHTML = st.sel ? vistaDetalle() : (st.vista === 'avisos' || st.vista === 'sismos'
      ? '<p class="ca-vacio">Elija un evento de la lista para ver su detalle, su fuente y su ubicación en el mapa.</p>' : '');
    pintarEstado();
  }

  function filtrar(lista) {
    const f = st.filtro;
    return lista.filter((e) => (f.alcance === 'todos' ? true : f.alcance === 'perfil' ? relevante(e) : e.alcance === f.alcance)
      && (f.fuente === 'todas' ? true : f.fuente === 'ambas' ? e.fuentes.length > 1 : e.fuentes.includes(f.fuente)));
  }
  function vistaLista(base, tipo) {
    const todos = filtrar(base), lista = todos.slice(0, st.limite);
    const filtros = `<div class="ca-filtros">
        <label>Alcance <select id="caFAlc">${[['perfil', 'Según mi perfil y umbral'], ['todos', 'Todos'], ...Object.entries(ALCANCES)]
          .map(([k, v]) => `<option value="${k}" ${st.filtro.alcance === k ? 'selected' : ''}>${k === 'perfil' || k === 'todos' ? v : v.charAt(0) + v.slice(1).toLowerCase()}</option>`).join('')}</select></label>
        <label>Fuente <select id="caFFue">${[['todas', 'Todas'], ['SGC', 'SGC'], ['USGS', 'USGS'], ['ambas', 'SGC + USGS (unidos)']]
          .map(([k, v]) => `<option value="${k}" ${st.filtro.fuente === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      </div>`;
    const intro = tipo === 'hist'
      ? `<p class="ca-nota">Avisos de esta y otras sesiones (máx. ${MAX}). La primera consulta de cada sesión no avisa del histórico. ${st.hist.some((a) => a.nuevo) ? '<button type="button" class="ca-btn ca-btn-sec" data-acc="leidos">Marcar todos como leídos</button>' : ''}</p>`
      : `<p class="ca-nota">${base.length} eventos de los últimos 5 días (SGC) y 7 días (USGS), sin duplicados. Umbral: M ≥ ${nf(st.cfg.umbral)}.</p>`;
    if (!lista.length) {
      return filtros + intro + `<p class="ca-vacio">${tipo === 'hist'
        ? 'Sin avisos por ahora. Llegan cuando las agencias publican un sismo nuevo que cumple su perfil. Puede probar con «Simulación» en Configuración.'
        : (st.cargando ? 'Consultando las agencias…' : 'Ningún evento cumple el filtro.')}</p>`;
    }
    return filtros + intro + `<ul class="ca-items">${lista.map((e) => {
      const n = NIVELES[e.nivel];
      return `<li><button type="button" class="ca-item ca-n-${e.nivel} ${st.sel && st.sel.id === e.id ? 'ca-sel' : ''}" data-id="${esc(e.id)}" data-tipo="${tipo}"
          aria-label="${esc(`${n.txt}. Magnitud ${nf(e.mag)}, ${e.lugar}, a ${Math.round(e.dist)} kilómetros de Cartago, ${hace(e.t)}${e.nuevo && tipo === 'hist' ? ', sin leer' : ''}`)}">
        ${icono(e.nivel)}
        <span class="ca-mag">M ${nf(e.mag)}</span>
        <span class="ca-txt"><b>${esc(e.lugar)}</b>
          <small>${n.txt} · ${ALCANCES[e.alcance]} · ${Math.round(e.dist)} km · ${hace(e.t)} · ${esc(e.fuentes.join(' + '))}${e.test ? ' · <em>SIMULACIÓN</em>' : ''}${e.revisado ? ' · dato revisado' : ''}</small></span>
        ${e.nuevo && tipo === 'hist' ? '<span class="ca-punto" aria-hidden="true">nuevo</span>' : ''}
      </button></li>`;
    }).join('')}</ul>${todos.length > lista.length ? `<button type="button" class="ca-btn ca-btn-sec ca-mas" data-acc="mas">Mostrar ${Math.min(40, todos.length - lista.length)} más (de ${todos.length})</button>` : ''}`;
  }

  function buscar(id, tipo) {
    return (tipo === 'hist' ? st.hist : st.eventos).find((e) => e.id === id) || null;
  }
  function seleccionar(id, tipo) {
    const e = buscar(id, tipo); if (!e) return;
    st.sel = { id, tipo };
    if (tipo === 'hist' && e.nuevo) { e.nuevo = false; guardarHist(); emitir('leido', e); }
    pintar();
    const d = $('caDetalle'); d.scrollTop = 0; d.querySelector('h3')?.focus();
  }

  function vistaDetalle() {
    const e = buscar(st.sel.id, st.sel.tipo);
    if (!e) return '<p class="ca-vacio">El evento ya no está en la lista.</p>';
    const n = NIVELES[e.nivel];
    const fuente = e.fuentes.map((f) => (f === 'SGC' ? `SGC (oficial, ${esc(e.estadoSGC || 'estado no informado')}; hora publicada al minuto)` : f === 'USGS'
      ? `USGS${e.urlUSGS ? ` — <a href="${esc(e.urlUSGS)}" target="_blank" rel="noopener">ficha del evento</a>` : ''}` : esc(f))).join(' · ');
    const ss = typeof SenaSegura !== 'undefined' && e.alcance === 'cerca' && (e.nivel === 'adv' || e.nivel === 'crit');
    return `<button type="button" class="ca-btn ca-btn-sec ca-volver" data-acc="volver">← Volver a la lista</button>
      <h3 tabindex="-1">M ${nf(e.mag)} · ${esc(e.lugar)}</h3>
      ${e.test ? '<p class="ca-sim">SIMULACIÓN: evento ficticio para probar el centro de avisos. No ocurrió.</p>' : ''}
      <p class="ca-nivel ca-n-${e.nivel}" style="--ca-c:${n.color}">${icono(e.nivel)}<b>${n.txt}</b><span>${ALCANCES[e.alcance]}</span></p>
      <dl class="ca-datos">
        <div><dt>Ocurrió</dt><dd>${fmtHora(e.t)} (hora de Colombia) · ${hace(e.t)}</dd></div>
        <div><dt>Distancia a Cartago</dt><dd>${nf(e.dist, 0)} km (epicentral, Haversine)</dd></div>
        <div><dt>Profundidad</dt><dd>${Number.isFinite(e.prof) ? nf(e.prof, 0) + ' km' : 'no informada'}</dd></div>
        <div><dt>Magnitud</dt><dd>${nf(e.mag)}${e.tipoMag ? ` (${esc(e.tipoMag)})` : ''}${Number.isFinite(e.magUSGS) && e.magUSGS !== e.mag ? ` · USGS: ${nf(e.magUSGS)}` : ''}</dd></div>
        <div><dt>Fuente</dt><dd>${fuente}</dd></div>
        ${e.cercanos ? `<div><dt>Municipios cercanos (SGC)</dt><dd>${esc(e.cercanos)}</dd></div>` : ''}
        ${e.revisado ? `<div><dt>Revisión</dt><dd>La agencia revisó el dato ${e.revision} vez/veces.</dd></div>` : ''}
      </dl>
      <p class="ca-nota">Nivel: criterio de la app por magnitud y distancia; <b>no estima sacudida ni daños</b>. ${e.colombia && e.alcance === 'colombia' ? 'La ubicación en Colombia se decide por el texto de la agencia o un contorno aproximado.' : ''}</p>
      <div class="ca-acciones">
        <button type="button" class="ca-btn" data-acc="mapa">🗺️ Ver en el mapa</button>
        ${ss ? `<button type="button" class="ca-btn ca-btn-ss" data-acc="senasegura">🤟 Ver en modo visual accesible</button>` : ''}
        <a class="ca-btn ca-btn-sec" href="${e.urlUSGS ? esc(e.urlUSGS) : URL_SGC_WEB}" target="_blank" rel="noopener">Fuente oficial ↗</a>
      </div>
      ${ss ? '<p class="ca-nota">SeñaSegura abre su explicación en lectura fácil; su alerta visual es una <b>demostración</b>, no una alerta oficial.</p>' : ''}`;
  }

  /* ------------------------------------------------------- clima (pronóstico) */
  /** Avisos educativos de un día. Umbrales con su fuente o rotulados. */
  function avisosDia(d, i) {
    const out = [];
    const v = (k) => (d.daily[k] ? Number(d.daily[k][i]) : NaN);
    const uv = v('uv_index_max'), tmax = v('temperature_2m_max'), lluvia = v('precipitation_sum'), prob = v('precipitation_probability_max'), raf = v('wind_gusts_10m_max');
    if (uv >= 6) {
      const cat = uv >= 11 ? 'extremo' : uv >= 8 ? 'muy alto' : 'alto';
      out.push({ n: uv >= 8 ? 'adv' : 'info', t: `Radiación UV ${cat}`, val: `índice UV máx. ${nf(uv)}`, r: 'Protector solar, gorra y sombra entre 10 a. m. y 3 p. m.', f: `Categorías de la OMS (alto 6-7, muy alto 8-10, extremo ≥ 11)`, url: URL_OMS_UV });
    }
    if (tmax >= 32) out.push({ n: tmax >= 35 ? 'adv' : 'info', t: tmax >= 35 ? 'Calor muy fuerte' : 'Calor', val: `máxima ${nf(tmax)} °C`, r: 'Agua a la mano, ropa clara, evite ejercicio intenso al mediodía.', f: 'Umbral educativo de la app (32 y 35 °C)' });
    if (lluvia >= 20) out.push({ n: lluvia >= 50 ? 'adv' : 'info', t: lluvia >= 50 ? 'Lluvia muy fuerte' : 'Lluvia fuerte', val: `${nf(lluvia)} mm en el día${Number.isFinite(prob) ? ` · probabilidad ${nf(prob, 0)} %` : ''}`, r: 'Atención a quebradas y al río; no cruce corrientes.', f: 'Umbral educativo de la app (20 y 50 mm/día)' });
    if (raf >= 39) out.push({ n: raf >= 62 ? 'adv' : 'info', t: raf >= 62 ? 'Ráfagas de temporal' : 'Ráfagas fuertes', val: `ráfaga máx. ${nf(raf, 0)} km/h`, r: 'Asegure tejas y objetos sueltos; aléjese de árboles y vallas.', f: 'Escala de Beaufort (OMM): 6 «viento fuerte» desde 39 km/h, 8 «temporal» desde 62 km/h; aplicada a ráfagas como referencia educativa' });
    return out;
  }
  function vistaClima() {
    const c = typeof Datos !== 'undefined' && Datos.estado.clima ? Datos.estado.clima.Cartago : null;
    const cab = `<p class="ca-nota"><span class="ca-etq">Pronóstico · Open-Meteo</span> Avisos <b>educativos</b> para Cartago a partir del modelo. El aviso oficial lo emite el
      <a href="${URL_IDEAM}" target="_blank" rel="noopener">IDEAM</a>; ante emergencias, la UNGRD y el 123.</p>`;
    if (!c || !c.daily || !Array.isArray(c.daily.time)) return cab + '<p class="ca-vacio">Sin datos del pronóstico (sin conexión o todavía cargando). Intente de nuevo en un momento.</p>';
    const hoy = typeof Datos !== 'undefined' ? Datos.hoyISO() : new Date().toISOString().slice(0, 10);
    const i0 = c.daily.time.indexOf(hoy);
    if (i0 < 0) return cab + '<p class="ca-vacio">El pronóstico guardado no incluye el día de hoy.</p>';
    const nombres = ['Hoy', 'Mañana', 'Pasado mañana'];
    const dias = [0, 1, 2].filter((k) => i0 + k < c.daily.time.length).map((k) => {
      const av = avisosDia(c, i0 + k);
      const fecha = new Date(c.daily.time[i0 + k] + 'T12:00:00-05:00').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'America/Bogota' });
      return `<article class="ca-dia"><h3>${nombres[k]} <small>${fecha}</small></h3>
        ${av.length ? `<ul class="ca-clima">${av.map((a) => `<li class="ca-n-${a.n}">${icono(a.n)}<div><b>${NIVELES[a.n].txt} · ${a.t}</b> <span>${a.val}</span>
          <p>${a.r}</p><small>Umbral: ${a.url ? `<a href="${a.url}" target="_blank" rel="noopener">${a.f}</a>` : a.f}</small></div></li>`).join('')}</ul>`
          : '<p class="ca-tranq">Sin avisos educativos: el pronóstico no supera los umbrales.</p>'}</article>`;
    }).join('');
    const cur = c.current || {};
    const ahora = Number.isFinite(cur.precipitation) && cur.precipitation >= 7.6
      ? `<p class="ca-nota ca-n-adv">${icono('adv')} El modelo indica ${nf(cur.precipitation)} mm en el intervalo actual (${Math.round((cur.interval || 900) / 60)} min): intensidad de aguacero si se mantiene (≥ 7,6 mm/h, escala de uso común).</p>` : '';
    return cab + ahora + `<div class="ca-dias">${dias}</div>`;
  }

  /* --------------------------------------------------------- configuración */
  function vistaConfig() {
    const perm = 'Notification' in window ? Notification.permission : 'no-soportado';
    const tog = (id, on, txt, extra = '') => `<button type="button" class="ca-tog" id="${id}" aria-pressed="${on}" ${extra}><span class="ca-tog-i" aria-hidden="true">${on ? '●' : '○'}</span> ${txt}: <b>${on ? 'activado' : 'apagado'}</b></button>`;
    return `<div class="ca-config">
      <fieldset><legend>Qué me avisa</legend>
        <label class="ca-campo">Umbral de magnitud <select id="caUmbral">${[2.5, 3, 3.5, 4, 4.5, 5, 6].map((u) => `<option value="${u}" ${st.cfg.umbral === u ? 'selected' : ''}>M ≥ ${nf(u)}${u === 3.5 ? ' (recomendado)' : ''}</option>`).join('')}</select></label>
        <div class="ca-radios" role="radiogroup" aria-label="Perfil">
          ${[['cerca', 'Cerca de Cartago', 'hasta 100 km'], ['colombia', 'Colombia y región', 'cerca, región ≤ 300 km, Colombia y globales M ≥ 6,5'], ['mundo', 'Todo el mundo', 'todo lo que supere el umbral']]
            .map(([k, t, d]) => `<label class="ca-radio"><input type="radio" name="caPerfil" value="${k}" ${st.cfg.perfil === k ? 'checked' : ''}> <span><b>${t}</b><small>${d}</small></span></label>`).join('')}
        </div>
        <p class="ca-nota">El umbral y el perfil se guardan en este navegador.</p>
      </fieldset>
      <fieldset><legend>Cómo me avisa (con su permiso)</legend>
        ${tog('caSonido', st.sonido, '🔊 Sonido')}
        ${'vibrate' in navigator ? tog('caVibrar', st.vibrar, '📳 Vibración') : '<p class="ca-nota">📳 Este navegador no permite vibrar.</p>'}
        ${perm === 'no-soportado' ? '<p class="ca-nota">🔔 Este navegador no admite notificaciones del sistema.</p>'
          : tog('caNotif', st.notif, '🔔 Notificaciones del sistema')}
        ${perm === 'denied' ? '<p class="ca-nota">El navegador bloqueó las notificaciones; puede permitirlas en el candado de la barra de direcciones.</p>' : ''}
        <p class="ca-nota">Por seguridad, estos permisos <b>no se guardan</b>: al recargar vuelven a apagado. Solo suenan avisos de los últimos 30 min.</p>
      </fieldset>
      <fieldset><legend>Probar y limpiar</legend>
        <button type="button" class="ca-btn" data-acc="simular">🧪 Simulación de aviso</button>
        <p class="ca-nota">Crea un evento <b>ficticio</b> cerca de Cartago (rotulado SIMULACIÓN). No usa notificaciones del sistema y desaparece al recargar.</p>
        <button type="button" class="ca-btn ca-btn-sec" data-acc="borrar">Borrar historial de avisos</button>
      </fieldset>
    </div>`;
  }

  function simular() {
    const e = clasificar({
      id: `SIM-${Date.now()}`, t: Date.now(), mag: 4.8, lat: 4.62, lon: -76.12, prof: 25, lugar: 'SIMULACIÓN · al suroccidente de Cartago (evento ficticio)',
      fuentes: ['SIMULACIÓN'], precision: 'segundo',
    });
    const a = aviso(e, { test: true });
    st.hist.unshift(a); st.hist = st.hist.slice(0, MAX);
    st.vista = 'avisos'; st.sel = { id: a.id, tipo: 'hist' };
    pintar();
    // El aviso (evento, mensaje, sonido) va en otra tarea: ninguna supera 100 ms.
    setTimeout(() => { notificar(a, true); a.nuevo = false; pintarEstado(); }, 0);
    return a;
  }

  async function clicCuerpo(ev) {
    const item = ev.target.closest('.ca-item');
    if (item) { seleccionar(item.dataset.id, item.dataset.tipo); return; }
    const b = ev.target.closest('[data-acc], .ca-tog'); if (!b) return;
    const acc = b.dataset.acc || b.id;
    if (acc === 'volver') { st.sel = null; pintar(); return; }
    if (acc === 'mas') { st.limite += 40; pintar(); return; }
    if (acc === 'leidos') { st.hist.forEach((a) => { a.nuevo = false; }); guardarHist(); emitir('leido', null); pintar(); return; }
    if (acc === 'simular') { simular(); return; }
    if (acc === 'borrar') {
      if (!confirm('¿Borrar el historial de avisos de este navegador? No se puede deshacer.')) return;
      st.hist = []; guardarHist(); emitir('leido', null); pintar(); return;
    }
    if (acc === 'mapa') { verEnMapa(); return; }
    if (acc === 'senasegura') { verAccesible(); return; }
    if (acc === 'caSonido') { st.sonido = !st.sonido; if (st.sonido) tono('info'); pintar(); $('caSonido').focus(); return; }
    if (acc === 'caVibrar') { st.vibrar = !st.vibrar; if (st.vibrar) navigator.vibrate?.(150); pintar(); $('caVibrar').focus(); return; }
    if (acc === 'caNotif') {
      if (st.notif) { st.notif = false; pintar(); $('caNotif').focus(); return; }
      let p = Notification.permission;
      if (p === 'default') { try { p = await Notification.requestPermission(); } catch { /* sin permiso */ } }
      st.notif = p === 'granted';
      if (!st.notif) toast('El navegador no concedió el permiso de notificaciones.');
      pintar(); $('caNotif')?.focus();
    }
  }
  function cambioCuerpo(ev) {
    const t = ev.target;
    if (t.id === 'caFAlc') st.filtro.alcance = t.value;
    else if (t.id === 'caFFue') st.filtro.fuente = t.value;
    else if (t.id === 'caUmbral') { st.cfg.umbral = +t.value; guardarCfg(); }
    else if (t.name === 'caPerfil') { st.cfg.perfil = t.value; guardarCfg(); }
    else return;
    st.sel = null; st.limite = 40;
    const foco = t.id || null;
    pintar();
    if (foco && $(foco)) $(foco).focus(); else document.querySelector(`input[name="caPerfil"][value="${t.value}"]`)?.focus();
  }

  /** Vuela al epicentro con la API pública de Mapa (map de MapLibre). */
  function verEnMapa() {
    const e = st.sel && buscar(st.sel.id, st.sel.tipo); if (!e) return;
    const map = typeof Mapa !== 'undefined' ? Mapa.map : null;
    if (!map) { toast('El mapa todavía no está listo.'); return; }
    cerrar();
    map.flyTo({ center: [e.lon, e.lat], zoom: e.dist > 600 ? 4 : e.dist > 150 ? 6.5 : 8.5, pitch: 40, speed: 0.9 });
    try {
      st.marcador?.remove();
      if (typeof maplibregl !== 'undefined') {
        const el = document.createElement('div');
        el.className = `ca-marca ca-n-${e.nivel}`; el.style.setProperty('--ca-c', NIVELES[e.nivel].color);
        el.setAttribute('aria-hidden', 'true');
        const pop = new maplibregl.Popup({ offset: 16, closeButton: true }).setHTML(
          `<b>${e.test ? 'SIMULACIÓN · ' : ''}M ${nf(e.mag)}</b><br>${esc(e.lugar)}<br>${fmtHora(e.t)} · ${esc(e.fuentes.join(' + '))}<br>${Math.round(e.dist)} km de Cartago`);
        st.marcador = new maplibregl.Marker({ element: el }).setLngLat([e.lon, e.lat]).setPopup(pop).addTo(map);
        st.marcador.togglePopup();
      }
    } catch { /* el vuelo basta */ }
  }
  /** SeñaSegura: lectura fácil (eventos reales) o alerta visual de demostración (simulación). */
  function verAccesible() {
    const e = st.sel && buscar(st.sel.id, st.sel.tipo);
    if (!e || typeof SenaSegura === 'undefined') return;
    cerrar();
    if (e.test) SenaSegura.alerta({ nivel: e.nivel === 'crit' ? 3 : 2, origen: 'prueba' });
    else SenaSegura.abrir('facil');
  }

  /* ---------------------------------------------------------- arranque */
  function ciclo() {
    if (document.visibilityState !== 'visible') return;
    if (Date.now() - st.ultimoSondeo >= SONDEO_MS - 1000) sondear();
  }
  function iniciar() {
    cargarCfg(); cargarHist();
    const empezar = () => setTimeout(() => {
      if (document.visibilityState === 'visible') sondear();
      st.timer = setInterval(ciclo, SONDEO_MS);
    }, 6000);                                   // deja pasar el arranque del mapa
    if (document.readyState === 'complete') empezar(); else window.addEventListener('load', empezar, { once: true });
    document.addEventListener('visibilitychange', ciclo);
    window.addEventListener('online', () => { if (document.visibilityState === 'visible') sondear(); });
  }
  iniciar();

  return {
    abrir, cerrar, contarNuevos, actualizar: sondear,
    /** Solo para pruebas y depuración: lectores, fusión y estado (sin efectos). */
    _pruebas: { leerSGC, leerUSGS, fusionar, clasificar, distKm, enColombia, estado: st },
  };
})();
