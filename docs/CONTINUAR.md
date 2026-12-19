# Cómo continuar el trabajo (relevo de sesión)

Estado al **19-dic-2026, mediodía**. Hackatón TutAIna Cartago (HackC0L), categoría Educación.
Lea primero `README.md` y `docs/ARQUITECTURA.md`.

## Agenda del día
- Construir hasta las **4:00 p. m.**
- A las 4:00: licencia MIT (ya está en `LICENSE`), poner el repositorio **público** (lo hace el profesor en GitHub) y demo semifinal (3 min + 2 min de preguntas).
- 5:00 p. m.: 4 finalistas; final con pitch de 10 min + 5 min de preguntas.
- Reglas: todo construido durante el evento; **sin claves ni contraseñas en el repositorio**; la IA debe ser central; +5 puntos si aplica a Cartago; la demo en vivo pesa más.

## Cómo correr la app
```powershell
python -m http.server 8000 --bind 127.0.0.1
```
Abrir http://localhost:8000/ . La clave de la IA se escribe en ⚙️ IA y queda solo en el `localStorage` del navegador (`cv360.ia`); nunca va al código.

## Qué está hecho (todo con commit)
| Parte | Archivos | Estado |
|---|---|---|
| Mapa 3D, indicadores, filtros de sismos hasta 2050 (Poisson) | `js/mapa.js`, `js/app.js`, `js/tarjetas.js` | probado |
| Evacuación (Weidmann, BPR, Monte Carlo), ventanas flotantes de partida/llegada | `js/evacuacion.js`, `js/movilidad.js` | probado |
| Mi perfil y direcciones colombianas resueltas en el navegador (ida y vuelta) | `js/perfil.js`, `js/direcciones.js` | probado |
| **Mensajero de emergencia** (WhatsApp/SMS, mensajes rápidos, ubicación y seguimiento en vivo) | `js/mensajero.js`, `css/mensajero.css` | probado con GPS simulado |
| Modos (ventana de Educativo / Científico / Docente), KaTeX | `js/modos.js`, `css/modos.css` | probado |
| Modo Científico (10 secciones, datos reales) | `js/modo-cientifico.js` | probado 1600 px y móvil, sin desbordes |
| Laboratorio Python (Pyodide bajo demanda) | `js/python-lab.js` | probado: sympy 12 s, matplotlib 11 s |
| Plano estilo GeoGebra | `js/plano.js` | probado (Gutenberg-Richter sin choques) |
| Juegos: ruleta, ahorcado, escalera, examen ICFES, diploma, estadísticas, audio | `js/juegos.js`, `css/juegos.css` | probado ruleta, examen y diploma |
| Arcade originales: Laberinto de Cartago, Brigada de rescate | `js/juegos-arcade.js` | abren y se juegan; audio sin escuchar |
| Banco de 200 preguntas + 60 palabras | `js/banco-preguntas.js` | 181 cálculos verificados |
| Modo Docente (semáforo del día, juegos, simulacro, secuencias, rúbrica, Reto final) | `js/modo-docente.js` | probado |
| Modo Educativo (versión actual) | `js/modo-educativo.js` | funciona, pero el profesor lo considera **básico** |

Contratos de API entre módulos: `docs/CONTRATO_JUEGOS.md` y `docs/CONTRATO_CIENCIA.md`.

## Pendiente (en orden de prioridad)
1. **Modo Educativo premium** (pedido del profesor: «las simulaciones siguen estando muy básicas, muy feas… falta más teoría, más conceptos»). Se estaba reescribiendo `js/modo-educativo.js` y `css/modo-educativo.css` en otra sesión; si el archivo quedó a medias, revisar `git diff` y probar. Debe conservar la API `ModoEducativo = { F, RETO, montarReto(el), SECCIONES }` (Docente usa `montarReto`). Meta: unas 12 secciones (atmósfera, presión, radiación, viento y brisas del valle, humedad y nubes, ciclo del agua y lluvia, ENOS, placas, sismos, riesgo, glosario), con cuadros tipo libro (definición, ley, ejemplo resuelto, error común, ¿sabías que?), ecuaciones KaTeX y simulaciones en canvas de alta calidad (partículas, arrastre, ▶/⏸, lecturas en vivo).
2. **Escuchar el audio** de los juegos y ajustar volúmenes si hace falta.
3. Ensayo de la demo antes de las 4:00 (guion de 3 min: mapa y sismos → evacuación con IA → avisar a la familia → modo Docente con un juego y el diploma).
4. Subir los commits a GitHub (`git push`) **solo con autorización del profesor**.
5. Si sobra tiempo: tarjetas de indicadores con detalle en modal, predicción con datos IDEAM, modo navegación en celular, capas satelitales.

## Reglas de trabajo que deben mantenerse
- **Nada de contenido superpuesto o amontonado** (el profesor lo exige): rejillas con `minmax(0,1fr)` y `min-width:0`, ecuaciones largas partidas, rótulos de canvas medidos; probar a 1600×900 y 375×812.
- Solo datos documentados y con fuente; lo hipotético se rotula.
- Juegos: originales del mismo género, nunca copias de juegos comerciales.
- **Privacidad:** ningún dato personal (nombres, celulares, direcciones de la familia del profesor) en código, comentarios ni commits; viven solo en el `localStorage` del navegador. Antes de cada commit, revisar el diff con un `grep` de esos datos. La ubicación no se guarda ni se envía a la IA.
- Commits en español; código comentado en español; módulos IIFE `const X = (() => { … })()` (no van en `window`).
- Recarga en el navegador tras cambios: `fetch(url,{cache:'reload'})` y luego `location.reload()`.

## Coordinación con otras herramientas (19-dic, tarde)
- **El video tutorial lo hace Antigravity.** Ningún agente de Claude debe hacer videos ni tutoriales animados. Para el guion y las rutas de la demo ver `docs/PITCH.md` y `docs/MANUAL_USUARIO.md`.
- **Publicación en el hosting:** https://profenestor.com/cartagoviva/ (Hostinger, FTP pasivo) con WinSCP y la sesión guardada «profenestor»: `tools/publicar/subir_cartagoviva.txt`. Se sube una copia limpia (`git archive HEAD`), sin `.claude/` ni `.git/`. Cada publicación requiere permiso del profesor.
