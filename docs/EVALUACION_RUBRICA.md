# Evaluación frente a la rúbrica — Cartago Viva 360 IA

TutAIna Hackathon Cartago 2026 · categoría Educación · corte de revisión: 19-dic-2026, 12:45 p. m.
Fuente de la rúbrica: guía oficial <https://www.hackcol.com/cartago-tutaina-hackathon-2026/guia> y su plantilla de README.

> **Cómo leer este documento.** La guía **no publica pesos numéricos**. Solo dice que «lo que más pesa es que tu demostración funcione y que definas muy bien el problema». Los niveles son una estimación del equipo (Alto / Medio / Bajo), no una nota oficial. El «+5 puntos por Cartago» que aparece en `docs/CONTINUAR.md` **no figura en la guía**: dice «puntos extra», sin cifra.
>
> Lo marcado **[verificar antes de la demo]** estaba en construcción o no se pudo probar a las 12:45.

## 1. Lo que dice la guía (resumen)

| Elemento | Texto de la guía (resumido) |
|---|---|
| Criterios | 1) Demostración y aprendizaje; 2) Problema bien definido; 3) Encaje problema-solución y público; 4) Innovación: «IA central que aporte; una IA de adorno no suma»; 5) Claridad de la presentación: un solo hilo y dentro del tiempo. |
| Prioridad | Primero, que la demo funcione; segundo, que el problema esté muy bien definido. |
| Uso de IA | Se puede usar cualquier herramienta. Usar IA **solo para programar** no cuenta como innovación. |
| Código previo | No se puede traer la solución armada. Se permiten ideas, bocetos, librerías y plantillas públicas. |
| Repositorio | GitHub con historial de commits, `hackcol-bot` como colaborador, primer commit desde las 8:00, **sin llaves ni contraseñas**, licencia MIT y repositorio público a las 4:00 p. m. |
| README (opcional) | Según la rúbrica debe cubrir: problema, solución, cómo probarlo, cómo se usa la IA, cómo correrlo y qué se aprendió. La plantilla añade «Equipo» y «Licencia», con el crédito del evento. |
| Bono Cartago | «Puntos extra» (sin cifra) por decir quién usaría la solución en Cartago y en qué situación; suma más si se muestra cómo la usaría y qué habría que adaptar. Sirve un caso ilustrativo. |
| Semifinal | 16:00, en la mesa, ante una pareja de jurados: 3 min de demo en vivo + 2 min de preguntas. Pasan los 4 mejores. |
| Final | Finalistas anunciados a las 17:00; final a las 17:25: 10 min de pitch con demo + 5 min de preguntas. Votan los 4 jurados y el público. |
| Voto del público | «¿Qué tanto la recomendarías a quien la necesite?» (1 a 5), por QR, durante 5 min. Vale hasta 20 puntos y se descartan los votos extremos. |
| Desempate | Gana la mejor nota del jurado, con el bono Cartago incluido; si sigue el empate, decide la demostración. |

## 2. Criterio por criterio

| # | Criterio | Evidencia en la app (dónde y cómo se ve) | Nivel estimado | Brecha | Acción (ver §3) |
|---|---|---|---|---|---|
| 1 | **Demostración y aprendizaje** (pesa más) | Mapa 3D con 8 comunas, barrios, colegios y ríos; sismos USGS en columnas 3D; filtro hasta 2050 con probabilidad de Poisson; evacuación animada con Monte Carlo; Mensajero a WhatsApp; modos Educativo, Científico y Docente; juegos con diploma; SeñaSegura (alerta visual, auxilio por voz, vía segura, sismógrafo). Sin errores en consola al cargar (probado en `localhost:8001`, 12:45). | **Alto en funciones, Medio en riesgo** | (a) La IA, el mapa base, las rutas OSRM, el clima, MapLibre, Chart.js y KaTeX **necesitan internet** (CDN unpkg y jsdelivr). (b) En el navegador de revisión **no había clave de IA**: el chat responde «necesito una clave». (c) **El README no tiene «Qué aprendimos»**, y la guía lo pide dentro de este mismo criterio. (d) Hay demasiados módulos para 3 minutos. | A1, A2, A3, A5 |
| 2 | **Problema bien definido** (pesa más) | README §«El problema»: Cartago está entre dos cordilleras, sobre la subducción de Nazca, junto a los ríos La Vieja y Cauca, con El Niño y La Niña, y los datos están dispersos y en inglés. Manual §1. | **Medio** | Falta un **caso concreto con personas** («gente que podrías visitar mañana», como pide la plantilla): un docente de 9.º de un colegio de Cartago, una estudiante sorda, una familia de barrio ribereño. También falta una cifra local verificable. **No inventar cifras** de población sorda ni de inundaciones: si no hay fuente, decir «dato por confirmar». | A3, A4 |
| 3 | **Encaje problema-solución y público** | Cada público tiene su modo: Ciudadano (mapa, evacuación, Avisar), Educativo (cuaderno), Científico (laboratorio de datos y Python), Docente (semáforo del día, simulacro, juegos, rúbrica), SeñaSegura (personas sordas). Etiquetas *Observado / Pronóstico / Modelo / Simulación*. | **Alto** | El hilo «aprender antes → actuar durante» no se dice de forma explícita. SeñaSegura no fue validada con la comunidad sorda; hay que decirlo con honestidad, porque es una fortaleza ética y no un defecto. | A4, A6 |
| 4 | **Innovación (IA central)** | VIVA IA usa **llamadas a herramientas** (`js/ia.js`, `HERRAMIENTAS`): `volar_a`, `buscar_sismos`, `simular_ondas`, `simular_evacuacion`, `consultar_enso`, `consultar_rio`, `explicar_tema`, `preparar_aviso`, `laboratorio_energia`, entre otras. Convierte una pregunta en lenguaje natural en **acciones sobre el mapa con datos reales**, sin inventar cifras. Botones «✨ Explícamelo, VIVA IA» en Ciencia. Redacción de avisos para acudientes (`js/avisos.js`). Lectura fácil en SeñaSegura (`IA.redactar`). | **Medio** (riesgo de que se vea «de adorno») | (a) La app funciona casi entera sin IA; un jurado puede concluir que la IA es opcional. (b) El modo Docente sí tiene «✨ Preguntar a VIVA IA» (semáforo del día) y «✨ Ideas con VIVA IA» (secuencias), que envían la pregunta al chat, pero no genera una actividad lista para usar. (c) Si la IA no responde en vivo, la innovación no se ve. (d) La IA no aparece en el primer minuto de la demo actual. | A1, A2, A7 |
| 5 | **Claridad de la presentación** | Guion en `docs/PITCH.md`. | **Medio** (sin ensayo) | El recorrido del README tiene 5 paradas: no caben en 3 min. Hay que reducirlo a 3 momentos y ensayarlo con cronómetro. | A5 |
| + | **Bono Cartago** | Todo el producto está hecho para Cartago: comunas y barrios oficiales (Gobernación del Valle), colegios, ríos La Vieja y Cauca, sismo de Armenia de 1999 a 37,9 km, normales IDEAM de Palmasola y Zaragoza. | **Alto** | Para sumar más hay que **mostrar quién lo usa y qué se adaptaría**: un colegio concreto de Cartago, el simulacro escolar y la vía Cartago-Pereira o Cartago-Alcalá para la seguridad vial. Decirlo en voz alta, no solo mostrar el mapa. | A4 |
| + | **Voto del público** (hasta 20 pts) | SeñaSegura y «Avisar a mi familia» conectan con cualquier persona. | — | Hace falta una frase memorable y un QR o enlace para que el público la abra en el celular, lo que exige publicar (ver A8). | A8 |
| + | **Reglas del repositorio** | `LICENSE` MIT (©2026); `.gitignore` excluye `.env` y `*.key`; primer commit a las 08:55; 34 commits; clave de IA solo en `localStorage['cv360.ia']`. | **Cumple** (ver §5) | `main` va 2 commits por delante de `origin`, y hay mucho trabajo sin commit. Hay que hacer commit y push antes de las 4:00, con autorización del profesor. | A9 |

## 3. Acciones priorizadas (máximo 10)

| Prioridad | Acción | Archivo o módulo | Esfuerzo |
|---|---|---|---|
| **A1** | **Cargar la clave de IA en el navegador de la demo y una segunda clave de respaldo** (Gemini y Groq). Ojo: `localStorage` es **por origen**, así que una clave guardada en `localhost:8000` no existe en `localhost:8001`, en `127.0.0.1` ni en GitHub Pages. Hay que cargarla en la **URL exacta** de la demo. Ensayar 2 preguntas que muevan el mapa. Medir el tiempo de respuesta: en `js/ia.js` consta que `gemini-3.5-flash` tardó más de 40 s saturado. Dejar fijado el modelo rápido que responde. | ⚙️ IA en la app (nada en el repositorio) | 10 min |
| **A2** | **Plan B sin internet ni IA:** grabar hoy un video corto (30-40 s) de VIVA IA respondiendo y moviendo el mapa, y tomar capturas del flujo completo. Llevar datos móviles o un hotspot propio. Abrir la app y precargar el mapa antes de llegar a la mesa. | Carpeta local fuera del repositorio | 15 min |
| **A3** | **Completar el README** con las secciones que pide la rúbrica: «Cómo usamos la IA», «Cómo probarlo» (qué es real y qué es simulado), «Qué aprendimos» y «Equipo». Corregir el puerto si la demo usa 8001. Hay borradores listos para pegar en §6. | `README.md` | 15 min |
| **A4** | **Caso concreto de Cartago** al inicio del README y del pitch: un docente de un colegio de Cartago prepara el simulacro; una estudiante sorda recibe la alerta visual; una familia de barrio ribereño recibe el aviso. Solo con cifras que tengan fuente. | `README.md`, `docs/PITCH.md` | 10 min |
| **A5** | **Ensayar la semifinal con cronómetro** (guion de 3 min en `docs/PITCH.md`), dos veces y en el mismo equipo y navegador de la demo. | — | 15 min |
| **A6** | **Congelar las funciones a las 3:15 p. m.** A partir de esa hora, solo correcciones. Revisar en 375×812 y 1600×900 los módulos nuevos (SeñaSegura, Laboratorio 3D, deslizamientos) y quitar del guion lo que no esté estable. | Todos | 30 min |
| **A7** | **Hacer visible la IA en el modo Docente.** Ya existen «✨ Preguntar a VIVA IA» y «✨ Ideas con VIVA IA», que envían la pregunta al chat: ensayarlos y mostrarlos en la final (5 min). Opcional, si el equipo Docente tiene tiempo: que «Ideas con VIVA IA» devuelva una actividad lista para el grado con los datos del día (sismo reciente, ONI, lluvia). Es el argumento más fuerte de «sin IA no se podría». El archivo se está editando ahora: coordinar con el equipo Docente. | `js/modo-docente.js` (equipo Docente) | 5 min (mostrar) / 30 min (opcional) |
| **A8** | **Enlace público para el voto del público:** GitHub Pages del repositorio (HTTPS) a las 4:00, cuando ya sea público, y un QR en la diapositiva final. **Requiere autorización del profesor** porque es publicar. Además, el HTTPS habilita los sensores del celular (ver §4). | GitHub (profesor) | 10 min |
| **A9** | **Commit y push antes de las 3:45**, después de revisar el diff con `git diff | grep` (claves y teléfonos) y comprobar que el `hackcol-bot` está invitado. Solo con autorización del profesor. | Repositorio | 10 min |
| **A10** | **Marcar «Simulación» o «Modelo» en los módulos nuevos:** sismógrafo, Laboratorio 3D (la placa de Nazca es un «ajuste propio», no Slab2) y deslizamientos/inundaciones. Revisar que los créditos de `assets/3d/tierra_blue_marble_2048.jpg` (origen por documentar) y de la placa (USGS ComCat) aparezcan en la app o en el README. | `js/sena-segura.js`, módulo 3D, README «Datos y fuentes» | 10 min |

## 4. Riesgos de la demo y cómo mitigarlos

| Riesgo | Probabilidad / impacto | Mitigación |
|---|---|---|
| **Sin internet o wifi saturada** en el auditorio | Alta / crítico. MapLibre, Chart.js y KaTeX vienen de CDN (unpkg y jsdelivr); los mapas base, el relieve, OSRM, Open-Meteo, GloFAS y la IA también son en línea. | Hotspot propio con datos. Abrir la app 10 min antes y recorrer la demo una vez para que el navegador guarde en caché las teselas y los scripts. Tener el video de respaldo (A2). A las 12:48 apareció `sw.js`, un *service worker* con estrategia «red primero» que guarda el sitio y las librerías de CDN (no Pyodide ni las API). Si queda registrado, **una carga completa con internet** deja la interfaz disponible sin señal; los datos en vivo, las teselas que no se hayan visto y la IA seguirán sin funcionar. [verificar antes de la demo: cargar con internet, cortar el wifi y recargar] |
| **IA sin clave, saturada o lenta** | Media / alto. Sin clave, el chat solo pide la clave. | A1: clave principal y de respaldo cargadas, modelo rápido fijado y preguntas ensayadas. Si tarda más de 10 s, se dice «mientras piensa…» y se sigue con otro módulo; luego se vuelve. Último recurso: el video. |
| **Permisos del celular** (acelerómetro, ubicación, voz, vibración) | Alta / medio. En `http://IP-del-PC:8001` el celular **no** es un contexto seguro: Chrome bloquea ubicación, sensores de movimiento, *service worker* y, probablemente, el reconocimiento de voz. En iPhone, el acelerómetro además exige `DeviceMotionEvent.requestPermission()` tras un toque. Vibrar no funciona en iPhone. | Opción 1: `adb reverse tcp:8001 tcp:8001` y abrir `http://localhost:8001` en el celular Android (cuenta como contexto seguro). Opción 2: GitHub Pages con HTTPS después de las 4:00 (A8, con autorización). Opción 3: mostrar la «sacudida simulada» del escritorio que ya trae SeñaSegura. Aceptar los permisos **antes** de llegar a la mesa. |
| **Tiempo de carga** | Media / medio. La app tiene unas 27 700 líneas de JS; Pyodide pesa decenas de MB. | Precargar la app. **No** usar el Laboratorio Python en la semifinal. Cerrar las otras pestañas. |
| **Pantalla pequeña ante el jurado** | Media. | Zoom del navegador al 110-125 %; modo claro si hay mucha luz (existe `figuras/*-claro.html`); cursor grande. |
| **Módulos en construcción que fallen en vivo** | Media / alto. A las 12:55, el Laboratorio 3D y el módulo de deslizamientos, inundaciones y vendavales todavía no estaban cargados en la página; la PWA y los recursos del celular ya sí (ver §7). | Congelar funciones a las 3:15 (A6). Lo que no se haya probado dos veces no entra en el guion de 3 min. |
| **Pregunta sobre el «código previo»** | Media. | Hay historial de commits desde las 08:55; se pueden mostrar `git log` y la guía de relevo. El profesor confirma la respuesta exacta (pregunta 12 de `PITCH.md`): qué se trajo como idea o investigación (permitido), que se usaron asistentes de programación (permitido) y que las librerías son públicas. El primer commit trae 2279 líneas a las 08:55. |
| **Afirmaciones sobre la LSC** | Alta si se repite el pitch original de SeñaSegura. | La app **no** hace señas, **no** tiene avatar y **no** reconoce señas por cámara (así lo dice la cabecera de `js/sena-segura.js`). Decir: «pictogramas, lectura fácil y voz a texto; la LSC debe validarse con INSOR y FENASCOL». |

## 5. Cumplimiento de reglas (revisión con grep, 12:45)

| Revisión | Resultado |
|---|---|
| Claves de API (`AIza…`, `gsk_…`, `sk-…`) en el árbol de trabajo | No se encontraron. |
| Claves en **todo el historial** (`git log -p --all`) | No se encontraron. |
| Archivos `.env`, `key`, `secret` o `cred` versionados | Ninguno. `.gitignore` excluye `.env` y `*.key`. |
| Teléfonos | En el historial, sin contar `data/`, solo aparece el marcador `3001234567`. En el árbol de trabajo, además, `3000000000` y coeficientes de Lanczos en `modo-cientifico.js`. Los números de 10 cifras en `data/` son identificadores de vías de OSM. |
| Correos | Solo `@ejemplo.org`. |
| Datos personales | `Cartago_Viva_360_IA.md` nombra al proponente, que es el autor; no hay datos de estudiantes. La familia y el perfil viven solo en `localStorage`. |
| Licencia | `LICENSE` MIT, ©2026. Falta el crédito del evento («TutAIna Hackathon, Cartago, 19 de diciembre de 2026») en la sección Licencia del README, como pide la plantilla. |
| Licencias de datos | OSM (ODbL, con atribución), USGS (dominio público), NOAA (dominio público), Open-Meteo y GloFAS (CC BY 4.0, con atribución), Esri (atribución), Gobernación (dato público). Nuevos sin crédito en el README: `assets/3d/tierra_blue_marble_2048.jpg` (**origen no comprobado**: el nombre sugiere *Blue Marble* de la NASA, pero no hay fuente en `tools/` ni en `js/`; documentar de dónde salió) y el modelo de la placa de Nazca (ajuste propio sobre USGS ComCat, según `tools/3d/ajustar_placa.py`). Agregarlos (A10). |
| Primer commit | 19-dic-2026 08:55 (después de las 8:00): cumple. |
| Sincronización | `main` va **2 commits por delante** de `origin` y hay archivos sin commit (`assets/`, `figuras/`, `tools/3d`, `tools/figuras`, `css/sena-segura.css`, `js/sena-segura.js`). |
| Código previo | La fecha de modificación de `assets/3d`, `figuras/` y `tools/` es de hoy, entre las 12:35 y las 12:44, pero eso **no prueba su origen**. El primer commit (08:55) ya trae 2279 líneas en 21 archivos: es probable que el jurado pregunte por él, y el profesor debe poder explicarlo. Las rutas de otros proyectos que dio el profesor (Terra, CuadernosFisica) deben quedar como **referencias de estilo**: si se copió código de ellas, hay que declararlo. `.claude/launch.json` está versionado; no contiene secretos. |

## 6. Borradores para pegar en el README (A3)

### Cómo usamos la IA

VIVA IA no es un chat que «opina». Es un **intérprete entre los datos científicos y la persona**. Recibe una pregunta en español común («¿por qué tiembla tanto en Cartago?», «¿qué hago si estoy en el colegio y tiembla?») y **decide qué herramientas de la app usar**: buscar sismos en el catálogo del USGS, mover el mapa, simular las ondas P y S hasta Cartago, consultar el índice ONI, el caudal del río o el pronóstico, o trazar una evacuación. Luego responde con esos datos y con la fuente de cada uno.

Sin la IA, el usuario tendría que saber qué filtro, capa o laboratorio abrir entre decenas de opciones, y leer datos técnicos en inglés. La IA además **adapta la explicación** al modo (ciudadano, estudiante, docente o científico), **redacta en lectura fácil** para personas sordas (SeñaSegura) y **redacta comunicados** para acudientes con los datos del día; una persona revisa y decide si se envían.

Límites: la IA no recibe la ubicación de la persona, no inventa cifras (solo cita lo que devuelven las herramientas), puede equivocarse (cada respuesta lo advierte) y **no predice sismos**.

### Cómo probarlo

Qué es real: el catálogo sísmico (USGS), el ONI (NOAA), el pronóstico (Open-Meteo), el caudal modelado (GloFAS), la cartografía (Gobernación del Valle y OpenStreetMap) y las rutas (OSRM).

Qué es simulación o modelo: la evacuación (Weidmann, BPR y Monte Carlo), la probabilidad de Poisson hasta 2050, las ondas P y S con velocidad constante, la alerta visual de SeñaSegura (no es una alerta oficial), el sismógrafo de bolsillo (acelerómetro del celular, no es un instrumento calibrado) y el modelo 3D de la placa de Nazca (ajuste propio, no Slab2).

### Qué aprendimos

*(Debe escribirlo el equipo con sus palabras. Ideas verificables de lo construido hoy.)*

- Los datos de Cartago existen, pero están repartidos en 6 o más fuentes, con formatos y licencias distintos.
- Cartago tiene sismos cercanos y superficiales: el de Armenia de 1999 (M 6,1, a 17 km de profundidad) ocurrió a 37,9 km. Según el **modelo de velocidad constante** de la app, sus ondas S llegarían en unos 12 s (es un modelo, no una observación).
- Para que una IA no invente, hay que obligarla a usar herramientas con datos y mostrar siempre la fuente.
- Casi toda la preparación ante emergencias depende del oído: sirenas, perifoneo y radio.
- No se deben inventar señas: la LSC tiene que construirse **con** la comunidad sorda.

### Equipo

`Nombre · @usuario-de-github` (completar).

## 7. Estado de los módulos en construcción

Hay que volver a revisarlo a las 3:00 p. m., antes de congelar las funciones.

| Módulo | Estado a las 12:45-12:48 (lo comprobado) | Para incluirlo en la demo |
|---|---|---|
| SeñaSegura (`js/sena-segura.js`) | Cargado y probado: abre con 🤟 (en pantallas angostas, desde el menú «⋯»); tiene las pestañas Alerta visual, Auxilio, Vía segura y Sismógrafo, y aviso ético visible. **Probado a las 12:55:** 🚨 Evacuar → Colegio Nacional Académico → casilla «Alerta visual accesible» → Iniciar simulacro. Aparece la alerta «Nivel 3 de 3 · PELIGRO ALTO» con los tres pictogramas; tras «Ya pasó · cerrar», el recorrido animado al parque se ve en unos 10 s en total. La voz de Auxilio no se escuchó. Sin commit. | Probar la alerta desde Evacuar y la voz de Auxilio. |
| Laboratorio 3D (`css/lab3d.css`, `assets/3d/`) | Hay estilos y recursos (placa de Nazca, rayos, Blue Marble), pero **`js/lab3d.js` no existía** y no estaba en `index.html`. | Solo en la final, y si abre en menos de 3 s. |
| Recursos del celular (`js/movil.js`) | **Cargado a las 12:55.** En el menú «⋯» aparecen 📱 Recursos del celular, 🧭 Brújula al sitio seguro y ⬇️ Instalar app; durante el simulacro aparece el botón 🧭 Brújula. No se probó en un celular. | Requiere HTTPS o `adb reverse` en el celular. |
| PWA (`manifest.webmanifest`, `sw.js`, `img/icono-*.png`) | **Activa a las 12:55:** hay `manifest` enlazado y el *service worker* controla la página en `localhost:8001`. No se probó sin conexión. | Probar la recarga sin wifi. |
| Deslizamientos, inundaciones y vendavales | Solo las tarjetas de Ciencia («💧 Agua y laderas»); no se encontró un módulo nuevo. `tools/descargar_paleo.py` es nuevo. | No incluir en la semifinal. |
