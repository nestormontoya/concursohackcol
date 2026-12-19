# Cartago Viva 360 IA

**Nuestro territorio, nuestro laboratorio.** Plataforma educativa y ciudadana con un mapa 3D de Cartago (Valle del Cauca, Colombia) y sus alrededores, datos científicos reales y un asistente de inteligencia artificial, **VIVA IA**, para aprender sobre sismos, clima, El Niño, ríos y gestión del riesgo, y para actuar mejor cuando la tierra tiembla.

Proyecto para la **TutAIna Hackathon Cartago 2026 — categoría Educación**. Pensado para estudiantes, familias, colegios y universidades de Cartago.

## El problema

Cartago está entre dos cordilleras, sobre la zona donde la placa de Nazca se hunde bajo Sudamérica, junto a los ríos La Vieja y Cauca, y con un clima que cambia con El Niño y La Niña. Los datos para entender ese territorio existen (USGS, NOAA, IDEAM, Copernicus, OpenStreetMap), pero están dispersos, en inglés y lejos del aula y de la casa.

## La solución

Una sola aplicación web, sin instalación, que junta esos datos en un mapa de la ciudad y los convierte en **aprendizaje** (cuaderno, laboratorio, juegos) y en **preparación** (rutas de evacuación y aviso a la familia), con una IA que explica, ubica y redacta sin inventar cifras.

## Qué hace

### Para la ciudadanía

| Módulo | Para qué sirve |
|---|---|
| 🗺️ **Mapa 3D** | Las 8 comunas, barrios, corregimientos y municipios vecinos, colegios y universidades, ríos, reservas y sismos en columnas 3D. Siete mapas base (vías, satélite, híbrido, OSM…), tooltips con población y datos de cada zona. |
| 📊 **Indicadores en vivo** | Sismos, clima, El Niño y caudal de los ríos en tarjetas arrastrables y plegables, cada cifra marcada como *Observado*, *Pronóstico*, *Modelo* o *Simulación*. Filtro de sismos por magnitud, distancia y años (hasta 2050), con la probabilidad de Poisson de al menos un sismo en ese plazo (estimación educativa, no pronóstico). |
| ✨ **VIVA IA** | Asistente que responde con datos verificables, mueve el mapa, explica fenómenos y prepara avisos. Usa herramientas declaradas (no inventa cifras) y se adapta al modo: ciudadano, educativo, científico o docente. Funciona con la clave gratuita de quien la usa (Google AI Studio, Groq o Mistral). |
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
| 📋 **Docente** | Semáforo de la jornada con el clima del día, simulacros con cronómetro, secuencias didácticas, rúbrica, material para imprimir y el **Reto final**. |
| 🎮 **Juegos del saber** | **Ruleta del saber** (1 a 4 equipos, rachas y comodines), **Ahorcado del territorio**, **Escalera del saber** y **Examen tipo ICFES** (el docente elige cantidad de preguntas, nivel, temas y tiempo). Al final, **diploma** con nota de 0 a 5 y desempeño (Superior, Alto, Básico, Bajo), para imprimir o descargar. Panel de estadísticas con gráficas y exportación CSV. Dos juegos arcade originales: **Laberinto de Cartago** y **Brigada de rescate**. Música y efectos generados en el navegador, con control de volumen. |
| ❓ **Banco de preguntas** | 200 preguntas tipo ICFES en 7 temas (sismos, tectónica, clima, ENOS, agua, riesgo, territorio), 3 niveles y 3 competencias (uso del conocimiento, explicación, indagación), más 60 palabras con pista. Los 181 cálculos del banco se verificaron por un segundo método. |
| 📣 **Avisos** | Comunicados para acudientes por WhatsApp o correo redactados con ayuda de la IA; una persona revisa y decide si los envía. |

## Cómo abrirla

No necesita instalación: es HTML, CSS y JavaScript.

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Luego abre <http://localhost:8000>. (Abrir `index.html` con doble clic no funciona: el navegador bloquea la lectura de `data/` sin un servidor local.)

**IA (opcional).** En ⚙️ IA pega tu propia clave gratuita (Google AI Studio, Groq o Mistral). La clave se guarda **solo en tu navegador** (`localStorage`); el repositorio no contiene claves.

## Recorrido sugerido para la demo (3 minutos)

1. **Mapa y sismos:** el mapa 3D de Cartago con los sismos reales; mover el filtro de años hasta 2050 y leer la probabilidad de Poisson.
2. **VIVA IA:** preguntar «¿por qué tiembla tanto en Cartago?» y ver cómo responde con datos y mueve el mapa.
3. **Evacuación:** simular un sismo desde un colegio hasta un parque y ver el recorrido animado.
4. **Avisar a mi familia:** 💬 Avisar → *Estoy bien* + *Me encuentro en…* → vista previa del mensaje de WhatsApp.
5. **Docente:** girar la Ruleta del saber, responder una pregunta y mostrar el diploma.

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

- **Sin backend:** HTML, CSS y JavaScript en módulos con comentarios en español (unas 23 500 líneas de JavaScript).
- **Mapa:** MapLibre GL 4.7. **Gráficas:** Chart.js 4.4 y un plano cartesiano propio en canvas. **Ecuaciones:** KaTeX 0.16. **Python:** Pyodide 0.26 en un Web Worker, bajo demanda.
- **Audio:** Web Audio API (síntesis en el navegador, sin archivos de sonido).
- **IA:** modelos de lenguaje con llamadas a herramientas de la app, con la clave de cada usuario.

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
docs/CONTINUAR.md          estado del trabajo y pendientes
```

Detalles de módulos, fórmulas y verificaciones en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Licencia

[MIT](LICENSE). Los datos conservan la licencia de su fuente (ver la tabla de arriba).
