# data/colombia — fuentes y licencias

Datos del componente `MapaColombia` (`js/mapa-colombia.js`). Se regeneran con
`python tools/generar_mapa_colombia.py` (numpy + Pillow). Todo es local: el mapa funciona sin internet.

| Archivo | Contenido | Fuente | Licencia |
|---|---|---|---|
| `relieve.webp`, `relieve.json` | Relieve sombreado (luz multidireccional, exageración ×9) con tintas hipsométricas y batimetría, en Web Mercator z7 (~1,2 km/píxel), 90° O–58° O, 8° S–17° N | Mapzen Terrain Tiles «terrarium» en AWS Open Data (compilan SRTM, GMTED2010, ETOPO1 y otras) | Datos abiertos; atribución «Mapzen Terrain Tiles / AWS Open Data» y a las fuentes de origen |
| `fosa.geojson` | Eje aproximado de la fosa de Colombia: punto más profundo del mismo DEM por franja de 0,25° de latitud, a menos de 1,3° al oeste del borde de la plataforma (−200 m), suavizado | Derivado de `relieve` (no dibujado a mano) | Igual que el relieve |
| `departamentos.geojson`, `contorno.geojson` | 33 departamentos simplificados (Douglas-Peucker 0,004°, topología compartida) y contorno nacional (arcos usados una sola vez) con máscara para atenuar los países vecinos | geoBoundaries gbOpen COL ADM1, fuente original IGAC (año representado 2024 según la API de geoBoundaries), tomado de la copia en Atlas Studio (`colombia-departments.topojson`) | CC BY 4.0 (campo `boundaryLicense` de https://www.geoboundaries.org/api/current/gbOpen/COL/ADM1/). No se comprobó que la copia de Atlas sea exactamente esa versión |
| `rios.geojson` | Ríos de rango 1–2, tramos unidos y simplificados; puntos de rótulo con el rumbo local | © colaboradores de OpenStreetMap (atributo del archivo de origen en Atlas Studio) | ODbL 1.0, con atribución |
| `ciudades.geojson` | Capitales y ciudades principales, más Cartago | Natural Earth, populated places (campos `ne_id`, `scalerank`) | Dominio público |
| `sismos_m4_1990.json` | 5724 sismos M ≥ 4 desde 1990 en la región: `[lon, lat, prof_km, mag, año]` | USGS Earthquake Hazards Program (ComCat), copia de Atlas Studio con metadatos USGS | Dominio público |

Datos escritos en el código (`js/mapa-colombia.js`):

- **Volcanes activos** (13): coordenadas del Smithsonian GVP y el SGC según la tabla de Atlas Studio, contrastadas con Wikidata (CC0, consulta SPARQL del 19-dic-2026). Las diferencias son menores de 0,04° (unos 4 km). Tolima y Huila no aparecieron en esa consulta de Wikidata, así que no tienen esa segunda comprobación. La página del GVP no respondió (HTTP 403).
- **Placas y bloques**: solo rótulos esquemáticos, sin trazar sus límites. **Convergencia** de 5–6 cm/año (GPS, aproximada) de Nazca respecto a Sudamérica.
- **Rótulos de cordilleras y regiones**: posiciones elegidas para que se lean bien. No son datos.

No se copiaron los límites de placas PB2002 (Bird, 2003) porque no se pudo verificar su licencia de origen.
