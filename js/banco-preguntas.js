/* ==========================================================================
   banco-preguntas.js — Banco de preguntas de los juegos educativos
   Cartago Viva 360 IA (Cartago, Valle del Cauca, Colombia)
   --------------------------------------------------------------------------
   QUÉ ES
   Módulo de solo datos (sin lógica de juego) que usan juegos.js y
   juegos-arcade.js: 200 preguntas de selección múltiple tipo Saber 11
   y 60 palabras para el ahorcado, en 7 temas de ciencias de la Tierra,
   clima y gestión del riesgo con contexto de Cartago. Nivel educativo:
   secundaria y primeros semestres de pregrado.

   ESTRUCTURA
   BancoPreguntas.TEMAS     { clave: { nombre, icono, color } }
   BancoPreguntas.PREGUNTAS [{ id, tema, nivel (1 básico, 2 medio, 3 avanzado),
                              competencia ('uso' = uso comprensivo del conocimiento,
                                           'explicacion' = explicación de fenómenos,
                                           'indagacion' = indagación; competencias
                                           de Ciencias Naturales de la prueba Saber 11),
                              contexto ('' o HTML corto: párrafo y tabla pequeña),
                              enunciado, opciones (4), correcta (índice 0..3),
                              explicacion }]
   BancoPreguntas.PALABRAS  [{ palabra (MAYÚSCULAS, con tildes y Ñ), pista, tema,
                              nivel, dato }]
   Las fórmulas van en LaTeX entre \( … \) (KaTeX); en una cadena JS las barras
   invertidas se escriben dobles. Coma decimal en LaTeX: 1{,}5. Las palabras del
   ahorcado no llevan LaTeX.

   FUENTES DE LOS DATOS LOCALES
   - IDEAM: normal de lluvia 1991-2020, estación Palmasola (26100830), Cartago;
     temperatura y humedad, estación Zaragoza-AUT (promedio horario 2005-2023);
     normales 1991-2020 de Manizales (La Nubia) y Bogotá (El Dorado).
   - POMCA del río La Vieja (caudal medio en Cartago) y CVC-Univalle (río Cauca
     en Anacaro).
   - NOAA: Índice Oceánico de El Niño (ONI) y su criterio de episodios.
   - USGS: sismo del Eje Cafetero del 25 de enero de 1999 (magnitud cercana a 6).
   - Ley 1523 de 2012 (Sistema Nacional de Gestión del Riesgo de Desastres).
   Los cálculos usan modelos escolares declarados en cada pregunta
   (Vp = 6,0 km/s y Vs = 3,5 km/s; log10 E = 1,5 M + 4,8; base de nube
   ≈ 125·(T − Td) m; 1 hPa ≈ 9 m). Las tablas marcadas como «ejercicio
   hipotético» son datos didácticos, no mediciones reales.

   CÓMO AGREGAR PREGUNTAS
   1. Copie un objeto de PREGUNTAS y use el siguiente id libre del tema
      (SIS, TEC, CLI, ENS, AGU, RIE, TER + número de 3 cifras).
   2. Escriba exactamente 4 opciones plausibles y de longitud parecida, sin
      «todas/ninguna de las anteriores» ni referencias a letras o posiciones:
      los juegos BARAJAN las opciones.
   3. Ponga en «correcta» el índice (0..3) de la opción correcta y explique en
      1–3 frases por qué lo es y por qué falla el distractor más tentador.
   4. Mantenga el reparto aproximado: 25 % de correctas en cada índice;
      niveles ≈ 40/40/20 %; competencias ≈ 35 % uso, 40 % explicación,
      25 % indagación.
   ========================================================================== */
const BancoPreguntas = (() => {
  const TEMAS = {
    sismos:     { nombre: 'Sismos y ondas',         icono: '🌋', color: '#f97316' },
    tectonica:  { nombre: 'Tectónica de placas',    icono: '🌍', color: '#a78bfa' },
    clima:      { nombre: 'Tiempo y clima',         icono: '⛅', color: '#38bdf8' },
    enso:       { nombre: 'El Niño y La Niña',      icono: '🌊', color: '#ef4444' },
    agua:       { nombre: 'Agua y ríos',            icono: '💧', color: '#2dd4bf' },
    riesgo:     { nombre: 'Gestión del riesgo',     icono: '🚨', color: '#facc15' },
    territorio: { nombre: 'Cartago y su territorio', icono: '🗺️', color: '#4ade80' }
  };

  const PREGUNTAS = [
    // ───────────────────────── SISMOS (36) ─────────────────────────
    { id: 'SIS-001', tema: 'sismos', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Cómo se llama el punto del interior de la Tierra donde se inicia la ruptura que origina un sismo?',
      opciones: [
        'Epicentro',
        'Falla transformante',
        'Hipocentro o foco',
        'Zona de sombra'
      ],
      correcta: 2,
      explicacion: 'El hipocentro (foco) es el punto en profundidad donde comienza la ruptura. El epicentro, el distractor más tentador, es su proyección en la superficie.' },

    { id: 'SIS-002', tema: 'sismos', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué es el epicentro de un sismo?',
      opciones: [
        'El punto de la superficie situado sobre el hipocentro',
        'El punto más profundo que alcanzan las ondas sísmicas en el manto',
        'La estación que registra primero el sismo',
        'El lugar donde siempre hay más daños'
      ],
      correcta: 0,
      explicacion: 'El epicentro es la proyección vertical del foco en la superficie. No siempre es el lugar de más daños: también influyen el tipo de suelo y la calidad de las construcciones.' },

    { id: 'SIS-003', tema: 'sismos', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué instrumento registra el movimiento del suelo durante un sismo?',
      opciones: [
        'Barómetro',
        'Anemómetro',
        'Pluviómetro',
        'Sismógrafo'
      ],
      correcta: 3,
      explicacion: 'El sismógrafo registra en el tiempo las vibraciones del terreno (sismograma). El barómetro mide presión atmosférica, el anemómetro viento y el pluviómetro lluvia.' },

    { id: 'SIS-004', tema: 'sismos', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué las ondas P son las primeras en llegar a una estación sismológica?',
      opciones: [
        'Se producen antes que las ondas S en el foco del sismo',
        'Viajan más rápido que las ondas S y las superficiales',
        'Solo viajan por la superficie terrestre',
        'Tienen mayor amplitud que todas las demás ondas sísmicas'
      ],
      correcta: 1,
      explicacion: 'Todas las ondas salen del foco al mismo tiempo; las P llegan primero porque son las más rápidas. No es que se produzcan antes, y suelen tener menor amplitud que las superficiales.' },

    { id: 'SIS-005', tema: 'sismos', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué tipo de onda es la onda sísmica S?',
      opciones: [
        'Longitudinal: las partículas vibran en la misma dirección de propagación',
        'Superficial: solo recorre la capa más externa de la corteza',
        'Electromagnética: viaja a la velocidad de la luz',
        'Transversal: las partículas vibran perpendiculares a la propagación'
      ],
      correcta: 3,
      explicacion: 'La onda S (secundaria o de cizalla) es transversal. La descripción longitudinal corresponde a la onda P, que comprime y dilata el medio.' },

    { id: 'SIS-006', tema: 'sismos', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Qué propiedad de las ondas S permitió deducir que el núcleo externo de la Tierra es líquido?',
      opciones: [
        'Viajan más rápido dentro de los líquidos',
        'Solo se reflejan en las rocas sólidas',
        'No se propagan a través de los líquidos',
        'Aumentan su amplitud al cruzar agua'
      ],
      correcta: 2,
      explicacion: 'Los líquidos no resisten el corte, así que no transmiten ondas S; su ausencia al otro lado de la Tierra (zona de sombra) reveló el núcleo externo líquido.' },

    { id: 'SIS-007', tema: 'sismos', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué describe la escala de Mercalli modificada?',
      opciones: [
        'La energía liberada en el foco, calculada con una fórmula logarítmica de amplitud',
        'La intensidad: los efectos observados en personas, edificios y terreno',
        'La profundidad del hipocentro expresada en kilómetros',
        'La duración total del movimiento registrado en el suelo'
      ],
      correcta: 1,
      explicacion: 'Mercalli mide intensidad con números romanos según los efectos en cada lugar. La energía liberada en el foco se relaciona con la magnitud, no con la intensidad.' },

    { id: 'SIS-008', tema: 'sismos', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: 'Un sismo tiene una sola magnitud, pero puede tener varias intensidades. ¿Por qué?',
      opciones: [
        'Los efectos cambian con la distancia y el suelo',
        'La magnitud cambia según la hora en que se mida',
        'La intensidad solo puede medirse en el epicentro',
        'La magnitud se da en grados y la intensidad en km'
      ],
      correcta: 0,
      explicacion: 'La magnitud caracteriza el tamaño del sismo en la fuente; la intensidad describe sus efectos en cada sitio, por eso varía de un lugar a otro. No se mide solo en el epicentro.' },

    { id: 'SIS-009', tema: 'sismos', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué las ondas superficiales suelen causar más daño a las edificaciones?',
      opciones: [
        'Tienen mayor amplitud y duración en la superficie',
        'Llegan antes que las ondas P y que las ondas S',
        'Solo se propagan por el interior del núcleo',
        'Viajan más rápido que cualquier otra onda sísmica'
      ],
      correcta: 0,
      explicacion: 'Las ondas superficiales (Love y Rayleigh) se concentran cerca de la superficie, con amplitudes grandes y movimientos prolongados. Son las más lentas y llegan de últimas, no primero.' },

    { id: 'SIS-010', tema: 'sismos', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué sismólogo propuso en 1935 una escala de magnitud basada en la amplitud registrada por los sismógrafos?',
      opciones: [
        'Giuseppe Mercalli',
        'Charles Richter',
        'Alfred Wegener',
        'Harry Hess'
      ],
      correcta: 1,
      explicacion: 'Charles Richter publicó su escala de magnitud en 1935, trabajando con Beno Gutenberg. Mercalli propuso una escala de intensidad basada en efectos observados.' },

    { id: 'SIS-011', tema: 'sismos', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué se dice que la escala de magnitud de Richter es logarítmica?',
      opciones: [
        'Cada unidad más agrega 10 km a la profundidad estimada del foco',
        'Se escribe con números romanos del I al XII',
        'Cada unidad más equivale a una amplitud 10 veces mayor',
        'Solo admite valores enteros entre 1 y 10'
      ],
      correcta: 2,
      explicacion: 'En la escala de Richter, subir una unidad multiplica por 10 la amplitud registrada. Los números romanos son propios de la escala de intensidad de Mercalli.' },

    { id: 'SIS-012', tema: 'sismos', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué después de un sismo fuerte siguen ocurriendo réplicas?',
      opciones: [
        'Las ondas del sismo rebotan en el núcleo y regresan a la superficie',
        'La Luna provoca sismos nuevos esa misma semana',
        'El sismo principal se repite exactamente cada hora',
        'La corteza se reacomoda y libera esfuerzos pendientes'
      ],
      correcta: 3,
      explicacion: 'La ruptura principal cambia los esfuerzos en las rocas vecinas, que se ajustan con sismos menores durante días o meses. Las ondas reflejadas no son sismos nuevos.' },

    { id: 'SIS-013', tema: 'sismos', nivel: 1, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Un grupo quiere saber si la altura de una maqueta influye en cuánto se balancea sobre una mesa vibratoria. ¿Qué debe mantener constante?',
      opciones: [
        'La altura de cada una de las maquetas que se ponen a prueba',
        'La intensidad y la frecuencia de la vibración de la mesa',
        'El número de pisos de cada maqueta del ensayo',
        'El balanceo que se mide en cada una de las pruebas'
      ],
      correcta: 1,
      explicacion: 'La altura es la variable que se cambia a propósito y el balanceo es lo que se mide; la vibración de la mesa debe ser igual en todas las pruebas para que la comparación sea justa.' },

    { id: 'SIS-014', tema: 'sismos', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué Colombia registra actividad sísmica con frecuencia?',
      opciones: [
        'Está ubicada muy cerca de la línea del ecuador',
        'Tiene muchos ríos caudalosos que erosionan y debilitan el suelo del país',
        'Su clima es lluvioso durante buena parte del año',
        'Está en una zona donde interactúan varias placas tectónicas'
      ],
      correcta: 3,
      explicacion: 'En Colombia interactúan las placas de Nazca, Sudamericana y del Caribe y el bloque Panamá-Chocó; su movimiento acumula esfuerzos que se liberan como sismos. La latitud y el clima no causan sismos.' },

    { id: 'SIS-015', tema: 'sismos', nivel: 2, competencia: 'uso',
      contexto: 'Modelo de la pregunta: \\( V_P = 6{,}0\\,\\mathrm{km/s} \\) y \\( V_S = 3{,}5\\,\\mathrm{km/s} \\), ambas constantes en el trayecto.',
      enunciado: 'Una estación registra la onda P y, 10 s después, la onda S. ¿A qué distancia aproximada del hipocentro está la estación?',
      opciones: [
        '84 km',
        '25 km',
        '35 km',
        '60 km'
      ],
      correcta: 0,
      explicacion: '\\( d = \\Delta t\\,\\frac{V_P V_S}{V_P - V_S} = 10\\,\\mathrm{s} \\times 8{,}4\\,\\mathrm{km/s} = 84\\,\\mathrm{km} \\). Multiplicar solo por la velocidad de la onda S (35 km) ignora que la onda P también viaja durante ese tiempo.' },

    { id: 'SIS-016', tema: 'sismos', nivel: 2, competencia: 'indagacion',
      contexto: 'Un grupo registra con el acelerómetro de un celular, puesto sobre el piso, la vibración que produce un compañero al saltar a 1, 2, 4 y 8 m de distancia.',
      enunciado: '¿Qué pregunta de investigación orienta mejor este experimento?',
      opciones: [
        '¿Qué magnitud tendría un sismo producido por el salto?',
        '¿A qué hora del día ocurren más sismos en Cartago?',
        '¿Cómo cambia la amplitud de la vibración con la distancia?',
        '¿Qué tan rápido corre el compañero antes de saltar sobre el piso?'
      ],
      correcta: 2,
      explicacion: 'Se cambia la distancia (variable independiente) y se mide la vibración (dependiente), así que la pregunta relaciona ambas. Un salto no produce un sismo con magnitud tectónica, y la hora no se está variando.' },

    { id: 'SIS-017', tema: 'sismos', nivel: 2, competencia: 'indagacion',
      contexto: '<p>Tres estaciones registraron el mismo sismo. Modelo: \\( V_P = 6{,}0\\,\\mathrm{km/s} \\) y \\( V_S = 3{,}5\\,\\mathrm{km/s} \\), constantes en el trayecto.</p><table><tr><th>Estación</th><th>S − P (s)</th></tr><tr><td>Norte</td><td>5</td></tr><tr><td>Centro</td><td>12</td></tr><tr><td>Sur</td><td>20</td></tr></table>',
      enunciado: '¿Qué estación está más cerca del hipocentro y a qué distancia aproximada?',
      opciones: [
        'La estación Norte, a unos 42 km',
        'La estación Sur, a unos 168 km',
        'La estación Centro, a unos 101 km',
        'La estación Norte, a unos 30 km'
      ],
      correcta: 0,
      explicacion: 'El menor intervalo S − P indica la menor distancia: \\( 5\\,\\mathrm{s} \\times 8{,}4\\,\\mathrm{km/s} = 42\\,\\mathrm{km} \\), con \\( \\frac{V_P V_S}{V_P - V_S} = 8{,}4\\,\\mathrm{km/s} \\). El valor de 30 km sale de usar solo la velocidad de la onda P (\\( 5 \\times 6{,}0 \\)), lo cual no corresponde al intervalo S − P.' },

    { id: 'SIS-018', tema: 'sismos', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué se necesitan al menos tres estaciones para ubicar el epicentro por triangulación?',
      opciones: [
        'Cada estación solo puede detectar un tipo de onda sísmica',
        'La magnitud se obtiene promediando tres valores distintos',
        'Dos circunferencias se cortan en dos puntos; la tercera define uno solo',
        'Una sola estación no puede medir el tiempo de llegada de las ondas sísmicas'
      ],
      correcta: 2,
      explicacion: 'Cada estación da una distancia, es decir, una circunferencia alrededor de ella. Dos circunferencias suelen cortarse en dos puntos; la tercera decide cuál es el epicentro.' },

    { id: 'SIS-019', tema: 'sismos', nivel: 2, competencia: 'uso',
      contexto: 'Usa la relación energía–magnitud \\( \\log_{10}E = 1{,}5M + 4{,}8 \\), con E en julios.',
      enunciado: '¿Cuántas veces más energía libera un sismo de magnitud 7 que uno de magnitud 6?',
      opciones: [
        'Exactamente 10 veces',
        'Unas 31,6 veces',
        'Unas 1,5 veces',
        'Unas 100 veces'
      ],
      correcta: 1,
      explicacion: '\\( \\frac{E_7}{E_6} = 10^{1{,}5 \\times 1} \\approx 31{,}6 \\). El factor 10 corresponde a la amplitud en la escala de Richter, no a la energía.' },

    { id: 'SIS-020', tema: 'sismos', nivel: 3, competencia: 'uso',
      contexto: 'Usa la relación energía–magnitud \\( \\log_{10}E = 1{,}5M + 4{,}8 \\), con E en julios.',
      enunciado: '¿Cuántas veces más energía libera un sismo de magnitud 8 que uno de magnitud 6?',
      opciones: [
        'Unas 63 veces',
        'Unas 100 veces',
        'Unas 10 000 veces',
        'Unas 1 000 veces'
      ],
      correcta: 3,
      explicacion: '\\( \\frac{E_8}{E_6} = 10^{1{,}5 \\times 2} = 10^{3} = 1\\,000 \\). Sumar \\( 31{,}6 + 31{,}6 \\approx 63 \\) es un error: los factores se multiplican, \\( 31{,}6 \\times 31{,}6 \\approx 1\\,000 \\).' },

    { id: 'SIS-021', tema: 'sismos', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: 'Dos sismos de igual magnitud ocurren bajo la misma ciudad: uno a 10 km de profundidad y otro a 140 km. ¿Cuál tiende a sentirse con mayor intensidad en la superficie?',
      opciones: [
        'El de 140 km: a mayor profundidad el sismo libera siempre más energía',
        'Ambos igual, porque la intensidad depende solo de la magnitud',
        'El de 140 km: las ondas S se aceleran al venir de lo profundo',
        'El de 10 km: las ondas recorren menos distancia y se atenúan menos'
      ],
      correcta: 3,
      explicacion: 'Con la misma energía en la fuente, las ondas del sismo superficial pierden menos energía antes de llegar. La intensidad no depende solo de la magnitud: también de la distancia al foco.' },

    { id: 'SIS-022', tema: 'sismos', nivel: 2, competencia: 'uso',
      contexto: 'Bajo el Eje Cafetero ocurren sismos a profundidades de unos 100 a 150 km, asociados a la placa de Nazca que se hunde bajo la placa Sudamericana.',
      enunciado: 'Según la profundidad del foco, ¿cómo se clasifican estos sismos?',
      opciones: [
        'Intermedios (entre unos 70 y 300 km)',
        'Superficiales (menos de unos 70 km)',
        'Profundos (más de unos 300 km bajo la superficie)',
        'Volcánicos, por su origen magmático'
      ],
      correcta: 0,
      explicacion: 'Los sismos se clasifican como superficiales (hasta unos 70 km), intermedios (unos 70–300 km) y profundos (más de 300 km). Los de 100–150 km son intermedios y se relacionan con la placa subducida, no con volcanes.' },

    { id: 'SIS-023', tema: 'sismos', nivel: 2, competencia: 'explicacion',
      contexto: 'Suponga que, durante un sismo, dos barrios de una ciudad a la misma distancia del epicentro sufren daños muy distintos: uno está sobre roca firme y el otro sobre rellenos blandos.',
      enunciado: '¿Qué explicación es más coherente?',
      opciones: [
        'Cada barrio sintió un sismo de magnitud diferente',
        'El suelo blando amplifica la vibración y aumenta la intensidad local',
        'La intensidad depende solo de la distancia al epicentro, no del tipo de suelo',
        'Las ondas P no alcanzaron el barrio sobre roca firme'
      ],
      correcta: 1,
      explicacion: 'Los suelos blandos pueden amplificar las ondas (efecto de sitio), por eso la intensidad cambia en distancias cortas. La magnitud es una sola para todo el sismo.' },

    { id: 'SIS-024', tema: 'sismos', nivel: 2, competencia: 'indagacion',
      contexto: '<p>Datos calculados para varias estaciones de un mismo sismo:</p><table><tr><th>S − P (s)</th><th>Distancia (km)</th></tr><tr><td>5</td><td>42</td></tr><tr><td>10</td><td>84</td></tr><tr><td>15</td><td>126</td></tr></table>',
      enunciado: '¿Qué relación muestran los datos?',
      opciones: [
        'La distancia disminuye cuando S − P aumenta',
        'La distancia crece con el cuadrado del intervalo S − P',
        'La distancia es directamente proporcional a S − P',
        'No hay ninguna relación entre las variables'
      ],
      correcta: 2,
      explicacion: 'Al duplicar S − P (5 a 10 s) la distancia se duplica (42 a 84 km); el cociente es constante (8,4 km/s). Si creciera con el cuadrado, al duplicar S − P la distancia se cuadruplicaría.' },

    { id: 'SIS-025', tema: 'sismos', nivel: 2, competencia: 'indagacion',
      contexto: 'Para estudiar el efecto del suelo, un grupo coloca la misma maqueta sobre una bandeja con gelatina y luego sobre arena compacta, y aplica la misma vibración.',
      enunciado: '¿Cuál es la variable independiente del experimento?',
      opciones: [
        'La maqueta utilizada en las pruebas',
        'La vibración aplicada por la mesa',
        'El tipo de material de la base',
        'El balanceo medido en la maqueta'
      ],
      correcta: 2,
      explicacion: 'La variable independiente es la que el grupo cambia a propósito: el material de la base. La vibración y la maqueta se mantienen constantes, y el balanceo es la variable dependiente.' },

    { id: 'SIS-026', tema: 'sismos', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué un suelo arenoso saturado de agua puede licuarse (perder resistencia) durante un sismo?',
      opciones: [
        'La vibración eleva la presión del agua entre los granos y estos pierden contacto',
        'El calor de la ruptura funde la arena y la convierte en roca fundida',
        'El agua se evapora con la energía del sismo y deja huecos que colapsan',
        'La arena se congela por la caída brusca de la presión atmosférica'
      ],
      correcta: 0,
      explicacion: 'Al vibrar, los granos tienden a compactarse y el agua de los poros queda presionada; los granos dejan de apoyarse unos en otros y el suelo fluye. No hay fusión ni evaporación.' },

    { id: 'SIS-027', tema: 'sismos', nivel: 2, competencia: 'uso',
      contexto: 'Modelo de la pregunta: \\( V_P = 6{,}0\\,\\mathrm{km/s} \\) y \\( V_S = 3{,}5\\,\\mathrm{km/s} \\), ambas constantes en el trayecto.',
      enunciado: 'Una estación está a 42 km del hipocentro. ¿Qué intervalo S − P se espera?',
      opciones: [
        '7 s',
        '12 s',
        '19 s',
        '5 s'
      ],
      correcta: 3,
      explicacion: '\\( t_P = \\frac{42}{6{,}0} = 7\\,\\mathrm{s} \\) y \\( t_S = \\frac{42}{3{,}5} = 12\\,\\mathrm{s} \\), luego \\( t_S - t_P = 5\\,\\mathrm{s} \\). Responder 7 s o 12 s confunde un tiempo de viaje con la diferencia entre ambos.' },

    { id: 'SIS-028', tema: 'sismos', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué un sistema de alerta sísmica temprana puede avisar unos segundos antes del movimiento fuerte?',
      opciones: [
        'Predice con precisión el día y la hora exactos del siguiente sismo de la región',
        'Detecta ondas P cerca del foco y su aviso viaja más rápido que las ondas S',
        'Mide el aumento de temperatura del suelo antes de la ruptura',
        'Detecta las réplicas, que siempre llegan antes que el sismo principal'
      ],
      correcta: 1,
      explicacion: 'Los sensores cercanos al foco registran las primeras ondas y la señal de telecomunicaciones llega antes que las ondas S y superficiales a sitios lejanos. Hoy no es posible predecir día y hora de un sismo.' },

    { id: 'SIS-029', tema: 'sismos', nivel: 2, competencia: 'indagacion',
      contexto: '<p>Ejercicio escolar hipotético: desplazamiento máximo de maquetas en una mesa vibratoria con la misma vibración.</p><table><tr><th>Altura (cm)</th><th>Desplazamiento (cm)</th></tr><tr><td>20</td><td>1,0</td></tr><tr><td>40</td><td>2,1</td></tr><tr><td>60</td><td>3,2</td></tr></table>',
      enunciado: '¿Qué conclusión es válida solo con estos datos?',
      opciones: [
        'Todos los edificios altos colapsan durante un sismo real',
        'En este montaje, a mayor altura hubo mayor desplazamiento',
        'La altura de la maqueta no influye en el desplazamiento',
        'El desplazamiento depende solo del material de la maqueta'
      ],
      correcta: 1,
      explicacion: 'Los datos muestran una tendencia creciente en ese montaje. Generalizar a edificios reales (que todos colapsan) va más allá de la evidencia, y el material no fue una variable estudiada.' },

    { id: 'SIS-030', tema: 'sismos', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué es incorrecto decir que un sismo de magnitud 6 «tuvo intensidad 6»?',
      opciones: [
        'Una mide el tamaño en la fuente; la otra, los efectos',
        'La intensidad de un sismo siempre es mayor que su magnitud',
        'La magnitud solo se puede medir en el epicentro del sismo',
        'La intensidad se expresa en julios y la magnitud en grados'
      ],
      correcta: 0,
      explicacion: 'La magnitud describe el tamaño del sismo en la fuente; la intensidad, los efectos en un lugar concreto, y puede ser mayor o menor según el sitio. Ninguna de las dos se expresa en julios.' },

    { id: 'SIS-031', tema: 'sismos', nivel: 3, competencia: 'uso',
      contexto: 'Usa la relación energía–magnitud \\( \\log_{10}E = 1{,}5M + 4{,}8 \\), con E en julios.',
      enunciado: '¿Qué energía aproximada libera un sismo de magnitud 6?',
      opciones: [
        '\\( 2{,}0 \\times 10^{12}\\,\\mathrm{J} \\)',
        '\\( 1{,}4 \\times 10^{14}\\,\\mathrm{J} \\)',
        '\\( 13{,}8\\,\\mathrm{J} \\)',
        '\\( 6{,}3 \\times 10^{13}\\,\\mathrm{J} \\)'
      ],
      correcta: 3,
      explicacion: '\\( \\log_{10}E = 1{,}5 \\times 6 + 4{,}8 = 13{,}8 \\), luego \\( E = 10^{13{,}8} \\approx 6{,}3 \\times 10^{13}\\,\\mathrm{J} \\). Responder 13,8 J confunde el logaritmo con la energía; \\( 2{,}0 \\times 10^{12}\\,\\mathrm{J} \\) corresponde a magnitud 5.' },

    { id: 'SIS-032', tema: 'sismos', nivel: 3, competencia: 'uso',
      contexto: 'Un sismo tiene su foco a 120 km de profundidad. Una estación está en la superficie, a 50 km del epicentro. Trayectoria recta. Modelo de la pregunta: \\( V_P = 6{,}0\\,\\mathrm{km/s} \\) y \\( V_S = 3{,}5\\,\\mathrm{km/s} \\), ambas constantes en el trayecto.',
      enunciado: '¿A qué distancia del foco está la estación y qué intervalo S − P se espera?',
      opciones: [
        '170 km y unos 20,2 s',
        '130 km y unos 21,7 s',
        '130 km y unos 15,5 s',
        '70 km y unos 8,3 s'
      ],
      correcta: 2,
      explicacion: 'Por Pitágoras, \\( d = \\sqrt{120^2 + 50^2} = 130\\,\\mathrm{km} \\) y \\( t_S - t_P = d\\left(\\frac{1}{V_S} - \\frac{1}{V_P}\\right) \\approx 15{,}5\\,\\mathrm{s} \\). Sumar \\( 120 + 50 = 170\\,\\mathrm{km} \\) ignora que profundidad y distancia horizontal son perpendiculares.' },

    { id: 'SIS-033', tema: 'sismos', nivel: 3, competencia: 'uso',
      contexto: 'Usa la relación energía–magnitud \\( \\log_{10}E = 1{,}5M + 4{,}8 \\), con E en julios.',
      enunciado: '¿Cuánta energía más libera aproximadamente un sismo de magnitud 6,2 que uno de magnitud 6,0?',
      opciones: [
        'Un 2 % más',
        'Unas 31,6 veces más',
        'Unas 1,2 veces más',
        'Cerca del doble'
      ],
      correcta: 3,
      explicacion: '\\( \\frac{E_{6{,}2}}{E_{6{,}0}} = 10^{1{,}5 \\times 0{,}2} = 10^{0{,}3} \\approx 2{,}0 \\): casi el doble. Pensar que 0,2 de diferencia es «poco» (2 % o 1,2 veces) olvida que la escala es logarítmica.' },

    { id: 'SIS-034', tema: 'sismos', nivel: 3, competencia: 'indagacion',
      contexto: 'Para un sismo superficial, las circunferencias de distancia de las estaciones Norte y Sur se cortan en dos puntos, X e Y. La estación Centro está a 40 km de X y a 90 km de Y, y registró S − P = 11 s. Modelo: \\( V_P = 6{,}0\\,\\mathrm{km/s} \\) y \\( V_S = 3{,}5\\,\\mathrm{km/s} \\), constantes en el trayecto.',
      enunciado: '¿Dónde está el epicentro?',
      opciones: [
        'En X, el punto más cercano a la estación Centro',
        'En ninguno: hace falta una cuarta estación',
        'En Y: la estación Centro queda a unos 92 km',
        'En el punto medio entre los puntos X e Y'
      ],
      correcta: 2,
      explicacion: 'Con 11 s, la estación Centro está a unos \\( 11 \\times 8{,}4 \\approx 92\\,\\mathrm{km} \\) del epicentro, valor compatible con Y (90 km) y no con X (40 km). La tercera estación basta para decidir.' },

    { id: 'SIS-035', tema: 'sismos', nivel: 3, competencia: 'explicacion',
      contexto: 'Al estudiar sismos lejanos se observa que las ondas P atraviesan el centro de la Tierra pero se desvían, y que las ondas S no aparecen en estaciones situadas al otro lado del planeta.',
      enunciado: '¿Qué modelo del interior explica mejor ambas observaciones?',
      opciones: [
        'Un núcleo externo líquido que desvía las P y no deja pasar las S',
        'Una Tierra completamente sólida y de composición homogénea en todas sus capas',
        'Un núcleo hueco lleno de gases a muy alta presión',
        'Un manto totalmente líquido sobre un núcleo sólido'
      ],
      correcta: 0,
      explicacion: 'Un cambio brusco de material refracta las ondas P, y un medio líquido bloquea las S. Si la Tierra fuera sólida y homogénea las S llegarían a todas partes; el manto se comporta como sólido para las ondas S.' },

    { id: 'SIS-036', tema: 'sismos', nivel: 3, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Un grupo afirma que «los sismos ocurren más en los días calurosos». ¿Qué procedimiento permite poner a prueba la afirmación?',
      opciones: [
        'Preguntar a varios vecinos si recuerdan sismos en días calurosos',
        'Cruzar un catálogo sísmico de años con la temperatura diaria',
        'Registrar la temperatura del día en que ocurra el próximo sismo',
        'Revisar las noticias de los sismos más destructivos de la historia'
      ],
      correcta: 1,
      explicacion: 'Probar la afirmación exige muchos datos sistemáticos y comparables durante un periodo largo. Los recuerdos o las noticias están sesgados, y un solo caso no permite comparar.' },

    // ───────────────────────── TECTONICA (28) ─────────────────────────
    { id: 'TEC-001', tema: 'tectonica', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Quién propuso a comienzos del siglo XX la hipótesis de la deriva continental?',
      opciones: [
        'Harry Hess',
        'Charles Richter',
        'Alfred Wegener',
        'Gilbert Walker'
      ],
      correcta: 2,
      explicacion: 'Alfred Wegener presentó la deriva continental en 1912 y la desarrolló en su libro de 1915. Harry Hess propuso décadas después (hacia 1962) la expansión del fondo oceánico.' },

    { id: 'TEC-002', tema: 'tectonica', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Cuál fue una de las evidencias que usó Wegener para apoyar la deriva continental?',
      opciones: [
        'Las mediciones con GPS del movimiento actual de los continentes del planeta',
        'El encaje de las costas de Sudamérica y África y sus fósiles comunes',
        'Los registros de los sismógrafos digitales de todo el planeta',
        'Las imágenes satelitales del relieve del fondo oceánico'
      ],
      correcta: 1,
      explicacion: 'Wegener usó el encaje de las costas, fósiles y rocas similares en continentes separados y climas antiguos. El GPS, los sismógrafos digitales y los satélites son muy posteriores a su época.' },

    { id: 'TEC-003', tema: 'tectonica', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué es la litosfera?',
      opciones: [
        'La capa líquida que forma el núcleo externo de la Tierra, bajo el manto',
        'La capa de gases que rodea al planeta y lo protege',
        'El conjunto de todas las aguas dulces y saladas del planeta',
        'La capa rígida formada por la corteza y la parte superior del manto'
      ],
      correcta: 3,
      explicacion: 'La litosfera es la capa externa rígida (corteza más manto superior) y está dividida en placas. La capa de gases es la atmósfera y el conjunto de aguas es la hidrosfera.' },

    { id: 'TEC-004', tema: 'tectonica', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Cómo se llama el proceso en el que una placa tectónica se hunde bajo otra?',
      opciones: [
        'Subducción',
        'Expansión del fondo oceánico',
        'Deriva continental',
        'Meteorización'
      ],
      correcta: 0,
      explicacion: 'En la subducción una placa, normalmente oceánica y más densa, desciende hacia el manto bajo otra. La expansión del fondo oceánico es el proceso opuesto: creación de corteza en las dorsales.' },

    { id: 'TEC-005', tema: 'tectonica', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué tipo de límite se forma donde dos placas tectónicas se separan?',
      opciones: [
        'Convergente',
        'Transformante',
        'De subducción',
        'Divergente'
      ],
      correcta: 3,
      explicacion: 'En un límite divergente las placas se alejan y asciende material del manto (por ejemplo, en las dorsales). En los convergentes se acercan, y en los transformantes se deslizan lateralmente.' },

    { id: 'TEC-006', tema: 'tectonica', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué placas tectónicas interactúan en el territorio colombiano?',
      opciones: [
        'Pacífica, Euroasiática y Africana',
        'Indoaustraliana, Antártica y de Cocos',
        'Nazca, Sudamericana y del Caribe',
        'Norteamericana, Filipina y Arábiga'
      ],
      correcta: 2,
      explicacion: 'En Colombia interactúan las placas de Nazca, Sudamericana y del Caribe, además del bloque Panamá-Chocó. Las otras combinaciones corresponden a placas lejanas o que no confluyen en el país.' },

    { id: 'TEC-007', tema: 'tectonica', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Qué procesos se consideran motores importantes del movimiento de las placas?',
      opciones: [
        'La convección del manto y el hundimiento de la placa que subduce',
        'La rotación de la Luna alrededor de la Tierra, que arrastra la corteza',
        'Los vientos alisios que soplan sobre los océanos',
        'Las corrientes de los grandes ríos de los continentes'
      ],
      correcta: 0,
      explicacion: 'El calor interno produce corrientes lentas en el manto y la placa que se hunde «tira» del resto de la placa. Ni la Luna, ni los vientos, ni los ríos tienen fuerza suficiente para mover placas.' },

    { id: 'TEC-008', tema: 'tectonica', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué la placa oceánica de Nazca se hunde bajo la placa Sudamericana y no al revés?',
      opciones: [
        'La placa Sudamericana es más delgada y más pesada',
        'La litosfera oceánica es más densa que la continental',
        'La placa de Nazca es más antigua que la Tierra',
        'El agua del océano empuja a los continentes hacia abajo'
      ],
      correcta: 1,
      explicacion: 'La litosfera oceánica, de rocas basálticas, es más densa que la continental, por eso es la que se hunde. La placa continental es más gruesa y menos densa, y flota mejor sobre el manto.' },

    { id: 'TEC-009', tema: 'tectonica', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué el Cinturón de Fuego del Pacífico concentra tantos volcanes y sismos?',
      opciones: [
        'Allí la Tierra está más cerca del Sol',
        'Lo bordean muchas zonas de subducción',
        'Sus aguas son las más cálidas del planeta',
        'Allí el núcleo está más cerca de la superficie'
      ],
      correcta: 1,
      explicacion: 'Alrededor del Pacífico varias placas oceánicas se hunden bajo otras, lo que produce sismos y magma. La temperatura del mar o la distancia al Sol no generan volcanes.' },

    { id: 'TEC-010', tema: 'tectonica', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué científico propuso hacia 1962 la expansión del fondo oceánico?',
      opciones: [
        'Alfred Wegener',
        'Giuseppe Mercalli',
        'Harry Hess',
        'Jacob Bjerknes'
      ],
      correcta: 2,
      explicacion: 'Harry Hess propuso que en las dorsales se crea nueva corteza oceánica que se aleja hacia los lados, lo que dio el mecanismo que le faltaba a la idea de Wegener.' },

    { id: 'TEC-011', tema: 'tectonica', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Qué relación hay entre la cordillera de los Andes y la tectónica de placas?',
      opciones: [
        'Se levantó por la convergencia y subducción de Nazca bajo Sudamérica',
        'Se formó por la erosión de los ríos que bajan desde el centro hacia el Pacífico',
        'Es el resultado de la separación de dos placas continentales',
        'Se originó por el impacto de un gran meteorito en el pasado'
      ],
      correcta: 0,
      explicacion: 'La convergencia de la placa de Nazca con la Sudamericana comprime y levanta el borde del continente y alimenta volcanes. Los ríos desgastan el relieve, pero no lo levantan.' },

    { id: 'TEC-012', tema: 'tectonica', nivel: 2, competencia: 'uso',
      contexto: 'Suponga que la placa de Nazca converge con Sudamérica a una velocidad constante de 6 cm/año.',
      enunciado: '¿Cuánto avanzaría en 1 000 000 de años?',
      opciones: [
        '6 km',
        '600 km',
        '0,6 km',
        '60 km'
      ],
      correcta: 3,
      explicacion: '\\( 6\\,\\text{cm/año} \\times 10^{6}\\,\\text{años} = 6 \\times 10^{6}\\,\\mathrm{cm} = 60\\,\\mathrm{km} \\). Los distractores salen de errores al convertir centímetros a kilómetros (1 km = 100 000 cm).' },

    { id: 'TEC-013', tema: 'tectonica', nivel: 2, competencia: 'indagacion',
      contexto: '',
      enunciado: '¿Qué medición permite comprobar de forma más directa que los continentes se mueven hoy?',
      opciones: [
        'Comparar mapas dibujados a mano en siglos distintos',
        'Medir por años la posición de estaciones GPS en roca',
        'Observar si la forma de las costas cambia en una semana',
        'Contar cuántos sismos ocurren en un mes en un país'
      ],
      correcta: 1,
      explicacion: 'Las estaciones GPS miden desplazamientos de milímetros a centímetros por año, del orden del movimiento de las placas. Los mapas antiguos tienen errores mucho mayores que unos pocos centímetros por año.' },

    { id: 'TEC-014', tema: 'tectonica', nivel: 2, competencia: 'explicacion',
      contexto: 'En las rocas del fondo oceánico hay franjas con magnetización normal e invertida que se repiten de forma simétrica a ambos lados de las dorsales.',
      enunciado: '¿Qué idea apoya esta observación?',
      opciones: [
        'Los continentes y el fondo del océano permanecen siempre fijos',
        'El campo magnético de la Tierra nunca ha invertido su polaridad en la historia',
        'En la dorsal se forma corteza nueva que se aleja hacia ambos lados',
        'Las rocas más antiguas del océano están justo en la dorsal'
      ],
      correcta: 2,
      explicacion: 'La roca nueva «graba» la polaridad magnética de su momento al enfriarse y luego se separa hacia ambos lados, por eso las franjas son simétricas. Las rocas más antiguas están lejos de la dorsal, no en ella.' },

    { id: 'TEC-015', tema: 'tectonica', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué en el fondo oceánico las rocas son más jóvenes cerca de las dorsales y más antiguas lejos de ellas?',
      opciones: [
        'El magma sale en la dorsal, se enfría y esa corteza se aleja con el tiempo',
        'Las rocas antiguas se hunden justo en el centro de las dorsales y desaparecen',
        'Los sedimentos de los ríos rejuvenecen las rocas más lejanas',
        'Los sismos convierten las rocas viejas del fondo en rocas nuevas'
      ],
      correcta: 0,
      explicacion: 'Cada nueva porción de corteza se forma en la dorsal y empuja a las anteriores hacia afuera, así que la edad aumenta con la distancia. En el centro de la dorsal no se hunde roca: allí se crea.' },

    { id: 'TEC-016', tema: 'tectonica', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué junto a una zona de subducción se forma una fosa oceánica profunda?',
      opciones: [
        'La erosión de los grandes ríos excava allí el fondo del mar',
        'El agua salada disuelve lentamente las rocas del fondo',
        'Allí las placas se separan y se abre un valle submarino',
        'La placa que se hunde dobla el fondo marino hacia abajo'
      ],
      correcta: 3,
      explicacion: 'Al descender bajo la otra placa, la litosfera oceánica se curva y forma una depresión alargada y profunda. Si las placas se separaran se formaría una dorsal, no una fosa.' },

    { id: 'TEC-017', tema: 'tectonica', nivel: 2, competencia: 'indagacion',
      contexto: '<p>Ejercicio hipotético: velocidades de estaciones GPS medidas respecto al interior estable del continente.</p><table><tr><th>Estación</th><th>Distancia a la costa (km)</th><th>Velocidad hacia el este (cm/año)</th></tr><tr><td>1</td><td>20</td><td>2,0</td></tr><tr><td>2</td><td>150</td><td>1,0</td></tr><tr><td>3</td><td>400</td><td>0,4</td></tr></table>',
      enunciado: '¿Qué hipótesis es coherente con los datos?',
      opciones: [
        'Las tres estaciones están sobre una placa rígida que no se deforma',
        'Las mediciones son erróneas porque deberían ser todas iguales',
        'El continente se está moviendo hacia el océano Pacífico',
        'La corteza se deforma: el empuje disminuye al alejarse de la costa'
      ],
      correcta: 3,
      explicacion: 'La velocidad disminuye con la distancia a la costa, lo que indica que el borde del continente se comprime por el empuje de la placa que subduce. Si la placa fuera rígida, todas las estaciones se moverían igual.' },

    { id: 'TEC-018', tema: 'tectonica', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué los volcanes de un arco volcánico aparecen tierra adentro, a cierta distancia de la fosa, y no en la fosa misma?',
      opciones: [
        'En la fosa el agua del mar apaga el magma antes de salir',
        'La placa que baja libera agua que funde el manto de encima',
        'Los volcanes solo se forman donde dos placas se separan',
        'En la fosa no hay rocas, solo agua y sedimentos sueltos'
      ],
      correcta: 1,
      explicacion: 'Cuando la placa alcanza suficiente profundidad libera agua que reduce el punto de fusión del manto, y el magma asciende lejos de la fosa. Los volcanes también existen en límites divergentes, pero no es el caso de un arco.' },

    { id: 'TEC-019', tema: 'tectonica', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué en una falla transformante, como la de San Andrés en California, no se forman volcanes?',
      opciones: [
        'Porque el agua del mar cercano enfría y apaga los volcanes que intentan formarse',
        'Porque en California las rocas de la corteza son demasiado jóvenes',
        'Las placas se deslizan de lado: ninguna se hunde ni se separa para generar magma',
        'Porque la corteza es tan gruesa allí que ningún sismo logra romperla'
      ],
      correcta: 2,
      explicacion: 'El magma se produce sobre todo donde una placa se hunde o donde las placas se separan; en un límite transformante no ocurre ninguna de las dos cosas. Allí sí hay sismos fuertes, aunque no volcanes.' },

    { id: 'TEC-020', tema: 'tectonica', nivel: 2, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Muchos geólogos de la época de Wegener rechazaron la deriva continental. ¿Qué le faltaba principalmente a su hipótesis?',
      opciones: [
        'Un mecanismo convincente que explicara cómo se mueven los continentes',
        'Evidencias de fósiles iguales en continentes que hoy están separados por océanos',
        'Mapas que mostraran el contorno de las costas de los continentes',
        'Datos sobre climas antiguos registrados en las rocas'
      ],
      correcta: 0,
      explicacion: 'Wegener reunió evidencias (fósiles, costas, climas antiguos), pero no explicó qué fuerza movía los continentes. La expansión del fondo oceánico y la convección del manto aportaron después ese mecanismo.' },

    { id: 'TEC-021', tema: 'tectonica', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Qué ocurre en un límite convergente entre dos placas continentales?',
      opciones: [
        'Se forma una dorsal que produce nueva corteza oceánica entre ambas placas',
        'Una placa continental subduce fácilmente hasta el núcleo',
        'Las placas se deslizan sin generar sismos ni relieve',
        'La corteza se pliega y engrosa, y se forman grandes cordilleras'
      ],
      correcta: 3,
      explicacion: 'Las dos placas continentales son poco densas y ninguna se hunde con facilidad, así que la corteza se comprime, se pliega y se eleva (como en el Himalaya). Las dorsales son de límites divergentes.' },

    { id: 'TEC-022', tema: 'tectonica', nivel: 2, competencia: 'uso',
      contexto: 'Suponga que dos estaciones situadas a ambos lados de una dorsal se separan a un ritmo constante de 2,5 cm/año.',
      enunciado: '¿Cuántos años tardarían en separarse 1 km más?',
      opciones: [
        '40 000 años',
        '4 000 años',
        '400 000 años',
        '2 500 años'
      ],
      correcta: 0,
      explicacion: '1 km = 100 000 cm y \\( \\frac{100\\,000\\,\\mathrm{cm}}{2{,}5\\,\\text{cm/año}} = 40\\,000\\,\\text{años} \\). Usar 1 km = 10 000 cm lleva al error de 4 000 años.' },

    { id: 'TEC-023', tema: 'tectonica', nivel: 3, competencia: 'indagacion',
      contexto: '<p>Ejercicio hipotético: sismos registrados a lo largo de un perfil perpendicular a una fosa oceánica.</p><table><tr><th>Distancia desde la fosa (km)</th><th>Profundidad del foco (km)</th></tr><tr><td>50</td><td>20</td></tr><tr><td>150</td><td>60</td></tr><tr><td>300</td><td>120</td></tr></table>',
      enunciado: '¿Qué interpretación es más coherente con los datos?',
      opciones: [
        'Los sismos se hacen más superficiales a medida que se alejan de la fosa oceánica',
        'Los focos dibujan una placa que desciende inclinada bajo el continente',
        'La placa se mueve horizontalmente sin hundirse en el manto',
        'Los sismos se deben a volcanes situados sobre la fosa'
      ],
      correcta: 1,
      explicacion: 'La profundidad aumenta de forma regular con la distancia a la fosa: los focos marcan una placa inclinada que se hunde (zona de Wadati-Benioff). Si la placa se moviera horizontalmente, la profundidad no cambiaría.' },

    { id: 'TEC-024', tema: 'tectonica', nivel: 3, competencia: 'uso',
      contexto: 'En una zona de subducción, los focos de los sismos muestran que la placa desciende 120 km en profundidad a lo largo de 300 km de distancia horizontal.',
      enunciado: '¿Qué ángulo aproximado de inclinación tiene la placa respecto a la horizontal?',
      opciones: [
        'Unos 68°',
        'Unos 24°',
        'Unos 22°',
        'Unos 40°'
      ],
      correcta: 2,
      explicacion: '\\( \\tan\\theta = \\frac{120}{300} = 0{,}4 \\), luego \\( \\theta \\approx 21{,}8^{\\circ} \\approx 22^{\\circ} \\). El valor de 68° es el complemento (ángulo con la vertical) y 24° sale de usar el seno en lugar de la tangente.' },

    { id: 'TEC-025', tema: 'tectonica', nivel: 3, competencia: 'explicacion',
      contexto: '',
      enunciado: 'Si la placa de Nazca subduce de forma continua a unos 5–6 cm/año, ¿por qué los sismos no ocurren de manera continua y suave?',
      opciones: [
        'El contacto entre placas se traba, acumula esfuerzo y lo libera de golpe',
        'Las placas solo se mueven durante los sismos y luego se detienen',
        'Una velocidad de pocos centímetros por año no alcanza a producir esfuerzos',
        'Los sismos dependen de la atracción lunar y no del movimiento de placas'
      ],
      correcta: 0,
      explicacion: 'La fricción traba el contacto entre placas mientras el movimiento continúa; la deformación se acumula durante años y se libera en segundos. Las placas no se detienen entre sismos: se mueven de forma continua.' },

    { id: 'TEC-026', tema: 'tectonica', nivel: 3, competencia: 'indagacion',
      contexto: 'Un grupo calienta desde abajo una olla con agua y aserrín para modelar la convección del manto terrestre.',
      enunciado: '¿Cuál es una limitación importante de este modelo?',
      opciones: [
        'El agua no se puede calentar con una fuente colocada debajo de la olla',
        'El manto es roca sólida que fluye muy lento, no un líquido de movimiento rápido',
        'El aserrín impide ver el movimiento del agua dentro de la olla durante el ensayo',
        'En el manto real no existen diferencias de temperatura'
      ],
      correcta: 1,
      explicacion: 'El modelo muestra bien que el material caliente sube y el frío baja, pero el manto es sólido y se deforma a escala de millones de años. En el manto sí hay diferencias de temperatura: son el motor de la convección.' },

    { id: 'TEC-027', tema: 'tectonica', nivel: 3, competencia: 'explicacion',
      contexto: 'En las islas Hawái los volcanes activos están en un extremo de la cadena y las islas son cada vez más antiguas hacia el noroeste.',
      enunciado: '¿Qué explica mejor este patrón?',
      opciones: [
        'El punto caliente se desplaza y la placa permanece quieta',
        'Todas las islas se formaron a la vez y se erosionaron distinto',
        'La placa se mueve sobre un punto caliente fijo en el manto',
        'La cadena es un límite divergente entre dos placas'
      ],
      correcta: 2,
      explicacion: 'La placa Pacífica se desplaza sobre una fuente de magma casi fija; cada isla se aleja y se apaga, y nace otra sobre el punto caliente. Si todas se hubieran formado a la vez, no habría una secuencia ordenada de edades.' },

    { id: 'TEC-028', tema: 'tectonica', nivel: 3, competencia: 'uso',
      contexto: 'Una estación GPS se desplaza 4,5 cm en 9 meses, a velocidad constante.',
      enunciado: '¿Cuál es su velocidad en cm/año y en km por millón de años?',
      opciones: [
        '0,5 cm/año, es decir, 5 km por millón de años',
        '6 cm/año, es decir, 6 km por millón de años',
        '4,5 cm/año, es decir, 45 km por millón de años',
        '6 cm/año, es decir, 60 km por millón de años'
      ],
      correcta: 3,
      explicacion: '\\( v = \\frac{4{,}5\\,\\mathrm{cm}}{0{,}75\\,\\text{año}} = 6\\,\\text{cm/año} \\), y \\( 6\\,\\mathrm{cm} \\times 10^{6} = 6 \\times 10^{6}\\,\\mathrm{cm} = 60\\,\\mathrm{km} \\). El valor de 0,5 cm es lo que avanza en un mes, no en un año.' },

    // ───────────────────────── CLIMA (34) ─────────────────────────
    { id: 'CLI-001', tema: 'clima', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Cuál es la diferencia entre tiempo atmosférico y clima?',
      opciones: [
        'El tiempo se mide en las ciudades y el clima solo en las zonas rurales del país',
        'El tiempo es el estado en un momento; el clima, el promedio de muchos años',
        'El clima cambia cada hora y el tiempo cambia cada treinta años',
        'Son sinónimos que los meteorólogos usan de forma indistinta'
      ],
      correcta: 1,
      explicacion: 'El tiempo describe la atmósfera en un lugar y momento (hoy llueve); el clima resume su comportamiento durante décadas. La confusión más común es tratarlos como sinónimos.' },

    { id: 'CLI-002', tema: 'clima', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué instrumento mide la cantidad de lluvia caída?',
      opciones: [
        'Pluviómetro',
        'Higrómetro',
        'Barómetro',
        'Termohigrómetro'
      ],
      correcta: 0,
      explicacion: 'El pluviómetro recoge la lluvia y la expresa en milímetros. El higrómetro mide la humedad del aire, el termohigrómetro humedad y temperatura, y el barómetro la presión.' },

    { id: 'CLI-003', tema: 'clima', nivel: 1, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Un estudiante pone dos vasos iguales con la misma cantidad de agua, uno al sol y otro a la sombra, y mide el nivel cada día. ¿Qué está investigando?',
      opciones: [
        'El efecto de la lluvia sobre el nivel del agua',
        'La presión atmosférica de cada uno de los sitios',
        'La cantidad de sal disuelta en el agua de cada vaso',
        'El efecto de la radiación solar en la evaporación'
      ],
      correcta: 3,
      explicacion: 'La única diferencia entre los vasos es la exposición al Sol, y lo que se mide es cuánta agua se pierde por evaporación. La lluvia no es la variable que se cambia.' },

    { id: 'CLI-004', tema: 'clima', nivel: 1, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Un grupo quiere saber si en Cartago llueve más en la mañana o en la tarde. ¿Qué datos debe recoger?',
      opciones: [
        'La lluvia total de un solo día del mes de abril en la ciudad',
        'La temperatura máxima de cada mes del año',
        'La lluvia registrada hora por hora durante muchos días',
        'La humedad del aire medida en un único momento'
      ],
      correcta: 2,
      explicacion: 'Para comparar mañana y tarde se necesitan datos por horas y de muchos días, que muestren el patrón típico. Un solo día o un único dato pueden ser casos excepcionales.' },

    { id: 'CLI-005', tema: 'clima', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué la temperatura del aire suele disminuir al subir una montaña?',
      opciones: [
        'Las cumbres están más lejos del Sol que los valles y reciben menos luz',
        'El aire que asciende se expande al bajar la presión y se enfría',
        'En lo alto siempre sopla viento frío que llega del polo',
        'La nieve de las cumbres enfría todo el aire del país'
      ],
      correcta: 1,
      explicacion: 'La troposfera se calienta desde la superficie y el aire que sube se expande y se enfría. La diferencia de distancia al Sol entre un valle y una cumbre es despreciable.' },

    { id: 'CLI-006', tema: 'clima', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué casi todas las nubes y lluvias ocurren en la troposfera?',
      opciones: [
        'Contiene casi todo el vapor de agua y en ella el aire sube y se mezcla',
        'Es la capa más caliente de toda la atmósfera, de lejos',
        'En ella está la capa de ozono, que produce las gotas de lluvia de las nubes',
        'Es la capa más alejada de la superficie y de la radiación'
      ],
      correcta: 0,
      explicacion: 'La troposfera es la capa más baja: recibe el vapor que se evapora de la superficie y tiene movimientos verticales que lo enfrían y condensan. La capa de ozono está en la estratosfera.' },

    { id: 'CLI-007', tema: 'clima', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Qué es el efecto invernadero natural?',
      opciones: [
        'La capa de ozono refleja hacia el espacio toda la luz que llega del Sol',
        'Las nubes impiden que entre a la Tierra cualquier radiación solar',
        'El calor del núcleo terrestre calienta directamente la atmósfera',
        'Ciertos gases, como el CO₂, retienen parte del calor que emite el suelo'
      ],
      correcta: 3,
      explicacion: 'Los gases de efecto invernadero absorben y reemiten parte de la radiación infrarroja de la superficie, lo que mantiene el planeta templado. La capa de ozono filtra radiación ultravioleta, no refleja toda la luz.' },

    { id: 'CLI-008', tema: 'clima', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué en las madrugadas despejadas suele aparecer rocío sobre el pasto?',
      opciones: [
        'El pasto fabrica agua nueva por medio de la fotosíntesis de la noche',
        'La lluvia de la tarde anterior queda suspendida en el aire hasta el amanecer',
        'El pasto se enfría hasta el punto de rocío y el vapor se condensa sobre él',
        'La Luna atrae el vapor de agua del aire hacia el suelo durante la noche'
      ],
      correcta: 2,
      explicacion: 'De noche el pasto pierde calor por radiación; cuando su superficie alcanza el punto de rocío, el aire en contacto se satura y el vapor se condensa. La fotosíntesis no ocurre sin luz.' },

    { id: 'CLI-009', tema: 'clima', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué se forman nubes cuando el aire húmedo asciende?',
      opciones: [
        'Se enfría hasta su punto de rocío y el vapor se condensa',
        'Se calienta y el vapor de agua se convierte directamente en hielo',
        'Pierde todo su oxígeno a medida que sube',
        'Choca con la capa de ozono y se humedece'
      ],
      correcta: 0,
      explicacion: 'Al subir, el aire se expande y se enfría; cuando alcanza el punto de rocío el vapor se condensa en gotitas que forman la nube. El aire que asciende se enfría, no se calienta.' },

    { id: 'CLI-010', tema: 'clima', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué un cumulonimbo puede producir granizo incluso en un lugar cálido como Cartago?',
      opciones: [
        'El suelo caliente congela las gotas de lluvia justo antes de tocarlo',
        'El granizo viene arrastrado por el viento desde los nevados y páramos cercanos',
        'Sus corrientes ascendentes llevan las gotas a gran altura, donde se congelan',
        'Se forma cuando dos nubes de lluvia chocan entre sí con fuerza'
      ],
      correcta: 2,
      explicacion: 'Los cumulonimbos crecen varios kilómetros y su parte alta está bajo cero; las corrientes ascendentes mantienen el hielo allí hasta que pesa demasiado y cae. Un suelo caliente derretiría el granizo, no lo formaría.' },

    { id: 'CLI-011', tema: 'clima', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué instrumento indica la dirección de la que viene el viento?',
      opciones: [
        'Anemómetro',
        'Veleta',
        'Pluviómetro',
        'Termómetro'
      ],
      correcta: 1,
      explicacion: 'La veleta se orienta según la dirección del viento. El anemómetro, el distractor más cercano, mide su velocidad, no su dirección.' },

    { id: 'CLI-012', tema: 'clima', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué se usan unos 30 años de datos para describir el clima de un lugar?',
      opciones: [
        'Porque los instrumentos tardan 30 años en quedar bien calibrados',
        'Porque el clima solo cambia cada 30 años exactos',
        'Porque no se permite publicar promedios de menos años',
        'Para promediar la variación natural de un año a otro'
      ],
      correcta: 3,
      explicacion: 'Un año puede ser muy seco o muy lluvioso (por ejemplo, por El Niño o La Niña); 30 años de datos suavizan esas variaciones. Por eso se usan normales como 1991-2020.' },

    { id: 'CLI-013', tema: 'clima', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué institución colombiana produce la información oficial de hidrología, meteorología y estudios ambientales?',
      opciones: [
        'La NOAA',
        'El IDEAM',
        'El USGS',
        'La UNGRD'
      ],
      correcta: 1,
      explicacion: 'El IDEAM es el Instituto de Hidrología, Meteorología y Estudios Ambientales de Colombia. La NOAA y el USGS son agencias de Estados Unidos y la UNGRD coordina la gestión del riesgo.' },

    { id: 'CLI-014', tema: 'clima', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué llueve tanto en la Zona de Convergencia Intertropical (ZCIT)?',
      opciones: [
        'Allí el aire desciende desde lo alto y se calienta al bajar',
        'Allí el mar es más frío y el aire se vuelve más húmedo',
        'Los alisios convergen y el aire húmedo sube y se enfría',
        'La presión es muy alta y el viento casi no sopla'
      ],
      correcta: 2,
      explicacion: 'Donde convergen los alisios de ambos hemisferios el aire no tiene a dónde ir sino hacia arriba; al subir se enfría y se condensa. El aire que desciende y se calienta produce tiempo seco.' },

    { id: 'CLI-015', tema: 'clima', nivel: 2, competencia: 'uso',
      contexto: 'Regla práctica: la base de las nubes de convección está a unos \\( h \\approx 125\\,(T - T_d) \\) metros sobre el terreno, con T y \\( T_d \\) en °C (\\( T_d \\) = punto de rocío).',
      enunciado: 'A las 2 p. m. en Cartago la temperatura es 30 °C y el punto de rocío 22 °C. ¿A qué altura sobre el terreno estará aproximadamente la base de las nubes?',
      opciones: [
        '2 750 m',
        '6 500 m',
        '8 m',
        '1 000 m'
      ],
      correcta: 3,
      explicacion: '\\( h \\approx 125 \\times (30 - 22) = 125 \\times 8 = 1\\,000\\,\\mathrm{m} \\) sobre el terreno. Responder 8 m olvida multiplicar por 125, y 2 750 m usa solo el punto de rocío (\\( 125 \\times 22 \\)).' },

    { id: 'CLI-016', tema: 'clima', nivel: 3, competencia: 'uso',
      contexto: 'Regla práctica: la base de las nubes de convección está a unos \\( h \\approx 125\\,(T - T_d) \\) metros sobre el terreno, con T y \\( T_d \\) en °C (\\( T_d \\) = punto de rocío).',
      enunciado: 'En Cartago (terreno a 917 m de altitud) la temperatura es 32,8 °C y el punto de rocío 20,8 °C. ¿A qué altitud sobre el nivel del mar quedaría la base de las nubes?',
      opciones: [
        'Unos 2 417 m',
        'Unos 1 500 m',
        'Unos 583 m',
        'Unos 4 100 m'
      ],
      correcta: 0,
      explicacion: 'Sobre el terreno: \\( 125 \\times (32{,}8 - 20{,}8) = 1\\,500\\,\\mathrm{m} \\); sobre el nivel del mar: \\( 1\\,500 + 917 = 2\\,417\\,\\mathrm{m} \\). Responder 1 500 m olvida sumar la altitud del terreno.' },

    { id: 'CLI-017', tema: 'clima', nivel: 2, competencia: 'explicacion',
      contexto: '<p>Lluvia normal 1991-2020, estación Palmasola (IDEAM 26100830), Cartago: total anual ≈ 1 468 mm.</p><table><tr><th>Mes</th><th>Lluvia (mm)</th></tr><tr><td>Enero</td><td>79,6</td></tr><tr><td>Abril</td><td>196,6</td></tr><tr><td>Agosto</td><td>87,0</td></tr><tr><td>Noviembre</td><td>149,6</td></tr></table>',
      enunciado: '¿Por qué en Cartago hay dos temporadas de lluvia al año (régimen bimodal)?',
      opciones: [
        'El río Cauca se desborda dos veces al año y eso genera la lluvia en el valle',
        'La ZCIT pasa sobre la región dos veces al año en su desplazamiento',
        'La Luna tiene dos fases principales que controlan las lluvias',
        'Los vientos del Caribe y del Pacífico se alternan cada semana'
      ],
      correcta: 1,
      explicacion: 'La ZCIT se desplaza hacia el norte y luego hacia el sur siguiendo al Sol y cruza la región Andina dos veces al año, de ahí los picos de abril y noviembre. Los desbordes de los ríos son consecuencia de la lluvia, no su causa.' },

    { id: 'CLI-018', tema: 'clima', nivel: 2, competencia: 'indagacion',
      contexto: '<p>Lluvia normal 1991-2020, estación Palmasola (IDEAM 26100830), Cartago: total anual ≈ 1 468 mm.</p><table><tr><th>Mes</th><th>Lluvia (mm)</th></tr><tr><td>Enero</td><td>79,6</td></tr><tr><td>Abril</td><td>196,6</td></tr><tr><td>Agosto</td><td>87,0</td></tr><tr><td>Noviembre</td><td>149,6</td></tr></table>',
      enunciado: '¿Cuántos milímetros más llueve en promedio en abril que en enero?',
      opciones: [
        '117,0 mm',
        '109,6 mm',
        '276,2 mm',
        '70,0 mm'
      ],
      correcta: 0,
      explicacion: '\\( 196{,}6 - 79{,}6 = 117{,}0\\,\\mathrm{mm} \\). El valor 109,6 mm compara abril con agosto y 276,2 mm suma los dos meses en lugar de restarlos.' },

    { id: 'CLI-019', tema: 'clima', nivel: 2, competencia: 'uso',
      contexto: 'La lluvia normal anual en la estación Palmasola (Cartago) es de unos 1 468 mm.',
      enunciado: '¿Cuántos litros de agua caen en un año, en promedio, sobre un techo horizontal de 1 m²?',
      opciones: [
        '14,68 L',
        '146,8 L',
        '1 468 L',
        '1,468 L'
      ],
      correcta: 2,
      explicacion: '1 mm de lluvia sobre 1 m² equivale a 0,001 m³ = 1 L, así que 1 468 mm dan 1 468 L. Los demás valores son errores de conversión de unidades.' },

    { id: 'CLI-020', tema: 'clima', nivel: 2, competencia: 'indagacion',
      contexto: '<table><tr><th>Ciudad (estación IDEAM)</th><th>Altitud (m)</th><th>Temperatura media (°C)</th></tr><tr><td>Cartago (Zaragoza-AUT)</td><td>917</td><td>24,3</td></tr><tr><td>Manizales (La Nubia)</td><td>2 104</td><td>17,3</td></tr><tr><td>Bogotá (El Dorado)</td><td>2 547</td><td>13,9</td></tr></table><p>Cartago: promedio horario 2005-2023; Manizales y Bogotá: normales 1991-2020.</p>',
      enunciado: '¿Qué conclusión apoyan los datos?',
      opciones: [
        'A mayor altitud, mayor temperatura media',
        'La temperatura media no depende de la altitud',
        'Bogotá es la más cálida por ser la capital',
        'A mayor altitud, menor temperatura media'
      ],
      correcta: 3,
      explicacion: 'La ciudad más baja (Cartago) es la más cálida y la más alta (Bogotá) la más fría: la temperatura media disminuye con la altitud. Los datos no muestran ningún efecto de ser capital.' },

    { id: 'CLI-021', tema: 'clima', nivel: 3, competencia: 'indagacion',
      contexto: '<table><tr><th>Ciudad (estación IDEAM)</th><th>Altitud (m)</th><th>Temperatura media (°C)</th></tr><tr><td>Cartago (Zaragoza-AUT)</td><td>917</td><td>24,3</td></tr><tr><td>Manizales (La Nubia)</td><td>2 104</td><td>17,3</td></tr><tr><td>Bogotá (El Dorado)</td><td>2 547</td><td>13,9</td></tr></table><p>Cartago: promedio horario 2005-2023; Manizales y Bogotá: normales 1991-2020.</p>',
      enunciado: '¿Cuánto disminuye en promedio la temperatura media por cada kilómetro de ascenso entre Cartago y Bogotá?',
      opciones: [
        'Unos 6,4 °C por km',
        'Unos 10,4 °C por km',
        'Unos 4,1 °C por km',
        'Unos 0,16 °C por km'
      ],
      correcta: 0,
      explicacion: '\\( \\frac{24{,}3 - 13{,}9}{2{,}547 - 0{,}917} = \\frac{10{,}4\\,{}^{\\circ}\\mathrm{C}}{1{,}63\\,\\mathrm{km}} \\approx 6{,}4\\,{}^{\\circ}\\mathrm{C/km} \\). El valor 10,4 °C no divide por la diferencia de altitud y 4,1 °C/km divide por la altitud total de Bogotá.' },

    { id: 'CLI-022', tema: 'clima', nivel: 2, competencia: 'explicacion',
      contexto: 'En un día medio de septiembre de 2026 en Cartago, la mínima fue 19,9 °C hacia las 6 a. m. y la máxima 32,8 °C hacia las 2 p. m.',
      enunciado: '¿Por qué la máxima ocurre a media tarde y no al mediodía, cuando el Sol está más alto?',
      opciones: [
        'A las 2 p. m. el Sol está más alto en el cielo que al mediodía',
        'Las nubes de la mañana enfrían el aire hasta las 2 p. m. exactas',
        'Hasta media tarde el suelo y el aire siguen ganando más calor del que pierden',
        'El reloj oficial de Colombia está adelantado dos horas respecto a la hora solar'
      ],
      correcta: 2,
      explicacion: 'Después del mediodía la radiación solar disminuye, pero sigue superando la pérdida de calor, así que la temperatura sigue subiendo unas horas. El Sol alcanza su mayor altura cerca del mediodía solar, no a las 2 p. m.' },

    { id: 'CLI-023', tema: 'clima', nivel: 2, competencia: 'uso',
      contexto: 'En un día medio de septiembre de 2026 en Cartago, la mínima fue 19,9 °C (6 a. m.) y la máxima 32,8 °C (2 p. m.).',
      enunciado: '¿Cuál fue la amplitud térmica (oscilación) de ese día?',
      opciones: [
        '52,7 °C',
        '26,4 °C',
        '6,5 °C',
        '12,9 °C'
      ],
      correcta: 3,
      explicacion: 'Amplitud = máxima − mínima: \\( 32{,}8 - 19{,}9 = 12{,}9\\,{}^{\\circ}\\mathrm{C} \\). El valor 26,4 °C es el promedio de las dos temperaturas, no la oscilación.' },

    { id: 'CLI-024', tema: 'clima', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué en una noche despejada la temperatura mínima suele ser más baja que en una noche nublada?',
      opciones: [
        'Las nubes producen su propio calor durante toda la noche',
        'Sin nubes, la superficie pierde más calor por radiación hacia el espacio',
        'Sin nubes llega más luz de la Luna, y esa luz enfría el aire cerca del suelo',
        'En las noches despejadas sopla siempre un viento polar'
      ],
      correcta: 1,
      explicacion: 'Las nubes absorben y devuelven parte de la radiación infrarroja que emite el suelo; sin ellas, ese calor escapa y el suelo se enfría más. Las nubes no generan calor propio.' },

    { id: 'CLI-025', tema: 'clima', nivel: 2, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Un grupo quiere comparar la temperatura del aire sobre el pasto y sobre el asfalto del colegio. ¿Qué diseño es más adecuado?',
      opciones: [
        'Medir el pasto en la mañana y el asfalto en la tarde del mismo día',
        'Usar un termómetro distinto en cada sitio y medir una sola vez',
        'Medir solo sobre el asfalto y suponer el valor sobre el pasto',
        'Termómetros iguales, a igual altura y a las mismas horas'
      ],
      correcta: 3,
      explicacion: 'Para atribuir la diferencia al tipo de superficie hay que controlar las demás variables: instrumento, altura y hora, y repetir medidas. Medir a horas distintas mezcla el efecto de la superficie con el ciclo diario.' },

    { id: 'CLI-026', tema: 'clima', nivel: 2, competencia: 'uso',
      contexto: 'La humedad relativa media de Cartago es de 74,8 % (IDEAM, estación Zaragoza-AUT, 2005-2023).',
      enunciado: '¿Qué significa este valor?',
      opciones: [
        'El 74,8 % de los gases del aire de Cartago es vapor de agua',
        'En Cartago llueve el 74,8 % de los días del año',
        'El aire tiene cerca de 3/4 del vapor que admite a esa temperatura',
        'El 74,8 % del suelo del municipio permanece húmedo'
      ],
      correcta: 2,
      explicacion: 'La humedad relativa compara el vapor presente con el máximo que el aire podría contener a esa temperatura. El vapor de agua es una fracción pequeña de los gases del aire, nunca el 74,8 %.' },

    { id: 'CLI-027', tema: 'clima', nivel: 3, competencia: 'explicacion',
      contexto: 'Regla práctica: la base de las nubes de convección está a unos \\( h \\approx 125\\,(T - T_d) \\) metros sobre el terreno, con T y \\( T_d \\) en °C (\\( T_d \\) = punto de rocío).',
      enunciado: '¿Por qué la diferencia entre la temperatura y el punto de rocío permite estimar la altura de la base de las nubes?',
      opciones: [
        'El punto de rocío aumenta con la altura hasta alcanzar la temperatura del aire',
        'Al subir, la temperatura del aire baja más rápido que su punto de rocío hasta igualarse',
        'Las nubes se forman siempre a 125 m sobre el terreno, sin importar el día',
        'El punto de rocío mide directamente la presión dentro de la nube'
      ],
      correcta: 1,
      explicacion: 'El aire no saturado que asciende se enfría cerca de 10 °C/km, mientras su punto de rocío baja unos 2 °C/km; la diferencia se cierra a unos 8 °C/km, es decir, 1 °C cada 125 m. El punto de rocío no aumenta al subir.' },

    { id: 'CLI-028', tema: 'clima', nivel: 2, competencia: 'indagacion',
      contexto: '<p>Ejercicio hipotético: lecturas de un barómetro escolar en Cartago.</p><table><tr><th>Hora</th><th>Presión (hPa)</th></tr><tr><td>12:00 m.</td><td>912</td></tr><tr><td>1:30 p. m.</td><td>909</td></tr><tr><td>3:00 p. m.</td><td>906</td></tr></table>',
      enunciado: 'Si la caída es mayor que la variación diaria habitual, ¿qué predicción es más razonable?',
      opciones: [
        'Posible llegada de tiempo inestable, con nubes y lluvia',
        'Tiempo despejado y estable durante el resto del día y la noche',
        'Un aumento de la altitud del colegio durante la tarde',
        'Una falla segura del barómetro que debe desecharse'
      ],
      correcta: 0,
      explicacion: 'Una caída marcada y sostenida de la presión suele acompañar aire ascendente y tiempo inestable. La presión alta y en aumento se asocia más bien con tiempo estable.' },

    { id: 'CLI-029', tema: 'clima', nivel: 2, competencia: 'uso',
      contexto: 'Cerca de la superficie, la presión disminuye aproximadamente 1 hPa por cada 9 m de ascenso. Al nivel del mar la presión media es de 1 013 hPa.',
      enunciado: '¿Qué presión aproximada se esperaría en Cartago, a 917 m de altitud?',
      opciones: [
        'Unos 1 115 hPa',
        'Unos 96 hPa',
        'Unos 1 004 hPa',
        'Unos 911 hPa'
      ],
      correcta: 3,
      explicacion: '\\( \\frac{917\\,\\mathrm{m}}{9\\,\\mathrm{m/hPa}} \\approx 102\\,\\mathrm{hPa} \\) menos: \\( 1\\,013 - 102 \\approx 911\\,\\mathrm{hPa} \\), cerca de los 910 hPa típicos de Cartago. Sumar en lugar de restar (1 115 hPa) olvida que la presión baja con la altura.' },

    { id: 'CLI-030', tema: 'clima', nivel: 3, competencia: 'explicacion',
      contexto: 'En Bogotá (2 547 m) el agua hierve a menos de 100 °C.',
      enunciado: '¿Por qué ocurre esto?',
      opciones: [
        'La presión del aire es menor y el agua alcanza antes la presión de vapor necesaria',
        'El aire de Bogotá tiene menos oxígeno, que es indispensable para que el agua hierva',
        'El agua de Bogotá tiene más sales disueltas que la de otras ciudades',
        'La gravedad en la montaña es mucho menor que al nivel del mar'
      ],
      correcta: 0,
      explicacion: 'El agua hierve cuando su presión de vapor iguala la presión exterior; con menos presión eso ocurre a menor temperatura. El oxígeno no interviene en la ebullición, y las sales elevan (no bajan) el punto de ebullición.' },

    { id: 'CLI-031', tema: 'clima', nivel: 2, competencia: 'indagacion',
      contexto: '<p>Lluvia normal 1991-2020, estación Palmasola (IDEAM 26100830), Cartago: total anual ≈ 1 468 mm.</p><table><tr><th>Mes</th><th>Lluvia (mm)</th></tr><tr><td>Enero</td><td>79,6</td></tr><tr><td>Abril</td><td>196,6</td></tr><tr><td>Agosto</td><td>87,0</td></tr><tr><td>Noviembre</td><td>149,6</td></tr></table>',
      enunciado: '¿Qué porcentaje aproximado de la lluvia anual cae en abril?',
      opciones: [
        'Cerca del 20 %',
        'Cerca del 7 %',
        'Cerca del 13 %',
        'Cerca del 75 %'
      ],
      correcta: 2,
      explicacion: '\\( \\frac{196{,}6}{1\\,468} \\approx 0{,}134 \\), es decir, cerca del 13 %. El valor 7 sale de dividir al revés (\\( \\frac{1\\,468}{196{,}6} \\approx 7{,}5 \\)), que indica cuántas veces cabe abril en el total, no un porcentaje.' },

    { id: 'CLI-032', tema: 'clima', nivel: 3, competencia: 'indagacion',
      contexto: '<table><tr><th>Ciudad (estación IDEAM)</th><th>Altitud (m)</th><th>Temperatura media (°C)</th></tr><tr><td>Cartago (Zaragoza-AUT)</td><td>917</td><td>24,3</td></tr><tr><td>Manizales (La Nubia)</td><td>2 104</td><td>17,3</td></tr><tr><td>Bogotá (El Dorado)</td><td>2 547</td><td>13,9</td></tr></table><p>Cartago: promedio horario 2005-2023; Manizales y Bogotá: normales 1991-2020.</p>',
      enunciado: 'Un estudiante quiere comparar las temperaturas de las tres ciudades. ¿Qué precaución debe tener?',
      opciones: [
        'Ninguna, porque los datos oficiales no tienen incertidumbre',
        'Los periodos de registro difieren: la comparación es aproximada',
        'Debe descartar Manizales por estar en otro departamento',
        'Debe sumar las temperaturas antes de compararlas'
      ],
      correcta: 1,
      explicacion: 'Cartago tiene un promedio 2005-2023 de una estación automática y las otras ciudades normales 1991-2020; la diferencia de periodos puede introducir pequeñas diferencias. Todo dato medido tiene incertidumbre.' },

    { id: 'CLI-033', tema: 'clima', nivel: 3, competencia: 'explicacion',
      contexto: 'Ejercicio hipotético: a la misma hora, un termómetro en un parque arborizado marca 29 °C y otro en un parqueadero de asfalto, a pocas cuadras, marca 34 °C.',
      enunciado: '¿Qué explicación es más coherente con esta diferencia?',
      opciones: [
        'El parqueadero está a una altitud mucho menor que el parque',
        'Los árboles producen corrientes de aire polar en el parque',
        'El parqueadero recibe más horas de Sol al día que el parque',
        'El asfalto acumula calor y las plantas enfrían al evaporar agua'
      ],
      correcta: 3,
      explicacion: 'El asfalto oscuro absorbe mucha radiación y la libera como calor, mientras las plantas usan energía en la evapotranspiración; es el mecanismo de las islas de calor urbanas. A pocas cuadras, la altitud y las horas de Sol son prácticamente iguales.' },

    { id: 'CLI-034', tema: 'clima', nivel: 3, competencia: 'indagacion',
      contexto: '<table><tr><th>Ciudad (estación IDEAM)</th><th>Altitud (m)</th><th>Temperatura media (°C)</th></tr><tr><td>Cartago (Zaragoza-AUT)</td><td>917</td><td>24,3</td></tr><tr><td>Manizales (La Nubia)</td><td>2 104</td><td>17,3</td></tr><tr><td>Bogotá (El Dorado)</td><td>2 547</td><td>13,9</td></tr></table><p>Cartago: promedio horario 2005-2023; Manizales y Bogotá: normales 1991-2020.</p>',
      enunciado: 'Con un gradiente estándar de 6,5 °C por km, ¿qué temperatura media se predice para Manizales a partir de los datos de Cartago, y cómo se compara con el valor medido?',
      opciones: [
        'Unos 10,6 °C, cerca de 6,7 °C por debajo del valor medido',
        'Unos 30,0 °C, porque la temperatura sube con la altitud',
        'Unos 16,6 °C, cerca de 0,7 °C por debajo del valor medido',
        'Unos 17,3 °C exactos, porque el modelo es perfecto'
      ],
      correcta: 2,
      explicacion: '\\( \\Delta h = 2\\,104 - 917 = 1\\,187\\,\\mathrm{m} \\) y \\( 24{,}3 - 6{,}5 \\times 1{,}187 \\approx 16{,}6\\,{}^{\\circ}\\mathrm{C} \\), frente a 17,3 °C medidos. El valor 10,6 °C usa la altitud total de Manizales en lugar de la diferencia de altitud.' },

    // ───────────────────────── ENSO (26) ─────────────────────────
    { id: 'ENS-001', tema: 'enso', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué es El Niño?',
      opciones: [
        'Un calentamiento anómalo del Pacífico tropical central y oriental',
        'Un enfriamiento anómalo del océano Atlántico norte',
        'Una tormenta tropical que llega a Colombia cada diciembre desde el Caribe',
        'Un viento frío que baja de los Andes hacia los valles'
      ],
      correcta: 0,
      explicacion: 'El Niño es la fase cálida del ciclo ENSO: el mar del Pacífico tropical central y oriental se calienta más de lo normal durante varios meses. No es una tormenta ni un viento local.' },

    { id: 'ENS-002', tema: 'enso', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué es La Niña?',
      opciones: [
        'Un calentamiento del mar Caribe causado por los huracanes',
        'Un enfriamiento anómalo del Pacífico tropical central y oriental',
        'Una corriente cálida que recorre el océano Índico',
        'Una temporada seca que se repite todos los años en enero en toda Colombia'
      ],
      correcta: 1,
      explicacion: 'La Niña es la fase fría del ciclo ENSO, con aguas más frías de lo normal en el Pacífico tropical central y oriental. No ocurre todos los años ni en un mes fijo.' },

    { id: 'ENS-003', tema: 'enso', nivel: 1, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Para saber si el océano Pacífico tropical está más caliente de lo normal, ¿qué deben comparar los científicos?',
      opciones: [
        'La temperatura del mar de hoy con la que tenía el mismo lugar ayer',
        'La temperatura del aire en Cartago con la de Bogotá',
        'La cantidad de peces que se pescaron en un solo día',
        'La temperatura actual del mar con su promedio de muchos años'
      ],
      correcta: 3,
      explicacion: '«Más caliente de lo normal» es una anomalía: la diferencia con el promedio de referencia, como hace el ONI de El Niño–Oscilación del Sur (ENSO). Comparar con el día anterior solo muestra variaciones de corto plazo.' },

    { id: 'ENS-004', tema: 'enso', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: 'En la región Andina de Colombia, ¿qué efecto tiende a tener El Niño?',
      opciones: [
        'Menos lluvia y temperaturas más altas de lo normal',
        'Más lluvia, crecientes y deslizamientos frecuentes',
        'Nevadas frecuentes en las ciudades de los valles',
        'Ningún efecto apreciable en el clima colombiano'
      ],
      correcta: 0,
      explicacion: 'Según el IDEAM, El Niño tiende a reducir la lluvia y elevar la temperatura en la región Andina. Más lluvia, crecientes y deslizamientos son efectos típicos de La Niña.' },

    { id: 'ENS-005', tema: 'enso', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: 'En la región Andina de Colombia, ¿qué efecto tiende a tener La Niña?',
      opciones: [
        'Sequías intensas e incendios forestales',
        'Temperaturas bajo cero en los valles',
        'Más lluvia, crecientes y deslizamientos',
        'Disminución del caudal de todos los ríos'
      ],
      correcta: 2,
      explicacion: 'La Niña tiende a aumentar las lluvias en la región Andina, con más crecientes y deslizamientos (IDEAM). Las sequías y los incendios se asocian más con El Niño.' },

    { id: 'ENS-006', tema: 'enso', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿De dónde viene el nombre «El Niño»?',
      opciones: [
        'Un científico lo bautizó así en honor a su hijo menor, nacido en Perú',
        'Pescadores de Perú notaban aguas cálidas cerca de la Navidad',
        'Se descubrió durante un proyecto de un colegio de primaria',
        'Se llama así porque cada episodio dura muy pocos días'
      ],
      correcta: 1,
      explicacion: 'Los pescadores de la costa peruana llamaron «El Niño» (por el Niño Jesús) a las aguas cálidas que aparecían hacia diciembre. Los episodios duran meses, no días.' },

    { id: 'ENS-007', tema: 'enso', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué índice usa la NOAA para identificar condiciones de El Niño o La Niña?',
      opciones: [
        'El índice de calidad del aire (ICA)',
        'La escala de Mercalli modificada',
        'El índice de radiación ultravioleta',
        'El Índice Oceánico de El Niño (ONI)'
      ],
      correcta: 3,
      explicacion: 'El ONI es el promedio móvil de tres meses de la anomalía de temperatura del mar en la región Niño 3.4. Mercalli mide intensidad sísmica y el ICA calidad del aire.' },

    { id: 'ENS-008', tema: 'enso', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Qué ocurre con los vientos alisios del Pacífico tropical durante El Niño?',
      opciones: [
        'Se fortalecen y empujan el agua cálida hacia Asia y Oceanía',
        'Cambian de dirección y soplan de norte a sur',
        'Se debilitan y el agua cálida avanza hacia el este',
        'Desaparecen por completo durante diez años'
      ],
      correcta: 2,
      explicacion: 'Con El Niño los alisios (que soplan de este a oeste) se debilitan y el agua cálida acumulada en el oeste se extiende hacia el centro y el este. Alisios más fuertes son característicos de La Niña.' },

    { id: 'ENS-009', tema: 'enso', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué un fenómeno del océano Pacífico puede cambiar las lluvias en Cartago?',
      opciones: [
        'El agua del Pacífico llega hasta Cartago por el río Cauca y sus afluentes',
        'Modifica la circulación de la atmósfera, que conecta regiones lejanas',
        'Las olas del Pacífico mueven las placas que están bajo Cartago',
        'No tiene relación: solo afecta a los países de la costa'
      ],
      correcta: 1,
      explicacion: 'Los cambios en la temperatura del mar alteran dónde sube el aire y dónde llueve, y la atmósfera transmite esos cambios a grandes distancias (teleconexiones). El río Cauca no recibe agua del Pacífico.' },

    { id: 'ENS-010', tema: 'enso', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Cómo se llama la fase en la que el Pacífico tropical no está ni en El Niño ni en La Niña?',
      opciones: [
        'Neutral',
        'Monzón',
        'Veranillo',
        'Equinoccio'
      ],
      correcta: 0,
      explicacion: 'Cuando el ONI está entre −0,5 y +0,5 °C se habla de condiciones neutrales. Un veranillo es un periodo seco corto dentro de la temporada de lluvias, no una fase del ENSO.' },

    { id: 'ENS-011', tema: 'enso', nivel: 2, competencia: 'indagacion',
      contexto: '<p>Criterio de la NOAA: hay un episodio de El Niño cuando el ONI es ≥ +0,5 °C durante al menos 5 trimestres móviles consecutivos (y de La Niña cuando es ≤ −0,5 °C).</p><table><tr><th>Trimestre</th><th>DEF</th><th>EFM</th><th>FMA</th><th>MAM</th><th>AMJ</th><th>MJJ</th></tr><tr><td>ONI (°C)</td><td>+0,3</td><td>+0,6</td><td>+0,8</td><td>+1,0</td><td>+1,1</td><td>+1,2</td></tr></table><p>Valores de un ejercicio hipotético.</p>',
      enunciado: '¿Qué se concluye de esta serie?',
      opciones: [
        'Se cumple el criterio de un episodio de La Niña',
        'No se cumple: solo hay cuatro trimestres sobre el umbral',
        'No se puede concluir porque el ONI mide la lluvia',
        'Se cumple el criterio de un episodio de El Niño'
      ],
      correcta: 3,
      explicacion: 'De EFM a MJJ hay cinco trimestres consecutivos con ONI ≥ +0,5 °C, así que se cumple el criterio. DEF (+0,3) no cuenta, pero los cinco siguientes sí; el ONI mide temperatura del mar, no lluvia.' },

    { id: 'ENS-012', tema: 'enso', nivel: 2, competencia: 'uso',
      contexto: 'El ONI del trimestre septiembre-octubre-noviembre (SON) de 2026 fue +2,73 °C.',
      enunciado: '¿Qué indica este valor?',
      opciones: [
        'Condiciones de El Niño muy intensas',
        'Condiciones de La Niña fuertes',
        'Condiciones neutrales del Pacífico',
        'Un error, pues el ONI nunca pasa de 1'
      ],
      correcta: 0,
      explicacion: 'Un ONI de +0,5 °C o más indica El Niño; por encima de +2,0 °C se suele hablar de un evento muy fuerte (clasificación de uso común, no un umbral oficial). La Niña corresponde a valores negativos.' },

    { id: 'ENS-013', tema: 'enso', nivel: 2, competencia: 'explicacion',
      contexto: 'El ONI de SON 2026 fue +2,73 °C, un El Niño muy fuerte.',
      enunciado: '¿Qué medida es más coherente para Cartago en los meses siguientes?',
      opciones: [
        'Preparar albergues por crecientes súbitas del río Cauca y del río La Vieja',
        'Suspender el monitoreo de quebradas y laderas',
        'Ahorrar agua y prevenir incendios de la cobertura vegetal',
        'Aumentar el riego de jardines con agua potable'
      ],
      correcta: 2,
      explicacion: 'El Niño tiende a traer menos lluvia y más calor a la región Andina, lo que aumenta el riesgo de desabastecimiento de agua e incendios. Las crecientes son más probables con La Niña.' },

    { id: 'ENS-014', tema: 'enso', nivel: 2, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué es la termoclina?',
      opciones: [
        'La línea de un mapa que une puntos con igual presión atmosférica en superficie',
        'La capa del océano donde la temperatura baja rápido con la profundidad',
        'La capa más alta y caliente de la atmósfera terrestre',
        'La zona de un río donde el agua dulce se mezcla con la salada'
      ],
      correcta: 1,
      explicacion: 'La termoclina separa el agua superficial cálida del agua profunda fría. La línea de igual presión es una isobara, y la mezcla de agua dulce y salada ocurre en los estuarios.' },

    { id: 'ENS-015', tema: 'enso', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: 'Durante El Niño, ¿qué pasa con la termoclina en el Pacífico oriental, frente a Perú y Ecuador?',
      opciones: [
        'Sube hasta la superficie y enfría el mar costero de Perú y Ecuador',
        'Desaparece por completo en todos los océanos',
        'Se congela por el aumento de los vientos alisios',
        'Se profundiza y llega menos agua fría a la superficie'
      ],
      correcta: 3,
      explicacion: 'Con alisios débiles se acumula agua cálida en el este y la termoclina se hunde; el afloramiento ya no trae agua fría y rica en nutrientes. Que suba la termoclina es característico de La Niña.' },

    { id: 'ENS-016', tema: 'enso', nivel: 2, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué científico relacionó en la década de 1960 El Niño con la circulación atmosférica del Pacífico ecuatorial, a la que llamó circulación de Walker?',
      opciones: [
        'Jacob Bjerknes',
        'Gilbert Walker',
        'Alfred Wegener',
        'Charles Richter'
      ],
      correcta: 0,
      explicacion: 'Jacob Bjerknes unió el calentamiento del océano con la Oscilación del Sur y nombró la circulación de Walker en honor de Gilbert Walker, quien había descrito antes la Oscilación del Sur.' },

    { id: 'ENS-017', tema: 'enso', nivel: 2, competencia: 'uso',
      contexto: '',
      enunciado: '¿Quién describió en la década de 1920 la Oscilación del Sur, un sube y baja de presión entre el Pacífico oriental y el occidental?',
      opciones: [
        'Harry Hess',
        'Gilbert Walker',
        'Beno Gutenberg',
        'Giuseppe Mercalli'
      ],
      correcta: 1,
      explicacion: 'Gilbert Walker estudió los monzones y describió la Oscilación del Sur. Hess y Gutenberg trabajaron en geología y sismología, y Mercalli en intensidad sísmica.' },

    { id: 'ENS-018', tema: 'enso', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué durante El Niño suelen disminuir los caudales de los ríos andinos colombianos?',
      opciones: [
        'El agua de los ríos se va más rápido hacia el océano Pacífico',
        'Los glaciares crecen y retienen el agua de los ríos',
        'Llueve menos y el mayor calor aumenta la evaporación',
        'Los sismos desvían los cauces hacia otras cuencas'
      ],
      correcta: 2,
      explicacion: 'Menos lluvia significa menos escorrentía, y más temperatura aumenta la evaporación, así que baja el caudal. Con más calor los glaciares se reducen; no crecen.' },

    { id: 'ENS-019', tema: 'enso', nivel: 2, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Un grupo quiere saber si El Niño reduce la lluvia en Cartago. ¿Qué datos necesita?',
      opciones: [
        'La lluvia de un solo día de diciembre del año actual en el colegio',
        'La temperatura del agua de una piscina del municipio',
        'La lluvia mensual de muchos años y el ONI de esos mismos meses',
        'La opinión de los vecinos sobre el clima del último año'
      ],
      correcta: 2,
      explicacion: 'Para buscar una relación hay que comparar la lluvia con la fase del ENSO durante muchos años. Un solo día o las opiniones no permiten separar el efecto de El Niño de la variación normal.' },

    { id: 'ENS-020', tema: 'enso', nivel: 3, competencia: 'indagacion',
      contexto: '<p>Ejercicio hipotético: lluvia acumulada en un mismo trimestre de distintos años en una estación andina.</p><table><tr><th>Fase</th><th>Lluvia (mm)</th></tr><tr><td>El Niño</td><td>180, 210, 195</td></tr><tr><td>Neutral</td><td>260, 280</td></tr><tr><td>La Niña</td><td>340, 365</td></tr></table>',
      enunciado: '¿Cuál es la diferencia entre la lluvia promedio de los años La Niña y la de los años El Niño?',
      opciones: [
        'Unos 157,5 mm más en los años La Niña',
        'Unos 157,5 mm más en los años El Niño',
        'Unos 185 mm más en los años La Niña',
        'Unos 82,5 mm más en los años La Niña'
      ],
      correcta: 0,
      explicacion: 'Promedio La Niña: \\( \\frac{340+365}{2}=352{,}5\\,\\mathrm{mm} \\); El Niño: \\( \\frac{180+210+195}{3}=195\\,\\mathrm{mm} \\); diferencia: 157,5 mm a favor de La Niña. El valor 185 mm compara solo el máximo y el mínimo.' },

    { id: 'ENS-021', tema: 'enso', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué El Niño puede afectar la generación de electricidad en Colombia?',
      opciones: [
        'Las olas del Pacífico dañan con frecuencia las líneas de transmisión eléctrica del país',
        'Gran parte de la energía es hidroeléctrica y los embalses reciben menos agua',
        'El calor del océano funde los cables de alta tensión del país',
        'Los paneles solares dejan de funcionar cuando hace calor'
      ],
      correcta: 1,
      explicacion: 'Buena parte de la electricidad colombiana proviene de centrales hidroeléctricas; con menos lluvia bajan los aportes a los embalses. Los paneles solares siguen funcionando con calor, aunque su eficiencia baja algo.' },

    { id: 'ENS-022', tema: 'enso', nivel: 3, competencia: 'indagacion',
      contexto: '<p>Criterio de la NOAA: hay un episodio de El Niño cuando el ONI es ≥ +0,5 °C durante al menos 5 trimestres móviles consecutivos (y de La Niña cuando es ≤ −0,5 °C).</p><table><tr><th>Trimestre</th><th>JJA</th><th>JAS</th><th>ASO</th><th>SON</th><th>OND</th><th>NDE</th></tr><tr><td>ONI (°C)</td><td>+0,4</td><td>+0,6</td><td>+0,7</td><td>+0,9</td><td>+0,8</td><td>+0,4</td></tr></table><p>Valores de un ejercicio hipotético.</p>',
      enunciado: '¿Se cumple el criterio de un episodio de El Niño?',
      opciones: [
        'Sí: el ONI llegó a +0,9 °C, que supera claramente el umbral',
        'Sí: todos los trimestres tienen anomalía positiva',
        'No: el umbral de El Niño es de +2,0 °C',
        'No: solo cuatro trimestres seguidos superan el umbral'
      ],
      correcta: 3,
      explicacion: 'Solo JAS, ASO, SON y OND están en +0,5 °C o más: son cuatro trimestres, y el criterio exige cinco. Superar el umbral una vez (+0,9 °C) no basta; hace falta persistencia.' },

    { id: 'ENS-023', tema: 'enso', nivel: 3, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué El Niño, una vez iniciado, tiende a reforzarse durante varios meses?',
      opciones: [
        'El Sol aumenta su brillo cada vez que el Pacífico se calienta',
        'La atracción de la Luna arrastra el agua cálida hacia América',
        'Las lluvias de Asia calientan directamente el Pacífico oriental',
        'El mar cálido debilita los alisios, y eso deja avanzar más agua cálida'
      ],
      correcta: 3,
      explicacion: 'Es la retroalimentación descrita por Bjerknes: océano y atmósfera se refuerzan mutuamente. El brillo del Sol no cambia por la temperatura del Pacífico.' },

    { id: 'ENS-024', tema: 'enso', nivel: 3, competencia: 'uso',
      contexto: 'Suponga que las anomalías mensuales de temperatura del mar en la región Niño 3.4 durante un trimestre fueron +2,6 °C, +2,8 °C y +2,8 °C.',
      enunciado: '¿Cuál es el ONI de ese trimestre?',
      opciones: [
        '+8,20 °C',
        '+2,73 °C',
        '+2,80 °C',
        '+0,91 °C'
      ],
      correcta: 1,
      explicacion: 'El ONI es el promedio de las tres anomalías: \\( \\frac{2{,}6+2{,}8+2{,}8}{3}\\approx +2{,}73\\,{}^{\\circ}\\mathrm{C} \\). El valor +8,20 °C es la suma sin dividir y +2,80 °C es solo el valor que más se repite.' },

    { id: 'ENS-025', tema: 'enso', nivel: 3, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Una estudiante encuentra que en un año con El Niño llovió más de lo normal en Cartago. ¿Cómo debe interpretarlo?',
      opciones: [
        'El Niño cambia probabilidades; un año puede salirse de la tendencia',
        'Demuestra que El Niño aumenta la lluvia en toda la región Andina',
        'Prueba que los datos de la estación meteorológica están equivocados',
        'Muestra que El Niño y La Niña son, en realidad, el mismo fenómeno'
      ],
      correcta: 0,
      explicacion: 'El Niño tiende a reducir la lluvia, pero el clima depende de muchos factores, así que un caso aislado puede contradecir la tendencia. Un solo año no basta para refutar una relación estadística.' },

    { id: 'ENS-026', tema: 'enso', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: 'Durante La Niña, ¿qué ocurre en el Pacífico ecuatorial?',
      opciones: [
        'Los alisios se debilitan y el agua cálida llega hasta las costas de Perú',
        'El agua superficial del Pacífico se congela en el ecuador',
        'Los alisios se intensifican y aflora más agua fría en el este',
        'Se detiene por completo la circulación atmosférica de Walker'
      ],
      correcta: 2,
      explicacion: 'En La Niña los alisios se refuerzan, empujan el agua cálida hacia el oeste y en el este aflora agua fría. Alisios débiles y agua cálida frente a Perú describen a El Niño.' },

    // ───────────────────────── AGUA (22) ─────────────────────────
    { id: 'AGU-001', tema: 'agua', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué es una cuenca hidrográfica?',
      opciones: [
        'El cauce principal de un río junto con sus dos orillas y su vegetación',
        'Un tanque artificial que almacena agua potable',
        'La parte más profunda del fondo de un océano',
        'El territorio cuyas aguas drenan hacia un mismo río o salida'
      ],
      correcta: 3,
      explicacion: 'Una cuenca es toda el área que recoge el agua de lluvia y la conduce hacia una misma salida; está limitada por divisorias de aguas. El cauce es solo una parte de la cuenca.' },

    { id: 'AGU-002', tema: 'agua', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué es un afluente?',
      opciones: [
        'Un río que desemboca en otro río mayor',
        'El lugar donde nace un río en la montaña',
        'Un río que desemboca directamente en el mar',
        'Un lago formado por el deshielo de un glaciar'
      ],
      correcta: 0,
      explicacion: 'Un afluente (o tributario) entrega sus aguas a otro río; por ejemplo, el río La Vieja es afluente del Cauca. El lugar donde nace un río es su nacimiento.' },

    { id: 'AGU-003', tema: 'agua', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué es el caudal de un río?',
      opciones: [
        'La profundidad máxima que alcanza el agua dentro del cauce',
        'El volumen de agua que pasa por una sección en cada unidad de tiempo',
        'La longitud total del río desde su nacimiento hasta su desembocadura',
        'La velocidad que lleva el agua en la superficie del río'
      ],
      correcta: 1,
      explicacion: 'El caudal se mide, por ejemplo, en m³/s: cuánto volumen cruza una sección cada segundo. La velocidad es solo uno de sus factores; el caudal también depende del área de la sección.' },

    { id: 'AGU-004', tema: 'agua', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué la ropa mojada se seca más rápido en un día caluroso y con viento?',
      opciones: [
        'El viento trae gotas de agua desde otros lugares del barrio',
        'El calor vuelve más pesada el agua y la hace escurrir de la ropa hacia el suelo',
        'Hay más energía para evaporar y el viento retira el aire húmedo',
        'El viento enfría el agua y así la transforma en vapor'
      ],
      correcta: 2,
      explicacion: 'La evaporación aumenta con la temperatura y con la renovación del aire junto a la superficie mojada, que el viento reemplaza por aire más seco. Enfriar el agua reduce la evaporación.' },

    { id: 'AGU-005', tema: 'agua', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué los bosques de las orillas (bosques de galería) ayudan a proteger los ríos?',
      opciones: [
        'Sus hojas producen agua nueva que aumenta el caudal del río',
        'Sus raíces sujetan el suelo y frenan la erosión de las orillas',
        'Impiden por completo que la lluvia caiga sobre el río',
        'Calientan el agua y así eliminan los microorganismos'
      ],
      correcta: 1,
      explicacion: 'La vegetación de ribera estabiliza las orillas, filtra sedimentos y da sombra y hábitat. Las plantas no «producen» agua nueva: la toman del suelo y la devuelven al aire.' },

    { id: 'AGU-006', tema: 'agua', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué la escorrentía aumenta cuando llueve sobre un suelo que ya está saturado por varios días de lluvia?',
      opciones: [
        'El suelo húmedo atrae más nubes y entonces llueve con mayor intensidad sobre él',
        'El agua de un suelo saturado se evapora de inmediato y vuelve a caer',
        'Las raíces devuelven al terreno el agua que habían absorbido antes',
        'El suelo ya no puede infiltrar más agua y el exceso corre por la superficie'
      ],
      correcta: 3,
      explicacion: 'Cuando los poros del suelo están llenos de agua, la nueva lluvia no puede entrar y escurre. Por eso, tras varios días lluviosos, un aguacero moderado puede causar crecientes.' },

    { id: 'AGU-007', tema: 'agua', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué al pavimentar grandes áreas de una ciudad aumentan las inundaciones durante los aguaceros?',
      opciones: [
        'Se infiltra menos agua y aumenta la escorrentía hacia calles y canales',
        'El asfalto produce más lluvia porque evapora más agua del suelo de la ciudad',
        'Los ríos de la ciudad se vuelven más profundos y más lentos',
        'El pavimento atrae las nubes de tormenta hacia la ciudad'
      ],
      correcta: 0,
      explicacion: 'Las superficies impermeables impiden la infiltración, así que más agua escurre y llega más rápido a los drenajes. El pavimento no genera lluvia ni atrae nubes.' },

    { id: 'AGU-008', tema: 'agua', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué un vertimiento sobre el suelo puede contaminar un acuífero?',
      opciones: [
        'Los acuíferos están sellados y solo se contaminan por el mar',
        'El agua del acuífero sube cada día a la superficie y se mezcla',
        'El contaminante se infiltra con el agua y llega a los poros del acuífero',
        'Las rocas del subsuelo fabrican contaminantes al mojarse'
      ],
      correcta: 2,
      explicacion: 'El agua que se infiltra recarga el acuífero y puede arrastrar sustancias disueltas. Los acuíferos no están sellados: se recargan desde la superficie.' },

    { id: 'AGU-009', tema: 'agua', nivel: 1, competencia: 'indagacion',
      contexto: 'Para mostrar la transpiración, un grupo cubre con una bolsa plástica transparente una rama con hojas y, con otra bolsa igual, una rama del mismo tamaño a la que le quitó las hojas.',
      enunciado: '¿Para qué sirve la rama sin hojas?',
      opciones: [
        'Produce más agua que la rama con hojas y así acelera el resultado del ensayo',
        'Es el control: permite atribuir a las hojas el agua que aparece',
        'Sirve para medir la temperatura del aire alrededor del árbol',
        'No cumple ninguna función y puede retirarse del experimento'
      ],
      correcta: 1,
      explicacion: 'La rama sin hojas permite comparar: si solo se condensa agua en la bolsa con hojas, el agua proviene de la transpiración. Sin control no se podría descartar que el agua venga del aire o de la rama.' },

    { id: 'AGU-010', tema: 'agua', nivel: 2, competencia: 'uso',
      contexto: 'El caudal medio del río La Vieja en Cartago es de unos 96,4 m³/s (POMCA).',
      enunciado: '¿Qué volumen de agua pasa en un día por esa sección del río?',
      opciones: [
        'Unos 5 784 m³',
        'Unos 2 314 m³',
        'Unos 0,35 millones de m³',
        'Unos 8,3 millones de m³'
      ],
      correcta: 3,
      explicacion: 'Un día tiene 86 400 s: \\( 96{,}4\\,\\mathrm{m^3/s} \\times 86\\,400\\,\\mathrm{s} \\approx 8{,}3 \\times 10^{6}\\,\\mathrm{m^3} \\). El valor 0,35 millones de m³ corresponde a una hora, y 5 784 m³ a un minuto.' },

    { id: 'AGU-011', tema: 'agua', nivel: 2, competencia: 'uso',
      contexto: 'Caudales medios: río Cauca en Anacaro ≈ 399 m³/s (CVC-Univalle); río La Vieja en Cartago ≈ 96,4 m³/s (POMCA).',
      enunciado: '¿Cuántas veces mayor es el caudal medio del Cauca en Anacaro que el del La Vieja en Cartago?',
      opciones: [
        'Unas 0,24 veces',
        'Unas 302,6 veces',
        'Unas 4,1 veces',
        'Unas 41 veces'
      ],
      correcta: 2,
      explicacion: '\\( \\frac{399}{96{,}4} \\approx 4{,}1 \\). El valor 302,6 es la diferencia (\\( 399 - 96{,}4 \\)) en m³/s, no una razón, y 0,24 es el cociente invertido.' },

    { id: 'AGU-012', tema: 'agua', nivel: 2, competencia: 'uso',
      contexto: 'El caudal se calcula como \\( Q = A \\cdot v \\), donde A es el área de la sección y v la velocidad media del agua.',
      enunciado: 'Una sección de un río tiene 40 m² de área y el agua avanza en promedio a 2,4 m/s. ¿Cuál es el caudal?',
      opciones: [
        '96 m³/s',
        '16,7 m³/s',
        '42,4 m³/s',
        '0,06 m³/s'
      ],
      correcta: 0,
      explicacion: '\\( Q = 40\\,\\mathrm{m^2} \\times 2{,}4\\,\\mathrm{m/s} = 96\\,\\mathrm{m^3/s} \\). El valor 16,7 m³/s divide el área entre la velocidad, y 42,4 las suma.' },

    { id: 'AGU-013', tema: 'agua', nivel: 2, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Un grupo quiere medir, desde la orilla y con supervisión, la velocidad del agua de una quebrada usando un objeto flotante. ¿Qué procedimiento es más adecuado?',
      opciones: [
        'Lanzar el objeto una sola vez y estimar la velocidad a simple vista',
        'Cronometrar varias veces un tramo de longitud conocida y promediar',
        'Medir la profundidad del agua en un punto con una regla',
        'Contar cuántas piedras grandes hay en el cauce del tramo'
      ],
      correcta: 1,
      explicacion: 'Velocidad = distancia ÷ tiempo; repetir y promediar reduce errores. Estimar a simple vista no es una medición, y la profundidad sola no da la velocidad.' },

    { id: 'AGU-014', tema: 'agua', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué el oxígeno disuelto es un indicador de la calidad del agua de un río?',
      opciones: [
        'Indica cuánta sal disuelta tiene el agua del río',
        'Mide la cantidad de agua que se evapora cada día',
        'La vida acuática lo necesita y la contaminación lo agota',
        'Indica directamente la velocidad de la corriente'
      ],
      correcta: 2,
      explicacion: 'Los vertimientos con materia orgánica alimentan bacterias que consumen oxígeno; si baja mucho, peces e invertebrados no sobreviven. La sal disuelta se estima con otros parámetros, como la conductividad.' },

    { id: 'AGU-015', tema: 'agua', nivel: 2, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué es un POMCA?',
      opciones: [
        'Un plan de ordenación y manejo de una cuenca hidrográfica',
        'Un instrumento portátil que mide el caudal y la velocidad de un río',
        'Un tipo de represa para generar energía eléctrica',
        'Una alerta de inundación que emite el IDEAM'
      ],
      correcta: 0,
      explicacion: 'POMCA significa Plan de Ordenación y Manejo de Cuencas Hidrográficas: orienta el uso del suelo y del agua en una cuenca. No es un instrumento ni una alerta.' },

    { id: 'AGU-016', tema: 'agua', nivel: 2, competencia: 'uso',
      contexto: '',
      enunciado: 'Sobre una cancha de 1 000 m² caen 30 mm de lluvia. ¿Qué volumen de agua cae sobre ella?',
      opciones: [
        '300 m³',
        '3 m³',
        '30 000 m³',
        '30 m³'
      ],
      correcta: 3,
      explicacion: '\\( 1\\,000\\,\\mathrm{m^2} \\times 0{,}030\\,\\mathrm{m} = 30\\,\\mathrm{m^3} \\) (es decir, 30 000 litros). El valor 30 000 m³ confunde litros con metros cúbicos.' },

    { id: 'AGU-017', tema: 'agua', nivel: 2, competencia: 'explicacion',
      contexto: 'Después de un aguacero intenso en la parte alta de una cuenca, el caudal medido aguas abajo, cerca de Cartago, aumenta varias horas después.',
      enunciado: '¿Por qué ocurre ese retraso?',
      opciones: [
        'El agua tarda en escurrir y recorrer el cauce hasta el punto de medición',
        'El agua sube primero a las nubes y luego vuelve a caer sobre Cartago horas después',
        'El caudal solo aumenta cuando llueve sobre la propia ciudad',
        'Los sensores de nivel tardan varias horas en encenderse'
      ],
      correcta: 0,
      explicacion: 'La escorrentía necesita tiempo para llegar a las quebradas y viajar por el cauce. Por eso un aguacero aguas arriba puede causar una creciente aguas abajo aunque allí no llueva.' },

    { id: 'AGU-018', tema: 'agua', nivel: 2, competencia: 'indagacion',
      contexto: '<p>Ejercicio hipotético: turbidez medida en tres puntos de un río.</p><table><tr><th>Punto</th><th>Ubicación</th><th>Turbidez (NTU)</th></tr><tr><td>1</td><td>Antes de un vertimiento</td><td>12</td></tr><tr><td>2</td><td>Justo después</td><td>85</td></tr><tr><td>3</td><td>2 km aguas abajo</td><td>40</td></tr></table>',
      enunciado: '¿Qué conclusión es coherente con los datos?',
      opciones: [
        'El agua del río está más limpia justo después del vertimiento',
        'El vertimiento enturbia el agua y el río la aclara en parte',
        'La turbidez se mantiene igual a lo largo de todo el tramo',
        'El punto 1, antes del vertimiento, es el más contaminado'
      ],
      correcta: 1,
      explicacion: 'La turbidez sube de 12 a 85 NTU tras el vertimiento y baja a 40 NTU por sedimentación y dilución, sin volver al valor inicial. Un mayor valor de NTU significa agua más turbia, no más limpia.' },

    { id: 'AGU-019', tema: 'agua', nivel: 3, competencia: 'uso',
      contexto: 'El caudal medio del río La Vieja en Cartago es de unos 96,4 m³/s.',
      enunciado: '¿Cuánto tardaría ese caudal en llenar una piscina de 2 500 m³?',
      opciones: [
        'Unos 26 min',
        'Unos 2,6 s',
        'Unos 4 min',
        'Unos 26 s'
      ],
      correcta: 3,
      explicacion: '\\( t = \\frac{V}{Q} = \\frac{2\\,500\\,\\mathrm{m^3}}{96{,}4\\,\\mathrm{m^3/s}} \\approx 26\\,\\mathrm{s} \\). Responder 26 min confunde segundos con minutos.' },

    { id: 'AGU-020', tema: 'agua', nivel: 3, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué la deforestación en la parte alta de una cuenca puede producir crecientes más rápidas y más sedimentos aguas abajo?',
      opciones: [
        'Los troncos cortados bloquean el cauce y detienen por completo el paso del agua',
        'Sin árboles se evapora más agua y por eso deja de llover en la cuenca',
        'Baja la retención de agua por la vegetación y el suelo desnudo se erosiona',
        'Los ríos se vuelven más profundos y más lentos sin la vegetación'
      ],
      correcta: 2,
      explicacion: 'Sin cobertura vegetal se intercepta e infiltra menos lluvia, el agua escurre más rápido y arrastra suelo. Que deje de llover del todo no es una consecuencia directa de deforestar una cuenca.' },

    { id: 'AGU-021', tema: 'agua', nivel: 3, competencia: 'indagacion',
      contexto: '<p>Ejercicio hipotético: dos subcuencas de igual tamaño reciben el mismo aguacero.</p><table><tr><th>Subcuenca</th><th>Caudal máximo (m³/s)</th><th>Tiempo hasta el máximo</th></tr><tr><td>Boscosa</td><td>30</td><td>6 h</td></tr><tr><td>Urbanizada</td><td>75</td><td>2 h</td></tr></table>',
      enunciado: '¿Cuál es la interpretación más coherente?',
      opciones: [
        'La subcuenca boscosa recibió más lluvia que la urbanizada',
        'La urbanizada tiene un suelo más permeable que la boscosa',
        'Los datos son imposibles porque la lluvia fue la misma',
        'En la urbanizada se infiltra menos y el agua llega antes'
      ],
      correcta: 3,
      explicacion: 'Con la misma lluvia, la superficie impermeable produce un pico mayor y más temprano; el bosque retiene e infiltra agua y amortigua la creciente. Los datos indican menor permeabilidad en la zona urbanizada, no mayor.' },

    { id: 'AGU-022', tema: 'agua', nivel: 3, competencia: 'uso',
      contexto: '',
      enunciado: 'En una calle pavimentada de 2 000 m² caen 40 mm de lluvia y escurre el 90 % del agua. ¿Qué volumen llega al alcantarillado?',
      opciones: [
        '80 m³',
        '72 m³',
        '8 m³',
        '720 m³'
      ],
      correcta: 1,
      explicacion: 'Volumen caído: \\( 2\\,000\\,\\mathrm{m^2} \\times 0{,}040\\,\\mathrm{m} = 80\\,\\mathrm{m^3} \\); escurre \\( 0{,}90 \\times 80 = 72\\,\\mathrm{m^3} \\). El valor 80 m³ olvida aplicar el 90 %.' },

    // ───────────────────────── RIESGO (30) ─────────────────────────
    { id: 'RIE-001', tema: 'riesgo', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: 'Durante un sismo, si estás dentro de un salón, ¿cuál es la acción de protección recomendada?',
      opciones: [
        'Correr hacia la puerta mientras tiembla',
        'Usar el ascensor para salir rápido',
        'Agacharse, cubrirse y sujetarse',
        'Pararse junto a las ventanas'
      ],
      correcta: 2,
      explicacion: 'Agacharse, cubrirse (por ejemplo, bajo una mesa firme) y sujetarse protege de objetos que caen. Correr mientras tiembla expone a caídas y a vidrios u objetos que se desprenden.' },

    { id: 'RIE-002', tema: 'riesgo', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Cuál es la línea única de emergencias en Colombia?',
      opciones: [
        '123',
        '303',
        '505',
        '808'
      ],
      correcta: 0,
      explicacion: 'En Colombia la línea 123 concentra la atención de emergencias (policía, bomberos, ambulancias). Conviene enseñarla a niños y adultos y tenerla a mano en el kit de emergencia.' },

    { id: 'RIE-003', tema: 'riesgo', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué no se deben usar los ascensores durante o después de un sismo?',
      opciones: [
        'Pueden fallar o detenerse por daños o cortes de energía y dejar personas atrapadas',
        'Porque gastan mucha energía eléctrica que se necesita para otras cosas',
        'Porque se mueven más despacio y retrasan la evacuación de los demás',
        'Porque están reservados para los brigadistas durante todo el día'
      ],
      correcta: 0,
      explicacion: 'Un sismo puede dañar el mecanismo o cortar la energía y dejar el ascensor detenido entre pisos. Por eso se evacúa por las escaleras.' },

    { id: 'RIE-004', tema: 'riesgo', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué el punto de encuentro debe estar en un espacio abierto, lejos de muros, cables y árboles?',
      opciones: [
        'Para que la alarma del colegio se escuche mejor desde allí',
        'Para que los estudiantes puedan correr más rápido',
        'Porque en los espacios abiertos el sismo no se siente',
        'Para que no caigan objetos sobre las personas reunidas'
      ],
      correcta: 3,
      explicacion: 'En un sismo o una réplica pueden caer muros, ramas o cables, así que se buscan sitios despejados. El sismo sí se siente en espacios abiertos; lo que cambia es el riesgo de golpes.' },

    { id: 'RIE-005', tema: 'riesgo', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué ley creó en Colombia el Sistema Nacional de Gestión del Riesgo de Desastres (SNGRD)?',
      opciones: [
        'Ley 1801 de 2016',
        'Ley 1523 de 2012',
        'Ley 115 de 1994',
        'Ley 99 de 1993'
      ],
      correcta: 1,
      explicacion: 'La Ley 1523 de 2012 adoptó la política nacional de gestión del riesgo y creó el SNGRD. La Ley 115 de 1994 es la Ley General de Educación, la 1801 de 2016 es el Código Nacional de Seguridad y Convivencia Ciudadana y la 99 de 1993 creó el Sistema Nacional Ambiental.' },

    { id: 'RIE-006', tema: 'riesgo', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: 'En gestión del riesgo, ¿qué es la amenaza?',
      opciones: [
        'La debilidad de una comunidad para resistir un evento peligroso',
        'El conjunto de daños que deja un desastre ya ocurrido',
        'Un fenómeno que puede ocurrir y causar daños, como un sismo o una creciente',
        'El plan que organiza la evacuación de un edificio'
      ],
      correcta: 2,
      explicacion: 'La amenaza es el peligro latente de un evento (natural o causado por las personas). La debilidad o susceptibilidad de la comunidad es la vulnerabilidad.' },

    { id: 'RIE-007', tema: 'riesgo', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué es la vulnerabilidad?',
      opciones: [
        'La probabilidad de que ocurra un sismo fuerte en la región',
        'La susceptibilidad de personas o bienes a sufrir daños',
        'La energía que libera un fenómeno natural peligroso',
        'La distancia que separa una vivienda de un río'
      ],
      correcta: 1,
      explicacion: 'La vulnerabilidad describe qué tan expuestos y frágiles son las personas, las viviendas o los servicios. La probabilidad de que ocurra un sismo es parte de la amenaza.' },

    { id: 'RIE-008', tema: 'riesgo', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué grupo de elementos es más adecuado para un kit de emergencia?',
      opciones: [
        'Agua potable, linterna con pilas, botiquín y pito',
        'Televisor, consola de videojuegos y parlante',
        'Velas encendidas y fósforos sueltos dentro de la maleta',
        'Solo dinero en efectivo y objetos de valor'
      ],
      correcta: 0,
      explicacion: 'El kit debe ayudar a sobrevivir las primeras horas: agua, luz, primeros auxilios, señalización (pito), alimentos no perecederos y copias de documentos. Las velas encendidas pueden causar incendios.' },

    { id: 'RIE-009', tema: 'riesgo', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Para qué sirven los simulacros en el colegio?',
      opciones: [
        'Para predecir el día y la hora en que ocurrirá el próximo sismo',
        'Para reemplazar el plan escolar de gestión del riesgo',
        'Para saber qué estudiante corre más rápido hacia la salida',
        'Para practicar y corregir fallas del plan antes de una emergencia'
      ],
      correcta: 3,
      explicacion: 'Los simulacros entrenan a la comunidad y revelan fallas (rutas, tiempos, señalización) que se corrigen en el Plan Escolar de Gestión del Riesgo. No sirven para predecir sismos.' },

    { id: 'RIE-010', tema: 'riesgo', nivel: 1, competencia: 'indagacion',
      contexto: 'Después de un simulacro, el comité de gestión del riesgo encuentra que muchos estudiantes del segundo piso no oyeron la alarma.',
      enunciado: '¿Qué acción permite comprobar si una alarma nueva funciona mejor?',
      opciones: [
        'Comprar la alarma más costosa que se encuentre en el mercado local',
        'Pedir a los estudiantes que griten la alerta más fuerte',
        'Hacer otro simulacro y registrar cuántos la oyen en cada piso',
        'Suspender los simulacros en el segundo piso del colegio'
      ],
      correcta: 2,
      explicacion: 'Para comprobar una mejora hay que medir lo mismo que falló (quién oye la alarma, por piso) con la alarma nueva. El precio de una alarma no prueba que funcione mejor.' },

    { id: 'RIE-011', tema: 'riesgo', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: 'Si estás en la calle durante un sismo fuerte, ¿por qué se recomienda ir a un espacio abierto?',
      opciones: [
        'En los espacios abiertos la vibración del sismo es mucho más débil',
        'Allí no hay cables, vidrios ni fachadas que puedan caer encima',
        'En los parques el suelo no vibra porque tiene pasto y tierra',
        'Así se llega más rápido al punto de encuentro del colegio'
      ],
      correcta: 1,
      explicacion: 'El mayor peligro en la calle son los objetos que caen: cables, avisos, tejas y vidrios. El suelo vibra igual en un parque; lo que disminuye es lo que puede golpearnos.' },

    { id: 'RIE-012', tema: 'riesgo', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué no se debe cruzar una calle o un río con corriente durante una inundación, aunque el agua parezca poco profunda?',
      opciones: [
        'Porque el agua de una inundación siempre es más profunda de lo que parece',
        'Porque el agua quieta conduce la electricidad de forma peligrosa',
        'Una corriente baja puede arrastrar personas y ocultar alcantarillas',
        'Porque mojarse los zapatos produce enfermedades de inmediato'
      ],
      correcta: 2,
      explicacion: 'El agua en movimiento empuja con mucha fuerza y puede ocultar alcantarillas abiertas o desniveles. No siempre es profunda: el peligro está en la corriente y en lo que no se ve.' },

    { id: 'RIE-013', tema: 'riesgo', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Cuál de estas acciones reduce la vulnerabilidad de una vivienda ante sismos?',
      opciones: [
        'Pintar la fachada con colores claros y llamativos',
        'Agregar pisos sin revisar la estructura existente',
        'Construir sobre rellenos sueltos cerca de un cauce',
        'Construir o reforzar con la norma sismorresistente'
      ],
      correcta: 3,
      explicacion: 'Diseñar y construir con la norma sismorresistente hace que la estructura resista mejor las vibraciones. Agregar pisos sin estudio aumenta la carga y la vulnerabilidad.' },

    { id: 'RIE-014', tema: 'riesgo', nivel: 2, competencia: 'explicacion',
      contexto: 'El riesgo suele describirse como la combinación de amenaza, exposición y vulnerabilidad.',
      enunciado: 'Dos barrios están igual de expuestos a la misma creciente. Uno tiene viviendas elevadas y un sistema de alerta; el otro, no. ¿Cuál tiene menor riesgo?',
      opciones: [
        'El de viviendas elevadas y alerta, porque su vulnerabilidad es menor',
        'Ambos por igual, porque la amenaza es exactamente la misma',
        'El que no tiene alerta, porque allí hay menos que perder',
        'No se puede saber sin conocer el nombre de los barrios'
      ],
      correcta: 0,
      explicacion: 'Con igual amenaza y exposición, el barrio menos vulnerable (mejor preparado) tiene menor riesgo. Pensar que «misma amenaza = mismo riesgo» olvida el papel de la vulnerabilidad.' },

    { id: 'RIE-015', tema: 'riesgo', nivel: 2, competencia: 'uso',
      contexto: '',
      enunciado: 'La Ley 1523 de 2012 organiza la gestión del riesgo en tres procesos. ¿Cuáles son?',
      opciones: [
        'Predicción, prohibición y sanción de todos los desastres naturales del país',
        'Evacuación, reconstrucción y archivo de las emergencias',
        'Medición, publicación y registro de los sismos del país',
        'Conocimiento del riesgo, reducción del riesgo y manejo de desastres'
      ],
      correcta: 3,
      explicacion: 'Los tres procesos son conocer el riesgo, reducirlo y manejar los desastres (preparación, respuesta y recuperación). La ley no plantea «predecir» desastres, que en muchos casos no es posible.' },

    { id: 'RIE-016', tema: 'riesgo', nivel: 2, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué entidad coordina el Sistema Nacional de Gestión del Riesgo de Desastres?',
      opciones: [
        'La UNGRD',
        'El IDEAM',
        'La NOAA',
        'El USGS'
      ],
      correcta: 0,
      explicacion: 'La Unidad Nacional para la Gestión del Riesgo de Desastres (UNGRD) coordina el sistema. El IDEAM aporta información hidrometeorológica, pero no coordina el sistema.' },

    { id: 'RIE-017', tema: 'riesgo', nivel: 2, competencia: 'indagacion',
      contexto: '<p>Ejercicio hipotético: tiempos de evacuación de un colegio hasta el punto de encuentro.</p><table><tr><th>Simulacro</th><th>Tiempo</th></tr><tr><td>1 (febrero)</td><td>6 min 30 s</td></tr><tr><td>2 (mayo)</td><td>5 min 10 s</td></tr><tr><td>3 (agosto)</td><td>4 min 20 s</td></tr></table>',
      enunciado: '¿Qué conclusión es válida con estos datos?',
      opciones: [
        'El colegio ya no necesita realizar más simulacros',
        'En una emergencia real se tardará exactamente 4 minutos con 20 segundos',
        'El tiempo de evacuación disminuyó de un simulacro al siguiente',
        'La práctica hizo aumentar el tiempo de evacuación'
      ],
      correcta: 2,
      explicacion: 'Los datos muestran una reducción del tiempo en los tres simulacros. No permiten asegurar el tiempo exacto en una emergencia real, donde hay estrés y condiciones distintas.' },

    { id: 'RIE-018', tema: 'riesgo', nivel: 2, competencia: 'uso',
      contexto: '',
      enunciado: 'En un simulacro, un grupo debe recorrer 120 m hasta el punto de encuentro caminando a 1,5 m/s. ¿Cuánto tarda?',
      opciones: [
        '180 s',
        '80 s',
        '8 s',
        '800 s'
      ],
      correcta: 1,
      explicacion: '\\( t = \\frac{d}{v} = \\frac{120\\,\\mathrm{m}}{1{,}5\\,\\mathrm{m/s}} = 80\\,\\mathrm{s} \\). El valor 180 s resulta de multiplicar distancia por velocidad.' },

    { id: 'RIE-019', tema: 'riesgo', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué después de un sismo fuerte se debe revisar si hay olor a gas antes de encender fósforos o interruptores?',
      opciones: [
        'El gas impide que los interruptores funcionen bien',
        'El olor a gas anuncia que viene una réplica fuerte en los próximos minutos',
        'Los fósforos se humedecen siempre después de un sismo',
        'Una fuga de gas puede incendiarse o explotar con una chispa'
      ],
      correcta: 3,
      explicacion: 'Un sismo puede romper tuberías; una chispa en un ambiente con gas puede causar incendio o explosión. Si huele a gas, se cierra el registro, se ventila y se sale del lugar.' },

    { id: 'RIE-020', tema: 'riesgo', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué un sistema de alerta temprana reduce los daños de una creciente aunque no la evita?',
      opciones: [
        'Disminuye la cantidad de lluvia que cae sobre toda la cuenca alta del río',
        'Da tiempo para evacuar y proteger bienes antes de que llegue el agua',
        'Hace que el río cambie de cauce de forma automática y segura',
        'Impide que el agua supere el nivel de las orillas del río'
      ],
      correcta: 1,
      explicacion: 'La alerta no cambia la amenaza, pero reduce la exposición y la vulnerabilidad porque permite actuar a tiempo. Ningún aviso disminuye la lluvia ni controla el río.' },

    { id: 'RIE-021', tema: 'riesgo', nivel: 2, competencia: 'uso',
      contexto: '',
      enunciado: 'El IDEAM emite alertas hidrometeorológicas por colores. ¿Cuál indica la situación más crítica?',
      opciones: [
        'Roja',
        'Amarilla',
        'Naranja',
        'Verde'
      ],
      correcta: 0,
      explicacion: 'En la escala de alertas, la amarilla indica vigilancia, la naranja preparación y la roja que el evento es inminente o está ocurriendo y hay que actuar. La naranja es seria, pero no la máxima.' },

    { id: 'RIE-022', tema: 'riesgo', nivel: 2, competencia: 'indagacion',
      contexto: '',
      enunciado: 'El comité de gestión del riesgo del colegio quiere saber qué salones tardan más en evacuar. ¿Qué dato debe registrar en el simulacro?',
      opciones: [
        'El número total de estudiantes matriculados en el colegio',
        'La hora en que comenzó la jornada escolar ese día',
        'El tiempo de cada salón desde la alarma hasta el punto de encuentro',
        'El color de los chalecos que usan los brigadistas'
      ],
      correcta: 2,
      explicacion: 'Para comparar salones hace falta un dato por salón medido igual para todos. El total de estudiantes no dice cuál grupo tarda más.' },

    { id: 'RIE-023', tema: 'riesgo', nivel: 2, competencia: 'uso',
      contexto: '',
      enunciado: '¿Qué señales en una ladera pueden anunciar un deslizamiento?',
      opciones: [
        'Más aves en los árboles y un cielo despejado durante varios días',
        'Grietas en el suelo, árboles o postes inclinados y agua turbia que brota',
        'Pasto más verde y crecido después de unas semanas de lluvia sobre la ladera',
        'Menos ruido de carros en la vía que pasa por la ladera'
      ],
      correcta: 1,
      explicacion: 'Grietas nuevas, inclinación de árboles o postes, puertas que se traban y aguas turbias que afloran indican que el terreno se mueve. Deben reportarse a las autoridades.' },

    { id: 'RIE-024', tema: 'riesgo', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué La Niña aumenta el riesgo de deslizamientos en las laderas andinas?',
      opciones: [
        'El frío del océano congela el suelo de las laderas',
        'Disminuye la lluvia y el suelo se agrieta por la sequía prolongada',
        'Las placas tectónicas se mueven más rápido con la lluvia',
        'El suelo se satura de agua, pesa más y pierde resistencia'
      ],
      correcta: 3,
      explicacion: 'Con más lluvia el agua llena los poros del suelo, aumenta su peso y reduce la fricción entre partículas, lo que facilita que la ladera falle. La sequía se asocia con El Niño.' },

    { id: 'RIE-025', tema: 'riesgo', nivel: 3, competencia: 'indagacion',
      contexto: '<p>Ejercicio hipotético con un índice escolar simplificado: \\( R = A \\times V \\) (amenaza y vulnerabilidad de 1 a 3).</p><table><tr><th>Zona</th><th>Amenaza (A)</th><th>Vulnerabilidad (V)</th></tr><tr><td>1</td><td>3</td><td>1</td></tr><tr><td>2</td><td>2</td><td>3</td></tr><tr><td>3</td><td>1</td><td>2</td></tr></table>',
      enunciado: 'Según este índice, ¿qué zona debería priorizarse?',
      opciones: [
        'La zona 1, porque su amenaza es la más alta',
        'La zona 3, porque su riesgo es el más bajo',
        'La zona 2, porque su producto A × V es el mayor',
        'Ninguna: con A × V no se pueden comparar zonas distintas'
      ],
      correcta: 2,
      explicacion: 'Productos: \\( 3 \\times 1 = 3 \\), \\( 2 \\times 3 = 6 \\) y \\( 1 \\times 2 = 2 \\); la zona 2 tiene el mayor índice. Elegir la zona 1 mira solo la amenaza y olvida que una vulnerabilidad baja reduce el riesgo.' },

    { id: 'RIE-026', tema: 'riesgo', nivel: 3, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué un mismo sismo puede producir un desastre en un municipio y solo un susto en otro igualmente cercano?',
      opciones: [
        'Depende de la vulnerabilidad y la preparación de cada lugar',
        'Cada municipio recibe un sismo de magnitud distinta',
        'Los desastres dependen únicamente de la magnitud del sismo',
        'En los municipios más grandes nunca hay daños graves'
      ],
      correcta: 0,
      explicacion: 'Con la misma amenaza, la calidad de las construcciones, el suelo y la preparación cambian el resultado. La magnitud es una sola para todo el sismo.' },

    { id: 'RIE-027', tema: 'riesgo', nivel: 3, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Un colegio quiere evaluar si una nueva señalización mejora la evacuación. ¿Qué diseño es más adecuado?',
      opciones: [
        'Preguntar a los estudiantes si les gustan los colores de la señalización nueva',
        'Hacer un solo simulacro después de instalarla y dar por probada la mejora',
        'Comparar tiempos y errores de ruta en simulacros similares antes y después de instalarla',
        'Medir solo el tiempo del salón más cercano a la salida principal'
      ],
      correcta: 2,
      explicacion: 'Se necesita una medida comparable antes y después, en condiciones parecidas; aun así, parte de la mejora puede deberse a la práctica. Un solo simulacro no permite comparar.' },

    { id: 'RIE-028', tema: 'riesgo', nivel: 3, competencia: 'uso',
      contexto: 'Una puerta de evacuación deja pasar unas 40 personas por minuto. En un edificio hay 600 personas.',
      enunciado: 'Si se habilita una segunda puerta igual, ¿cuánto tiempo se ahorra en la salida?',
      opciones: [
        '7,5 minutos',
        '15 minutos',
        '30 minutos',
        '22,5 minutos'
      ],
      correcta: 0,
      explicacion: 'Con una puerta: \\( \\frac{600}{40} = 15\\,\\mathrm{min} \\); con dos: \\( \\frac{600}{80} = 7{,}5\\,\\mathrm{min} \\); se ahorran 7,5 min. Responder 15 min confunde el tiempo total inicial con el ahorro.' },

    { id: 'RIE-029', tema: 'riesgo', nivel: 3, competencia: 'explicacion',
      contexto: 'Suponga que el pronóstico oficial anuncia condiciones de La Niña para los próximos meses.',
      enunciado: '¿Qué combinación de amenazas tiende a aumentar en las laderas y riberas de la región Andina?',
      opciones: [
        'Desabastecimiento de agua e incendios forestales',
        'Crecientes, inundaciones y deslizamientos',
        'Heladas generalizadas en los valles cálidos',
        'Tsunamis que suben por el cauce del río Cauca'
      ],
      correcta: 1,
      explicacion: 'La Niña tiende a aumentar la lluvia en la región Andina (IDEAM): los suelos se saturan y los ríos crecen. El desabastecimiento de agua y los incendios se asocian más con El Niño.' },

    { id: 'RIE-030', tema: 'riesgo', nivel: 3, competencia: 'explicacion',
      contexto: 'El comité escolar descubre que una ruta del mapa de evacuación pasa justo debajo de un tanque de agua elevado.',
      enunciado: '¿Cuál es la acción más adecuada?',
      opciones: [
        'Mantener la ruta porque el mapa ya está impreso y publicado',
        'Eliminar el punto de encuentro para evitar confusiones',
        'Esperar a que ocurra un sismo para comprobar si el tanque realmente falla',
        'Evaluar la ruta y, si hay riesgo, cambiarla y actualizar mapa y señales'
      ],
      correcta: 3,
      explicacion: 'El plan escolar debe revisarse y actualizarse cuando se identifica un peligro; un tanque elevado puede caer en un sismo. Esperar a que falle convierte un riesgo conocido en un daño.' },

    // ───────────────────────── TERRITORIO (24) ─────────────────────────
    { id: 'TER-001', tema: 'territorio', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Entre qué ríos se encuentra Cartago?',
      opciones: [
        'El río Magdalena y el río Atrato',
        'El río La Vieja y el río Cauca',
        'El río Amazonas y el río Putumayo',
        'El río Meta y el río Guaviare'
      ],
      correcta: 1,
      explicacion: 'Cartago está en el norte del Valle del Cauca, entre el río La Vieja y el río Cauca. Los demás pares de ríos corresponden a otras regiones de Colombia.' },

    { id: 'TER-002', tema: 'territorio', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿En qué parte del departamento del Valle del Cauca está Cartago?',
      opciones: [
        'En el norte',
        'En el sur',
        'En la costa pacífica',
        'En el centro, junto a Cali'
      ],
      correcta: 0,
      explicacion: 'Cartago está en el norte del Valle del Cauca, cerca del Eje Cafetero. Cali, la capital del departamento, está más al sur.' },

    { id: 'TER-003', tema: 'territorio', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Cuál es la altitud aproximada de Cartago sobre el nivel del mar?',
      opciones: [
        'Unos 2 547 m',
        'Unos 2 104 m',
        'Unos 917 m',
        'Unos 10 m'
      ],
      correcta: 2,
      explicacion: 'Cartago está a unos 917 m de altitud. Los valores de 2 547 m y 2 104 m corresponden a las estaciones de Bogotá (El Dorado) y Manizales (La Nubia).' },

    { id: 'TER-004', tema: 'territorio', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué la presión atmosférica típica de Cartago (≈ 910 hPa) es menor que la del nivel del mar (≈ 1 013 hPa)?',
      opciones: [
        'Porque Cartago está muy cerca de la línea del ecuador terrestre',
        'Porque los ríos de la región absorben parte del aire',
        'Porque el calor del valle elimina la presión del aire',
        'Por su mayor altitud, hay menos aire por encima de la ciudad'
      ],
      correcta: 3,
      explicacion: 'La presión se debe al peso del aire que está encima; a 917 m queda menos columna de aire que al nivel del mar. La cercanía al ecuador no explica esa diferencia.' },

    { id: 'TER-005', tema: 'territorio', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: 'Por su altitud (≈ 917 m), ¿a qué piso térmico corresponde Cartago?',
      opciones: [
        'Frío',
        'Cálido',
        'Páramo',
        'Nival'
      ],
      correcta: 1,
      explicacion: 'El piso térmico cálido va aproximadamente desde el nivel del mar hasta unos 1 000 m, con temperaturas medias altas; Cartago (≈ 917 m, 24,3 °C) está en él. Frío y páramo corresponden a altitudes mucho mayores.' },

    { id: 'TER-006', tema: 'territorio', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿Cuál es la temperatura media aproximada de Cartago (IDEAM, promedio horario 2005-2023)?',
      opciones: [
        'Unos 24,3 °C',
        'Unos 13,9 °C',
        'Unos 17,3 °C',
        'Unos 32,8 °C'
      ],
      correcta: 0,
      explicacion: 'La temperatura media de Cartago es de unos 24,3 °C. El valor 32,8 °C es una máxima diaria (septiembre de 2026), no la media; 13,9 °C y 17,3 °C son de Bogotá y Manizales.' },

    { id: 'TER-007', tema: 'territorio', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: 'Por su altitud, ¿cuál de estas ciudades tiene la menor temperatura media?',
      opciones: [
        'Manizales (2 104 m)',
        'Cartago (917 m)',
        'Las tres tienen la misma',
        'Bogotá (2 547 m)'
      ],
      correcta: 3,
      explicacion: 'La temperatura media tiende a bajar con la altitud; de las tres, Bogotá es la más alta y la más fría (13,9 °C). Cartago, la más baja, es la más cálida.' },

    { id: 'TER-008', tema: 'territorio', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: '¿En qué río desemboca el río La Vieja?',
      opciones: [
        'En el océano Pacífico',
        'En el río Atrato',
        'En el río Cauca',
        'En el lago de Tota'
      ],
      correcta: 2,
      explicacion: 'El río La Vieja es afluente del río Cauca, al que entrega sus aguas en el norte del Valle. No llega al Pacífico, porque la cordillera Occidental lo separa del océano.' },

    { id: 'TER-009', tema: 'territorio', nivel: 1, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué es importante que Cartago conozca el comportamiento de sus dos ríos?',
      opciones: [
        'Para planear el uso del agua y prevenir riesgos por crecientes',
        'Para cambiar el curso de los ríos cada año según las necesidades de la ciudad',
        'Porque los ríos son la causa de los sismos de la región',
        'Porque los ríos determinan la altitud de la ciudad'
      ],
      correcta: 0,
      explicacion: 'Conocer caudales y crecientes permite gestionar el agua y planear el territorio para reducir riesgos. Los sismos se deben a la tectónica, no a los ríos.' },

    { id: 'TER-010', tema: 'territorio', nivel: 1, competencia: 'uso',
      contexto: '',
      enunciado: 'El valle del río Cauca es un valle interandino. ¿Entre qué cordilleras está?',
      opciones: [
        'Central y Oriental',
        'Occidental y Central',
        'Oriental y Sierra Nevada',
        'Occidental y Serranía del Baudó'
      ],
      correcta: 1,
      explicacion: 'El valle del río Cauca está entre las cordilleras Occidental y Central. El valle del Magdalena es el que separa las cordilleras Central y Oriental.' },

    { id: 'TER-011', tema: 'territorio', nivel: 2, competencia: 'indagacion',
      contexto: 'Lluvia normal 1991-2020 en la estación Palmasola (IDEAM 26100830), Cartago: régimen bimodal con unos 1 468 mm al año; los meses más lluviosos son abril (196,6 mm) y noviembre (149,6 mm), y los más secos enero (79,6 mm) y agosto (87,0 mm).',
      enunciado: '¿Cuáles son, en promedio, los meses más secos en Cartago?',
      opciones: [
        'Abril y noviembre',
        'Abril y agosto',
        'Enero y agosto',
        'Enero y noviembre'
      ],
      correcta: 2,
      explicacion: 'Según la normal 1991-2020, enero (79,6 mm) y agosto (87,0 mm) son los meses más secos. Abril y noviembre son, al contrario, los picos de las dos temporadas de lluvia.' },

    { id: 'TER-012', tema: 'territorio', nivel: 2, competencia: 'indagacion',
      contexto: '<table><tr><th>Ciudad (estación IDEAM)</th><th>Altitud (m)</th><th>Temperatura media (°C)</th></tr><tr><td>Cartago (Zaragoza-AUT)</td><td>917</td><td>24,3</td></tr><tr><td>Manizales (La Nubia)</td><td>2 104</td><td>17,3</td></tr><tr><td>Bogotá (El Dorado)</td><td>2 547</td><td>13,9</td></tr></table><p>Cartago: promedio horario 2005-2023; Manizales y Bogotá: normales 1991-2020.</p>',
      enunciado: '¿Cuál es la diferencia de altitud entre Bogotá y Cartago?',
      opciones: [
        '3 464 m',
        '1 187 m',
        '443 m',
        '1 630 m'
      ],
      correcta: 3,
      explicacion: '\\( 2\\,547 - 917 = 1\\,630\\,\\mathrm{m} \\). El valor 1 187 m es la diferencia entre Manizales y Cartago, y 3 464 m es la suma de las altitudes.' },

    { id: 'TER-013', tema: 'territorio', nivel: 2, competencia: 'explicacion',
      contexto: '<table><tr><th>Ciudad (estación IDEAM)</th><th>Altitud (m)</th><th>Temperatura media (°C)</th></tr><tr><td>Cartago (Zaragoza-AUT)</td><td>917</td><td>24,3</td></tr><tr><td>Manizales (La Nubia)</td><td>2 104</td><td>17,3</td></tr><tr><td>Bogotá (El Dorado)</td><td>2 547</td><td>13,9</td></tr></table><p>Cartago: promedio horario 2005-2023; Manizales y Bogotá: normales 1991-2020.</p>',
      enunciado: 'La temperatura media de Manizales es unos 7 °C menor que la de Cartago. ¿Qué lo explica principalmente?',
      opciones: [
        'La mayor distancia de Manizales al Pacífico',
        'La diferencia de latitud entre las dos ciudades',
        'El caudal del río La Vieja que pasa por Cartago',
        'La diferencia de altitud, de unos 1 187 m'
      ],
      correcta: 3,
      explicacion: 'Ambas ciudades están a latitudes parecidas, pero Manizales está unos 1 187 m más alto; al subir, la temperatura media baja. La latitud no basta para explicar 7 °C de diferencia entre ciudades tan cercanas.' },

    { id: 'TER-014', tema: 'territorio', nivel: 2, competencia: 'uso',
      contexto: 'El caudal medio del río La Vieja en Cartago es de unos 96,4 m³/s (POMCA).',
      enunciado: '¿A cuántos litros por segundo equivale?',
      opciones: [
        '9 640 L/s',
        '96 400 L/s',
        '964 L/s',
        '0,0964 L/s'
      ],
      correcta: 1,
      explicacion: '1 m³ = 1 000 L, así que \\( 96{,}4 \\times 1\\,000 = 96\\,400\\,\\mathrm{L/s} \\). Dividir entre 1 000 (0,0964) invierte la conversión.' },

    { id: 'TER-015', tema: 'territorio', nivel: 2, competencia: 'explicacion',
      contexto: 'En un día medio de septiembre de 2026 en Cartago, la temperatura mínima fue 19,9 °C hacia las 6 a. m. y la máxima 32,8 °C hacia las 2 p. m.',
      enunciado: '¿Qué momento del día es más adecuado para una actividad física intensa al aire libre?',
      opciones: [
        'Temprano en la mañana, cuando la temperatura es más baja',
        'Hacia las 2 p. m., porque el cuerpo calienta mejor',
        'A cualquier hora, porque la temperatura casi no cambia durante el día',
        'Hacia las 2 p. m., porque hay menos radiación solar'
      ],
      correcta: 0,
      explicacion: 'Temprano la temperatura está cerca de la mínima y el cuerpo disipa mejor el calor. Hacia las 2 p. m. se da la máxima y la radiación solar sigue siendo alta.' },

    { id: 'TER-016', tema: 'territorio', nivel: 2, competencia: 'explicacion',
      contexto: 'La lluvia normal anual en la estación Palmasola (Cartago) es de unos 1 468 mm, con dos temporadas de lluvia cuyos picos son abril y noviembre.',
      enunciado: '¿Qué implicación tiene este régimen para la agricultura local?',
      opciones: [
        'Impide cualquier cultivo porque llueve con la misma intensidad durante todo el año',
        'Obliga a sembrar solo en enero, porque es el mes más lluvioso del año',
        'Permite planear siembras al inicio de cada una de las dos temporadas de lluvia',
        'Indica que la zona es desértica y que solo se puede cultivar con riego'
      ],
      correcta: 2,
      explicacion: 'Un régimen bimodal ofrece dos periodos húmedos al año para planear siembras y cosechas. Enero es uno de los meses más secos, no el más lluvioso.' },

    { id: 'TER-017', tema: 'territorio', nivel: 2, competencia: 'uso',
      contexto: 'La presión típica en Cartago es de unos 910 hPa y al nivel del mar de unos 1 013 hPa.',
      enunciado: '¿Qué porcentaje de la presión del nivel del mar hay, aproximadamente, en Cartago?',
      opciones: [
        'Cerca del 10 %',
        'Cerca del 111 %',
        'Cerca del 50 %',
        'Cerca del 90 %'
      ],
      correcta: 3,
      explicacion: '\\( \\frac{910}{1\\,013} \\approx 0{,}90 \\), es decir, cerca del 90 %. El 10 % es lo que falta, no lo que hay, y 111 % es el cociente invertido.' },

    { id: 'TER-018', tema: 'territorio', nivel: 2, competencia: 'indagacion',
      contexto: '',
      enunciado: 'Un grupo quiere saber si el río La Vieja aporta más o menos agua que el río Cauca. ¿Qué dato deben comparar?',
      opciones: [
        'La longitud total de cada uno de los ríos',
        'El color del agua de cada río en la ciudad',
        'El caudal medio de cada río, en m³/s',
        'El número de puentes que cruzan cada río'
      ],
      correcta: 2,
      explicacion: 'La cantidad de agua que transporta un río se mide con su caudal. La longitud o el número de puentes no indican cuánta agua lleva.' },

    { id: 'TER-019', tema: 'territorio', nivel: 2, competencia: 'explicacion',
      contexto: '',
      enunciado: '¿Por qué Cartago, situada entre dos ríos, debe incluir las crecientes en su plan de gestión del riesgo?',
      opciones: [
        'Las zonas bajas junto a los cauces pueden inundarse en las temporadas de lluvia',
        'Porque los ríos generan sismos cuando aumenta su caudal',
        'Porque las crecientes elevan la altitud de las zonas bajas',
        'Porque las crecientes ocurren solo en el mar y llegan por los ríos'
      ],
      correcta: 0,
      explicacion: 'En temporadas lluviosas, y sobre todo con La Niña, los ríos pueden desbordarse e inundar las zonas bajas cercanas a sus cauces. Las crecientes no causan sismos.' },

    { id: 'TER-020', tema: 'territorio', nivel: 3, competencia: 'uso',
      contexto: 'Regla práctica: cerca de la superficie, la presión disminuye aproximadamente 1 hPa por cada 9 m de ascenso.',
      enunciado: 'Con esta regla, ¿qué diferencia de presión se esperaría entre Cartago (917 m) y Manizales (2 104 m)?',
      opciones: [
        'Unos 13 hPa',
        'Unos 130 hPa',
        'Unos 1 300 hPa',
        'Unos 234 hPa'
      ],
      correcta: 1,
      explicacion: '\\( \\frac{2\\,104 - 917}{9} = \\frac{1\\,187}{9} \\approx 132\\,\\mathrm{hPa} \\), unos 130 hPa (la regla sobrestima un poco a esas alturas; la atmósfera estándar da unos 123 hPa). El valor 234 hPa usa la altitud total de Manizales.' },

    { id: 'TER-021', tema: 'territorio', nivel: 3, competencia: 'indagacion',
      contexto: '<table><tr><th>Ciudad (estación IDEAM)</th><th>Altitud (m)</th><th>Temperatura media (°C)</th></tr><tr><td>Cartago (Zaragoza-AUT)</td><td>917</td><td>24,3</td></tr><tr><td>Manizales (La Nubia)</td><td>2 104</td><td>17,3</td></tr><tr><td>Bogotá (El Dorado)</td><td>2 547</td><td>13,9</td></tr></table><p>Cartago: promedio horario 2005-2023; Manizales y Bogotá: normales 1991-2020.</p>',
      enunciado: '¿Qué afirmación está mejor justificada por los datos?',
      opciones: [
        'En todo el planeta la temperatura baja exactamente 1 °C por cada 100 m de altitud ganada',
        'Manizales es más fría que Bogotá porque está más al norte',
        'La latitud explica casi toda la diferencia de temperatura entre las tres',
        'Entre estas ciudades, la temperatura media baja unos 6 °C por cada kilómetro de altitud'
      ],
      correcta: 3,
      explicacion: 'Cartago–Manizales da unos 5,9 °C/km y Cartago–Bogotá unos 6,4 °C/km: alrededor de 6 °C/km. Generalizar un valor «exacto» a todo el planeta va más allá de tres estaciones.' },

    { id: 'TER-022', tema: 'territorio', nivel: 3, competencia: 'uso',
      contexto: 'Suponga que la temperatura media disminuye 6,4 °C por kilómetro de ascenso a partir de Cartago (917 m; 24,3 °C).',
      enunciado: '¿Qué temperatura media se esperaría en un sitio a 1 917 m de altitud?',
      opciones: [
        'Unos 17,9 °C',
        'Unos 30,7 °C',
        'Unos 12,0 °C',
        'Unos 23,7 °C'
      ],
      correcta: 0,
      explicacion: 'El sitio está 1 km más alto: \\( 24{,}3 - 6{,}4 \\times 1 = 17{,}9\\,{}^{\\circ}\\mathrm{C} \\). El valor 12,0 °C usa toda la altitud (1,917 km) en lugar de la diferencia con Cartago, y 30,7 °C suma en vez de restar.' },

    { id: 'TER-023', tema: 'territorio', nivel: 3, competencia: 'explicacion',
      contexto: 'Bajo Cartago y el Eje Cafetero ocurren sismos a unos 100–150 km de profundidad.',
      enunciado: '¿Qué origina estos sismos de profundidad intermedia?',
      opciones: [
        'La erosión que produce el río Cauca en el fondo de su valle durante millones de años',
        'La placa de Nazca subducida, que se hunde bajo la placa Sudamericana',
        'Las variaciones de temperatura entre el día y la noche',
        'El peso de los edificios de las ciudades de la región'
      ],
      correcta: 1,
      explicacion: 'A esas profundidades solo hay roca del manto y la placa oceánica que desciende; los esfuerzos en la placa de Nazca subducida generan los sismos. La erosión y el peso de los edificios actúan en la superficie.' },

    { id: 'TER-024', tema: 'territorio', nivel: 3, competencia: 'indagacion',
      contexto: 'El sismo del Eje Cafetero del 25 de enero de 1999, de magnitud cercana a 6, afectó sobre todo a Armenia y Pereira.',
      enunciado: 'Un grupo de Cartago quiere usar este caso para mejorar su plan escolar de gestión del riesgo. ¿Qué pregunta de investigación es más útil?',
      opciones: [
        '¿Qué día de la semana ocurrió el sismo y a qué hora exacta empezó?',
        '¿Cuántas letras tiene el nombre de cada una de las ciudades afectadas?',
        '¿Qué rasgos del suelo y las construcciones se asociaron a más daños?',
        '¿Cuál fue la magnitud del sismo con tres cifras decimales?'
      ],
      correcta: 2,
      explicacion: 'Para reducir riesgos sirve entender qué hizo más vulnerables a ciertas edificaciones y sitios. El día de la semana o una magnitud con más decimales no orientan acciones de prevención.' }
  ];

  // Ahorcado: comparar letras sin tildes (Á = A), pero Ñ es distinta de N.
  const PALABRAS = [
    // sismos
    { palabra: 'HIPOCENTRO', tema: 'sismos', nivel: 1,
      pista: 'Punto del interior de la Tierra donde comienza la ruptura de un sismo.',
      dato: 'Bajo el Eje Cafetero muchos sismos se originan a unos 100–150 km de profundidad, ligados a la placa de Nazca.' },
    { palabra: 'EPICENTRO', tema: 'sismos', nivel: 1,
      pista: 'Punto de la superficie situado justo encima del foco de un sismo.',
      dato: 'El mayor daño no siempre ocurre allí: el tipo de suelo y las construcciones también cuentan.' },
    { palabra: 'SISMÓGRAFO', tema: 'sismos', nivel: 1,
      pista: 'Instrumento que registra las vibraciones del suelo.',
      dato: 'Hacia el año 132, Zhang Heng construyó en China un aparato que indicaba la dirección de un sismo.' },
    { palabra: 'RÉPLICA', tema: 'sismos', nivel: 1,
      pista: 'Sismo menor que sigue al principal en la misma zona.',
      dato: 'Después de un sismo grande pueden ocurrir réplicas durante semanas o meses.' },
    { palabra: 'MAGNITUD', tema: 'sismos', nivel: 2,
      pista: 'Medida del tamaño de un sismo en su fuente.',
      dato: 'Un grado más de magnitud equivale a unas 31,6 veces más energía liberada.' },
    { palabra: 'INTENSIDAD', tema: 'sismos', nivel: 2,
      pista: 'Medida de los efectos de un sismo en un lugar concreto.',
      dato: 'La escala de Mercalli modificada la expresa con números romanos del I al XII.' },
    { palabra: 'SISMOGRAMA', tema: 'sismos', nivel: 2,
      pista: 'Registro gráfico que produce el instrumento que detecta los sismos.',
      dato: 'El tiempo entre la llegada de las ondas P y S permite estimar la distancia al sismo.' },
    { palabra: 'LICUACIÓN', tema: 'sismos', nivel: 3,
      pista: 'Fenómeno en el que una arena saturada de agua pierde resistencia al vibrar.',
      dato: 'El suelo se comporta como un líquido y los edificios pueden hundirse o inclinarse.' },
    { palabra: 'RICHTER', tema: 'sismos', nivel: 2,
      pista: 'Apellido del sismólogo que propuso en 1935 una escala de magnitud.',
      dato: 'Trabajó con Beno Gutenberg en el Instituto de Tecnología de California.' },
    // tectonica
    { palabra: 'SUBDUCCIÓN', tema: 'tectonica', nivel: 2,
      pista: 'Proceso en el que una placa se hunde bajo otra.',
      dato: 'La placa de Nazca se hunde bajo Sudamérica a unos 5–6 cm por año.' },
    { palabra: 'PANGEA', tema: 'tectonica', nivel: 1,
      pista: 'Supercontinente que, según Wegener, reunía todas las tierras emergidas.',
      dato: 'Su nombre viene del griego y significa «toda la tierra».' },
    { palabra: 'LITOSFERA', tema: 'tectonica', nivel: 2,
      pista: 'Capa rígida externa formada por la corteza y el manto superior.',
      dato: 'Está dividida en placas que se mueven unos pocos centímetros por año.' },
    { palabra: 'ASTENOSFERA', tema: 'tectonica', nivel: 3,
      pista: 'Capa del manto, sólida pero capaz de fluir lentamente, bajo las placas.',
      dato: 'Su comportamiento plástico permite que las placas se desplacen sobre ella.' },
    { palabra: 'DORSAL', tema: 'tectonica', nivel: 2,
      pista: 'Cordillera submarina donde se forma nueva corteza oceánica.',
      dato: 'Harry Hess propuso hacia 1962 que allí se expande el fondo oceánico.' },
    { palabra: 'FOSA OCEÁNICA', tema: 'tectonica', nivel: 2,
      pista: 'Depresión profunda del fondo marino donde una placa empieza a hundirse.',
      dato: 'La más profunda conocida es la fosa de las Marianas, en el Pacífico occidental.' },
    { palabra: 'CONVECCIÓN', tema: 'tectonica', nivel: 2,
      pista: 'Movimiento de un material caliente que sube y uno frío que baja.',
      dato: 'En el manto ocurre a escala de millones de años y ayuda a mover las placas.' },
    { palabra: 'NAZCA', tema: 'tectonica', nivel: 1,
      pista: 'Placa oceánica que subduce bajo la costa pacífica de Sudamérica.',
      dato: 'Lleva el nombre de la región de Nazca, en el sur del Perú.' },
    { palabra: 'MANTO', tema: 'tectonica', nivel: 1,
      pista: 'Capa de la Tierra situada entre la corteza y el núcleo.',
      dato: 'Es la capa más voluminosa del planeta: cerca del 84 % de su volumen.' },
    // clima
    { palabra: 'BARÓMETRO', tema: 'clima', nivel: 1,
      pista: 'Instrumento que mide la presión atmosférica.',
      dato: 'Evangelista Torricelli construyó el primer barómetro de mercurio en 1643.' },
    { palabra: 'PLUVIÓMETRO', tema: 'clima', nivel: 1,
      pista: 'Instrumento que mide la cantidad de lluvia caída.',
      dato: '1 mm de lluvia equivale a 1 litro de agua sobre cada metro cuadrado.' },
    { palabra: 'HUMEDAD', tema: 'clima', nivel: 1,
      pista: 'Cantidad de vapor de agua presente en el aire.',
      dato: 'La humedad relativa media de Cartago es de 74,8 % (IDEAM, 2005-2023).' },
    { palabra: 'TROPOSFERA', tema: 'clima', nivel: 2,
      pista: 'Capa más baja de la atmósfera, donde ocurren casi todos los fenómenos del tiempo.',
      dato: 'En ella la temperatura suele disminuir con la altura.' },
    { palabra: 'CUMULONIMBO', tema: 'clima', nivel: 2,
      pista: 'Nube de gran desarrollo vertical que produce tormentas eléctricas.',
      dato: 'Puede superar los 10 km de altura y producir rayos, aguaceros y granizo.' },
    { palabra: 'ROCÍO', tema: 'clima', nivel: 1,
      pista: 'Gotitas de agua que se condensan sobre superficies frías al amanecer.',
      dato: 'Se forma cuando la superficie se enfría hasta el punto de saturación del aire.' },
    { palabra: 'ANEMÓMETRO', tema: 'clima', nivel: 2,
      pista: 'Instrumento que mide la velocidad del viento.',
      dato: 'El de cazoletas gira más rápido cuanto más fuerte sopla el viento.' },
    { palabra: 'BIMODAL', tema: 'clima', nivel: 3,
      pista: 'Régimen de lluvias con dos temporadas lluviosas al año.',
      dato: 'En Cartago los picos de lluvia son abril y noviembre (normal 1991-2020, estación Palmasola).' },
    { palabra: 'INVERNADERO', tema: 'clima', nivel: 2,
      pista: 'Efecto natural por el que algunos gases retienen parte del calor de la superficie.',
      dato: 'Sin él, la temperatura media del planeta sería de unos −18 °C.' },
    // enso
    { palabra: 'TERMOCLINA', tema: 'enso', nivel: 3,
      pista: 'Capa del océano donde la temperatura baja rápidamente con la profundidad.',
      dato: 'Durante El Niño se hace más profunda en el Pacífico oriental.' },
    { palabra: 'ALISIOS', tema: 'enso', nivel: 2,
      pista: 'Vientos que soplan de este a oeste en la zona tropical.',
      dato: 'Se debilitan durante El Niño y se refuerzan durante La Niña.' },
    { palabra: 'SURGENCIA', tema: 'enso', nivel: 3,
      pista: 'Ascenso de agua fría y rica en nutrientes desde el fondo del mar.',
      dato: 'Frente a Perú se debilita con El Niño, lo que afecta la pesca.' },
    { palabra: 'ANOMALÍA', tema: 'enso', nivel: 2,
      pista: 'Diferencia entre un valor medido y su promedio de referencia.',
      dato: 'El ONI es una anomalía de la temperatura del mar en la región Niño 3.4.' },
    { palabra: 'OSCILACIÓN', tema: 'enso', nivel: 2,
      pista: 'Sube y baja de la presión entre el Pacífico oriental y el occidental.',
      dato: 'Gilbert Walker describió la Oscilación del Sur en la década de 1920.' },
    { palabra: 'NEUTRAL', tema: 'enso', nivel: 1,
      pista: 'Fase del ENSO en la que no hay ni El Niño ni La Niña.',
      dato: 'Ocurre cuando el ONI está entre −0,5 y +0,5 °C.' },
    { palabra: 'TELECONEXIÓN', tema: 'enso', nivel: 3,
      pista: 'Relación entre fenómenos climáticos de regiones muy lejanas.',
      dato: 'Por ella, el calentamiento del Pacífico puede cambiar las lluvias en los Andes.' },
    { palabra: 'SEQUÍA', tema: 'enso', nivel: 1,
      pista: 'Periodo prolongado con mucha menos lluvia de la normal.',
      dato: 'Con El Niño, la región Andina tiende a tener menos lluvia y más calor.' },
    // agua
    { palabra: 'CUENCA', tema: 'agua', nivel: 1,
      pista: 'Territorio cuyas aguas drenan hacia una misma salida.',
      dato: 'Está limitada por divisorias de aguas, normalmente en las partes altas.' },
    { palabra: 'CAUDAL', tema: 'agua', nivel: 1,
      pista: 'Volumen de agua que pasa por una sección de un río cada segundo.',
      dato: 'El caudal medio del río Cauca en Anacaro es de unos 399 m³/s (CVC-Univalle).' },
    { palabra: 'AFLUENTE', tema: 'agua', nivel: 1,
      pista: 'Río que entrega sus aguas a otro mayor.',
      dato: 'El río La Vieja entrega sus aguas al río Cauca.' },
    { palabra: 'ESCORRENTÍA', tema: 'agua', nivel: 2,
      pista: 'Agua de lluvia que corre sobre la superficie del terreno.',
      dato: 'El pavimento la aumenta porque impide que el agua se infiltre.' },
    { palabra: 'ACUÍFERO', tema: 'agua', nivel: 2,
      pista: 'Formación del subsuelo que almacena agua y la deja circular.',
      dato: 'No es un lago subterráneo: el agua ocupa poros y grietas de rocas y sedimentos.' },
    { palabra: 'INFILTRACIÓN', tema: 'agua', nivel: 2,
      pista: 'Entrada del agua de lluvia en el suelo.',
      dato: 'La cobertura vegetal la favorece y así se recargan los acuíferos.' },
    { palabra: 'RÍO LA VIEJA', tema: 'agua', nivel: 1,
      pista: 'Río que pasa por Cartago y es afluente del Cauca.',
      dato: 'Su caudal medio en Cartago es de unos 96,4 m³/s (POMCA).' },
    { palabra: 'TRANSPIRACIÓN', tema: 'agua', nivel: 2,
      pista: 'Salida de vapor de agua por las hojas de las plantas.',
      dato: 'Junto con la evaporación forma la evapotranspiración.' },
    // riesgo
    { palabra: 'AMENAZA', tema: 'riesgo', nivel: 1,
      pista: 'Fenómeno que puede ocurrir y causar daños, como un sismo o una creciente.',
      dato: 'Puede ser natural o causada por las personas, como un incendio.' },
    { palabra: 'VULNERABILIDAD', tema: 'riesgo', nivel: 2,
      pista: 'Susceptibilidad de personas o bienes a sufrir daños.',
      dato: 'Construir con la norma sismorresistente la reduce.' },
    { palabra: 'SIMULACRO', tema: 'riesgo', nivel: 1,
      pista: 'Ejercicio práctico que imita una emergencia para entrenarse.',
      dato: 'Permite encontrar fallas del plan escolar antes de una emergencia real.' },
    { palabra: 'EVACUACIÓN', tema: 'riesgo', nivel: 1,
      pista: 'Salida ordenada de las personas hacia un lugar seguro.',
      dato: 'Regla de oro: no correr, no gritar, no empujar y no regresar.' },
    { palabra: 'RESILIENCIA', tema: 'riesgo', nivel: 3,
      pista: 'Capacidad de una comunidad para resistir, adaptarse y recuperarse.',
      dato: 'Se fortalece con preparación, organización y redes de apoyo.' },
    { palabra: 'BOTIQUÍN', tema: 'riesgo', nivel: 1,
      pista: 'Caja con elementos de primeros auxilios.',
      dato: 'Debe estar en el kit de emergencia junto con agua, linterna y pito.' },
    { palabra: 'ALERTA TEMPRANA', tema: 'riesgo', nivel: 2,
      pista: 'Sistema de monitoreo y aviso que permite actuar antes de un evento.',
      dato: 'Combina vigilancia de la amenaza, aviso oportuno y una comunidad preparada.' },
    { palabra: 'BRIGADISTA', tema: 'riesgo', nivel: 1,
      pista: 'Persona entrenada que apoya la evacuación y los primeros auxilios.',
      dato: 'En los colegios hay brigadas de evacuación, primeros auxilios y control de incendios.' },
    { palabra: 'PREVENCIÓN', tema: 'riesgo', nivel: 2,
      pista: 'Conjunto de acciones para evitar que se generen nuevos riesgos.',
      dato: 'La Ley 1523 de 2012 organiza la gestión del riesgo en conocimiento, reducción y manejo de desastres.' },
    // territorio
    { palabra: 'CARTAGO', tema: 'territorio', nivel: 1,
      pista: 'Municipio del norte del Valle del Cauca situado entre dos ríos.',
      dato: 'Está a unos 917 m de altitud, con una presión típica de unos 910 hPa.' },
    { palabra: 'RÍO CAUCA', tema: 'territorio', nivel: 1,
      pista: 'Gran río que recorre el valle interandino de sur a norte.',
      dato: 'Desemboca en el río Magdalena.' },
    { palabra: 'PALMASOLA', tema: 'territorio', nivel: 3,
      pista: 'Estación del IDEAM en Cartago usada para la normal de lluvia.',
      dato: 'Su lluvia normal 1991-2020 es de unos 1 468 mm al año.' },
    { palabra: 'PISO TÉRMICO', tema: 'territorio', nivel: 2,
      pista: 'Franja de altitud con condiciones de temperatura parecidas.',
      dato: 'Por su altitud, Cartago pertenece al piso cálido.' },
    { palabra: 'INTERANDINO', tema: 'territorio', nivel: 2,
      pista: 'Tipo de valle situado entre dos cordilleras de los Andes.',
      dato: 'El valle del río Cauca está entre las cordilleras Occidental y Central.' },
    { palabra: 'EJE CAFETERO', tema: 'territorio', nivel: 1,
      pista: 'Región de Caldas, Risaralda y Quindío vecina de Cartago.',
      dato: 'El 25 de enero de 1999 un sismo de magnitud cercana a 6 afectó sobre todo a Armenia y Pereira.' },
    { palabra: 'CORDILLERA', tema: 'territorio', nivel: 1,
      pista: 'Cadena de montañas; en Colombia los Andes forman tres.',
      dato: 'Las tres cordilleras colombianas son la Occidental, la Central y la Oriental.' },
    { palabra: 'ALTITUD', tema: 'territorio', nivel: 1,
      pista: 'Distancia vertical de un lugar sobre el nivel del mar.',
      dato: 'De Cartago (917 m) a Bogotá (2 547 m) la temperatura media baja unos 10 °C.' }
  ];

  return { TEMAS, PREGUNTAS, PALABRAS, version: '1.0' };
})();
if (typeof module !== 'undefined') module.exports = BancoPreguntas;
