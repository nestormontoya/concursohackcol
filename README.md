# Cartago Viva 360 IA

**Nuestro territorio, nuestro laboratorio.** Plataforma educativa y ciudadana con un mapa 3D de Cartago (Valle del Cauca, Colombia) y municipios vecinos, datos científicos reales y un asistente de inteligencia artificial, **VIVA IA**, para aprender sobre sismos, clima, El Niño, ríos y gestión del riesgo.

Proyecto para la **TutAIna Hackathon Cartago 2026 — categoría Educación**.

## Qué hace

| Módulo | Para qué sirve |
|---|---|
| 🗺️ **Mapa 3D** | Las 8 comunas, barrios, corregimientos y veredas cercanas, colegios y universidades, ríos, reservas, sismos en columnas 3D. Siete mapas base (Vías, Satélite, Híbrido, OSM…), tooltips informativos y arrastre con clic derecho. |
| ✨ **VIVA IA** | Asistente que responde con datos verificables, mueve el mapa, explica fenómenos y prepara avisos. Usa herramientas declaradas (no inventa cifras) y se adapta al modo: ciudadano, educativo, científico o docente. |
| 🚨 **Evacuación** | Rutas reales desde tu ubicación, tu casa, tu trabajo o un colegio hasta un sitio seguro. Modelo matemático de movilidad (a pie, bici, moto, carro): densidad peatonal de Weidmann, congestión BPR, semáforos apagados tras un sismo, obstrucciones de Poisson y Monte Carlo (P10–P50–P90). Audita que el vehículo **no vaya en contravía** con los sentidos viales de OpenStreetMap. Animación con el vehículo orientado, tráfico tramo a tramo y aviso a la familia por WhatsApp. |
| 👤 **Mi perfil** | Lugares (residencia, trabajo, estudio) y contactos. Las direcciones colombianas («Cra 6 # 13-50») se ubican **en el navegador** con el callejero de OpenStreetMap: no se envían a ningún servicio. |
| 🎓 **Educativo** | Cuaderno interactivo y esencial sobre clima y sismos, con simulaciones y datos de Cartago. |
| 🔬 **Científico** | Tablero con estadística sísmica (Gutenberg-Richter), tectónica de placas, deriva continental, El Niño y clima de Colombia. |
| 📋 **Docente** | Condiciones del día, simulacros con cronómetro, secuencias didácticas y rúbrica. |
| 📣 **Avisos** | Comunicados para acudientes por WhatsApp o correo; una persona revisa y decide si los envía. |

## Cómo abrirla

No necesita instalación ni servidor propio: es HTML, CSS y JavaScript.

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Luego abre <http://localhost:8000>. (Abrir `index.html` con doble clic no funciona: el navegador bloquea la lectura de `data/` sin un servidor local.)

**IA (opcional).** En ⚙️ IA pega tu propia clave gratuita (Google AI Studio, Groq o Mistral). La clave se guarda **solo en tu navegador** (`localStorage`); el repositorio no contiene claves.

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

Cada cifra de la interfaz muestra su fuente y su naturaleza: **Observado**, **Pronóstico**, **Modelo** o **Simulación educativa**. Para regenerar los datos: `python tools/descargar_datos.py`.

## Privacidad y ética

- Sin servidor propio, sin cuentas y sin claves en el código.
- La ubicación, el perfil y los contactos se guardan solo en el navegador de quien usa la app; no se envían a la IA.
- WhatsApp y el correo se abren con el mensaje listo: **una persona confirma el envío**.
- La app **no predice sismos ni emite alertas oficiales**; las rutas son simulaciones educativas. Emergencias: **123**.

## Estructura

```
index.html          interfaz
css/                estilos
js/                 módulos (cada uno con una cabecera que explica qué hace)
data/               datos descargados con su fuente
tools/              script para regenerar data/
docs/ARQUITECTURA.md  guía de arquitectura, modelos y supuestos
```

Detalles de módulos, fórmulas y verificaciones en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Licencia

[MIT](LICENSE). Los datos conservan la licencia de su fuente (ver la tabla de arriba).
