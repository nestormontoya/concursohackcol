# Contrato: ecuaciones, plano cartesiano y laboratorio Python — Cartago Viva 360 IA

Proyecto: C:\Users\nesto\Desktop\proyectoHackathon. Módulos IIFE `const X = (() => {…})()` (NO están en `window`: comprobar con `typeof X !== 'undefined'`).
Orden de carga: … tarjetas.js → banco-preguntas.js → juegos.js → juegos-arcade.js → plano.js → python-lab.js → modos.js → modo-educativo.js → modo-cientifico.js → modo-docente.js → app.js → ui.js.

## 1. Ecuaciones con KaTeX (ya instalado)
index.html carga KaTeX 0.16.11 (+ auto-render) desde jsDelivr con `defer`.
- Escribe las ecuaciones en LaTeX dentro del HTML: en línea `\( P = P_0\,e^{-z/H} \)`, en bloque `$$ \log_{10}E = 1{,}5\,M + 4{,}8 $$`.
  OJO dentro de template literals de JS: la barra invertida se escribe doble → `\\( P_0 \\)`, `\\frac{a}{b}`, `\\,`.
- Coma decimal colombiana en LaTeX: `1{,}5`. Unidades en `\mathrm{}`: `6{,}0\ \mathrm{km/s}`.
- Los modos se procesan solos tras render(). Si cambias HTML con ecuaciones después, llama `ctx.tex(el)` (o `Modos.tex(el)`).
- Fuera de los modos (p. ej. juegos): `if (typeof Modos !== 'undefined') Modos.tex(el);`
- No uses KaTeX dentro de <canvas> (ahí va texto normal).

## 2. js/plano.js → `Plano` (plano cartesiano estilo GeoGebra, canvas)
```js
const p = Plano.crear(contenedor, {
  x: [-10, 10], y: [-6, 6],          // vista inicial
  ejeX: 't (s)', ejeY: 'P (hPa)',    // rótulos de los ejes (texto)
  titulo: 'Presión vs altura',
  alto: 360,                          // px (ancho = el del contenedor)
  igualEscala: false,                 // true = misma escala en x e y
  logY: false,                        // escala logarítmica en y (útil para Gutenberg-Richter)
  tema: 'oscuro' | 'claro' | 'pizarra' | 'papel',
});
// Objetos (cada uno devuelve un manejador con .set(opts) y .quitar()):
p.funcion(x => Math.sin(x), { color, grosor, estilo: 'continua'|'discontinua'|'punteada', nombre, relleno: false, dominio: [a, b] });
p.parametrica(t => [x, y], { t: [0, 2*Math.PI], … });
p.puntos([[x, y], …], { color, radio, forma: 'circulo'|'cuadro'|'rombo', nombre, unir: false, etiquetas: false });
p.barras([[x, y], …], { ancho, color });
p.segmento([x1, y1], [x2, y2], opts); p.flecha(...); p.texto([x, y], 'texto', opts);
p.franja({ y: [a, b] } | { x: [a, b] }, { color, opacidad, nombre });   // bandas (umbrales ±0,5, etc.)
p.punto([x, y], { arrastrable: true, alMover: ([x, y]) => … });          // punto móvil interactivo
p.vista([x0, x1], [y0, y1]); p.ajustar();  // encuadrar todo
p.limpiar(); p.redibujar(); p.destruir(); p.png() -> dataURL
p.alCambiarVista(fn)
```
Interacción: rueda = zoom en el cursor; arrastrar el lienzo = desplazar; pellizco táctil; arrastrar SOBRE un eje = reescalar solo ese eje; doble clic = restablecer; al pasar el puntero: coordenadas y valor del objeto más cercano (tooltip).
Dibujo: cuadrícula mayor y menor (la menor se desvanece con el zoom), ejes con flechas, tics y numeración «bonita» (pasos 1-2-5 × 10ⁿ, coma decimal), números pegados al borde cuando el eje sale de la vista, leyenda de los objetos con nombre, devicePixelRatio.
Panel de herramientas flotante (dentro del contenedor, arriba a la derecha): ARRASTRABLE, COLAPSABLE a un ícono, REDIMENSIONABLE; botones: acercar, alejar, mover (mano), restablecer vista, encuadrar todo, cuadrícula sí/no, tema de color (oscuro, claro, pizarra, papel), estilo de las curvas (grosor, continua/discontinua, puntos sí/no), escala igual sí/no, descargar PNG, pantalla completa.

## 3. js/python-lab.js → `PythonLab` (Pyodide bajo demanda)
```js
PythonLab.celda(contenedor, {
  titulo: 'Ajuste de Gutenberg-Richter con numpy',
  codigo: 'import numpy as np\n…',      // editable por el usuario (textarea con números de línea)
  paquetes: ['numpy', 'scipy', 'pandas', 'matplotlib', 'sympy'],
  datos: { mags: [...] },                 // se pasan a Python como variable global `datos` (dict)
  alto: 260,
});
PythonLab.cargado() -> boolean; PythonLab.cargar(paquetes) -> Promise
```
Pyodide NO se descarga al abrir la app: solo cuando se pulsa «▶ Ejecutar» por primera vez (con aviso del tamaño aproximado y que requiere internet; barra de progreso). Salida: texto (stdout/stderr) y las figuras de matplotlib como imágenes PNG; los resultados de sympy, si son expresiones, también en LaTeX (dibujado con KaTeX).
