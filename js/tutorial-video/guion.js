/**
 * guion.js — Fuente única de verdad del texto del Video Tutorial Animado
 * Cartago Viva 360 IA · TutAIna Hackathon Cartago 2026
 *
 * Convención del Método Maestro:
 *  - t: subtítulo en pantalla (<= 170 caracteres, español formal «usted», coma decimal SI).
 *  - v: lectura fonética para voz neuronal (es-CO-SalomeNeural), sin abreviaturas ni símbolos ambiguos.
 *  - Cada capítulo tiene entre 4 y 5 frases (~35–50 s en promedio).
 *  - Nunca mencionar números de versión en la narración para no invalidar el audio.
 */
(function (root) {
  'use strict';

  const GUION = [
    {
      id: 'cap01',
      parte: 'I · Territorio y propósito',
      ch: 'Bienvenida a Cartago Viva 360 IA',
      icono: '🗺️',
      beats: [
        {
          t: 'Cartago está entre dos cordilleras, sobre la subducción de la placa de Nazca, entre los ríos La Vieja y Cauca, y bajo la influencia de El Niño y La Niña.',
          v: 'Cartago está entre dos cordilleras, sobre la subducción de la placa de Nazca, entre los ríos La Vieja y Cauca, y bajo la influencia de El Niño y La Niña.'
        },
        {
          t: 'Los datos científicos existen en el USGS, la NOAA, el IDEAM y Copernicus, pero suelen estar dispersos, en inglés y lejos del aula y de las familias.',
          v: 'Los datos científicos existen en el Servicio Geológico de los Estados Unidos, la NOA, el IDEAM y Copérnicus, pero suelen estar dispersos, en inglés y lejos del aula y de las familias.'
        },
        {
          t: 'Además, casi toda la prevención depende del oído: sirenas, radio y perifoneo. Para una persona sorda, una emergencia puede ocurrir en completo silencio.',
          v: 'Además, casi toda la prevención depende del oído: sirenas, radio y perifoneo. Para una persona sorda, una emergencia puede ocurrir en completo silencio.'
        },
        {
          t: 'Cartago Viva 360 IA une esos datos abiertos en una aplicación web sin instalación para aprender antes del evento y actuar mejor durante la emergencia.',
          v: 'Cartago Viva tres sesenta inteligencia artificial une esos datos abiertos en una aplicación web sin instalación para aprender antes del evento y actuar mejor durante la emergencia.'
        },
        {
          t: 'Desde la barra superior usted elige entre cuatro modos: Ciudadano, Educativo, Científico y Docente, además de Avisar, SeñaSegura y Mi perfil.',
          v: 'Desde la barra superior usted elige entre cuatro modos: Ciudadano, Educativo, Científico y Docente, además de Avisar, Seña Segura y Mi perfil.'
        }
      ]
    },
    {
      id: 'cap02',
      parte: 'II · Cartografía y amenaza sísmica',
      ch: 'Mapa 3D, capas y sismos reales',
      icono: '🌋',
      beats: [
        {
          t: 'El mapa tridimensional reúne las ocho comunas oficiales de Cartago, 213 barrios, 26 colegios y universidades, ríos, reservas y 16 municipios vecinos.',
          v: 'El mapa tridimensional reúne las ocho comunas oficiales de Cartago, doscientos trece barrios, veintiséis colegios y universidades, ríos, reservas y dieciséis municipios vecinos.'
        },
        {
          t: 'En el panel izquierdo Capas usted activa cada capa, cambia entre siete mapas base con relieve 3D y consulta fichas al pasar el cursor.',
          v: 'En el panel izquierdo Capas usted activa cada capa, cambia entre siete mapas base con relieve tridimensional y consulta fichas al pasar el cursor.'
        },
        {
          t: 'Los epicentros y columnas 3D muestran 470 sismos observados por el USGS desde 1973 a menos de 200 km, coloreados según su profundidad.',
          v: 'Los epicentros y columnas tridimensionales muestran cuatrocientos setenta sismos observados por el Servicio Geológico desde mil novecientos setenta y tres a menos de doscientos kilómetros, coloreados según su profundidad.'
        },
        {
          t: 'Al mover el filtro de años hacia adelante hasta 2050, la aplicación calcula la probabilidad de Poisson de al menos un sismo en ese plazo.',
          v: 'Al mover el filtro de años hacia adelante hasta dos mil cincuenta, la aplicación calcula la probabilidad de Puasón de al menos un sismo en ese plazo.'
        },
        {
          t: 'Cada cifra muestra su origen —Observado, Pronóstico, Modelo o Simulación— porque la aplicación educa con rigor y nunca predice terremotos.',
          v: 'Cada cifra muestra su origen: Observado, Pronóstico, Modelo o Simulación, porque la aplicación educa con rigor y nunca predice terremotos.'
        }
      ]
    },
    {
      id: 'cap03',
      parte: 'III · Inteligencia artificial verificable',
      ch: 'VIVA IA: intérprete con herramientas',
      icono: '✨',
      beats: [
        {
          t: 'En la pestaña IA, VIVA IA no es un chat que opina: es un intérprete que invoca catorce herramientas reales de la aplicación sobre datos verificables.',
          v: 'En la pestaña I A, Viva I A no es un chat que opina: es un intérprete que invoca catorce herramientas reales de la aplicación sobre datos verificables.'
        },
        {
          t: 'Si usted pregunta por el sismo de Armenia de 1999, VIVA IA consulta el catálogo del USGS, vuela el mapa y simula las ondas P y S hacia Cartago.',
          v: 'Si usted pregunta por el sismo de Armenia de mil novecientos noventa y nueve, Viva I A consulta el catálogo sísmico, vuela el mapa y simula las ondas P y S hacia Cartago.'
        },
        {
          t: 'Con magnitud 6,1 a 38,0 km y 17,0 km de profundidad, el modelo homogéneo estima 6,9 s para la onda P y 11,9 s para la onda S.',
          v: 'Con magnitud seis coma uno a treinta y ocho kilómetros y diecisiete kilómetros de profundidad, el modelo homogéneo estima seis coma nueve segundos para la onda P y once coma nueve segundos para la onda S.'
        },
        {
          t: 'Cada respuesta cita su fuente, adapta el nivel al modo activo, puede abrirse en ventana grande o leerse en voz alta, y la clave gratuita queda solo en su navegador.',
          v: 'Cada respuesta cita su fuente, adapta el nivel al modo activo, puede abrirse en ventana grande o leerse en voz alta, y la clave gratuita queda solo en su navegador.'
        }
      ]
    },
    {
      id: 'cap04',
      parte: 'IV · Monitoreo y física sísmica',
      ch: 'Indicadores en vivo, Datos y Ciencia',
      icono: '📈',
      beats: [
        {
          t: 'En la parte superior, cuatro tarjetas arrastrables resumen sismos observados, el índice ONI de la NOAA, el pronóstico de Open-Meteo y el caudal modelado por GloFAS.',
          v: 'En la parte superior, cuatro tarjetas arrastrables resumen sismos observados, el índice ONI de la NOA, el pronóstico de Open Meteo y el caudal modelado por GloFAS.'
        },
        {
          t: 'En la pestaña Datos se despliegan las series completas: el trimestre SON 2026 marcó un ONI de +2,73 °C, el valor más alto registrado desde 1950.',
          v: 'En la pestaña Datos se despliegan las series completas: el trimestre septiembre octubre noviembre de dos mil veintiséis marcó un ONI de más dos coma setenta y tres grados Celsius, el valor más alto registrado desde mil novecientos cincuenta.'
        },
        {
          t: 'La pestaña Ciencia reúne siete guías verificadas sobre sismos, fallas, El Niño, vendavales, deslizamientos, crecientes y radiación ultravioleta.',
          v: 'La pestaña Ciencia reúne siete guías verificadas sobre sismos, fallas, El Niño, vendavales, deslizamientos, crecientes y radiación ultravioleta.'
        },
        {
          t: 'En el laboratorio de energía, log₁₀(E/J) ≈ 1,5·Mw + 4,8 muestra que el sismo de San José del Palmar M 7,4 liberó 89,1 veces la energía del de Armenia M 6,1.',
          v: 'En el laboratorio de energía, el logaritmo base diez de la energía en julios es aproximadamente uno coma cinco por la magnitud de momento más cuatro coma ocho, lo que muestra que el sismo de San José del Palmar de magnitud siete coma cuatro liberó ochenta y nueve coma una veces la energía del sismo de Armenia de magnitud seis coma uno.'
        }
      ]
    },
    {
      id: 'cap05',
      parte: 'V · Preparación en movimiento',
      ch: 'Simulador de evacuación y movilidad',
      icono: '🚨',
      beats: [
        {
          t: 'En la pestaña Evacuar usted elige el escenario —Sismo o Inundación—, el punto de partida desde su ubicación, su casa o un colegio, y el sitio seguro de destino.',
          v: 'En la pestaña Evacuar usted elige el escenario, Sismo o Inundación, el punto de partida desde su ubicación, su casa o un colegio, y el sitio seguro de destino.'
        },
        {
          t: 'El simulador compara cuatro modos —a pie, bicicleta, moto y carro— según la hora del día y audita 561 vías de OpenStreetMap para evitar rutas en contravía.',
          v: 'El simulador compara cuatro modos, a pie, bicicleta, moto y carro, según la hora del día y audita quinientas sesenta y una vías de Open Street Map para evitar rutas en contravía.'
        },
        {
          t: 'La velocidad peatonal sigue el modelo de Weidmann, el tráfico usa la función BPR y 500 corridas de Monte Carlo estiman los percentiles P10, P50 y P90.',
          v: 'La velocidad peatonal sigue el modelo de Weidmann, el tráfico usa la función B P R y quinientas corridas de Montecarlo estiman los percentiles P diez, P cincuenta y P noventa.'
        },
        {
          t: 'Al iniciar el simulacro, el vehículo recorre la ruta animada con guía paso a paso, y en el celular usted puede activar la brújula hacia el punto seguro.',
          v: 'Al iniciar el simulacro, el vehículo recorre la ruta animada con guía paso a paso, y en el celular usted puede activar la brújula hacia el punto seguro.'
        }
      ]
    },
    {
      id: 'cap06',
      parte: 'VI · Gestión del riesgo inclusiva',
      ch: 'SeñaSegura: alerta accesible e inclusión',
      icono: '🤟',
      beats: [
        {
          t: 'SeñaSegura fue diseñada para que ninguna persona sorda viva una emergencia en silencio. Puede lanzarse sola o acoplada al simulacro de evacuación.',
          v: 'Seña Segura fue diseñada para que ninguna persona sorda viva una emergencia en silencio. Puede lanzarse sola o acoplada al simulacro de evacuación.'
        },
        {
          t: 'Su alerta visual usa alto contraste sin destellos, vibración y pictogramas claros de agáchate, cúbrete y sujétate, comunicando el peligro por color, forma y texto.',
          v: 'Su alerta visual usa alto contraste sin destellos, vibración y pictogramas claros de agáchate, cúbrete y sujétate, comunicando el peligro por color, forma y texto.'
        },
        {
          t: 'En Auxilio, tocar un pictograma hace que el teléfono hable en voz alta por la persona, mientras lo que dice el rescatista se transcribe en texto grande.',
          v: 'En Auxilio, tocar un pictograma hace que el teléfono hable en voz alta por la persona, mientras lo que dice el rescatista se transcribe en texto grande.'
        },
        {
          t: 'También ofrece Vía segura con el reto «¿Dónde me detengo?», un sismógrafo educativo de bolsillo y lectura fácil asistida por VIVA IA.',
          v: 'También ofrece Vía segura con el reto Dónde me detengo, un sismógrafo educativo de bolsillo y lectura fácil asistida por Viva I A.'
        },
        {
          t: 'Por rigor ético, la aplicación no inventa señas ni reemplaza al 123: la lengua de señas colombiana se construirá junto con INSOR, FENASCOL y la comunidad sorda.',
          v: 'Por rigor ético, la aplicación no inventa señas ni reemplaza al uno dos tres: la lengua de señas colombiana se construirá junto con INSOR, FENASCOL y la comunidad sorda.'
        }
      ]
    },
    {
      id: 'cap07',
      parte: 'VII · Comunicación familiar y privacidad',
      ch: 'Avisar a mi familia y Mi perfil',
      icono: '💬',
      beats: [
        {
          t: 'Después de un sismo las llamadas telefónicas se saturan. El botón Avisar abre un mensajero rápido pensado para enviar texto liviano por WhatsApp o SMS.',
          v: 'Después de un sismo las llamadas telefónicas se saturan. El botón Avisar abre un mensajero rápido pensado para enviar texto liviano por WhatsApp o mensaje de texto.'
        },
        {
          t: 'Usted combina chips como «Estoy bien», «Me encuentro en…» o «Necesito ayuda», revisa la vista previa y decide manualmente cuándo enviar el mensaje.',
          v: 'Usted combina mensajes rápidos como Estoy bien, Me encuentro en, o Necesito ayuda, revisa la vista previa y decide manualmente cuándo enviar el mensaje.'
        },
        {
          t: 'En Mi perfil guarda su casa, colegio y contactos. La dirección colombiana se calcula localmente sobre el callejero de Cartago, sin enviar su ubicación a servidores.',
          v: 'En Mi perfil guarda su casa, colegio y contactos. La dirección colombiana se calcula localmente sobre el callejero de Cartago, sin enviar su ubicación a servidores.'
        },
        {
          t: 'En todo momento dispone del modo en tiempo real para actualizar su posición en camino y del acceso directo para llamar a la línea de emergencias 123.',
          v: 'En todo momento dispone del modo en tiempo real para actualizar su posición en camino y del acceso directo para llamar a la línea de emergencias uno dos tres.'
        }
      ]
    },
    {
      id: 'cap08',
      parte: 'VIII · Aprender antes del evento',
      ch: 'Modo Educativo: cuaderno interactivo',
      icono: '🎓',
      beats: [
        {
          t: 'Al cambiar al modo Educativo se abre un cuaderno interactivo de diez secciones sobre clima y sismos, con ecuaciones compuestas en KaTeX y simulaciones vivas.',
          v: 'Al cambiar al modo Educativo se abre un cuaderno interactivo de diez secciones sobre clima y sismos, con ecuaciones compuestas en KaTeX y simulaciones vivas.'
        },
        {
          t: 'Los estudiantes exploran la presión barométrica —903,5 hPa a 917 m en Cartago—, el gradiente térmico de 6,5 °C/km y el punto de rocío de Magnus.',
          v: 'Los estudiantes exploran la presión barométrica, novecientos tres coma cinco hectopascales a novecientos diecisiete metros en Cartago, el gradiente térmico de seis coma cinco grados Celsius por kilómetro y el punto de rocío de Magnus.'
        },
        {
          t: 'Con la normal oficial del IDEAM en Palmasola (1 467,8 mm anuales), descubren el régimen bimodal de lluvias en abril–mayo y octubre–noviembre.',
          v: 'Con la normal oficial del IDEAM en Palmasola, mil cuatrocientos sesenta y siete coma ocho milímetros anuales, descubren el régimen bimodal de lluvias en abril y mayo, y en octubre y noviembre.'
        },
        {
          t: 'En las secciones de placas y sismos practican el método S − P (d ≈ 8,4·Δt) y comprenden por qué la subducción bajo el Eje Cafetero genera sismicidad continua.',
          v: 'En las secciones de placas y sismos practican el método S menos P, distancia aproximadamente igual a ocho coma cuatro por el intervalo de tiempo, y comprenden por qué la subducción bajo el Eje Cafetero genera sismicidad continua.'
        }
      ]
    },
    {
      id: 'cap09',
      parte: 'IX · Ciencia de datos y modelación',
      ch: 'Modo Científico: estadística y Python',
      icono: '🔬',
      beats: [
        {
          t: 'El modo Científico ofrece quince secciones de análisis cuantitativo con los datos reales de Cartago: tectónica, estadística sísmica, series de tiempo e inferencia.',
          v: 'El modo Científico ofrece quince secciones de análisis cuantitativo con los datos reales de Cartago: tectónica, estadística sísmica, series de tiempo e inferencia.'
        },
        {
          t: 'En Gutenberg–Richter, Aki–Utsu entrega b = 0,956 ± 0,074 desde Mc = 4,7; tras desagrupar réplicas, la prueba KS no rechaza el proceso de Poisson (p = 0,69).',
          v: 'En Gutenberg Richter, el estimador de Aki Utsu entrega b igual a cero coma novecientos cincuenta y seis más o menos cero coma cero setenta y cuatro desde magnitud de completitud cuatro coma siete; tras desagrupar réplicas, la prueba de Kolmogorov Smirnov no rechaza el proceso de Puasón con p igual a cero coma sesenta y nueve.'
        },
        {
          t: 'Para el índice ONI, un modelo autorregresivo AR(6) con validación retrospectiva desde el año 2000 supera a la persistencia y a la climatología en todos los horizontes.',
          v: 'Para el índice ONI, un modelo autorregresivo A R seis con validación retrospectiva desde el año dos mil supera a la persistencia y a la climatología en todos los horizontes.'
        },
        {
          t: 'Incluye un plano cartesiano estilo GeoGebra con cuatro temas, simulación de resonancia sísmica con Newmark y celdas de Python real en el navegador con Pyodide.',
          v: 'Incluye un plano cartesiano estilo GeoGebra con cuatro temas, simulación de resonancia sísmica con Newmark y celdas de Python real en el navegador con Paiodaid.'
        }
      ]
    },
    {
      id: 'cap10',
      parte: 'X · Aula, gamificación y cierre',
      ch: 'Modo Docente, juegos, PWA y ética',
      icono: '📋',
      beats: [
        {
          t: 'El modo Docente comienza con el Semáforo de la jornada según calor, radiación UV, lluvia, ONI y sismos recientes, junto con simulacros con cronómetro y rúbrica.',
          v: 'El modo Docente comienza con el Semáforo de la jornada según calor, radiación ultravioleta, lluvia, ONI y sismos recientes, junto con simulacros con cronómetro y rúbrica.'
        },
        {
          t: 'El banco de 200 preguntas tipo ICFES impulsa la Ruleta del saber, el Ahorcado, la Escalera, el Examen calificable con diploma y dos arcades educativos de Cartago.',
          v: 'El banco de doscientas preguntas tipo ICFES impulsa la Ruleta del saber, el Ahorcado, la Escalera, el Examen calificable con diploma y dos arcades educativos de Cartago.'
        },
        {
          t: 'En la pestaña Avisos, VIVA IA ayuda a redactar comunicados para acudientes con los datos del día; siempre una persona revisa y autoriza el envío.',
          v: 'En la pestaña Avisos, Viva I A ayuda a redactar comunicados para acudientes con los datos del día; siempre una persona revisa y autoriza el envío.'
        },
        {
          t: 'Como aplicación web progresiva, se instala en celulares y computadores sin cuentas ni servidores, protegiendo la privacidad de estudiantes y familias.',
          v: 'Como aplicación web progresiva, se instala en celulares y computadores sin cuentas ni servidores, protegiendo la privacidad de estudiantes y familias.'
        },
        {
          t: 'Cartago Viva 360 IA: nuestro territorio es nuestro laboratorio. Que nadie aprenda a protegerse tarde, y que nadie viva la emergencia en silencio.',
          v: 'Cartago Viva tres sesenta inteligencia artificial: nuestro territorio es nuestro laboratorio. Que nadie aprenda a protegerse tarde, y que nadie viva la emergencia en silencio.'
        }
      ]
    }
  ];

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GUION };
  }
  if (root) {
    root.CV360_TUTORIAL_GUION = GUION;
  }
})(typeof window !== 'undefined' ? window : globalThis);
