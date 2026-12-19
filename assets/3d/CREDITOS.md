# Recursos 3D del Laboratorio 3D (`js/lab3d.js`) — procedencia y licencias

Fecha de generación: 19-dic-2026 (hackatón TutAIna Cartago). Todos los archivos de esta carpeta
se generaron hoy con los guiones de `tools/3d/`; ninguno se copió de otra fuente.

## `placa_nazca.json` y `placa_nazca.glb` — superficie de la placa de Nazca (Modelo, ajuste propio)

- **Datos de entrada:** `data/sismos.geojson`, descargado del USGS Earthquake Catalog (ComCat),
  <https://earthquake.usgs.gov/fdsnws/event/1/> — consulta M ≥ 4, radio 200 km alrededor de Cartago,
  desde 1970 (primer sismo del archivo: 1973); fecha de descarga anotada en el propio GeoJSON
  (`metadata.descargado` = 2026-12-19). Datos del USGS: dominio público (U.S. Government).
- **Método:** `python tools/3d/ajustar_placa.py` (numpy, scipy; `.glb` con trimesh).
  Proyección local en km alrededor de Cartago (−75,9117; 4,7464). Se usan los 294 hipocentros con
  profundidad ≥ 60 km. Superficie cuadrática z(x, y) ajustada por mínimos cuadrados robustos (pesos de
  Huber, IRLS). Resultados: buzamiento 24,7° hacia el azimut 120° (ESE), RMS 28,8 km. Malla de 6 km
  recortada a la envolvente convexa de los focos (+15 km), entre 40 y 210 km de profundidad.
- **Licencia:** producto propio del proyecto (MIT, como el repositorio). Es un ajuste educativo,
  **no** un modelo oficial de la placa (como Slab2 del USGS).

## `rayos_tierra.json` — rayos sísmicos P y S

- **Método:** `python tools/3d/trazar_rayos.py` (numpy). Ley de Snell esférica (p = r·sen i / v),
  integración numérica de dθ/dr y dT/dr.
- **Resultados (calculados, sin ajustes):** sombra de P entre 96,1° y 144,1°; las PKIKP (núcleo interno)
  llegan desde 124,9°; la sombra de S empieza en 102,1°. Referencia de libro: ≈104°–140°.
- **Modelo de velocidades:** valores redondeados y aproximados a PREM, escritos de memoria (no
  copiados de la tabla publicada); el polinomio de Vp del núcleo externo se comprobó en sus extremos
  (8,06 km/s en r = 3480 km y 10,36 km/s en r = 1221 km) — Dziewonski, A. M. y
  Anderson, D. L. (1981). Preliminary reference Earth model. *Physics of the Earth and Planetary
  Interiors, 25*(4), 297–356. Radios: Tierra 6371 km, núcleo externo 3480 km (profundidad 2891 km),
  núcleo interno 1221 km (profundidad 5150 km).
- **Licencia:** producto propio del proyecto (MIT).

## Globo de «La Tierra en corte»

- **Sin imagen satelital.** La superficie (océano y retícula de 30°) la dibuja el programa en un
  canvas. Se descartó una textura «Blue Marble» disponible en el equipo porque no se pudo verificar
  su URL de origen ni su fecha de descarga.

## Recursos que se leen en vivo (no se guardan aquí)

Al abrir «Sismos bajo nuestros pies», el navegador lee las mismas teselas que ya usa el mapa principal:

- **Relieve:** Mapzen Terrain Tiles en AWS Open Data (codificación terrarium),
  <https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png> — datos abiertos;
  atribución según <https://github.com/tilezen/joerd/blob/master/docs/attribution.md>.
- **Imagen satelital:** Esri World Imagery,
  <https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer> — «Fuente: Esri,
  Maxar, Earthstar Geographics y la comunidad de usuarios de SIG».
