# Cartago Viva 360 IA — Guía de arquitectura y mantenimiento

Esta guía está pensada para quien deba **mantener, revisar o auditar** el código.

## 1. Principios de diseño

1. **Datos reales, nunca inventados.** Toda cifra viene de un archivo de `data/` o de un servicio público, y la interfaz muestra su fuente. Si un servicio falla, se muestra «sin conexión»; no se usan valores de relleno.
2. **Naturaleza del dato siempre visible.** Hay cuatro etiquetas de color: `Observado` (USGS, NOAA, cartografía), `Pronóstico` (Open‑Meteo), `Modelo` (GloFAS) y `Simulación educativa` (laboratorios y evacuación).
3. **La IA actúa solo con herramientas validadas.** VIVA IA no recibe acceso libre al código: llama a funciones declaradas (`js/ia.js` → `HERRAMIENTAS`) que leen `Datos.estado` y usan la API pública de `Mapa`.
4. **Sin servidor propio ni secretos en el repositorio.** La clave de IA y los contactos viven solo en el `localStorage` del navegador.
5. **Módulos pequeños con una sola responsabilidad**, cada uno con una cabecera que explica qué hace, de qué depende y qué fuentes usa.

## 2. Estructura de carpetas

```
index.html            Estructura de la interfaz (sin lógica)
css/app.css           Estilos base: paneles, tarjetas, mapa, responsive
css/ui.css            Capa de diseño: asas, plegado, ayuda, microinteracciones
css/ciencia.css, respuestas.css, modos.css, modo-*.css   Estilos de cada módulo
js/geo.js             Geo         — funciones puras (distancias, áreas, física sísmica)
js/datos.js           Datos       — carga de datos locales y en vivo (fuente única)
js/mapa.js            Mapa        — MapLibre, capas, filtros, animaciones sísmicas
js/paneles.js         Paneles     — gráficas, fichas y laboratorios
js/ia.js              IA          — VIVA IA: proveedores y herramientas
js/avisos.js          Avisos      — comunicados por WhatsApp o correo
js/movilidad.js       Movilidad   — modelo matemático del desplazamiento (Weidmann, BPR, Poisson, Monte Carlo)
js/direcciones.js     Direcciones — direcciones colombianas («Cra 6 # 13-50») ubicadas en el navegador
js/perfil.js          Perfil      — «Mi perfil»: lugares, horarios y familia (solo en localStorage)
js/evacuacion.js      Evacuacion  — rutas de evacuación, recorrido animado y aviso por WhatsApp
js/ciencia.js         Ciencia     — tarjetas científicas de la pestaña Ciencia
js/respuestas.js      Respuestas  — ventana grande para leer las respuestas de VIVA IA
js/tarjetas.js        Tarjetas    — indicadores arrastrables y colapsables
js/modos.js           Modos       — ventana de los modos Educativo, Científico y Docente
js/modo-educativo.js  —           cuaderno interactivo de clima y sismos
js/modo-cientifico.js —           tablero científico: tectónica, estadística sísmica, ENSO
js/modo-docente.js    —           panel docente: condiciones del día, simulacros, secuencias
js/app.js             App         — orquestador: arranque, pestañas, chat
js/ui.js              UI          — paneles redimensionables, ayuda y tutorial
data/                 Datos descargados (GeoJSON y JSON) con metadatos de fuente
tools/descargar_datos.py   Regenera data/ desde las fuentes oficiales
js/lab3d.js           Lab3D       — Laboratorio 3D (three.js bajo demanda): sismos reales bajo Cartago y la Tierra en corte
css/lab3d.css         —           estilos del Laboratorio 3D (prefijo l3-)
assets/3d/            Recursos 3D generados (placa de Nazca ajustada, rayos P y S) y CREDITOS.md
tools/3d/             ajustar_placa.py (numpy/scipy/trimesh) y trazar_rayos.py (numpy): generan assets/3d/
docs/                 Documentación
```

## 3. Dependencias entre módulos

```mermaid
flowchart TD
  geo[Geo<br>funciones puras] --> datos[Datos]
  datos --> mapa[Mapa]
  geo --> mapa
  mapa --> paneles[Paneles]
  datos --> paneles
  datos --> ia[IA]
  mapa --> ia
  paneles --> ia
  datos --> avisos[Avisos]
  ia --> avisos
  mapa --> evac[Evacuacion]
  datos --> evac
  geo --> evac
  ia --> evac
  app[App<br>orquestador] --> mapa & paneles & ia & avisos & evac
  ui[UI<br>diseño] -.-> app
```

Cada módulo es un **IIFE** (`const Modulo = (() => { … return {api}; })()`): lo interno queda privado y solo se expone la API del `return`. Los scripts se cargan en este orden en `index.html`: `geo → datos → mapa → paneles → ia → avisos → movilidad → direcciones → perfil → evacuacion → ciencia → respuestas → tarjetas → modos → modo-educativo → modo-cientifico → modo-docente → app → ui`.

Los módulos se declaran con `const`, así que **no** quedan en `window`: para comprobar si uno existe se usa `typeof Mapa !== 'undefined'`, no `window.Mapa`.

**Modos de trabajo.** `Modos.registrar({id, titulo, secciones, render(cuerpo, ctx)})` inscribe el contenido de un modo; `App` llama `Modos.abrir(id)` al pulsar Educativo, Científico o Docente y `Modos.cerrar()` al volver a Ciudadano. Cada modo se pinta una sola vez; sus animaciones usan `ctx.animar`, que se pausa cuando la ventana está oculta o minimizada.

## 4. Flujo de arranque

1. `App.iniciar()` conecta la interfaz y llama a `Datos.cargarLocales()`.
2. `Mapa.crear()` crea el mapa; al cargar llama a `Mapa.agregarCapas()`, `Evacuacion.conectar()` y dibuja las gráficas.
3. En paralelo, sin bloquear la interfaz y con reintentos: sismos nuevos del USGS, clima de Open‑Meteo y caudal de GloFAS.

## 5. Fuentes de datos

| Archivo / servicio | Fuente | Licencia o condición | Actualización |
|---|---|---|---|
| `comunas`, `barrios`, `perimetro_*`, `reservas_forestales`, `equipamientos_colectivos`, `espacio_publico` | Gobernación del Valle del Cauca — FeatureServer CARTAGO | Dato público oficial | `tools/descargar_datos.py` |
| `municipios`, `instituciones`, `rios`, `corregimientos`, `calles` (nombres y sentidos viales) | © OpenStreetMap contributors | ODbL, con atribución | script |
| Normales de lluvia y temperatura de Cartago (en los modos) | IDEAM: Palmasola 26100830 (lluvia 1991-2020) y Zaragoza-AUT 26105250 (promedio horario 2005-2023) | Dato público | constantes citadas en el código |
| `sismos` | USGS Earthquake Catalog (M ≥ 4, 200 km, desde 1970) | Dominio público | script + consulta en vivo |
| `oni` | NOAA CPC — Oceanic Niño Index | Dominio público | script |
| Clima | Open‑Meteo Forecast API | CC BY 4.0, sin clave | en vivo |
| Caudal | Open‑Meteo Flood API (Copernicus GloFAS) | CC BY 4.0 | en vivo |
| Rutas a pie | OSRM de FOSSGIS (`routing.openstreetmap.de`) | Uso justo | en vivo |
| Mapas base | Esri World Imagery, Dark Gray, Street | Atribución Esri | en vivo |
| Relieve | Mapzen Terrain Tiles (AWS Open Data) | Atribución | copia local `tiles/dem` (z5-12, recuadro de Cartago) primero; si no, en vivo |
| Base «🛟 Sin conexión» | `data/` + glifos Noto Sans (`vendor/glyphs`, OFL) + Sentinel-2 cloudless 2016 de EOX (`tiles/s2`, CC BY 4.0) | Ver `docs/DESPLIEGUE.md` | local, `tools/descargar_teselas_offline.py` |
| Base «🏔️ Relieve» | Tintas hipsométricas y sombreado calculados en el navegador desde el DEM (paleta de Atlas Studio) | Atribución Mapzen | protocolo `cvhipso://` en `js/mapa.js` |
| Librerías (MapLibre, Chart.js, KaTeX, three.js) | `vendor/` (mismo origen, sin CDN) | BSD-3 / MIT | copia fija de la versión |

Para regenerar los datos: `python tools/descargar_datos.py` (todo) o `python tools/descargar_datos.py sismos oni` (solo algunos pasos).

## 6. Modelos y supuestos científicos

| Cálculo | Fórmula o método | Dónde |
|---|---|---|
| Distancia epicentral | Haversine, R = 6371,0088 km | `Geo.distanciaKm` |
| Distancia hipocentral | √(epicentral² + profundidad²) | `Mapa.simularOndas` |
| Llegada de ondas | t = d / V, con Vp = 6,0 y Vs = 3,5 km/s (medio homogéneo) | `Mapa.simularOndas` |
| Energía radiada | log₁₀(E/J) ≈ 1,5·Mw + 4,8 | `Geo.energiaJ` |
| Clasificación ENSO | Umbral NOAA ±0,5 °C; intensidades débil, moderado, fuerte (≥1,5), muy fuerte (≥2,0) por convención de uso común (no oficial de la NOAA) | `Datos.clasificarOni` |
| Franja de inundación | Distancia fija de 250 m al cauce (geométrica, **no** hidráulica) | `Evacuacion.CONFIG` |
| Velocidad peatonal | Weidmann (1993): v = v₀·(1 − e^(−γ(1/ρ − 1/ρmax))) | `Movilidad` |
| Congestión vehicular | BPR: t = t₀·(1 + α·x^β), α = 0,15, β = 4, x ≤ 2 | `Movilidad` |
| Obstrucciones | Proceso de Poisson por km; Monte Carlo N = 500 → P10, P50, P90 | `Movilidad` |
| Direcciones | Intersección vía principal × vía generadora (≤ 25 m) y recorrido de la placa en metros sobre la vía | `Direcciones.resolver` |
| Destino en evacuación | Menor tiempo OSRM entre 3 candidatos; en inundación se bonifica la altura (6 s por metro) | `Evacuacion.calcular` |

**Verificación cruzada.** Sismo de Armenia de 1999 (USGS, M 6,1, 17 km de profundidad, 37,9 km de Cartago): distancia hipocentral √(37,9² + 17²) = 41,5 km; tP = 6,9 s; tS = 11,9 s; S − P = 5,0 s; y d = 5,0·(6·3,5)/(6 − 3,5) = 42 km, que coincide con la distancia calculada.

## 7. Seguridad, privacidad y ética

- Sin claves en el repositorio (`.gitignore` excluye `.env`). La clave de IA solo vive en `localStorage['cv360.ia']`.
- Contactos de avisos solo en `localStorage['cv360.contactos']`; perfil, lugares y familia solo en `localStorage['cv360.perfil']`; las direcciones se ubican en el navegador, sin enviarlas a ningún servicio; los mensajes se abren en WhatsApp o en el correo y **una persona confirma el envío**.
- La app no predice sismos, no emite alertas y no certifica rutas oficiales. Muestra siempre el aviso «Material educativo» y el número de emergencias 123.
- El texto de la IA se escapa antes de convertirlo a HTML (`App.markdown`), para evitar inyección de código.

## 8. Lista de verificación para revisar cambios

- [ ] La consola del navegador no muestra errores al cargar.
- [ ] Cada cifra nueva muestra su fuente y su etiqueta (Observado, Pronóstico, Modelo o Simulación).
- [ ] Si se agregó una herramienta de IA, está declarada en `HERRAMIENTAS` **y** implementada en `EJECUTAR`.
- [ ] No hay claves, teléfonos ni correos reales en el código ni en `data/`.
- [ ] `node --check js/*.js` pasa sin errores.
- [ ] Probado en escritorio (1600×900) y en celular (375×812).
