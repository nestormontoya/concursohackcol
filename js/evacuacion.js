/**
 * ============================================================================
 *  MÓDULO: Evacuacion — simulación interactiva de rutas de evacuación
 * ============================================================================
 *
 *  RESPONSABILIDAD
 *    Simular, con fines EDUCATIVOS, cómo evacuar a pie desde un punto de
 *    Cartago ante dos escenarios:
 *      · SISMO       → salir hacia el espacio abierto (parque) más cercano.
 *      · INUNDACIÓN  → alejarse de los cauces (ríos La Vieja, Cauca, Barbas y
 *                      quebradas) hacia un sitio fuera de la franja simulada,
 *                      prefiriendo terreno más alto.
 *    Dibuja la ruta caminable real (red de calles de OpenStreetMap), anima a
 *    un caminante sobre ella con la cámara siguiéndolo y ofrece abrir la misma
 *    ruta en Google Maps, Waze o Google Earth.
 *
 *  DEPENDENCIAS
 *    Geo (geo.js)     → distancias, distancia punto‑línea.
 *    Datos (datos.js) → espacio_publico (parques POT), instituciones, ríos.
 *    Mapa (mapa.js)   → instancia MapLibre, captura de clic, capas.
 *    App (app.js)     → toasts y pestañas.
 *
 *  SERVICIOS EXTERNOS (sin clave de API)
 *    · Ruteo peatonal OSRM de FOSSGIS: https://routing.openstreetmap.de
 *      (CORS abierto; política de uso justo: una consulta por destino).
 *    · Google Maps / Waze / Google Earth: solo ENLACES PROFUNDOS (deep links),
 *      que abren la app o la web con la ruta. No se usa la API JavaScript de
 *      Google Maps porque exige clave con facturación activa.
 *
 *  SUPUESTOS Y LIMITACIONES (se muestran también en la interfaz)
 *    · Los destinos NO son puntos de encuentro oficiales: son parques del POT
 *      (Gobernación del Valle) o instituciones mapeadas en OSM.
 *    · La franja de inundación es una SIMULACIÓN geométrica (distancia fija
 *      al cauce). NO es el mapa oficial de amenaza del POT ni un modelo
 *      hidráulico.
 *    · El tiempo de caminata lo estima OSRM (~5 km/h); en una emergencia real
 *      puede ser mayor (escombros, multitudes, niños, adultos mayores).
 * ============================================================================
 */
const Evacuacion = (() => {
  /* ------------------------------------------------------------------------
   * 1. CONFIGURACIÓN (todos los parámetros ajustables en un solo lugar)
   * ---------------------------------------------------------------------- */
  const CONFIG = {
    OSRM_URL: 'https://routing.openstreetmap.de/routed-foot/route/v1/foot',
    CANDIDATOS: 3,               // destinos evaluados por ruteo (los más cercanos en línea recta)
    FRANJA_INUNDACION_M: 250,    // ancho simulado a cada lado del cauce (m)
    MARGEN_SEGURO_M: 150,        // distancia extra fuera de la franja para un destino "seguro"
    DURACION_ANIM_MS: 14000,     // duración de la animación del caminante
    DURACION_TEMBLOR_MS: 4500,   // sacudida visual del mapa en el escenario de sismo
    LAT_REF: 4.75,               // latitud de Cartago para convertir metros ↔ píxeles
  };

  /** Descripción didáctica de cada escenario (se usa en la interfaz y en la IA). */
  const ESCENARIOS = {
    sismo: {
      nombre: 'Sismo',
      icono: '🌎',
      color: '#f97316',
      pasos: ['Durante el sismo: agáchate, cúbrete y sujétate.', 'Cuando pase: sal con calma, sin correr, por la ruta más corta.', 'Aléjate de fachadas, cables, árboles y vidrios.', 'Llega a un espacio abierto y espera instrucciones.'],
    },
    inundacion: {
      nombre: 'Inundación',
      icono: '🌊',
      color: '#38bdf8',
      pasos: ['Ante lluvia fuerte prolongada, aléjate del cauce.', 'Nunca cruces calles o puentes con agua corriendo.', 'Sube a terreno más alto, lejos de la orilla.', 'Sigue solo las alertas oficiales (CMGRD, CVC, IDEAM).'],
    },
  };

  /* ------------------------------------------------------------------------
   * 2. ESTADO INTERNO
   * ---------------------------------------------------------------------- */
  const estado = {
    escenario: 'sismo',
    origen: null,        // [lon, lat]
    nombreOrigen: '',
    resultado: null,     // última ruta calculada
    animacion: null,     // id de requestAnimationFrame
    animFranja: null,    // id de la animación de la franja de agua
    marcadorOrigen: null,
    marcadorDestino: null,
    caminante: null,
  };

  const $ = (id) => document.getElementById(id);
  const mapa = () => Mapa.map;

  /* ------------------------------------------------------------------------
   * 3. CAPAS DEL MAPA (se crean una sola vez)
   * ---------------------------------------------------------------------- */

  /** Convierte metros reales a ancho de línea en píxeles para un nivel de zoom. */
  function metrosAPixeles(metros, zoom) {
    const metrosPorPixel = (156543.03392 * Math.cos((CONFIG.LAT_REF * Math.PI) / 180)) / 2 ** zoom;
    return metros / metrosPorPixel;
  }

  /**
   * Expresión MapLibre de ancho de línea que representa `metros` reales en
   * cualquier zoom (interpolación exponencial de base 2 = exacta en Mercator).
   */
  function anchoEnMetros(metros) {
    return ['interpolate', ['exponential', 2], ['zoom'], 10, metrosAPixeles(metros, 10), 20, metrosAPixeles(metros, 20)];
  }

  function crearCapas() {
    const m = mapa();
    const E = Datos.estado;
    m.addSource('rios', { type: 'geojson', data: E.rios });
    m.addSource('parques', { type: 'geojson', data: E.espacioPublico });
    m.addSource('ruta', { type: 'geojson', data: vacio() });

    // Franja simulada de inundación: la misma línea del río dibujada con un ancho en metros.
    m.addLayer({ id: 'franja-agua', type: 'line', source: 'rios', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0ea5e9', 'line-opacity': 0.38, 'line-width': anchoEnMetros(0), 'line-blur': 2 } });
    m.addLayer({ id: 'rios', type: 'line', source: 'rios', paint: { 'line-color': '#38bdf8', // En MapLibre la interpolación por zoom debe ir en el nivel exterior de la expresión.
        'line-width': ['interpolate', ['linear'], ['zoom'], 9, ['match', ['get', 'tipo'], 'river', 1.5, 0.4], 15, ['match', ['get', 'tipo'], 'river', 5, 2]], 'line-opacity': 0.9 } });
    m.addLayer({ id: 'parques', type: 'fill', source: 'parques', layout: { visibility: 'none' }, paint: { 'fill-color': '#22c55e', 'fill-opacity': 0.5, 'fill-outline-color': '#bbf7d0' } });
    // Ruta: halo + línea + flechas animadas por desplazamiento del patrón de guiones.
    m.addLayer({ id: 'ruta-halo', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 10, 'line-opacity': 0.35, 'line-blur': 2 } });
    m.addLayer({ id: 'ruta', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 5 } });
    m.addLayer({ id: 'ruta-guiones', type: 'line', source: 'ruta', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 2, 'line-dasharray': [0.5, 3] } });
  }

  const vacio = () => ({ type: 'FeatureCollection', features: [] });

  /* ------------------------------------------------------------------------
   * 4. SELECCIÓN DE DESTINOS (lógica pura, sin interfaz: fácil de auditar)
   * ---------------------------------------------------------------------- */

  /** Distancia mínima (km) de un punto a cualquier cauce cargado. */
  function distanciaAlRio(p) {
    let min = Infinity;
    for (const f of Datos.estado.rios.features) min = Math.min(min, Geo.distanciaALineaKm(p, f.geometry.coordinates));
    return min;
  }

  /** Lista de posibles destinos: parques existentes del POT + instituciones educativas. */
  function destinosPosibles() {
    const E = Datos.estado;
    const parques = E.espacioPublico.features
      .filter((f) => f.properties.tipo === 'Parque existente')
      .map((f, i) => ({ nombre: `Parque ${i + 1} (espacio público POT)`, tipo: 'Parque', punto: Geo.centroide(f.geometry), area_m2: Geo.areaKm2(f.geometry) * 1e6 }));
    const inst = E.instituciones.features.map((f) => ({ nombre: f.properties.nombre, tipo: f.properties.nivel, punto: f.geometry.coordinates, area_m2: null }));
    return [...parques, ...inst].filter((d) => d.punto);
  }

  /**
   * Elige los candidatos según el escenario.
   *  · Sismo: espacios abiertos (parques), los más cercanos.
   *  · Inundación: cualquier destino fuera de la franja + margen, ordenado por
   *    cercanía; si el terreno 3D está cargado, se prefiere el de mayor altura.
   */
  function candidatos(origen, escenario) {
    const todos = destinosPosibles().map((d) => ({ ...d, dist_km: Geo.distanciaKm(origen, d.punto) }));
    let lista;
    if (escenario === 'sismo') {
      lista = todos.filter((d) => d.tipo === 'Parque' && d.dist_km > 0.03);
    } else {
      const limite = (CONFIG.FRANJA_INUNDACION_M + CONFIG.MARGEN_SEGURO_M) / 1000;
      lista = todos.filter((d) => distanciaAlRio(d.punto) > limite && d.dist_km > 0.03);
      lista.forEach((d) => { d.altura_m = mapa().queryTerrainElevation ? mapa().queryTerrainElevation(d.punto) : null; });
    }
    lista.sort((a, b) => a.dist_km - b.dist_km);
    return lista.slice(0, CONFIG.CANDIDATOS);
  }

  /* ------------------------------------------------------------------------
   * 5. RUTEO PEATONAL (OSRM)
   * ---------------------------------------------------------------------- */

  /** Pide a OSRM la ruta a pie entre dos puntos [lon,lat]. */
  async function rutaAPie(a, b) {
    const url = `${CONFIG.OSRM_URL}/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson&steps=true`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Servicio de rutas: ${r.status}`);
    const j = await r.json();
    if (j.code !== 'Ok' || !j.routes?.length) throw new Error('No se encontró una ruta caminable');
    const ruta = j.routes[0];
    return { distancia_m: ruta.distance, duracion_s: ruta.duration, coords: ruta.geometry.coordinates, pasos: ruta.legs[0].steps };
  }

  /**
   * Calcula la mejor evacuación: rutea a cada candidato y se queda con la de
   * menor tiempo; en inundación, si hay altura, penaliza destinos más bajos.
   */
  async function calcular(origen, escenario) {
    const lista = candidatos(origen, escenario);
    if (!lista.length) throw new Error('No hay destinos disponibles para este escenario');
    const evaluados = [];
    for (const d of lista) {
      try { evaluados.push({ destino: d, ruta: await rutaAPie(origen, d.punto) }); } catch { /* se ignora ese candidato */ }
    }
    if (!evaluados.length) throw new Error('El servicio de rutas no respondió');
    const alturaOrigen = mapa().queryTerrainElevation ? mapa().queryTerrainElevation(origen) : null;
    const costo = (e) => e.ruta.duracion_s - (escenario === 'inundacion' && e.destino.altura_m != null && alturaOrigen != null ? (e.destino.altura_m - alturaOrigen) * 6 : 0);
    evaluados.sort((x, y) => costo(x) - costo(y));
    const mejor = evaluados[0];
    return {
      escenario, origen, destino: mejor.destino, ...mejor.ruta,
      altura_origen_m: alturaOrigen, alternativas: evaluados.length,
      origen_dist_rio_m: Math.round(distanciaAlRio(origen) * 1000),
    };
  }

  /* ------------------------------------------------------------------------
   * 6. ENLACES A GOOGLE MAPS, WAZE Y GOOGLE EARTH (deep links, sin clave)
   * ---------------------------------------------------------------------- */
  const enlaces = {
    googleMaps: (o, d) => `https://www.google.com/maps/dir/?api=1&origin=${o[1]},${o[0]}&destination=${d[1]},${d[0]}&travelmode=walking`,
    waze: (o, d) => `https://waze.com/ul?ll=${d[1]},${d[0]}&navigate=yes`,
    googleEarth: (o, d) => `https://earth.google.com/web/@${d[1]},${d[0]},950a,900d,35y,0h,60t,0r`,
  };

  /* ------------------------------------------------------------------------
   * 7. ANIMACIONES (caminante, cámara, temblor y franja de agua)
   * ---------------------------------------------------------------------- */

  /** Longitudes acumuladas (km) de una polilínea, para interpolar posiciones. */
  function acumulado(coords) {
    const acc = [0];
    for (let i = 1; i < coords.length; i++) acc.push(acc[i - 1] + Geo.distanciaKm(coords[i - 1], coords[i]));
    return acc;
  }

  /** Punto y rumbo a una fracción t ∈ [0,1] del recorrido. */
  function puntoEn(coords, acc, t) {
    const objetivo = t * acc[acc.length - 1];
    let i = acc.findIndex((v) => v >= objetivo);
    if (i <= 0) i = 1;
    const k = (objetivo - acc[i - 1]) / (acc[i] - acc[i - 1] || 1);
    const a = coords[i - 1], b = coords[i];
    const p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    const rumbo = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
    return { p, rumbo };
  }

  /** Anima al caminante sobre la ruta; la cámara lo sigue como en un recorrido 3D. */
  function animarCaminante(res, onProgreso) {
    cancelAnimationFrame(estado.animacion);
    const acc = acumulado(res.coords);
    const el = document.createElement('div');
    el.className = 'caminante';
    el.textContent = '🚶';
    estado.caminante?.remove();
    estado.caminante = new maplibregl.Marker({ element: el }).setLngLat(res.coords[0]).addTo(mapa());
    let rumboSuave = mapa().getBearing();
    const t0 = performance.now();
    const paso = (ahora) => {
      const t = Math.min(1, (ahora - t0) / CONFIG.DURACION_ANIM_MS);
      const { p, rumbo } = puntoEn(res.coords, acc, t);
      estado.caminante.setLngLat(p);
      rumboSuave += ((((rumbo - rumboSuave) % 360) + 540) % 360 - 180) * 0.04; // giro suave de cámara
      mapa().jumpTo({ center: p, bearing: rumboSuave, pitch: 62, zoom: 16.6 });
      onProgreso?.(t);
      if (t < 1) estado.animacion = requestAnimationFrame(paso);
      else llegada(res);
    };
    estado.animacion = requestAnimationFrame(paso);
  }

  function llegada(res) {
    estado.caminante.getElement().textContent = '✅';
    mapa().easeTo({ pitch: 45, zoom: 15.4, duration: 1800 });
    App.toast(`Llegaste a ${res.destino.nombre}. ${ESCENARIOS[res.escenario].pasos[3]}`, 5000);
  }

  /** Sacudida visual del mapa (respeta "reducir movimiento" del sistema). */
  function temblor() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
    const el = $('mapa');
    el.classList.add('temblor');
    return new Promise((ok) => setTimeout(() => { el.classList.remove('temblor'); ok(); }, CONFIG.DURACION_TEMBLOR_MS));
  }

  /** Anima la franja de agua creciendo hasta el ancho configurado. */
  function crecerFranja() {
    const m = mapa();
    m.setLayoutProperty('franja-agua', 'visibility', 'visible');
    cancelAnimationFrame(estado.animFranja);
    const t0 = performance.now();
    const paso = (ahora) => {
      const t = Math.min(1, (ahora - t0) / 3500);
      m.setPaintProperty('franja-agua', 'line-width', anchoEnMetros(2 * CONFIG.FRANJA_INUNDACION_M * t));
      if (t < 1) estado.animFranja = requestAnimationFrame(paso);
    };
    estado.animFranja = requestAnimationFrame(paso);
  }

  /* ------------------------------------------------------------------------
   * 8. DIBUJO DE RESULTADOS
   * ---------------------------------------------------------------------- */
  function pin(lnglat, clase, texto) {
    const el = document.createElement('div');
    el.className = `pin-evac ${clase}`;
    el.textContent = texto;
    return new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(lnglat).addTo(mapa());
  }

  function dibujar(res) {
    const color = ESCENARIOS[res.escenario].color;
    mapa().getSource('ruta').setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: res.coords }, properties: { color } }] });
    estado.marcadorDestino?.remove();
    estado.marcadorDestino = pin(res.destino.punto, 'destino', res.escenario === 'sismo' ? '🟢 Espacio abierto' : '⛰️ Zona más segura');
    const lons = res.coords.map((c) => c[0]), lats = res.coords.map((c) => c[1]);
    mapa().fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 120, pitch: 50, duration: 1500, maxZoom: 16.5 });
  }

  /** Resumen en el panel: métricas, pasos de seguridad, enlaces externos. */
  function pintarResultado(res) {
    const esc = ESCENARIOS[res.escenario];
    const min = Math.max(1, Math.round(res.duracion_s / 60));
    const o = res.origen, d = res.destino.punto;
    $('evacResultado').innerHTML = `
      <div class="resultados">
        <div><small>Destino</small><b class="corto">${res.destino.nombre}</b></div>
        <div><small>Distancia a pie</small><b>${Geo.fmtNum(res.distancia_m / 1000, 2)} km</b></div>
        <div><small>Tiempo estimado</small><b>${min} min</b></div>
        <div><small>${res.escenario === 'inundacion' ? 'Tu punto está a' : 'Rutas evaluadas'}</small><b>${res.escenario === 'inundacion' ? `${Geo.fmtNum(res.origen_dist_rio_m, 0)} m del cauce` : res.alternativas}</b></div>
      </div>
      <div class="barra-progreso" title="Avance del recorrido simulado"><i id="evacProgreso"></i></div>
      <p class="nota">${esc.icono} Recuerda: ${esc.pasos[2]}</p>
      <div class="botones">
        <a class="btn-fantasma" target="_blank" rel="noopener" href="${enlaces.googleMaps(o, d)}">🗺️ Google Maps</a>
        <a class="btn-fantasma" target="_blank" rel="noopener" href="${enlaces.waze(o, d)}">🚙 Waze</a>
        <a class="btn-fantasma" target="_blank" rel="noopener" href="${enlaces.googleEarth(o, d)}">🌍 Google Earth</a>
        <button class="btn-fantasma" id="evacRepetir">🔁 Repetir recorrido</button>
      </div>
      <p class="fuente-pie">Ruta: OSRM sobre calles de © OpenStreetMap. Destinos: parques del POT (Gobernación del Valle) e instituciones (OSM); no son puntos de encuentro oficiales.${res.escenario === 'inundacion' ? ` Franja de ${CONFIG.FRANJA_INUNDACION_M} m: simulación geométrica, no el mapa oficial de amenaza.` : ''}</p>`;
    $('evacRepetir').onclick = () => animarCaminante(res, progreso);
  }

  const progreso = (t) => { const b = $('evacProgreso'); if (b) b.style.width = `${(t * 100).toFixed(1)}%`; };

  /* ------------------------------------------------------------------------
   * 9. FLUJO PRINCIPAL
   * ---------------------------------------------------------------------- */

  /** Fija el punto de partida y coloca su marcador. */
  function fijarOrigen(lnglat, nombre = 'Punto elegido') {
    estado.origen = [lnglat[0], lnglat[1]];
    estado.nombreOrigen = nombre;
    estado.marcadorOrigen?.remove();
    estado.marcadorOrigen = pin(estado.origen, 'origen', '📍 Partida');
    $('evacOrigen').textContent = `${nombre} (${lnglat[1].toFixed(4)}, ${lnglat[0].toFixed(4)})`;
    $('btnEvacuar').disabled = false;
  }

  /** Limpia rutas, marcadores y animaciones. */
  function limpiar() {
    cancelAnimationFrame(estado.animacion);
    cancelAnimationFrame(estado.animFranja);
    mapa().getSource('ruta')?.setData(vacio());
    mapa().setLayoutProperty('franja-agua', 'visibility', 'none');
    ['marcadorDestino', 'caminante'].forEach((k) => { estado[k]?.remove(); estado[k] = null; });
    $('evacResultado').innerHTML = '';
  }

  /**
   * Ejecuta la simulación completa (también la invoca VIVA IA).
   * @param {'sismo'|'inundacion'} escenario
   * @returns {Promise<object>} resumen serializable para la IA
   */
  async function simular(escenario = estado.escenario) {
    if (!estado.origen) throw new Error('Primero elige un punto de partida');
    estado.escenario = escenario;
    App.pestana('evac');
    seleccionarEscenario(escenario);
    limpiar();
    $('btnEvacuar').disabled = true;
    $('evacResultado').innerHTML = '<p class="nota">⏳ Calculando la ruta caminable más rápida…</p>';
    try {
      if (escenario === 'sismo') {
        App.toast('🌎 ¡Está temblando! Agáchate, cúbrete y sujétate…', CONFIG.DURACION_TEMBLOR_MS);
        await Promise.all([temblor(), calcular(estado.origen, escenario).then((r) => { estado.resultado = r; })]);
      } else {
        App.toast('🌊 Lluvia intensa: el río sube. Aléjate del cauce.', 3500);
        mapa().flyTo({ center: estado.origen, zoom: 14, pitch: 55, duration: 1500 });
        crecerFranja();
        estado.resultado = await calcular(estado.origen, escenario);
      }
      const res = estado.resultado;
      dibujar(res);
      pintarResultado(res);
      setTimeout(() => animarCaminante(res, progreso), 1700);
      return {
        tipo: 'SIMULACIÓN educativa', escenario: ESCENARIOS[escenario].nombre, origen: estado.nombreOrigen,
        destino: res.destino.nombre, tipo_destino: res.destino.tipo, distancia_km: +(res.distancia_m / 1000).toFixed(2),
        tiempo_min: Math.round(res.duracion_s / 60), distancia_origen_al_cauce_m: res.origen_dist_rio_m,
        advertencia: 'Destinos no oficiales; franja de inundación hipotética; consultar el plan escolar y municipal de gestión del riesgo.',
      };
    } catch (e) {
      $('evacResultado').innerHTML = `<p class="nota">❌ ${e.message}. Prueba otro punto de partida.</p>`;
      throw e;
    } finally {
      $('btnEvacuar').disabled = false;
    }
  }

  /* ------------------------------------------------------------------------
   * 10. INTERFAZ (pestaña 🚨 Evacuar)
   * ---------------------------------------------------------------------- */
  function seleccionarEscenario(e) {
    estado.escenario = e;
    document.querySelectorAll('#evacEscenario button').forEach((b) => b.classList.toggle('activo', b.dataset.esc === e));
    $('evacPasos').innerHTML = ESCENARIOS[e].pasos.map((p) => `<li>${p}</li>`).join('');
  }

  /** Busca una institución por nombre aproximado y la usa como origen. */
  function origenDesdeInstitucion(nombre) {
    const n = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const f = Datos.estado.instituciones.features.find((x) => n(x.properties.nombre).includes(n(nombre)));
    if (!f) return null;
    fijarOrigen(f.geometry.coordinates, f.properties.nombre);
    return f.properties.nombre;
  }

  function conectar() {
    crearCapas();
    const sel = $('evacInst');
    sel.innerHTML = '<option value="">— Elegir colegio o universidad —</option>' + Datos.estado.instituciones.features
      .map((f) => f.properties.nombre).sort((a, b) => a.localeCompare(b, 'es')).map((n) => `<option>${n}</option>`).join('');
    sel.onchange = () => { if (sel.value) { origenDesdeInstitucion(sel.value); mapa().flyTo({ center: estado.origen, zoom: 15.5, pitch: 50 }); } };
    document.querySelectorAll('#evacEscenario button').forEach((b) => { b.onclick = () => seleccionarEscenario(b.dataset.esc); });
    $('btnEvacMapa').onclick = () => {
      App.toast('Toca el mapa para elegir tu punto de partida.');
      Mapa.capturarClic((ll) => fijarOrigen([ll.lng, ll.lat]));
    };
    $('btnEvacGPS').onclick = () => {
      if (!navigator.geolocation) return App.toast('Este navegador no permite ubicación.');
      navigator.geolocation.getCurrentPosition(
        (p) => { fijarOrigen([p.coords.longitude, p.coords.latitude], 'Mi ubicación'); mapa().flyTo({ center: estado.origen, zoom: 15.5 }); },
        () => App.toast('No se pudo obtener tu ubicación (requiere permiso y HTTPS).'));
    };
    $('btnEvacuar').onclick = () => simular().catch(() => {});
    $('btnEvacLimpiar').onclick = limpiar;
    $('chkParques').onchange = (e) => mapa().setLayoutProperty('parques', 'visibility', e.target.checked ? 'visible' : 'none');
    seleccionarEscenario('sismo');
  }

  /* API pública */
  return { conectar, simular, fijarOrigen, origenDesdeInstitucion, limpiar, CONFIG, ESCENARIOS };
})();
