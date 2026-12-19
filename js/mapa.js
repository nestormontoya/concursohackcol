/**
 * ============================================================================
 *  MÓDULO: Mapa — mapa 3D (MapLibre GL) y sus capas
 * ============================================================================
 *  RESPONSABILIDAD  Crear el mapa, sus mapas base y relieve, las capas de
 *                   datos, las interacciones (hover, clic, fichas), los
 *                   filtros de sismos y las animaciones sísmicas.
 *                   Expone una API pequeña (setCapa, volarA, filtro…) que
 *                   usan la interfaz y VIVA IA: así la IA solo puede hacer
 *                   acciones VALIDADAS sobre el mapa.
 *  DEPENDENCIAS     maplibregl, Geo, Datos, App (fichas).
 *  MAPAS BASE       Esri World Imagery / Dark Gray / Street (sin clave).
 *  RELIEVE          Mapzen Terrain Tiles en AWS (codificación terrarium).
 *  PARA AGREGAR UNA CAPA
 *    1) addSource + addLayer en agregarCapas();
 *    2) registrar sus ids en el diccionario CAPAS;
 *    3) agregar la casilla en index.html con data-capa="nombre".
 * ============================================================================
 */
const Mapa = (() => {
  let map;
  const marcadores = { municipios: [], comunas: [], clima: [], instituciones: [], corregimientos: [] };
  const filtro = { magMin: 4, anioDesde: 1970, anioHasta: 2100, radioKm: 200 };
  let seleccionado = null; // sismo elegido
  let animOndas = null, animPulso = null, animPlay = null;
  const visibles = new Set(['municipios', 'comunas', 'sismos', 'instituciones', 'corregimientos']);
  let capturaClic = null; // callback de un solo uso para el próximo clic en el mapa

  /** Entrega el próximo clic del mapa a `cb(lngLat)` en lugar de abrir fichas. */
  function capturarClic(cb) {
    capturaClic = cb;
    map.getCanvas().style.cursor = 'crosshair';
  }

  const COLORES_COMUNA = ['#2dd4bf', '#a78bfa', '#f472b6', '#fbbf24', '#60a5fa', '#34d399', '#fb923c', '#e879f9', '#22d3ee'];

  const ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services';
  /**
   * Mapas base (todos sin clave de API, con CORS abierto).
   *  · etiquetas: capas transparentes que se ponen ENCIMA del mapa base
   *    (nombres de lugares, vías). Se dibujan debajo de los datos propios.
   *  · OSM estándar muestra los nombres y números de calles, carreras y
   *    avenidas de Cartago tal como los mapea la comunidad OpenStreetMap
   *    (uso moderado según la política de teselas de la OSMF).
   */
  const BASES = {
    vias: {
      // Mapa VECTORIAL de vías al estilo de Google Maps: calles, carreras y avenidas
      // con su nombre y número, sentidos de vía, edificios y sitios. Fuente: OpenFreeMap
      // (estilo «Liberty», datos OpenStreetMap), gratis y sin clave. Las teselas de
      // Google Maps no se pueden usar sin clave ni fuera de su API, por eso se usa esta.
      nombre: 'Vías', icono: '🧭', vector: 'https://tiles.openfreemap.org/styles/liberty',
      tiles: [`${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`],
      attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> · © OpenMapTiles · © Colaboradores de OpenStreetMap',
      etiquetas: [], saturacion: 0,
    },
    satelite: {
      nombre: 'Satélite', icono: '🛰️',
      tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`],
      attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics',
      etiquetas: [`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`],
      saturacion: -0.15,
    },
    hibrido: {
      nombre: 'Híbrido', icono: '🛣️',
      tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`],
      attribution: 'Imágenes © Esri, Maxar · Vías © Esri, HERE, Garmin, © OpenStreetMap',
      etiquetas: [`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`, `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`],
      saturacion: -0.1,
    },
    osm: {
      nombre: 'Calles OSM', icono: '🗺️',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      attribution: '© Colaboradores de OpenStreetMap',
      etiquetas: [], saturacion: 0, max: 19,
    },
    calles: {
      nombre: 'Calles Esri', icono: '🚏',
      tiles: [`${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`],
      attribution: '© Esri, HERE, Garmin, © OpenStreetMap',
      etiquetas: [], saturacion: 0,
    },
    topo: {
      nombre: 'Topográfico', icono: '⛰️',
      tiles: [`${ESRI}/World_Topo_Map/MapServer/tile/{z}/{y}/{x}`],
      attribution: '© Esri, HERE, Garmin, FAO, NOAA, USGS, © OpenStreetMap',
      etiquetas: [], saturacion: 0,
    },
    oscuro: {
      nombre: 'Oscuro', icono: '🌑',
      tiles: [`${ESRI}/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`],
      attribution: '© Esri, HERE, Garmin, © OpenStreetMap',
      etiquetas: [`${ESRI}/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`],
      saturacion: 0,
    },
  };
  let baseActual = 'satelite';
  /* Interruptor de tooltips (preferencia guardada en este navegador). */
  let tooltipsActivos = localStorage.getItem('cv360.tooltips') !== 'no';
  let cerrarTooltips = () => {};
  function tooltips(on) {
    if (on === undefined) return tooltipsActivos;
    tooltipsActivos = !!on;
    localStorage.setItem('cv360.tooltips', on ? 'si' : 'no');
    if (!on) cerrarTooltips();
    const c = document.getElementById('chkTooltips'); if (c) c.checked = tooltipsActivos;
    return tooltipsActivos;
  }
  let estiloVector = null;      // estilo vectorial descargado una sola vez
  let turnoBase = 0;            // evita carreras si se cambia de base muy rápido

  /** Quita las capas del mapa vectorial (prefijo «v-»). */
  function quitarVector() {
    map.getStyle().layers.filter((l) => l.id.startsWith('v-')).forEach((l) => map.removeLayer(l.id));
  }

  /** Pone las capas del estilo vectorial debajo de los datos propios del proyecto. */
  async function ponerVector(url, turno) {
    if (!estiloVector) estiloVector = await fetch(url).then((r) => r.json());
    if (turno !== turnoBase) return;               // el usuario ya eligió otra base
    const s = estiloVector;
    if (!map.getSource('openmaptiles')) map.addSource('openmaptiles', s.sources.openmaptiles);
    map.setGlyphs(s.glyphs);
    map.setSprite(s.sprite);
    const antes = map.getLayer('municipios-relleno') ? 'municipios-relleno' : undefined;
    quitarVector();
    s.layers.filter((l) => l.source !== 'ne2_shaded').forEach((l) => {
      map.addLayer({ ...l, id: `v-${l.id}` }, antes);
    });
  }

  const colorProfundidad = ['step', ['get', 'prof_km'], '#ef4444', 35, '#f59e0b', 70, '#a3e635', 150, '#38bdf8'];

  function crear(onListo) {
    map = new maplibregl.Map({
      container: 'mapa',
      center: [-75.2, 4.6], zoom: 5.2, pitch: 0, bearing: 0, maxPitch: 80,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          base: { type: 'raster', tiles: BASES.satelite.tiles, tileSize: 256, maxzoom: 19, attribution: BASES.satelite.attribution },
          dem: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, encoding: 'terrarium', maxzoom: 14, attribution: 'Relieve: Mapzen Terrain Tiles (AWS)' },
          dem2: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, encoding: 'terrarium', maxzoom: 14 },
        },
        layers: [
          { id: 'fondo', type: 'background', paint: { 'background-color': '#0b1620' } },
          { id: 'base', type: 'raster', source: 'base', paint: { 'raster-saturation': -0.15, 'raster-contrast': 0.08 } },
          { id: 'sombreado', type: 'hillshade', source: 'dem2', paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#0b1620', 'hillshade-highlight-color': '#ffffff' } },
        ],
      },
    });
    map.addControl(new ControlBases(), 'bottom-right');
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
    map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Datos: Gobernación del Valle · USGS · NOAA · Open-Meteo/Copernicus · © OpenStreetMap' }), 'bottom-right');
    arrastreConClicDerecho();
    map.on('load', () => {
      relieve(true);
      onListo(map);
    });
    return map;
  }

  /**
   * Clic DERECHO sostenido = arrastrar (mover) el mapa en cualquier dirección.
   * MapLibre usa por defecto el clic derecho para rotar/inclinar; aquí se
   * intercepta antes (fase de captura en window) y se mueve con panBy.
   * Rotar e inclinar siguen disponibles con Ctrl + arrastrar y con la brújula.
   */
  /** true si el último clic derecho se usó para arrastrar (así un clic derecho «quieto» puede abrir información). */
  let arrastreDerechoMovio = false;
  function arrastreConClicDerecho() {
    const cont = map.getCanvasContainer();
    let ultimo = null, inicio = null;
    window.addEventListener('mousedown', (e) => {
      if (e.button !== 2 || e.ctrlKey || !cont.contains(e.target)) return;
      e.stopPropagation(); e.preventDefault();
      map.stop();
      ultimo = [e.clientX, e.clientY]; inicio = [e.clientX, e.clientY]; arrastreDerechoMovio = false;
      cont.classList.add('arrastrando');
    }, true);
    window.addEventListener('mousemove', (e) => {
      if (!ultimo) return;
      map.panBy([ultimo[0] - e.clientX, ultimo[1] - e.clientY], { duration: 0 });
      ultimo = [e.clientX, e.clientY];
      if (Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > 4) arrastreDerechoMovio = true;
    }, true);
    window.addEventListener('mouseup', (e) => {
      if (e.button !== 2 || !ultimo) return;
      ultimo = null;
      cont.classList.remove('arrastrando');
    }, true);
    cont.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function relieve(on) {
    if (on && BASES[baseActual]?.vector) on = false;   // ver cambiarBase
    map.setTerrain(on ? { source: 'dem', exaggeration: 1.6 } : null);
  }

  /** Pone las capas de etiquetas del mapa base (debajo de los datos propios). */
  function ponerEtiquetas(urls) {
    for (let i = 0; i < 3; i++) {
      if (map.getLayer(`etiquetas${i}`)) map.removeLayer(`etiquetas${i}`);
      if (map.getSource(`etiquetas${i}`)) map.removeSource(`etiquetas${i}`);
    }
    const antes = map.getLayer('municipios-relleno') ? 'municipios-relleno' : undefined;
    urls.forEach((u, i) => {
      map.addSource(`etiquetas${i}`, { type: 'raster', tiles: [u], tileSize: 256, maxzoom: 19 });
      map.addLayer({ id: `etiquetas${i}`, type: 'raster', source: `etiquetas${i}`, paint: { 'raster-opacity': 0.95 } }, antes);
    });
  }

  /** Cambia el mapa base y sincroniza los selectores (panel y botón flotante). */
  function cambiarBase(nombre) {
    const b = BASES[nombre]; if (!b) return;
    baseActual = nombre;
    const turno = ++turnoBase;
    quitarVector();
    const capas = map.getStyle().layers.map((l) => l.id);
    const despues = capas[capas.indexOf('base') + 1];
    map.removeLayer('base'); map.removeSource('base');
    map.addSource('base', { type: 'raster', tiles: b.tiles, tileSize: 256, maxzoom: b.max || 19, attribution: b.attribution });
    map.addLayer({ id: 'base', type: 'raster', source: 'base', paint: { 'raster-saturation': b.saturacion } }, despues);
    // Mapa vectorial: se descarga el estilo y se monta encima del ráster (que queda de respaldo).
    // En MapLibre 4.7 el relieve 3D y este estilo vectorial no se dibujan bien juntos (el mapa
    // queda en blanco), así que el mapa de vías es plano, como Google Maps; la inclinación se conserva.
    const relieveMarcado = document.getElementById('chkRelieve')?.checked !== false;
    relieve(!b.vector && relieveMarcado);
    if (b.vector) ponerVector(b.vector, turno).catch((e) => { console.warn('Mapa de vías no disponible, queda el de calles Esri:', e); relieve(relieveMarcado); });
    // En mapas de calles el sombreado del relieve se suaviza para no tapar los nombres de las vías.
    if (map.getLayer('sombreado')) map.setPaintProperty('sombreado', 'hillshade-exaggeration', nombre === 'satelite' || nombre === 'hibrido' ? 0.35 : 0.12);
    ponerEtiquetas(b.etiquetas);
    document.querySelectorAll('[data-base]').forEach((x) => x.classList.toggle('activo', x.dataset.base === nombre));
    const flot = document.querySelector('.ctrl-bases-btn');
    if (flot) flot.innerHTML = `${b.icono}<span>${b.nombre}</span>`;
  }

  /** Control flotante sobre el mapa para elegir el mapa base (más visible que el del panel). */
  class ControlBases {
    onAdd() {
      const c = document.createElement('div');
      c.className = 'maplibregl-ctrl ctrl-bases';
      c.innerHTML = `<button class="ctrl-bases-btn" title="Cambiar el tipo de mapa" aria-haspopup="true">${BASES[baseActual].icono}<span>${BASES[baseActual].nombre}</span></button>
        <div class="ctrl-bases-menu" hidden>${Object.entries(BASES).map(([k, b]) => `<button data-base="${k}" class="${k === baseActual ? 'activo' : ''}">${b.icono} ${b.nombre}</button>`).join('')}</div>`;
      const menu = c.querySelector('.ctrl-bases-menu');
      c.querySelector('.ctrl-bases-btn').onclick = () => { menu.hidden = !menu.hidden; };
      menu.querySelectorAll('[data-base]').forEach((b) => { b.onclick = () => { cambiarBase(b.dataset.base); menu.hidden = true; }; });
      return c;
    }
    onRemove() {}
  }

  /* ---------- Capas de datos ---------- */
  function agregarCapas(E) {
    const add = (id, data) => map.addSource(id, { type: 'geojson', data, generateId: false });
    add('municipios', { type: 'FeatureCollection', features: E.municipios.features.filter((f) => f.geometry.type !== 'Point') });
    add('perimetro', E.perimetro); add('reservas', E.reservas); add('equipamientos', E.equipamientos);
    add('comunas', E.comunas); add('barrios', E.barrios); add('sismos', E.sismos); add('instituciones', E.instituciones);
    add('corregimientos', E.corregimientos || { type: 'FeatureCollection', features: [] });
    add('energia', columnasEnergia(E.sismos));
    add('ondas', { type: 'FeatureCollection', features: [] });

    map.addLayer({ id: 'municipios-relleno', type: 'fill', source: 'municipios', paint: { 'fill-color': '#fbbf24', 'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.12, 0.02] } });
    ponerEtiquetas(BASES[baseActual].etiquetas);
    map.addLayer({ id: 'municipios-linea', type: 'line', source: 'municipios', paint: { 'line-color': '#fbbf24', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1, 12, 2.5], 'line-dasharray': [3, 2], 'line-opacity': 0.85 } });
    map.addLayer({ id: 'reservas', type: 'fill', source: 'reservas', layout: { visibility: 'none' }, paint: { 'fill-color': '#4ade80', 'fill-opacity': 0.35, 'fill-outline-color': '#bbf7d0' } });
    map.addLayer({ id: 'perimetro', type: 'line', source: 'perimetro', layout: { visibility: 'none' }, paint: { 'line-color': '#38bdf8', 'line-width': 2.5, 'line-blur': 0.5 } });

    const nombres = [...new Set(E.comunas.features.map((f) => f.properties.nombre))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
    const colorComuna = ['match', ['get', 'nombre']];
    nombres.forEach((n, i) => colorComuna.push(n, COLORES_COMUNA[i % COLORES_COMUNA.length]));
    colorComuna.push('#2dd4bf');
    map.addLayer({ id: 'comunas-relleno', type: 'fill', source: 'comunas', paint: { 'fill-color': colorComuna, // Al acercarse el relleno se aclara para que se lean los nombres de calles y carreras del mapa base.
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, ['case', ['boolean', ['feature-state', 'hover'], false], 0.55, 0.3], 15.5, ['case', ['boolean', ['feature-state', 'hover'], false], 0.3, 0.07]] } });
    map.addLayer({ id: 'comunas-linea', type: 'line', source: 'comunas', paint: { 'line-color': '#ffffff', 'line-width': 1.6, 'line-opacity': 0.9 } });

    map.addLayer({ id: 'barrios-relleno', type: 'fill', source: 'barrios', layout: { visibility: 'none' }, paint: { 'fill-color': '#ffffff', 'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.35, 0.03] } });
    map.addLayer({ id: 'barrios-linea', type: 'line', source: 'barrios', layout: { visibility: 'none' }, paint: { 'line-color': '#e2e8f0', 'line-width': 0.7, 'line-opacity': 0.75 } });
    map.addLayer({ id: 'equipamientos', type: 'fill', source: 'equipamientos', layout: { visibility: 'none' }, paint: { 'fill-color': ['match', ['get', 'tipo'], 'Equipamiento de educación', '#facc15', 'Salud', '#f43f5e', 'Recreación y deporte', '#22c55e', '#c084fc'], 'fill-opacity': 0.75, 'fill-outline-color': '#fff' } });

    map.addLayer({ id: 'energia', type: 'fill-extrusion', source: 'energia', layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': colorProfundidad, 'fill-extrusion-height': ['get', 'altura'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.85 } });

    map.addLayer({ id: 'ondas-relleno', type: 'fill', source: 'ondas', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.08 } });
    map.addLayer({ id: 'ondas-linea', type: 'line', source: 'ondas', paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-blur': 1 } });

    const radio = ['interpolate', ['exponential', 1.8], ['get', 'mag'], 4, 3, 5, 6, 6, 13, 7, 24, 7.6, 34];
    map.addLayer({ id: 'sismos-pulso', type: 'circle', source: 'sismos', filter: ['==', ['get', 'reciente'], 1], paint: { 'circle-radius': radio, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#fde047', 'circle-stroke-width': 2, 'circle-stroke-opacity': 0.8, 'circle-pitch-alignment': 'map' } });
    map.addLayer({ id: 'sismos', type: 'circle', source: 'sismos', paint: { 'circle-radius': radio, 'circle-color': colorProfundidad, 'circle-opacity': 0.72, 'circle-stroke-color': ['case', ['boolean', ['feature-state', 'sel'], false], '#ffffff', 'rgba(255,255,255,0.55)'], 'circle-stroke-width': ['case', ['boolean', ['feature-state', 'sel'], false], 3.5, 0.8], 'circle-pitch-alignment': 'map' } });

    const colorInst = ['match', ['get', 'nivel'], 'Universidad', '#a78bfa', 'Institución técnica o tecnológica', '#38bdf8', '#f472b6'];
    // Corregimientos: verde lima si son de Cartago, gris azulado si son de otro municipio.
    map.addLayer({ id: 'corregimientos', type: 'circle', source: 'corregimientos', paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3.5, 13, 7, 16, 10],
      'circle-color': ['case', ['==', ['get', 'municipio'], 'Cartago'], '#a3e635', '#94a3b8'],
      'circle-stroke-color': '#0f172a', 'circle-stroke-width': ['case', ['boolean', ['feature-state', 'hover'], false], 3, 1.5] } });
    map.addLayer({ id: 'instituciones', type: 'circle', source: 'instituciones', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3, 14, 8, 17, 12], 'circle-color': colorInst, 'circle-stroke-color': '#fff', 'circle-stroke-width': ['case', ['boolean', ['feature-state', 'hover'], false], 3, 1.5] } });

    rotulos(E);
    marcadorCartago();
    interacciones(E);
    aplicarFiltro();
    pulso();
  }

  /** Columnas: altura ∝ log10(E) por encima de 10, radio ∝ magnitud. */
  function columnasEnergia(sismos) {
    return {
      type: 'FeatureCollection',
      features: sismos.features.map((f) => ({
        type: 'Feature', id: f.id,
        geometry: Geo.circulo(f.geometry.coordinates, 0.4 + (f.properties.mag - 3.5) * 0.9, 20),
        properties: { mag: f.properties.mag, prof_km: f.properties.prof_km, anio: f.properties.anio, dist_km: f.properties.dist_km, altura: Math.max(200, (1.5 * f.properties.mag + 4.8 - 10) * 1800) },
      })),
    };
  }

  function rotulo(texto, clase, lnglat) {
    const el = document.createElement('div');
    el.className = `rotulo ${clase}`;
    el.textContent = texto;
    return new maplibregl.Marker({ element: el }).setLngLat(lnglat).addTo(map);
  }

  function rotulos(E) {
    E.municipios.features.forEach((f) => {
      if (f.properties.nombre === 'Cartago' || !f.properties.centro) return;
      marcadores.municipios.push(rotulo(f.properties.nombre, 'mun', f.properties.centro));
    });
    const vistos = new Map();
    E.comunas.features.forEach((f) => {
      const n = f.properties.nombre;
      if (!vistos.has(n) || f.properties.area_km2 > vistos.get(n).properties.area_km2) vistos.set(n, f);
    });
    vistos.forEach((f, n) => marcadores.comunas.push(rotulo(n.replace('Comuna ', 'C'), 'com', Geo.centroide(f.geometry))));
    E.instituciones.features.forEach((f) => {
      const m = rotulo(f.properties.nombre, 'inst', f.geometry.coordinates);
      m.setOffset([0, -16]);
      marcadores.instituciones.push(m);
    });
    (E.corregimientos?.features || []).forEach((f) => {
      const p = f.properties;
      const m = rotulo(p.nombre, `corr ${p.municipio === 'Cartago' ? 'cartago' : ''}`, f.geometry.coordinates);
      m.setOffset([0, -14]);
      m.getElement().dataset.cerca = p.municipio === 'Cartago' || p.dist_km <= 8 ? '1' : '';
      marcadores.corregimientos.push(m);
    });
    actualizarRotulos();
    map.on('zoom', actualizarRotulos);
  }

  function actualizarRotulos() {
    const z = map.getZoom();
    marcadores.municipios.forEach((m) => { m.getElement().style.display = visibles.has('municipios') && z > 8 && z < 13.5 ? '' : 'none'; });
    marcadores.comunas.forEach((m) => { m.getElement().style.display = visibles.has('comunas') && z > 11.6 ? '' : 'none'; });
    marcadores.clima.forEach((m) => { m.getElement().style.display = visibles.has('clima') && z > 7.5 ? '' : 'none'; });
    marcadores.instituciones.forEach((m) => { m.getElement().style.display = visibles.has('instituciones') && z > 14.2 ? '' : 'none'; });
    // Los corregimientos de Cartago (y los más cercanos) se rotulan desde más lejos que los demás.
    marcadores.corregimientos.forEach((m) => { const umbral = m.getElement().dataset.cerca ? 10.3 : 11.8; m.getElement().style.display = visibles.has('corregimientos') && z > umbral && z < 15.5 ? '' : 'none'; });
  }

  function marcadorCartago() {
    const el = document.createElement('div');
    el.className = 'pin-cartago';
    el.innerHTML = '<span></span><b>Cartago</b>';
    new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(Datos.CARTAGO).addTo(map);
  }

  /** Marcadores de clima (temperatura actual y probabilidad de lluvia). */
  function marcadoresClima(clima) {
    marcadores.clima.forEach((m) => m.remove());
    marcadores.clima = [];
    for (const f of Datos.estado.municipios.features) {
      const c = clima[f.properties.nombre];
      if (!c || !f.properties.centro) continue;
      const t = c.current.temperature_2m;
      const i = c.daily.time.indexOf(Datos.hoyISO());
      const pp = i >= 0 ? c.daily.precipitation_probability_max[i] : null;
      const el = document.createElement('div');
      el.className = 'chip-clima';
      el.style.setProperty('--t', Math.max(0, Math.min(1, (t - 14) / 22)));
      el.innerHTML = `<b>${Geo.fmtNum(t, 0)}°</b><span>💧${pp ?? '—'}%</span>`;
      el.title = `${f.properties.nombre}: ${t} °C ahora · probabilidad de lluvia hoy ${pp}% (pronóstico Open-Meteo)`;
      el.addEventListener('click', () => App.fichaMunicipio(f));
      marcadores.clima.push(new maplibregl.Marker({ element: el, offset: [0, -18] }).setLngLat(f.properties.centro).addTo(map));
    }
    actualizarRotulos();
  }

  /* ---------- Interacción ---------- */
  function interacciones(E) {
    const hover = {};
    const conHover = (capa, fuente) => {
      map.on('mousemove', capa, (e) => {
        map.getCanvas().style.cursor = 'pointer';
        const id = e.features[0].id;
        if (hover[fuente] !== undefined && hover[fuente] !== id) map.setFeatureState({ source: fuente, id: hover[fuente] }, { hover: false });
        hover[fuente] = id;
        map.setFeatureState({ source: fuente, id }, { hover: true });
      });
      map.on('mouseleave', capa, () => {
        map.getCanvas().style.cursor = '';
        if (hover[fuente] !== undefined) map.setFeatureState({ source: fuente, id: hover[fuente] }, { hover: false });
        hover[fuente] = undefined;
      });
    };
    conHover('comunas-relleno', 'comunas');
    // Tooltip informativo de comunas: sigue al cursor (escritorio). En pantallas
    // táctiles no hay "hover": el toque abre la ficha y muestra el mismo resumen.
    // En la mitad superior del mapa se abre HACIA ABAJO para no quedar bajo los indicadores.
    const nuevoTip = (anchor) => new maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: '300px', offset: 14, className: 'popup-tip', anchor });
    let tip = nuevoTip('top'), tipAnchor = 'top', tipNombre = null;
    map.on('mousemove', 'comunas-relleno', (e) => {
      if (capturaClic || !tooltipsActivos) return;
      const anchor = e.point.y < map.getCanvas().clientHeight * 0.55 ? 'top' : 'bottom';
      if (anchor !== tipAnchor) { tip.remove(); tip = nuevoTip(anchor); tipAnchor = anchor; tipNombre = null; }
      const n = e.features[0].properties.nombre;
      if (n !== tipNombre) { tip.setHTML(Paneles.tooltipComuna(n)); tipNombre = n; }
      tip.setLngLat(e.lngLat);
      if (!tip.isOpen()) tip.addTo(map);
    });
    map.on('mouseleave', 'comunas-relleno', () => { tip.remove(); tipNombre = null; });
    conHover('barrios-relleno', 'barrios');
    conHover('municipios-relleno', 'municipios');
    conHover('instituciones', 'instituciones');
    conHover('corregimientos', 'corregimientos');
    // Tooltip de corregimientos (escritorio). En táctil se muestra con el toque (ver clic).
    const tipCorr = new maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: '280px', offset: 12, className: 'popup-tip' });
    map.on('mousemove', 'corregimientos', (e) => {
      if (capturaClic || !tooltipsActivos) return;
      const f = E.corregimientos.features.find((x) => x.id === e.features[0].id);
      if (!f) return;
      tipCorr.setLngLat(f.geometry.coordinates).setHTML(Paneles.tooltipCorregimiento(f));
      if (!tipCorr.isOpen()) tipCorr.addTo(map);
    });
    map.on('mouseleave', 'corregimientos', () => tipCorr.remove());
    cerrarTooltips = () => { tip.remove(); tipNombre = null; tipCorr.remove(); };
    map.on('mouseenter', 'sismos', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'sismos', () => { map.getCanvas().style.cursor = ''; });

    map.on('click', (e) => {
      // Si otro módulo pidió capturar el siguiente clic (p. ej. elegir origen de evacuación), se le entrega y no se abren fichas.
      if (capturaClic) { const cb = capturaClic; capturaClic = null; map.getCanvas().style.cursor = ''; return cb(e.lngLat); }
      const capas = ['corregimientos', 'instituciones', 'sismos', 'equipamientos', 'barrios-relleno', 'comunas-relleno', 'municipios-relleno'].filter((c) => map.getLayer(c) && map.getLayoutProperty(c, 'visibility') !== 'none');
      const f = map.queryRenderedFeatures(e.point, { layers: capas })[0];
      if (!f) return;
      if (f.layer.id === 'corregimientos') {
        const c = E.corregimientos.features.find((x) => x.id === f.id);
        return c && popup(c.geometry.coordinates, Paneles.tooltipCorregimiento(c));
      }
      if (f.layer.id === 'instituciones') return App.fichaInstitucion(E.instituciones.features.find((x) => x.id === f.id));
      if (f.layer.id === 'sismos') return seleccionarSismo(E.sismos.features.find((s) => s.id === f.id), true);
      if (f.layer.id === 'equipamientos') return popup(e.lngLat, `<b>${f.properties.tipo}</b><br><small>Equipamiento colectivo · POT Cartago</small>`);
      if (f.layer.id === 'barrios-relleno') {
        const b = E.barrios.features.find((x) => x.id === f.id);
        return popup(e.lngLat, `<b>${b.properties.nombre}</b><br>${b.properties.comuna}<br><small>Gobernación del Valle</small>`);
      }
      if (f.layer.id === 'comunas-relleno') {
        if (tooltipsActivos && !matchMedia('(hover: hover)').matches) popup(e.lngLat, Paneles.tooltipComuna(f.properties.nombre));
        return App.fichaComuna(f.properties.nombre);
      }
      if (f.layer.id === 'municipios-relleno') return App.fichaMunicipio(E.municipios.features.find((m) => m.id === f.id));
    });
  }

  function popup(lnglat, html) {
    return new maplibregl.Popup({ closeButton: true, maxWidth: '280px' }).setLngLat(lnglat).setHTML(html).addTo(map);
  }

  function seleccionarSismo(f, volar = false) {
    if (!f) return null;
    if (seleccionado) map.setFeatureState({ source: 'sismos', id: seleccionado.id }, { sel: false });
    seleccionado = f;
    map.setFeatureState({ source: 'sismos', id: f.id }, { sel: true });
    if (volar) map.flyTo({ center: f.geometry.coordinates, zoom: Math.max(map.getZoom(), 7.4), pitch: 50, speed: 0.9 });
    App.fichaSismo(f);
    return f;
  }

  /* ---------- Filtros y animaciones ---------- */
  function exprFiltro() {
    return ['all',
      ['>=', ['get', 'mag'], filtro.magMin],
      ['>=', ['get', 'anio'], filtro.anioDesde],
      ['<=', ['get', 'anio'], filtro.anioHasta],
      ['<=', ['get', 'dist_km'], filtro.radioKm]];
  }

  function aplicarFiltro() {
    const ex = exprFiltro();
    map.setFilter('sismos', ex);
    map.setFilter('energia', ex);
    map.setFilter('sismos-pulso', ['all', ex, ['==', ['get', 'reciente'], 1]]);
    return sismosFiltrados();
  }

  function sismosFiltrados() {
    return Datos.estado.sismos.features.filter((f) => {
      const p = f.properties;
      return p.mag >= filtro.magMin && p.anio >= filtro.anioDesde && p.anio <= filtro.anioHasta && p.dist_km <= filtro.radioKm;
    });
  }

  function pulso() {
    const t0 = performance.now();
    const paso = (t) => {
      const k = ((t - t0) / 1600) % 1;
      if (map.getLayer('sismos-pulso')) {
        map.setPaintProperty('sismos-pulso', 'circle-stroke-opacity', 0.9 * (1 - k));
        map.setPaintProperty('sismos-pulso', 'circle-radius', ['+', ['interpolate', ['exponential', 1.8], ['get', 'mag'], 4, 3, 5, 6, 6, 13, 7, 24, 7.6, 34], 4 + k * 22]);
      }
      animPulso = requestAnimationFrame(paso);
    };
    animPulso = requestAnimationFrame(paso);
  }

  /** Reproduce la historia sísmica año por año. */
  function reproducir(onAnio, onFin) {
    if (animPlay) { clearInterval(animPlay); animPlay = null; onFin && onFin(); return false; }
    let a = 1970;
    filtro.anioDesde = 1970;
    animPlay = setInterval(() => {
      filtro.anioHasta = a;
      aplicarFiltro();
      onAnio && onAnio(a);
      if (++a > new Date().getFullYear()) { clearInterval(animPlay); animPlay = null; onFin && onFin(); }
    }, 140);
    return true;
  }

  /** Simula los frentes de onda P y S desde el epicentro hasta Cartago (modelo de velocidad constante). */
  function simularOndas(f, onTick) {
    f = f || seleccionado;
    if (!f) return null;
    cancelAnimationFrame(animOndas);
    const c = f.geometry.coordinates;
    const epi = f.properties.dist_km, prof = Math.max(0, f.properties.prof_km);
    const d = Math.hypot(epi, prof);
    const tP = d / Geo.VP, tS = d / Geo.VS;
    const res = { distancia_epicentral_km: +epi.toFixed(1), profundidad_km: prof, distancia_hipocentral_km: +d.toFixed(1), llegada_P_s: +tP.toFixed(1), llegada_S_s: +tS.toFixed(1), diferencia_S_P_s: +(tS - tP).toFixed(1) };
    const b = [[Math.min(c[0], Datos.CARTAGO[0]), Math.min(c[1], Datos.CARTAGO[1])], [Math.max(c[0], Datos.CARTAGO[0]), Math.max(c[1], Datos.CARTAGO[1])]];
    map.fitBounds(b, { padding: 140, pitch: 45, duration: 1400, maxZoom: 10 });
    const escala = Math.max(1, tS / 9); // la animación dura ~9 s aunque el sismo esté lejos
    const inicio = performance.now() + 1500;
    const paso = (ahora) => {
      const t = Math.max(0, (ahora - inicio) / 1000) * escala; // segundos simulados
      const rad = (v) => Math.sqrt(Math.max(0, (v * t) ** 2 - prof ** 2)); // radio en superficie
      const feats = [];
      if (rad(Geo.VS) > 0) feats.push({ type: 'Feature', geometry: Geo.circulo(c, rad(Geo.VS)), properties: { color: '#ef4444' } });
      if (rad(Geo.VP) > 0) feats.push({ type: 'Feature', geometry: Geo.circulo(c, rad(Geo.VP)), properties: { color: '#38bdf8' } });
      map.getSource('ondas').setData({ type: 'FeatureCollection', features: feats });
      onTick && onTick(t, res);
      if (t < tS * 1.15) animOndas = requestAnimationFrame(paso);
      else setTimeout(() => map.getSource('ondas').setData({ type: 'FeatureCollection', features: [] }), 2500);
    };
    animOndas = requestAnimationFrame(paso);
    return res;
  }

  /* ---------- API pública para la interfaz y la IA ---------- */
  const CAPAS = {
    municipios: ['municipios-relleno', 'municipios-linea'],
    comunas: ['comunas-relleno', 'comunas-linea'],
    barrios: ['barrios-relleno', 'barrios-linea'],
    perimetro: ['perimetro'], reservas: ['reservas'], equipamientos: ['equipamientos'],
    sismos: ['sismos', 'sismos-pulso'], energia: ['energia'], clima: [], instituciones: ['instituciones'],
    rios: ['rios'], parques: ['parques'], corregimientos: ['corregimientos'],
  };

  function setCapa(nombre, on) {
    if (!CAPAS[nombre]) return false;
    CAPAS[nombre].forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'));
    on ? visibles.add(nombre) : visibles.delete(nombre);
    if (nombre === 'energia' && on && map.getPitch() < 40) map.easeTo({ pitch: 60, duration: 1200 });
    actualizarRotulos();
    document.querySelectorAll(`input[data-capa="${nombre}"]`).forEach((i) => { i.checked = on; });
    return true;
  }

  function volarA(lugar) {
    const E = Datos.estado;
    const n = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const q = n(lugar);
    if (q === 'colombia') { map.flyTo({ center: [-74.3, 4.6], zoom: 5.2, pitch: 0, bearing: 0, speed: 0.8 }); return 'Colombia'; }
    if (q.includes('norte del valle') || q.includes('region') || q.includes('eje cafetero')) { map.flyTo({ center: [-75.95, 4.62], zoom: 8.6, pitch: 55, bearing: -15, speed: 0.8 }); return 'Norte del Valle'; }
    const num = q.match(/\d+/);
    const com = E.comunas.features.filter((f) => n(f.properties.nombre) === q
      || (num && /^(comuna|c)\s*\d+$/.test(q) && n(f.properties.nombre) === `comuna ${num[0]}`));
    if (com.length) {
      const bb = com.map((f) => Geo.bbox(f.geometry)).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
      setCapa('comunas', true);
      map.fitBounds([[bb[0], bb[1]], [bb[2], bb[3]]], { padding: 120, pitch: 50, maxZoom: 15.5, duration: 2200 });
      return com[0].properties.nombre;
    }
    const corr = q.length > 3 && (E.corregimientos?.features || []).find((f) => n(f.properties.nombre) === q || n(f.properties.nombre) === q.replace(/^corregimiento( de)? /, ''));
    if (corr) {
      setCapa('corregimientos', true);
      map.flyTo({ center: corr.geometry.coordinates, zoom: 14.5, pitch: 55, bearing: -10, speed: 0.9 });
      return `${corr.properties.nombre} (${corr.properties.municipio || 'municipio sin determinar'})`;
    }
    const inst = q.length > 3 && E.instituciones.features.find((f) => n(f.properties.nombre).includes(q) || q.includes(n(f.properties.nombre)));
    if (inst) {
      setCapa('instituciones', true);
      map.flyTo({ center: inst.geometry.coordinates, zoom: 16.2, pitch: 60, bearing: -20, speed: 0.9 });
      return inst.properties.nombre;
    }
    const bar = E.barrios.features.find((f) => n(f.properties.nombre).includes(q));
    if (bar && q.length > 3 && !E.municipios.features.some((m) => n(m.properties.nombre) === q)) {
      setCapa('barrios', true);
      map.flyTo({ center: bar.properties.centro, zoom: 16, pitch: 55, speed: 0.9 });
      return bar.properties.nombre;
    }
    const mun = E.municipios.features.find((f) => n(f.properties.nombre) === q);
    if (mun) {
      if (mun.properties.nombre === 'Cartago') {
        map.flyTo({ center: [-75.915, 4.748], zoom: 12.6, pitch: 55, bearing: -20, speed: 0.8 });
      } else if (mun.geometry.type === 'Point') {
        map.flyTo({ center: mun.geometry.coordinates, zoom: 12, pitch: 50 });
      } else {
        const bb = Geo.bbox(mun.geometry);
        map.fitBounds([[bb[0], bb[1]], [bb[2], bb[3]]], { padding: 100, pitch: 55, duration: 2200 });
      }
      return mun.properties.nombre;
    }
    return null;
  }

  return {
    crear, agregarCapas, relieve, cambiarBase, baseActual: () => baseActual, tooltips, arrastreDerechoMovio: () => arrastreDerechoMovio, setCapa, volarA, filtro, aplicarFiltro, sismosFiltrados,
    seleccionarSismo, simularOndas, reproducir, marcadoresClima, popup, capturarClic,
    get seleccionado() { return seleccionado; }, get map() { return map; },
  };
})();
