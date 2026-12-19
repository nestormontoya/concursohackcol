# Cartago Viva 360 IA

**Nuestro territorio, nuestro laboratorio.** Plataforma educativa y ciudadana con un mapa 3D de Cartago (Valle del Cauca, Colombia) y sus alrededores, datos científicos reales y un asistente de inteligencia artificial, **VIVA IA**, para aprender sobre sismos, clima, El Niño, ríos y gestión del riesgo, y para actuar mejor cuando la tierra tiembla.

Proyecto para la **TutAIna Hackathon Cartago 2026 — categoría Educación**.

| | |
|---|---|
| 🌐 **Pruébala ya** | <https://nestormontoya.github.io/concursohackcol/> (también en <https://profenestor.com/cartagoviva/>) |
| 📲 **Instálala** | Botón «📲 Instalar app» en la app (Android, iPhone y PC) o la [APK firmada](descargas/cartago-viva-360-ia.apk) |
| 🎤 **Guía de exposición** | [PDF de 8 páginas](docs/guia-exposicion/Cartago_Viva_360_IA_Guia_de_exposicion.pdf) |
| 📖 **Manual** | [docs/MANUAL_USUARIO.md](docs/MANUAL_USUARIO.md) |

<p align="center"><img src="docs/qr/qr_github.png" alt="QR para abrir la app" width="160"></p>

## El problema

Cartago está entre dos cordilleras, sobre la zona donde la placa de Nazca se hunde bajo Sudamérica, junto a los ríos La Vieja y Cauca, y con un clima que cambia con El Niño y La Niña. En el catálogo del USGS hay **470 sismos de magnitud 4 o más a menos de 200 km de Cartago desde 1970**; el de Armenia de 1999 ocurrió a unos 38 km.

Los datos para entender ese territorio existen (USGS, NOAA, IDEAM, Copernicus, OpenStreetMap), pero están **dispersos, en inglés, en formatos técnicos y lejos del aula y de la casa**. Nadie los traduce a «qué significa para mi barrio» y «qué hago».

**Quiénes lo viven (caso ilustrativo, no un piloto realizado):**

- **Una docente de ciencias de un colegio de Cartago.** Después de un temblor sus estudiantes preguntan qué pasó. Preparar una clase con datos reales le toma horas que no tiene.
- **Una familia de un barrio cercano al río La Vieja.** Nunca ha practicado por dónde salir ni cómo avisar que está bien cuando las líneas se saturan.
- **Una estudiante sorda.** Las alarmas, el perifoneo y la radio no le llegan; casi toda la preparación ante emergencias depende del oído.

## La solución

Una sola aplicación web, gratuita y sin cuentas, que se abre en el celular o en el PC, **se instala como app y funciona sin internet** tras la primera visita (unos 39 MB guardados en el aparato). Junta esos datos en un mapa de la ciudad y los convierte en:

1. **Aprendizaje** — cuaderno educativo, laboratorio científico, juegos por niveles, examen tipo ICFES y talleres imprimibles.
2. **Preparación** — simulacro de evacuación desde tu ubicación real (GPS), aviso a la familia por WhatsApp o SMS y alerta visual accesible (SeñaSegura).
3. **Comprensión** — **VIVA IA** explica cada dato al nivel de quien pregunta, usando las herramientas de la app, sin inventar cifras.

**Para la docente:** en dos minutos tiene un taller o un examen tipo ICFES con datos de hoy, con clave, rúbrica y nota de 0 a 5. **Para la familia:** practica la ruta desde su casa al sitio seguro y deja listo el «estoy bien». **Para la estudiante sorda:** SeñaSegura da la alerta con destellos y pictogramas, y pide auxilio con frases listas o por voz.

## Qué hace

### Para la ciudadanía

| Módulo | Para qué sirve |
|---|---|
| 🗺️ **Mapa 3D** | Las 8 comunas, barrios, corregimientos y municipios vecinos, colegios y universidades, ríos, reservas y sismos en columnas 3D. Siete mapas base (vías, satélite, híbrido, OSM…), tooltips con población y datos de cada zona. |
| 📊 **Indicadores en vivo** | Sismos, clima, El Niño y caudal de los ríos en tarjetas arrastrables y plegables, cada cifra marcada como *Observado*, *Pronóstico*, *Modelo* o *Simulación*. Filtro de sismos por magnitud, distancia y años (hasta 2050), con la probabilidad de Poisson de al menos un sismo en ese plazo (estimación educativa, no pronóstico). |
| ✨ **VIVA IA** | Asistente que responde con datos verificables, mueve el mapa, explica fenómenos y prepara avisos. Usa herramientas declaradas (no inventa cifras) y se adapta al modo: ciudadano, educativo, científico o docente. Sin clave responde con su base de conocimiento local; con la clave gratuita de quien la usa (Gemini, Groq, Mistral, Cerebras, OpenRouter o Hugging Face) razona y usa herramientas. |
| 🚨 **Evacuación** | Rutas reales desde tu ubicación, tu casa, tu trabajo o un colegio hasta un sitio seguro, con un modelo de movilidad para pie, bici, moto y carro: densidad peatonal de Weidmann, congestión BPR, semáforos apagados tras un sismo, obstrucciones de Poisson y Monte Carlo (P10–P50–P90). Verifica que el vehículo **no vaya en contravía** según los sentidos viales de OpenStreetMap. Animación con el vehículo orientado y ventanas flotantes con la dirección de partida y de llegada. |
| 💬 **Avisar a mi familia** | Mensajero de emergencia: eliges a quién avisar, combinas mensajes rápidos (*Estoy bien*, *Me encuentro en…*, *Voy en camino*, *Ya llegué*, *Necesito ayuda*…), agregas tu ubicación con dirección colombiana aproximada, barrio y comuna, y lo envías por **WhatsApp** o por **SMS** (las líneas se saturan después de un sismo). Modo **en tiempo real**: el mensaje se actualiza mientras te mueves y la app te recuerda enviarlo. Vista previa con el formato de WhatsApp, copiar, compartir y llamar al 123. |
| 👤 **Mi perfil** | Lugares (residencia, trabajo, estudio) y familia. Las direcciones colombianas («Cra 6 # 13-50») se ubican **en el navegador** con el callejero de OpenStreetMap, y también al revés (coordenadas → dirección): no se envían a ningún servicio. |

### Para aprender y enseñar

| Modo | Qué trae |
|---|---|
| 🎓 **Educativo** | Cuaderno interactivo de clima y sismos para secundaria y primeros semestres: presión y altura, humedad y punto de rocío, lluvias y ZCIT, El Niño y La Niña, ondas sísmicas; con teoría, ecuaciones como en los libros (KaTeX), simulaciones y preguntas rápidas. |
| 🔬 **Científico** | Laboratorio de datos en 15 secciones: tablero en vivo, deriva continental, tectónica de placas (corte de la subducción bajo el Eje Cafetero), tipos de sismos, estadística sísmica (Gutenberg-Richter con b de Aki, magnitud de completitud, Poisson), El Niño-Oscilación del Sur, fenómenos climáticos, galería, Python, **pronósticos con incertidumbre** (AR del ONI con bandas y validación retrospectiva; conteo esperado de sismos con IC de Garwood), **inferencia** (bootstrap, permutación, regresión, KS), **modelos explicados**, **simulación** (Monte Carlo y edificio en resonancia con Newmark) y **datos reales** con CSV y consulta en vivo al USGS. |
| 📐 **Plano estilo GeoGebra** | Planos cartesianos con cuadrícula mayor y menor, marcas numeradas, zoom con la rueda, arrastre, ejes reescalables, escala logarítmica, puntos arrastrables y un panel plegable con temas, estilos de línea y descarga PNG. |
| 🐍 **Laboratorio Python** | Celdas editables que ejecutan **Python real en el navegador** (Pyodide: numpy, scipy, sympy, pandas, matplotlib) con los datos de la app. Nada se descarga hasta pulsar «Ejecutar»: antes se avisa el tamaño. |
| 📋 **Docente** | Semáforo de la jornada con el clima del día, simulacros con cronómetro, secuencias didácticas, rúbrica y el **Reto final**. **🧪 Examen tipo ICFES** con 6 tipos de pregunta, datos del estudiante, cantidad de preguntas y nota mínima/máxima configurables, diploma o constancia y registro del docente en CSV. **📝 Generador de talleres** imprimibles por grado (6.º a 11.º) con datos reales, clave de respuestas y rúbrica. |
| 🎮 **Juegos del saber** | **Ruleta del saber** (1 a 4 equipos, rachas y comodines), **Ahorcado del territorio**, **Escalera del saber** y **Examen tipo ICFES** (el docente elige cantidad de preguntas, nivel, temas y tiempo). Al final, **diploma** con nota de 0 a 5 y desempeño (Superior, Alto, Básico, Bajo), para imprimir o descargar. Panel de estadísticas con gráficas y exportación CSV. Dos juegos arcade originales: **Laberinto de Cartago** y **Brigada de rescate**. Música y efectos generados en el navegador, con control de volumen. |
| ❓ **Banco de preguntas** | 200 preguntas tipo ICFES en 7 temas (sismos, tectónica, clima, ENOS, agua, riesgo, territorio), 3 niveles y 3 competencias (uso del conocimiento, explicación, indagación), más 60 palabras con pista. Los 181 cálculos del banco se verificaron por un segundo método. |
| 🤟 **SeñaSegura** | Para personas sordas: alerta visual de simulacro (máximo 3 destellos por segundo), auxilio por voz y con frases listas, vía segura y sismógrafo con el acelerómetro del celular. Solo usa señas de la LSC documentadas. No es una alerta oficial. |
| 📣 **Avisos** | Comunicados para acudientes por WhatsApp o correo redactados con ayuda de la IA; una persona revisa y decide si los envía. |

## Cómo correrla

**En línea (lo más fácil):** abre <https://nestormontoya.github.io/concursohackcol/> en el celular o el PC.

**En tu equipo:** es HTML, CSS y JavaScript sin backend. Con Python instalado:

```powershell
python -m http.server 8001 --bind 127.0.0.1
```

y abre <http://localhost:8001>. En Windows basta con doble clic en `INICIAR_APP.bat`. (Abrir `index.html` directamente no funciona: el navegador bloquea la lectura de `data/` sin un servidor local.)

**IA (opcional).** En ⚙️ IA pega tu propia clave gratuita. La clave se guarda **solo en tu navegador** (`localStorage`, por origen: hay que cargarla en la misma dirección donde se usa); el repositorio no contiene claves.

## Cómo probarla

| Para ver… | Haz esto |
|---|---|
| Datos reales | Mira los indicadores de arriba: sismos (USGS), ONI (NOAA), clima (Open-Meteo), caudal (GloFAS). Toca uno para ver su fuente. |
| La IA en acción | En ✨ IA escribe: «Llévame a la Universidad del Valle y dime sus riesgos» o «Explícale a estudiantes de séptimo el sismo más fuerte cerca de Cartago». |
| Evacuación | 🚨 Evacuar → 📡 Mi ubicación real (o un colegio) → Iniciar simulacro. |
| Material docente | Modo Docente → 🧪 Examen tipo ICFES o 📝 Taller; o pídeselo a VIVA: «Crea un examen tipo ICFES de 10 preguntas sobre El Niño». |
| Sin conexión | Abre la app una vez, apaga el wifi y recárgala. |

**Qué es real:** el catálogo sísmico (USGS), el ONI (NOAA), el pronóstico (Open-Meteo), el caudal modelado (GloFAS), la cartografía (Gobernación del Valle y OpenStreetMap) y las rutas (OSRM).

**Qué es modelo o simulación:** la evacuación (Weidmann, BPR y Monte Carlo), la probabilidad de Poisson hasta 2050, las ondas P y S con velocidad constante, la alerta visual de SeñaSegura (no es oficial), el sismógrafo del celular (no es un instrumento calibrado) y el modelo 3D de la placa de Nazca. La interfaz rotula cada cifra como **Observado**, **Pronóstico**, **Modelo** o **Simulación**.

## Cómo usamos la IA

VIVA IA no es un chat que «opina»: es un **intérprete entre los datos científicos y la persona**. Recibe una pregunta en español común y **decide qué herramientas de la app usar**. Tiene 14, declaradas en `js/ia.js`: `volar_a`, `capas`, `buscar_sismos`, `seleccionar_sismo`, `simular_ondas`, `consultar_clima`, `consultar_rio`, `consultar_enso`, `info_comuna`, `buscar_barrio`, `explicar_tema`, `simular_evacuacion`, `preparar_aviso` y `laboratorio_energia`. Luego responde con esos datos y su fuente.

- **Mueve el mapa y actúa:** vuela a un barrio o colegio, enciende capas, selecciona un sismo, lanza una simulación.
- **Adapta la explicación** al modo elegido: ciudadano, estudiante, docente o científico.
- **Crea material de clase:** abre el examen tipo ICFES o el taller ya configurados a partir de lo que pide el docente (`js/viva-chat.js`).
- **Redacta** comunicados para acudientes y textos de lectura fácil para SeñaSegura; una persona revisa y decide si se envían.
- **Funciona sin clave:** una base de conocimiento local de 402 fragmentos del manual y los módulos (`data/conocimiento.json`, búsqueda BM25) responde preguntas sobre la app aunque no haya IA ni internet.

Sin la IA, el usuario tendría que saber qué filtro, capa o laboratorio abrir entre decenas de opciones y leer datos técnicos en inglés.

**Límites:** la IA no recibe la ubicación de la persona, solo cita lo que devuelven las herramientas, puede equivocarse (la respuesta lo advierte) y **no predice sismos**.

**IA para construir.** Usamos asistentes de IA (Claude Code, Gemini, Antigravity) para programar, ilustrar y producir el video tutorial. Lo declaramos, pero no lo contamos como la innovación: la innovación es la IA dentro de la experiencia del usuario.

## Recorrido de la demo (3 minutos)

1. **Problema (30 s):** la docente, el temblor y sus estudiantes.
2. **Mapa + VIVA (60 s):** sismos reales en 3D; «Explícale este sismo a estudiantes de séptimo» → VIVA mueve el mapa y adapta el lenguaje.
3. **Evacuación (30 s):** 📡 Mi ubicación real → simulacro con tiempo P10–P50–P90.
4. **Docente (30 s):** 🧪 Examen tipo ICFES → una respuesta → nota y diploma.
5. **Cierre (30 s):** «No predecimos terremotos: ayudamos a Cartago a comprender su territorio y prepararse».

Guion completo de semifinal y final en la [guía de exposición](docs/guia-exposicion/Cartago_Viva_360_IA_Guia_de_exposicion.pdf).

## Datos y fuentes

| Dato | Fuente |
|---|---|
| Comunas, barrios, perímetro, reservas, equipamientos, espacio público | Gobernación del Valle del Cauca (servicio cartográfico CARTAGO) |
| Calles, sentidos viales, colegios, ríos, corregimientos, municipios | © Colaboradores de OpenStreetMap (ODbL) |
| Sismos M ≥ 4 a 200 km desde 1970 | USGS Earthquake Catalog |
| Índice ONI (El Niño / La Niña) | NOAA Climate Prediction Center |
| Pronóstico del tiempo | Open-Meteo (CC BY 4.0) |
| Caudal de los ríos | Copernicus GloFAS vía Open-Meteo Flood API |
| Normales de lluvia y temperatura de Cartago | IDEAM (estaciones Palmasola 26100830 y Zaragoza-AUT 26105250) |
| Rutas | OSRM de FOSSGIS sobre OpenStreetMap |

Cada cifra de la interfaz muestra su fuente y su naturaleza: **Observado**, **Pronóstico**, **Modelo** o **Simulación educativa**. Lo que es un esquema o un ejemplo hipotético se rotula como tal. Para regenerar los datos: `python tools/descargar_datos.py`.

## Tecnología

- **Sin backend:** HTML, CSS y JavaScript en módulos con comentarios en español (unas 43 000 líneas de JavaScript en 43 archivos).
- **Mapa:** MapLibre GL 4.7. **Gráficas:** Chart.js 4.4 y un plano cartesiano propio en canvas. **Ecuaciones:** KaTeX 0.16. **Python:** Pyodide 0.26 en un Web Worker, bajo demanda.
- **Audio:** Web Audio API (síntesis en el navegador, sin archivos de sonido).
- **IA:** modelos de lenguaje con llamadas a herramientas de la app, con la clave de cada usuario, más una base de conocimiento local con BM25.
- **PWA:** *service worker* con paquete sin conexión (mapa local de Cartago, datos y librerías en `vendor/`), instalable; APK de Android e instalador y portable de Windows.
- **Celular:** detección de celular, tableta o PC y de Android, iPhone o Windows; GPS, acelerómetro y brújula en la evacuación.

## Privacidad y ética

- Sin servidor propio, sin cuentas y sin claves en el código.
- La ubicación, el perfil, la familia y las estadísticas de los juegos se guardan solo en el navegador de quien usa la app; la ubicación no se envía a la IA.
- La dirección a partir de las coordenadas se calcula en el propio teléfono.
- WhatsApp, SMS y el correo se abren con el mensaje listo: **una persona decide si lo envía**.
- Los juegos piden un alias, no nombres de estudiantes.
- La app **no predice sismos ni emite alertas oficiales**; las rutas y probabilidades son estimaciones educativas. Emergencias: **123**.

## Estructura

```
index.html                 interfaz
css/                       estilos
js/                        módulos (cada uno con una cabecera que explica qué hace)
data/                      datos descargados con su fuente
tools/                     script para regenerar data/
docs/ARQUITECTURA.md       arquitectura, modelos y supuestos
docs/CONTRATO_JUEGOS.md    API de los juegos, el audio y el banco de preguntas
docs/CONTRATO_CIENCIA.md   API del plano, del laboratorio Python y uso de KaTeX
docs/MANUAL_USUARIO.md     manual de uso (VIVA IA lo aprende)
docs/guia-exposicion/      guía de exposición (HTML y PDF)
descargas/                 APK de Android
docs/CONTINUAR.md          estado del trabajo y pendientes
```

Detalles de módulos, fórmulas y verificaciones en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Qué aprendimos

- Los datos de Cartago existen, pero están repartidos en 6 o más fuentes, con formatos, idiomas y licencias distintos: unirlos y rotular su naturaleza (observado, pronóstico, modelo, simulación) es la mitad del trabajo.
- Para que una IA no invente, hay que obligarla a usar herramientas con datos y mostrar siempre la fuente; y debe seguir siendo útil cuando no hay clave o no hay red.
- Un sismo cercano y superficial deja muy poco tiempo: según el modelo de velocidad constante de la app, las ondas S del sismo de Armenia de 1999 llegarían a Cartago en unos 12 s. La preparación tiene que ocurrir **antes**.
- Casi toda la preparación ante emergencias depende del oído. La accesibilidad no se improvisa, y las señas de la LSC deben construirse **con** la comunidad sorda, no inventarse.
- En el celular todo cuenta: el GPS necesita HTTPS y permiso, el iPhone pide permiso para los sensores dentro de un toque, y la pantalla pequeña obliga a que cada panel se pueda plegar.

## Próximos pasos

- Piloto con docentes y estudiantes de colegios de Cartago: comprensión antes y después, tiempo para preparar una clase y utilidad percibida. **Aún no hay resultados de impacto medidos.**
- Validar los sitios seguros con la Alcaldía y el Consejo Municipal de Gestión del Riesgo, y las señas con la comunidad sorda.
- Llevarla a los municipios vecinos del norte del Valle y del Eje Cafetero.

## Equipo

- **Msc. Néstor Fabio Montoya Palacios** · [@nestormontoya](https://github.com/nestormontoya) · docente de ciencias, Cartago (Valle del Cauca).

Desarrollado durante la [TutAIna Hackathon Cartago 2026](https://www.hackcol.com/cartago-tutaina-hackathon-2026/guia), categoría Educación.

## Licencia

[MIT](LICENSE). Los datos conservan la licencia de su fuente (ver la tabla de arriba). Información educativa: no sustituye alertas ni instrucciones oficiales. Emergencias: **123**.
