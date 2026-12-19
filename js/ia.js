/**
 * ============================================================================
 *  MÓDULO: IA — VIVA IA, asistente geoespacial con herramientas
 * ============================================================================
 *  RESPONSABILIDAD  Conversar con el usuario y ACTUAR sobre la app mediante
 *                   «function calling»: el modelo no inventa datos, llama a
 *                   herramientas (HERRAMIENTAS) cuya ejecución (EJECUTAR) usa
 *                   los datos reales de `Datos.estado` y la API de `Mapa`.
 *  PROVEEDORES      Google AI Studio (Gemini, API nativa), Groq y Mistral
 *                   (API compatible con OpenAI). Se elige en ⚙️ IA.
 *  SEGURIDAD        La clave se guarda SOLO en localStorage del navegador y
 *                   viaja directo al proveedor; nunca al repositorio.
 *  PARA AGREGAR UNA HERRAMIENTA
 *    1) Declararla en HERRAMIENTAS (nombre, descripción, parámetros JSON Schema);
 *    2) implementarla en EJECUTAR con el mismo nombre (devuelve JSON serializable);
 *    3) opcional: etiqueta visible en ETIQUETAS.
 *  REGLAS DEL MODELO  Ver sistema(): citar fuentes, distinguir observado /
 *                   pronóstico / modelo / simulación, no predecir sismos,
 *                   remitir emergencias al 123.
 * ============================================================================
 */
const IA = (() => {
  const CLAVE_LS = 'cv360.ia';
  const historial = []; // [{role:'user'|'assistant', text}]
  let modeloGemini = null;

  const config = () => JSON.parse(localStorage.getItem(CLAVE_LS) || '{}');
  const guardarConfig = (c) => localStorage.setItem(CLAVE_LS, JSON.stringify(c));
  const lista = () => !!config().clave;

  /* ---------- Herramientas (esquema neutro) ---------- */
  const CAPAS_TXT = 'municipios, comunas, barrios, perimetro, reservas, equipamientos, instituciones, rios, parques, sismos, energia (columnas 3D de energía sísmica), clima';
  const HERRAMIENTAS = [
    { name: 'volar_a', description: 'Mueve la cámara del mapa 3D a un lugar: "Colombia", "Norte del Valle", un municipio (Cartago, Ansermanuevo, Alcalá, Obando, Toro, La Victoria, Ulloa, La Unión, Zarzal, El Cairo, Argelia, El Águila, Versalles, Roldanillo, Pereira, Quimbaya, Filandia), una comuna ("Comuna 1" a "Comuna 8"), un colegio o universidad de Cartago, o un barrio.',
      parameters: { type: 'object', properties: { lugar: { type: 'string', description: 'Nombre del lugar' } }, required: ['lugar'] } },
    { name: 'capas', description: `Activa o desactiva capas del mapa. Nombres válidos: ${CAPAS_TXT}.`,
      parameters: { type: 'object', properties: { activar: { type: 'array', items: { type: 'string' }, description: 'Capas que se muestran' }, desactivar: { type: 'array', items: { type: 'string' }, description: 'Capas que se ocultan' } } } },
    { name: 'buscar_sismos', description: 'Filtra en el mapa el catálogo USGS de sismos M>=4 a menos de 200 km de Cartago desde 1970 y devuelve estadísticas y los eventos principales. Úsala antes de afirmar cualquier dato sísmico.',
      parameters: { type: 'object', properties: {
        magnitud_min: { type: 'number', description: 'Magnitud mínima (4 a 8)' },
        anio_desde: { type: 'integer', description: 'Año inicial (1970 o posterior)' },
        anio_hasta: { type: 'integer', description: 'Año final' },
        radio_km: { type: 'number', description: 'Distancia máxima a Cartago en km (máximo 200)' },
        orden: { type: 'string', description: 'magnitud | reciente | cercania' },
        limite: { type: 'integer', description: 'Cuántos eventos listar (máximo 10)' } } } },
    { name: 'seleccionar_sismo', description: 'Selecciona un sismo por su id (de buscar_sismos), vuela hasta él y abre su ficha.',
      parameters: { type: 'object', properties: { id: { type: 'string', description: 'id USGS del sismo' } }, required: ['id'] } },
    { name: 'simular_ondas', description: 'Anima en el mapa la propagación de las ondas P y S desde un sismo hasta Cartago (modelo educativo de velocidad constante) y devuelve los tiempos de llegada.',
      parameters: { type: 'object', properties: { id: { type: 'string', description: 'id USGS; si se omite usa el sismo seleccionado' } } } },
    { name: 'consultar_clima', description: 'Pronóstico Open-Meteo de un municipio: condiciones actuales, últimos 7 días (modelo) y próximos 7 días.',
      parameters: { type: 'object', properties: { municipio: { type: 'string' } }, required: ['municipio'] } },
    { name: 'consultar_rio', description: 'Caudal modelado (Copernicus GloFAS) del río principal en la celda más cercana a Cartago: 30 días pasados y 14 de pronóstico.',
      parameters: { type: 'object', properties: {} } },
    { name: 'consultar_enso', description: 'Índice ONI de NOAA (El Niño / La Niña): valores recientes, clasificación y eventos históricos más fuertes.',
      parameters: { type: 'object', properties: {} } },
    { name: 'info_comuna', description: 'Datos oficiales de una comuna de Cartago (área y barrios) y vuela hasta ella.',
      parameters: { type: 'object', properties: { nombre: { type: 'string', description: '"Comuna 1" a "Comuna 8"' } }, required: ['nombre'] } },
    { name: 'buscar_barrio', description: 'Busca un barrio de Cartago en la cartografía oficial, dice su comuna y vuela hasta él.',
      parameters: { type: 'object', properties: { nombre: { type: 'string' } }, required: ['nombre'] } },
    { name: 'explicar_tema', description: 'Abre en la pestaña 🔬 Ciencia la tarjeta científica de un tema y devuelve su resumen, lo esencial y un DATO EN VIVO calculado con datos reales. Úsala para explicar sismos, fallas geológicas, El Niño/La Niña, vendavales, deslizamientos, inundaciones o calor y radiación UV.',
      parameters: { type: 'object', properties: {
        tema: { type: 'string', description: 'sismos | fallas | enso | vendavales | deslizamientos | inundaciones | calor' } }, required: ['tema'] } },
    { name: 'simular_evacuacion', description: 'Simula en el mapa la evacuación desde un colegio o universidad de Cartago (o desde el punto o la ubicación real ya elegidos) ante un sismo (hacia el espacio abierto más cercano) o una inundación (lejos de los ríos). Puede ir a pie, en bicicleta o en carro, y hacia un sitio seguro automático o hacia una institución de destino. Calcula rutas alternativas (más rápida y más corta, sin tráfico), anima el recorrido con indicaciones y ofrece abrirlo en Google Maps o Waze con tráfico en vivo. Es una simulación educativa, no un plan oficial.',
      parameters: { type: 'object', properties: {
        escenario: { type: 'string', description: 'sismo | inundacion' },
        institucion: { type: 'string', description: 'Nombre del colegio o universidad de partida; vacío = usar el punto ya elegido' },
        modo: { type: 'string', description: 'pie | bici | moto | carro (por defecto pie, lo recomendado en emergencias)' },
        destino: { type: 'string', description: 'Nombre de una institución de destino, o «seguro» para el sitio seguro automático; vacío = sin cambios' } }, required: ['escenario'] } },
    { name: 'preparar_aviso', description: 'Abre la pestaña Avisos y redacta un comunicado para la comunidad educativa con los datos reales del día, listo para enviar por WhatsApp o correo (el docente revisa y decide si lo envía).',
      parameters: { type: 'object', properties: {
        institucion: { type: 'string', description: 'Nombre del colegio o universidad de Cartago; vacío = todas' },
        audiencia: { type: 'string', description: 'acudientes | estudiantes | docentes | universitaria' },
        tema: { type: 'string', description: 'calor | lluvia | sismo | libre' },
        detalle: { type: 'string', description: 'Detalle para tema libre, p. ej. fecha del simulacro' } } } },
    { name: 'laboratorio_energia', description: 'Abre el laboratorio de energía sísmica con una magnitud y devuelve la energía calculada con log10(E/J) = 1.5 M + 4.8.',
      parameters: { type: 'object', properties: { magnitud: { type: 'number' } }, required: ['magnitud'] } },
  ];

  /* ---------- Ejecución de herramientas (datos reales, nunca inventados) ---------- */
  const r1 = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
  const fechaCO = (ms) => new Date(ms).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });
  const resumenSismo = (f) => ({ id: f.properties.id, magnitud: f.properties.mag, fecha_hora_colombia: fechaCO(f.properties.tiempo), lugar: f.properties.lugar, profundidad_km: r1(f.properties.prof_km), distancia_a_cartago_km: r1(f.properties.dist_km) });
  const buscarSismo = (id) => Datos.estado.sismos.features.find((f) => f.properties.id === id);

  const EJECUTAR = {
    volar_a: ({ lugar }) => {
      const r = Mapa.volarA(lugar || '');
      return r ? { ok: true, lugar: r } : { ok: false, error: `No encontré "${lugar}" en los datos cargados.` };
    },
    capas: ({ activar = [], desactivar = [] }) => {
      const hecho = { activadas: [], desactivadas: [], desconocidas: [] };
      activar.forEach((c) => (Mapa.setCapa(c, true) ? hecho.activadas.push(c) : hecho.desconocidas.push(c)));
      desactivar.forEach((c) => (Mapa.setCapa(c, false) ? hecho.desactivadas.push(c) : hecho.desconocidas.push(c)));
      if (activar.includes('clima')) App.capaClima(true);
      return hecho;
    },
    buscar_sismos: (a) => {
      const F = Mapa.filtro;
      F.magMin = Math.max(4, a.magnitud_min ?? 4);
      F.anioDesde = Math.max(1970, a.anio_desde ?? 1970);
      F.anioHasta = a.anio_hasta ?? 2100;
      F.radioKm = Math.min(200, a.radio_km ?? 200);
      Mapa.setCapa('sismos', true);
      const fs = Mapa.aplicarFiltro();
      App.sincronizarFiltros();
      const orden = { magnitud: (x, y) => y.properties.mag - x.properties.mag, reciente: (x, y) => y.properties.tiempo - x.properties.tiempo, cercania: (x, y) => x.properties.dist_km - y.properties.dist_km }[a.orden] || ((x, y) => y.properties.mag - x.properties.mag);
      const top = [...fs].sort(orden).slice(0, Math.min(10, a.limite || 5));
      const mags = fs.map((f) => f.properties.mag);
      return {
        fuente: Datos.estado.metadatos.sismos?.fuente, consulta: { magnitud_min: F.magMin, anios: [F.anioDesde, Math.min(F.anioHasta, new Date().getFullYear())], radio_km: F.radioKm },
        total: fs.length, magnitud_maxima: mags.length ? Math.max(...mags) : null,
        superficiales_menos_70km: fs.filter((f) => f.properties.prof_km < 70).length,
        eventos: top.map(resumenSismo),
      };
    },
    seleccionar_sismo: ({ id }) => {
      const f = buscarSismo(id);
      if (!f) return { ok: false, error: 'id no encontrado; usa buscar_sismos primero' };
      Mapa.seleccionarSismo(f, true);
      return { ok: true, ...resumenSismo(f), energia_J: Geo.energiaJ(f.properties.mag).toExponential(2) };
    },
    simular_ondas: ({ id }) => {
      const f = id ? buscarSismo(id) : Mapa.seleccionado;
      if (!f) return { ok: false, error: 'No hay sismo seleccionado' };
      Mapa.seleccionarSismo(f, false);
      App.pestanaTemporal('lab');
      const res = Paneles.ondas(f);
      return { ok: true, tipo: 'SIMULACIÓN educativa (velocidades promedio supuestas Vp=6.0 km/s, Vs=3.5 km/s, medio homogéneo)', sismo: resumenSismo(f), ...res };
    },
    consultar_clima: ({ municipio }) => {
      const n = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const clave = Object.keys(Datos.estado.clima || {}).find((k) => n(k) === n(municipio));
      if (!clave) return { ok: false, error: 'Sin datos de clima para ese municipio', disponibles: Object.keys(Datos.estado.clima || {}) };
      const c = Datos.estado.clima[clave], d = c.daily, hoy = Datos.hoyISO();
      Paneles.clima(clave);
      return {
        fuente: 'Open-Meteo (modelos meteorológicos); los días pasados son estimaciones de modelo', municipio: clave,
        actual: { temperatura_C: c.current.temperature_2m, humedad_pct: c.current.relative_humidity_2m, precipitacion_mm: c.current.precipitation, viento_kmh: c.current.wind_speed_10m, uv: c.current.uv_index, hora: c.current.time },
        dias: d.time.map((t, i) => ({ fecha: t, tipo: t < hoy ? 'pasado (modelo)' : t === hoy ? 'hoy' : 'pronóstico', tmax: d.temperature_2m_max[i], tmin: d.temperature_2m_min[i], lluvia_mm: d.precipitation_sum[i], prob_lluvia_pct: d.precipitation_probability_max[i], uv_max: d.uv_index_max[i] })),
      };
    },
    consultar_rio: () => {
      const r = Datos.estado.rio;
      if (!r?.daily) return { ok: false, error: 'Datos de caudal no disponibles' };
      const d = r.daily, hoy = Datos.hoyISO();
      const pas = d.time.map((t, i) => [t, d.river_discharge[i]]).filter(([t, v]) => t < hoy && v != null);
      const fut = d.time.map((t, i) => [t, d.river_discharge[i], d.river_discharge_max[i]]).filter(([t, v]) => t >= hoy && v != null);
      const vals = pas.map((x) => x[1]);
      return {
        fuente: 'Copernicus GloFAS vía Open-Meteo (modelo hidrológico, celda ~5 km)', celda: [r.latitude, r.longitude],
        advertencia: 'No es una medición de estación ni un umbral oficial de alerta.',
        ultimos_30_dias_m3s: { min: r1(Math.min(...vals)), max: r1(Math.max(...vals)), promedio: r1(vals.reduce((a, b) => a + b, 0) / vals.length) },
        hoy_m3s: fut[0]?.[1], pronostico: fut.map(([t, v, mx]) => ({ fecha: t, caudal_m3s: v, maximo_conjunto_m3s: mx })),
      };
    },
    consultar_enso: () => {
      const s = Datos.estado.oni.serie;
      const u = Datos.oniActual();
      const picos = [...s].sort((a, b) => b.oni - a.oni).filter((x, i, arr) => arr.findIndex((y) => Math.abs(y.anio - x.anio) <= 1) === i).slice(0, 5);
      const ninas = [...s].sort((a, b) => a.oni - b.oni).filter((x, i, arr) => arr.findIndex((y) => Math.abs(y.anio - x.anio) <= 1) === i).slice(0, 3);
      App.pestanaTemporal('obs');
      return {
        fuente: Datos.estado.oni.fuente, umbral: '±0.5 °C (NOAA); intensidad según convención de uso común, no oficial de la NOAA: débil 0.5–0.9, moderado 1.0–1.4, fuerte 1.5–1.9, muy fuerte ≥2.0. Un episodio requiere 5 trimestres seguidos sobre el umbral',
        actual: { temporada: `${u.temporada} ${u.anio}`, oni: u.oni, clasificacion: `${u.fase} ${u.intensidad}`.trim() },
        ultimas_6: s.slice(-6).map((x) => ({ temporada: `${x.temporada} ${x.anio}`, oni: x.oni })),
        ninos_mas_fuertes: picos.map((x) => ({ temporada: `${x.temporada} ${x.anio}`, oni: x.oni })),
        ninas_mas_fuertes: ninas.map((x) => ({ temporada: `${x.temporada} ${x.anio}`, oni: x.oni })),
      };
    },
    info_comuna: ({ nombre }) => {
      const r = Mapa.volarA(nombre || '');
      const partes = Datos.estado.comunas.features.filter((f) => f.properties.nombre === r);
      if (!partes.length) return { ok: false, error: 'Comuna no encontrada; existen Comuna 1 a Comuna 8' };
      App.fichaComuna(r);
      const barrios = Datos.estado.barrios.features.filter((b) => b.properties.comuna === r).map((b) => b.properties.nombre);
      return { fuente: 'Gobernación del Valle del Cauca — servicio cartográfico CARTAGO', comuna: r, area_km2: r1(partes.reduce((t, f) => t + f.properties.area_km2, 0), 2), numero_barrios: barrios.length, barrios };
    },
    buscar_barrio: ({ nombre }) => {
      const n = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const b = Datos.estado.barrios.features.filter((x) => n(x.properties.nombre).includes(n(nombre)));
      if (!b.length) return { ok: false, error: 'No aparece en la capa oficial de barrios' };
      Mapa.setCapa('barrios', true);
      Mapa.map.flyTo({ center: b[0].properties.centro, zoom: 16, pitch: 55, speed: 0.9 });
      return { coincidencias: b.slice(0, 5).map((x) => ({ barrio: x.properties.nombre, comuna: x.properties.comuna })) };
    },
    explicar_tema: ({ tema }) => ({ ...Ciencia.abrirTema(String(tema || '').toLowerCase(), { mostrar: false }), nota: 'La tarjeta queda abierta en la pestaña 🔬 Ciencia; invita al usuario a verla.' }),
    simular_evacuacion: async ({ escenario, institucion, modo, destino }) => {
      if (institucion && !Evacuacion.origenDesdeInstitucion(institucion)) return { ok: false, error: `No encontré la institución "${institucion}"` };
      const conf = Evacuacion.configurar({ modo, destino });
      if (!conf.ok) return conf;
      return Evacuacion.simular(escenario === 'inundacion' ? 'inundacion' : 'sismo');
    },
    preparar_aviso: (a) => {
      const r = Avisos.preparar(a, true);
      return { ok: true, ...r, nota: 'El borrador se está redactando en la pestaña Avisos; el docente lo revisa y lo envía por WhatsApp o correo.' };
    },
    laboratorio_energia: ({ magnitud }) => {
      const M = Math.min(9, Math.max(3, Number(magnitud) || 6));
      App.pestanaTemporal('lab');
      Paneles.labEnergia(M);
      const E = Geo.energiaJ(M);
      return { tipo: 'cálculo educativo aproximado', magnitud: M, energia_J: E.toExponential(2), toneladas_TNT: (E / Geo.TNT_J).toExponential(2), relacion_con_M6_1_Armenia_1999: r1(E / Geo.energiaJ(6.1), 2) };
    },
  };

  function sistema() {
    const modo = App.modo();
    const u = Datos.oniActual();
    const guia = {
      ciudadano: 'Habla a un habitante de Cartago: lenguaje claro y cálido, frases cortas, recomendaciones prácticas de prevención.',
      educativo: 'Eres tutor socrático para estudiantes de bachillerato: antes de dar la respuesta completa, plantea una pregunta orientadora o una pista; conecta con física, matemáticas o ciencias.',
      cientifico: 'Responde con rigor técnico: unidades SI, supuestos, incertidumbres, cifras con su fuente.',
      docente: 'Ayuda a un docente: propone actividades de clase con objetivos, pasos, preguntas, uso de los datos del mapa y forma de evaluación.',
    }[modo];
    return `Eres VIVA IA, el asistente científico y territorial de "Cartago Viva 360 IA", una plataforma educativa de Cartago (Valle del Cauca, Colombia) y sus municipios vecinos.
Modo actual: ${modo}. ${guia}
Fecha de hoy: ${Datos.hoyISO()}. Último ONI conocido: ${u.oni} (${u.temporada} ${u.anio}, ${u.fase} ${u.intensidad}).

Reglas:
1. Usa SIEMPRE las herramientas para consultar datos y para mover el mapa; muestra en el mapa lo que explicas (vuela, activa capas, selecciona sismos). No inventes cifras, coordenadas, fechas ni nombres: si una herramienta no da el dato, dilo.
2. Cita la fuente de cada cifra (USGS, NOAA, Open-Meteo, Copernicus GloFAS, Gobernación del Valle) y distingue: dato observado, pronóstico, modelo y simulación educativa.
3. Nunca predigas sismos ni emitas alertas. Para emergencias remite a la línea 123, la UNGRD, el IDEAM, el SGC, la CVC y el Consejo Municipal de Gestión del Riesgo de Cartago.
4. Responde en español de Colombia, con Markdown breve (máximo unas 180 palabras salvo que pidan una clase o un plan). Usa viñetas y negritas con moderación.
5. Cuando sea útil, termina con una pregunta o un reto corto para seguir aprendiendo.`;
  }

  /* ---------- Proveedores ---------- */
  const aGemini = (s) => {
    if (Array.isArray(s)) return s.map(aGemini);
    if (s && typeof s === 'object') {
      const o = {};
      for (const [k, v] of Object.entries(s)) o[k] = k === 'type' ? String(v).toUpperCase() : aGemini(v);
      return o;
    }
    return s;
  };

  /* Parámetros de resiliencia (usados por Gemini, Groq y Mistral). */
  const ESPERAS_MS = [1500, 4000];      // esperas entre reintentos ante saturación
  const TIEMPO_MAX_MS = 20000;          // límite por petición antes de pasar al modelo de respaldo
  // Alias que Google mantiene apuntando siempre a su Flash vigente (sirven para claves nuevas y antiguas).
  const RESPALDO_GEMINI = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
  let modelosAnunciados = []; // modelos que la API lista para la clave actual
  const esPasajero = (status) => status === 429 || status >= 500;
  const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

  /* ------------------------------------------------------------------
   * Autenticación con Google AI Studio
   *   Google emite claves de varios formatos: las clásicas «AIza…» y las
   *   nuevas «AQ.…». Ambas funcionan en el encabezado `x-goog-api-key`
   *   (verificado el 19-dic-2026; «Authorization: Bearer» responde 401 con
   *   las «AQ.»). Por seguridad la clave NUNCA va en la URL: así no queda
   *   en historiales, registros ni capturas de pantalla.
   * ------------------------------------------------------------------ */
  const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta';

  /** fetch a la API de Gemini con la clave en el encabezado. */
  const fetchGemini = (ruta, clave, opciones = {}) =>
    fetch(`${GEMINI_URL}/${ruta}`, { ...opciones, headers: { ...(opciones.headers || {}), 'x-goog-api-key': clave } });

  /** Versión numérica de un modelo («gemini-3.5-flash» → 3.5) para ordenar del más nuevo al más antiguo. */
  const versionModelo = (n) => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
  /** Flash de texto estable: excluye vista previa, imagen, voz, audio, etc. */
  const esFlashEstable = (n) => /^gemini-\d/.test(n) && /flash/.test(n) && !/(image|tts|audio|live|thinking|embedding|exp|preview|8b)/.test(n);
  /** Orden de preferencia: primero Flash completos, luego «lite»; en cada grupo, el más nuevo. */
  const ordenFlash = (a, b) => (/lite/.test(a) - /lite/.test(b)) || versionModelo(b) - versionModelo(a) || a.length - b.length;

  /**
   * Elige el modelo que se adapta a la clave Y responde ahora mismo:
   * lista los modelos que Google ofrece a esa clave y hace una «carrera»
   * en paralelo entre los mejores candidatos (ver pasos 1 y 2 abajo).
   * El ganador se recuerda en memoria para el resto de la sesión. Si más
   * adelante falla (404 «no disponible para usuarios nuevos» o saturación),
   * llamarGemini() pasa a los siguientes y a los alias «-latest».
   */
  async function elegirModeloGemini(clave) {
    if (config().modelo) return config().modelo;
    if (modeloGemini) return modeloGemini;
    // 1) Listar los modelos que Google ofrece a ESTA clave (valida la clave; ~0,5 s).
    const r = await fetchGemini('models?pageSize=200', clave, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 220)}`);
    modelosAnunciados = ((await r.json()).models || []).map((m) => m.name.replace('models/', ''));
    // 2) «Carrera»: los 2 Flash completos y los 2 «lite» más nuevos + alias, probados A LA VEZ
    //    con un mensaje mínimo. Gana el MEJOR CLASIFICADO que responda antes de 10 s.
    //    (Medido el 19-dic-2026: gemini-3.5-flash saturado > 40 s; 3.1-flash-lite responde en < 1 s.)
    const flash = modelosAnunciados.filter(esFlashEstable).sort(ordenFlash);
    const candidatos = [...new Set([
      ...flash.filter((n) => !/lite/.test(n)).slice(0, 2), ...flash.filter((n) => /lite/.test(n)).slice(0, 2), ...RESPALDO_GEMINI,
    ])];
    const prueba = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Responde solo: ok' }] }] });
    const resultados = await Promise.all(candidatos.map((modelo) =>
      fetchGemini(`models/${encodeURIComponent(modelo)}:generateContent`, clave, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: prueba, signal: AbortSignal.timeout(10000),
      }).then(async (x) => ({ modelo, ok: x.ok, status: x.status, txt: x.ok ? '' : (await x.text()).slice(0, 200) }))
        .catch(() => ({ modelo, ok: false, status: 0, txt: 'sin respuesta en 10 s' }))));
    const ganador = resultados.find((x) => x.ok); // `candidatos` ya va en orden de preferencia
    if (ganador) { modeloGemini = ganador.modelo; return modeloGemini; }
    const resumen = resultados.map((x) => `${x.modelo}: ${x.status || '⏱'}`).join(' · ');
    throw new Error(`Ningún modelo Gemini respondió ahora (${resumen}). Google puede estar saturado: intenta en un minuto o usa Groq.`);
  }

  /* ------------------------------------------------------------------
   * Resiliencia ante saturación del proveedor
   *   · 429 (cuota por minuto) y 500/502/503/504 (demanda alta) son
   *     errores PASAJEROS: se reintenta con espera creciente.
   *   · Si el modelo sigue saturado, se pasa al siguiente modelo de la
   *     lista de respaldo (todos gratuitos en Google AI Studio).
   *   · 400/401/403 (clave o petición inválida) NO se reintentan.
   * ------------------------------------------------------------------ */

  /**
   * POST a generateContent con reintentos y modelos de respaldo.
   * @returns {Promise<{json: object, modelo: string}>}
   */
  async function llamarGemini(clave, modeloPreferido, cuerpo) {
    // Orden: el preferido → otros Flash anunciados para esta clave → alias «-latest».
    const otrosFlash = modelosAnunciados.filter(esFlashEstable).sort(ordenFlash);
    const modelos = [...new Set([modeloPreferido, ...otrosFlash, ...RESPALDO_GEMINI])].slice(0, 5);
    let ultimoError;
    for (const modelo of modelos) {
      for (let intento = 0; intento <= ESPERAS_MS.length; intento++) {
        let r;
        try {
          r = await fetchGemini(`models/${encodeURIComponent(modelo)}:generateContent`, clave, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
            signal: AbortSignal.timeout(TIEMPO_MAX_MS), // una petición colgada cuenta como saturación pasajera
          });
        } catch (e) {
          ultimoError = new Error(`Gemini no respondió en ${TIEMPO_MAX_MS / 1000} s (${modelo})`);
          break; // pasar directo al modelo de respaldo
        }
        if (r.ok) {
          if (!config().modelo) modeloGemini = modelo; // recordar el que funcionó para los siguientes turnos
          return { json: await r.json(), modelo };
        }
        ultimoError = new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 300)}`);
        if (r.status === 404) break;                 // modelo no disponible para esta clave → siguiente
        if (!esPasajero(r.status)) throw ultimoError; // clave inválida u otra falla definitiva
        if (intento < ESPERAS_MS.length) await dormir(ESPERAS_MS[intento]);
      }
    }
    throw ultimoError;
  }

  async function turnoGemini(c, onAccion) {
    let modelo = await elegirModeloGemini(c.clave);
    const contents = historial.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] }));
    const cuerpo = () => ({
      systemInstruction: { parts: [{ text: sistema() }] },
      contents,
      tools: [{ functionDeclarations: HERRAMIENTAS.map((h) => ({ name: h.name, description: h.description, parameters: aGemini(h.parameters) })) }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
    });
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      let j;
      try {
        ({ json: j, modelo } = await llamarGemini(c.clave, modelo, cuerpo()));
      } catch (e) {
        // Si ya se ejecutaron acciones en el mapa, no se pierde el trabajo: se informa con calma.
        if (vuelta > 0) return { texto: 'Ya hice la acción en el mapa (mírala en pantalla). El servicio de Google está saturado en este momento y no pude redactar la explicación; pregúntame de nuevo en unos segundos.', modelo };
        throw e;
      }
      const cand = j.candidates?.[0];
      const partes = cand?.content?.parts || [];
      const llamadas = partes.filter((p) => p.functionCall);
      if (!llamadas.length) return { texto: partes.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim(), modelo };
      contents.push(cand.content);
      const respuestas = [];
      for (const p of llamadas) {
        const res = await ejecutar(p.functionCall.name, p.functionCall.args || {}, onAccion);
        respuestas.push({ functionResponse: { name: p.functionCall.name, response: { resultado: res } } });
      }
      contents.push({ role: 'user', parts: respuestas });
    }
    return { texto: 'Hice varias acciones en el mapa; ¿quieres que te explique lo que se ve?', modelo };
  }

  const OPENAI_COMPAT = {
    groq: { url: 'https://api.groq.com/openai/v1/chat/completions', modelo: 'llama-3.3-70b-versatile' },
    mistral: { url: 'https://api.mistral.ai/v1/chat/completions', modelo: 'mistral-medium-latest' },
  };

  async function turnoOpenAI(c, onAccion) {
    const p = OPENAI_COMPAT[c.proveedor];
    const modelo = c.modelo || p.modelo;
    const messages = [{ role: 'system', content: sistema() }, ...historial.map((m) => ({ role: m.role, content: m.text }))];
    const tools = HERRAMIENTAS.map((h) => ({ type: 'function', function: h }));
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      let r;
      for (let intento = 0; ; intento++) { // mismos reintentos que Gemini ante saturación pasajera
        r = await fetch(p.url, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.clave}` },
          body: JSON.stringify({ model: modelo, messages, tools, tool_choice: 'auto', temperature: 0.4, max_tokens: 2048 }),
        });
        if (r.ok || !esPasajero(r.status) || intento >= ESPERAS_MS.length) break;
        await dormir(ESPERAS_MS[intento]);
      }
      if (!r.ok) {
        if (vuelta > 0) return { texto: 'Ya hice la acción en el mapa (mírala en pantalla). El servicio de IA está saturado y no pude redactar la explicación; pregúntame de nuevo en unos segundos.', modelo };
        throw new Error(`${c.proveedor} ${r.status}: ${(await r.text()).slice(0, 300)}`);
      }
      const msg = (await r.json()).choices?.[0]?.message;
      if (!msg?.tool_calls?.length) return { texto: (msg?.content || '').trim(), modelo };
      messages.push({ role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls });
      for (const tc of msg.tool_calls) {
        let args = {};
        try { args = JSON.parse(tc.function.arguments || '{}'); } catch { /* argumentos vacíos */ }
        const res = await ejecutar(tc.function.name, args, onAccion);
        messages.push({ role: 'tool', tool_call_id: tc.id, name: tc.function.name, content: JSON.stringify(res) });
      }
    }
    return { texto: 'Hice varias acciones en el mapa; ¿quieres que te explique lo que se ve?', modelo };
  }

  const ETIQUETAS = {
    volar_a: (a) => `🗺️ Volando a ${a.lugar}`, capas: (a) => `🧭 Capas: ${[...(a.activar || []).map((x) => `+${x}`), ...(a.desactivar || []).map((x) => `−${x}`)].join(' ')}`,
    buscar_sismos: (a) => `📡 Consultando sismos USGS${a.magnitud_min ? ` M≥${a.magnitud_min}` : ''}`, seleccionar_sismo: () => '📍 Seleccionando sismo',
    simular_ondas: () => '🌊 Simulando ondas P y S', consultar_clima: (a) => `🌦️ Clima de ${a.municipio}`, consultar_rio: () => '💧 Caudal del río (GloFAS)',
    consultar_enso: () => '🌡️ Índice ONI (NOAA)', preparar_aviso: (a) => `📣 Aviso para ${a.audiencia || 'acudientes'}`, simular_evacuacion: (a) => `🚨 Simulacro de ${a.escenario}${a.modo && a.modo !== 'pie' ? ` (${a.modo})` : ''}`, explicar_tema: (a) => `🔬 Tarjeta: ${a.tema}`, info_comuna: (a) => `🏘️ ${a.nombre}`, buscar_barrio: (a) => `🔎 Barrio ${a.nombre}`, laboratorio_energia: (a) => `🧪 Energía de M ${a.magnitud}`,
  };

  async function ejecutar(nombre, args, onAccion) {
    onAccion && onAccion(ETIQUETAS[nombre] ? ETIQUETAS[nombre](args) : nombre);
    try {
      if (!EJECUTAR[nombre]) return { ok: false, error: `Herramienta desconocida: ${nombre}` };
      return await EJECUTAR[nombre](args);
    } catch (e) {
      return { ok: false, error: String(e.message || e) };
    }
  }

  async function preguntar(texto, onAccion) {
    const c = config();
    if (!c.clave) throw new Error('SIN_CLAVE');
    historial.push({ role: 'user', text: texto });
    try {
      const r = c.proveedor === 'groq' || c.proveedor === 'mistral' ? await turnoOpenAI(c, onAccion) : await turnoGemini(c, onAccion);
      historial.push({ role: 'assistant', text: r.texto || '(sin texto)' });
      while (historial.length > 16) historial.shift();
      return r;
    } catch (e) {
      historial.pop();
      throw e;
    }
  }

  /** Redacción directa (sin herramientas ni historial) para los avisos. */
  async function redactar(pedido) {
    const c = config();
    if (!c.clave) throw new Error('SIN_CLAVE');
    const sis = 'Eres VIVA IA, asistente de comunicación escolar en Cartago (Valle del Cauca). Redactas avisos breves, claros y responsables, solo con los datos que se te entregan.';
    if (c.proveedor === 'groq' || c.proveedor === 'mistral') {
      const p = OPENAI_COMPAT[c.proveedor];
      const r = await fetch(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.clave}` }, body: JSON.stringify({ model: c.modelo || p.modelo, messages: [{ role: 'system', content: sis }, { role: 'user', content: pedido }], temperature: 0.5, max_tokens: 700 }) });
      if (!r.ok) throw new Error(`${r.status}`);
      return (await r.json()).choices[0].message.content;
    }
    const { json } = await llamarGemini(c.clave, await elegirModeloGemini(c.clave),
      { systemInstruction: { parts: [{ text: sis }] }, contents: [{ role: 'user', parts: [{ text: pedido }] }], generationConfig: { temperature: 0.5, maxOutputTokens: 1024 } });
    return (json.candidates?.[0]?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
  }

  async function probar(c) {
    if (c.proveedor === 'gemini' || !c.proveedor) {
      // La «carrera» de elegirModeloGemini ya envía un mensaje real a cada candidato.
      modeloGemini = null;
      if (c.modelo) {
        const { modelo } = await llamarGemini(c.clave, c.modelo, { contents: [{ role: 'user', parts: [{ text: 'Responde solo: ok' }] }] });
        return `Conectado a Gemini · modelo ${modelo}`;
      }
      return `Conectado a Gemini · modelo ${await elegirModeloGemini(c.clave)}`;
    }
    const p = OPENAI_COMPAT[c.proveedor];
    const r = await fetch(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.clave}` }, body: JSON.stringify({ model: c.modelo || p.modelo, messages: [{ role: 'user', content: 'Responde solo: ok' }], max_tokens: 5 }) });
    if (!r.ok) throw new Error(`${r.status}: ${(await r.text()).slice(0, 160)}`);
    return `Conectado a ${c.proveedor} · modelo ${c.modelo || p.modelo}`;
  }

  return { config, guardarConfig, lista, preguntar, probar, redactar, reiniciarModelo: () => { modeloGemini = null; modelosAnunciados = []; } };
})();
