# Contrato de los juegos — Cartago Viva 360 IA

Proyecto: C:\Users\nesto\Desktop\proyectoHackathon (HTML/CSS/JS estático, sin build; módulos IIFE `const X = (() => {…})()` con comentario de cabecera; los módulos NO están en `window`: comprobar con `typeof X !== 'undefined'`).
Orden de carga en index.html: … tarjetas.js → banco-preguntas.js → juegos.js → juegos-arcade.js → modos.js → modo-educativo.js → modo-cientifico.js → modo-docente.js → app.js → ui.js.
Chart.js 4.4.4 está disponible como `Chart`. Sin otras librerías (sin Font Awesome, sin KaTeX): íconos con emojis, dibujos con canvas/SVG propios, sonidos con WebAudio sintetizado (sin archivos de audio).
Estilo de la app: tema oscuro; variables CSS en css/app.css (--acento #2dd4bf, --acento2 #a78bfa, --sol, --suave, --borde, --vidrio, --texto); clases .btn, .btn-fantasma, .campo, .nota. La ventana del modo Docente (css/modos.css) tiene z-index 7; los juegos se muestran ENCIMA en una ventana modal propia con z-index 70–80.

## 1. js/banco-preguntas.js → `BancoPreguntas`
```js
BancoPreguntas.TEMAS     // { sismos:{nombre,icono,color}, tectonica, clima, enso, agua, riesgo, territorio }
BancoPreguntas.PREGUNTAS // [{ id:'SIS-001', tema, nivel:1|2|3, competencia:'uso'|'explicacion'|'indagacion',
                         //    contexto:'' | html corto, enunciado, opciones:[4 textos], correcta:0..3, explicacion }]
BancoPreguntas.PALABRAS  // [{ palabra:'SUBDUCCIÓN', pista, tema, nivel, dato }]   (comparar letras sin tildes; Ñ ≠ N)
```
≈ 200 preguntas y 60 palabras.

## 2. js/juegos.js → `Juegos` (núcleo + 4 juegos + diploma + estadísticas)
API pública:
```js
Juegos.galeria(el)            // pinta en `el` las tarjetas de TODOS los juegos registrados + botón Estadísticas
Juegos.abrir(id)              // abre la configuración del juego `id`
Juegos.estadisticas()         // abre el panel de estadísticas
Juegos.registrar(def)         // registra un juego externo (los arcade); puede llamarse antes o después de galeria():
                              //   si ya hay una galería pintada, se vuelve a pintar
// def = { id, nombre, icono, descripcion, color, etiqueta: 'Arcade',
//         config: { cantidad: true, nivel: true, temas: true, tiempo: false },   // qué pedir en la pantalla de configuración
//         iniciar(area, cfg, api) }   // area: <div> del cuerpo de la ventana del juego; devuelve opcional { detener() }
```
`cfg` = `{ jugador: 'Grupo 8-2', cantidad: 10, nivel: 1|2|3|'mixto', temas: ['sismos', …], tiempo: 0|20|30|60 (s por pregunta, 0 = sin límite) }`
(`jugador` es texto libre del docente: nombre de grupo o alias; se guarda solo en localStorage).

`api` que reciben los juegos:
```js
api.preguntas(cfg) -> [pregunta…]       // muestra al azar, sin repetir, filtrada por nivel/temas, opciones barajadas (con `correcta` ajustada)
api.preguntar(pregunta, opts?) -> Promise<{ acierto:boolean, elegida:number|null, segundos:number }>
                                        // ventana modal de pregunta (colapsable), con temporizador si cfg.tiempo>0,
                                        // comodines opcionales (opts.comodines: ['5050','pista']), retroalimentación y explicación
api.terminar(resultado)                 // guarda la partida en estadísticas y muestra el DIPLOMA
api.sonido('acierto'|'error'|'giro'|'clic'|'victoria'|'derrota'|'punto'|'explosion')
api.confeti()
api.toast(texto)
api.pausado() -> boolean                // true si la ventana está minimizada/colapsada: los arcade deben pausar
```
`resultado` = `{ juego:id, jugador, aciertos, total, puntaje, duracion_s, porTema:{ tema:{aciertos,total} },
               porCompetencia:{…}, detalle:[{ id, acierto }], extra?: { texto clave: valor } }`
La NOTA la calcula el núcleo: `nota = redondear(5 × aciertos / total, 1 decimal)`, mínimo 0,0 y máximo 5,0 (si total = 0, nota = 0).
Desempeño (escala institucional): Superior 4,6–5,0 · Alto 4,0–4,5 · Básico 3,0–3,9 · Bajo < 3,0.

Ventana de juego (núcleo): modal grande, ARRASTRABLE por la barra, con botones colapsar (solo la barra), maximizar/restaurar, sonido on/off, ayuda (¿cómo se juega?) y cerrar (pide confirmar si hay partida en curso). La ventana de PREGUNTA es otra modal encima, también colapsable (para mirar el tablero) y con los botones necesarios.

Estadísticas: localStorage 'cv360.juegos' = { partidas: [{ fecha, juego, jugador, aciertos, total, nota, puntaje, duracion_s, porTema, porCompetencia, detalle }] } (máx. 300 partidas). Panel con KPIs, gráficas Chart.js (notas en el tiempo, aciertos por tema, por competencia, por juego), ranking por jugador, preguntas más falladas (con su enunciado y la respuesta correcta), filtros por juego/jugador, exportar CSV y borrar todo (con confirmación).

Diploma: hermoso, tipo certificado (marco ornamental SVG, sello «Cartago Viva 360 IA», escudo/insignia propio dibujado), con jugador, juego, fecha, nota grande, desempeño, aciertos/total, tiempo, mini-gráfica o barras por tema, frase motivadora según el desempeño. Botones: Imprimir (CSS @media print solo del diploma, fondo blanco), Descargar PNG (dibujar el diploma en <canvas> y toDataURL; no se puede rasterizar HTML), Jugar de nuevo, Cerrar. Confeti si nota ≥ 4,0.

## 3. js/juegos-arcade.js → registra 2 juegos con `Juegos.registrar(def)`
Si `Juegos` no existe todavía, no fallar (comprobar `typeof Juegos`).

## 4. Audio compartido → `Juegos.audio` (en js/juegos.js; todo Web Audio, sin archivos)
```js
api.sonido(nombre, opciones?)            // dentro de un juego (respeta 🔊/🔇 y el volumen de efectos)
Juegos.audio.tocar(nombre, opciones?)    // lo mismo, fuera de un juego
Juegos.audio.efectos                     // lista de nombres disponibles
// clic, seleccion, acierto, error, giro {v: rad/s}, clac, tic, cuenta {s: 5..1}, racha {n}, punto, comodin,
// paso, subir, bajar, letraOk {i}, letraNo, refuerzo, grieta, victoria, fanfarria, aplauso {intensidad 0..1},
// derrota, explosion, derrumbe, dado, alarma, pop, whoosh   (un nombre desconocido suena como «clic»)
Juegos.audio.activo() / alternar() / fijarActivo(bool)
Juegos.audio.volumen('musica'|'efectos', v?)          // 0..1; sin v devuelve el valor
Juegos.audio.musica.iniciar(perfil) / detener() / sonando()   // perfiles: ruleta, ahorcado, escalera, examen, arcade
Juegos.audio.musicaEnJuego(perfil, bool?)             // música activada por juego (examen: apagada por defecto)
Juegos.audio.prefs()                                   // copia de las preferencias
```
- Preferencias en localStorage `'cv360.audio'` = `{ activo, musica, efectos, musicaJuego:{perfil:bool} }`.
- No suena nada antes del primer gesto del usuario (el AudioContext se crea/reanuda en el primer clic o tecla).
- Cadena: voces con envolvente ADSR → buses música/efectos → maestro → DynamicsCompressor → salida.
- La música del núcleo arranca sola en ruleta, ahorcado y escalera (examen: apagada por defecto). Un juego registrado desde fuera
  solo recibe música del núcleo si declara `def.musica: '<perfil>'` (p. ej. `'arcade'`); si trae síntesis propia, usa
  `api.audio.contexto()` y `api.audio.destino('musica'|'efectos')` para que mande el control global 🔊/🔇 y los volúmenes.
  La música del núcleo
  se silencia cuando el juego está pausado (ventana colapsada, ayuda/confirmación abiertas, diploma, pestaña oculta)
  y se detiene al terminar (`api.terminar`) o cerrar. El diploma suena con fanfarria y aplauso.
- Botones: 🔊/🔇 y 🎚️ (volúmenes, música de este juego, «Probar») en la barra de la ventana de juego y en la cabecera de la galería.
- `api.sonidoActivo()` y `api.silencio()` siguen disponibles para los juegos con síntesis propia.
