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
 *  SIN CONEXIÓN     Base «🛟 Sin conexión» hecha solo con archivos del MISMO
 *                   origen: data/*.geojson (calles, ríos, barrios…), glifos
 *                   vendor/glyphs (Noto Sans, OFL), relieve tiles/dem y
 *                   satélite Sentinel-2 cloudless 2016 en tiles/s2
 *                   (tools/descargar_teselas_offline.py). Se activa sola si el
 *                   navegador queda sin red o las teselas en línea fallan.
 *                   El relieve usa el protocolo «cvdem://»: primero la copia
 *                   local, luego AWS; sin red, z13-14 se recortan de z12 local.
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
  /* Ruta de la app en el servidor: sirve igual en localhost, en un hosting propio o en
     GitHub Pages bajo /repositorio/. (No se usa new URL() porque codificaría las llaves {z}.) */
  const RAIZ = document.baseURI.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
  const RECUADRO_LOCAL = [-76.3, 4.4, -75.5, 5.2];    // teselas guardadas: Cartago y alrededores (z5-12 relieve, z5-13 satélite)
  const URBANO_LOCAL = [-75.96, 4.70, -75.87, 4.79];  // casco urbano: satélite también en z14
  const COLOMBIA_LOCAL = [-79.6, -4.4, -66.7, 13.2];   // relieve de Colombia entera guardado en z4-7
  const DEM_REMOTO = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
  const GLIFOS_LOCALES = `${RAIZ}vendor/glyphs/{fontstack}/{range}.pbf`;   // Noto Sans (OFL), mismo origen
  const ATRIB_S2 = 'Sentinel-2 cloudless 2016 by <a href="https://s2maps.eu" target="_blank">EOX IT Services GmbH</a> (contiene datos modificados de Copernicus Sentinel 2016) · CC BY 4.0';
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
    relieve: {
      // Mapa físico «como de atlas»: colores por altura (tintas hipsométricas) y sombreado del relieve,
      // calculados en el navegador a partir del DEM terrarium (local primero). Nombres de lugares de Esri encima.
      nombre: 'Relieve', icono: '🏔️', tiles: ['cvhipso://{z}/{x}/{y}'], max: 14,
      attribution: 'Relieve: Mapzen Terrain Tiles (AWS) · tintas hipsométricas y sombreado calculados en el navegador (paleta Atlas Studio) · Nombres © Esri',
      etiquetas: [`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`],
      saturacion: 0, sombreado: 0.12,
    },
    local: {
      // Mapa de Cartago servido por el propio servidor (o guardado en el teléfono): funciona SIN INTERNET.
      // Fondo: imagen Sentinel-2 2016 oscurecida; encima, calles, ríos, barrios y nombres de data/ (ver ponerCapasLocales).
      nombre: 'Sin conexión', icono: '🛟', local: true, plano: true,
      tiles: [`${RAIZ}tiles/s2/{z}/{x}/{y}.jpg`], bounds: RECUADRO_LOCAL, min: 5, max: 13,
      attribution: ATRIB_S2,
      etiquetas: [], saturacion: -0.45, brillo: 0.5,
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

  /* ---------- Teselas locales: relieve «local primero» ---------- */
  /** Lon/lat → índices de tesela XYZ (Web Mercator). Igual que tools/descargar_teselas_offline.py. */
  function teselaXY(lon, lat, z) {
    const n = 2 ** z, r = lat * Math.PI / 180;
    return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)];
  }
  function enRecuadro(z, x, y, rec) {
    const [x0, y0] = teselaXY(rec[0], rec[3], z), [x1, y1] = teselaXY(rec[2], rec[1], z);
    return x >= x0 && x <= x1 && y >= y0 && y <= y1;
  }
  async function traer(url, signal) {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${url}`);
    return r.arrayBuffer();
  }
  /** Sin red, una tesela de relieve z13-14 se recorta de su «madre» z12 local (vecino más cercano: no altera la codificación terrarium). */
  async function recortarDe(zp, z, x, y, signal) {
    const k = 2 ** (z - zp), lado = 256 / k;
    const blob = new Blob([await traer(`${RAIZ}tiles/dem/${zp}/${Math.floor(x / k)}/${Math.floor(y / k)}.png`, signal)]);
    const bmp = await createImageBitmap(blob, (x % k) * lado, (y % k) * lado, lado, lado, { resizeWidth: 256, resizeHeight: 256, resizeQuality: 'pixelated' });
    const c = new OffscreenCanvas(256, 256);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(bmp, 0, 0);
    return (await c.convertToBlob({ type: 'image/png' })).arrayBuffer();
  }
  /** Protocolo cvdem://z/x/y: copia local (tiles/dem) si existe; si no, AWS; si no hay red, recorte local. */
  function registrarProtocoloRelieve() {
    if (registrarProtocoloRelieve.hecho || !maplibregl.addProtocol) return;
    registrarProtocoloRelieve.hecho = true;
    maplibregl.addProtocol('cvdem', async (params, abort) => {
      const [z, x, y] = params.url.replace('cvdem://', '').split('/').map(Number);
      return { data: await teselaDem(z, x, y, abort && abort.signal) };
    });
    maplibregl.addProtocol('cvhipso', async (params, abort) => {
      const [z, x, y] = params.url.replace('cvhipso://', '').split('/').map(Number);
      return { data: await teselaHipsometrica(z, x, y, abort && abort.signal) };
    });
  }
  /** Tesela terrarium: copia local (tiles/dem) si existe; si no, AWS; si no hay red, recorte local de z12. */
  async function teselaDem(z, x, y, signal) {
    // Copia local: Cartago y alrededores en z5-12; Colombia entera en z4-7.
    const enCartago = enRecuadro(z, x, y, RECUADRO_LOCAL), enColombia = enRecuadro(z, x, y, COLOMBIA_LOCAL);
    if ((enCartago && z >= 5 && z <= 12) || (enColombia && z >= 4 && z <= 7)) {
      try { return await traer(`${RAIZ}tiles/dem/${z}/${x}/${y}.png`, signal); } catch (e) { if (signal && signal.aborted) throw e; }
    }
    try { return await traer(`${DEM_REMOTO}${z}/${x}/${y}.png`, signal); } catch (e) {
      if (signal && signal.aborted) throw e;
      // Sin red: se recorta de la tesela local más detallada que la contenga (vecino más cercano).
      if (enCartago && z > 12) return recortarDe(12, z, x, y, signal);
      if (enColombia && z > 7) return recortarDe(7, z, x, y, signal);
      throw e;
    }
  }

  /* ---------- Base «🏔️ Relieve»: tintas hipsométricas + sombreado calculados del DEM ----------
     Paleta continua tomada del proyecto Atlas Studio del profesor (LEGENDS.hypso). Cada tesela
     terrarium se decodifica (h = R·256 + G + B/256 − 32768 m), se colorea por altura y se
     sombrea con luz del noroeste (acimut 315°, altura 45°), como un mapa físico impreso. */
  /** Colorea y sombrea una tesela terrarium (PNG) y devuelve otro PNG. Autocontenida: corre en un Worker. */
  async function pintarHipso(buf, z, y) {
    const HIPSO = [[-8000, '#12336a'], [-3000, '#3f86c2'], [-150, '#addcf2'], [0, '#6ba56d'], [400, '#c3d08e'], [800, '#e7d99b'], [2000, '#cf9559'], [3600, '#9a6a55'], [6000, '#ffffff']];
    let T = pintarHipso.tabla;          // color cada 10 m entre −8000 y 6000 m (1401 entradas × RGB)
    if (!T) {
      const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
      T = pintarHipso.tabla = new Uint8ClampedArray(1401 * 3);
      for (let i = 0; i <= 1400; i++) {
        const hh = -8000 + i * 10;
        let k = 0; while (k < HIPSO.length - 2 && hh > HIPSO[k + 1][0]) k++;
        const [h0, c0] = HIPSO[k], [h1, c1] = HIPSO[k + 1];
        const t = Math.max(0, Math.min(1, (hh - h0) / (h1 - h0))), a = rgb(c0), b = rgb(c1);
        for (let j = 0; j < 3; j++) T[i * 3 + j] = a[j] + (b[j] - a[j]) * t;
      }
    }
    const bmp = await createImageBitmap(new Blob([buf]));
    const N = 256, lienzo = new OffscreenCanvas(N, N);
    const g = lienzo.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0);
    const img = g.getImageData(0, 0, N, N), d = img.data;
    const alt = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) alt[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
    // Tamaño del píxel en metros (Web Mercator) y exageración vertical para que el relieve se lea a escala regional.
    const latC = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / 2 ** z)));
    const celda = 40075016.686 * Math.cos(latC) / (N * 2 ** z);
    const exag = z <= 7 ? 3 : z <= 10 ? 2 : 1.4;
    const zen = Math.PI / 4, az = (360 - 315 + 90) * Math.PI / 180;   // sol a 45° de altura, desde el noroeste
    const cz = Math.cos(zen), sz = Math.sin(zen), lx = -Math.cos(az), ly = -Math.sin(az);
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const i = r * N + c;
        const iz = r * N + Math.max(0, c - 1), de = r * N + Math.min(N - 1, c + 1);
        const ar = Math.max(0, r - 1) * N + c, ab = Math.min(N - 1, r + 1) * N + c;
        const dzdx = (alt[de] - alt[iz]) / (2 * celda) * exag, dzdy = (alt[ab] - alt[ar]) / (2 * celda) * exag;
        // Sombreado de Lambert: normal · dirección del sol (equivale a la fórmula clásica de Esri, sin trigonometría por píxel).
        const luz = Math.max(0, (cz + sz * (lx * dzdx - ly * dzdy)) / Math.sqrt(1 + dzdx * dzdx + dzdy * dzdy));
        const f = 0.42 + 0.78 * luz;                     // terreno plano (luz ≈ 0,71) queda casi en su color
        const k = Math.max(0, Math.min(1400, Math.round((alt[i] + 8000) / 10))) * 3;
        d[i * 4] = T[k] * f; d[i * 4 + 1] = T[k + 1] * f; d[i * 4 + 2] = T[k + 2] * f; d[i * 4 + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return (await lienzo.convertToBlob({ type: 'image/png' })).arrayBuffer();
  }
  /* El cálculo (≈65 000 píxeles por tesela) se hace en un Worker para no congelar la interfaz.
     Si el navegador no admite OffscreenCanvas en workers, se calcula en el hilo principal. */
  let obreroHipso = null, idHipso = 0;
  const esperaHipso = new Map();
  function hipsoEnObrero(buf, z, y) {
    if (obreroHipso === null) {
      try {
        const codigo = `${pintarHipso.toString()}\nself.onmessage = async (e) => { const { id, buf, z, y } = e.data;
          try { const png = await pintarHipso(buf, z, y); self.postMessage({ id, png }, [png]); } catch (err) { self.postMessage({ id, error: String(err) }); } };`;
        obreroHipso = new Worker(URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' })));
        obreroHipso.onmessage = (e) => { const p = esperaHipso.get(e.data.id); esperaHipso.delete(e.data.id); if (p) e.data.error ? p.no(new Error(e.data.error)) : p.si(e.data.png); };
      } catch (e) { obreroHipso = false; }
    }
    if (!obreroHipso || typeof OffscreenCanvas === 'undefined') return pintarHipso(buf, z, y);
    return new Promise((si, no) => { const id = ++idHipso; esperaHipso.set(id, { si, no }); obreroHipso.postMessage({ id, buf, z, y }, [buf]); });
  }
  async function teselaHipsometrica(z, x, y, signal) {
    return hipsoEnObrero(await teselaDem(z, x, y, signal), z, y);
  }

  function crear(onListo) {
    registrarProtocoloRelieve();
    const urlDem = registrarProtocoloRelieve.hecho ? 'cvdem://{z}/{x}/{y}' : `${DEM_REMOTO}{z}/{x}/{y}.png`;
    if (!navigator.onLine) { baseActual = 'local'; sinConexion = true; basePrevia = 'satelite'; }   // se abrió sin internet
    const b0 = BASES[baseActual];
    map = new maplibregl.Map({
      container: 'mapa',
      center: [-75.2, 4.6], zoom: 5.2, pitch: 0, bearing: 0, maxPitch: 80,
      attributionControl: false,
      style: {
        version: 8,
        glyphs: GLIFOS_LOCALES,
        sources: {
          base: { type: 'raster', tiles: b0.tiles, tileSize: 256, maxzoom: b0.max || 19, ...(b0.bounds ? { bounds: b0.bounds, minzoom: b0.min || 0 } : {}), attribution: b0.attribution },
          dem: { type: 'raster-dem', tiles: [urlDem], tileSize: 256, encoding: 'terrarium', maxzoom: 14, attribution: 'Relieve: Mapzen Terrain Tiles (AWS)' },
          dem2: { type: 'raster-dem', tiles: [urlDem], tileSize: 256, encoding: 'terrarium', maxzoom: 14 },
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
    vigilarConexion();
    map.on('load', () => {
      if (baseActual === 'local') { cambiarBase('local'); avisoSinConexion(true); }
      relieve(true);
      onListo(map);
    });
    return map;
  }

  /* ---------- Base «🛟 Sin conexión»: capas hechas con data/ ---------- */
  const IDS_LOCALES = [];
  /** Lee un GeoJSON ya cargado por Datos o, si aún no está, desde data/ (mismo origen). */
  function leerLocal(clave, archivo) {
    const E = typeof Datos !== 'undefined' && Datos.estado ? Datos.estado : {};
    return E[clave] ? Promise.resolve(E[clave]) : fetch(`${RAIZ}data/${archivo}`).then((r) => r.json());
  }

  function ponerCapasLocales() {
    if (map.getSource('sc-calles')) return;
    const vacio = { type: 'FeatureCollection', features: [] };
    ['sc-perimetro', 'sc-reservas', 'sc-parques', 'sc-barrios', 'sc-barrios-pt', 'sc-rios', 'sc-calles'].forEach((id) => map.addSource(id, { type: 'geojson', data: vacio }));
    // Satélite del casco urbano en z14 (más detalle): fuente aparte con su propio recuadro.
    map.addSource('sc-s2u', { type: 'raster', tiles: [`${RAIZ}tiles/s2/{z}/{x}/{y}.jpg`], tileSize: 256, minzoom: 14, maxzoom: 14, bounds: URBANO_LOCAL });
    map.addLayer({ id: 'sc-s2u', type: 'raster', source: 'sc-s2u', paint: { 'raster-saturation': BASES.local.saturacion, 'raster-brightness-max': BASES.local.brillo } }, map.getLayer('sombreado') ? 'sombreado' : undefined);
    const antes = map.getLayer('municipios-relleno') ? 'municipios-relleno' : undefined;
    const capa = (c) => { map.addLayer(c, antes); };
    const halo = { 'text-halo-color': '#020617', 'text-halo-width': 1.6, 'text-halo-blur': 0.4 };
    // Ancho por jerarquía vial; «extra» suma el borde oscuro (debe ir DENTRO de cada parada del interpolate).
    const ancho = (extra) => ['interpolate', ['exponential', 1.6], ['zoom'],
      11, ['+', extra, ['match', ['get', 'tipo'], 'trunk', 1.8, 'primary', 1.6, 'secondary', 1.2, 'tertiary', 0.9, 0.35]],
      14, ['+', extra, ['match', ['get', 'tipo'], 'trunk', 5, 'primary', 4.5, 'secondary', 3.6, 'tertiary', 3, 'residential', 1.8, 1.1]],
      17.5, ['+', extra, ['match', ['get', 'tipo'], 'trunk', 18, 'primary', 16, 'secondary', 13, 'tertiary', 11, 'residential', 8, 4]]];
    capa({ id: 'sc-perimetro', type: 'fill', source: 'sc-perimetro', paint: { 'fill-color': '#1e3a5f', 'fill-opacity': 0.28 } });
    capa({ id: 'sc-reservas', type: 'fill', source: 'sc-reservas', paint: { 'fill-color': '#15803d', 'fill-opacity': 0.22 } });
    capa({ id: 'sc-parques', type: 'fill', source: 'sc-parques', paint: { 'fill-color': '#22c55e', 'fill-opacity': 0.32, 'fill-outline-color': '#86efac' } });
    capa({ id: 'sc-barrios', type: 'line', source: 'sc-barrios', minzoom: 12.5, paint: { 'line-color': '#64748b', 'line-width': 0.7, 'line-opacity': 0.55, 'line-dasharray': [2, 2] } });
    capa({ id: 'sc-rios', type: 'line', source: 'sc-rios', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#38bdf8', 'line-opacity': 0.9, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, ['match', ['get', 'tipo'], 'river', 1.4, 0.5], 15, ['match', ['get', 'tipo'], 'river', 7, 2.4]] } });
    capa({ id: 'sc-calles-borde', type: 'line', source: 'sc-calles', minzoom: 11, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#020617', 'line-opacity': 0.85, 'line-width': ancho(1.6) } });
    capa({ id: 'sc-calles', type: 'line', source: 'sc-calles', minzoom: 11, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': ancho(0),
      'line-color': ['match', ['get', 'tipo'], 'trunk', '#f59e0b', 'primary', '#fbbf24', 'secondary', '#fde68a', 'tertiary', '#e2e8f0', 'pedestrian', '#a7f3d0', 'service', '#64748b', '#cbd5e1'] } });
    capa({ id: 'sc-rios-nombre', type: 'symbol', source: 'sc-rios', minzoom: 11, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'nombre'], 'text-font': ['Noto Sans Italic'], 'text-size': ['interpolate', ['linear'], ['zoom'], 11, 11, 16, 15], 'text-letter-spacing': 0.06, 'symbol-spacing': 420 }, paint: { 'text-color': '#7dd3fc', ...halo } });
    const nombreCalle = (id, minzoom, filtro, fuente, tam) => capa({ id, type: 'symbol', source: 'sc-calles', minzoom, filter: filtro,
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'nombre'], 'text-font': [fuente], 'text-size': tam, 'text-max-angle': 32, 'symbol-spacing': 320, 'text-padding': 4 },
      paint: { 'text-color': '#f8fafc', ...halo } });
    nombreCalle('sc-calles-nombre-p', 12.8, ['match', ['get', 'tipo'], ['trunk', 'primary', 'secondary', 'tertiary'], true, false], 'Noto Sans Medium', ['interpolate', ['linear'], ['zoom'], 13, 11, 17, 15]);
    nombreCalle('sc-calles-nombre-r', 15.2, ['match', ['get', 'tipo'], ['trunk', 'primary', 'secondary', 'tertiary'], false, true], 'Noto Sans Regular', ['interpolate', ['linear'], ['zoom'], 15, 10.5, 18, 13.5]);
    capa({ id: 'sc-barrios-nombre', type: 'symbol', source: 'sc-barrios-pt', minzoom: 14, layout: { 'text-field': ['get', 'etq'], 'text-font': ['Noto Sans Medium'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 17, 13], 'text-transform': 'uppercase', 'text-letter-spacing': 0.1, 'text-max-width': 8, 'text-padding': 6 }, paint: { 'text-color': '#a5b4fc', 'text-opacity': 0.85, ...halo } });
    map.getStyle().layers.forEach((l) => { if (l.id.startsWith('sc-')) IDS_LOCALES.push(l.id); });
  }

  /* Datos de la base local (todos del mismo origen). Cada capa se llena por separado: si una falla
     (p. ej. sin red y sin la copia del service worker), las demás se ven igual y la que falló se
     reintenta la próxima vez que se active la base. Los que ya están en Datos.estado no se piden. */
  const datosLocalesListos = new Set();
  function cargarDatosLocales() {
    const tareas = {
      'sc-calles': () => fetch(`${RAIZ}data/calles.geojson`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
      'sc-rios': () => leerLocal('rios', 'rios.geojson'),
      'sc-barrios': () => leerLocal('barrios', 'barrios.geojson'),
      'sc-parques': () => leerLocal('espacioPublico', 'espacio_publico.geojson'),
      'sc-reservas': () => leerLocal('reservas', 'reservas_forestales.geojson'),
      'sc-perimetro': () => leerLocal('perimetro', 'perimetro_urbano.geojson'),
    };
    Object.entries(tareas).forEach(([id, leer]) => {
      if (datosLocalesListos.has(id)) return;
      leer().then((gj) => {
        if (!map.getSource(id)) return;
        map.getSource(id).setData(gj); datosLocalesListos.add(id);
        if (id === 'sc-barrios') map.getSource('sc-barrios-pt').setData({ type: 'FeatureCollection', features: gj.features.map((f) => ({
          type: 'Feature', geometry: { type: 'Point', coordinates: Geo.centroide(f.geometry) },
          properties: { etq: String(f.properties.nombre || '').replace(/^BARRIO\s+/i, '') } })) });
      }).catch((e) => console.warn(`Mapa sin conexión: «${id}» no disponible por ahora (se reintenta al volver a activar la base)`, e.message || e));
    });
  }

  function capasLocales(on) {
    // Glifos locales ANTES de las capas con texto. Solo se cambian si el mapa de vías puso los suyos
    // (setGlyphs obliga a MapLibre a recargar las fuentes: es costoso, así que se evita si no hace falta).
    if (on && map.getStyle().glyphs !== GLIFOS_LOCALES) map.setGlyphs(GLIFOS_LOCALES);
    if (on) { ponerCapasLocales(); cargarDatosLocales(); }
    IDS_LOCALES.forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'));
  }

  /* ---------- Cambio automático cuando no hay internet ---------- */
  let sinConexion = false, basePrevia = null, fallos = [];
  const avisar = (m, ms) => { if (typeof App !== 'undefined' && App.toast) App.toast(m, ms); };

  /** Franja visible sobre el mapa mientras se usa el mapa local por falta de red. */
  function avisoSinConexion(on) {
    let el = document.getElementById('avisoSinConexion');
    if (!on) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('div');
    el.id = 'avisoSinConexion';
    el.setAttribute('role', 'status');
    el.title = 'El mapa de Cartago, sus capas, el relieve y la imagen satelital 2016 vienen del propio servidor o de la copia guardada en este dispositivo. Clima, sismos en vivo, rutas y VIVA IA necesitan internet.';
    el.style.cssText = 'position:fixed;bottom:calc(96px + env(safe-area-inset-bottom, 0px));left:50%;transform:translateX(-50%);z-index:60;display:flex;flex-wrap:wrap;justify-content:center;gap:8px;align-items:center;max-width:calc(100% - 24px);'
      + 'background:rgba(2,6,23,.9);color:#fde68a;border:1px solid #f59e0b;border-radius:999px;padding:6px 8px 6px 14px;font:600 13px/1.3 Inter,system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.45)';
    el.innerHTML = '<span>🛟 Sin internet: mapa local de Cartago</span><button type="button" style="font:inherit;font-size:12px;color:#0b1620;background:#fde68a;border:0;border-radius:999px;padding:3px 10px;cursor:pointer;min-height:28px">Reintentar en línea</button>';
    el.querySelector('button').onclick = () => volverEnLinea(true);
    document.body.appendChild(el);   // fijo y visible sobre los paneles (antes quedaba tapado por la barra superior)
  }

  function activarSinConexion(motivo) {
    if (!sinConexion) {
      sinConexion = true;
      basePrevia = baseActual !== 'local' ? baseActual : basePrevia || 'satelite';
      avisar(motivo === 'offline' ? '🛟 Sin internet: mapa local de Cartago' : '🛟 Las teselas en línea no responden: mapa local de Cartago', 6000);
    }
    if (baseActual !== 'local' || !map.getLayer('sc-calles')) cambiarBase('local');
    avisoSinConexion(true);
  }

  function volverEnLinea(manual) {
    if (!sinConexion) return;
    if (manual && !navigator.onLine) { avisar('Este dispositivo sigue sin red. Se mantiene el mapa local.', 4000); return; }
    sinConexion = false; fallos = [];
    avisoSinConexion(false);
    if (baseActual === 'local' && basePrevia) cambiarBase(basePrevia);
    basePrevia = null;
    avisar('🌐 Con internet: mapa en línea restaurado', 3500);
  }

  /* Sonda de red: un wifi o datos «conectados» pueden no tener salida a internet (típico en un
     siniestro) y entonces navigator.onLine sigue en true. Cada 45 s (solo con la pestaña visible)
     se pide la cabecera de una tesela diminuta de AWS; dos fallos seguidos activan el mapa local y
     un acierto posterior lo devuelve al mapa en línea. */
  let fallosSonda = 0;
  async function sondaRed() {
    if (document.hidden) return;
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000);
    try {
      await fetch(`${DEM_REMOTO}0/0/0.png`, { method: 'HEAD', mode: 'no-cors', cache: 'no-store', signal: ac.signal });
      fallosSonda = 0;
      if (sinConexion && navigator.onLine) volverEnLinea(false);
    } catch (e) {
      if (++fallosSonda >= 2) activarSinConexion(navigator.onLine ? 'teselas' : 'offline');
      else setTimeout(sondaRed, 4000);              // confirma pronto antes de cambiar el mapa
    } finally { clearTimeout(t); }
  }

  function vigilarConexion() {
    addEventListener('offline', () => activarSinConexion('offline'));
    addEventListener('online', () => volverEnLinea(false));
    setInterval(sondaRed, 45000);
    // Al haber un oyente de «error», MapLibre ya no los escribe en la consola: se escriben aquí, salvo
    // los de teselas que se esperan sin red (con el mapa local activo) y los del relieve (tiene respaldo local).
    map.on('error', (e) => {
      const id = e.sourceId || '';
      if (/^(base|openmaptiles|etiquetas\d)$/.test(id) && baseActual !== 'local') {
        const t = Date.now();
        fallos = fallos.filter((x) => t - x < 10000); fallos.push(t);
        if (fallos.length >= 6) { fallos = []; setTimeout(sondaRed, 0); }   // muchas teselas fallan: se confirma con la sonda de red
      }
      if (id && (baseActual === 'local' || id === 'dem' || id === 'dem2' || id.startsWith('sc-'))) return;
      console.error(e.error || e);
    });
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
    // Mapas planos: vías (ver cambiarBase) y «Sin conexión»: con el relieve 3D de MapLibre 4.7 los
    // rótulos de calles y los marcadores quedan tapados por el terreno; el sombreado sí se conserva.
    if (on && (BASES[baseActual]?.vector || BASES[baseActual]?.plano)) on = false;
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
    if (!BASES[nombre]) return;
    // Sin internet, los mapas en línea (incluido el de vías que pide la evacuación) se sustituyen por el local.
    if (!BASES[nombre].local && (sinConexion || !navigator.onLine)) {
      if (nombre !== baseActual) avisar(`Sin internet: «${BASES[nombre].nombre}» no está disponible. Se usa el mapa local de Cartago (pulse «Reintentar en línea» cuando vuelva la red).`, 5000);
      nombre = 'local';
    }
    const b = BASES[nombre];
    baseActual = nombre;
    const turno = ++turnoBase;
    quitarVector();
    const capas = map.getStyle().layers.map((l) => l.id);
    const despues = capas[capas.indexOf('base') + 1];
    map.removeLayer('base'); map.removeSource('base');
    map.addSource('base', { type: 'raster', tiles: b.tiles, tileSize: 256, maxzoom: b.max || 19, ...(b.bounds ? { bounds: b.bounds, minzoom: b.min || 0 } : {}), attribution: b.attribution });
    map.addLayer({ id: 'base', type: 'raster', source: 'base', paint: { 'raster-saturation': b.saturacion, ...(b.brillo ? { 'raster-brightness-max': b.brillo, 'raster-contrast': 0.12 } : {}) } }, despues);
    capasLocales(!!b.local);
    // Mapa vectorial: se descarga el estilo y se monta encima del ráster (que queda de respaldo).
    // En MapLibre 4.7 el relieve 3D y este estilo vectorial no se dibujan bien juntos (el mapa
    // queda en blanco), así que el mapa de vías es plano, como Google Maps; la inclinación se conserva.
    const relieveMarcado = document.getElementById('chkRelieve')?.checked !== false;
    relieve(!b.vector && !b.plano && relieveMarcado);
    if (b.vector) ponerVector(b.vector, turno).catch((e) => { console.warn('Mapa de vías no disponible, queda el de calles Esri:', e); relieve(relieveMarcado); });
    // En mapas de calles el sombreado del relieve se suaviza para no tapar los nombres de las vías.
    if (map.getLayer('sombreado')) map.setPaintProperty('sombreado', 'hillshade-exaggeration', b.sombreado ?? (nombre === 'satelite' || nombre === 'hibrido' || nombre === 'local' ? 0.35 : 0.12));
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

  /**
   * Pulso de los sismos recientes. Cada setPaintProperty obliga a MapLibre a redibujar TODO el
   * mapa, así que (rendimiento): se limita a ~12 cuadros por segundo y se PAUSA cuando la pestaña
   * está oculta, cuando hay un modo, laboratorio o diálogo abierto encima del mapa, cuando la capa
   * de sismos está apagada o si el usuario prefiere movimiento reducido (anillo fijo). En pausa
   * solo se revisa cada 0,5 s si hay que reanudar, sin tocar el mapa.
   */
  const FPS_PULSO = 12;
  const radioBase = ['interpolate', ['exponential', 1.8], ['get', 'mag'], 4, 3, 5, 6, 6, 13, 7, 24, 7.6, 34];
  const movReducido = matchMedia('(prefers-reduced-motion: reduce)');
  // Ventanas que tapan el mapa: modos, diálogos y cualquier ventana modal (Laboratorio 3D, Pangea, SeñaSegura…).
  const SOBRE_MAPA = '#espacioModo:not([hidden]), dialog[open], [aria-modal="true"]:not([hidden]), .ss-fondo:not([hidden])';
  function pulsoEnPausa() {
    if (document.hidden || !visibles.has('sismos') || !map.getLayer('sismos-pulso')) return true;
    for (const e of document.querySelectorAll(SOBRE_MAPA)) if (e.getClientRects().length) return true;
    return false;
  }
  function pulso() {
    const t0 = performance.now();
    let ultimo = 0, fijo = false;
    const paso = (t) => {
      animPulso = null;
      if (movReducido.matches) {                    // sin animación: anillo estático, una sola vez
        if (!fijo && map.getLayer('sismos-pulso')) {
          map.setPaintProperty('sismos-pulso', 'circle-stroke-opacity', 0.7);
          map.setPaintProperty('sismos-pulso', 'circle-radius', ['+', radioBase, 6]);
          fijo = true;
        }
        animPulso = setTimeout(() => paso(performance.now()), 1000); return;
      }
      fijo = false;
      if (pulsoEnPausa()) { animPulso = setTimeout(() => paso(performance.now()), 500); return; }
      if (t - ultimo >= 1000 / FPS_PULSO) {
        ultimo = t;
        const k = ((t - t0) / 1600) % 1;
        map.setPaintProperty('sismos-pulso', 'circle-stroke-opacity', 0.9 * (1 - k));
        map.setPaintProperty('sismos-pulso', 'circle-radius', ['+', radioBase, 4 + k * 22]);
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
    crear, agregarCapas, relieve, cambiarBase, baseActual: () => baseActual, tooltips,
    sinConexion: () => sinConexion, activarSinConexion, volverEnLinea,
    /** Plantilla de relieve «local primero» para otros mapas MapLibre (p. ej. MapaColombia). */
    demUrl: () => (registrarProtocoloRelieve.hecho ? 'cvdem://{z}/{x}/{y}' : `${DEM_REMOTO}{z}/{x}/{y}.png`), arrastreDerechoMovio: () => arrastreDerechoMovio, setCapa, volarA, filtro, aplicarFiltro, sismosFiltrados,
    seleccionarSismo, simularOndas, reproducir, marcadoresClima, popup, capturarClic,
    get seleccionado() { return seleccionado; }, get map() { return map; },
  };
})();
