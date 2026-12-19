/**
 * test_tutorial.mjs — Pruebas automáticas del guion, fonética y dibujo sobre mock canvas.
 * Ejecución: node tools/video/test_tutorial.mjs
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { GUION } = require('../../js/tutorial-video/guion.js');
const LIB = require('../../js/tutorial-video/lib.js');
const ESC1 = require('../../js/tutorial-video/escenas_1.js');
const ESC2 = require('../../js/tutorial-video/escenas_2.js');
const MOTOR = require('../../js/tutorial-video/motor.js');

const ESCENAS = { ...ESC1, ...ESC2 };
globalThis.CV360_TUTORIAL_GUION = GUION;
globalThis.CV360_TUTORIAL_LIB = LIB;
globalThis.CV360_TUTORIAL_ESCENAS = ESCENAS;

// Mock Canvas 2D context para verificar que cada escena dibuja sin excepciones en cualquier instante
function mockCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return new Proxy({
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left',
    textBaseline: 'alphabetic', globalAlpha: 1, shadowColor: '', shadowBlur: 0,
    lineJoin: 'miter', lineCap: 'butt',
    measureText: (txt) => ({ width: String(txt || '').length * 7.5 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad
  }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return noop;
    }
  });
}

let beatsTotal = 0;
for (const cap of GUION) {
  assert.ok(cap.id && cap.ch && cap.parte, `Capítulo incompleto: ${JSON.stringify(cap)}`);
  assert.ok(typeof ESCENAS[cap.id] === 'function', `Falta escena para ${cap.id}`);
  assert.ok(cap.beats.length >= 4 && cap.beats.length <= 6, `${cap.id}: beats fuera de rango (${cap.beats.length})`);

  for (let i = 0; i < cap.beats.length; i++) {
    beatsTotal++;
    const b = cap.beats[i];
    assert.ok(b.t.length <= 170, `${cap.id} beat ${i} excede 170 chars (${b.t.length}): ${b.t}`);
    assert.ok(b.v && b.v.length > 10, `${cap.id} beat ${i} sin campo fonético v`);
    assert.ok(!/[≥≤±°²³×·√∫→←≈]/.test(b.v), `${cap.id} beat ${i} tiene símbolo prohibido en v: ${b.v}`);
  }
}

// Prueba de dibujo en 15 instantes por capítulo (150 fotogramas simulados)
const ctx = mockCtx();
let framesTested = 0;
for (let idx = 0; idx < GUION.length; idx++) {
  const k = MOTOR.buildTimeline(GUION[idx]);
  assert.ok(k.dur > 10, `Duración inválida en ${GUION[idx].id}: ${k.dur}`);
  for (let s = 0; s <= 14; s++) {
    const lt = (k.dur * s) / 14;
    MOTOR.renderFrame(ctx, idx, lt, { k, subtitulos: true });
    framesTested++;
  }
}

console.log(`✅ PRUEBAS OK: ${GUION.length} capítulos, ${beatsTotal} frases validadas (<=170 chars, fonética limpia), ${framesTested} fotogramas dibujados sin excepciones.`);
