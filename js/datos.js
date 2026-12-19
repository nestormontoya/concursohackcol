/**
 * ============================================================================
 *  MÓDULO: Datos — capa de acceso a datos (única fuente de verdad)
 * ============================================================================
 *  RESPONSABILIDAD  Cargar y preparar TODOS los datos que usa la app y
 *                   guardarlos en `Datos.estado`. Ningún otro módulo hace
 *                   peticiones de datos territoriales por su cuenta.
 *  DEPENDENCIAS     Geo.
 *  FUENTES
 *    Archivos locales (data/, generados por tools/descargar_datos.py):
 *      comunas, barrios, perímetro, reservas, equipamientos, espacio público
 *        → Gobernación del Valle del Cauca (servicio cartográfico CARTAGO)
 *      municipios, instituciones, ríos → © OpenStreetMap (ODbL)
 *      sismos → USGS ComCat;  oni → NOAA CPC
 *    En vivo (sin clave):
 *      USGS (sismos nuevos), Open-Meteo (clima), Open-Meteo Flood/GloFAS (caudal)
 *  PRINCIPIO        Nunca se inventan datos: si un servicio falla, la interfaz
 *                   lo muestra como «sin conexión».
 * ============================================================================
 */
const Datos = (() => {
  const CARTAGO = [-75.9117, 4.7464]; // [lon, lat]
  const RIO = { lat: 4.725, lon: -75.925 }; // celda GloFAS más cercana con caudal del río principal
  const estado = {
    comunas: null, barrios: null, municipios: null, perimetro: null, reservas: null,
    equipamientos: null, sismos: null, oni: null, clima: null, rio: null,
    vivoSismos: 0, metadatos: {},
  };

  /**
   * fetch → JSON con reintentos (las redes de eventos suelen cortarse).
   * @param {string} url
   * @param {number} intentos  número total de intentos
   */
  async function jsonConReintento(url, intentos = 3) {
    for (let i = 1; ; i++) {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.json();
      } catch (e) {
        if (i >= intentos) throw e;
        await new Promise((ok) => setTimeout(ok, 1500 * i));
      }
    }
  }

  const cargar = (f) => fetch(`data/${f}`).then((r) => {
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    return r.json();
  });

  async function cargarLocales() {
    const [comunas, barrios, municipios, perimetro, reservas, equipamientos, sismos, oni, instituciones] = await Promise.all([
      cargar('comunas.geojson'), cargar('barrios.geojson'), cargar('municipios.geojson'),
      cargar('perimetro_urbano.geojson'), cargar('reservas_forestales.geojson'),
      cargar('equipamientos_colectivos.geojson'), cargar('sismos.geojson'), cargar('oni.json'),
      cargar('instituciones.geojson'),
    ]);
    const [rios, espacioPublico, destacados, corregimientos] = await Promise.all([cargar('rios.geojson'), cargar('espacio_publico.geojson'), cargar('eventos_destacados.json'),
      cargar('corregimientos.geojson').catch(() => ({ type: 'FeatureCollection', features: [] }))]);
    // Corregimientos y centros poblados rurales (OSM; municipio calculado con límites municipales).
    corregimientos.features.forEach((f, i) => { f.id = i + 1; });
    Object.assign(estado, { rios, espacioPublico, destacados: destacados.eventos, corregimientos });
    instituciones.features.forEach((f, i) => {
      f.id = i + 1;
      const com = comunas.features.find((c) => Geo.dentroDe(f.geometry.coordinates, c.geometry));
      f.properties.comuna = com ? com.properties.nombre : 'fuera del perímetro de comunas';
    });
    Object.assign(estado.metadatos, {
      comunas: comunas.metadata, municipios: municipios.metadata, sismos: sismos.metadata, oni: { fuente: oni.fuente, descargado: oni.descargado },
    });

    // Comunas: área y lista de barrios (barrio asignado por su centroide).
    comunas.features.forEach((f, i) => {
      f.id = i + 1;
      f.properties.area_km2 = Geo.areaKm2(f.geometry);
    });
    barrios.features.forEach((b, i) => {
      b.id = i + 1;
      const c = Geo.centroide(b.geometry);
      b.properties.centro = c;
      const com = c && comunas.features.find((f) => Geo.dentroDe(c, f.geometry));
      b.properties.comuna = com ? com.properties.nombre : 'Sin comuna asignada';
    });

    municipios.features.forEach((f, i) => {
      f.id = i + 1;
      f.properties.centro = Geo.centroide(f.geometry);
      f.properties.area_km2 = f.geometry.type === 'Point' ? null : Geo.areaKm2(f.geometry);
    });

    equipamientos.features.forEach((f, i) => { f.id = i + 1; });
    sismos.features.forEach((f, i) => prepararSismo(f, i));
    Object.assign(estado, { comunas, barrios, municipios, perimetro, reservas, equipamientos, sismos, oni, instituciones });
    return estado;
  }

  function prepararSismo(f, i) {
    const p = f.properties;
    f.id = i + 1;
    p.anio = new Date(p.tiempo).getUTCFullYear();
    p.dist_km = Geo.distanciaKm(CARTAGO, f.geometry.coordinates);
    p.energia_J = Geo.energiaJ(p.mag);
    p.reciente = Date.now() - p.tiempo < 365 * 864e5 ? 1 : 0;
  }

  /** Actualiza el catálogo con los sismos ocurridos después de la descarga (USGS en vivo). */
  async function sismosEnVivo() {
    const ultimo = Math.max(...estado.sismos.features.map((f) => f.properties.tiempo));
    const q = new URLSearchParams({
      format: 'geojson', latitude: CARTAGO[1], longitude: CARTAGO[0], maxradiuskm: 200,
      minmagnitude: 4, starttime: new Date(ultimo + 1000).toISOString(),
    });
    const gj = await jsonConReintento(`https://earthquake.usgs.gov/fdsnws/event/1/query?${q}`);
    const ids = new Set(estado.sismos.features.map((f) => f.properties.id));
    let n = 0;
    for (const f of gj.features || []) {
      if (ids.has(f.id)) continue;
      const [lon, lat, prof] = f.geometry.coordinates;
      const nuevo = {
        type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] },
        properties: { id: f.id, mag: f.properties.mag, lugar: f.properties.place, tiempo: f.properties.time, prof_km: prof, tipo_mag: f.properties.magType, url: f.properties.url },
      };
      prepararSismo(nuevo, estado.sismos.features.length);
      estado.sismos.features.push(nuevo);
      n++;
    }
    estado.vivoSismos = n;
    return n;
  }

  /** Pronóstico y últimos 7 días (modelo) para todos los municipios en una sola consulta. */
  async function clima() {
    const muns = estado.municipios.features.filter((f) => f.properties.centro);
    const q = new URLSearchParams({
      latitude: muns.map((f) => f.properties.centro[1].toFixed(4)).join(','),
      longitude: muns.map((f) => f.properties.centro[0].toFixed(4)).join(','),
      current: 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m,uv_index,is_day',
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,uv_index_max,wind_gusts_10m_max',
      past_days: 7, forecast_days: 7, timezone: 'America/Bogota',
    });
    const r = await jsonConReintento(`https://api.open-meteo.com/v1/forecast?${q}`);
    const arr = Array.isArray(r) ? r : [r];
    estado.clima = {};
    muns.forEach((f, i) => { if (arr[i] && !arr[i].error) estado.clima[f.properties.nombre] = arr[i]; });
    return estado.clima;
  }

  /** Caudal modelado (GloFAS) en la celda más cercana a Cartago: 30 días atrás y 14 adelante. */
  async function rio() {
    const q = new URLSearchParams({
      latitude: RIO.lat, longitude: RIO.lon,
      daily: 'river_discharge,river_discharge_max,river_discharge_min', past_days: 30, forecast_days: 14,
    });
    estado.rio = await jsonConReintento(`https://flood-api.open-meteo.com/v1/flood?${q}`);
    return estado.rio;
  }

  /** Clasificación del ONI: umbral ±0,5 °C de la NOAA; las intensidades (débil…muy fuerte) son una convención de uso común, no oficial de la NOAA. */
  function clasificarOni(v) {
    const a = Math.abs(v);
    if (a < 0.5) return { fase: 'Neutral', intensidad: '', color: '#94a3b8' };
    const fase = v > 0 ? 'El Niño' : 'La Niña';
    const intensidad = a >= 2 ? 'muy fuerte' : a >= 1.5 ? 'fuerte' : a >= 1 ? 'moderado' : 'débil';
    return { fase, intensidad, color: v > 0 ? '#f97316' : '#38bdf8' };
  }

  function oniActual() {
    const s = estado.oni.serie;
    const u = s[s.length - 1];
    return { ...u, ...clasificarOni(u.oni), anterior: s[s.length - 2] };
  }

  const hoyISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

  return { estado, CARTAGO, RIO, cargarLocales, sismosEnVivo, clima, rio, clasificarOni, oniActual, hoyISO };
})();
