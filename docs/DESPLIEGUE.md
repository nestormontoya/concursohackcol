# Despliegue y modo sin conexión

Cartago Viva 360 IA es una **app web estática**: no necesita base de datos, ni servidor propio, ni claves. Basta con copiar la carpeta del proyecto en un servidor que la sirva por **HTTPS**.

Todo lo esencial viene del **mismo origen** (el mismo servidor que entrega `index.html`):

| Qué | Dónde | Antes venía de |
|---|---|---|
| MapLibre GL 4.7.1, Chart.js 4.4.4, KaTeX 0.16.11 (con fuentes) | `vendor/` | unpkg / jsDelivr |
| three.js 0.170.0 y complementos (`OrbitControls`, etc.) | `vendor/three/` (mapa de importación en `index.html`) | jsDelivr |
| Letras de los nombres del mapa (Noto Sans) | `vendor/glyphs/` | — |
| Capas de Cartago (calles, ríos, barrios, comunas, sismos…) | `data/` | ya eran locales |
| Relieve: Colombia entera (z4-7) y Cartago y alrededores (z5-12) | `tiles/dem/` (se usa PRIMERO; AWS solo de respaldo) | AWS |
| Imagen satelital Sentinel-2 2016 (z5-8 del Eje Cafetero para el Laboratorio 3D; z9-13 de Cartago; z14 en el casco urbano) | `tiles/s2/` (primero; Esri de respaldo en el Lab 3D) | Esri |

## 1. Cómo funciona el modo sin conexión (léase primero)

**Si no hay internet, el teléfono tampoco llega al hosting.** Por eso no basta con que los archivos estén en el servidor: lo que permite usar la app durante un siniestro es que **el dispositivo haya descargado antes el «paquete sin conexión»**, cuando sí había red.

1. Con internet, la persona abre la app (en su hosting o en GitHub Pages) y pulsa **«Descargar para usar sin internet»** (o la instala como app desde el menú del navegador).
2. El *service worker* (`sw.js`) lee la lista `offline-manifest.json` y guarda en el teléfono todos esos archivos (unos 39 MB).
3. Durante una emergencia sin red, la app abre desde esa copia. El mapa cambia **solo** a la base **🛟 Sin conexión** y muestra el aviso «Sin internet: mapa local de Cartago».

**El cambio automático** ocurre cuando:

- el navegador avisa que perdió la red (evento `offline`, o `navigator.onLine === false` al abrir), o
- una «sonda» ligera (la cabecera de una tesela diminuta, cada 45 s y solo con la pestaña visible) falla dos veces seguidas: así se detecta un wifi o datos conectados pero sin salida a internet, caso típico en un siniestro.

Al volver la red, el mapa en línea se restaura solo. El botón **«Reintentar en línea»** del aviso lo hace a mano. La base **🛟 Sin conexión** también se puede elegir en el selector de mapas. Si sin red se pide otro mapa (por ejemplo, el de vías de la evacuación), se mantiene el local.

**Qué funciona sin internet:** el mapa de Cartago (calles con nombres, ríos, barrios, comunas, parques, reservas, corregimientos, colegios); el relieve 3D y la imagen satelital del recuadro de Cartago; el catálogo de sismos guardado (`data/sismos.geojson`) y sus filtros, ondas P y S y columnas de energía; los modos Educativo, Científico y Docente; los juegos; el plano; las fórmulas (KaTeX); y los laboratorios 3D.

**Qué necesita internet:**

| Función | Por qué |
|---|---|
| VIVA IA (chat) | Consulta un proveedor de IA en línea con la clave del usuario |
| Rutas de evacuación OSRM | El cálculo de rutas a pie lo hace `routing.openstreetmap.de` |
| Clima de hoy, caudal y sismos nuevos | Open-Meteo, GloFAS y USGS son servicios en vivo |
| Mapas Satélite, Híbrido, Vías, Calles, Topográfico, Oscuro | Teselas de Esri / OpenFreeMap / OSM, que **no** se pueden guardar para uso sin conexión según sus condiciones |
| Laboratorio Python (Pyodide) | Pesa más de 20 MB; no se incluye en el paquete |
| Letra Inter de la interfaz | Google Fonts; sin red se usa la letra del sistema |
| Reconocimiento de señas (MediaPipe en SeñaSegura) | Se descarga de jsDelivr bajo demanda |

**Límites honestos:** el relieve local cubre Colombia en zooms 4-7 y el recuadro de Cartago (lon −76,3 a −75,5; lat 4,4 a 5,2) hasta z12; sin red, los zooms mayores se recortan de esas teselas (menos detalle). El satélite local cubre el Eje Cafetero hasta z8 y Cartago hasta z13-14. Fuera de esas zonas, la base sin conexión muestra fondo oscuro con las capas vectoriales. La base sin conexión es **plana** (con sombreado del relieve): con el relieve 3D de MapLibre 4.7 los nombres de calles quedaban tapados por el terreno. La imagen satelital es de **2016**: sirve de contexto, no muestra construcciones recientes.

## 2. Publicar en el hosting propio

1. Suba la **carpeta completa** del proyecto (con `vendor/`, `tiles/`, `data/`, `.nojekyll` y `offline-manifest.json`) por el administrador de archivos del hosting o por SFTP/FTP (WinSCP, FileZilla). No hace falta subir `tools/`, `docs/`, `salidas/` ni `.git/`.
2. **HTTPS es obligatorio.** Sin HTTPS, el navegador bloquea el GPS, los sensores del celular (acelerómetro), la cámara y el *service worker*, y entonces el modo sin conexión no funciona. Active el certificado gratuito (Let's Encrypt) en el panel del hosting.
3. **Tipos MIME.** La mayoría de servidores Apache ya los traen. Si el mapa sin conexión no muestra nombres o la app no se instala, agregue esto al archivo `.htaccess` de la carpeta:

   ```apache
   AddType application/x-protobuf .pbf
   AddType application/json .json .geojson
   AddType application/manifest+json .webmanifest
   AddType text/javascript .js .mjs
   # Que el navegador revise siempre si hay una versión nueva del service worker y de la lista
   <FilesMatch "^(sw\.js|offline-manifest\.json)$">
     Header set Cache-Control "no-cache"
   </FilesMatch>
   ```

4. **Sin claves.** El repositorio y la carpeta publicada no contienen claves ni contraseñas. La clave de la IA la escribe cada usuario en ⚙️ IA y queda solo en su navegador. Nunca guarde datos de acceso al hosting dentro de la carpeta publicada.
5. Pruebe: abra `https://SU-DOMINIO/carpeta/` en el celular. Pulse «Descargar para usar sin internet», active el modo avión y recargue.

## 3. Publicar en GitHub Pages

1. Suba el proyecto al repositorio (rama `main`). El archivo vacío `.nojekyll` ya está en la raíz: evita que GitHub procese la carpeta con Jekyll.
2. En GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / carpeta `/ (root)` → Save**.
3. En uno o dos minutos la app queda en `https://USUARIO.github.io/REPOSITORIO/`. Todas las rutas de la app son relativas, así que funciona bajo esa subcarpeta.
4. **Límites de GitHub:** archivos de menos de 100 MB (avisa desde 50 MB); sitio publicado de hasta 1 GB; ancho de banda orientativo de 100 GB al mes. El paquete pesa unos 39 MB y el archivo más grande de la app no llega a 2 MB.
5. GitHub Pages ya sirve con HTTPS y con los tipos MIME correctos.

## 4. Mantener el paquete sin conexión

| Tarea | Comando (desde la raíz del proyecto) |
|---|---|
| Regenerar la lista de archivos tras **cualquier** cambio | `python tools/generar_manifest_offline.py` |
| Volver a descargar o ampliar relieve y satélite | `python tools/descargar_teselas_offline.py` (o `dem` / `s2`) |

`offline-manifest.json` trae `version` (huella de nombres, tamaños y fechas), `total_mb` y la lista `archivos: [{url, bytes}]`. Cuando cambia `version`, el *service worker* debe volver a descargar el paquete. **Regenérelo justo antes de publicar**, porque otros cambios agregan archivos.

## 5. Licencias de lo incluido

| Componente | Versión / alcance | Licencia | Archivo de licencia |
|---|---|---|---|
| MapLibre GL JS | 4.7.1 | BSD 3-Clause | `vendor/maplibre-gl/LICENSE.txt` |
| Chart.js | 4.4.4 | MIT | `vendor/chart.js/LICENSE.md` |
| KaTeX (con sus fuentes) | 0.16.11 | MIT | `vendor/katex/LICENSE` |
| three.js (núcleo y complementos) | 0.170.0 | MIT | `vendor/three/LICENSE` |
| Noto Sans (glifos PBF, de protomaps/basemaps-assets) | Regular, Medium, Italic; rangos 0-511 y 8192-8447 | SIL Open Font License 1.1 | `vendor/glyphs/LICENSE-OFL.txt` |
| Mapzen Terrain Tiles (AWS Open Data) | z4-7 de Colombia; z5-12 del recuadro de Cartago | Datos abiertos con atribución | `tiles/LEEME_LICENCIAS.txt` |
| Sentinel-2 cloudless **2016**, EOX IT Services GmbH | z5-8 del Eje Cafetero; z9-13 del recuadro de Cartago; z14 en el casco urbano | CC BY 4.0 | `tiles/LEEME_LICENCIAS.txt` |
| Calles, ríos, instituciones, corregimientos, municipios | `data/` | © OpenStreetMap, ODbL | `docs/ARQUITECTURA.md` §5 |
| Comunas, barrios, perímetros, reservas, equipamientos, espacio público | `data/` | Dato público oficial, Gobernación del Valle | `docs/ARQUITECTURA.md` §5 |
| Sismos (USGS) y ONI (NOAA) | `data/` | Dominio público | `docs/ARQUITECTURA.md` §5 |
| Código de la app | todo lo demás | MIT | `LICENSE` |

Atribución que muestra el mapa con la base sin conexión: «Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contiene datos modificados de Copernicus Sentinel 2016) · CC BY 4.0», además de «Relieve: Mapzen Terrain Tiles (AWS)» y los créditos de datos de siempre.

**No se guardan** teselas de Esri ni de `tile.openstreetmap.org`: sus condiciones de uso prohíben almacenarlas para uso sin conexión. Las versiones 2018 y posteriores de Sentinel-2 cloudless son **no comerciales** (CC BY-NC-SA), por eso se usa la de 2016.
