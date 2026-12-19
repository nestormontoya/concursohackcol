/**
 * ============================================================================
 *  MÓDULO: IA — VIVA IA, asistente geoespacial con herramientas
 * ============================================================================
 *  RESPONSABILIDAD  Conversar con el usuario y ACTUAR sobre la app mediante
 *                   «function calling»: el modelo no inventa datos, llama a
 *                   herramientas (HERRAMIENTAS) cuya ejecución (EJECUTAR) usa
 *                   los datos reales de `Datos.estado` y la API de `Mapa`.
 *  PROVEEDORES      Google AI Studio (Gemini, API nativa, por defecto) y los
 *                   compatibles con OpenAI: Groq, Mistral, OpenRouter (:free),
 *                   Cerebras y Hugging Face. Se configuran en el «Centro de
 *                   configuración de IA» (⚙️ IA → IA.abrirConfiguracion()):
 *                   clave por proveedor, modelo, pruebas, orden de respaldo
 *                   y ajustes (temperatura, longitud, estilo).
 *  SEGURIDAD        Las claves se guardan SOLO en localStorage del navegador
 *                   ('cv360.ia') y viajan directo al proveedor; nunca al
 *                   repositorio, a la consola ni a una URL. La interfaz solo
 *                   muestra los últimos 4 caracteres.
 *  API PÚBLICA (IA.…)
 *    preguntar(texto, onAccion) → {texto, modelo, proveedor, modeloId, clave(alias)}
 *        con rotación de claves del mismo proveedor y respaldo entre proveedores.
 *    redactar(pedido) → texto · lista() → bool (hay alguna clave)
 *    config() → {proveedor, clave, modelo, orden, respaldo, ajustes} (principal; compatibilidad)
 *    guardarConfig({proveedor, clave, modelo}) (compatibilidad) · reiniciarModelo()
 *    probar({proveedor, clave, modelo}) → texto «Conectado a …» (compatibilidad)
 *    estado() → {proveedor, nombre, modelo, conClave, claves, clavesTotales, respaldo}
 *    agregarClave(proveedor, clave, alias?) → Promise<{ok, guardada, alias, modelo, ms, herramientas,
 *        error:{titulo, detalle}|null, mensaje:texto}>
 *        prueba la clave y la guarda (una clave inválida NO se guarda).
 *    abrirConfiguracion(opciones?) 'groq' | 'general' | {proveedor, agregar:true}
 *    probarProveedor(p, {clave?, modelo?}) · probarTodos() · probarLlaves(p)
 *    listarModelos(p, clave) · proveedores() (sin claves) · explicarError(e) · ajustes()
 *    Evento window 'cv360:ia-config' (detail sin claves) cuando cambia la configuración.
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

  /* ------------------------------------------------------------------
   * CONFIGURACIÓN (solo localStorage, clave 'cv360.ia')
   *   Formato v2: { v:2, claves:{proveedor:[{id, clave, alias, estado, hasta, prueba}]},
   *   modelos:{proveedor:id},
   *   orden:[…], respaldo:bool, ajustes:{temperatura,maxTokens,estilo},
   *   proveedor, clave, modelo }  ← los tres últimos son un ESPEJO del
   *   proveedor principal para el código antiguo que lee config().
   *   Migración: el formato v1 {proveedor, clave, modelo} pasa a v2 sin
   *   perder la clave (queda como «Clave 1»). Varias claves por proveedor:
   *   si una da 429 (cuota) o 401/403 (inválida) se ROTA a la siguiente del
   *   mismo proveedor antes de pasar al proveedor de respaldo.
   *   estado de cada clave: 'ok' | 'cuota' (hasta = ms) | 'invalida' | 'error' | null.
   *   Cambios → evento window 'cv360:ia-config' (sin claves).
   * ------------------------------------------------------------------ */
  const ORDEN_DEF = ['gemini', 'groq', 'mistral', 'openrouter', 'cerebras', 'huggingface'];
  const AJUSTES_DEF = { temperatura: 0.4, maxTokens: 2048, estilo: 'normal' };
  const nuevaLlave = (clave, alias) => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), clave, alias, estado: null, hasta: 0, prueba: 0 });
  /** 0 = usable, 1 = cuota ya vencida, 2 = cuota vigente, 3 = inválida. */
  const rango = (k, t = Date.now()) => (k.estado === 'invalida' ? 3 : k.estado === 'cuota' ? (k.hasta > t ? 2 : 1) : 0);
  /** Claves en orden de uso: las usables primero; las agotadas o inválidas solo si no hay otras. */
  function ordenarLlaves(lista = []) {
    const l = lista.filter((k) => k && k.clave).map((k, i) => ({ k, i })).sort((a, b) => rango(a.k) - rango(b.k) || a.i - b.i).map((x) => x.k);
    const buenas = l.filter((k) => rango(k) < 2);
    return buenas.length ? buenas : l;
  }
  const tiene = (s, p) => (s.claves[p] || []).some((k) => k && k.clave);
  const primeraClave = (s, p) => (ordenarLlaves(s.claves[p])[0] || {}).clave || '';
  function estado() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(CLAVE_LS) || '{}') || {}; } catch { s = {}; }
    if (s.v !== 2) { // migración v1 → v2
      const prov = ORDEN_DEF.includes(s.proveedor) ? s.proveedor : 'gemini';
      s = {
        v: 2, claves: s.clave ? { [prov]: [nuevaLlave(s.clave, 'Clave 1')] } : {}, modelos: s.modelo ? { [prov]: s.modelo } : {},
        orden: [prov, ...ORDEN_DEF.filter((p) => p !== prov)], respaldo: true, ajustes: { ...AJUSTES_DEF },
      };
      if (Object.keys(s.claves).length) guardarEstado(s, false);
    }
    s.claves = s.claves || {}; s.modelos = s.modelos || {};
    let convertido = false;
    for (const p of Object.keys(s.claves)) { // v2 temprano: una cadena por proveedor → lista (se guarda una sola vez)
      const v = s.claves[p];
      if (!Array.isArray(v)) convertido = true;
      s.claves[p] = typeof v === 'string' ? (v ? [nuevaLlave(v, 'Clave 1')] : []) : Array.isArray(v) ? v.filter((k) => k && k.clave && k.id) : [];
    }
    s.orden = [...(s.orden || []).filter((p) => ORDEN_DEF.includes(p)), ...ORDEN_DEF.filter((p) => !(s.orden || []).includes(p))];
    s.ajustes = { ...AJUSTES_DEF, ...(s.ajustes || {}) };
    if (convertido) guardarEstado(s, false);
    return s;
  }
  function guardarEstado(s, emitir = true) {
    const principal = s.orden.find((p) => tiene(s, p)) || s.orden[0];
    const datos = { ...s, v: 2, proveedor: principal, clave: primeraClave(s, principal), modelo: s.modelos[principal] || '' };
    localStorage.setItem(CLAVE_LS, JSON.stringify(datos));
    if (emitir) {
      try {
        window.dispatchEvent(new CustomEvent('cv360:ia-config', { detail: {
          proveedor: principal, modelo: datos.modelo, conClave: s.orden.filter((p) => tiene(s, p)), respaldo: s.respaldo !== false, ajustes: { ...s.ajustes },
        } }));
      } catch { /* entorno sin window */ }
    }
  }
  const ajustes = () => ({ ...estado().ajustes });
  /** Compatibilidad: {proveedor, clave, modelo} del proveedor principal (+ ajustes). */
  const config = () => {
    const s = estado(), p = s.orden.find((x) => tiene(s, x)) || s.orden[0];
    return { proveedor: p, clave: primeraClave(s, p), modelo: s.modelos[p] || '', orden: [...s.orden], respaldo: s.respaldo !== false, ajustes: { ...s.ajustes } };
  };
  /** Compatibilidad: guarda {proveedor, clave, modelo}, lo pone de principal y conserva las demás claves. */
  const guardarConfig = (c = {}) => {
    const s = estado(), p = ORDEN_DEF.includes(c.proveedor) ? c.proveedor : 'gemini';
    if ('clave' in c) {
      const l = s.claves[p] || [];
      if (!c.clave) s.claves[p] = [];
      else if (!l.some((k) => k.clave === c.clave)) s.claves[p] = [nuevaLlave(c.clave, `Clave ${l.length + 1}`), ...l];
    }
    modeloGemini = null;
    if ('modelo' in c) { if (c.modelo) s.modelos[p] = c.modelo; else delete s.modelos[p]; }
    if (c.ajustes) s.ajustes = { ...s.ajustes, ...c.ajustes };
    if (typeof c.respaldo === 'boolean') s.respaldo = c.respaldo;
    s.orden = [p, ...s.orden.filter((x) => x !== p)];
    guardarEstado(s);
  };
  const lista = () => { const s = estado(); return ORDEN_DEF.some((p) => tiene(s, p)); };
  /** Cambia el estado de una clave (sin emitir evento: es un dato de uso). */
  function marcarLlave(prov, id, cambios) {
    const s = estado(), k = (s.claves[prov] || []).find((x) => x.id === id);
    if (!k) return;
    Object.assign(k, cambios);
    guardarEstado(s, false);
  }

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
5. Cuando sea útil, termina con una pregunta o un reto corto para seguir aprendiendo.${estiloExtra()}`;
  }

  /** Estilo elegido en el Centro de configuración (se suma al del modo). */
  function estiloExtra() {
    const e = ajustes().estilo;
    if (e === 'sencillo') return '\n6. ESTILO PEDIDO POR EL USUARIO: sencillo, para niños de 8 a 12 años. Palabras simples, frases muy cortas, una comparación con algo de la vida diaria y sin fórmulas.';
    if (e === 'tecnico') return '\n6. ESTILO PEDIDO POR EL USUARIO: técnico. Vocabulario científico preciso, unidades SI, ecuaciones cuando ayuden y supuestos explícitos.';
    return '';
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

  /* ==========================================================================
   *  PROVEEDORES DE IA (todos con nivel gratuito y llamables desde el navegador)
   *  CORS verificado el 19-dic-2026 con `curl -X OPTIONS` y Origin
   *  http://localhost:8001: Gemini, Groq, Mistral, OpenRouter, Cerebras y
   *  Hugging Face responden Access-Control-Allow-Origin. GitHub Models NO
   *  (sin encabezados CORS): se descartó porque el navegador lo bloquearía.
   *  Los OpenAI-compatibles comparten UN adaptador (turnoOpenAI) con
   *  herramientas en formato tools / tool_calls.
   * ========================================================================== */
  const PROVEEDORES = {
    gemini: {
      nombre: 'Google AI Studio (Gemini)', corto: 'Gemini', tipo: 'gemini', icono: '✨',
      consola: 'https://aistudio.google.com/apikey', modeloDef: '', herramientas: 'sí',
      pasos: ['Entra a Google AI Studio con tu cuenta de Google.', 'Pulsa «Create API key» (Crear clave de API).', 'Copia la clave y pégala aquí.'],
      limites: 'Nivel gratuito con límites por minuto y por día que cambian según el modelo; consulta la página del proveedor.',
      placeholder: 'Clave de Google AI Studio',
    },
    groq: {
      nombre: 'Groq', corto: 'Groq', tipo: 'openai', icono: '⚡', base: 'https://api.groq.com/openai/v1',
      consola: 'https://console.groq.com/keys', modeloDef: 'llama-3.3-70b-versatile', herramientas: 'sí',
      pasos: ['Crea una cuenta gratuita en GroqCloud.', 'Ve a «API Keys» y pulsa «Create API Key».', 'Copia la clave (empieza por gsk_) y pégala aquí.'],
      limites: 'Plan gratuito con límites de peticiones y tokens por minuto y por día; consulta la página del proveedor.',
      placeholder: 'gsk_…',
    },
    mistral: {
      nombre: 'Mistral (La Plateforme)', corto: 'Mistral', tipo: 'openai', icono: '🌬️', base: 'https://api.mistral.ai/v1',
      consola: 'https://console.mistral.ai/api-keys', modeloDef: 'mistral-medium-latest', herramientas: 'sí',
      pasos: ['Crea una cuenta en La Plateforme de Mistral y elige el plan gratuito «Experiment».', 'Abre «API Keys» y crea una clave nueva.', 'Copia la clave y pégala aquí.'],
      limites: 'Plan «Experiment» gratuito con límites de uso (puede pedir verificar un teléfono); consulta la página del proveedor.',
      placeholder: 'Clave de Mistral',
    },
    openrouter: {
      nombre: 'OpenRouter (modelos «:free»)', corto: 'OpenRouter', tipo: 'openai', icono: '🔀', base: 'https://openrouter.ai/api/v1',
      consola: 'https://openrouter.ai/keys', modeloDef: '', soloGratis: true, herramientas: 'según el modelo',
      pasos: ['Crea una cuenta en OpenRouter.', 'En «Keys» pulsa «Create Key».', 'Pega la clave aquí: la app usa solo modelos terminados en «:free».'],
      limites: 'El 19-dic-2026 la lista pública ofrecía 14 modelos «:free», todos con herramientas. Límites diarios: consulta la página del proveedor.',
      placeholder: 'sk-or-…',
    },
    cerebras: {
      nombre: 'Cerebras Inference', corto: 'Cerebras', tipo: 'openai', icono: '🧠', base: 'https://api.cerebras.ai/v1',
      consola: 'https://cloud.cerebras.ai', modeloDef: '', herramientas: 'según el modelo',
      pasos: ['Crea una cuenta gratuita en Cerebras Cloud.', 'Abre «API Keys» y genera una clave.', 'Copia la clave (empieza por csk-) y pégala aquí.'],
      limites: 'Nivel gratuito con límites de tokens por minuto y por día; consulta la página del proveedor.',
      placeholder: 'csk-…',
    },
    huggingface: {
      nombre: 'Hugging Face (Inference Providers)', corto: 'Hugging Face', tipo: 'openai', icono: '🤗', base: 'https://router.huggingface.co/v1',
      consola: 'https://huggingface.co/settings/tokens', modeloDef: '', herramientas: 'según el modelo',
      pasos: ['Crea una cuenta gratuita en Hugging Face.', 'En «Access Tokens» crea un token «Fine-grained» con permiso para llamar a Inference Providers.', 'Copia el token (hf_…) y pégalo aquí.'],
      limites: 'Las cuentas gratuitas reciben un crédito mensual pequeño; consulta la página del proveedor.',
      placeholder: 'hf_…',
    },
  };
  const IDS = Object.keys(PROVEEDORES);

  /* Parámetros de resiliencia. */
  const ESPERAS_MS = [1500, 4000];      // esperas entre reintentos ante saturación
  const TIEMPO_MAX_MS = 20000;          // límite por petición antes de pasar al modelo o proveedor de respaldo
  // Alias que Google mantiene apuntando siempre a su Flash vigente (sirven para claves nuevas y antiguas).
  const RESPALDO_GEMINI = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
  let modelosAnunciados = []; // modelos Gemini que la API lista para la clave actual
  const modelosAuto = {};     // modelo automático elegido por proveedor OpenAI-compatible (sesión)
  const esPasajero = (status) => status === 429 || status >= 500;
  const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const ahora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  /* ------------------------------------------------------------------
   * Errores con estado HTTP y traducción a español claro.
   * Nunca incluyen la clave (los cuerpos de error de los proveedores no
   * la repiten) y se recortan a 140 caracteres.
   * ------------------------------------------------------------------ */
  function ErrorIA(prov, status, cuerpo, extra = {}) {
    const e = new Error(`${PROVEEDORES[prov]?.corto || prov} ${status}: ${String(cuerpo || '').slice(0, 300)}`);
    Object.assign(e, { prov, status, cuerpo: String(cuerpo || ''), ...extra });
    return e;
  }
  async function errorDeRespuesta(prov, r) {
    let txt = '';
    try { txt = await r.text(); } catch { /* cuerpo ilegible */ }
    return ErrorIA(prov, r.status, txt);
  }
  /** Convierte una falla de red de fetch en un ErrorIA con tipo. */
  function errorDeRed(prov, e, ms) {
    if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) return ErrorIA(prov, 0, `sin respuesta en ${Math.round(ms / 1000)} s`, { tipo: 'tiempo' });
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return ErrorIA(prov, 0, 'sin conexión', { tipo: 'sin_red' });
    return ErrorIA(prov, 0, String(e?.message || e), { tipo: 'red' });
  }

  /** Explicación en español claro de cualquier error de la IA. */
  function explicarError(e) {
    const s = e?.status ?? 0, c = String(e?.cuerpo || e?.message || '');
    const p = PROVEEDORES[e?.prov]?.corto || 'El proveedor';
    if (String(e?.message) === 'SIN_CLAVE') return { titulo: 'No hay ninguna clave guardada', detalle: 'Pega una clave gratuita en ⚙️ IA (Google AI Studio es la opción por defecto).' };
    if (e?.tipo === 'tiempo') return { titulo: `${p} no respondió a tiempo`, detalle: `Pasaron más de ${Math.round(TIEMPO_MAX_MS / 1000)} s. Suele ser saturación pasajera: intenta en un minuto o usa otro proveedor.` };
    if (e?.tipo === 'sin_red') return { titulo: 'Sin conexión a internet', detalle: 'El equipo está desconectado. El mapa y los laboratorios siguen funcionando sin IA.' };
    if (e?.tipo === 'red') return { titulo: 'El navegador no pudo comunicarse con el proveedor', detalle: 'Causas probables: sin conexión, un bloqueador o cortafuegos de la red escolar, o el proveedor no permite llamadas desde el navegador (CORS).' };
    if (/API_KEY_INVALID|API key not valid|invalid.?api.?key|wrong.?api.?key|Invalid username or password|unauthori[sz]ed|Missing Authentication/i.test(c) || s === 401) return { titulo: `Clave inválida (${s || 401})`, detalle: `${p} no reconoce la clave. Cópiala de nuevo desde su consola, sin espacios.` };
    if (s === 402) return { titulo: 'Sin crédito gratuito (402)', detalle: `${p} pide saldo para este modelo. Elige un modelo gratuito o usa otro proveedor.` };
    if (s === 403) return { titulo: 'Permiso denegado (403)', detalle: `La clave existe pero no tiene permiso para este servicio o modelo (o tu país/cuenta no está habilitado).` };
    if (s === 404 || /model.*(not.?found|does not exist|decommission|not supported)|unknown model|invalid model/i.test(c)) return { titulo: `Modelo inexistente o no disponible (${s || 404})`, detalle: 'Elige «Automático (recomendado)» o pulsa «Cargar modelos» y escoge uno de la lista.' };
    if (s === 429) return { titulo: 'Límite gratuito agotado por ahora (429)', detalle: 'Se acabó la cuota por minuto o por día. Espera un poco o deja que responda el proveedor de respaldo.' };
    if (s >= 500) return { titulo: `${p} está saturado o caído (${s})`, detalle: 'Es una falla del proveedor, no de tu clave. Intenta en un minuto o usa otro proveedor.' };
    if (/tool|function/i.test(c) && s === 400) return { titulo: 'El modelo no admite herramientas (400)', detalle: 'VIVA IA responderá con este modelo pero sin mover el mapa. Para acciones elige otro modelo.' };
    if (s === 400) return { titulo: 'Petición rechazada (400)', detalle: c.replace(/\s+/g, ' ').slice(0, 140) };
    return { titulo: 'Error inesperado', detalle: c.replace(/\s+/g, ' ').slice(0, 140) };
  }
  const mensajeError = (e) => { const x = explicarError(e); return `${PROVEEDORES[e?.prov]?.corto ? `${PROVEEDORES[e.prov].corto}: ` : ''}${x.titulo}. ${x.detalle}`; };
  const esClaveInvalida = (e) => e?.status === 401 || e?.status === 403 || /API_KEY_INVALID|API key not valid|invalid.?api.?key|wrong.?api.?key|Invalid username or password|Missing Authentication/i.test(e?.cuerpo || '');
  /** Estado que deja un error en la clave usada: 'cuota' (429), 'invalida' (401/403) o null (no es culpa de la clave). */
  const estadoPorError = (e) => (e?.status === 429 ? 'cuota' : esClaveInvalida(e) ? 'invalida' : null);
  /** Hasta cuándo esperar una cuota agotada: lo que diga el proveedor; si no, 1 min (o 1 h si es cuota diaria). */
  function hastaCuota(e) {
    const c = String(e?.cuerpo || '');
    const m = c.match(/retry.?delay"?\s*[:=]\s*"?(\d+(?:\.\d+)?)s/i);
    if (m) return Date.now() + Math.ceil(+m[1]) * 1000;
    const g = c.match(/try again in (?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
    if (g && (g[1] || g[2] || g[3])) return Date.now() + ((+g[1] || 0) * 3600 + (+g[2] || 0) * 60 + Math.ceil(+g[3] || 0)) * 1000;
    return Date.now() + (/per.?day|PerDay|daily|\bRPD\b|\bTPD\b/i.test(c) ? 3600e3 : 60e3);
  }
  const rechazaHerramientas = (e) => e?.status === 400 && /tool|function/i.test(e.cuerpo || '');
  const esErrorDeModelo = (e) => e?.status === 404 || (e?.status === 400 && /model/i.test(e.cuerpo || '') && !/tool|function/i.test(e.cuerpo || ''));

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
    fetch(`${GEMINI_URL}/${ruta}`, { ...opciones, headers: { ...(opciones.headers || {}), 'x-goog-api-key': clave } })
      .catch((e) => { throw errorDeRed('gemini', e, TIEMPO_MAX_MS); });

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
  async function elegirModeloGemini(clave, modeloFijo) {
    if (modeloFijo) return modeloFijo;
    if (modeloGemini) return modeloGemini;
    // 1) Listar los modelos que Google ofrece a ESTA clave (valida la clave; ~0,5 s).
    const r = await fetchGemini('models?pageSize=200', clave, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw await errorDeRespuesta('gemini', r);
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
    const peor = resultados.find((x) => x.status === 429) || resultados.find((x) => x.status >= 500) || resultados[0];
    throw ErrorIA('gemini', peor?.status || 0, `Ningún modelo Gemini respondió ahora (${resultados.map((x) => `${x.modelo}: ${x.status || '⏱'}`).join(' · ')})`, peor?.status ? {} : { tipo: 'tiempo' });
  }

  /* ------------------------------------------------------------------
   * Resiliencia ante saturación del proveedor
   *   · 429 (cuota por minuto) y 500/502/503/504 (demanda alta) son
   *     errores PASAJEROS: se reintenta con espera creciente.
   *   · Si el modelo sigue saturado, se pasa al siguiente modelo de la
   *     lista de respaldo (todos gratuitos en Google AI Studio).
   *   · 400/401/403 (clave o petición inválida) NO se reintentan.
   *   · `rapido` (hay otro proveedor de respaldo con clave): menos
   *     reintentos para que el relevo ocurra en segundos.
   * ------------------------------------------------------------------ */
  async function llamarGemini(clave, modeloPreferido, cuerpo, { fijo = false, rapido = false } = {}) {
    // Orden: el preferido → otros Flash anunciados para esta clave → alias «-latest».
    const otrosFlash = fijo ? [] : modelosAnunciados.filter(esFlashEstable).sort(ordenFlash);
    const modelos = [...new Set([modeloPreferido, ...otrosFlash, ...(fijo ? [] : RESPALDO_GEMINI)])].slice(0, rapido ? 2 : 5);
    const esperas = rapido ? [] : ESPERAS_MS, limite = rapido ? 12000 : TIEMPO_MAX_MS;
    let ultimoError;
    for (const modelo of modelos) {
      for (let intento = 0; intento <= esperas.length; intento++) {
        let r;
        try {
          r = await fetchGemini(`models/${encodeURIComponent(modelo)}:generateContent`, clave, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
            signal: AbortSignal.timeout(limite), // una petición colgada cuenta como saturación pasajera
          });
        } catch (e) {
          ultimoError = e.prov ? e : errorDeRed('gemini', e, limite);
          if (ultimoError.tipo !== 'tiempo') throw ultimoError; // sin red: no tiene sentido seguir
          break; // pasar directo al modelo de respaldo
        }
        if (r.ok) {
          if (!fijo) modeloGemini = modelo; // recordar el que funcionó para los siguientes turnos
          return { json: await r.json(), modelo };
        }
        ultimoError = await errorDeRespuesta('gemini', r);
        if (r.status === 404) break;                 // modelo no disponible para esta clave → siguiente
        if (!esPasajero(r.status)) throw ultimoError; // clave inválida u otra falla definitiva
        if (intento < esperas.length) await dormir(esperas[intento]);
      }
    }
    throw ultimoError;
  }

  const herramientasGemini = (lista = HERRAMIENTAS) => [{ functionDeclarations: lista.map((h) => ({ name: h.name, description: h.description, parameters: aGemini(h.parameters) })) }];

  async function turnoGemini(clave, modeloFijo, onAccion, ctx) {
    const aj = ajustes();
    let modelo = await elegirModeloGemini(clave, modeloFijo);
    const contents = historial.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] }));
    const cuerpo = () => ({
      systemInstruction: { parts: [{ text: sistema() }] },
      contents,
      ...(ctx.sinHerramientas ? {} : { tools: herramientasGemini() }),
      generationConfig: { temperature: aj.temperatura, maxOutputTokens: aj.maxTokens },
    });
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      let j;
      try {
        ({ json: j, modelo } = await llamarGemini(clave, modelo, cuerpo(), { fijo: !!modeloFijo, rapido: ctx.rapido }));
      } catch (e) {
        // Si el modelo rechaza las herramientas, se responde sin ellas (y se avisa).
        if (vuelta === 0 && !ctx.sinHerramientas && rechazaHerramientas(e)) { ctx.sinHerramientas = true; vuelta--; continue; }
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
        ctx.acciones++;
        const res = await ejecutar(p.functionCall.name, p.functionCall.args || {}, onAccion);
        respuestas.push({ functionResponse: { name: p.functionCall.name, response: { resultado: res } } });
      }
      contents.push({ role: 'user', parts: respuestas });
    }
    return { texto: 'Hice varias acciones en el mapa; ¿quieres que te explique lo que se ve?', modelo };
  }

  /* ------------------------------------------------------------------
   * Adaptador ÚNICO para los proveedores compatibles con OpenAI
   * (Groq, Mistral, OpenRouter, Cerebras, Hugging Face).
   * ------------------------------------------------------------------ */
  async function postOpenAI(prov, clave, cuerpo, limite = TIEMPO_MAX_MS) {
    const P = PROVEEDORES[prov];
    let r;
    try {
      r = await fetch(`${P.base}/chat/completions`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${clave}` },
        body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(limite),
      });
    } catch (e) { throw errorDeRed(prov, e, limite); }
    if (!r.ok) throw await errorDeRespuesta(prov, r);
    return r.json();
  }

  /** Lista los modelos de chat que el proveedor ofrece a esa clave: [{id, etiqueta, herramientas}]. */
  async function listarModelos(prov, clave) {
    const P = PROVEEDORES[prov];
    if (!P) throw new Error('Proveedor desconocido');
    if (!clave && prov !== 'openrouter' && prov !== 'huggingface') throw new Error('SIN_CLAVE');
    let r;
    try {
      r = P.tipo === 'gemini'
        ? await fetchGemini('models?pageSize=200', clave, { signal: AbortSignal.timeout(15000) })
        : await fetch(`${P.base}/models`, { headers: clave ? { Authorization: `Bearer ${clave}` } : {}, signal: AbortSignal.timeout(15000) });
    } catch (e) { throw e.prov ? e : errorDeRed(prov, e, 15000); }
    if (!r.ok) throw await errorDeRespuesta(prov, r);
    const j = await r.json();
    const NO_CHAT = /(embed|whisper|tts|speech|audio|transcri|image|imagen|veo|vision-only|moderation|guard|ocr|rerank|aqa|robotics|computer-use|orpheus|playai|distil)/i;
    let lista;
    if (P.tipo === 'gemini') {
      lista = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => ({ id: m.name.replace('models/', ''), etiqueta: m.displayName || '', herramientas: !/gemma/i.test(m.name) }))
        .filter((m) => !NO_CHAT.test(m.id));
    } else if (prov === 'openrouter') {
      lista = (j.data || []).filter((m) => m.id.endsWith(':free'))
        .map((m) => ({ id: m.id, etiqueta: m.name || '', herramientas: (m.supported_parameters || []).includes('tools') }));
    } else if (prov === 'huggingface') {
      lista = (j.data || []).map((m) => ({ id: m.id, etiqueta: '', herramientas: (m.providers || []).some((x) => x.supports_tools && x.status === 'live') }));
    } else if (prov === 'mistral') {
      lista = (j.data || []).filter((m) => m.capabilities?.completion_chat !== false)
        .map((m) => ({ id: m.id, etiqueta: '', herramientas: m.capabilities ? !!m.capabilities.function_calling : null }));
    } else {
      lista = (j.data || []).filter((m) => m.active !== false).map((m) => ({ id: m.id, etiqueta: '', herramientas: null }));
    }
    lista = lista.filter((m) => !NO_CHAT.test(m.id));
    const vistos = new Set();
    return lista.filter((m) => !vistos.has(m.id) && vistos.add(m.id)).sort((a, b) => a.id.localeCompare(b.id));
  }

  /** Modelo automático de un proveedor OpenAI-compatible: su modelo por defecto o el mejor de /models. */
  const PREFERENCIA = [/llama-3\.3-70b/i, /gpt-oss-120b/i, /qwen-?3.*(235|32)b/i, /glm/i, /gemma-?4/i, /nemotron.*super/i, /llama/i, /qwen/i, /mistral-(medium|small)/i, /deepseek/i];
  async function modeloAuto(prov, clave, descartar) {
    const P = PROVEEDORES[prov];
    if (P.modeloDef && !descartar) return P.modeloDef;
    if (modelosAuto[prov] && modelosAuto[prov] !== descartar) return modelosAuto[prov];
    const lista = (await listarModelos(prov, clave)).filter((m) => m.id !== descartar && m.id !== P.modeloDef);
    const conH = lista.filter((m) => m.herramientas !== false);
    const pool = conH.length ? conH : lista;
    const elegido = PREFERENCIA.map((re) => pool.find((m) => re.test(m.id))).find(Boolean) || pool[0];
    if (!elegido) throw ErrorIA(prov, 404, 'El proveedor no ofrece modelos de chat a esta clave');
    modelosAuto[prov] = elegido.id;
    return elegido.id;
  }

  async function turnoOpenAI(prov, clave, modeloFijo, onAccion, ctx) {
    const aj = ajustes();
    let modelo = modeloFijo || await modeloAuto(prov, clave);
    const messages = [{ role: 'system', content: sistema() }, ...historial.map((m) => ({ role: m.role, content: m.text }))];
    const tools = HERRAMIENTAS.map((h) => ({ type: 'function', function: h }));
    let cambioModelo = false;
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      let j;
      for (let intento = 0; ; intento++) { // mismos reintentos que Gemini ante saturación pasajera
        try {
          j = await postOpenAI(prov, clave, {
            model: modelo, messages, temperature: aj.temperatura, max_tokens: aj.maxTokens,
            ...(ctx.sinHerramientas ? {} : { tools, tool_choice: 'auto' }),
          }, ctx.rapido ? 12000 : TIEMPO_MAX_MS);
          break;
        } catch (e) {
          if (vuelta === 0 && !ctx.sinHerramientas && rechazaHerramientas(e)) { ctx.sinHerramientas = true; continue; }
          // Modelo por defecto retirado o inexistente: se elige otro de /models (una sola vez).
          if (vuelta === 0 && !modeloFijo && !cambioModelo && esErrorDeModelo(e)) { cambioModelo = true; modelo = await modeloAuto(prov, clave, modelo); continue; }
          const ultimo = ctx.rapido || !esPasajero(e.status) || intento >= ESPERAS_MS.length;
          if (!ultimo) { await dormir(ESPERAS_MS[intento]); continue; }
          if (vuelta > 0) return { texto: 'Ya hice la acción en el mapa (mírala en pantalla). El servicio de IA está saturado y no pude redactar la explicación; pregúntame de nuevo en unos segundos.', modelo };
          throw e;
        }
      }
      const msg = j.choices?.[0]?.message;
      modelo = j.model || modelo;
      if (!msg?.tool_calls?.length) return { texto: (msg?.content || '').trim(), modelo };
      messages.push({ role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls });
      for (const tc of msg.tool_calls) {
        let args = {};
        try { args = JSON.parse(tc.function.arguments || '{}'); } catch { /* argumentos vacíos */ }
        ctx.acciones++;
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

  /** Proveedores con clave, en el orden de respaldo elegido (solo el primero si el respaldo está apagado). */
  function cadena() {
    const st = estado();
    const con = st.orden.filter((p) => tiene(st, p));
    return st.respaldo === false ? con.slice(0, 1) : con;
  }

  /**
   * Turno de conversación con RESPALDO: si el proveedor principal falla
   * (429, 5xx, tiempo, clave…) ANTES de ejecutar acciones en el mapa,
   * la pregunta pasa al siguiente proveedor con clave. `r.modelo` dice
   * quién respondió (la burbuja del chat lo muestra).
   */
  async function preguntar(texto, onAccion) {
    const provs = cadena();
    if (!provs.length) throw new Error('SIN_CLAVE');
    const st = estado();
    historial.push({ role: 'user', text: texto });
    const fallas = [];
    try {
      for (let i = 0; i < provs.length; i++) {
        const prov = provs[i], P = PROVEEDORES[prov], llaves = ordenarLlaves(st.claves[prov]);
        for (let j = 0; j < llaves.length; j++) {
          const k = llaves[j], ultimaLlave = j === llaves.length - 1, ultimoTodo = ultimaLlave && i === provs.length - 1;
          const ctx = { acciones: 0, rapido: !ultimoTodo, sinHerramientas: false };
          try {
            const r = P.tipo === 'gemini'
              ? await turnoGemini(k.clave, st.modelos[prov] || '', onAccion, ctx)
              : await turnoOpenAI(prov, k.clave, st.modelos[prov] || '', onAccion, ctx);
            if (k.estado !== 'ok') marcarLlave(prov, k.id, { estado: 'ok', hasta: 0 });
            const notas = [];
            if (llaves.length > 1) notas.push(k.alias);
            if (fallas.length) notas.push(`respaldo: ${fallas.map((f) => `${PROVEEDORES[f.prov].corto}${f.alias ? ` ${f.alias}` : ''} ${f.motivo}`).join(', ')}`);
            if (ctx.sinHerramientas) notas.push('sin herramientas del mapa');
            r.proveedor = prov;
            r.modeloId = r.modelo;
            r.clave = k.alias; // alias, nunca la clave
            r.modelo = `${P.corto} · ${r.modelo}${notas.length ? ` (${notas.join('; ')})` : ''}`;
            if (ctx.sinHerramientas) r.texto = `${r.texto || ''}\n\n_Nota: el modelo ${r.modeloId} no admite herramientas; respondí sin acciones en el mapa._`.trim();
            historial.push({ role: 'assistant', text: r.texto || '(sin texto)' });
            while (historial.length > 16) historial.shift();
            return r;
          } catch (e) {
            const err = e.prov ? e : ErrorIA(prov, e.status || 0, e.message);
            const est = estadoPorError(err);
            if (est) marcarLlave(prov, k.id, { estado: est, hasta: est === 'cuota' ? hastaCuota(err) : 0, prueba: Date.now() });
            const motivo = est === 'cuota' ? 'cuota agotada' : est === 'invalida' ? 'clave inválida' : err.tipo === 'tiempo' ? 'sin respuesta' : (err.status ? `error ${err.status}` : 'sin conexión');
            fallas.push({ prov, alias: llaves.length > 1 ? k.alias : '', motivo, err });
            // No se cambia de clave ni de proveedor si ya hubo acciones (se repetirían) o si no hay red.
            if (ctx.acciones > 0 || err.tipo === 'sin_red' || ultimoTodo) throw err;
            // Cuota o clave inválida → siguiente clave del MISMO proveedor; otra falla → siguiente proveedor.
            if (!ultimaLlave && (est || i === provs.length - 1)) {
              onAccion && onAccion(`🔑 ${P.corto} · ${k.alias}: ${motivo}; uso ${llaves[j + 1].alias}`);
              continue;
            }
            if (i < provs.length - 1) onAccion && onAccion(`↪️ ${P.corto} no respondió (${motivo}); pregunto a ${PROVEEDORES[provs[i + 1]].corto}`);
            break;
          }
        }
      }
      throw fallas[fallas.length - 1].err;
    } catch (e) {
      historial.pop();
      const err = new Error(mensajeError(e));
      Object.assign(err, { prov: e.prov, status: e.status, tipo: e.tipo, fallas: fallas.map((f) => ({ proveedor: f.prov, clave: f.alias, motivo: f.motivo })) });
      throw err;
    }
  }

  /** Redacción directa (sin herramientas ni historial) para los avisos; también usa el respaldo. */
  async function redactar(pedido) {
    const provs = cadena();
    if (!provs.length) throw new Error('SIN_CLAVE');
    const st = estado();
    const sis = 'Eres VIVA IA, asistente de comunicación escolar en Cartago (Valle del Cauca). Redactas avisos breves, claros y responsables, solo con los datos que se te entregan.';
    let ultimo;
    const intentos = provs.flatMap((prov) => ordenarLlaves(st.claves[prov]).map((k) => ({ prov, k })));
    for (let i = 0; i < intentos.length; i++) {
      const { prov, k } = intentos[i], P = PROVEEDORES[prov], clave = k.clave, fijo = st.modelos[prov] || '';
      const rapido = i < intentos.length - 1;
      try {
        if (P.tipo === 'gemini') {
          const { json } = await llamarGemini(clave, await elegirModeloGemini(clave, fijo),
            { systemInstruction: { parts: [{ text: sis }] }, contents: [{ role: 'user', parts: [{ text: pedido }] }], generationConfig: { temperature: 0.5, maxOutputTokens: 1024 } }, { fijo: !!fijo, rapido });
          return (json.candidates?.[0]?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
        }
        const j = await postOpenAI(prov, clave, { model: fijo || await modeloAuto(prov, clave), messages: [{ role: 'system', content: sis }, { role: 'user', content: pedido }], temperature: 0.5, max_tokens: 700 }, rapido ? 12000 : TIEMPO_MAX_MS);
        return j.choices[0].message.content;
      } catch (e) {
        ultimo = e.prov ? e : ErrorIA(prov, 0, e.message);
        const est = estadoPorError(ultimo);
        if (est) marcarLlave(prov, k.id, { estado: est, hasta: est === 'cuota' ? hastaCuota(ultimo) : 0, prueba: Date.now() });
        if (ultimo.tipo === 'sin_red') break;
      }
    }
    throw new Error(mensajeError(ultimo));
  }

  /* ------------------------------------------------------------------
   * PRUEBAS: pregunta corta + llamada de prueba con function calling.
   * Devuelve {ok, proveedor, modelo, ms, herramientas, msHerr, error}.
   * La herramienta de prueba NO se ejecuta: solo se comprueba que el
   * modelo sepa pedirla.
   * ------------------------------------------------------------------ */
  const HERR_PRUEBA = { name: 'marcar_ciudad', description: 'Marca una ciudad en el mapa de prueba.', parameters: { type: 'object', properties: { ciudad: { type: 'string', description: 'Nombre de la ciudad' } }, required: ['ciudad'] } };
  const PIDE_HERR = 'Usa la herramienta marcar_ciudad para marcar la ciudad de Cartago. No respondas con texto.';

  async function probarProveedor(prov, { clave, modelo } = {}) {
    const P = PROVEEDORES[prov];
    const st = estado();
    clave = clave ?? primeraClave(st, prov);
    modelo = modelo ?? st.modelos[prov] ?? '';
    const res = { ok: false, proveedor: prov, nombre: P?.corto || prov, modelo: modelo || '', ms: null, herramientas: null, msHerr: null, error: null, fecha: new Date().toISOString() };
    if (!P) { res.error = { titulo: 'Proveedor desconocido', detalle: '' }; return res; }
    if (!clave) { res.error = explicarError(new Error('SIN_CLAVE')); return res; }
    try {
      const t0 = ahora();
      if (P.tipo === 'gemini') {
        if (!modelo) modeloGemini = null;
        const m = await elegirModeloGemini(clave, modelo);
        const { modelo: usado } = await llamarGemini(clave, m, { contents: [{ role: 'user', parts: [{ text: 'Responde solo: ok' }] }], generationConfig: { maxOutputTokens: 20 } }, { fijo: !!modelo });
        res.modelo = usado;
      } else {
        let m = modelo || await modeloAuto(prov, clave);
        let j;
        try {
          j = await postOpenAI(prov, clave, { model: m, messages: [{ role: 'user', content: 'Responde solo: ok' }], max_tokens: 20 });
        } catch (e) {
          if (modelo || !esErrorDeModelo(e)) throw e;
          m = await modeloAuto(prov, clave, m); // el modelo por defecto ya no existe: se elige otro
          j = await postOpenAI(prov, clave, { model: m, messages: [{ role: 'user', content: 'Responde solo: ok' }], max_tokens: 20 });
        }
        res.modelo = j.model || m;
      }
      res.ms = Math.round(ahora() - t0);
      res.ok = true;
    } catch (e) {
      const err = e.prov ? e : ErrorIA(prov, 0, e.message);
      res.error = explicarError(err);
      res.status = err.status || 0;
      res.estadoClave = estadoPorError(err);
      if (res.estadoClave === 'cuota') res.hasta = hastaCuota(err);
      return res;
    }
    // Prueba de herramientas (function calling).
    try {
      const t1 = ahora();
      if (P.tipo === 'gemini') {
        const { json } = await llamarGemini(clave, res.modelo, { contents: [{ role: 'user', parts: [{ text: PIDE_HERR }] }], tools: herramientasGemini([HERR_PRUEBA]), generationConfig: { maxOutputTokens: 1024 } }, { fijo: true });
        res.herramientas = (json.candidates?.[0]?.content?.parts || []).some((p) => p.functionCall?.name === 'marcar_ciudad');
      } else {
        const j = await postOpenAI(prov, clave, { model: res.modelo, messages: [{ role: 'user', content: PIDE_HERR }], tools: [{ type: 'function', function: HERR_PRUEBA }], tool_choice: 'auto', max_tokens: 1024 });
        res.herramientas = (j.choices?.[0]?.message?.tool_calls || []).some((t) => t.function?.name === 'marcar_ciudad');
      }
      res.msHerr = Math.round(ahora() - t1);
      if (!res.herramientas) res.notaHerr = 'El modelo respondió con texto en vez de pedir la herramienta: VIVA IA podría no mover el mapa.';
    } catch (e) {
      res.herramientas = false;
      res.notaHerr = explicarError(e.prov ? e : ErrorIA(prov, 0, e.message)).titulo;
    }
    return res;
  }

  /** Compatibilidad: probar({proveedor, clave, modelo}) → texto; lanza Error en español si falla. */
  async function probar(c = {}) {
    const r = await probarProveedor(c.proveedor || 'gemini', { clave: c.clave, modelo: c.modelo || '' });
    if (!r.ok) throw new Error(`${r.error.titulo}. ${r.error.detalle}`);
    return `Conectado a ${r.nombre} · modelo ${r.modelo} · ${r.ms} ms · herramientas ${r.herramientas ? 'sí' : 'no'}`;
  }

  /** Prueba en paralelo todos los proveedores con clave (con su primera clave usable). */
  const probarTodos = () => { const s = estado(); return Promise.all(s.orden.filter((p) => tiene(s, p)).map((p) => probarProveedor(p))); };

  /** Prueba UNA clave guardada y anota su estado (✔ / ⏳ / ✖) y la hora. */
  async function probarLlave(prov, id) {
    const k = (estado().claves[prov] || []).find((x) => x.id === id);
    if (!k) return null;
    const r = await probarProveedor(prov, { clave: k.clave });
    marcarLlave(prov, id, { estado: r.ok ? 'ok' : (r.estadoClave || 'error'), hasta: r.hasta || 0, prueba: Date.now(), nota: r.ok ? '' : r.error.titulo });
    r.alias = k.alias;
    return r;
  }
  /** Prueba todas las claves de un proveedor, una tras otra (para no gastar la cuota en ráfaga). */
  async function probarLlaves(prov) {
    const res = [];
    for (const k of [...(estado().claves[prov] || [])]) res.push(await probarLlave(prov, k.id));
    return res;
  }

  /**
   * Agrega una clave: la PRUEBA y la guarda si sirve (o si no se pudo
   * comprobar por cuota, saturación o red). Una clave inválida no se guarda.
   * @returns {Promise<{ok, guardada, alias, modelo, ms, herramientas, error}>}
   */
  async function agregarClave(prov, clave, alias) {
    if (!PROVEEDORES[prov]) return { ok: false, guardada: false, error: { titulo: 'Proveedor desconocido', detalle: `Usa uno de: ${IDS.join(', ')}` } };
    clave = String(clave || '').trim();
    if (!clave) return { ok: false, guardada: false, error: explicarError(new Error('SIN_CLAVE')) };
    const s0 = estado(), lista0 = s0.claves[prov] || [];
    const repetida = lista0.find((k) => k.clave === clave);
    const txt = (e) => (e ? `${e.titulo}. ${e.detalle}` : '');
    if (repetida) { const r = await probarLlave(prov, repetida.id); return { ok: r.ok, guardada: true, repetida: true, alias: repetida.alias, modelo: r.modelo, ms: r.ms, herramientas: r.herramientas, error: r.error, mensaje: txt(r.error) }; }
    const r = await probarProveedor(prov, { clave });
    if (!r.ok && r.estadoClave === 'invalida') return { ok: false, guardada: false, modelo: '', ms: null, error: r.error, mensaje: txt(r.error) };
    const s = estado(), lista1 = s.claves[prov] || [];
    const k = nuevaLlave(clave, String(alias || '').trim().slice(0, 40) || `Clave ${lista1.length + 1}`);
    Object.assign(k, { estado: r.ok ? 'ok' : (r.estadoClave || 'error'), hasta: r.hasta || 0, prueba: Date.now(), nota: r.ok ? '' : r.error.titulo });
    s.claves[prov] = [...lista1, k];
    if (prov === 'gemini') modeloGemini = null;
    guardarEstado(s);
    ui.resultados[prov] = r;
    return { ok: r.ok, guardada: true, alias: k.alias, modelo: r.modelo, ms: r.ms, herramientas: r.herramientas, error: r.error, mensaje: txt(r.error) };
  }

  /** Estado público (sin claves) para el chatbot y otros módulos. */
  function estadoPublico() {
    const s = estado(), p = s.orden.find((x) => tiene(s, x)) || s.orden[0];
    return {
      proveedor: p, nombre: PROVEEDORES[p].corto, modelo: s.modelos[p] || 'automático', conClave: tiene(s, p),
      claves: (s.claves[p] || []).length, clavesTotales: ORDEN_DEF.reduce((n, x) => n + (s.claves[x] || []).length, 0),
      respaldo: s.respaldo === false ? [] : s.orden.filter((x) => x !== p && tiene(s, x)),
    };
  }

  /* ==========================================================================
   *  CENTRO DE CONFIGURACIÓN DE IA (interfaz dentro de #dlgClave)
   *  Pestañas: un proveedor por pestaña + «Respaldo y ajustes».
   *  Estilos en css/ia-config.css (prefijo iac-).
   * ========================================================================== */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const ui = { pestana: null, resultados: {}, modelos: {}, cargando: {}, probandoLlave: {}, montado: false };
  const avisar = (t) => { try { if (typeof App !== 'undefined' && App.toast) App.toast(t); } catch { /* sin toast */ } };

  function htmlResultado(r) {
    if (!r) return '<p class="iac-res-vacio">Aún no se ha probado en esta sesión.</p>';
    if (r.probando) return '<p class="iac-res-vacio"><span class="iac-giro" aria-hidden="true"></span> Probando… (pregunta corta y prueba de herramientas)</p>';
    if (!r.ok) {
      return `<div class="iac-res iac-res-mal"><b class="iac-res-titulo">✖ ${esc(r.error.titulo)}</b><p>${esc(r.error.detalle)}</p></div>`;
    }
    const h = r.herramientas === true ? '✔ funcionan' : r.herramientas === false ? `✖ no funcionan${r.notaHerr ? ` — ${esc(r.notaHerr)}` : ''}` : 'sin probar';
    return `<div class="iac-res iac-res-bien"><b class="iac-res-titulo">✔ Conectado</b>
      <dl class="iac-res-datos"><dt>Modelo</dt><dd><code>${esc(r.modelo)}</code></dd>
      <dt>Latencia</dt><dd>${r.ms} ms</dd>
      <dt>Herramientas del mapa</dt><dd>${h}${r.msHerr ? ` (${r.msHerr} ms)` : ''}</dd></dl></div>`;
  }

  function puntoEstado(p) {
    const st = estado(), r = ui.resultados[p];
    if (!tiene(st, p)) return '<span class="iac-punto iac-punto-sin" title="Sin clave"></span>';
    if (r?.ok) return `<span class="iac-punto iac-punto-ok" title="Probado: conectado"></span>`;
    if (r && !r.probando) return `<span class="iac-punto iac-punto-mal" title="La última prueba falló"></span>`;
    return '<span class="iac-punto iac-punto-clave" title="Clave guardada (sin probar)"></span>';
  }

  function htmlTabs() {
    const st = estado();
    const tabs = IDS.map((p) => {
      const P = PROVEEDORES[p], pos = st.orden.indexOf(p), principal = cadena()[0] === p;
      return `<button type="button" role="tab" class="iac-tab" id="iacTab-${p}" data-pest="${p}" aria-selected="${ui.pestana === p}" aria-controls="iacPanel">
        <span class="iac-tab-ico" aria-hidden="true">${P.icono}</span>
        <span class="iac-tab-txt"><b>${esc(P.corto)}</b><small>${p === 'gemini' ? 'Por defecto' : P.herramientas === 'sí' ? 'Con herramientas' : 'Herramientas según modelo'}${principal ? ' · <em>principal</em>' : tiene(st, p) ? ` · respaldo ${pos + 1}` : ''}${(st.claves[p] || []).length > 1 ? ` · ${st.claves[p].length} claves` : ''}</small></span>
        ${puntoEstado(p)}</button>`;
    }).join('');
    return `${tabs}<button type="button" role="tab" class="iac-tab iac-tab-general" id="iacTab-general" data-pest="general" aria-selected="${ui.pestana === 'general'}" aria-controls="iacPanel">
      <span class="iac-tab-ico" aria-hidden="true">⚙️</span><span class="iac-tab-txt"><b>Respaldo y ajustes</b><small>Orden, pruebas, estilo</small></span></button>`;
  }

  function htmlOpcionesModelo(p) {
    const st = estado(), actual = st.modelos[p] || '', lista = ui.modelos[p] || [];
    const enLista = !actual || lista.some((m) => m.id === actual);
    const ops = [`<option value="">Automático (recomendado)</option>`];
    if (!enLista) ops.push(`<option value="${esc(actual)}" selected>${esc(actual)} (guardado)</option>`);
    lista.forEach((m) => ops.push(`<option value="${esc(m.id)}"${m.id === actual ? ' selected' : ''}>${esc(m.id)}${m.herramientas === true ? '  · 🛠️' : m.herramientas === false ? '  · sin herramientas' : ''}</option>`));
    ops.push('<option value="__otro__">✏️ Escribir otro modelo…</option>');
    return ops.join('');
  }

  const horaCO = (ms) => new Date(ms).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  function estadoLlave(k) {
    if (k.estado === 'ok') return ['ok', '✔ funciona'];
    if (k.estado === 'cuota') return k.hasta > Date.now() ? ['cuota', `⏳ cuota agotada hasta ~${horaCO(k.hasta)}`] : ['cuota', '⏳ cuota: ya puede reintentarse'];
    if (k.estado === 'invalida') return ['mal', '✖ inválida'];
    if (k.estado === 'error') return ['medio', `⚠ ${k.nota || 'falló la prueba'}`];
    return ['sin', 'sin probar'];
  }
  function htmlLlaves(p) {
    const l = estado().claves[p] || [];
    if (!l.length) return '<p class="iac-res-vacio">Aún no hay claves para este proveedor. Pulsa «Obtener clave gratis», cópiala y pégala abajo.</p>';
    return `<ul class="iac-llaves">${l.map((k) => {
      const [cls, txt] = ui.probandoLlave[k.id] ? ['sin', '<span class="iac-giro" aria-hidden="true"></span> probando…'] : estadoLlave(k);
      return `<li class="iac-llave">
        <span class="iac-llave-nombre"><b>${esc(k.alias)}</b><code aria-label="termina en ${esc(k.clave.slice(-4))}">••••${esc(k.clave.slice(-4))}</code></span>
        <span class="iac-llave-estado iac-est-${cls}">${cls === 'sin' && ui.probandoLlave[k.id] ? txt : esc(txt)}<small>${k.prueba ? `última prueba ${horaCO(k.prueba)}` : ''}</small></span>
        <button type="button" class="iac-btn iac-btn-icono" data-probarllave="${k.id}" aria-label="Probar ${esc(k.alias)}" title="Probar esta clave">🧪</button>
        <button type="button" class="iac-btn iac-btn-icono iac-btn-peligro" data-borrarllave="${k.id}" aria-label="Borrar ${esc(k.alias)}" title="Borrar esta clave">🗑</button>
      </li>`;
    }).join('')}</ul>`;
  }

  function htmlProveedor(p) {
    const P = PROVEEDORES[p], st = estado(), n = (st.claves[p] || []).length;
    const lista = ui.modelos[p];
    return `<header class="iac-prov-cab">
        <span class="iac-prov-ico" aria-hidden="true">${P.icono}</span>
        <div><h3 id="iacProvTitulo">${esc(P.nombre)}</h3>
          <p class="iac-chips"><span class="iac-chip iac-chip-ok">Gratis</span><span class="iac-chip iac-chip-ok">CORS ✔ (navegador)</span>
          <span class="iac-chip ${P.herramientas === 'sí' ? 'iac-chip-ok' : 'iac-chip-medio'}">Herramientas del mapa: ${esc(P.herramientas)}</span>${p === 'gemini' ? '<span class="iac-chip iac-chip-def">Por defecto</span>' : ''}</p></div>
        <a class="iac-btn iac-btn-enlace" href="${P.consola}" target="_blank" rel="noopener noreferrer">🔑 Obtener clave gratis ↗</a>
      </header>
      <ol class="iac-pasos">${P.pasos.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      <p class="iac-limites"><b>Límites gratuitos:</b> ${esc(P.limites)}</p>

      <div class="iac-campo">
        <p class="iac-campo-titulo"><b>Claves de ${esc(P.corto)}</b> <span class="iac-chip iac-chip-def">${n} ${n === 1 ? 'clave' : 'claves'}</span></p>
        <div id="iacLlaves">${htmlLlaves(p)}</div>
        ${n > 1 ? '<p class="iac-nota">Rotación automática: si una clave agota su cuota (429) o es inválida, VIVA IA usa la siguiente de la lista antes de pasar a otro proveedor.</p>' : ''}
        <label for="iacClave" class="iac-sub-etiqueta">${n ? 'Agregar otra clave' : 'Pega tu clave'}</label>
        <div class="iac-fila">
          <input id="iacClave" class="iac-input" type="password" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="${esc(P.placeholder)}" aria-describedby="iacPriv">
          <button type="button" class="iac-btn iac-btn-icono" id="iacVer" aria-pressed="false" aria-label="Mostrar clave" title="Mostrar u ocultar">👁</button>
        </div>
        <div class="iac-fila">
          <input id="iacAlias" class="iac-input" type="text" maxlength="40" autocomplete="off" placeholder="Alias opcional (p. ej. Cuenta del colegio)" aria-label="Alias de la clave (opcional)">
          <button type="button" class="iac-btn iac-btn-primario" id="iacGuardar">➕ Agregar y probar</button>
        </div>
        <div class="iac-fila iac-fila-acciones">
          <button type="button" class="iac-btn" id="iacProbarLlaves" ${n ? '' : 'disabled'}>🧪 Probar todas las claves</button>
        </div>
        <p class="iac-nota" id="iacAgregarNota" aria-live="polite"></p>
        <p class="iac-nota" id="iacPriv">🔒 La clave se guarda <b>solo en este navegador</b> (localStorage) y viaja directo a ${esc(P.corto)}. No se sube al repositorio, ni a un servidor propio, ni se escribe en la consola o en direcciones web. En un computador compartido, bórrala al terminar.</p>
      </div>

      <div class="iac-campo">
        <label for="iacModelo">Modelo</label>
        <div class="iac-fila">
          <select id="iacModelo" class="iac-input">${htmlOpcionesModelo(p)}</select>
          <button type="button" class="iac-btn" id="iacCargar" ${ui.cargando[p] ? 'disabled' : ''}>${ui.cargando[p] ? '⏳ Cargando…' : '📋 Cargar modelos'}</button>
        </div>
        <div class="iac-fila" id="iacOtroFila" hidden>
          <input id="iacOtro" class="iac-input" type="text" spellcheck="false" autocapitalize="off" placeholder="id exacto del modelo, p. ej. ${p === 'openrouter' ? 'nombre/modelo:free' : 'nombre-del-modelo'}">
          <button type="button" class="iac-btn" id="iacOtroOk">Usar</button>
        </div>
        <p class="iac-nota" id="iacModNota">${lista ? `${lista.length} modelos de chat disponibles para esta clave${p === 'openrouter' ? ' (solo «:free»)' : ''}. 🛠️ = admite herramientas.` : 'Automático elige un modelo que responda y admita herramientas. «Cargar modelos» muestra los que ofrece tu clave.'}</p>
      </div>

      <div class="iac-campo">
        <div class="iac-fila iac-fila-acciones">
          <button type="button" class="iac-btn iac-btn-primario" id="iacProbar">🧪 Probar conexión</button>
        </div>
        <div id="iacResultado" class="iac-resultado" aria-live="polite">${htmlResultado(ui.resultados[p])}</div>
      </div>`;
  }

  function htmlGeneral() {
    const st = estado(), aj = ajustes(), cad = cadena();
    const filas = st.orden.map((p, i) => {
      const P = PROVEEDORES[p], con = tiene(st, p);
      return `<li class="iac-orden-item${con ? '' : ' iac-orden-sin'}">
        <span class="iac-orden-num">${i + 1}</span><span class="iac-tab-ico" aria-hidden="true">${P.icono}</span>
        <span class="iac-orden-nombre"><b>${esc(P.corto)}</b><small>${con ? `${cad[0] === p ? 'principal' : 'con clave'} · ${(st.claves[p] || []).length} ${(st.claves[p] || []).length === 1 ? 'clave' : 'claves'}` : 'sin clave (se salta)'}</small></span>
        <button type="button" class="iac-btn iac-btn-icono" data-mover="${p}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${esc(P.corto)}">▲</button>
        <button type="button" class="iac-btn iac-btn-icono" data-mover="${p}" data-dir="1" ${i === st.orden.length - 1 ? 'disabled' : ''} aria-label="Bajar ${esc(P.corto)}">▼</button>
      </li>`;
    }).join('');
    const todos = st.orden.filter((p) => tiene(st, p));
    const tabla = todos.length
      ? `<table class="iac-tabla"><thead><tr><th>Proveedor</th><th>Estado</th><th>Modelo</th><th>ms</th><th>Herram.</th></tr></thead><tbody>${todos.map((p) => {
        const r = ui.resultados[p];
        if (!r) return `<tr><td>${esc(PROVEEDORES[p].corto)}</td><td colspan="4">sin probar</td></tr>`;
        if (r.probando) return `<tr><td>${esc(PROVEEDORES[p].corto)}</td><td colspan="4">probando…</td></tr>`;
        return `<tr><td>${esc(PROVEEDORES[p].corto)}</td><td>${r.ok ? '✔' : `✖ ${esc(r.error.titulo)}`}</td><td><code>${esc(r.modelo || '—')}</code></td><td>${r.ms ?? '—'}</td><td>${r.herramientas === true ? '✔' : r.herramientas === false ? '✖' : '—'}</td></tr>`;
      }).join('')}</tbody></table>`
      : '<p class="iac-res-vacio">Guarda al menos una clave para poder probar.</p>';
    return `<h3>Orden de respaldo</h3>
      <p class="iac-nota">Si el primero falla (límite gratuito 429, saturación 5xx, tiempo agotado o clave inválida) <b>antes</b> de mover el mapa, la pregunta pasa al siguiente con clave. La respuesta indica qué proveedor y modelo respondió.</p>
      <ol class="iac-orden">${filas}</ol>
      <label class="iac-interruptor"><input type="checkbox" id="iacRespaldo" ${st.respaldo !== false ? 'checked' : ''}> <span>Usar respaldo automático</span></label>

      <h3>Probar todos</h3>
      <div class="iac-fila iac-fila-acciones"><button type="button" class="iac-btn iac-btn-primario" id="iacProbarTodos" ${todos.length ? '' : 'disabled'}>🧪 Probar todos los proveedores con clave</button></div>
      <div class="iac-tabla-cont" aria-live="polite">${tabla}</div>

      <h3>Ajustes de respuesta</h3>
      <div class="iac-ajustes">
        <div class="iac-campo"><label for="iacTemp">Creatividad (temperatura): <output id="iacTempOut">${aj.temperatura.toFixed(1)}</output></label>
          <input type="range" id="iacTemp" min="0" max="1" step="0.1" value="${aj.temperatura}" class="iac-rango">
          <p class="iac-nota">0 = respuestas más precisas y repetibles; 1 = más variadas. Recomendado 0,4.</p></div>
        <div class="iac-campo"><label for="iacMax">Longitud máxima</label>
          <select id="iacMax" class="iac-input">${[[512, 'Corta (512 tokens)'], [1024, 'Media (1024)'], [2048, 'Normal (2048, recomendado)'], [4096, 'Larga (4096)']].map(([v, t]) => `<option value="${v}"${aj.maxTokens === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
        <fieldset class="iac-campo iac-estilos"><legend>Estilo de respuesta</legend>
          ${[['normal', 'Normal', 'según el modo activo'], ['sencillo', 'Sencillo', 'para niños'], ['tecnico', 'Técnico', 'unidades y supuestos']].map(([v, t, d]) => `<label class="iac-opcion"><input type="radio" name="iacEstilo" value="${v}"${aj.estilo === v ? ' checked' : ''}><span><b>${t}</b><small>${d}</small></span></label>`).join('')}
        </fieldset>
      </div>
      <p class="iac-nota">GitHub Models no aparece porque su API no permite llamadas desde el navegador (CORS, verificado el 19-dic-2026).</p>`;
  }

  function pintar() {
    const raiz = document.getElementById('iacRaiz');
    if (!raiz) return;
    if (!ui.pestana) ui.pestana = cadena()[0] || 'gemini';
    raiz.querySelector('#iacTabs').innerHTML = htmlTabs();
    const panel = raiz.querySelector('#iacPanel');
    panel.setAttribute('aria-labelledby', `iacTab-${ui.pestana}`);
    panel.innerHTML = ui.pestana === 'general' ? htmlGeneral() : htmlProveedor(ui.pestana);
    const lista = cadena();
    raiz.querySelector('#iacResumen').textContent = lista.length
      ? `Responde ${PROVEEDORES[lista[0]].corto}${lista.length > 1 ? `; respaldo: ${lista.slice(1).map((p) => PROVEEDORES[p].corto).join(' → ')}` : ''}.`
      : 'Sin claves: pega una clave gratuita (Google AI Studio es la opción por defecto).';
  }

  function montar() {
    const dlg = document.getElementById('dlgClave');
    if (!dlg || ui.montado) return;
    let raiz = document.getElementById('iacRaiz');
    if (!raiz) { raiz = document.createElement('div'); raiz.id = 'iacRaiz'; dlg.prepend(raiz); }
    raiz.className = 'iac';
    dlg.classList.add('iac-dlg');
    dlg.setAttribute('aria-labelledby', 'iacTitulo');
    raiz.innerHTML = `<header class="iac-cab">
        <div><h2 id="iacTitulo">🤖 Centro de configuración de VIVA IA</h2>
        <p class="iac-sub" id="iacResumen"></p></div>
        <button type="button" class="iac-btn iac-btn-icono iac-cerrar" id="iacCerrar" aria-label="Cerrar">✕</button>
      </header>
      <div class="iac-cuerpo">
        <nav class="iac-tabs" id="iacTabs" role="tablist" aria-label="Proveedores de IA" aria-orientation="vertical"></nav>
        <section class="iac-panel" id="iacPanel" role="tabpanel" tabindex="-1"></section>
      </div>`;
    ui.montado = true;

    raiz.addEventListener('click', async (ev) => {
      const t = ev.target.closest('button, a');
      if (!t || !raiz.contains(t)) return;
      if (t.id === 'iacCerrar') { dlg.close(); return; }
      if (t.dataset.pest) { ui.pestana = t.dataset.pest; pintar(); raiz.querySelector(`#iacTab-${ui.pestana}`)?.focus(); return; }
      const p = ui.pestana;
      if (t.id === 'iacVer') {
        const inp = raiz.querySelector('#iacClave'), ver = inp.type === 'password';
        inp.type = ver ? 'text' : 'password';
        t.setAttribute('aria-pressed', String(ver)); t.setAttribute('aria-label', ver ? 'Ocultar clave' : 'Mostrar clave'); t.textContent = ver ? '🙈' : '👁';
        return;
      }
      if (t.id === 'iacGuardar') {
        const inp = raiz.querySelector('#iacClave'), v = inp.value.trim();
        if (!v) { avisar('Pega una clave antes de agregarla.'); inp.focus(); return; }
        t.disabled = true; t.textContent = '⏳ Probando…';
        ui.resultados[p] = { probando: true }; raiz.querySelector('#iacResultado').innerHTML = htmlResultado(ui.resultados[p]);
        const r = await agregarClave(p, v, raiz.querySelector('#iacAlias').value);
        if (!r.guardada || ui.resultados[p]?.probando) ui.resultados[p] = r.ok ? { ok: true, modelo: r.modelo, ms: r.ms, herramientas: r.herramientas } : { ok: false, error: r.error };
        if (ui.pestana !== p) return;
        pintar();
        const nota = raiz.querySelector('#iacAgregarNota');
        if (r.guardada) { avisar(`${r.alias} de ${PROVEEDORES[p].corto} ${r.ok ? 'funciona y quedó guardada' : 'quedó guardada (no se pudo comprobar del todo)'}.`); nota.textContent = r.repetida ? `Esa clave ya estaba guardada como «${r.alias}»: la volví a probar.` : `✔ ${r.alias} guardada solo en este navegador.`; }
        else { raiz.querySelector('#iacClave').value = v; nota.textContent = `✖ No la guardé: ${r.error.titulo}. ${r.error.detalle}`; }
        return;
      }
      if (t.dataset.borrarllave) {
        const st = estado(), k = (st.claves[p] || []).find((x) => x.id === t.dataset.borrarllave);
        if (!k || !confirm(`¿Borrar «${k.alias}» (••••${k.clave.slice(-4)}) de ${PROVEEDORES[p].corto} en este navegador?`)) return;
        st.claves[p] = st.claves[p].filter((x) => x.id !== k.id);
        if (!st.claves[p].length) { delete ui.resultados[p]; delete ui.modelos[p]; delete modelosAuto[p]; }
        if (p === 'gemini') modeloGemini = null;
        guardarEstado(st);
        avisar(`${k.alias} de ${PROVEEDORES[p].corto} borrada.`); pintar(); return;
      }
      if (t.dataset.probarllave) {
        const id = t.dataset.probarllave;
        ui.probandoLlave[id] = true; raiz.querySelector('#iacLlaves').innerHTML = htmlLlaves(p);
        ui.resultados[p] = await probarLlave(p, id);
        delete ui.probandoLlave[id];
        if (ui.pestana === p) pintar();
        return;
      }
      if (t.id === 'iacProbarLlaves') {
        const ids = (estado().claves[p] || []).map((k) => k.id);
        ids.forEach((id) => { ui.probandoLlave[id] = true; });
        t.disabled = true; raiz.querySelector('#iacLlaves').innerHTML = htmlLlaves(p);
        for (const id of ids) {
          const r = await probarLlave(p, id);
          delete ui.probandoLlave[id];
          if (r) ui.resultados[p] = r;
          if (ui.pestana === p) raiz.querySelector('#iacLlaves').innerHTML = htmlLlaves(p);
        }
        if (ui.pestana === p) pintar();
        return;
      }
      if (t.id === 'iacCargar') {
        const clave = raiz.querySelector('#iacClave').value.trim() || primeraClave(estado(), p);
        ui.cargando[p] = true; pintar();
        try { ui.modelos[p] = await listarModelos(p, clave); } catch (e) {
          ui.cargando[p] = false; pintar();
          raiz.querySelector('#iacModNota').textContent = `✖ No pude cargar los modelos: ${explicarError(e.prov ? e : ErrorIA(p, 0, e.message)).titulo}. ${e.message === 'SIN_CLAVE' ? '' : explicarError(e).detalle}`;
          return;
        }
        ui.cargando[p] = false; pintar(); return;
      }
      if (t.id === 'iacOtroOk') {
        const v = raiz.querySelector('#iacOtro').value.trim();
        if (!v) return;
        const st = estado(); st.modelos[p] = v; guardarEstado(st); pintar(); avisar(`Modelo de ${PROVEEDORES[p].corto}: ${v}`); return;
      }
      if (t.id === 'iacProbar') {
        const clave = raiz.querySelector('#iacClave').value.trim();
        const sel = raiz.querySelector('#iacModelo').value;
        ui.resultados[p] = { probando: true }; pintar();
        ui.resultados[p] = await probarProveedor(p, { clave: clave || undefined, modelo: sel === '__otro__' ? undefined : sel });
        if (ui.pestana === p) pintar(); else raiz.querySelector('#iacTabs').innerHTML = htmlTabs();
        return;
      }
      if (t.id === 'iacProbarTodos') {
        const st = estado();
        st.orden.filter((x) => tiene(st, x)).forEach((x) => { ui.resultados[x] = { probando: true }; });
        pintar();
        await Promise.all(st.orden.filter((x) => tiene(st, x)).map(async (x) => { ui.resultados[x] = await probarProveedor(x); if (ui.pestana === 'general') pintar(); }));
        pintar(); return;
      }
      if (t.dataset.mover) {
        const st = estado(), i = st.orden.indexOf(t.dataset.mover), j = i + Number(t.dataset.dir);
        if (j < 0 || j >= st.orden.length) return;
        [st.orden[i], st.orden[j]] = [st.orden[j], st.orden[i]];
        guardarEstado(st); pintar();
        raiz.querySelector(`[data-mover="${t.dataset.mover}"][data-dir="${t.dataset.dir}"]:not([disabled])`)?.focus();
      }
    });

    raiz.addEventListener('change', (ev) => {
      const t = ev.target, p = ui.pestana;
      if (t.id === 'iacModelo') {
        if (t.value === '__otro__') { raiz.querySelector('#iacOtroFila').hidden = false; raiz.querySelector('#iacOtro').focus(); return; }
        const st = estado();
        if (t.value) st.modelos[p] = t.value; else delete st.modelos[p];
        if (p === 'gemini') modeloGemini = null;
        guardarEstado(st); delete ui.resultados[p];
        avisar(`Modelo de ${PROVEEDORES[p].corto}: ${t.value || 'automático'}`);
        raiz.querySelector('#iacTabs').innerHTML = htmlTabs();
        raiz.querySelector('#iacResultado').innerHTML = htmlResultado(null);
        return;
      }
      if (t.id === 'iacRespaldo') { const st = estado(); st.respaldo = t.checked; guardarEstado(st); pintar(); return; }
      if (t.id === 'iacMax') { const st = estado(); st.ajustes.maxTokens = Number(t.value); guardarEstado(st); return; }
      if (t.name === 'iacEstilo') { const st = estado(); st.ajustes.estilo = t.value; guardarEstado(st); avisar(`Estilo de VIVA IA: ${t.value}`); return; }
      if (t.id === 'iacTemp') { const st = estado(); st.ajustes.temperatura = Number(t.value); guardarEstado(st); }
    });
    raiz.addEventListener('input', (ev) => { if (ev.target.id === 'iacTemp') raiz.querySelector('#iacTempOut').textContent = Number(ev.target.value).toFixed(1); });
    raiz.addEventListener('keydown', (ev) => {
      // Flechas entre pestañas (patrón ARIA de pestañas).
      const tab = ev.target.closest?.('.iac-tab');
      if (tab && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) {
        ev.preventDefault();
        const tabs = [...raiz.querySelectorAll('.iac-tab')], i = tabs.indexOf(tab);
        const j = ev.key === 'Home' ? 0 : ev.key === 'End' ? tabs.length - 1 : (i + (/Down|Right/.test(ev.key) ? 1 : -1) + tabs.length) % tabs.length;
        ui.pestana = tabs[j].dataset.pest; pintar(); raiz.querySelector(`#iacTab-${ui.pestana}`)?.focus();
      }
      if (ev.key === 'Enter' && (ev.target.id === 'iacClave' || ev.target.id === 'iacAlias')) { ev.preventDefault(); raiz.querySelector('#iacGuardar')?.click(); }
      if (ev.key === 'Enter' && ev.target.id === 'iacOtro') { ev.preventDefault(); raiz.querySelector('#iacOtroOk')?.click(); }
    });

    // Se repinta cada vez que el diálogo se abre (app.js también llama dlgClave.showModal()).
    new MutationObserver(() => { if (dlg.open) pintar(); }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
    // El botón ⚙️ IA abre este centro (antes que el manejador antiguo de app.js).
    window.addEventListener('click', (ev) => {
      if (ev.target.closest?.('#btnClave')) { ev.preventDefault(); ev.stopPropagation(); abrirConfiguracion(); }
    }, true);
  }

  /**
   * Abre el Centro de configuración.
   * @param {string|{proveedor?:string, pestana?:string, agregar?:boolean}} [opciones]
   *   'groq' | 'general' | {proveedor:'gemini', agregar:true} (enfoca el campo para pegar la clave).
   */
  function abrirConfiguracion(opciones) {
    montar();
    const dlg = document.getElementById('dlgClave');
    if (!dlg) return;
    const o = typeof opciones === 'string' ? { pestana: opciones } : (opciones || {});
    const pest = o.proveedor || o.pestana;
    if (pest && (PROVEEDORES[pest] || pest === 'general')) ui.pestana = pest;
    if (!dlg.open) dlg.showModal(); else pintar();
    if (o.agregar || !lista()) setTimeout(() => document.getElementById('iacClave')?.focus(), 60);
  }

  try { estado(); } catch { /* localStorage no disponible */ } // migra v1 → v2 al cargar
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();

  /** Datos públicos de los proveedores (sin claves). */
  const proveedores = () => IDS.map((id) => {
    const P = PROVEEDORES[id], st = estado();
    return { id, nombre: P.nombre, corto: P.corto, consola: P.consola, herramientas: P.herramientas, conClave: tiene(st, id), claves: (st.claves[id] || []).map((k) => ({ alias: k.alias, final: k.clave.slice(-4), estado: k.estado, hasta: k.hasta, prueba: k.prueba })), modelo: st.modelos[id] || '', posicion: st.orden.indexOf(id) + 1 };
  });

  return {
    config, guardarConfig, lista, preguntar, probar, redactar,
    reiniciarModelo: () => { modeloGemini = null; modelosAnunciados = []; Object.keys(modelosAuto).forEach((k) => delete modelosAuto[k]); },
    abrirConfiguracion, agregarClave, estado: estadoPublico, probarProveedor, probarTodos, probarLlaves, listarModelos, proveedores, explicarError, ajustes,
  };
})();
