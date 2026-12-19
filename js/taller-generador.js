/**
 * ============================================================================
 *  MÓDULO: Talleres — generador de talleres imprimibles para el docente
 * ============================================================================
 *  QUÉ HACE   Arma un taller completo y bonito, listo para imprimir o guardar en
 *             PDF: encabezado institucional (institución, docente, grado, fecha y
 *             nombre del estudiante en blanco), objetivo de aprendizaje,
 *             competencias ICFES de Ciencias Naturales (uso comprensivo del
 *             conocimiento científico, explicación de fenómenos e indagación),
 *             saberes previos, lectura corta sobre Cartago, actividades variadas
 *             (preguntas abiertas, selección con justificación del banco de 200
 *             preguntas, cálculo con los modelos de la app, análisis de gráfica,
 *             experimento casero seguro y trabajo con el mapa), autoevaluación y
 *             rúbrica de 4 niveles con la escala institucional (Superior 4,6-5,0 ·
 *             Alto 4,0-4,5 · Básico 3,0-3,9 · Bajo 1,0-2,9).
 *  CÓMO SE USA  Docente → 🧰 Taller de materiales → «📝 Crear taller». Se elige
 *             tema, grado (6.º a 11.º), duración, profundidad de Webb (DOK 1 a 4),
 *             número de actividades, si incluye datos reales de Cartago y si se
 *             imprime la clave del docente en página aparte. También se le puede
 *             pedir a VIVA: «hazme un taller de sismos para noveno».
 *  TEMAS      Sismos, placas tectónicas, tiempo y clima, El Niño y el ONI, agua y
 *             ríos, gestión del riesgo, territorio de Cartago, vientos, lluvias,
 *             deslizamientos, inundaciones y vendavales.
 *  CÁLCULOS   Valores ilustrativos de los modelos de la app: distancia con S − P
 *             (d = Δt · 8,4 km/s, Vp = 6,0 y Vs = 3,5 km/s), factor de seguridad
 *             del talud infinito (js/riesgos.js), Manning en el cauce del río,
 *             presión del viento q = ½ρv² con ρ = 1,1 kg/m³ y promedio del ONI.
 *  CON IA     Si hay clave de IA, «✨ Enriquecer con IA» pide una lectura nueva y
 *             tres preguntas abiertas en JSON; se valida y, si falla, se conserva
 *             el taller sin IA. Nunca se envían datos de estudiantes.
 *  EXPORTAR   Imprimir / PDF, copiar como texto, descargar .html autónomo y .doc.
 *  API        Talleres.abrir(config?) · Talleres.generar(config) → taller (datos)
 *             Talleres.html(taller) · Talleres.texto(taller) · Talleres.TEMAS
 * ============================================================================
 */
const Talleres = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (x, d = 1) => Number(x).toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
  const LETRAS = ['A', 'B', 'C', 'D'];
  const GRADOS = [6, 7, 8, 9, 10, 11];
  const NOMBRE_GRADO = { 6: 'Sexto', 7: 'Séptimo', 8: 'Octavo', 9: 'Noveno', 10: 'Décimo', 11: 'Undécimo' };
  const LS = 'cv360.talleres';

  /* -------------------- Modelos (mismos valores que la app) -------------------- */
  const rad = (g) => (g * Math.PI) / 180;
  const M = {
    /** Distancia al hipocentro con S − P (km); Vp = 6,0 km/s, Vs = 3,5 km/s → factor 8,4 km/s. */
    distSP: (dt, vp = 6, vs = 3.5) => dt * (vp * vs) / (vp - vs),
    /** Talud infinito (js/riesgos.js): c' = 8 kPa, γ = 19 kN/m³, γw = 9,81, z = 3 m, φ' = 30°. */
    fs: (beta, m, c = 8, phi = 30, gamma = 19, gw = 9.81, z = 3) =>
      (c + (gamma - m * gw) * z * Math.cos(rad(beta)) ** 2 * Math.tan(rad(phi))) / (gamma * z * Math.sin(rad(beta)) * Math.cos(rad(beta))),
    /** Manning en el cauce trapecial de la app: fondo 70 m, taludes 2:1, n = 0,035, S = 0,0005. */
    manning: (h, n = 0.035, S = 0.0005) => { const A = (70 + 2 * h) * h, P = 70 + 2 * h * Math.sqrt(5); return { A, P, R: A / P, Q: (1 / n) * A * Math.pow(A / P, 2 / 3) * Math.sqrt(S) }; },
    /** Presión dinámica del viento (Pa); v en km/h, ρ = 1,1 kg/m³ (Cartago, ~917 m). */
    q: (vkmh, rho = 1.1) => 0.5 * rho * (vkmh / 3.6) ** 2,
    /** Densidad del aire ρ = p/(Rd·T) con p = 90 800 Pa (Cartago) y T en °C. */
    rho: (tC, p = 90800) => p / (287 * (tC + 273.15)),
  };

  /* -------------------- Datos reales (solo si ya están cargados) -------------------- */
  function datosReales() {
    const out = {};
    try {
      if (typeof Datos === 'undefined' || !Datos.estado) return out;
      const E = Datos.estado;
      if (E.oni?.serie?.length) {
        const s = E.oni.serie, u = s[s.length - 1];
        out.oni = { valor: u.oni, temporada: u.temporada, anio: u.anio, fase: Datos.clasificarOni(u.oni).fase, ultimos: s.slice(-12) };
      }
      const fs = E.sismos?.features;
      if (fs?.length) {
        const f = [...fs].sort((a, b) => b.properties.tiempo - a.properties.tiempo)[0].properties;
        out.sismo = { mag: f.mag, lugar: f.lugar || 'sin nombre', dist: f.dist_km, prof: f.prof_km, fecha: new Date(f.tiempo).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' }), total: fs.length };
      }
      const c = E.clima?.Cartago?.current;
      if (c) out.clima = { t: c.temperature_2m, h: c.relative_humidity_2m, v: c.wind_speed_10m };
    } catch (e) { console.warn('Talleres · datos', e); }
    return out;
  }

  /* -------------------- Banco de preguntas -------------------- */
  /** LaTeX sencillo del banco → texto legible (el taller no depende de KaTeX). */
  function latexTexto(s) {
    return String(s || '').replace(/\\\(([\s\S]*?)\\\)/g, (_, m) => m
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)')
      .replace(/\\(mathrm|text|mathbf)\{([^{}]*)\}/g, '$2')
      .replace(/\{,\}/g, ',').replace(/\\,|\\;|\\ /g, ' ')
      .replace(/\\times/g, '×').replace(/\\cdot/g, '·').replace(/\\Delta/g, 'Δ').replace(/\\rho/g, 'ρ').replace(/\\approx/g, '≈')
      .replace(/\\(alpha|beta|gamma|varphi|phi)/g, (x, g) => ({ alpha: 'α', beta: 'β', gamma: 'γ', varphi: 'φ', phi: 'φ' }[g]))
      .replace(/\^\{?2\}?/g, '²').replace(/\^\{?3\}?/g, '³').replace(/_\{?([A-Za-z0-9]+)\}?/g, '$1')
      .replace(/[{}]/g, '').replace(/\\/g, '').replace(/\s+/g, ' ').trim());
  }
  const banco = () => (typeof BancoPreguntas !== 'undefined' ? BancoPreguntas.PREGUNTAS : []);

  function azar(semilla) {
    let a = semilla >>> 0 || 1;
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const barajar = (arr, rnd) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /* -------------------- Actividades por tipo de cálculo -------------------- */
  const CALC = {
    sp: (rnd) => {
      const dt = [4, 5, 7, 9, 12][Math.floor(rnd() * 5)];
      const d = M.distSP(dt);
      return {
        titulo: '¿A qué distancia ocurrió el sismo? (S − P)',
        enunciado: `Un sismógrafo en Cartago registra la onda S <b>${dt} s</b> después de la onda P. En el modelo escolar de la app, Vp = 6,0 km/s y Vs = 3,5 km/s, de modo que d = Δt · (Vp·Vs)/(Vp − Vs) = Δt · 8,4 km/s.`,
        pasos: ['Comprueba que (6,0 · 3,5)/(6,0 − 3,5) = 8,4 km/s.', `Calcula la distancia d para Δt = ${dt} s.`, 'Si el retraso fuera el doble, ¿qué pasaría con la distancia? Explica por qué.'],
        clave: `8,4 km/s · ${dt} s = ${num(d, 1)} km. Con el doble de retraso la distancia se duplica (relación lineal).`,
        verificar: { tipo: 'sp', dt, d },
      };
    },
    talud: () => {
      const a = M.fs(30, 0), b = M.fs(30, 1);
      return {
        titulo: 'Factor de seguridad de una ladera (talud infinito)',
        enunciado: 'Una ladera de pendiente β = 30° tiene una capa de suelo de z = 3 m, cohesión c′ = 8 kPa, peso unitario γ = 19 kN/m³ y ángulo de fricción φ′ = 30°. La fórmula de la app (Riesgos → Deslizamientos) es FS = [c′ + (γ − m·γw)·z·cos²β·tanφ′] / (γ·z·sinβ·cosβ), con γw = 9,81 kN/m³ y m la fracción del suelo saturada de agua.',
        pasos: ['Calcula FS con el suelo seco (m = 0).', 'Calcula FS con el suelo saturado (m = 1).', '¿Qué significa que FS sea menor que 1? ¿Por qué las lluvias largas aumentan el riesgo?'],
        clave: `m = 0: FS ≈ ${num(a, 2)} (estable). m = 1: FS ≈ ${num(b, 2)} (menor que 1: lo que empuja supera lo que sostiene; la ladera puede fallar). Valores ilustrativos.`,
        verificar: { tipo: 'fs', m0: a, m1: b },
      };
    },
    manning: (rnd) => {
      const h = [1.5, 2, 3, 4][Math.floor(rnd() * 4)];
      const r = M.manning(h), r6 = M.manning(6);
      return {
        titulo: 'Caudal del río con la ecuación de Manning',
        enunciado: `Modelo de la app (Riesgos → Inundaciones): cauce trapecial de 70 m de fondo y taludes 2:1, rugosidad n = 0,035 y pendiente S = 0,0005. Dentro del cauce, A = (70 + 2h)·h, P = 70 + 2h·√5, R = A/P y Q = (1/n)·A·R^(2/3)·S^(1/2).`,
        pasos: [`Calcula A, P y R para una profundidad h = ${num(h, 1)} m.`, 'Calcula el caudal Q en m³/s.', 'A banca llena (h = 6 m) el caudal es mucho mayor. ¿Por qué un aumento pequeño de nivel puede significar mucho más caudal?'],
        clave: `h = ${num(h, 1)} m: A = ${num(r.A, 1)} m², P = ${num(r.P, 1)} m, R = ${num(r.R, 2)} m, Q ≈ ${num(r.Q, 0)} m³/s. A banca llena (h = 6 m): Q ≈ ${num(r6.Q, 0)} m³/s. Modelo simplificado e ilustrativo.`,
        verificar: { tipo: 'manning', h, A: r.A, P: r.P, R: r.R, Q: r.Q, Q6: r6.Q },
      };
    },
    viento: (rnd) => {
      const v = [60, 72, 90, 108][Math.floor(rnd() * 4)];
      const q1 = M.q(v), q2 = M.q(v / 2), F = q1 * 30;
      return {
        titulo: '¿Con cuánta fuerza empuja un vendaval?',
        enunciado: `La presión dinámica del viento es q = ½·ρ·v², con ρ = 1,1 kg/m³ (aire de Cartago, ~917 m s. n. m.) y v en m/s (km/h ÷ 3,6). Una ráfaga sopla a <b>${v} km/h</b> sobre un techo de 30 m² (coeficiente 1, ilustrativo).`,
        pasos: [`Convierte ${v} km/h a m/s.`, 'Calcula q en pascales (Pa).', 'Calcula la fuerza F ≈ q · A sobre el techo.', `Repite con la mitad de la velocidad (${v / 2} km/h). ¿Cuántas veces menor es la presión?`],
        clave: `v = ${num(v / 3.6, 1)} m/s; q ≈ ${num(q1, 0)} Pa; F ≈ ${num(F, 0)} N (≈ ${num(F / 1000, 1)} kN). A ${v / 2} km/h: q ≈ ${num(q2, 0)} Pa, cuatro veces menor (q depende de v²).`,
        verificar: { tipo: 'viento', v, q: q1, F, q2 },
      };
    },
    oni: (rnd, datos) => {
      const tri = barajar([[0.6, 0.8, 1.0], [-0.4, -0.7, -0.9], [0.2, 0.4, 0.3], [1.1, 1.4, 1.6]], rnd)[0];
      const prom = (tri[0] + tri[1] + tri[2]) / 3;
      const fase = prom >= 0.5 ? 'El Niño' : prom <= -0.5 ? 'La Niña' : 'Neutral';
      const real = datos?.oni ? ` Dato real cargado en la app: ONI ${datos.oni.temporada} ${datos.oni.anio} = ${num(datos.oni.valor, 2)} °C (${datos.oni.fase}; NOAA CPC).` : '';
      return {
        titulo: 'Calcula el índice ONI y clasifica la fase',
        enunciado: `El ONI es el promedio de tres meses seguidos de la anomalía de temperatura del mar en la región Niño 3.4. La NOAA clasifica: ONI ≥ +0,5 °C → El Niño; ONI ≤ −0,5 °C → La Niña; entre ambos → Neutral. Anomalías mensuales (ilustrativas): <b>${tri.map((x) => num(x, 1)).join(' °C; ')} °C</b>.${real}`,
        pasos: ['Calcula el promedio de las tres anomalías.', 'Clasifica la fase con el umbral de ±0,5 °C.', '¿Qué efecto suele tener esa fase en las lluvias de Cartago?'],
        clave: `Promedio = ${num(prom, 2)} °C → ${fase}. En Colombia, El Niño suele traer menos lluvia y La Niña más lluvia (tendencia general, no regla fija).`,
        verificar: { tipo: 'oni', tri, prom, fase },
      };
    },
    densidad: (rnd) => {
      const t = [18, 24, 30][Math.floor(rnd() * 3)];
      const r = M.rho(t);
      return {
        titulo: '¿Cuánto pesa el aire de Cartago?',
        enunciado: `A unos 917 m de altitud, la presión del aire en Cartago es de unos 90 800 Pa. La densidad del aire es ρ = p/(Rd·T), con Rd = 287 J/(kg·K) y T en kelvin (T = °C + 273,15).`,
        pasos: [`Convierte ${t} °C a kelvin.`, 'Calcula ρ en kg/m³.', '¿Por qué el aire de Cartago es menos denso que el del nivel del mar (≈ 1,2 kg/m³)?'],
        clave: `T = ${num(t + 273.15, 2)} K; ρ ≈ ${num(r, 3)} kg/m³. Hay menos aire encima: menor presión y menor densidad.`,
        verificar: { tipo: 'rho', t, rho: r },
      };
    },
  };

  /** Ayudas de cálculo para 6.º a 8.º (antes de la trigonometría y las potencias fraccionarias). */
  const AYUDA = {
    sp: 'Ayuda: multiplica el retraso en segundos por 8,4 km/s.',
    talud: 'Ayuda: sen 30° = 0,5; cos 30° ≈ 0,866; cos²30° = 0,75; tan 30° ≈ 0,577. Usa la calculadora.',
    manning: 'Ayuda: √5 ≈ 2,236 y √0,0005 ≈ 0,02236. Para R^(2/3) usa la calculadora: eleva R al cuadrado y saca raíz cúbica.',
    viento: 'Ayuda: divide los km/h entre 3,6 para obtener m/s; luego eleva al cuadrado.',
    oni: 'Ayuda: suma los tres valores (cuidado con los signos) y divide entre 3.',
    densidad: 'Ayuda: suma 273,15 a la temperatura y multiplica 287 por ese número antes de dividir.',
  };

  /* -------------------- Gráficas (datos de los mismos modelos) -------------------- */
  const GRAF = {
    sp: () => ({ titulo: 'Distancia al sismo según el retraso S − P', x: 'S − P (s)', y: 'Distancia (km)', pts: [2, 4, 6, 8, 10, 12].map((t) => [t, M.distSP(t)]), preg: ['¿La relación es lineal? ¿Cómo lo sabes?', 'Calcula la pendiente de la recta. ¿Qué representa físicamente?', 'Lee en la gráfica la distancia para S − P = 7 s.'] }),
    talud: () => ({ titulo: 'Factor de seguridad según la saturación del suelo (β = 30°)', x: 'Fracción saturada m', y: 'FS', pts: [0, 0.2, 0.4, 0.6, 0.8, 1].map((m) => [m, M.fs(30, m)]), linea: 1, preg: ['¿Para qué valor de m la ladera cruza FS = 1?', '¿Qué fenómeno del clima aumenta m?', 'Propón dos medidas para que FS no baje de 1.'] }),
    manning: () => ({ titulo: 'Caudal del río según la profundidad', x: 'Profundidad h (m)', y: 'Caudal Q (m³/s)', pts: [1, 2, 3, 4, 5, 6].map((h) => [h, M.manning(h).Q]), preg: ['¿La gráfica es una recta? Describe su forma.', 'Entre h = 5 m y h = 6 m, ¿cuánto aumenta el caudal?', '¿Por qué esto importa para avisar a tiempo a los barrios cerca del río La Vieja?'] }),
    viento: () => ({ titulo: 'Presión del viento según la velocidad', x: 'Velocidad (km/h)', y: 'Presión q (Pa)', pts: [20, 40, 60, 80, 100, 120].map((v) => [v, M.q(v)]), preg: ['Al duplicar la velocidad de 40 a 80 km/h, ¿cuántas veces aumenta la presión?', '¿Qué tipo de función es q(v)?', '¿Por qué los vendavales arrancan techos livianos?'] }),
    oni: (datos) => datos?.oni?.ultimos?.length
      ? { titulo: 'ONI de los últimos 12 trimestres (NOAA CPC, dato real)', x: 'Trimestre', y: 'ONI (°C)', pts: datos.oni.ultimos.map((s, i) => [i + 1, s.oni]), etq: datos.oni.ultimos.map((s) => `${s.temporada} ${String(s.anio).slice(2)}`), umbral: [0.5, -0.5], preg: ['¿En qué trimestres hubo El Niño (≥ +0,5) o La Niña (≤ −0,5)?', '¿Cuál es la tendencia de los últimos trimestres?', '¿Qué le dirías a un agricultor de Cartago con esta información?'] }
      : { titulo: 'ONI ilustrativo de 8 trimestres', x: 'Trimestre', y: 'ONI (°C)', pts: [-0.6, -0.3, 0.1, 0.5, 0.9, 1.2, 0.8, 0.3].map((v, i) => [i + 1, v]), umbral: [0.5, -0.5], ilustrativo: true, preg: ['¿En qué trimestres hubo condiciones de El Niño?', '¿Cuánto duró el episodio?', '¿Qué relación tiene con las lluvias en Cartago?'] },
    densidad: () => ({ titulo: 'Densidad del aire en Cartago según la temperatura', x: 'Temperatura (°C)', y: 'ρ (kg/m³)', pts: [14, 18, 22, 26, 30, 34].map((t) => [t, M.rho(t)]), libre: true, preg: ['¿El aire caliente es más o menos denso?', '¿Cómo se relaciona esto con que el aire caliente suba y forme nubes?', 'Calcula cuánto cambia ρ entre 14 °C y 34 °C.'] }),
  };

  /* -------------------- Temas -------------------- */
  const TEMAS = {
    sismos: { nombre: 'Sismos y ondas sísmicas', icono: '🌋', color: '#f97316', banco: 'sismos', calc: 'sp',
      objetivo: 'Explicar cómo se originan y se propagan las ondas sísmicas y estimar la distancia a un sismo con el retraso S − P.',
      previos: ['¿Has sentido un temblor? ¿Qué sentiste primero?', '¿Por qué crees que tiembla en el Eje Cafetero?', '¿Qué diferencia hay entre epicentro e hipocentro?'],
      lectura: 'Cartago está en una zona de amenaza sísmica alta. El 25 de enero de 1999 un sismo superficial de magnitud 6,1 (USGS) afectó gravemente a Armenia, Pereira y otros municipios del Eje Cafetero. Los sismógrafos registran primero la onda P, que comprime y estira la roca, y después la onda S, más lenta, que la sacude de lado a lado. El tiempo entre las dos permite estimar a qué distancia ocurrió el sismo.',
      experimento: { titulo: 'Ondas P y S con un resorte', materiales: 'un resorte de juguete (slinky) o una cuerda larga, cinta', pasos: ['Estira el resorte sobre una mesa entre dos compañeros.', 'Empuja y hala un extremo: la onda viaja comprimiendo (onda P).', 'Mueve un extremo de lado a lado: la onda viaja ondulando (onda S).', 'Comparen cuál llega primero al otro extremo.'], seguridad: 'No sueltes el resorte estirado; trabaja sobre el piso o una mesa.' },
      mapa: 'Abre la app en Ciudadano (mapa) y activa la capa de sismos. Ubica los tres sismos más cercanos a Cartago y anota magnitud, profundidad y distancia.' },
    tectonica: { nombre: 'Placas tectónicas', icono: '🌍', color: '#a78bfa', banco: 'tectonica', calc: 'sp',
      objetivo: 'Relacionar el movimiento de las placas de Nazca, Suramérica y Caribe con la sismicidad y el relieve de Colombia.',
      previos: ['¿Los continentes siempre estuvieron donde están hoy?', '¿Qué es una placa tectónica?', '¿Por qué hay volcanes en la cordillera Central?'],
      lectura: 'Bajo el occidente de Colombia la placa de Nazca se hunde por debajo de la placa Suramericana: es una zona de subducción. Ese choque lento levantó las cordilleras, alimenta volcanes como el Nevado del Ruiz y genera sismos a distintas profundidades. Cartago, entre las cordilleras Central y Occidental, siente sismos que nacen tanto cerca de la superficie como a más de 100 km de profundidad.',
      experimento: { titulo: 'Subducción con galletas o cartón', materiales: 'dos láminas de cartón o dos galletas planas, una bandeja con arena húmeda', pasos: ['Pon las dos láminas sobre la arena, tocándose por un borde.', 'Empuja una contra la otra despacio.', 'Observa cuál se monta y cuál se hunde, y qué pasa con la arena.', 'Dibuja lo que observaste y relaciónalo con la cordillera.'], seguridad: 'Experimento sin riesgos; lava las manos después.' },
      mapa: 'En el Modo Científico abre «De Pangea a hoy» y la sección de placas. Describe en tres frases cómo se mueve la placa de Nazca respecto a Suramérica.' },
    clima: { nombre: 'Tiempo y clima', icono: '⛅', color: '#38bdf8', banco: 'clima', calc: 'densidad',
      objetivo: 'Diferenciar tiempo atmosférico y clima, e interpretar variables como temperatura, humedad, presión y viento en Cartago.',
      previos: ['¿Es lo mismo «hoy hace calor» que «Cartago es cálido»?', '¿Qué instrumentos miden el tiempo atmosférico?', '¿Por qué en Cartago hace más calor que en Manizales?'],
      lectura: 'Cartago está a unos 917 metros sobre el nivel del mar, en el valle del río Cauca, y tiene un clima cálido. El tiempo cambia de hora en hora —un aguacero en la tarde, sol en la mañana—, mientras que el clima es el promedio de muchos años. Con la altura baja la presión del aire: a la altitud de Cartago el aire es un poco menos denso que en la costa.',
      experimento: { titulo: 'Barómetro casero', materiales: 'un frasco de vidrio, un globo, una banda elástica, un pitillo, cinta y una regla', pasos: ['Corta el globo y estíralo sobre la boca del frasco; asegúralo con la banda.', 'Pega el pitillo horizontal sobre el globo.', 'Pon la regla vertical junto al extremo del pitillo y marca su posición.', 'Registra la posición durante 5 días y compárala con el tiempo.'], seguridad: 'Manipula el vidrio con cuidado.' },
      mapa: 'En la app, abre las tarjetas de indicadores del mapa y anota la temperatura, la humedad y el viento de hoy en Cartago con su fuente.' },
    enso: { nombre: 'El Niño, La Niña y el ONI', icono: '🌊', color: '#ef4444', banco: 'enso', calc: 'oni',
      objetivo: 'Interpretar el índice ONI para clasificar las fases de El Niño y La Niña y relacionarlas con las lluvias en Cartago.',
      previos: ['¿Qué has oído de «El Niño» en las noticias?', '¿Cómo puede el océano Pacífico cambiar la lluvia de Cartago?', '¿Qué es una anomalía de temperatura?'],
      lectura: 'Cuando las aguas del Pacífico ecuatorial se calientan más de lo normal ocurre El Niño; cuando se enfrían, La Niña. La NOAA lo mide con el ONI: el promedio de tres meses de la anomalía de temperatura en la región Niño 3.4. En Colombia, El Niño suele traer menos lluvia y más calor, y La Niña, más lluvias e inundaciones. En 2010-2011 una Niña fuerte causó graves inundaciones en el país.',
      experimento: { titulo: 'Agua caliente y fría: ¿quién flota?', materiales: 'un recipiente transparente, agua fría, agua tibia con colorante (sin hervir)', pasos: ['Llena el recipiente con agua fría.', 'Vierte despacio el agua tibia coloreada por un borde.', 'Observa dónde queda el agua tibia.', 'Relaciona lo observado con el agua cálida que se acumula en el Pacífico.'], seguridad: 'Usa agua tibia, nunca hirviendo; un adulto la prepara.' },
      mapa: 'En el Modo Científico abre la sección de El Niño (ONI) y anota el último valor del ONI con su temporada y su fuente.' },
    agua: { nombre: 'Agua y ríos', icono: '💧', color: '#2dd4bf', banco: 'agua', calc: 'manning',
      objetivo: 'Describir el ciclo del agua y relacionar el caudal de los ríos de Cartago con la lluvia de la cuenca.',
      previos: ['¿De dónde viene el agua del río La Vieja?', '¿Qué es una cuenca hidrográfica?', '¿Por qué los ríos crecen aunque no llueva en la ciudad?'],
      lectura: 'Cartago está junto al río La Vieja, que desemboca en el río Cauca. El caudal —el volumen de agua que pasa por segundo— depende de la lluvia en toda la cuenca, no solo en la ciudad. El río tiene su cauce y una llanura de inundación que también le pertenece: cuando crece, la ocupa. Por eso conocer cómo cambia el caudal con el nivel ayuda a prevenir daños.',
      experimento: { titulo: 'Cuenca en una bandeja', materiales: 'una bandeja, papel periódico arrugado, plástico delgado, atomizador con agua', pasos: ['Arruga el papel y ponlo en la bandeja como montañas.', 'Cúbrelo con el plástico.', 'Rocía «lluvia» y observa por dónde corre el agua.', 'Marca con colores los «ríos» y el punto más bajo.'], seguridad: 'Seca el piso si se moja para evitar resbalones.' },
      mapa: 'En el mapa de la app activa la capa de ríos. Sigue el río La Vieja y nombra los barrios de Cartago más cercanos a su cauce.' },
    riesgo: { nombre: 'Gestión del riesgo', icono: '🚨', color: '#facc15', banco: 'riesgo', calc: 'talud',
      objetivo: 'Distinguir amenaza, vulnerabilidad y riesgo, y proponer acciones de prevención para la institución y el barrio.',
      previos: ['¿Qué diferencia hay entre amenaza y riesgo?', '¿Tu colegio tiene plan de emergencia?', '¿Qué harías en los primeros 10 segundos de un sismo?'],
      lectura: 'El riesgo combina una amenaza —un sismo, una creciente, un vendaval— con la vulnerabilidad de las personas y las construcciones. No podemos evitar que tiemble, pero sí reducir el daño: amarrar techos, no construir en laderas inestables, conocer la ruta de evacuación y practicar simulacros. En Colombia la Ley 1523 de 2012 organiza la gestión del riesgo; ante una emergencia se llama al 123.',
      experimento: { titulo: 'Mesa vibratoria con bloques', materiales: 'una bandeja, cuatro canicas o lápices redondos, bloques o cajas de fósforos', pasos: ['Pon la bandeja sobre los lápices.', 'Construye dos torres: una ancha y baja, otra alta y delgada.', 'Mueve la bandeja de lado a lado, primero suave y luego más fuerte.', 'Compara qué torre resiste más y explica por qué.'], seguridad: 'Usa bloques livianos; no pongas objetos de vidrio.' },
      mapa: 'En la pestaña 🚨 Evacuar de la app simula la ruta de evacuación de tu institución y anota el tiempo estimado y el sitio seguro.' },
    territorio: { nombre: 'Cartago y su territorio', icono: '🗺️', color: '#4ade80', banco: 'territorio', calc: 'densidad',
      objetivo: 'Reconocer las características físicas del territorio de Cartago —relieve, ríos y clima— y su relación con las amenazas naturales.',
      previos: ['¿Entre qué cordilleras está Cartago?', '¿Qué ríos pasan por el municipio?', '¿Qué lugares de Cartago crees que son más seguros ante una creciente?'],
      lectura: 'Cartago, en el norte del Valle del Cauca, se asienta a unos 917 metros sobre el nivel del mar, en el valle del río Cauca y junto al río La Vieja. Su ubicación entre las cordilleras Central y Occidental le da un clima cálido y la hace parte de una región sísmicamente activa. Conocer el territorio ayuda a decidir dónde construir, cómo evacuar y cómo cuidar el agua.',
      experimento: { titulo: 'Maqueta de relieve con plastilina', materiales: 'plastilina de colores, cartón, palillos y papelitos', pasos: ['Modela el valle, las dos cordilleras y el río.', 'Marca con palillos el centro de Cartago y el río La Vieja.', 'Señala las zonas bajas cercanas al río.', 'Explica qué amenazas tendría cada zona.'], seguridad: 'Sin riesgos; lava las manos al terminar.' },
      mapa: 'En el mapa de la app activa barrios, ríos e instituciones. Ubica tu colegio y mide (aproximadamente) su distancia al río más cercano.' },
    vientos: { nombre: 'Vientos y brisas', icono: '🌬️', color: '#93c5fd', banco: 'clima', calc: 'viento',
      objetivo: 'Explicar el origen del viento por diferencias de presión y temperatura y estimar la presión que ejerce sobre una superficie.',
      previos: ['¿Por qué sopla el viento?', '¿Por qué de tarde suele haber más brisa en el valle?', '¿Qué objetos de tu casa se mueven con el viento fuerte?'],
      lectura: 'El viento es aire que se mueve de zonas de mayor presión a zonas de menor presión. En el valle del río Cauca el sol calienta el suelo durante el día, el aire caliente sube y llegan brisas desde zonas más frescas. El empuje del viento crece con el cuadrado de su velocidad: si el viento va al doble de rápido, empuja cuatro veces más fuerte.',
      experimento: { titulo: 'Anemómetro de vasos', materiales: 'cuatro vasos de papel, dos pitillos, un lápiz con borrador, un alfiler, cinta', pasos: ['Cruza los pitillos y pégalos; fija un vaso en cada extremo, todos mirando en el mismo sentido.', 'Atraviesa el centro con el alfiler y clávalo en el borrador del lápiz.', 'Cuenta las vueltas en 30 s en distintos lugares del colegio.', 'Compara y explica las diferencias.'], seguridad: 'Un adulto maneja el alfiler.' },
      mapa: 'En la app revisa el viento de hoy en Cartago (tarjetas del mapa) y anota velocidad y fuente.' },
    lluvias: { nombre: 'Lluvias y crecientes', icono: '🌧️', color: '#60a5fa', banco: 'clima', calc: 'manning',
      objetivo: 'Relacionar las temporadas de lluvia de Cartago con el aumento del caudal de los ríos y el riesgo de crecientes.',
      previos: ['¿En qué meses llueve más en Cartago?', '¿Qué pasa con el río después de varios días de lluvia?', '¿Cómo se forma la lluvia?'],
      lectura: 'En la región andina de Colombia suele haber dos temporadas de lluvias al año, alrededor de abril-mayo y octubre-noviembre, porque la zona de confluencia intertropical pasa dos veces sobre el país. Cuando llueve durante días en la cuenca, el suelo se satura, el agua corre hacia los ríos y el caudal crece. Un aumento pequeño del nivel puede significar mucho más caudal.',
      experimento: { titulo: 'Pluviómetro casero', materiales: 'una botella plástica transparente, tijeras, regla, cinta y piedritas', pasos: ['Un adulto corta la parte superior de la botella y la pone invertida como embudo.', 'Pon piedritas en el fondo y una regla pegada por fuera.', 'Ubícala en un lugar abierto.', 'Mide la lluvia en mm cada día durante una semana y grafica.'], seguridad: 'Un adulto corta la botella; cuidado con los bordes.' },
      mapa: 'En el mapa de la app activa la capa de ríos y ubica las zonas bajas cercanas al río La Vieja. ¿Qué barrios vigilarías en temporada de lluvias?' },
    deslizamientos: { nombre: 'Deslizamientos', icono: '⛰️', color: '#d97706', banco: 'riesgo', calc: 'talud',
      objetivo: 'Explicar por qué el agua y la pendiente desestabilizan las laderas, usando el factor de seguridad del modelo de talud infinito.',
      previos: ['¿Has visto un derrumbe en una carretera?', '¿Por qué ocurren más deslizamientos en temporada de lluvias?', '¿Qué hacen las raíces de los árboles en una ladera?'],
      lectura: 'Una ladera se sostiene por la fricción y la cohesión del suelo. Cuando llueve mucho, el agua llena los poros, empuja los granos y reduce la fricción: la ladera puede fallar. Los ingenieros comparan lo que sostiene con lo que empuja en un número, el factor de seguridad FS. Si FS es menor que 1, lo que empuja gana. La vegetación y el buen drenaje ayudan a mantener FS alto.',
      experimento: { titulo: 'Ladera de arena seca y mojada', materiales: 'una bandeja inclinada, arena, un vaso de agua, una regadera pequeña', pasos: ['Forma una pendiente de arena seca y mide el ángulo con un transportador.', 'Riega poco a poco y observa qué ocurre.', 'Repite con arena húmeda compacta y luego empapada.', 'Explica cuándo se desliza y por qué.'], seguridad: 'Trabaja sobre una bandeja; seca el piso.' },
      mapa: 'Abre Riesgos → Deslizamientos en la app y mueve el control de lluvia. Anota en qué punto la ladera pasa de estable a inestable.' },
    inundaciones: { nombre: 'Inundaciones', icono: '🌊', color: '#0ea5e9', banco: 'agua', calc: 'manning',
      objetivo: 'Explicar cómo el caudal y la forma del cauce determinan una inundación y proponer acciones de prevención.',
      previos: ['¿Qué es la llanura de inundación de un río?', '¿Por qué es peligroso cruzar una calle inundada?', '¿Qué harías si el río empieza a crecer?'],
      lectura: 'Un río tiene su cauce y una llanura de inundación que ocupa cuando crece. Con lluvias fuertes en la cuenca, el caudal aumenta y el agua sube. La ecuación de Manning relaciona el caudal con el área mojada, la rugosidad y la pendiente del río. Ante una creciente: ve a un lugar alto, no cruces el agua y, después, hierve el agua antes de tomarla.',
      experimento: { titulo: 'Cauce de arena', materiales: 'una bandeja larga, arena húmeda, una jarra de agua', pasos: ['Talla un cauce en la arena con una llanura a cada lado.', 'Vierte agua despacio y luego más rápido.', 'Observa cuándo el agua sale del cauce y hacia dónde va.', 'Coloca «casas» (tapas) y discute dónde es seguro construir.'], seguridad: 'Seca el piso si se moja.' },
      mapa: 'Abre Riesgos → Inundaciones en la app y sube el caudal. Anota a qué caudal el agua sale del cauce.' },
    vendavales: { nombre: 'Vendavales', icono: '🌪️', color: '#64748b', banco: 'riesgo', calc: 'viento',
      objetivo: 'Explicar el origen de los vendavales y calcular la presión del viento sobre un techo para proponer medidas de protección.',
      previos: ['¿Has visto un techo levantado por el viento?', '¿Qué es una ráfaga?', '¿Qué objetos de tu casa podría arrastrar un vendaval?'],
      lectura: 'Un vendaval es un viento fuerte y repentino que casi siempre llega con una tormenta: el aire frío cae desde la nube y se esparce al tocar el suelo. Las ráfagas duran segundos, pero pueden levantar tejas y láminas, porque el aire que corre sobre el techo produce succión. La presión del viento crece con el cuadrado de la velocidad.',
      experimento: { titulo: 'Succión sobre un techo de papel', materiales: 'una hoja de papel, dos libros, un secador de pelo en modo frío (o soplar)', pasos: ['Pon la hoja como puente entre los dos libros.', 'Sopla o dirige aire frío por encima de la hoja.', 'Observa hacia dónde se mueve la hoja.', 'Explica por qué el viento puede levantar un techo.'], seguridad: 'Usa el secador solo en modo frío y lejos del agua.' },
      mapa: 'Abre Riesgos → Vendavales en la app, mueve la velocidad del viento y anota la escala de Beaufort para 60 km/h y 90 km/h.' },
  };
  const ALIAS = { placas: 'tectonica', placa: 'tectonica', tectonica: 'tectonica', nino: 'enso', nina: 'enso', oni: 'enso', enos: 'enso', sismo: 'sismos', terremoto: 'sismos', temblor: 'sismos', clima: 'clima', tiempo: 'clima', agua: 'agua', rio: 'agua', rios: 'agua', riesgo: 'riesgo', territorio: 'territorio', cartago: 'territorio', viento: 'vientos', vientos: 'vientos', brisa: 'vientos', lluvia: 'lluvias', lluvias: 'lluvias', deslizamiento: 'deslizamientos', derrumbe: 'deslizamientos', talud: 'deslizamientos', inundacion: 'inundaciones', creciente: 'inundaciones', vendaval: 'vendavales' };

  const COMPETENCIAS = [
    { id: 'uso', nombre: 'Uso comprensivo del conocimiento científico', desc: 'Comprende y usa conceptos, teorías y modelos para resolver problemas.' },
    { id: 'explicacion', nombre: 'Explicación de fenómenos', desc: 'Construye explicaciones y argumentos sobre fenómenos naturales.' },
    { id: 'indagacion', nombre: 'Indagación', desc: 'Plantea preguntas, interpreta datos y saca conclusiones a partir de evidencias.' },
  ];
  const DOK = { 1: 'DOK 1 · Recordar y reproducir', 2: 'DOK 2 · Aplicar conceptos y procedimientos', 3: 'DOK 3 · Razonamiento estratégico', 4: 'DOK 4 · Pensamiento extendido' };
  const NIVELES = [
    { n: 'Superior', r: '4,6 – 5,0', d: 'Resuelve todas las actividades con cálculos correctos, explicaciones completas y argumentos basados en evidencias; propone mejoras o nuevas preguntas.' },
    { n: 'Alto', r: '4,0 – 4,5', d: 'Resuelve casi todas las actividades; los cálculos y explicaciones son correctos con errores menores.' },
    { n: 'Básico', r: '3,0 – 3,9', d: 'Resuelve parte de las actividades; aplica los procedimientos con ayuda y sus explicaciones son incompletas.' },
    { n: 'Bajo', r: '1,0 – 2,9', d: 'Deja la mayoría de las actividades sin resolver o con errores conceptuales importantes.' },
  ];

  /* -------------------- Generador (sin IA, determinista con semilla) -------------------- */
  function normalizar(c = {}) {
    const tema = TEMAS[c.tema] ? c.tema : (ALIAS[c.tema] || 'sismos');
    const grado = GRADOS.includes(+c.grado) ? +c.grado : 9;
    return {
      tema, grado,
      duracion: Math.min(240, Math.max(30, +c.duracion || 110)),
      dok: Math.min(4, Math.max(1, Math.round(+c.dok || (grado >= 10 ? 3 : 2)))),
      n: Math.min(10, Math.max(3, Math.round(+c.n || 6))),
      datosReales: c.datosReales !== false,
      clave: c.clave !== false,
      institucion: String(c.institucion ?? 'I.E. María Auxiliadora · Cartago').slice(0, 80),
      docente: String(c.docente ?? '').slice(0, 60),
      semilla: +c.semilla || Math.floor(Date.now() % 1e6),
    };
  }

  function generar(config) {
    const c = normalizar(config);
    const T = TEMAS[c.tema], rnd = azar(c.semilla), datos = c.datosReales ? datosReales() : {};
    const acts = [];
    // Selección múltiple con justificación (banco de 200 preguntas).
    const maxNivel = c.dok >= 3 ? 3 : c.dok;
    const delTema = banco().filter((p) => p.tema === T.banco);
    const elegibles = barajar(delTema.filter((p) => p.nivel <= maxNivel), rnd);
    const preferidas = c.dok >= 3 ? [...elegibles.filter((p) => p.nivel >= 2), ...elegibles.filter((p) => p.nivel < 2)] : elegibles;
    const sel = preferidas.slice(0, 2);
    const calc = CALC[T.calc](rnd, datos), graf = GRAF[T.calc](datos);
    if (c.grado <= 8) calc.ayuda = AYUDA[T.calc];
    const pool = [
      sel.length ? { tipo: 'seleccion', icono: '🔘', comp: 'uso', titulo: 'Selección múltiple con justificación', preguntas: sel.map((p) => ({ contexto: latexTexto(p.contexto), enunciado: latexTexto(p.enunciado), opciones: p.opciones.map(latexTexto), correcta: p.correcta, explicacion: latexTexto(p.explicacion), id: p.id })) } : null,
      { tipo: 'calculo', icono: '🧮', comp: 'uso', ...calc },
      { tipo: 'grafica', icono: '📈', comp: 'indagacion', ...graf },
      c.dok >= 3 ? { tipo: 'abierta', icono: '🧭', comp: 'explicacion', titulo: c.dok === 4 ? 'Proyecto corto de investigación (DOK 4)' : 'Argumenta y decide', preguntas: c.dok === 4
        ? ['Diseña una pequeña investigación de una semana: pregunta, variables, cómo medirás y cómo presentarás los datos.', 'Propón una acción para tu institución o barrio a partir de tus resultados y explica cómo comprobarías que funciona.']
        : ['Si fueras parte del comité de gestión del riesgo del colegio, ¿qué tres medidas propondrías? Justifica cada una con lo aprendido.'] } : null,
      datos.sismo && c.tema === 'sismos' ? { tipo: 'abierta', icono: '📡', comp: 'indagacion', titulo: 'Dato real del último sismo cargado', preguntas: [`El catálogo del USGS cargado en la app registra como más reciente un sismo de magnitud ${num(datos.sismo.mag, 1)} el ${datos.sismo.fecha} (${datos.sismo.lugar}), a ${num(datos.sismo.dist, 0)} km de Cartago y ${num(datos.sismo.prof, 0)} km de profundidad. ¿Es superficial, intermedio o profundo? ¿Por qué pudo o no sentirse en Cartago?`] } : null,
      { tipo: 'abierta', icono: '✍️', comp: 'explicacion', titulo: 'Explica con tus palabras', preguntas: [
        `Con base en la lectura, explica la idea más importante sobre ${T.nombre.toLowerCase()} y da un ejemplo de Cartago.`,
        c.dok >= 3 ? 'Plantea una hipótesis sobre qué pasaría en Cartago si el fenómeno fuera el doble de intenso. ¿Qué evidencias la apoyarían?' : 'Escribe dos palabras nuevas de la lectura y su significado.',
      ] },
      { tipo: 'experimento', icono: '🧪', comp: 'indagacion', ...T.experimento },
      { tipo: 'mapa', icono: '🗺️', comp: 'indagacion', titulo: 'Trabajo con la app Cartago Viva 360 IA', instruccion: T.mapa },
    ].filter(Boolean);
    // Orden pedagógico y recorte a n (se repite la abierta si faltan).
    while (pool.length < c.n) pool.push({ tipo: 'abierta', icono: '💬', comp: 'explicacion', titulo: 'Pregunta de reflexión', preguntas: ['¿Qué aprendiste hoy que puedas contarle a tu familia para estar más preparados?'] });
    const elegidas = pool.slice(0, c.n);
    elegidas.forEach((a, i) => acts.push({ ...a, num: i + 1 }));
    const fecha = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
    return {
      config: c, tema: T, fecha, competencias: COMPETENCIAS, dok: DOK[c.dok], actividades: acts, niveles: NIVELES,
      lectura: T.lectura, previos: T.previos, objetivo: T.objetivo, datos, ia: false,
      autoeval: ['Comprendí la lectura y sus palabras nuevas.', 'Resolví los cálculos mostrando el procedimiento y las unidades.', 'Interpreté la gráfica y saqué conclusiones.', 'Relacioné el tema con lo que ocurre en Cartago.', 'Trabajé con responsabilidad y seguridad en el experimento.'],
    };
  }

  /* -------------------- Gráfica SVG (imprimible) -------------------- */
  function svgGrafica(g) {
    const W = 520, H = 250, m = { l: 56, r: 16, t: 14, b: 44 };
    const xs = g.pts.map((p) => p[0]), ys = g.pts.map((p) => p[1]).concat(g.umbral || [], g.linea != null ? [g.linea] : []);
    let y0 = g.libre ? Math.min(...ys) : Math.min(0, ...ys), y1 = Math.max(...ys); // libre: el eje no empieza en 0 (se indica en la nota)
    if (y1 === y0) y1 = y0 + 1;
    // Marcas «redondas» (1, 2, 2,5 o 5 × 10ⁿ) para leer la gráfica con facilidad.
    const bruto = (y1 - y0) / 4, e10 = 10 ** Math.floor(Math.log10(bruto)), fr = bruto / e10;
    const paso = (fr <= 1 ? 1 : fr <= 2 ? 2 : fr <= 2.5 ? 2.5 : fr <= 5 ? 5 : 10) * e10;
    y0 = Math.floor(y0 / paso + 1e-9) * paso; y1 = Math.ceil(y1 / paso - 1e-9) * paso;
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const X = (x) => m.l + ((x - x0) / (x1 - x0 || 1)) * (W - m.l - m.r);
    const Y = (y) => H - m.b - ((y - y0) / (y1 - y0)) * (H - m.t - m.b);
    const dec = paso < 0.1 ? 2 : paso < 1 ? 1 : 0;
    const ticks = []; for (let v = y0; v <= y1 + paso / 2; v += paso) ticks.push(v);
    const linea = g.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ');
    const ref = (v, txt) => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#dc2626" stroke-dasharray="5 4"/><text x="${W - m.r - 2}" y="${(Y(v) - 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#dc2626">${txt}</text>`;
    return `<svg class="tlh-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(g.titulo)}" xmlns="http://www.w3.org/2000/svg">
      ${ticks.map((t) => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="#e2e8f0"/><text x="${m.l - 6}" y="${(Y(t) + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#475569">${num(t, dec)}</text>`).join('')}
      <line x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${H - m.b}" stroke="#334155"/><line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="#334155"/>
      ${(g.umbral || []).map((u) => ref(u, `${u > 0 ? '+' : ''}${num(u, 1)}`)).join('')}${g.linea != null ? ref(g.linea, `FS = ${g.linea}`) : ''}
      <path d="${linea}" fill="none" stroke="#0f766e" stroke-width="2.5"/>
      ${g.pts.map((p, i) => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="4" fill="#14b8a6" stroke="#fff"/><text x="${X(p[0]).toFixed(1)}" y="${H - m.b + 14}" text-anchor="middle" font-size="10" fill="#475569">${esc(g.etq ? g.etq[i] : num(p[0], Number.isInteger(p[0]) ? 0 : 1))}</text>`).join('')}
      <text x="${(m.l + W - m.r) / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#0f172a">${esc(g.x)}</text>
      <text transform="translate(13 ${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle" font-size="11" fill="#0f172a">${esc(g.y)}</text>
    </svg>`;
  }

  /* -------------------- HTML autónomo (vista previa = impresión) -------------------- */
  const CSS_HOJA = `
  *{box-sizing:border-box} body{margin:0;background:#eef2f7;color:#0f172a;font:15px/1.5 "Segoe UI",system-ui,Arial,sans-serif}
  .tlh-hoja{max-width:820px;margin:18px auto;background:#fff;padding:30px 36px;border-radius:10px;box-shadow:0 6px 24px rgba(15,23,42,.12)}
  .tlh-cab{display:grid;grid-template-columns:1fr auto;gap:8px 18px;border:2px solid #0f766e;border-radius:10px;padding:12px 16px;background:linear-gradient(120deg,#f0fdfa,#fff 60%)}
  .tlh-cab h1{grid-column:1/-1;margin:0;font-size:22px;color:#0f766e} .tlh-cab .tlh-inst{font-weight:700;color:#134e4a}
  .tlh-campos{grid-column:1/-1;display:grid;grid-template-columns:2fr 1fr 1fr;gap:6px 14px;font-size:13.5px}
  .tlh-campos span{border-bottom:1px solid #94a3b8;padding:3px 0;min-height:26px} .tlh-campos b{color:#0f766e}
  .tlh-chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 4px} .tlh-chips span{background:#f1f5f9;border:1px solid #cbd5e1;border-radius:99px;padding:2px 10px;font-size:12.5px}
  h2{font-size:17px;margin:20px 0 8px;color:#0f172a;border-left:5px solid var(--c,#0f766e);padding-left:9px}
  .tlh-caja{border:1px solid #cbd5e1;border-radius:9px;padding:10px 14px;background:#f8fafc;margin:8px 0}
  .tlh-lectura{background:#fffbeb;border-color:#fcd34d} .tlh-obj{background:#f0fdfa;border-color:#5eead4}
  .tlh-comp{display:grid;grid-template-columns:repeat(3,1fr);gap:8px} .tlh-comp div{border:1px solid #cbd5e1;border-radius:8px;padding:8px;font-size:13px;background:#fff} .tlh-comp b{display:block;color:#0f766e}
  .tlh-act{border:1px solid #cbd5e1;border-radius:10px;padding:12px 14px;margin:12px 0;break-inside:avoid;page-break-inside:avoid}
  .tlh-act h3{margin:0 0 6px;font-size:15.5px;display:flex;gap:8px;align-items:baseline} .tlh-act h3 small{margin-left:auto;font-weight:500;color:#475569;font-size:11.5px;border:1px solid #cbd5e1;border-radius:99px;padding:1px 8px}
  .tlh-num{background:var(--c,#0f766e);color:#fff;border-radius:50%;min-width:24px;height:24px;display:inline-grid;place-items:center;font-size:13px}
  .tlh-ops{list-style:none;padding:0;margin:6px 0;display:grid;grid-template-columns:1fr 1fr;gap:4px 14px} .tlh-ops li::before{content:"○ ";color:#0f766e}
  .tlh-renglon{border-bottom:1px dotted #94a3b8;height:24px}
  .tlh-svg{width:100%;max-width:520px;height:auto;display:block;margin:6px auto;border:1px solid #e2e8f0;border-radius:8px;background:#fff}
  table{border-collapse:collapse;width:100%;font-size:13px;margin:6px 0} th,td{border:1px solid #94a3b8;padding:5px 7px;text-align:left;vertical-align:top} th{background:#f1f5f9}
  .tlh-auto td:nth-child(n+2){text-align:center;width:64px}
  .tlh-nota{font-size:11.5px;color:#475569} .tlh-pie{margin-top:18px;border-top:1px solid #cbd5e1;padding-top:6px;font-size:11px;color:#64748b;text-align:center}
  .tlh-clave{page-break-before:always;break-before:page;margin-top:28px;border-top:3px dashed #0f766e;padding-top:12px} .tlh-clave h2{--c:#b45309}
  .tlh-ia{display:inline-block;background:#ede9fe;color:#5b21b6;border-radius:99px;padding:1px 8px;font-size:11px;margin-left:6px}
  @media (max-width:640px){.tlh-hoja{padding:16px;margin:0;border-radius:0}.tlh-comp,.tlh-campos,.tlh-ops{grid-template-columns:1fr}}
  @media print{body{background:#fff}.tlh-hoja{box-shadow:none;margin:0;max-width:none;padding:0;border-radius:0}@page{size:auto;margin:14mm}.tlh-act,.tlh-caja,table{break-inside:avoid}}`;

  function htmlActividad(a, color) {
    const cab = `<h3><span class="tlh-num">${a.num}</span>${a.icono} ${esc(a.titulo)}<small>${esc(COMPETENCIAS.find((x) => x.id === a.comp)?.nombre || '')}</small></h3>`;
    const renglones = (k) => '<div class="tlh-renglon"></div>'.repeat(k);
    let cuerpo = '';
    if (a.tipo === 'seleccion') cuerpo = a.preguntas.map((p, i) => `${p.contexto ? `<p><i>${esc(p.contexto)}</i></p>` : ''}<p><b>${a.num}.${i + 1}</b> ${esc(p.enunciado)}</p><ul class="tlh-ops">${p.opciones.map((o, j) => `<li><b>${LETRAS[j]}.</b> ${esc(o)}</li>`).join('')}</ul><p class="tlh-nota">Justifica tu elección:</p>${renglones(2)}`).join('');
    else if (a.tipo === 'calculo') cuerpo = `<p>${a.enunciado}</p><ol>${a.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>${a.ayuda ? `<p class="tlh-nota">💡 ${esc(a.ayuda)}</p>` : ''}${renglones(4)}<p class="tlh-nota">Muestra el procedimiento con unidades. Valores ilustrativos de los modelos de la app.</p>`;
    else if (a.tipo === 'grafica') cuerpo = `<p><b>${esc(a.titulo)}</b>${a.ilustrativo ? ' <span class="tlh-nota">(valores ilustrativos)</span>' : ''}${a.libre ? ' <span class="tlh-nota">(atención: el eje vertical no empieza en 0)</span>' : ''}</p>${svgGrafica(a)}<ol>${a.preg.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>${renglones(3)}`;
    else if (a.tipo === 'experimento') cuerpo = `<p><b>${esc(a.titulo)}</b> · Materiales: ${esc(a.materiales)}.</p><ol>${a.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol><p class="tlh-nota">⚠️ Seguridad: ${esc(a.seguridad)}</p><p>Registra tus observaciones y una conclusión:</p>${renglones(3)}`;
    else if (a.tipo === 'mapa') cuerpo = `<p>${esc(a.instruccion)}</p>${renglones(3)}`;
    else cuerpo = (a.preguntas || []).map((p, i) => `<p><b>${a.num}.${i + 1}</b> ${esc(p)}${a.ia ? '<span class="tlh-ia">✨ IA</span>' : ''}</p>${renglones(3)}`).join('');
    return `<section class="tlh-act" style="--c:${color}">${a.titulo && a.tipo === 'grafica' ? cab.replace(esc(a.titulo), 'Análisis de gráfica') : cab}${cuerpo}</section>`;
  }

  function htmlClave(t) {
    const filas = t.actividades.map((a) => {
      if (a.tipo === 'seleccion') return a.preguntas.map((p, i) => `<tr><td>${a.num}.${i + 1}</td><td><b>${LETRAS[p.correcta]}</b> · ${esc(p.explicacion)} <span class="tlh-nota">(${esc(p.id)})</span></td></tr>`).join('');
      if (a.tipo === 'calculo') return `<tr><td>${a.num}</td><td>${esc(a.clave)}</td></tr>`;
      if (a.tipo === 'grafica') return `<tr><td>${a.num}</td><td>Datos de la gráfica: ${a.pts.map((p, i) => `(${esc(a.etq ? a.etq[i] : num(p[0], Number.isInteger(p[0]) ? 0 : 1))}; ${num(p[1], 2)})`).join(' · ')}</td></tr>`;
      return `<tr><td>${a.num}</td><td>Respuesta abierta: valorar con la rúbrica (claridad, uso de conceptos, evidencias y relación con Cartago).</td></tr>`;
    }).join('');
    return `<section class="tlh-clave"><h2>🔑 Clave para el docente (no entregar a los estudiantes)</h2><table><tr><th>Ítem</th><th>Respuesta esperada</th></tr>${filas}</table></section>`;
  }

  function html(t, { documento = true } = {}) {
    const c = t.config, T = t.tema;
    const datosTxt = c.datosReales
      ? (t.datos.oni || t.datos.sismo || t.datos.clima
        ? `<p class="tlh-nota">Datos reales cargados en la app el ${esc(t.fecha)}: ${[t.datos.sismo ? `último sismo del catálogo USGS M ${num(t.datos.sismo.mag, 1)} (${esc(t.datos.sismo.fecha)})` : '', t.datos.oni ? `ONI ${esc(t.datos.oni.temporada)} ${t.datos.oni.anio} = ${num(t.datos.oni.valor, 2)} °C, ${esc(t.datos.oni.fase)} (NOAA CPC)` : '', t.datos.clima ? `Cartago ${num(t.datos.clima.t, 1)} °C y viento ${num(t.datos.clima.v, 0)} km/h (Open-Meteo, pronóstico de modelo)` : ''].filter(Boolean).join(' · ')}.</p>`
        : '<p class="tlh-nota">No había datos en vivo cargados al generar este taller; se usan los valores ilustrativos de los modelos de la app.</p>')
      : '';
    const cuerpo = `<article class="tlh-hoja" style="--c:${T.color}">
      <header class="tlh-cab">
        <h1>${T.icono} Taller: ${esc(T.nombre)}</h1>
        <div class="tlh-inst">${esc(c.institucion)}</div><div>${esc(t.fecha)}</div>
        <div class="tlh-campos"><span><b>Estudiante:</b> </span><span><b>Grado:</b> ${NOMBRE_GRADO[c.grado]} (${c.grado}.º)</span><span><b>Nota:</b> </span>
        <span><b>Docente:</b> ${esc(c.docente)}</span><span><b>Duración:</b> ${c.duracion} min</span><span><b>Fecha de entrega:</b> </span></div>
      </header>
      <div class="tlh-chips"><span>🎯 ${esc(t.dok)}</span><span>🧩 ${t.actividades.length} actividades</span><span>🔬 Ciencias Naturales</span>${t.ia ? '<span>✨ Enriquecido con IA (revisado por el docente)</span>' : ''}</div>
      <h2>🎯 Objetivo de aprendizaje</h2><div class="tlh-caja tlh-obj">${esc(t.objetivo)}</div>
      <h2>🧠 Competencias ICFES de Ciencias Naturales</h2><div class="tlh-comp">${t.competencias.map((x) => `<div><b>${esc(x.nombre)}</b>${esc(x.desc)}</div>`).join('')}</div>
      <h2>💭 Saberes previos</h2><ol>${t.previos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
      <h2>📖 Lectura: ${esc(T.nombre)} en Cartago${t.ia ? '<span class="tlh-ia">✨ IA</span>' : ''}</h2><div class="tlh-caja tlh-lectura">${esc(t.lectura)}</div>${datosTxt}
      <h2>🧩 Actividades</h2>${t.actividades.map((a) => htmlActividad(a, T.color)).join('')}
      <h2>🪞 Autoevaluación</h2><table class="tlh-auto"><tr><th>Criterio</th><th>Sí</th><th>En parte</th><th>Aún no</th></tr>${t.autoeval.map((a) => `<tr><td>${esc(a)}</td><td>☐</td><td>☐</td><td>☐</td></tr>`).join('')}</table>
      <h2>✅ Rúbrica de evaluación (escala institucional)</h2><table><tr><th>Desempeño</th><th>Nota</th><th>Descripción</th></tr>${t.niveles.map((n) => `<tr><td><b>${n.n}</b></td><td>${n.r}</td><td>${esc(n.d)}</td></tr>`).join('')}</table>
      <p class="tlh-nota">Escala del Plan de Área de Ciencias Naturales 2027 (I.E. María Auxiliadora): Superior 4,6–5,0 · Alto 4,0–4,5 · Básico 3,0–3,9 · Bajo 1,0–2,9.</p>
      ${c.clave ? htmlClave(t) : ''}
      <footer class="tlh-pie">Generado con Cartago Viva 360 IA · Material educativo: no es una alerta oficial. Emergencias: 123.</footer>
    </article>`;
    if (!documento) return cuerpo;
    return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Taller ${esc(T.nombre)} · ${c.grado}.º</title><style>${CSS_HOJA}</style></head><body>${cuerpo}</body></html>`;
  }

  /** Texto plano del taller (para copiar). */
  function texto(t) {
    const d = document.createElement('div');
    d.innerHTML = html(t, { documento: false });
    d.querySelectorAll('svg').forEach((s) => s.replaceWith(`[Gráfica: ${s.getAttribute('aria-label')}]`));
    d.querySelectorAll('.tlh-renglon').forEach((r) => r.replaceWith('______________________________________\n'));
    d.querySelectorAll('h1,h2,h3,p,li,tr,section,div.tlh-caja').forEach((e) => e.append('\n'));
    d.querySelectorAll('td,th').forEach((e) => e.append(' | '));
    return d.textContent.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* -------------------- Enriquecer con IA (opcional) -------------------- */
  const hayIA = () => { try { return typeof IA !== 'undefined' && typeof IA.lista === 'function' && !!IA.lista() && typeof IA.redactar === 'function'; } catch { return false; } };
  /** Extrae y valida el JSON de la IA. Devuelve null si no sirve. */
  function validarIA(txt) {
    try {
      const s = String(txt || '').replace(/```(json)?/gi, '');
      const i = s.indexOf('{'), j = s.lastIndexOf('}');
      if (i < 0 || j <= i) return null;
      const o = JSON.parse(s.slice(i, j + 1));
      const lectura = typeof o.lectura === 'string' ? o.lectura.trim() : '';
      const preguntas = Array.isArray(o.preguntas) ? o.preguntas.filter((p) => typeof p === 'string' && p.trim().length >= 15 && p.length <= 400).map((p) => p.trim()).slice(0, 3) : [];
      if (lectura.length < 120 || lectura.length > 1600 || preguntas.length < 2) return null;
      return { lectura, preguntas };
    } catch { return null; }
  }
  async function enriquecer(t) {
    if (!hayIA()) throw new Error('SIN_CLAVE');
    const c = t.config, T = t.tema;
    const datos = [t.lectura, ...t.actividades.filter((a) => a.tipo === 'calculo').map((a) => a.enunciado.replace(/<[^>]+>/g, ''))];
    if (t.datos.oni) datos.push(`ONI ${t.datos.oni.temporada} ${t.datos.oni.anio} = ${t.datos.oni.valor} °C (${t.datos.oni.fase}, NOAA CPC).`);
    if (t.datos.sismo) datos.push(`Último sismo del catálogo USGS cargado: M ${t.datos.sismo.mag}, ${t.datos.sismo.fecha}, a ${Math.round(t.datos.sismo.dist)} km de Cartago.`);
    const pedido = `Eres asistente pedagógico de Ciencias Naturales en Cartago (Valle del Cauca, Colombia).
Escribe en español de Colombia, para estudiantes de grado ${c.grado}.º, sobre el tema «${T.nombre}», con profundidad ${DOK[c.dok]}.
Usa SOLO los datos que te doy abajo; no inventes cifras, fechas ni nombres. Si no tienes un dato, no lo pongas.
Devuelve SOLO un JSON válido, sin texto antes ni después, con esta forma exacta:
{"lectura":"texto de 90 a 160 palabras contextualizado en Cartago","preguntas":["pregunta abierta 1","pregunta abierta 2","pregunta abierta 3"]}
Las preguntas deben pedir explicar, argumentar o indagar (no de sí/no).
DATOS:
- ${datos.join('\n- ')}`;
    const r = await IA.redactar(pedido);
    const v = validarIA(r);
    if (!v) throw new Error('La IA no devolvió un JSON válido');
    const nuevo = { ...t, lectura: v.lectura, ia: true, actividades: t.actividades.map((a) => ({ ...a })) };
    const abierta = nuevo.actividades.find((a) => a.tipo === 'abierta');
    if (abierta) { abierta.preguntas = v.preguntas; abierta.ia = true; abierta.titulo = 'Preguntas abiertas'; }
    else nuevo.actividades.push({ tipo: 'abierta', icono: '✍️', comp: 'explicacion', titulo: 'Preguntas abiertas', preguntas: v.preguntas, ia: true, num: nuevo.actividades.length + 1 });
    return nuevo;
  }

  /* -------------------- Exportar -------------------- */
  function descargar(nombre, contenido, tipo) {
    const url = URL.createObjectURL(new Blob(['\ufeff', contenido], { type: tipo }));
    const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const nombreArchivo = (t, ext) => `taller-${t.config.tema}-grado${t.config.grado}.${ext}`;
  function docWord(t) {
    // HTML simple con extensión .doc: Word lo abre; sin SVG complejo (Word no lo dibuja bien) → tabla de datos.
    const d = document.createElement('div');
    d.innerHTML = html(t, { documento: false });
    d.querySelectorAll('svg').forEach((s, i) => {
      const a = t.actividades.filter((x) => x.tipo === 'grafica')[i];
      const tabla = document.createElement('table');
      tabla.innerHTML = a ? `<tr><th>${esc(a.x)}</th><th>${esc(a.y)}</th></tr>${a.pts.map((p, k) => `<tr><td>${esc(a.etq ? a.etq[k] : num(p[0], Number.isInteger(p[0]) ? 0 : 1))}</td><td>${num(p[1], 2)}</td></tr>`).join('')}` : '';
      s.replaceWith(tabla);
    });
    return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Taller</title><style>${CSS_HOJA}</style></head><body>${d.innerHTML}</body></html>`;
  }

  /* -------------------- Interfaz (diálogo; se construye en el primer abrir) -------------------- */
  let dlg = null, actual = null, origen = null;
  const leerPref = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { return {}; } };
  const guardarPref = (p) => { try { localStorage.setItem(LS, JSON.stringify(p)); } catch { /* sin almacenamiento */ } };

  function montar() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'tl-dlg';
    dlg.setAttribute('aria-labelledby', 'tlTitulo');
    dlg.innerHTML = `
      <div class="tl-marco">
        <header class="tl-cab">
          <div><h2 id="tlTitulo">📝 Generador de talleres</h2><p>Talleres bonitos e imprimibles con datos de Cartago, competencias ICFES y rúbrica institucional.</p></div>
          <button type="button" class="tl-cerrar" data-tl="cerrar" aria-label="Cerrar el generador de talleres">✕</button>
        </header>
        <div class="tl-cuerpo">
          <form class="tl-form" autocomplete="off">
            <label class="tl-campo">Tema<select name="tema">${Object.entries(TEMAS).map(([k, v]) => `<option value="${k}">${v.icono} ${v.nombre}</option>`).join('')}</select></label>
            <label class="tl-campo">Grado<select name="grado">${GRADOS.map((g) => `<option value="${g}">${g}.º · ${NOMBRE_GRADO[g]}</option>`).join('')}</select></label>
            <label class="tl-campo">Duración (min)<input name="duracion" type="number" min="30" max="240" step="5" inputmode="numeric"></label>
            <label class="tl-campo">Profundidad (Webb)<select name="dok">${[1, 2, 3, 4].map((d) => `<option value="${d}">${DOK[d]}</option>`).join('')}</select></label>
            <label class="tl-campo">Actividades<input name="n" type="number" min="3" max="10" inputmode="numeric"></label>
            <label class="tl-campo">Institución<input name="institucion" maxlength="80"></label>
            <label class="tl-campo">Docente<input name="docente" maxlength="60" placeholder="Nombre del docente (opcional)"></label>
            <label class="tl-check"><input type="checkbox" name="datosReales"> Incluir datos reales de Cartago</label>
            <label class="tl-check"><input type="checkbox" name="clave"> Clave para el docente (página aparte)</label>
            <div class="tl-botones">
              <button type="submit" class="tl-btn tl-principal">✨ Generar taller</button>
              <button type="button" class="tl-btn" data-tl="ia" hidden>✨ Enriquecer con IA</button>
            </div>
            <p class="tl-estado" role="status" aria-live="polite"></p>
            <p class="tl-nota">🔒 El taller no incluye datos de estudiantes. La IA (si hay clave) solo recibe el tema, el grado y los datos públicos del taller.</p>
          </form>
          <div class="tl-vista">
            <div class="tl-export" role="group" aria-label="Exportar taller">
              <button type="button" class="tl-btn" data-tl="imprimir">🖨️ Imprimir / PDF</button>
              <button type="button" class="tl-btn" data-tl="copiar">📋 Copiar texto</button>
              <button type="button" class="tl-btn" data-tl="html">⬇️ .html</button>
              <button type="button" class="tl-btn" data-tl="doc">⬇️ .doc (Word)</button>
            </div>
            <iframe class="tl-marco-hoja" title="Vista previa del taller"></iframe>
          </div>
        </div>
      </div>`;
    document.body.appendChild(dlg);
    const f = dlg.querySelector('form');
    const estado = (t) => { dlg.querySelector('.tl-estado').textContent = t; };
    f.addEventListener('submit', (e) => { e.preventDefault(); pintar(generar(leerForm())); estado('Taller generado. Revísalo antes de imprimir.'); });
    f.addEventListener('change', () => guardarPref(leerForm()));
    dlg.addEventListener('close', () => { origen?.focus?.(); });
    // Esc también cierra cuando el foco está dentro de la vista previa (iframe).
    dlg.querySelector('iframe').addEventListener('load', (ev) => {
      try { ev.target.contentDocument.addEventListener('keydown', (k) => { if (k.key === 'Escape') dlg.close(); }); } catch { /* sin acceso */ }
    });
    dlg.addEventListener('click', async (e) => {
      if (e.target === dlg) { dlg.close(); return; }
      const b = e.target.closest('[data-tl]'); if (!b) return;
      const acc = b.dataset.tl;
      if (acc === 'cerrar') return dlg.close();
      if (!actual) return;
      if (acc === 'imprimir') { const w = dlg.querySelector('iframe').contentWindow; w.focus(); w.print(); }
      if (acc === 'copiar') { try { await navigator.clipboard.writeText(texto(actual)); estado('📋 Copiado como texto.'); } catch { estado('No se pudo copiar: el navegador bloqueó el portapapeles.'); } }
      if (acc === 'html') { descargar(nombreArchivo(actual, 'html'), html(actual), 'text/html'); estado('⬇️ Descargado .html autónomo.'); }
      if (acc === 'doc') { descargar(nombreArchivo(actual, 'doc'), docWord(actual), 'application/msword'); estado('⬇️ Descargado .doc (ábrelo con Word).'); }
      if (acc === 'ia') {
        b.disabled = true; estado('✨ Pidiendo a la IA una lectura y preguntas nuevas…');
        try { pintar(await enriquecer(actual)); estado('✨ Listo: lectura y preguntas abiertas de la IA. Revísalas antes de usarlas.'); }
        catch (err) { estado(`No se pudo enriquecer con IA (${String(err.message || err).slice(0, 90)}). Se conserva el taller sin IA.`); }
        finally { b.disabled = false; }
      }
    });
    return dlg;
  }
  function leerForm() {
    const f = dlg.querySelector('form'), v = (n) => f.elements[n];
    return { tema: v('tema').value, grado: +v('grado').value, duracion: +v('duracion').value, dok: +v('dok').value, n: +v('n').value, institucion: v('institucion').value, docente: v('docente').value, datosReales: v('datosReales').checked, clave: v('clave').checked };
  }
  function ponerForm(c) {
    const f = dlg.querySelector('form'), v = (n) => f.elements[n];
    v('tema').value = c.tema; v('grado').value = c.grado; v('duracion').value = c.duracion; v('dok').value = c.dok; v('n').value = c.n;
    v('institucion').value = c.institucion; v('docente').value = c.docente; v('datosReales').checked = c.datosReales; v('clave').checked = c.clave;
  }
  function pintar(t) {
    actual = t;
    dlg.querySelector('iframe').srcdoc = html(t);
    dlg.querySelector('[data-tl="ia"]').hidden = !hayIA();
    dlg.classList.add('tl-con-taller');
  }

  /** Abre el generador; `config` (opcional) se aplica y genera de inmediato. */
  function abrir(config) {
    montar();
    origen = document.activeElement;
    const pref = leerPref();
    const c = normalizar({ ...pref, ...(config || {}), semilla: 0 });
    ponerForm(c);
    pintar(generar(c));
    dlg.querySelector('.tl-estado').textContent = config ? `Taller de ${TEMAS[c.tema].nombre} para ${c.grado}.º listo. Ajusta y vuelve a generar si quieres.` : '';
    if (!dlg.open) dlg.showModal();
    dlg.querySelector('select[name="tema"]').focus();
    return actual;
  }
  const cerrar = () => { if (dlg?.open) dlg.close(); };

  return { abrir, cerrar, generar, html, texto, enriquecer, validarIA, TEMAS, ALIAS, M, latexTexto, get actual() { return actual; } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Talleres;
