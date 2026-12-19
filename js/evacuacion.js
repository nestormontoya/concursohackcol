/**
 * ============================================================================
 *  MÓDULO: Evacuacion — rutas de evacuación con ubicación real y guía en vivo
 * ============================================================================
 *
 *  RESPONSABILIDAD
 *    1. PARTIDA: un colegio o universidad, un punto tocado en el mapa o la
 *       UBICACIÓN REAL del dispositivo (GPS / Wi‑Fi, con su precisión ± m).
 *    2. DESTINO: el sitio seguro automático según el escenario
 *         · SISMO       → espacio abierto (parque del POT) más rápido de alcanzar;
 *         · INUNDACIÓN  → sitio fuera de la franja simulada de los ríos,
 *                         prefiriendo terreno más alto;
 *       o el que la persona elija (otro sitio seguro, una institución o un
 *       punto del mapa). Si el destino elegido o la ruta quedan dentro de la
 *       franja de inundación simulada, se ADVIERTE (no se bloquea).
 *    3. MEDIO: a pie, en bicicleta o en carro. Se piden rutas alternativas y
 *       se marcan la MÁS RÁPIDA y la MÁS CORTA; la persona elige cuál ver.
 *    4. TRÁFICO: el servicio de rutas libre (OSRM) NO tiene datos de tráfico.
 *       Por eso los tiempos se rotulan «sin tráfico» y el botón de Google
 *       Maps / Waze abre la navegación con tráfico EN VIVO en esas apps.
 *    5. GUÍA: «Simular recorrido» anima el trayecto con indicaciones paso a
 *       paso; «Guiarme en vivo» sigue la posición real (watchPosition),
 *       muestra la siguiente indicación, la distancia restante y recalcula
 *       si la persona se sale de la ruta.
 *
 *    6. MODELO DE MOVILIDAD (módulo Movilidad): tiempos con tráfico BPR,
 *       densidad peatonal de Weidmann, intersecciones y obstrucciones por
 *       Monte Carlo (P10/P50/P90), límite legal de velocidad y AUDITORÍA
 *       DE CONTRAVÍA con los sentidos viales de Cartago (OSM). Moto y carro
 *       usan el perfil de carro de OSRM, que respeta los sentidos de vía.
 *
 *  DEPENDENCIAS  Geo, Datos, Mapa, App, Movilidad, Chart.
 *
 *  SERVICIOS EXTERNOS (sin clave de API)
 *    · Ruteo OSRM de FOSSGIS: https://routing.openstreetmap.de (perfiles foot,
 *      bike y car; CORS abierto; uso justo: solo se consulta al pulsar).
 *    · Google Maps / Waze / Google Earth: solo ENLACES PROFUNDOS.
 *
 *  PRIVACIDAD
 *    La ubicación real se usa solo en este navegador: no se guarda ni se
 *    envía a VIVA IA (la IA solo recibe «Mi ubicación»). Para calcular la
 *    ruta, las coordenadas sí viajan al servicio OSRM, como en cualquier
 *    aplicación de mapas.
 *
 *  SUPUESTOS Y LIMITACIONES (también se muestran en la interfaz)
 *    · Los destinos NO son puntos de encuentro oficiales.
 *    · La franja de inundación es una SIMULACIÓN geométrica, no el mapa
 *      oficial de amenaza del POT ni un modelo hidráulico.
 *    · Tiempos de OSRM sin tráfico; en una emergencia real pueden ser mayores.
 * ============================================================================
 */
const Evacuacion = (() => {
  /* ------------------------------------------------------------------------
   * 1. CONFIGURACIÓN
   * ---------------------------------------------------------------------- */
  const OSRM = 'https://routing.openstreetmap.de';
  const CONFIG = {
    PERFILES: {
      pie: { url: `${OSRM}/routed-foot/route/v1/foot`, icono: '🚶', nombre: 'a pie', google: 'walking' },
      bici: { url: `${OSRM}/routed-bike/route/v1/bike`, icono: '🚲', nombre: 'en bicicleta', google: 'bicycling' },
      // La moto usa el perfil de carro: mismas normas (sin contravía, sin andenes ni ciclorrutas).
      moto: { url: `${OSRM}/routed-car/route/v1/driving`, icono: '🏍️', nombre: 'en moto', google: 'driving' },
      carro: { url: `${OSRM}/routed-car/route/v1/driving`, icono: '🚗', nombre: 'en carro', google: 'driving' },
    },
    CANDIDATOS: 3,               // sitios seguros evaluados con ruteo (los más cercanos en línea recta)
    FRANJA_INUNDACION_M: 250,    // ancho simulado a cada lado del cauce (m)
    MARGEN_SEGURO_M: 150,        // distancia extra fuera de la franja para un destino "seguro"
    TIEMPO_MAX_RUTA_MS: 12000,   // si el servicio de rutas no responde, se aborta la consulta
    RADIO_MUNICIPIO_KM: 15,      // más lejos de Cartago: se avisa que el simulacro es para Cartago
    FUERA_DE_RUTA_M: 50,         // guía en vivo: a más de esto de la ruta se recalcula
    LLEGADA_M: 30,               // guía en vivo: a menos de esto se considera que llegó
    RECALCULO_MIN_MS: 20000,     // guía en vivo: tiempo mínimo entre recálculos
    DURACION_ANIM_MS: 16000,     // animación del recorrido simulado
    DURACION_TEMBLOR_MS: 4500,   // sacudida visual del mapa en el escenario de sismo
    LAT_REF: 4.75,               // latitud de Cartago para convertir metros ↔ píxeles
  };

  /** Descripción didáctica de cada escenario (interfaz e IA). */
  const ESCENARIOS = {
    sismo: {
      nombre: 'Sismo', icono: '🌎', color: '#f97316',
      pasos: ['Durante el sismo: agáchate, cúbrete y sujétate.', 'Cuando pase: sal con calma, sin correr, por la ruta más corta.', 'Aléjate de fachadas, cables, árboles y vidrios.', 'Llega a un espacio abierto y espera instrucciones.'],
    },
    inundacion: {
      nombre: 'Inundación', icono: '🌊', color: '#38bdf8',
      pasos: ['Ante lluvia fuerte prolongada, aléjate del cauce.', 'Nunca cruces calles o puentes con agua corriendo.', 'Sube a terreno más alto, lejos de la orilla.', 'Sigue solo las alertas oficiales (CMGRD, CVC, IDEAM).'],
    },
  };

  /* ------------------------------------------------------------------------
   * 2. ESTADO INTERNO
   * ---------------------------------------------------------------------- */
  const estado = {
    escenario: 'sismo',
    modo: 'pie',            // 'pie' | 'bici' | 'carro'
    origen: null,           // [lon, lat]
    nombreOrigen: '',
    origenEsGPS: false,
    precision_m: null,
    destinoModo: 'auto',    // 'auto' | 'elegido'
    destino: null,          // { nombre, tipo, punto } cuando la persona lo elige
    resultado: null,
    animacion: null, animFranja: null,
    marcadorOrigen: null, marcadorDestino: null, caminante: null, marcadorYo: null,
    guia: { watchId: null, ultimoRecalculo: 0, recalculando: false },
  };

  const $ = (id) => document.getElementById(id);
  const mapa = () => Mapa.map;
  /** Aviso para js/movil.js (vibración, pantalla encendida, brújula): evento 'cv360:evac' con {tipo}. */
  const avisarMovil = (tipo, extra = {}) => { try { document.dispatchEvent(new CustomEvent('cv360:evac', { detail: { tipo, ...extra } })); } catch { /* sin eventos */ } };
  const vacio = () => ({ type: 'FeatureCollection', features: [] });
  const fmtKm = (m) => (m < 1000 ? `${Math.round(m)} m` : `${Geo.fmtNum(m / 1000, 2)} km`);
  const fmtMin = (s) => (s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);

  /* ------------------------------------------------------------------------
   * 3. CAPAS DEL MAPA
   * ---------------------------------------------------------------------- */
  function metrosAPixeles(metros, zoom) {
    const metrosPorPixel = (156543.03392 * Math.cos((CONFIG.LAT_REF * Math.PI) / 180)) / 2 ** zoom;
    return metros / metrosPorPixel;
  }
  /** Ancho de línea que representa `metros` reales en cualquier zoom (exacto en Mercator). */
  const anchoEnMetros = (metros) => ['interpolate', ['exponential', 2], ['zoom'], 10, metrosAPixeles(metros, 10), 20, metrosAPixeles(metros, 20)];

  function crearCapas() {
    const m = mapa();
    const E = Datos.estado;
    m.addSource('rios', { type: 'geojson', data: E.rios });
    m.addSource('parques', { type: 'geojson', data: E.espacioPublico });
    m.addSource('ruta', { type: 'geojson', data: vacio() });
    m.addSource('precision', { type: 'geojson', data: vacio() });

    m.addLayer({ id: 'franja-agua', type: 'line', source: 'rios', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0ea5e9', 'line-opacity': 0.38, 'line-width': anchoEnMetros(0), 'line-blur': 2 } });
    // En MapLibre la interpolación por zoom debe ir en el nivel exterior de la expresión.
    m.addLayer({ id: 'rios', type: 'line', source: 'rios', paint: { 'line-color': '#38bdf8', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, ['match', ['get', 'tipo'], 'river', 1.5, 0.4], 15, ['match', ['get', 'tipo'], 'river', 5, 2]], 'line-opacity': 0.9 } });
    m.addLayer({ id: 'parques', type: 'fill', source: 'parques', layout: { visibility: 'none' }, paint: { 'fill-color': '#22c55e', 'fill-opacity': 0.5, 'fill-outline-color': '#bbf7d0' } });
    // Círculo de precisión de la ubicación real (± m).
    m.addLayer({ id: 'precision', type: 'fill', source: 'precision', paint: { 'fill-color': '#3b82f6', 'fill-opacity': 0.14, 'fill-outline-color': '#93c5fd' } });
    // Rutas: las alternativas en gris (se pueden tocar), la elegida con halo, color y guiones.
    const alt = ['!', ['get', 'sel']], sel = ['get', 'sel'];
    m.addLayer({ id: 'ruta-alt', type: 'line', source: 'ruta', filter: alt, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#94a3b8', 'line-width': 6, 'line-opacity': 0.75 } });
    m.addLayer({ id: 'ruta-halo', type: 'line', source: 'ruta', filter: sel, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 10, 'line-opacity': 0.35, 'line-blur': 2 } });
    m.addLayer({ id: 'ruta', type: 'line', source: 'ruta', filter: sel, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 5 } });
    // Tráfico simulado: la ruta elegida se repinta por niveles (verde → rojo) y las paradas como puntos.
    m.addSource('trafico', { type: 'geojson', data: vacio() });
    m.addLayer({ id: 'trafico', type: 'line', source: 'trafico', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 7, 'line-opacity': 0.95 } });
    m.addLayer({ id: 'trafico-paradas', type: 'circle', source: 'trafico', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#dc2626', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    m.addLayer({ id: 'ruta-guiones', type: 'line', source: 'ruta', filter: sel, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 2, 'line-dasharray': [0.5, 3] } });
    m.on('click', 'ruta-alt', (e) => { const i = e.features[0]?.properties?.i; if (i != null) seleccionarRuta(+i); });
    m.on('mouseenter', 'ruta-alt', () => { m.getCanvas().style.cursor = 'pointer'; });
    m.on('mouseleave', 'ruta-alt', () => { m.getCanvas().style.cursor = ''; });
  }

  /* ------------------------------------------------------------------------
   * 4. SITIOS SEGUROS Y COMPROBACIONES (lógica pura, fácil de auditar)
   * ---------------------------------------------------------------------- */
  /** Distancia mínima (km) de un punto a cualquier cauce cargado. */
  function distanciaAlRio(p) {
    let min = Infinity;
    for (const f of Datos.estado.rios.features) min = Math.min(min, Geo.distanciaALineaKm(p, f.geometry.coordinates));
    return min;
  }
  const limiteFranjaKm = () => CONFIG.FRANJA_INUNDACION_M / 1000;

  /** Posibles destinos: parques existentes del POT + instituciones educativas. */
  function destinosPosibles() {
    const E = Datos.estado;
    const parques = E.espacioPublico.features
      .filter((f) => f.properties.tipo === 'Parque existente')
      .map((f, i) => ({ nombre: `Parque ${i + 1} (espacio público POT)`, tipo: 'Parque', punto: Geo.centroide(f.geometry) }));
    const inst = E.instituciones.features.map((f) => ({ nombre: f.properties.nombre, tipo: f.properties.nivel, punto: f.geometry.coordinates }));
    return [...parques, ...inst].filter((d) => d.punto);
  }

  /**
   * Sitios seguros candidatos según el escenario.
   *  · Sismo: parques (espacio abierto), los más cercanos.
   *  · Inundación: cualquier destino fuera de la franja + margen; se anota su
   *    altura si el relieve 3D está cargado.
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
    return lista.sort((a, b) => a.dist_km - b.dist_km).slice(0, CONFIG.CANDIDATOS);
  }

  /** Advertencias para la inundación: destino o tramos de la ruta dentro de la franja simulada. */
  function advertencias(escenario, destino, coords) {
    if (escenario !== 'inundacion') return [];
    const avisos = [];
    if (distanciaAlRio(destino.punto) < limiteFranjaKm()) avisos.push('⚠️ El destino elegido queda DENTRO de la franja de inundación simulada. Busca un sitio más alto y lejos del río.');
    const paso = Math.max(1, Math.floor(coords.length / 60)); // muestra de ~60 puntos de la ruta
    let tramos = 0;
    for (let i = 0; i < coords.length; i += paso) if (distanciaAlRio(coords[i]) < limiteFranjaKm()) tramos++;
    if (tramos) avisos.push(`⚠️ Parte de la ruta pasa por la franja simulada cerca del cauce (puentes u orillas). Nunca cruces con agua corriendo.`);
    return avisos;
  }

  /* ------------------------------------------------------------------------
   * 5. RUTEO OSRM (con alternativas y tiempo máximo)
   * ---------------------------------------------------------------------- */
  /** Devuelve una o más rutas entre a y b ([lon,lat]) para el medio indicado. */
  async function rutas(a, b, modo) {
    const url = `${CONFIG.PERFILES[modo].url}/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson&steps=true&alternatives=true&annotations=nodes,distance,speed`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), CONFIG.TIEMPO_MAX_RUTA_MS);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error(`Servicio de rutas: ${r.status}`);
      const j = await r.json();
      if (j.code !== 'Ok' || !j.routes?.length) throw new Error('No se encontró una ruta');
      // anotacion: nodos OSM, distancia y velocidad de cada tramo (para el modelo y la auditoría de contravía).
      return j.routes.map((ruta) => ({ distancia_m: ruta.distance, duracion_s: ruta.duration, coords: ruta.geometry.coordinates, pasos: ruta.legs[0].steps, anotacion: ruta.legs[0].annotation }));
    } catch (e) {
      throw e.name === 'AbortError' ? new Error('El servicio de rutas tardó demasiado (revisa la conexión)') : e;
    } finally {
      clearTimeout(t);
    }
  }

  /** Marca cuál ruta es la más rápida y cuál la más corta. */
  function etiquetar(lista) {
    const rapida = lista.reduce((m, r, i) => (r.duracion_s < lista[m].duracion_s ? i : m), 0);
    const corta = lista.reduce((m, r, i) => (r.distancia_m < lista[m].distancia_m ? i : m), 0);
    lista.forEach((r, i) => {
      r.etiquetas = [];
      if (i === rapida) r.etiquetas.push('Más rápida');
      if (i === corta) r.etiquetas.push('Más corta');
    });
    return rapida;
  }

  /**
   * Calcula la evacuación.
   *  · Destino elegido: rutas (con alternativas) hasta ese punto.
   *  · Automático: rutea a cada sitio candidato y elige el de menor costo
   *    (tiempo; en inundación, con premio por subir de altura).
   */
  async function calcular(origen, escenario, modo) {
    const alturaOrigen = mapa().queryTerrainElevation ? mapa().queryTerrainElevation(origen) : null;
    let destino, lista, sitios = [];
    if (estado.destinoModo === 'elegido' && estado.destino) {
      destino = estado.destino;
      lista = await rutas(origen, destino.punto, modo);
    } else {
      const cands = candidatos(origen, escenario);
      if (!cands.length) throw new Error('No hay sitios seguros disponibles para este escenario');
      const evaluados = (await Promise.all(cands.map((d) => rutas(origen, d.punto, modo).then((r) => ({ destino: d, rutas: r }), () => null)))).filter(Boolean);
      if (!evaluados.length) throw new Error('El servicio de rutas no respondió');
      const costo = (e) => e.rutas[0].duracion_s - (escenario === 'inundacion' && e.destino.altura_m != null && alturaOrigen != null ? (e.destino.altura_m - alturaOrigen) * 6 : 0);
      evaluados.sort((x, y) => costo(x) - costo(y));
      ({ destino, rutas: lista } = evaluados[0]);
      sitios = evaluados.map((e) => ({ destino: e.destino, distancia_m: e.rutas[0].distancia_m, duracion_s: e.rutas[0].duracion_s }));
    }
    const sel = etiquetar(lista);
    return {
      escenario, modo, origen, destino, rutas: lista, sel, sitios,
      origen_dist_rio_m: Math.round(distanciaAlRio(origen) * 1000),
      avisos: advertencias(escenario, destino, lista[sel].coords),
    };
  }

  /* ------------------------------------------------------------------------
   * 6. INDICACIONES EN ESPAÑOL (OSRM entrega tipo de maniobra, no texto)
   * ---------------------------------------------------------------------- */
  const GIRO = { left: 'a la izquierda', right: 'a la derecha', 'slight left': 'levemente a la izquierda', 'slight right': 'levemente a la derecha', 'sharp left': 'cerrado a la izquierda', 'sharp right': 'cerrado a la derecha', straight: 'recto', uturn: 'en U' };
  const FLECHA = { left: '⬅️', right: '➡️', 'slight left': '↖️', 'slight right': '↗️', 'sharp left': '↙️', 'sharp right': '↘️', straight: '⬆️', uturn: '↩️' };
  const RUMBO = ['norte', 'nororiente', 'oriente', 'suroriente', 'sur', 'suroccidente', 'occidente', 'noroccidente'];

  function indicacion(paso) {
    const m = paso.maneuver, mod = m.modifier, por = paso.name ? ` por ${paso.name}` : '';
    let texto;
    switch (m.type) {
      case 'depart': texto = `Sal hacia el ${RUMBO[Math.round(m.bearing_after / 45) % 8]}${por}`; break;
      case 'arrive': texto = 'Llegas a tu destino'; break;
      case 'roundabout': case 'rotary': case 'exit roundabout': texto = `En la glorieta toma la ${m.exit || 1}.ª salida${por}`; break;
      case 'continue': case 'new name': texto = `Continúa ${mod && mod !== 'straight' ? GIRO[mod] : 'recto'}${por}`; break;
      case 'merge': texto = `Incorpórate${por}`; break;
      default: texto = mod === 'straight' ? `Sigue recto${por}` : `Gira ${GIRO[mod] || ''}${por}`;
    }
    if (paso.mode === 'pushing bike') texto += ' — bájate y camina con la bici (contravía o andén)';
    const icono = m.type === 'arrive' ? '🏁' : m.type === 'depart' ? '🚩' : m.type.includes('roundabout') || m.type === 'rotary' ? '🔄' : FLECHA[mod] || '⬆️';
    return { icono, texto, distancia_m: paso.distance };
  }

  /* ------------------------------------------------------------------------
   * 7. ENLACES A GOOGLE MAPS, WAZE Y GOOGLE EARTH (deep links, sin clave)
   *    Si la partida es la ubicación real, Google Maps arranca la navegación
   *    desde el dispositivo (dir_action=navigate), con tráfico en vivo.
   * ---------------------------------------------------------------------- */
  const enlaces = {
    googleMaps: (o, d, modo, desdeGPS) => `https://www.google.com/maps/dir/?api=1${desdeGPS ? '' : `&origin=${o[1].toFixed(6)},${o[0].toFixed(6)}`}&destination=${d[1].toFixed(6)},${d[0].toFixed(6)}&travelmode=${CONFIG.PERFILES[modo].google}${desdeGPS ? '&dir_action=navigate' : ''}`,
    waze: (d) => `https://waze.com/ul?ll=${d[1]},${d[0]}&navigate=yes`,
    googleEarth: (d) => `https://earth.google.com/web/@${d[1]},${d[0]},950a,900d,35y,0h,60t,0r`,
  };

  /* ------------------------------------------------------------------------
   * 8. GEOMETRÍA DE LA RUTA (posición a lo largo del trayecto)
   * ---------------------------------------------------------------------- */
  /** Longitudes acumuladas (km) de una polilínea. */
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
    return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], rumbo: (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI };
  }

  /**
   * Proyecta un punto sobre la ruta (plano equirectangular local, válido a
   * escala urbana). Devuelve la distancia a la ruta (m) y lo recorrido (km).
   */
  function proyectar(p, coords, acc) {
    const kx = 111.32 * Math.cos((p[1] * Math.PI) / 180), ky = 110.57; // km por grado
    let mejor = { d: Infinity, recorrido: 0 };
    for (let i = 1; i < coords.length; i++) {
      const ax = (coords[i - 1][0] - p[0]) * kx, ay = (coords[i - 1][1] - p[1]) * ky;
      const bx = (coords[i][0] - p[0]) * kx, by = (coords[i][1] - p[1]) * ky;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-12;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2));
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < mejor.d) mejor = { d, recorrido: acc[i - 1] + t * (acc[i] - acc[i - 1]) };
    }
    return { distancia_m: mejor.d * 1000, recorrido_km: mejor.recorrido };
  }

  /** Para cada paso de OSRM, la distancia (km) a lo largo de la ruta donde ocurre la maniobra. */
  function ubicarPasos(ruta, acc) {
    ruta.pasosEn = ruta.pasos.map((s) => proyectar(s.maneuver.location, ruta.coords, acc).recorrido_km);
  }

  /* ------------------------------------------------------------------------
   * 9. GUÍA (banner sobre el mapa) — común a la simulación y a la guía en vivo
   * ---------------------------------------------------------------------- */
  function banner(html) {
    let el = $('evacGuia');
    if (!el) {
      el = document.createElement('div');
      el.id = 'evacGuia';
      el.className = 'evac-guia';
      $('mapa').appendChild(el);
    }
    el.innerHTML = html;
    el.hidden = !html;
    el.querySelector('[data-detener]')?.addEventListener('click', () => { detenerGuia(); detenerAnimacion(); banner(''); hud(''); document.body.classList.remove('simulando-evac'); mapa().easeTo({ padding: SIN_RELLENO, duration: 600 }); });
  }

  /** Actualiza el banner según la posición p (real o simulada) sobre la ruta elegida. */
  function actualizarGuia(p, { enVivo = false, tRest: tRestSim = null } = {}) {
    const res = estado.resultado; if (!res) return null;
    const ruta = res.rutas[res.sel];
    const acc = ruta.acc || (ruta.acc = acumulado(ruta.coords));
    if (!ruta.pasosEn) ubicarPasos(ruta, acc);
    const pr = proyectar(p, ruta.coords, acc);
    const total = acc[acc.length - 1];
    const restante_m = Math.max(0, (total - pr.recorrido_km) * 1000);
    const k = ruta.pasosEn.findIndex((d) => d > pr.recorrido_km + 0.005);
    const siguiente = k >= 0 ? indicacion(ruta.pasos[k]) : indicacion(ruta.pasos[ruta.pasos.length - 1]);
    const hasta_m = k >= 0 ? (ruta.pasosEn[k] - pr.recorrido_km) * 1000 : restante_m;
    const tRest = tRestSim ?? ruta.duracion_s * (restante_m / (total * 1000 || 1));
    banner(`
      <div class="eg-flecha">${siguiente.icono}</div>
      <div class="eg-texto"><b>${siguiente.texto}</b><small>en ${fmtKm(hasta_m)} · faltan ${fmtKm(restante_m)} · ~${fmtMin(tRest)} ${enVivo ? '· 📡 GPS real' : '· simulación'}</small></div>
      <button data-detener title="Detener la guía" aria-label="Detener la guía">✕</button>`);
    return { ...pr, restante_m };
  }

  /* ------------------------------------------------------------------------
   * 10. ANIMACIONES (recorrido simulado, temblor, franja de agua)
   * ---------------------------------------------------------------------- */
  function detenerAnimacion() { cancelAnimationFrame(estado.animacion); estado.animacion = null; }

  /**
   * Íconos vistos DESDE ARRIBA y apuntando al NORTE: el marcador se gira con el
   * rumbo de la vía (rotationAlignment 'map') y se acuesta sobre el terreno
   * (pitchAlignment 'map'), así el carro, la moto, la bici o la persona miran
   * siempre hacia donde avanzan.
   */
  const ICONOS = {
    // Auto visto desde arriba: carrocería con degradado (volumen), parabrisas con reflejo,
    // techo, retrovisores, llantas, faros con haz de luz y stops que se encienden al frenar.
    carro: '<svg viewBox="0 -22 44 132" width="24" height="72"><defs><linearGradient id="cvCuerpo" x1="0" x2="1"><stop offset="0" stop-color="#7f1d1d"/><stop offset=".18" stop-color="#dc2626"/><stop offset=".5" stop-color="#f87171"/><stop offset=".82" stop-color="#dc2626"/><stop offset="1" stop-color="#7f1d1d"/></linearGradient><linearGradient id="cvVidrio" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e293b"/><stop offset="1" stop-color="#475569"/></linearGradient><linearGradient id="cvHaz" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fef9c3" stop-opacity=".75"/><stop offset="1" stop-color="#fef9c3" stop-opacity="0"/></linearGradient><linearGradient id="cvTecho" x1="0" x2="1"><stop offset="0" stop-color="#b91c1c"/><stop offset=".5" stop-color="#ef4444"/><stop offset="1" stop-color="#b91c1c"/></linearGradient></defs><path class="haz" d="M8 4 L-2 -22 L20 -22 L14 4 Z M30 4 L24 -22 L46 -22 L36 4 Z" fill="url(#cvHaz)"/><rect x="1.5" y="13" width="6" height="15" rx="2.5" fill="#0b0f14"/><rect x="36.5" y="13" width="6" height="15" rx="2.5" fill="#0b0f14"/><rect x="1.5" y="61" width="6" height="15" rx="2.5" fill="#0b0f14"/><rect x="36.5" y="61" width="6" height="15" rx="2.5" fill="#0b0f14"/><path d="M9 5 Q22 -1 35 5 Q39.5 9 40 20 L40.5 72 Q40.5 85 22 87 Q3.5 85 3.5 72 L4 20 Q4.5 9 9 5 Z" fill="url(#cvCuerpo)" stroke="#450a0a" stroke-width="1.2"/><path d="M13 7 Q22 4 31 7 L30 20 Q22 18 14 20 Z" fill="#fff" opacity=".12"/><ellipse cx="2.6" cy="29" rx="2.6" ry="1.8" fill="#991b1b" stroke="#450a0a" stroke-width=".6"/><ellipse cx="41.4" cy="29" rx="2.6" ry="1.8" fill="#991b1b" stroke="#450a0a" stroke-width=".6"/><path d="M8.5 26 Q22 19.5 35.5 26 L33 37 Q22 34.5 11 37 Z" fill="url(#cvVidrio)" stroke="#0f172a" stroke-width=".8"/><path d="M12 27.5 L18 24.3 L16.5 33" fill="none" stroke="#fff" stroke-width="1.3" opacity=".45" stroke-linecap="round"/><rect x="10.5" y="37" width="23" height="22" rx="3.5" fill="url(#cvTecho)" stroke="#7f1d1d" stroke-width=".7"/><rect x="13" y="39.5" width="18" height="3" rx="1.5" fill="#fff" opacity=".18"/><path d="M8.6 34 L10.5 38 L10.5 58 L8.4 62 Z M35.4 34 L33.5 38 L33.5 58 L35.6 62 Z" fill="#1e293b" opacity=".9"/><path d="M10.5 59 L33.5 59 L35 67 Q22 71 9 67 Z" fill="url(#cvVidrio)" stroke="#0f172a" stroke-width=".8"/><ellipse cx="11" cy="6.6" rx="4" ry="2.2" fill="#fefce8" stroke="#a16207" stroke-width=".5"/><ellipse cx="33" cy="6.6" rx="4" ry="2.2" fill="#fefce8" stroke="#a16207" stroke-width=".5"/><rect class="stop" x="6" y="81.5" width="8" height="3" rx="1.4" fill="#b91c1c"/><rect class="stop" x="30" y="81.5" width="8" height="3" rx="1.4" fill="#b91c1c"/><rect x="18" y="84" width="8" height="2" rx="1" fill="#e5e7eb" opacity=".8"/></svg>',
    moto: '<svg viewBox="0 0 18 42" width="16" height="38"><rect x="7" y="0.5" width="4" height="9" rx="2" fill="#111827" stroke="#fff" stroke-width=".8"/><rect x="7" y="32.5" width="4" height="9" rx="2" fill="#111827" stroke="#fff" stroke-width=".8"/><rect x="1" y="10" width="16" height="2.4" rx="1.2" fill="#e5e7eb"/><rect x="4" y="9" width="10" height="23" rx="4.5" fill="#f59e0b" stroke="#fff" stroke-width="1.2"/><circle cx="9" cy="17.5" r="4.3" fill="#1e293b" stroke="#fff" stroke-width="1"/><circle cx="9" cy="4" r="1.3" fill="#fef08a"/></svg>',
    bici: '<svg viewBox="0 0 18 42" width="16" height="38"><rect x="7.5" y="0.5" width="3" height="11" rx="1.5" fill="#111827" stroke="#fff" stroke-width=".8"/><rect x="7.5" y="30.5" width="3" height="11" rx="1.5" fill="#111827" stroke="#fff" stroke-width=".8"/><rect x="2" y="11" width="14" height="2" rx="1" fill="#e5e7eb"/><rect x="8.3" y="11" width="1.4" height="20" fill="#22c55e"/><ellipse cx="9" cy="21" rx="6" ry="4.5" fill="#16a34a" stroke="#fff" stroke-width="1"/><circle cx="9" cy="18" r="3.4" fill="#fcd34d" stroke="#7c2d12" stroke-width=".8"/></svg>',
    pie: '<svg viewBox="0 0 30 34" width="28" height="32"><path d="M15 1 L21 10 L9 10 Z" fill="#fff" opacity=".95"/><ellipse cx="15" cy="21" rx="10.5" ry="5.5" fill="#3b82f6" stroke="#fff" stroke-width="1.4"/><circle cx="15" cy="20" r="4.8" fill="#fcd34d" stroke="#7c2d12" stroke-width="1"/></svg>',
  };
  const SIN_RELLENO = { top: 0, bottom: 0, left: 0, right: 0 };

  /**
   * ZONA LIBRE DEL MAPA: mide lo que de verdad está encima (barra superior,
   * tarjetas de indicadores, paneles laterales u hoja inferior del celular,
   * ventana del viaje, banner de guía, aviso educativo) y devuelve el relleno
   * para que la cámara centre el vehículo en el hueco visible.
   * Cada obstáculo se asigna a un borde: si es ancho (≥ 55 % del mapa) es una
   * franja superior o inferior; si no, una franja izquierda o derecha.
   */
  function zonaLibre() {
    const caja = mapa().getContainer().getBoundingClientRect();
    const pad = { top: 0, bottom: 0, left: 0, right: 0 };
    ['.barra', '.indicadores', '#panelCapas', '#panelDer', '#evacHud', '#evacHudPildora', '#evacGuia', '.aviso'].forEach((sel) => {
      const el = document.querySelector(sel);
      if (!el || el.hidden || getComputedStyle(el).display === 'none' || getComputedStyle(el).visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      const x0 = Math.max(r.left, caja.left), x1 = Math.min(r.right, caja.right);
      const y0 = Math.max(r.top, caja.top), y1 = Math.min(r.bottom, caja.bottom);
      if (x1 - x0 < 4 || y1 - y0 < 4) return;          // no tapa el mapa
      if ((x1 - x0) >= 0.55 * caja.width) {
        if ((y0 + y1) / 2 < caja.top + caja.height / 2) pad.top = Math.max(pad.top, y1 - caja.top);
        else pad.bottom = Math.max(pad.bottom, caja.bottom - y0);
      } else if ((y1 - y0) >= 0.35 * caja.height || sel.startsWith('#panel')) {
        if ((x0 + x1) / 2 < caja.left + caja.width / 2) pad.left = Math.max(pad.left, x1 - caja.left);
        else pad.right = Math.max(pad.right, caja.right - x0);
      } else if ((y0 + y1) / 2 < caja.top + caja.height / 2) pad.top = Math.max(pad.top, y1 - caja.top);
      else pad.bottom = Math.max(pad.bottom, caja.bottom - y0);
    });
    // Siempre debe quedar un hueco mínimo de 160 × 140 px: si no cabe, se reduce a escala.
    const ajustar = (a, b, total, minimo) => {
      const sobra = total - minimo - pad[a] - pad[b];
      if (sobra < 0) { const k = Math.max(0, (total - minimo) / (pad[a] + pad[b] || 1)); pad[a] *= k; pad[b] *= k; }
    };
    ajustar('left', 'right', caja.width, 160);
    ajustar('top', 'bottom', caja.height, 140);
    Object.keys(pad).forEach((k) => { pad[k] = Math.round(pad[k] + (pad[k] ? 12 : 0)); });
    return pad;
  }
  const COLOR_NIVEL = { libre: '#22c55e', moderado: '#facc15', lento: '#f97316', detenido: '#dc2626' };
  const TEXTO_NIVEL = { libre: '🟢 Flujo libre', moderado: '🟡 Tráfico moderado', lento: '🟠 Congestión', detenido: '🔴 Detenido' };
  const TEXTO_NIVEL_PIE = { libre: '🟢 Andén despejado', moderado: '🟡 Mucha gente', lento: '🟠 Multitud', detenido: '🔴 Detenido' };

  /** Corta la polilínea entre las distancias d0 y d1 (m) a lo largo de la ruta. */
  function cortar(coords, acc, d0, d1) {
    const total = acc[acc.length - 1] * 1000 || 1;
    const out = [puntoEn(coords, acc, d0 / total).p];
    for (let i = 1; i < coords.length - 1; i++) { const d = acc[i] * 1000; if (d > d0 && d < d1) out.push(coords[i]); }
    out.push(puntoEn(coords, acc, d1 / total).p);
    return out;
  }

  /** Pinta la ruta por niveles de congestión (une los tramos consecutivos del mismo nivel). */
  function pintarTrafico(ruta, viaje, acc) {
    const feats = [], paradas = [];
    let actual = null;
    viaje.tramos.forEach((t) => {
      if (t.d1 === t.d0) { paradas.push({ type: 'Feature', geometry: { type: 'Point', coordinates: puntoEn(ruta.coords, acc, t.d0 / (acc[acc.length - 1] * 1000)).p }, properties: { causa: t.causa } }); return; }
      if (actual && actual.nivel === t.nivel) actual.d1 = t.d1;
      else { actual && feats.push(actual); actual = { nivel: t.nivel, d0: t.d0, d1: t.d1 }; }
    });
    actual && feats.push(actual);
    mapa().getSource('trafico')?.setData({ type: 'FeatureCollection', features: [
      ...feats.map((f) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: cortar(ruta.coords, acc, f.d0, f.d1) }, properties: { color: COLOR_NIVEL[f.nivel] } })),
      ...paradas,
    ] });
  }

  const reloj = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const horaReloj = (base, s) => new Date(base.getTime() + s * 1000).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });

  /** Panel de viaje en vivo (esquina del mapa). */
  /*
   * Ventana flotante del viaje: barra de título ARRASTRABLE (doble clic = volver a su
   * sitio), esquina para CAMBIAR EL TAMAÑO, ▾ COLAPSAR (solo reloj y velocidad),
   * — MINIMIZAR a una píldora (clic para RESTAURAR) y ✕ CERRAR. La barra se crea una
   * sola vez; solo el cuerpo se repinta, así arrastrar no se interrumpe. Posición,
   * tamaño y plegado se recuerdan en este navegador ('cv360.hud').
   */
  const LS_HUD = 'cv360.hud';
  const prefHud = () => { try { return JSON.parse(localStorage.getItem(LS_HUD) || '{}'); } catch { return {}; } };
  const guardarHud = (cambio) => localStorage.setItem(LS_HUD, JSON.stringify({ ...prefHud(), ...cambio }));

  function hudCaja() {
    let el = $('evacHud');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'evacHud'; el.className = 'evac-hud'; el.hidden = true;
    el.innerHTML = `
      <div class="hud-barra" title="Arrastra para mover · doble clic para volver a su sitio">
        <span class="hud-titulo"></span>
        <span class="hud-acciones">
          <button data-hud="vel" title="Acelerar la simulación">⏩</button>
          <button data-hud="plegar" title="Colapsar / expandir">▾</button>
          <button data-hud="min" title="Minimizar">—</button>
          <button data-hud="cerrar" title="Cerrar">✕</button>
        </span>
      </div>
      <div class="hud-cuerpo"></div>`;
    const pildora = document.createElement('button');
    pildora.id = 'evacHudPildora'; pildora.className = 'evac-hud-pildora'; pildora.hidden = true;
    pildora.title = 'Restaurar el panel del viaje';
    $('mapa').append(el, pildora);

    // Preferencias guardadas.
    const pref = prefHud();
    if (pref.left != null) Object.assign(el.style, { left: `${pref.left}px`, top: `${pref.top}px`, bottom: 'auto', transform: 'none' });
    if (pref.w) el.style.width = `${pref.w}px`;
    if (pref.h && !pref.plegado) el.style.height = `${pref.h}px`;
    el.classList.toggle('plegado', !!pref.plegado);

    // Arrastrar por la barra (puntero: ratón, dedo o lápiz).
    const barra = el.querySelector('.hud-barra');
    let arrastre = null;
    barra.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = el.getBoundingClientRect(), m = $('mapa').getBoundingClientRect();
      arrastre = { dx: e.clientX - r.left, dy: e.clientY - r.top, m };
      barra.setPointerCapture(e.pointerId);
      el.classList.add('moviendo');
    });
    barra.addEventListener('pointermove', (e) => {
      if (!arrastre) return;
      const { m } = arrastre, r = el.getBoundingClientRect();
      const left = Math.min(Math.max(0, e.clientX - m.left - arrastre.dx), m.width - r.width);
      const top = Math.min(Math.max(0, e.clientY - m.top - arrastre.dy), m.height - 40);
      Object.assign(el.style, { left: `${left}px`, top: `${top}px`, bottom: 'auto', transform: 'none' });
    });
    const soltar = () => {
      if (!arrastre) return;
      arrastre = null; el.classList.remove('moviendo');
      guardarHud({ left: parseFloat(el.style.left), top: parseFloat(el.style.top) });
    };
    barra.addEventListener('pointerup', soltar);
    barra.addEventListener('pointercancel', soltar);
    barra.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      ['left', 'top', 'bottom', 'transform', 'width', 'height'].forEach((k) => { el.style[k] = ''; });
      localStorage.removeItem(LS_HUD); el.classList.remove('plegado');
    });
    // Cambio de tamaño con la esquina (CSS resize): se guarda al terminar.
    let tamTimer = null;
    new ResizeObserver(() => {
      if (el.hidden || el.classList.contains('plegado')) return;
      clearTimeout(tamTimer);
      tamTimer = setTimeout(() => { if (el.style.width || el.style.height) guardarHud({ w: el.offsetWidth, h: el.offsetHeight }); }, 400);
    }).observe(el);

    el.querySelector('[data-hud="vel"]').onclick = () => estado.hudAcelerar?.();
    el.querySelector('[data-hud="plegar"]').onclick = () => {
      const p = el.classList.toggle('plegado');
      el.style.height = p ? '' : (prefHud().h ? `${prefHud().h}px` : '');
      guardarHud({ plegado: p });
    };
    el.querySelector('[data-hud="min"]').onclick = () => { estado.hudMin = true; el.hidden = true; pildora.hidden = false; };
    el.querySelector('[data-hud="cerrar"]').onclick = () => { estado.hudCerrado = true; el.hidden = true; pildora.hidden = true; };
    pildora.onclick = () => { estado.hudMin = false; pildora.hidden = true; el.hidden = false; };
    return el;
  }

  /**
   * Pinta el panel. hud('') lo oculta.
   * @param html cuerpo · opciones: titulo (barra), pildora (texto minimizado), velocidad (texto del botón ⏩ o null)
   */
  function hud(html, { titulo = null, pildora = '', velocidad = null } = {}) {
    const el = hudCaja(), pil = $('evacHudPildora');
    if (!html) { el.hidden = true; pil.hidden = true; return el; }
    el.querySelector('.hud-cuerpo').innerHTML = html;
    if (titulo != null) el.querySelector('.hud-titulo').innerHTML = titulo;
    const bVel = el.querySelector('[data-hud="vel"]');
    bVel.hidden = velocidad == null; if (velocidad != null) bVel.textContent = velocidad;
    pil.innerHTML = pildora || titulo || '🧭 Viaje';
    if (estado.hudCerrado) { el.hidden = true; pil.hidden = true; }
    else if (estado.hudMin) { el.hidden = true; pil.hidden = false; }
    else { el.hidden = false; pil.hidden = true; }
    return el;
  }

  /**
   * Anima el recorrido con TIEMPO SIMULADO: el ícono avanza a la velocidad del
   * tramo según el perfil de viaje (tráfico, multitudes, semáforos, obstrucciones),
   * gira con la vía, la cámara lo sigue y el panel muestra reloj, llegada y causa.
   */
  function animarRecorrido(res, onProgreso) {
    detenerAnimacion();
    detenerGuia();
    const ruta = res.rutas[res.sel];
    const acc = ruta.acc || (ruta.acc = acumulado(ruta.coords));
    if (!ruta.pasosEn) ubicarPasos(ruta, acc);
    const maniobrasM = ruta.pasos.map((s, k) => (['depart', 'arrive'].includes(s.maneuver.type) || s.maneuver.modifier === 'straight' ? null : ruta.pasosEn[k] * 1000)).filter((x) => x != null);
    const viaje = Movilidad.recorrido(ruta, res.modo, res.escenario, horaEvento(), maniobrasM);
    estado.viaje = viaje;
    pintarTrafico(ruta, viaje, acc);
    const modelo = modeloDe(res, ruta);
    const inicio = estado.hora == null ? new Date() : (() => { const d = new Date(); d.setHours(estado.hora, 0, 0, 0); return d; })();

    const el = document.createElement('div');
    el.className = `vehiculo-evac ${res.modo}`;
    el.innerHTML = ICONOS[res.modo] || ICONOS.pie;
    // Durante el recorrido se ocultan las tarjetas de indicadores: liberan la parte alta del mapa.
    document.body.classList.add('simulando-evac');
    // En celular la hoja inferior (52 % de la pantalla) taparía el recorrido: se pliega; se reabre con su botón o al llegar.
    if (matchMedia('(max-width: 900px), (max-height: 520px)').matches) { ['panelDer', 'panelCapas'].forEach((id) => $(id)?.classList.add('plegado')); estado.plegoPanel = true; }
    avisarMovil('recorrido');
    estado.caminante?.remove();
    estado.caminante = new maplibregl.Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(ruta.coords[0]).addTo(mapa());

    // Compresión del tiempo: el viaje real se ve en 18 a 45 s; el botón ⏩ lo acelera.
    const base = viaje.total_s / Math.min(45, Math.max(18, viaje.total_s / 12));
    let multiplicador = 1, tSim = 0, ultimo = performance.now(), ultimoBanner = 0, ultimoHud = 0;
    let rumboIcono = puntoEn(ruta.coords, acc, 0.001).rumbo, rumboCam = rumboIcono;
    const pista = { i: 0 };
    const total_m = acc[acc.length - 1] * 1000;
    const vehiculo = res.modo === 'carro' || res.modo === 'moto';
    const textos = res.modo === 'pie' ? TEXTO_NIVEL_PIE : TEXTO_NIVEL;

    let relleno = null, ultimoRelleno = 0;
    const pintarHud = (e) => {
      const restante = Math.max(0, viaje.total_s - tSim);
      const demora = Math.max(0, tSim - (viaje.libre_s * (e.d / (viaje.total_m || 1))));
      const kmh = e.v * 3.6, vmax = (res.modo === 'pie' ? 6 : res.modo === 'bici' ? 25 : 60);
      hud(`
        <div class="hud-fila">
          <div><small>Tiempo de viaje</small><b>${reloj(tSim)}</b></div>
          <div><small>Faltan</small><b>${reloj(restante)}</b></div>
          <div><small>Llegada</small><b>${horaReloj(inicio, viaje.total_s)}</b></div>
        </div>
        <div class="hud-vel"><span style="width:${Math.min(100, (kmh / vmax) * 100)}%;background:${COLOR_NIVEL[e.tramo.nivel]}"></span><b>${Geo.fmtNum(kmh, kmh < 10 ? 1 : 0)} km/h</b></div>
        <div class="hud-estado" style="border-color:${COLOR_NIVEL[e.tramo.nivel]}">${e.v === 0 ? `⏸ ${e.tramo.causa}` : textos[e.tramo.nivel]}${e.v !== 0 && e.tramo.causa === 'empujando' ? ' · caminando con la bici (contravía)' : ''}</div>
        <div class="hud-prog"><i style="width:${((e.d / total_m) * 100).toFixed(1)}%"></i></div>
        <small class="hud-pie">${fmtKm(Math.max(0, total_m - e.d))} por recorrer · ${vehiculo || res.modo === 'bici' ? `demora por tráfico y paradas +${reloj(demora)}` : `multitud y cruces +${reloj(demora)}`} · escenario 1 de ${modelo.muestras} (P50 ${Math.round(modelo.p50 / 60)} min)</small>`, {
        titulo: `<span class="hud-icono">${CONFIG.PERFILES[res.modo].icono}</span><b>${res.destino.nombre}</b>`,
        pildora: `${CONFIG.PERFILES[res.modo].icono} <b>${reloj(restante)}</b> · ${Geo.fmtNum(kmh, 0)} km/h ${e.v === 0 ? '⏸' : ''}`,
        velocidad: `⏩ ×${Math.round(base * multiplicador)}`,
      });
    };
    estado.hudCerrado = false;   // cada simulación nueva vuelve a mostrar el panel (si estaba minimizado, sigue como píldora)
    estado.hudAcelerar = () => { multiplicador = multiplicador >= 4 ? 1 : multiplicador * 2; };

    const paso = (ahora) => {
      const dt = Math.min(0.1, (ahora - ultimo) / 1000); ultimo = ahora;
      tSim = Math.min(viaje.total_s, tSim + dt * base * multiplicador);
      const e = Movilidad.estadoEn(viaje, tSim, pista);
      const frac = e.d / total_m;
      const { p } = puntoEn(ruta.coords, acc, frac);
      // Rumbo mirando ~6 m adelante: el ícono no tiembla en los vértices de la vía.
      const rumbo = puntoEn(ruta.coords, acc, Math.min(1, frac + 6 / total_m)).rumbo;
      const giro = (de, a, k) => de + ((((a - de) % 360) + 540) % 360 - 180) * k;
      rumboIcono = giro(rumboIcono, rumbo, 0.25);
      rumboCam = giro(rumboCam, rumbo, 0.04);
      estado.caminante.setLngLat(p).setRotation(rumboIcono);
      el.classList.toggle('detenido', e.v === 0);
      // Relleno inferior: el vehículo va en la parte alta de la pantalla y el panel de viaje no lo tapa.
      if (!relleno || ahora - ultimoRelleno > 400) {
        relleno = zonaLibre(); ultimoRelleno = ahora;
        // Pantalla baja: si el hueco libre queda < 200 px, la ventana del viaje se pliega sola (sin guardar la preferencia).
        const h = mapa().getContainer().clientHeight - relleno.top - relleno.bottom, caja = $('evacHud');
        if (h < 200 && caja && !caja.hidden && !caja.classList.contains('plegado')) { caja.classList.add('plegado'); caja.style.height = ''; relleno = zonaLibre(); }
      }
      mapa().jumpTo({ center: p, bearing: rumboCam, pitch: 62, zoom: vehiculo ? 15.8 : 16.6, padding: relleno });
      if (ahora - ultimoBanner > 300) { actualizarGuia(p, { tRest: viaje.total_s - tSim }); ultimoBanner = ahora; }
      if (ahora - ultimoHud > 150) { pintarHud(e); ultimoHud = ahora; }
      onProgreso?.(frac);
      if (tSim < viaje.total_s) estado.animacion = requestAnimationFrame(paso);
      else llegada(res);
    };
    estado.animacion = requestAnimationFrame(paso);
  }

  function llegada(res) {
    const v = estado.viaje;
    avisarMovil('llegada');
    document.body.classList.remove('simulando-evac');
    if (estado.plegoPanel) { $('panelDer')?.classList.remove('plegado'); estado.plegoPanel = false; }
    if (estado.caminante) estado.caminante.getElement().classList.add('llego');
    mapa().easeTo({ pitch: 45, zoom: 15.4, duration: 1800, padding: zonaLibre() });
    banner(`<div class="eg-flecha">🏁</div><div class="eg-texto"><b>Llegaste a ${res.destino.nombre}</b><small>${consejoLlegada(res)}</small></div><button data-detener aria-label="Cerrar">✕</button>`);
    if (v) {
      const extra = Math.max(0, v.total_s - v.libre_s);
      hud(`
        <div class="hud-fila">
          <div><small>Tiempo total</small><b>${reloj(v.total_s)}</b></div>
          <div><small>Sin tráfico</small><b>${reloj(v.libre_s)}</b></div>
          <div><small>Demora</small><b class="rojo">+${reloj(extra)}</b></div>
        </div>
        <p class="hud-nota">${v.paradas} parada(s)${v.semaforosApagados && res.modo !== 'pie' ? ' · semáforos apagados tras el sismo' : ''}. La demora equivale al ${Math.round((extra / (v.total_s || 1)) * 100)} % del viaje.
        ${res.modo === 'carro' && extra > v.libre_s ? '<br>🚶 En este escenario el carro pasó más tiempo detenido o lento que avanzando: tras un sismo, salir a pie suele ser más rápido y deja las vías libres para ambulancias y bomberos.' : ''}</p>`, {
        titulo: '<span class="hud-icono">🏁</span><b>Resumen del viaje simulado</b>', pildora: `🏁 ${reloj(v.total_s)} · +${reloj(extra)}`, velocidad: null,
      });
    }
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
   * 11. UBICACIÓN REAL Y GUÍA EN VIVO
   * ---------------------------------------------------------------------- */
  const ERRORES_GPS = {
    1: 'Permiso de ubicación denegado. Actívalo en el candado 🔒 de la barra de direcciones y vuelve a intentar.',
    2: 'No se pudo determinar tu ubicación (sin señal GPS ni Wi‑Fi). Toca el mapa para elegir tu punto.',
    3: 'La ubicación tardó demasiado. Intenta de nuevo o toca el mapa para elegir tu punto.',
  };

  /** Dibuja el punto azul y el círculo de precisión de la ubicación real. */
  function dibujarYo(p, precision_m) {
    if (!estado.marcadorYo) {
      const el = document.createElement('div');
      el.className = 'punto-yo';
      estado.marcadorYo = new maplibregl.Marker({ element: el }).setLngLat(p).addTo(mapa());
    } else estado.marcadorYo.setLngLat(p);
    const r = Math.min(Math.max(precision_m || 0, 5), 3000) / 1000;
    mapa().getSource('precision')?.setData({ type: 'Feature', geometry: Geo.circulo(p, r, 48), properties: {} });
  }

  /* ---- Sensores del celular durante la guía (acelerómetro y brújula) ----
     Acelerómetro: cuenta pasos (picos de |a| con gravedad, filtrados) y dice si la persona
     camina o está quieta. Brújula: orienta el mapa hacia donde mira el celular cuando el GPS
     no da rumbo (al estar quieto o caminando despacio). Nada se guarda ni se envía. */
  const sens = { pasos: 0, ultimoPaso: 0, filtro: 9.81, arriba: false, rumbo: null, chip: null, mov: null, ori: null, ultimoGiro: 0 };
  async function pedirSensoresIOS() {
    // iPhone exige pedir permiso a los sensores dentro del toque del usuario.
    try { if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') await DeviceMotionEvent.requestPermission(); } catch { /* sin permiso */ }
    try { if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') await DeviceOrientationEvent.requestPermission(); } catch { /* sin permiso */ }
  }
  function chipSensores() {
    if (!sens.chip) { sens.chip = document.createElement('div'); sens.chip.className = 'ev-sensores'; sens.chip.setAttribute('role', 'status'); document.body.appendChild(sens.chip); }
    const quieto = Date.now() - sens.ultimoPaso > 4000;
    const gps = Number.isFinite(estado.precision_m) ? `📡 ± ${Math.round(estado.precision_m)} m` : '📡 …';
    const mov = sens.mov ? `${quieto ? '🧍 Quieto' : '🚶 Caminando'} · ${sens.pasos} pasos` : '🚶 sin acelerómetro';
    const bru = sens.rumbo != null ? `🧭 ${Math.round(sens.rumbo)}°` : '';
    sens.chip.textContent = [gps, mov, bru].filter(Boolean).join(' · ');
  }
  function alMovimiento(e) {
    const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
    const m = Math.hypot(g.x, g.y, g.z);
    sens.filtro = sens.filtro * 0.9 + m * 0.1;           // nivel medio (≈ 9,81 m/s²)
    const d = m - sens.filtro, ahora = Date.now();
    if (!sens.arriba && d > 1.2 && ahora - sens.ultimoPaso > 280) { sens.arriba = true; sens.pasos++; sens.ultimoPaso = ahora; if (sens.pasos % 5 === 0) chipSensores(); }
    else if (sens.arriba && d < 0) sens.arriba = false;
  }
  function alOrientar(e) {
    let r = null;
    if (Number.isFinite(e.webkitCompassHeading)) r = e.webkitCompassHeading;           // iPhone
    else if ((e.absolute || e.type === 'deviceorientationabsolute') && Number.isFinite(e.alpha)) r = (360 - e.alpha) % 360; // Android
    if (r == null) return;
    sens.rumbo = r;
    const ahora = Date.now();
    if (ahora - sens.ultimoGiro > 400) { sens.ultimoGiro = ahora; chipSensores(); }
  }
  function iniciarSensores() {
    sens.pasos = 0; sens.ultimoPaso = 0; sens.rumbo = null;
    if ('DeviceMotionEvent' in window) { sens.mov = alMovimiento; window.addEventListener('devicemotion', alMovimiento); }
    const evOri = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    sens.ori = evOri; window.addEventListener(evOri, alOrientar);
    chipSensores();
  }
  function detenerSensores() {
    if (sens.mov) window.removeEventListener('devicemotion', sens.mov);
    if (sens.ori) window.removeEventListener(sens.ori, alOrientar);
    sens.mov = null; sens.ori = null;
    sens.chip?.remove(); sens.chip = null;
  }

  const PRECISION_BUENA_M = 20;   // se deja de afinar al llegar a ± 20 m
  const AFINAR_MAX_MS = 12000;    // o a los 12 s, con la mejor lectura obtenida

  /** Pide la ubicación REAL del GPS (botón 📡 Mi ubicación). No usa puntos fijos: escucha
   *  el GPS hasta 12 s y se queda con la lectura más precisa (la primera suele venir del
   *  Wi‑Fi o de la red, con cientos de metros de error). */
  function usarMiUbicacion() {
    if (!navigator.geolocation) { App.toast('Este navegador no permite obtener la ubicación.'); return Promise.resolve(false); }
    if (!window.isSecureContext) { App.toast('🔒 El GPS solo funciona si la app se abre con https (por ejemplo, el enlace de GitHub Pages o profenestor.com) o instalada. Mientras tanto, toca el mapa para elegir tu punto.', 8000); return Promise.resolve(false); }
    pedirSensoresIOS();
    return new Promise(async (ok) => {
      try {
        const st = await navigator.permissions?.query({ name: 'geolocation' });
        if (st?.state === 'denied') { App.toast('📵 La ubicación está bloqueada para esta página. Toca el candado 🔒 junto a la dirección → Permisos → Ubicación → Permitir, y activa el GPS del celular.', 9000); ok(false); return; }
      } catch { /* el navegador no informa el permiso */ }
      App.toast('📡 Buscando tu ubicación con el GPS… (al aire libre es más preciso)', 3000);
      let mejor = null, fin = false, id = null, tope = null, n = 0;
      const t0 = Date.now();
      const aplicar = (pos) => {
        const p = [pos.coords.longitude, pos.coords.latitude];
        estado.precision_m = pos.coords.accuracy;
        fijarOrigen(p, 'Mi ubicación', { gps: true });
        dibujarYo(p, pos.coords.accuracy);
        const lejos = Geo.distanciaKm(p, Datos.CARTAGO);
        if (lejos > CONFIG.RADIO_MUNICIPIO_KM) App.toast(`Estás a ${Geo.fmtNum(lejos, 0)} km de Cartago. Los sitios seguros de la app son de Cartago: elige un destino en el mapa o una institución.`, 7000);
        else if (pos.coords.accuracy > 100) App.toast(`📡 Ubicación aproximada (± ${Math.round(pos.coords.accuracy)} m): activa el GPS del celular («Ubicación precisa») y vuelve a tocar 📡 para afinarla.`, 7000);
        else App.toast(`📡 Tu ubicación real: ± ${Math.round(pos.coords.accuracy)} m.`, 3500);
        mapa().flyTo({ center: p, zoom: pos.coords.accuracy > 300 ? 14 : 16.5, pitch: 50 });
      };
      const terminar = () => {
        if (fin) return; fin = true;
        if (id != null) navigator.geolocation.clearWatch(id);
        clearTimeout(tope);
        if (mejor) { aplicar(mejor); ok(true); } else { App.toast(ERRORES_GPS[3], 6000); ok(false); }
      };
      id = navigator.geolocation.watchPosition((pos) => {
        if (fin) return;
        n++;
        if (!mejor || pos.coords.accuracy < mejor.coords.accuracy) mejor = pos;
        dibujarYo([mejor.coords.longitude, mejor.coords.latitude], mejor.coords.accuracy);
        if (mejor.coords.accuracy <= PRECISION_BUENA_M || (n >= 3 && Date.now() - t0 > 5000 && mejor.coords.accuracy <= 50)) terminar();
      }, (e) => {
        if (mejor) { terminar(); return; }
        fin = true; if (id != null) navigator.geolocation.clearWatch(id); clearTimeout(tope);
        App.toast(ERRORES_GPS[e.code] || 'No se pudo obtener tu ubicación.', 7000); ok(false);
      }, { enableHighAccuracy: true, timeout: AFINAR_MAX_MS, maximumAge: 0 });
      tope = setTimeout(terminar, AFINAR_MAX_MS);
    });
  }

  /** Guía en vivo: sigue la posición real, da indicaciones y recalcula si te sales de la ruta. */
  function guiarEnVivo() {
    if (!estado.resultado) return;
    if (!navigator.geolocation) { App.toast('Este navegador no permite obtener la ubicación.'); return; }
    detenerAnimacion();
    detenerGuia();
    estado.caminante?.remove(); estado.caminante = null;
    avisarMovil('guia');
    if (!window.isSecureContext) { App.toast('🔒 La guía en vivo necesita https (enlace de GitHub Pages o profenestor.com) o la app instalada.', 8000); return; }
    pedirSensoresIOS();
    iniciarSensores();
    banner('<div class="eg-flecha">📡</div><div class="eg-texto"><b>Buscando tu posición…</b><small>Permite el acceso a la ubicación y camina con cuidado.</small></div><button data-detener aria-label="Detener">✕</button>');
    estado.guia.watchId = navigator.geolocation.watchPosition(async (pos) => {
      const p = [pos.coords.longitude, pos.coords.latitude];
      estado.precision_m = pos.coords.accuracy;
      dibujarYo(p, pos.coords.accuracy);
      chipSensores();
      const g = actualizarGuia(p, { enVivo: true });
      if (!g) return;
      mapa().easeTo({ center: p, zoom: 17, pitch: 55, bearing: (Number.isFinite(pos.coords.heading) && (pos.coords.speed || 0) > 0.8) ? pos.coords.heading : (sens.rumbo ?? mapa().getBearing()), duration: 800 });
      if (g.restante_m < CONFIG.LLEGADA_M) { detenerGuia(); llegada(estado.resultado); return; }
      const ahora = Date.now();
      if (g.distancia_m > CONFIG.FUERA_DE_RUTA_M && pos.coords.accuracy < 60 && !estado.guia.recalculando && ahora - estado.guia.ultimoRecalculo > CONFIG.RECALCULO_MIN_MS) {
        estado.guia.recalculando = true; estado.guia.ultimoRecalculo = ahora;
        App.toast('↪️ Te saliste de la ruta: recalculando…');
        try {
          const res = estado.resultado;
          const nuevas = await rutas(p, res.destino.punto, res.modo);
          res.sel = etiquetar(nuevas); res.rutas = nuevas; res.origen = p;
          dibujar(res, false); pintarResultado(res);
        } catch { /* se sigue con la ruta anterior */ }
        estado.guia.recalculando = false;
      }
    }, (e) => { App.toast(ERRORES_GPS[e.code] || 'Se perdió la ubicación.', 6000); detenerGuia(); banner(''); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  }

  function detenerGuia() {
    detenerSensores();
    if (estado.guia.watchId != null) { navigator.geolocation.clearWatch(estado.guia.watchId); avisarMovil('fin-guia'); }
    estado.guia.watchId = null;
  }

  /* ------------------------------------------------------------------------
   * 12. DIBUJO DE RESULTADOS
   * ---------------------------------------------------------------------- */
  function pin(lnglat, clase, texto) {
    const el = document.createElement('div');
    el.className = `pin-evac ${clase}`;
    el.textContent = texto;
    el.title = 'Clic (o clic derecho) para ver la información de este sitio';
    const marcador = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(lnglat).addTo(mapa());
    // Clic derecho «quieto» (o toque largo en el celular) y clic normal: ficha del sitio.
    // Si el clic derecho se usó para arrastrar el mapa, no se abre nada.
    const abrir = (e) => { e.preventDefault(); e.stopPropagation(); if (e.type === 'contextmenu' && Mapa.arrastreDerechoMovio?.()) return; infoSitio(clase.includes('destino') ? 'destino' : 'origen', marcador); };
    el.addEventListener('contextmenu', abrir);
    el.addEventListener('click', abrir);
    return marcador;
  }

  /** Ventana con la información del sitio de partida o de llegada. */
  /* ---------- Ventana flotante con la información de la partida o la llegada ----------
   *  Una ventana por sitio (🚩 partida y 🏁 llegada pueden estar abiertas a la vez).
   *  Vive en <body> por encima de las tarjetas de indicadores: se arrastra por la
   *  barra, cambia de tamaño con la esquina, se pliega a la barra, centra el mapa
   *  en el sitio y recuerda su posición y tamaño (localStorage 'cv360.sitio').
   *  Doble clic en la barra: vuelve junto al marcador. */
  const LS_SITIO = 'cv360.sitio';
  const prefSitio = (cual) => { try { return JSON.parse(localStorage.getItem(LS_SITIO) || '{}')[cual] || {}; } catch { return {}; } };
  function guardarSitio(cual, cambios) {
    let todo = {}; try { todo = JSON.parse(localStorage.getItem(LS_SITIO) || '{}'); } catch { /* vacío */ }
    todo[cual] = { ...(todo[cual] || {}), ...cambios };
    if (cambios === null) delete todo[cual];
    localStorage.setItem(LS_SITIO, JSON.stringify(todo));
  }
  const ventanasSitio = {};
  /** Lleva la ventana a (left, top) sin salirse de la pantalla. */
  function ubicarVentana(el, left, top) {
    const w = el.offsetWidth || 300, h = el.offsetHeight || 200;
    left = Math.min(Math.max(4, left), innerWidth - w - 4);
    top = Math.min(Math.max(4, top), innerHeight - Math.min(h, 44) - 4);
    Object.assign(el.style, { left: `${left}px`, top: `${top}px` });
  }
  /** Posición por defecto: al lado del marcador, del lado que tenga más espacio. */
  function junteAlMarcador(el, punto) {
    const m = $('mapa').getBoundingClientRect(), s = mapa().project(punto);
    const x = m.left + s.x, y = m.top + s.y, w = el.offsetWidth || 300, h = el.offsetHeight || 220;
    const left = x + 40 + w < innerWidth ? x + 40 : x - 40 - w;
    ubicarVentana(el, left, y - h / 2);
  }
  function ventanaSitio(cual) {
    if (ventanasSitio[cual]) return ventanasSitio[cual];
    const el = document.createElement('section');
    el.className = `ventana-sitio ${cual}`; el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.innerHTML = `
      <header class="vs-barra" title="Arrastra para mover · doble clic para volver junto al marcador">
        <span class="vs-titulo">${cual === 'destino' ? '🏁 Llegada' : '🚩 Partida'}</span>
        <span class="vs-acciones">
          <button data-vs="ver" title="Centrar el mapa en este sitio">📍</button>
          <button data-vs="plegar" title="Colapsar / expandir">▾</button>
          <button data-vs="cerrar" title="Cerrar">✕</button>
        </span>
      </header>
      <div class="vs-cuerpo"></div>`;
    document.body.appendChild(el);
    const pref = prefSitio(cual);
    if (pref.w) el.style.width = `${pref.w}px`;
    if (pref.h && !pref.plegado) el.style.height = `${pref.h}px`;
    el.classList.toggle('plegado', !!pref.plegado);

    const barra = el.querySelector('.vs-barra');
    let arrastre = null;
    barra.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = el.getBoundingClientRect();
      arrastre = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      barra.setPointerCapture(e.pointerId); el.classList.add('moviendo');
    });
    barra.addEventListener('pointermove', (e) => { if (arrastre) ubicarVentana(el, e.clientX - arrastre.dx, e.clientY - arrastre.dy); });
    const soltar = () => {
      if (!arrastre) return;
      arrastre = null; el.classList.remove('moviendo');
      guardarSitio(cual, { left: parseFloat(el.style.left), top: parseFloat(el.style.top) });
    };
    barra.addEventListener('pointerup', soltar);
    barra.addEventListener('pointercancel', soltar);
    barra.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      el.style.width = ''; el.style.height = ''; el.classList.remove('plegado');
      guardarSitio(cual, null);
      if (el._punto) junteAlMarcador(el, el._punto);
    });
    let tamTimer = null;
    new ResizeObserver(() => {
      if (el.hidden || el.classList.contains('plegado') || !(el.style.width || el.style.height)) return;
      clearTimeout(tamTimer);
      tamTimer = setTimeout(() => guardarSitio(cual, { w: el.offsetWidth, h: el.offsetHeight }), 400);
    }).observe(el);
    el.querySelector('[data-vs="plegar"]').onclick = () => {
      const p = el.classList.toggle('plegado');
      el.style.height = p ? '' : (prefSitio(cual).h ? `${prefSitio(cual).h}px` : '');
      guardarSitio(cual, { plegado: p });
    };
    el.querySelector('[data-vs="ver"]').onclick = () => { if (el._punto) mapa().easeTo({ center: el._punto, zoom: Math.max(mapa().getZoom(), 16), duration: 900 }); };
    el.querySelector('[data-vs="cerrar"]').onclick = () => { el.hidden = true; };
    addEventListener('resize', () => { if (!el.hidden) ubicarVentana(el, parseFloat(el.style.left) || 0, parseFloat(el.style.top) || 0); });
    return (ventanasSitio[cual] = el);
  }
  /** Cierra las dos ventanas (al limpiar la simulación). */
  const cerrarVentanasSitio = () => Object.values(ventanasSitio).forEach((v) => { v.hidden = true; });

  async function infoSitio(cual, marcador) {
    const p = marcador.getLngLat().toArray();
    const res = estado.resultado;
    const esDestino = cual === 'destino';
    const el = ventanaSitio(cual), cuerpo = el.querySelector('.vs-cuerpo');
    const consulta = (el._consulta || 0) + 1; el._consulta = consulta;
    el._punto = p;
    cuerpo.innerHTML = '<div class="info-sitio"><p>⏳ Buscando dirección…</p></div>';
    const abierta = !el.hidden;
    el.hidden = false;
    const pref = prefSitio(cual);
    if (pref.left != null) ubicarVentana(el, pref.left, pref.top);
    else if (!abierta) junteAlMarcador(el, p);
    el.classList.remove('destello'); void el.offsetWidth; el.classList.add('destello');
    estado.popupSitio = { remove: cerrarVentanasSitio };
    const d = await direccion(p);
    const rio = distanciaAlRio(p) * 1000;
    const lugar = [d.barrio && `Barrio ${d.barrio}`, d.comuna, d.rural].filter(Boolean).join(' · ') || 'Fuera de los barrios de la cabecera';
    const r = res?.rutas?.[res.sel];
    let extra = '';
    if (esDestino && res && r) {
      const m = modeloDe(res, r), ult = r.pasos[r.pasos.length - 1]?.maneuver;
      extra = `<p>🏷️ ${res.destino.tipo || 'Destino'}${res.escenario === 'sismo' && /parque|espacio/i.test(res.destino.nombre) ? ' · espacio abierto' : ''}</p>
        <p>⏱️ Llegas en <b>${Math.round(m.p50 / 60)} min</b> (${Math.round(m.p10 / 60)}–${Math.round(m.p90 / 60)}) ${CONFIG.PERFILES[res.modo].icono} · ${fmtKm(r.distancia_m)}</p>
        ${LADO[ult?.modifier] ? `<p>🎯 Al llegar, el sitio queda <b>${LADO[ult.modifier]}</b></p>` : ''}
        <p class="fe-ind">✅ ${consejoLlegada(res)}</p>`;
    } else if (!esDestino) {
      extra = `${estado.origenEsGPS ? `<p>📡 Tu ubicación real · GPS ± ${Math.round(estado.precision_m || 0)} m</p>` : ''}
        ${r?.pasos?.[0] ? `<p class="fe-ind">➡️ ${indicacion(r.pasos[0]).texto}</p>` : ''}`;
    }
    if (el.hidden || el._consulta !== consulta) return;   // la cerraron o hay una consulta más nueva
    cuerpo.innerHTML = (`<div class="info-sitio">
      <h4>${esDestino ? (res?.destino?.nombre || 'Destino') : (estado.nombreOrigen || 'Punto de partida')}</h4>
      <p>📍 ${d.texto}</p>
      <p>🏘️ ${lugar}</p>
      <p>🌊 ${Geo.fmtNum(rio, 0)} m del cauce más cercano${res?.escenario === 'inundacion' && rio < CONFIG.FRANJA_INUNDACION_M ? ' · <b class="rojo">dentro de la franja simulada</b>' : ''}</p>
      ${extra}
      <small>${p[1].toFixed(5)}, ${p[0].toFixed(5)} · OSM · Gobernación del Valle</small>
    </div>`);
    if (prefSitio(cual).left == null && !abierta) junteAlMarcador(el, p);   // ya con su alto real
  }

  /** Las rutas se ven sobre el mapa de vías (calles con nombre). Se recuerda la base previa. */
  function usarMapaDeVias() {
    if (!Mapa.baseActual || Mapa.baseActual() === 'vias') return;
    if (estado.basePrevia == null) estado.basePrevia = Mapa.baseActual();
    Mapa.cambiarBase('vias');
  }

  function dibujar(res, encuadrar = true) {
    usarMapaDeVias();
    const color = ESCENARIOS[res.escenario].color;
    // Las alternativas primero y la elegida al final (queda encima).
    const feats = res.rutas.map((r, i) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: r.coords }, properties: { color, sel: i === res.sel, i } }));
    feats.sort((a, b) => a.properties.sel - b.properties.sel);
    mapa().getSource('ruta').setData({ type: 'FeatureCollection', features: feats });
    estado.marcadorDestino?.remove();
    const rotulo = res.destino.tipo === 'Elegido' ? '📌 Tu destino' : res.escenario === 'sismo' ? '🟢 Espacio abierto' : '⛰️ Zona más segura';
    estado.marcadorDestino = pin(res.destino.punto, 'destino', rotulo);
    if (!encuadrar) return;
    const todas = res.rutas.flatMap((r) => r.coords);
    const lons = todas.map((c) => c[0]), lats = todas.map((c) => c[1]);
    mapa().fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 120, pitch: 50, duration: 1500, maxZoom: 16.5 });
  }

  function seleccionarRuta(i) {
    const res = estado.resultado; if (!res || !res.rutas[i]) return;
    res.sel = i;
    res.avisos = advertencias(res.escenario, res.destino, res.rutas[i].coords);
    detenerAnimacion();
    mapa().getSource('trafico')?.setData(vacio());
    hud('');
    dibujar(res, false);
    pintarResultado(res);
  }

  /** Resumen en el panel: rutas, sitios, avisos, enlaces e indicaciones. */
  const horaEvento = () => (estado.hora ?? new Date().getHours());

  /** Modelo de movilidad de una ruta (se recalcula si cambia la hora). */
  function modeloDe(res, r, modo = res.modo) {
    const clave = `${modo}|${res.escenario}|${horaEvento()}`;
    r.modelos = r.modelos || {};
    if (!r.modelos[clave]) r.modelos[clave] = Movilidad.modelar(r, modo, res.escenario, horaEvento());
    return r.modelos[clave];
  }

  const fmtRango = (m) => `${Math.round(m.p10 / 60)}–${Math.round(m.p90 / 60)} min`;
  const HORAS = { 7: '7 a.m. (hora pico)', 12: '12 m.', 18: '6 p.m. (hora pico)', 22: '10 p.m.', 3: '3 a.m.' };

  /** Bloque «Modelo de movilidad» con la auditoría de contravía. */
  function htmlModelo(res, r) {
    const m = modeloDe(res, r);
    const c = m.contravia;
    const audit = res.modo === 'pie'
      ? '<span class="ok-evac">🚶 A pie puedes ir en cualquier sentido de la calle (por el andén).</span>'
      : !c ? '<span class="nota">Auditoría de contravía no disponible.</span>'
        : c.tramos === 0
          ? `<span class="ok-evac">✅ Sin contravía: ${c.revisados} tramos revisados contra ${res.modo === 'bici' ? 'los' : 'las'} 561 vías de un solo sentido de Cartago (OSM).</span>`
          : res.modo === 'bici'
            ? `<span class="aviso-evac">⚠️ ${Math.round(c.metros)} m en contravía (${c.vias.join(', ')}): en esos tramos bájate y camina con la bici.</span>`
            : `<span class="aviso-evac">⛔ ${c.tramos} tramo(s) en contravía (${c.vias.join(', ')}). Revisa la ruta.</span>`;
    return `
      <h5 class="sub-evac">🧮 Modelo de movilidad <small>(${m.muestras} simulaciones · ${HORAS[m.hora] || `${m.hora} h`})</small></h5>
      <div class="resultados modelo-evac">
        <div><small>Tiempo probable (P50)</small><b>${Math.round(m.p50 / 60)} min</b></div>
        <div><small>Rango P10–P90</small><b>${fmtRango(m)}</b></div>
        <div><small>Velocidad media</small><b>${Geo.fmtNum(m.v_media_kmh, 1)} km/h</b></div>
        <div><small>${res.modo === 'pie' ? 'Llegar en ≤ 10 min' : 'Factor de tráfico'}</small><b>${res.modo === 'pie' ? `${Math.round(m.prob_10min * 100)} %` : `×${Geo.fmtNum(m.factor_trafico, 2)}`}</b></div>
      </div>
      <p class="audit-evac">${audit}</p>
      <details class="pasos-evac"><summary>📐 Cómo se calcula</summary>
        <ul class="formulas-evac">
          <li><b>A pie</b> (Weidmann, 1993): v(ρ) = 1,34·[1 − e<sup>−1,913(1/ρ − 1/5,4)</sup>] m/s; ρ = personas por m² (${res.escenario === 'sismo' ? '0,3 a 1,8 en salida masiva' : '0,1 a 0,6'}).</li>
          <li><b>Vehículos</b>: t₀ = Σ dᵢ / min(vᵢ, límite); límite 50 km/h urbano y 30 km/h en zonas escolares y residenciales (Ley 2251 de 2022).</li>
          <li><b>Tráfico</b> (BPR): t = t₀·(1 + 0,15·x⁴), x = demanda/capacidad de la hora + oleada de la emergencia. Moto 0,6·x y bici 0,4·x (se filtran).</li>
          <li><b>Caos</b>: demoras en ${m.maniobras} giros (semáforos apagados tras un sismo) y obstrucciones aleatorias tipo Poisson (escombros, carros varados).</li>
          <li><b>Monte Carlo</b>: ${m.muestras} escenarios; P50 = la mitad llega antes; P90 = 9 de cada 10.</li>
        </ul>
        <small>Supuestos didácticos: sin tráfico en vivo y con un perfil de demanda típico, no medido en Cartago.</small>
      </details>
      <div class="botones"><button class="btn-fantasma" id="evacComparar">⚖️ Comparar a pie, bici, moto y carro</button></div>
      <div id="evacComparacion"></div>`;
  }

  /** Calcula la ruta de los 4 medios al mismo destino y los compara. */
  async function compararModos(res) {
    const caja = $('evacComparacion'); if (!caja) return;
    caja.innerHTML = '<p class="nota">⏳ Calculando las rutas de los 4 medios…</p>';
    try {
      const d = res.destino.punto;
      const [pie, bici, carro] = await Promise.all(['pie', 'bici', 'carro'].map((m) => rutas(res.origen, d, m).then((l) => l[0])));
      const filas = [['pie', pie], ['bici', bici], ['moto', carro], ['carro', carro]].map(([m, r]) => ({ m, r, mod: modeloDe(res, r, m) }));
      const mejor = filas.reduce((a, b) => (b.mod.p50 < a.mod.p50 ? b : a));
      caja.innerHTML = `
        <table class="tabla-evac">
          <tr><th>Medio</th><th>Distancia</th><th>P50</th><th>P10–P90</th><th>km/h</th><th>Contravía</th></tr>
          ${filas.map(({ m, r, mod }) => `<tr class="${mod === mejor.mod ? 'mejor' : ''}"><td>${mod.icono} ${mod.nombre}</td><td>${fmtKm(r.distancia_m)}</td><td><b>${Math.round(mod.p50 / 60)} min</b></td><td>${fmtRango(mod)}</td><td>${Geo.fmtNum(mod.v_media_kmh, 1)}</td><td>${m === 'pie' ? '—' : mod.contravia ? (mod.contravia.tramos ? (m === 'bici' ? `${Math.round(mod.contravia.metros)} m a pie` : '⛔') : '✅ 0') : '?'}</td></tr>`).join('')}
        </table>
        <div class="grafica-evac"><canvas id="evacGrafica" height="170"></canvas></div>
        <p class="nota">La barra va de P10 a P90 (9 de cada 10 simulaciones caen ahí) y el punto es la mediana. ${res.escenario === 'sismo' ? 'Tras un sismo la recomendación oficial es salir <b>a pie</b>: los vehículos bloquean el paso de los organismos de socorro.' : 'En inundación no cruces calles con agua corriendo, en ningún medio.'}</p>`;
      if (estado.grafica) estado.grafica.destroy();
      if (window.Chart) {
        estado.grafica = new Chart($('evacGrafica'), {
          data: {
            labels: filas.map((f) => `${f.mod.icono} ${f.mod.nombre}`),
            datasets: [
              { type: 'bar', label: 'P10–P90 (min)', data: filas.map((f) => [f.mod.p10 / 60, f.mod.p90 / 60]), backgroundColor: ['#34d399aa', '#60a5faaa', '#fbbf24aa', '#f87171aa'], borderRadius: 6, borderSkipped: false },
              { type: 'line', label: 'Mediana P50', data: filas.map((f) => f.mod.p50 / 60), showLine: false, pointRadius: 6, pointBackgroundColor: '#fff', pointBorderColor: '#0f172a' },
            ],
          },
          options: { indexAxis: 'y', responsive: true, plugins: { legend: { labels: { color: '#cbd5e1', boxWidth: 12 } } },
            scales: { x: { title: { display: true, text: 'minutos', color: '#94a3b8' }, ticks: { color: '#94a3b8' }, grid: { color: '#ffffff14' } }, y: { ticks: { color: '#e2e8f0' }, grid: { display: false } } } },
        });
      }
    } catch (e) {
      caja.innerHTML = `<p class="nota">❌ No se pudo comparar: ${e.message}</p>`;
    }
  }

  /* ------------------------------------------------------------------------
   * FICHAS DE PARTIDA Y LLEGADA + AVISO POR WHATSAPP
   *   Dirección al estilo colombiano («Carrera 4 con Calle 16») con las dos
   *   vías más cercanas según OSRM nearest (OpenStreetMap). Barrio y comuna
   *   salen de los polígonos de la Gobernación del Valle ya cargados.
   *   Los contactos se guardan SOLO en este navegador ('cv360.contactosEvac');
   *   WhatsApp se abre con el mensaje listo y la persona decide si lo envía.
   * ---------------------------------------------------------------------- */
  const cacheDireccion = new Map();
  const titulo = (t) => (t || '').toLowerCase().replace(/^barrio\s+/, '').replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  const LADO = { left: 'a tu izquierda', right: 'a tu derecha', 'slight left': 'a tu izquierda', 'slight right': 'a tu derecha', straight: 'al frente' };

  function direccion(p) {
    const k = p.map((x) => x.toFixed(5)).join(',');
    if (!cacheDireccion.has(k)) cacheDireccion.set(k, (async () => {
      let via = null, cruce = null, distVia = null;
      // Primero la red de calles para vehículos (todas con nombre); si no hay, la peatonal.
      for (const perfil of ['routed-car/nearest/v1/driving', 'routed-foot/nearest/v1/foot']) {
        try {
          const j = await fetch(`${OSRM}/${perfil}/${p[0]},${p[1]}?number=12`).then((r) => r.json());
          const ws = (j.waypoints || []).filter((w) => w.name);
          if (!ws.length) continue;
          via = ws[0].name; distVia = ws[0].distance;
          cruce = ws.find((w) => w.name !== via && w.distance < ws[0].distance + 90)?.name || null;
          break;
        } catch { /* sin red: solo barrio y comuna */ }
      }
      const E = Datos.estado;
      const barrio = E.barrios.features.find((f) => Geo.dentroDe(p, f.geometry))?.properties;
      const comuna = E.comunas.features.find((f) => Geo.dentroDe(p, f.geometry))?.properties.nombre || barrio?.comuna || null;
      let rural = null;
      if (!comuna) {
        const c = (E.corregimientos?.features || []).map((f) => ({ f, d: Geo.distanciaKm(p, f.geometry.coordinates) })).sort((a, b) => a.d - b.d)[0];
        if (c && c.d < 2) rural = `cerca de ${c.f.properties.nombre} (${c.f.properties.municipio || 'zona rural'})`;
      }
      return { via, cruce, distVia, barrio: barrio ? titulo(barrio.nombre) : null, comuna, rural,
        texto: via ? `${cruce ? `${via} con ${cruce}` : via}${distVia > 60 ? ` (a ${Math.round(distVia)} m)` : ''}` : 'Sin nombre de vía en OpenStreetMap' };
    })());
    return cacheDireccion.get(k);
  }

  async function llenarFichas(res, r) {
    const caja = $('evacFichas'); if (!caja) return;
    let [dO, dD] = await Promise.all([direccion(res.origen), direccion(res.destino.punto)]);
    // Si el lugar viene de «Mi perfil», manda la dirección registrada (la calle más cercana queda de referencia).
    if (estado.origenDireccion) dO = { ...dO, texto: `${estado.origenDireccion} (cerca de ${dO.texto})` };
    if (res.destino.direccion) dD = { ...dD, texto: `${res.destino.direccion} (cerca de ${dD.texto})` };
    estado.fichas = { origen: dO, destino: dD };
    if (!$('evacFichas') || estado.resultado !== res) return;
    const primero = r.pasos[0] ? indicacion(r.pasos[0]).texto : '';
    const ultimo = r.pasos[r.pasos.length - 1]?.maneuver;
    const lado = LADO[ultimo?.modifier] || null;
    const lugar = (d) => [d.barrio && `Barrio ${d.barrio}`, d.comuna, d.rural].filter(Boolean).join(' · ') || 'Fuera de los barrios de la cabecera';
    const rioO = distanciaAlRio(res.origen) * 1000, rioD = distanciaAlRio(res.destino.punto) * 1000;
    caja.innerHTML = `
      <div class="ficha-evac partida">
        <div class="fe-cab">🚩 <b>Partida</b></div>
        <b class="fe-nombre">${estado.nombreOrigen || 'Punto de partida'}</b>
        <p>📍 ${dO.texto}</p>
        <p>🏘️ ${lugar(dO)}</p>
        ${estado.origenEsGPS ? `<p>📡 GPS ± ${Math.round(estado.precision_m || 0)} m</p>` : ''}
        <p>🌊 ${Geo.fmtNum(rioO, 0)} m del cauce más cercano</p>
        <p class="fe-ind">➡️ ${primero}</p>
      </div>
      <div class="ficha-evac llegada">
        <div class="fe-cab">🏁 <b>Llegada</b></div>
        <b class="fe-nombre">${res.destino.nombre}</b>
        <p>📍 ${dD.texto}</p>
        <p>🏘️ ${lugar(dD)}</p>
        <p>🌊 ${Geo.fmtNum(rioD, 0)} m del cauce más cercano</p>
        ${lado ? `<p class="fe-ind">🎯 Al llegar, el sitio queda <b>${lado}</b></p>` : ''}
        <p class="fe-ind">✅ ${consejoLlegada(res)}</p>
      </div>
      <small class="fe-fuente">Direcciones: vías más cercanas en © OpenStreetMap (OSRM). Barrio y comuna: Gobernación del Valle.</small>`;
  }

  /* ---- Contactos y mensaje de WhatsApp ---- */
  /* Los contactos viven en «Mi perfil» (Perfil.contactos), solo en este navegador. */
  const contactosEvac = () => Perfil.contactos();
  /** Celular colombiano → formato internacional 57XXXXXXXXXX (o null si no es válido). */
  function normalizarCelular(t) {
    const d = String(t).replace(/\D/g, '');
    if (/^3\d{9}$/.test(d)) return `57${d}`;
    if (/^573\d{9}$/.test(d)) return d;
    return null;
  }
  const enmascarar = (tel) => `${tel.slice(2, 5)} ••• ${tel.slice(-4)}`;

  function mensajeWhatsApp(res) {
    const r = res.rutas[res.sel], m = modeloDe(res, r), f = estado.fichas || {};
    const esc = ESCENARIOS[res.escenario], perfil = CONFIG.PERFILES[res.modo];
    const llegada = estado.hora == null ? new Date(Date.now() + m.p50 * 1000).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }) : null;
    return [
      `🚨 *Simulacro de evacuación · Cartago Viva 360 IA*`,
      `${esc.icono} Escenario: *${esc.nombre}* · ${perfil.icono} ${perfil.nombre}`,
      ``,
      `🚩 *Salgo de:* ${estado.nombreOrigen || 'mi ubicación'}${f.origen ? `\n   ${f.origen.texto}${f.origen.barrio ? `, barrio ${f.origen.barrio}` : ''}${f.origen.comuna ? ` (${f.origen.comuna})` : ''}` : ''}`,
      `🏁 *Voy a:* ${res.destino.nombre}${f.destino ? `\n   📍 ${f.destino.texto}${f.destino.barrio ? `, barrio ${f.destino.barrio}` : ''}${f.destino.comuna ? ` (${f.destino.comuna})` : ''}` : ''}`,
      ``,
      `⏱️ Tiempo estimado: *${Math.round(m.p50 / 60)} min* (entre ${Math.round(m.p10 / 60)} y ${Math.round(m.p90 / 60)} min) · ${fmtKm(r.distancia_m)}`,
      llegada ? `🕒 Llegada aprox.: ${llegada}` : `🕒 Hora simulada del evento: ${m.hora}:00`,
      `🗺️ Ruta: ${enlaces.googleMaps(res.origen, res.destino.punto, res.modo, false)}`,
      ``,
      Perfil.datos().nombre ? `— ${Perfil.datos().nombre}` : null,
      `_Simulación educativa, no es una alerta oficial. Emergencias: 123._`,
    ].filter((x) => x != null).join('\n');
  }

  /**
   * Lo que el Mensajero necesita de la simulación actual (o null si no hay ruta):
   * destino, tiempos P10/P50/P90, resumen completo y, si el origen es el GPS, su precisión.
   */
  function contextoMensaje() {
    const res = estado.resultado; if (!res) return null;
    const r = res.rutas[res.sel], m = modeloDe(res, r), f = estado.fichas || {};
    return {
      escenario: ESCENARIOS[res.escenario].nombre, modo: CONFIG.PERFILES[res.modo].nombre,
      origen: { nombre: estado.nombreOrigen || 'mi ubicación', punto: res.origen, dir: f.origen || null },
      destino: { nombre: res.destino.nombre, punto: res.destino.punto, dir: f.destino || null },
      p10: m.p10, p50: m.p50, p90: m.p90, distancia: fmtKm(r.distancia_m),
      gps: estado.origenEsGPS ? { precision: estado.precision_m || 0, t: Date.now() } : null,
      resumen: mensajeWhatsApp(res).split('\n').filter((l) => !/Simulación educativa|Simulacro de evacuación|^— /.test(l)).join('\n').trim(),
    };
  }

  function pintarContactos(res) {
    const caja = $('evacContactos'); if (!caja) return;
    const l = contactosEvac();
    caja.innerHTML = l.length
      ? l.map((c, i) => `<div class="contacto-evac"><span>👤 ${c.nombre} <small>${enmascarar(c.tel)}</small></span><span><button class="btn-wa" data-wa="${i}">🟢 Enviar</button><button class="btn-x" data-quitar="${i}" title="Quitar contacto">✕</button></span></div>`).join('')
      : '<p class="nota">Agrega a tu familia o acudientes: el mensaje sale con tu ruta, el tiempo estimado y la dirección de llegada.</p>';
    caja.querySelectorAll('[data-wa]').forEach((b) => { b.onclick = () => window.open(`https://wa.me/${l[+b.dataset.wa].tel}?text=${encodeURIComponent(mensajeWhatsApp(res))}`, '_blank', 'noopener'); });
    caja.querySelectorAll('[data-quitar]').forEach((b) => { b.onclick = () => { Perfil.quitarContacto(l[+b.dataset.quitar].tel); pintarContactos(res); }; });
  }

  function conectarWhatsApp(res) {
    const resumen = $('evacWaResumen');
    if (resumen) {
      const l = contactosEvac();
      resumen.innerHTML = l.length ? `👪 ${l.map((c) => c.nombre.split(' ')[0]).join(', ')} · elige un aviso:` : 'Aún no tienes familia registrada: agrégala en el mensajero.';
    }
    document.querySelectorAll('[data-msj]').forEach((b) => {
      b.onclick = () => Mensajero.abrir(b.dataset.msj ? { plantillas: b.dataset.msj.split(','), simulacro: true } : { simulacro: true });
    });
    pintarContactos(res);
    const f = $('evacNuevoContacto');
    if (f) f.onsubmit = (e) => {
      e.preventDefault();
      if (!Perfil.agregarContacto(f.nombre.value.trim().slice(0, 30), f.tel.value)) { App.toast('Escribe un celular colombiano de 10 dígitos (empieza por 3).'); return; }
      f.reset(); pintarContactos(res);
    };
    document.querySelectorAll('[data-perfil]').forEach((b) => { b.onclick = () => Perfil.abrir(); });
    const c = $('evacCompartir');
    if (c) c.onclick = async () => {
      const texto = mensajeWhatsApp(res);
      if (navigator.share) { try { await navigator.share({ title: 'Simulacro de evacuación', text: texto }); return; } catch { /* cancelado */ } }
      await navigator.clipboard?.writeText(texto); App.toast('📋 Mensaje copiado: pégalo en WhatsApp.');
    };
  }

  function pintarResultado(res) {
    const esc = ESCENARIOS[res.escenario], perfil = CONFIG.PERFILES[res.modo];
    const r = res.rutas[res.sel];
    const o = res.origen, d = res.destino.punto, gps = estado.origenEsGPS;
    $('evacResultado').innerHTML = `
      <div class="resultados">
        <div><small>Destino</small><b class="corto">${res.destino.nombre}</b></div>
        <div><small>Distancia ${perfil.nombre}</small><b>${fmtKm(r.distancia_m)}</b></div>
        <div><small>Tiempo libre (OSRM)</small><b>${fmtMin(r.duracion_s)}</b></div>
        <div><small>${res.escenario === 'inundacion' ? 'Tu punto está a' : 'Rutas encontradas'}</small><b>${res.escenario === 'inundacion' ? `${Geo.fmtNum(res.origen_dist_rio_m, 0)} m del cauce` : res.rutas.length}</b></div>
      </div>
      ${res.avisos.map((a) => `<p class="aviso-evac">${a}</p>`).join('')}
      <div class="fichas-evac" id="evacFichas"><p class="nota">⏳ Buscando direcciones de partida y llegada…</p></div>
      <div class="wa-evac">
        <h5 class="sub-evac">📲 Avisar a mi familia por WhatsApp</h5>
        <p class="wa-resumen" id="evacWaResumen"></p>
        <div class="wa-atajos">
          <button class="wa-atajo" data-msj="evacuando">🚨 Mi ruta y llegada</button>
          <button class="wa-atajo" data-msj="bien,aqui">✅ Estoy bien + dónde estoy</button>
          <button class="wa-atajo" data-msj="llegue">🏁 Ya llegué</button>
          <button class="wa-atajo urgente" data-msj="ayuda">🆘 Necesito ayuda</button>
        </div>
        <button class="btn wa-abrir" data-msj="">💬 Redactar mensaje, ubicación en vivo y SMS</button>
        <small class="fe-fuente">🔒 Tu familia y tu ubicación quedan solo en este navegador (<button class="enlace" data-perfil>👤 Mi perfil</button>). WhatsApp se abre con el mensaje listo: tú decides si lo envías.</small>
      </div>
      ${htmlModelo(res, r)}
      ${res.rutas.length > 1 ? `<h5 class="sub-evac">Rutas alternativas <small>(toca una o tócala en el mapa)</small></h5>
      <div class="rutas-evac">${res.rutas.map((x, i) => `
        <button data-ruta="${i}" class="${i === res.sel ? 'activo' : ''}"><b>Ruta ${i + 1}</b>${x.etiquetas.map((e) => `<span class="chip-evac">${e}</span>`).join('')}<small>${fmtKm(x.distancia_m)} · ${fmtMin(x.duracion_s)}</small></button>`).join('')}</div>` : ''}
      ${res.sitios.length > 1 ? `<h5 class="sub-evac">Otros sitios seguros evaluados</h5>
      <div class="rutas-evac">${res.sitios.map((s, i) => `
        <button data-sitio="${i}" class="${s.destino === res.destino ? 'activo' : ''}"><b class="corto">${s.destino.nombre}</b><small>${fmtKm(s.distancia_m)} · ${fmtMin(s.duracion_s)}</small></button>`).join('')}</div>` : ''}
      <div class="barra-progreso" title="Avance del recorrido simulado"><i id="evacProgreso"></i></div>
      <div class="botones">
        <button class="btn" id="evacRepetir">▶ Simular recorrido</button>
        <button class="btn-fantasma" id="evacEnVivo" title="Sigue tu posición real con el GPS del celular">🧭 Guiarme en vivo</button>
      </div>
      <p class="nota">🚦 El modelo estima el tráfico, pero no lo mide en vivo. Para tráfico real, cierres y la ruta más rápida del momento, abre:</p>
      <div class="botones">
        <a class="btn-fantasma" target="_blank" rel="noopener" href="${enlaces.googleMaps(o, d, res.modo, gps)}">🗺️ Google Maps ${gps ? '(navegar)' : ''}</a>
        <a class="btn-fantasma" target="_blank" rel="noopener" href="${enlaces.waze(d)}" title="Waze siempre sale desde donde está tu celular y calcula en carro">🚙 Waze (desde donde estás)</a>
        <a class="btn-fantasma" target="_blank" rel="noopener" href="${enlaces.googleEarth(d)}">🌍 Google Earth</a>
      </div>
      <details class="pasos-evac"><summary>🧭 Indicaciones paso a paso (${r.pasos.length})</summary>
        <ol>${r.pasos.map((p) => { const x = indicacion(p); return `<li><span>${x.icono}</span>${x.texto}${x.distancia_m > 0 ? ` <small>· ${fmtKm(x.distancia_m)}</small>` : ''}</li>`; }).join('')}</ol>
      </details>
      <p class="nota">${esc.icono} Recuerda: ${esc.pasos[2]}${res.modo !== 'pie' && res.escenario === 'sismo' ? ' Tras un sismo, sal primero a pie; el vehículo solo después, si las vías están despejadas.' : ''}</p>
      <p class="fuente-pie">Rutas: OSRM (FOSSGIS) sobre calles de © OpenStreetMap, sin tráfico. Destinos: parques del POT (Gobernación del Valle) e instituciones (OSM); no son puntos de encuentro oficiales.${res.escenario === 'inundacion' ? ` Franja de ${CONFIG.FRANJA_INUNDACION_M} m: simulación geométrica, no el mapa oficial de amenaza.` : ''} Tu ubicación no se guarda ni se envía a la IA.</p>`;
    $('evacRepetir').onclick = () => animarRecorrido(res, progreso);
    $('evacComparar').onclick = () => compararModos(res);
    llenarFichas(res, r).catch(() => {});
    conectarWhatsApp(res);
    $('evacEnVivo').onclick = guiarEnVivo;
    $('evacResultado').querySelectorAll('[data-ruta]').forEach((b) => { b.onclick = () => seleccionarRuta(+b.dataset.ruta); });
    $('evacResultado').querySelectorAll('[data-sitio]').forEach((b) => {
      b.onclick = () => { const s = res.sitios[+b.dataset.sitio]; elegirDestino({ ...s.destino }, { conservarTipo: true }); simular(res.escenario).catch(() => {}); };
    });
  }

  const progreso = (t) => { const b = $('evacProgreso'); if (b) b.style.width = `${(t * 100).toFixed(1)}%`; };

  /* ------------------------------------------------------------------------
   * 13. FLUJO PRINCIPAL
   * ---------------------------------------------------------------------- */
  /** Fija el punto de partida y coloca su marcador. */
  function fijarOrigen(lnglat, nombre = 'Punto elegido', { gps = false } = {}) {
    estado.origen = [lnglat[0], lnglat[1]];
    estado.nombreOrigen = nombre;
    estado.origenDireccion = null;     // la pone origenDesdeLugar si el lugar tiene dirección registrada
    estado.origenEsGPS = gps;
    if (!gps) { estado.marcadorYo?.remove(); estado.marcadorYo = null; mapa().getSource('precision')?.setData(vacio()); }
    estado.marcadorOrigen?.remove();
    estado.marcadorOrigen = pin(estado.origen, 'origen', gps ? '📍 Estás aquí' : '📍 Partida');
    $('evacOrigen').innerHTML = gps
      ? `Tu ubicación real <small>(± ${Math.round(estado.precision_m)} m)</small> · <button class="enlace" id="evacCorregir">corregir tocando el mapa</button>`
      : `${nombre}`;
    $('evacCorregir')?.addEventListener('click', () => { App.toast('Toca el mapa en el lugar exacto donde estás.'); Mapa.capturarClic((ll) => fijarOrigen([ll.lng, ll.lat], 'Mi ubicación (corregida)')); });
    $('btnEvacuar').disabled = false;
  }

  /** Destino: 'auto' (sitio seguro) o uno elegido { nombre, tipo, punto }. */
  function elegirDestino(destino, { conservarTipo = false } = {}) {
    if (!destino) {
      estado.destinoModo = 'auto'; estado.destino = null;
      $('evacDestino').textContent = 'Automático: el sitio seguro más rápido de alcanzar según el escenario.';
    } else {
      estado.destinoModo = 'elegido';
      estado.destino = { ...destino, tipo: conservarTipo ? destino.tipo : destino.tipo || 'Elegido' };
      $('evacDestino').textContent = `Elegido: ${estado.destino.nombre}`;
    }
    // Botón activo: sitio seguro (automático o uno de los evaluados), institución o punto del mapa.
    const boton = !destino || conservarTipo ? 'auto' : destino.tipo === 'Elegido' ? 'mapa' : 'inst';
    document.querySelectorAll('#evacDestinoModo button').forEach((b) => b.classList.toggle('activo', b.dataset.dest === boton));
  }

  function seleccionarModo(m) {
    estado.modo = CONFIG.PERFILES[m] ? m : 'pie';
    document.querySelectorAll('#evacModo button').forEach((b) => b.classList.toggle('activo', b.dataset.modo === estado.modo));
    $('evacModoNota').textContent = {
      pie: 'Recomendado en una emergencia: a pie evitas trancones y llegas a espacios abiertos. Puedes ir por el andén en cualquier sentido.',
      bici: 'Bicicleta: respeta el sentido de la vía. Si un tramo va en contravía, la ruta te indica bajarte y caminar con ella.',
      moto: 'Moto: mismas normas que el carro (Código Nacional de Tránsito): sin contravía, sin andenes ni ciclorrutas. Casco y velocidad ≤ 50 km/h.',
      carro: 'Carro: la ruta respeta los sentidos viales de Cartago (se audita tramo por tramo). En emergencia no bloquees vías de socorro ni cruces calles inundadas.',
    }[estado.modo];
  }

  /** Limpia rutas, marcadores, animaciones y guía. */
  function limpiar() {
    avisarMovil('limpiar');
    detenerAnimacion();
    detenerGuia();
    cancelAnimationFrame(estado.animFranja);
    mapa().getSource('ruta')?.setData(vacio());
    mapa().getSource('trafico')?.setData(vacio());
    hud('');
    mapa().setPadding(SIN_RELLENO);
    estado.popupSitio?.remove(); estado.popupSitio = null;
    document.body.classList.remove('simulando-evac');
    mapa().setLayoutProperty('franja-agua', 'visibility', 'none');
    ['marcadorDestino', 'caminante'].forEach((k) => { estado[k]?.remove(); estado[k] = null; });
    banner('');
    $('evacResultado').innerHTML = '';
    if (estado.basePrevia) { Mapa.cambiarBase(estado.basePrevia); estado.basePrevia = null; }
  }

  /**
   * Ejecuta la simulación completa (también la invoca VIVA IA).
   * @param {'sismo'|'inundacion'} escenario
   * @returns {Promise<object>} resumen serializable para la IA (sin coordenadas del usuario)
   */
  async function simular(escenario = estado.escenario) {
    if (!estado.origen) throw new Error('Primero elige un punto de partida');
    estado.escenario = escenario;
    App.pestana('evac');
    seleccionarEscenario(escenario);
    limpiar();
    $('btnEvacuar').disabled = true;
    $('evacResultado').innerHTML = `<p class="nota">⏳ Calculando rutas ${CONFIG.PERFILES[estado.modo].nombre}…</p>`;
    try {
      avisarMovil('inicio', { escenario });
      if (escenario === 'sismo') {
        App.toast('🌎 ¡Está temblando! Agáchate, cúbrete y sujétate…', CONFIG.DURACION_TEMBLOR_MS);
        await Promise.all([temblor(), calcular(estado.origen, escenario, estado.modo).then((r) => { estado.resultado = r; })]);
      } else {
        App.toast('🌊 Lluvia intensa: el río sube. Aléjate del cauce.', 3500);
        mapa().flyTo({ center: estado.origen, zoom: 14, pitch: 55, duration: 1500 });
        crecerFranja();
        estado.resultado = await calcular(estado.origen, escenario, estado.modo);
      }
      const res = estado.resultado;
      avisarMovil('ruta', { escenario });
      await Movilidad.cargarSentidos().catch(() => null);
      dibujar(res);
      pintarResultado(res);
      setTimeout(() => animarRecorrido(res, progreso), 1700);
      const r = res.rutas[res.sel];
      return {
        tipo: 'SIMULACIÓN educativa', escenario: ESCENARIOS[escenario].nombre, medio: CONFIG.PERFILES[res.modo].nombre,
        origen: estado.nombreOrigen, destino: res.destino.nombre, tipo_destino: res.destino.tipo,
        distancia_km: +(r.distancia_m / 1000).toFixed(2), tiempo_min_sin_trafico: Math.round(r.duracion_s / 60),
        modelo_movilidad: (() => { const m = modeloDe(res, r); return { hora: m.hora, tiempo_probable_min: Math.round(m.p50 / 60), rango_p10_p90_min: [Math.round(m.p10 / 60), Math.round(m.p90 / 60)], velocidad_media_kmh: +m.v_media_kmh.toFixed(1), tramos_en_contravia: m.contravia?.tramos ?? null, metodo: 'Monte Carlo con BPR (tráfico), Weidmann (peatones) y límite legal de 50 km/h' }; })(),
        rutas_alternativas: res.rutas.map((x) => ({ km: +(x.distancia_m / 1000).toFixed(2), min: Math.round(x.duracion_s / 60), etiquetas: x.etiquetas })),
        distancia_origen_al_cauce_m: res.origen_dist_rio_m, advertencias: res.avisos,
        nota: 'tiempo_min_sin_trafico es el de OSRM; modelo_movilidad es la estimación con tráfico y caos. En la app hay botones para abrir la ruta en Google Maps o Waze con tráfico en vivo, y para guiarse con el GPS real.',
        advertencia: 'Destinos no oficiales; franja de inundación hipotética; consultar el plan escolar y municipal de gestión del riesgo.',
      };
    } catch (e) {
      $('evacResultado').innerHTML = `<p class="nota">❌ ${e.message}. Prueba otro punto de partida o destino.</p>`;
      throw e;
    } finally {
      $('btnEvacuar').disabled = false;
    }
  }

  /* ------------------------------------------------------------------------
   * 14. INTERFAZ (pestaña 🚨 Evacuar)
   * ---------------------------------------------------------------------- */
  function seleccionarEscenario(e) {
    estado.escenario = e;
    document.querySelectorAll('#evacEscenario button').forEach((b) => b.classList.toggle('activo', b.dataset.esc === e));
    $('evacPasos').innerHTML = ESCENARIOS[e].pasos.map((p) => `<li>${p}</li>`).join('');
  }

  const normalizar = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const buscarInstitucion = (nombre) => Datos.estado.instituciones.features.find((x) => normalizar(x.properties.nombre).includes(normalizar(nombre)));

  /** Busca una institución por nombre aproximado y la usa como origen. */
  function origenDesdeInstitucion(nombre) {
    const f = buscarInstitucion(nombre);
    if (!f) return null;
    fijarOrigen(f.geometry.coordinates, f.properties.nombre);
    return f.properties.nombre;
  }

  /** Busca una institución por nombre y la usa como destino. */
  function destinoDesdeInstitucion(nombre) {
    const f = buscarInstitucion(nombre);
    if (!f) return null;
    elegirDestino({ nombre: f.properties.nombre, tipo: f.properties.nivel || 'Institución', punto: f.geometry.coordinates });
    return f.properties.nombre;
  }

  /** Qué hacer al llegar: en un sitio seguro, el paso 4 del escenario; en un lugar propio, revisar antes de entrar. */
  function consejoLlegada(res) {
    if (res.destino.tipo !== 'Elegido') return ESCENARIOS[res.escenario].pasos[3];
    return res.escenario === 'sismo'
      ? 'Antes de entrar revisa grietas, olor a gas y cables caídos; si hay daños o réplicas, quédate en un espacio abierto.'
      : 'Confirma que el sitio queda fuera de la zona que se inunda y aléjate de los cauces.';
  }

  /* ---- Mis lugares (Mi perfil) como partida o destino ---- */
  function origenDesdeLugar(l) {
    fijarOrigen(l.punto, `${Perfil.TIPOS[l.tipo]?.icono || '📌'} ${l.etiqueta}`);
    estado.origenDireccion = l.direccionNormal || l.direccion || null;
    mapa().flyTo({ center: l.punto, zoom: 15.5, pitch: 50 });
    App.pestana('evac');
  }
  function destinoDesdeLugar(l) {
    elegirDestino({ nombre: `${Perfil.TIPOS[l.tipo]?.icono || '📌'} ${l.etiqueta}`, tipo: 'Elegido', punto: l.punto, direccion: l.direccionNormal || l.direccion || null });
    estado.marcadorDestino?.remove();
    estado.marcadorDestino = pin(l.punto, 'destino', `⭐ ${l.etiqueta}`);
    document.querySelectorAll('#evacDestinoModo button').forEach((x) => x.classList.toggle('activo', x.dataset.dest === 'mio'));
    $('evacDestInst').hidden = true; $('evacDestMio').hidden = false; $('evacDestMio').value = l.id;
  }
  /** Llena los selectores de partida y destino con los lugares ubicados de Mi perfil. */
  function llenarMisLugares() {
    const l = Perfil.lugares();
    const op = (t) => `<option value="">${t}</option>` + l.map((x) => `<option value="${x.id}">${Perfil.TIPOS[x.tipo]?.icono || '📌'} ${x.etiqueta}${x.horario ? ` · ${Perfil.HORARIOS[x.horario].split(' ')[0].toLowerCase()}` : ''}</option>`).join('');
    $('evacMio').innerHTML = l.length ? op('— Elegir uno de mis lugares —') : '<option value="">— Agrega tus lugares en 👤 Mi perfil —</option>';
    $('evacDestMio').innerHTML = l.length ? op('— Destino: uno de mis lugares —') : '<option value="">— Agrega tus lugares en 👤 Mi perfil —</option>';
    // Sugerencia según el horario: «a esta hora sueles estar en…»
    const ahora = Perfil.lugarAhora(estado.hora ?? new Date().getHours());
    const sug = $('evacSugerencia');
    sug.hidden = !ahora;
    if (ahora) {
      sug.innerHTML = `🕘 A esta hora sueles estar en <b>${ahora.etiqueta}</b>. <button class="enlace" id="evacUsarSug">Simular desde allí</button>`;
      $('evacUsarSug').onclick = () => origenDesdeLugar(ahora);
    }
  }

  /** Configuración desde VIVA IA: medio de transporte y destino opcionales. */
  function configurar({ modo, destino } = {}) {
    if (modo) seleccionarModo(modo);
    if (destino === '' || destino == null) return { ok: true };
    if (/seguro|auto/i.test(destino)) { elegirDestino(null); return { ok: true }; }
    return destinoDesdeInstitucion(destino) ? { ok: true } : { ok: false, error: `No encontré «${destino}» entre las instituciones` };
  }

  function conectar() {
    crearCapas();
    const opciones = '<option value="">— Elegir colegio o universidad —</option>' + Datos.estado.instituciones.features
      .map((f) => f.properties.nombre).sort((a, b) => a.localeCompare(b, 'es')).map((n) => `<option>${n}</option>`).join('');
    const sel = $('evacInst');
    sel.innerHTML = opciones;
    sel.onchange = () => { if (sel.value) { origenDesdeInstitucion(sel.value); mapa().flyTo({ center: estado.origen, zoom: 15.5, pitch: 50 }); } };
    llenarMisLugares();
    Perfil.alCambiar(llenarMisLugares);
    $('evacMio').onchange = (e) => { const l = Perfil.lugares().find((x) => x.id === e.target.value); if (l) origenDesdeLugar(l); };
    $('evacDestMio').onchange = (e) => { const l = Perfil.lugares().find((x) => x.id === e.target.value); if (l) destinoDesdeLugar(l); };
    const selD = $('evacDestInst');
    selD.innerHTML = opciones.replace('Elegir colegio o universidad', 'Destino: colegio o universidad');
    selD.onchange = () => { if (selD.value) destinoDesdeInstitucion(selD.value); };

    document.querySelectorAll('#evacEscenario button').forEach((b) => { b.onclick = () => seleccionarEscenario(b.dataset.esc); });
    document.querySelectorAll('#evacModo button').forEach((b) => { b.onclick = () => seleccionarModo(b.dataset.modo); });
    $('evacHora').onchange = (e) => {
      estado.hora = e.target.value === '' ? null : +e.target.value;
      llenarMisLugares();
      if (estado.resultado) pintarResultado(estado.resultado);   // recalcula el modelo con la nueva hora
    };
    Movilidad.cargarSentidos().catch((e) => console.warn('Sentidos viales no disponibles:', e));
    document.querySelectorAll('#evacDestinoModo button').forEach((b) => {
      b.onclick = () => {
        selD.hidden = b.dataset.dest !== 'inst';
        $('evacDestMio').hidden = b.dataset.dest !== 'mio';
        if (b.dataset.dest === 'mio' && !Perfil.lugares().length) { App.toast('Primero agrega tus lugares en 👤 Mi perfil.'); Perfil.abrir(); }
        if (b.dataset.dest === 'auto') elegirDestino(null);
        else if (b.dataset.dest === 'mapa') {
          App.toast('Toca el mapa en el lugar al que quieres llegar.');
          Mapa.capturarClic((ll) => {
            elegirDestino({ nombre: 'Punto elegido en el mapa', tipo: 'Elegido', punto: [ll.lng, ll.lat] });
            estado.marcadorDestino?.remove();
            estado.marcadorDestino = pin([ll.lng, ll.lat], 'destino', '📌 Tu destino');
          });
        }
        document.querySelectorAll('#evacDestinoModo button').forEach((x) => x.classList.toggle('activo', x === b));
      };
    });
    $('btnEvacMapa').onclick = () => {
      App.toast('Toca el mapa para elegir tu punto de partida.');
      Mapa.capturarClic((ll) => fijarOrigen([ll.lng, ll.lat]));
    };
    $('btnEvacGPS').onclick = () => usarMiUbicacion();
    $('btnEvacuar').onclick = () => simular().catch(() => {});
    $('btnEvacLimpiar').onclick = limpiar;
    $('chkParques').onchange = (e) => mapa().setLayoutProperty('parques', 'visibility', e.target.checked ? 'visible' : 'none');
    seleccionarEscenario('sismo');
    seleccionarModo('pie');
  }

  /* API pública */
  return { contextoMensaje, conectar, simular, fijarOrigen, origenDesdeLugar, destinoDesdeLugar, origenDesdeInstitucion, destinoDesdeInstitucion, configurar, usarMiUbicacion, guiarEnVivo, limpiar, CONFIG, ESCENARIOS };
})();
