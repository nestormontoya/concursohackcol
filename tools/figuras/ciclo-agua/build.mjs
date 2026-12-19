// Figura «Banco del ciclo del agua» (Cartago Viva 360 IA). Demostración cualitativa.
// Construye figuras/ciclo-agua.html con el kit isométrico de la habilidad «anatomy».
// Uso:  node tools/figuras/ciclo-agua/build.mjs [--light]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SKILL = join(homedir(), ".claude", "skills", "anatomy");
const k = await import(pathToFileURL(join(SKILL, "kit", "iso-kit.mjs")).href);
const G = await import(pathToFileURL(join(SKILL, "kit", "lathe.mjs")).href);
const { kitScript } = await import(pathToFileURL(join(SKILL, "scripts", "inline-kit.mjs")).href);

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..", "..");
const M = await import(pathToFileURL(join(HERE, "model.mjs")).href);
const MAT = await import(pathToFileURL(join(HERE, "..", "materiales.mjs")).href);
const MODEL_SRC = readFileSync(join(HERE, "model.mjs"), "utf8").replace(/^export /gm, "");
const theme = process.argv.includes("--light") ? "light" : "dark";

const AZ = Number(process.env.WC_AZ || 50);
const EL = Number(process.env.WC_EL || 30);
const WIDTH = 760;
const HEIGHT = 520;

const PLATE = { x: -166, y: -62, w: 318, d: 132, r: 9 };
const GLASS = { x: -114, y: -40, w: 202, d: 80, r: 2 };
const GLASS_Z = [2, 108];
const TRAY = { x: -100, y: -28, w: 68, d: 56, r: 3 };
const TRAY_Z = [6, 18];
const WATER0 = 15;
const GAUGE = [50, 0];
const TUBE_Z = [5.5, 64];
const FUNNEL_Z = [64, 77];
const FINGER = { z0: 84, z1: 108, r: 6 };
const LID = { x: -6, y: -44, w: 98, d: 88, r: 3 };
const LID_Z = [108, 111];
const CUP_Z = [109.6, 120];
const POST = [-142, 0];
const ARM_Z = 168;
const LAMP = [-66, 0];
const SHADE_Z = [148, 164];
const DIAL = [-36, 50];
const DIAL_R = 11;
const DIAL_Z = 3.2;
const SWEEP = (240 * Math.PI) / 180;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -15, 0), [POST[0], 0, ARM_Z + 5], [LAMP[0], 0, ARM_Z + 5], [GAUGE[0], 0, CUP_Z[1] + 4]],
  WIDTH,
  HEIGHT,
  { pad: 20, azimuth: AZ, elevation: EL },
);
const view = k.towardViewer(P);
const DIAL_FROM = Math.atan2(view[0], -view[1]) + (2 * Math.PI - SWEEP) / 2;
const at = (p) => k.iso(p, P);
const { S, L } = MAT.conMaterial(k); // S(paths, { tone, mat }) y L(d, { tone, mat }): piezas con color de material
const Dt = (points, style) => k.dotsSvg(points, style);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const up = (x, y, z) => G.frameOf([x, y, z], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
function hull(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  const upper = [];
  for (const p of pts.reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
// marcas del tubo: arcos cortos en la cara que mira al lector
const face = Math.atan2(view[1], view[0]);
const SPINE = face - 0.35; // línea vertical de la escala impresa en el tubo
const tickArc = (cx, cy, r, z, half) => {
  const pts = [];
  for (let i = 0; i <= 6; i++) { const a = SPINE + (half * i) / 6; pts.push(at([cx + r * Math.cos(a), cy + r * Math.sin(a), z])); }
  return k.pathOf(pts);
};

function bench() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -15, 10, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 7, -15, 1.6, P, 28), { mat: "caucho", tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -13.4, 3.4, P, 28), { mat: "caucho", tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -10, 10, P, 8, 1.6), { mat: "madera", tone: "mid", inner: L(k.sideSeam(PLATE, -4, P, 8), { mat: "madera", tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { mat: "madera", tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { mat: "laton", tone: "lo" }));
  out.push(Dt(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  const label = { x: 60, y: 48, w: 48, d: 13, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { mat: "laton", tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { mat: "laton", tone: "faint" }));
  [[6, 36, 4], [6, 28, 6.8], [6, 40, 9.6]].forEach(([a, b, yy]) => out.push(L(k.lineOnTop([label.x + a, label.y + yy], [label.x + b, label.y + yy], 0.8, P), { mat: "laton", tone: "lo", free: true })));
  out.push(Dt([at([label.x + 2.4, label.y + 6.5, 0.8]), at([label.x + label.w - 2.4, label.y + 6.5, 0.8])], { size: 0.4 }));
  // cable del regulador a la lámpara, tendido sobre la base
  out.push(k.wireSvg(at([DIAL[0] - 14, DIAL[1] - 1, 0]), at([POST[0] + 6, POST[1] + 9, 0]), { via: [at([-96, 50, 0]), at([-150, 48, 0]), at([-150, 16, 0])], tone: "lo", size: 1 }));
  return out.join("");
}

function lampBack() {
  const out = [];
  out.push(S(k.cylinder(POST[0], POST[1], 11, 0, 3, P, 44, 0.5), { mat: "baquelita", tone: "lo" }));
  out.push(Dt([0, 1, 2, 3].map((i) => [POST[0] + 8 * Math.cos(i * 1.571 + 0.78), POST[1] + 8 * Math.sin(i * 1.571 + 0.78)]).map(([x, y]) => at([x, y, 3])), { size: 0.45 }));
  out.push(S(k.cylinder(POST[0], POST[1], 2.6, 3, ARM_Z - 3, P, 24), { mat: "cromo", tone: "mid", crease: "none", inner: L([50, 100, 140].map((z) => k.sideArc(POST[0], POST[1], 2.6, z, P, 14)).join(""), { mat: "cromo", tone: "faint" }) }));
  return out.join("");
}

function dial() {
  const [x, y] = DIAL;
  const out = [];
  const box = { x: x - 17, y: y - 13, w: 34, d: 26, r: 2 };
  out.push(S(k.slabOf(box, 0, 2.2, P, 4, 0.4), { mat: "baquelita", tone: "mid" }));
  out.push(S(k.cylinder(x, y, DIAL_R + 1.5, 2.2, DIAL_Z - 2.2 + 0.6, P, 48), { mat: "papel", tone: "lo" }));
  const minor = [];
  const major = [];
  for (let T = M.T_MIN; T <= M.T_MAX; T += 5) {
    const a = DIAL_FROM + ((T - M.T_MIN) / (M.T_MAX - M.T_MIN)) * SWEEP;
    const big = T % 10 === 0;
    const r0 = DIAL_R - (big ? 2.6 : 1.3);
    (big ? major : minor).push(k.lineOnTop([x + Math.sin(a) * r0, y - Math.cos(a) * r0], [x + Math.sin(a) * DIAL_R, y - Math.cos(a) * DIAL_R], DIAL_Z + 0.6, P));
  }
  out.push(L(minor.join(""), { mat: "papel", tone: "lo" }), L(major.join(""), { mat: "papel", tone: "mid" }));
  out.push(S(k.cylinder(x, y, 5, DIAL_Z + 0.6, 4, P, 32), { mat: "laton", tone: "hi" }));
  out.push(L(k.knurl(x, y, 5, DIAL_Z + 0.6, DIAL_Z + 4.6, 30, P), { mat: "laton", tone: "lo" }));
  out.push(S(k.cylinder(box.x + 6, box.y + box.d - 5, 1.8, 2.2, 1.2, P, 16), { tone: "hi", lit: true }));
  return out.join("");
}

function inside() {
  const out = [];
  out.push(S(k.slabOf(k.insetPlan(GLASS, -2), 0, GLASS_Z[0], P, 3), { mat: "basalto", tone: "lo" }));
  // bandeja con agua
  for (const [x, y] of byDepth(k.corners(TRAY, 5))) out.push(S(k.cylinder(x, y, 2.4, GLASS_Z[0], TRAY_Z[0] - GLASS_Z[0], P, 16), { mat: "acero", tone: "mid", crease: "none" }));
  out.push(S(k.slabOf(TRAY, TRAY_Z[0], TRAY_Z[1] - TRAY_Z[0], P, 3, 0.5), { mat: "acero", tone: "mid" }));
  out.push(`<path data-part="water" class="wc-water" d=""/>`);
  out.push(L(k.planOutline(k.insetPlan(TRAY, 2.2), TRAY_Z[1], P, 3), { mat: "acero", tone: "lo" }));
  // pluviómetro: pie, agua (viva), tubo de vidrio graduado y embudo
  const [gx, gy] = GAUGE;
  out.push(S(k.cylinder(gx, gy, 11, GLASS_Z[0], 3.5, P, 44, 0.5), { mat: "acero", tone: "mid" }));
  out.push(`<g data-part="gwater"></g>`);
  out.push(`<g class="wc-glass">${S(k.cylinder(gx, gy, M.TUBE_R, TUBE_Z[0], TUBE_Z[1] - TUBE_Z[0], P, 40), { tone: "mid", crease: "none" })}</g>`);
  const minor = [];
  const major = [];
  for (let mm = 0; mm <= M.GAUGE_MM; mm++) {
    const z = TUBE_Z[0] + 0.5 + mm * M.AMP;
    (mm % 5 === 0 ? major : minor).push(tickArc(gx, gy, M.TUBE_R, z, mm % 5 === 0 ? 0.8 : 0.45));
  }
  out.push(L(k.segment([gx + M.TUBE_R * Math.cos(SPINE), gy + M.TUBE_R * Math.sin(SPINE), TUBE_Z[0] + 0.5], [gx + M.TUBE_R * Math.cos(SPINE), gy + M.TUBE_R * Math.sin(SPINE), TUBE_Z[0] + 0.5 + M.GAUGE_MM * M.AMP], P), { tone: "mid" }));
  out.push(L(minor.join(""), { tone: "lo", free: "end" }), L(major.join(""), { tone: "mid", free: "end" }));
  const F = up(gx, gy, FUNNEL_Z[0]);
  out.push(`<g class="wc-glass">${S(G.lathe([[0, M.TUBE_R - 0.4], [0, M.TUBE_R], [FUNNEL_Z[1] - FUNNEL_Z[0] - 2, M.FUNNEL_R], [FUNNEL_Z[1] - FUNNEL_Z[0], M.FUNNEL_R], [FUNNEL_Z[1] - FUNNEL_Z[0], M.FUNNEL_R - 0.8]], F, P), { tone: "mid" })}</g>`);
  out.push(L(G.circleOf(F, FUNNEL_Z[1] - FUNNEL_Z[0], M.FUNNEL_R - 0.8, P, 56), { tone: "lo" }));
  // dedo frío que baja de la tapa: el vapor se condensa en él y gotea
  const C = up(gx, gy, FINGER.z0);
  out.push(S(G.solidOf([[0, 0.8], [3.5, FINGER.r * 0.8, 1], [5, FINGER.r], [FINGER.z1 - FINGER.z0, FINGER.r]], C, P), { mat: "frio", tone: "hi", inner: L(G.arcOf(C, 9, FINGER.r, P) + G.arcOf(C, 15, FINGER.r, P), { mat: "frio", tone: "faint" }) }));
  out.push(`<g data-part="vapor"></g><g data-part="drops"></g>`);
  return out.join("");
}

function glass() {
  const out = [];
  const z0 = GLASS_Z[0];
  const z1 = GLASS_Z[1];
  // aristas traseras vistas a través del vidrio
  const back = [[GLASS.x + 1, GLASS.y + 1], [GLASS.x + GLASS.w - 1, GLASS.y + 1], [GLASS.x + 1, GLASS.y + GLASS.d - 1]];
  out.push(L(k.rise(back[0], z0, z1, P) + k.segment([back[0][0], back[0][1], z0], [back[1][0], back[1][1], z0], P) + k.segment([back[0][0], back[0][1], z0], [back[2][0], back[2][1], z0], P), { tone: "faint" }));
  out.push(`<g class="wc-glass">${S(k.slabOf(GLASS, z0, z1 - z0, P, 3, 0.6), { tone: "mid" })}</g>`);
  // brillos verticales en el vidrio frontal
  out.push(L(k.rise([GLASS.x + 30, GLASS.y + GLASS.d, 0], z0 + 6, z1 - 6, P) + k.rise([GLASS.x + 36, GLASS.y + GLASS.d, 0], z0 + 20, z1 - 20, P), { tone: "faint", free: true }));
  // tapa metálica fría (mitad derecha) con vaso de hielo
  const [gx, gy] = GAUGE;
  out.push(S(k.cylinder(gx, gy, 16, GLASS_Z[1], 1.6, P, 56, 0.4), { mat: "frio", tone: "lo" }));
  out.push(Dt([0, 1, 2, 3, 4, 5].map((i) => [gx + 14.8 * Math.cos(i * 1.047 + 0.5), gy + 14.8 * Math.sin(i * 1.047 + 0.5)]).filter(([x, y]) => (x - gx) * view[0] + (y - gy) * view[1] > -4).map(([x, y]) => at([x, y, GLASS_Z[1] + 1.6])), { size: 0.4 }));
  out.push(S(k.cylinder(gx, gy, 14, CUP_Z[0], CUP_Z[1] - CUP_Z[0], P, 48, 0.6), { mat: "acero", tone: "mid", inner: L(k.sideArc(gx, gy, 14, CUP_Z[0] + 4, P, 30), { mat: "acero", tone: "faint" }) }));
  out.push(L(k.ring(gx, gy, 12.6, CUP_Z[1], P, 48), { tone: "lo" }));
  for (const [dx, dy, h] of byDepth([[-5, -4, 3], [3, -5, 2.4], [-2, 4, 3.6], [5, 3, 2]]).map((p) => p)) {
    const cube = { x: gx + dx - 3, y: gy + dy - 3, w: 6, d: 6, r: 0.8 };
    out.push(S(k.slabOf(cube, CUP_Z[1] - 3, h + 3, P, 2, 0.5), { mat: "hielo", tone: "hi" }));
  }
  return out.join("");
}

function lampFront() {
  const out = [];
  const arm = { x: POST[0] - 4, y: -2.5, w: LAMP[0] - POST[0] + 8, d: 5, r: 2 };
  out.push(S(k.slabOf(arm, ARM_Z, 4, P, 4, 0.5), { mat: "acero", tone: "mid" }));
  out.push(Dt([at([POST[0], 0, ARM_Z + 4]), at([LAMP[0], 0, ARM_Z + 4])], { size: 0.5 }));
  // haz de luz (se aviva con la temperatura)
  const rim = [];
  const pool = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    rim.push(at([LAMP[0] + 13 * Math.cos(a), 13 * Math.sin(a), SHADE_Z[0]]));
    pool.push(at([LAMP[0] + 30 * Math.cos(a), 26 * Math.sin(a), WATER0]));
  }
  out.push(`<path data-part="beam" class="wc-beam" d="${k.pathOf(hull([...rim, ...pool]), true)}"/>`);
  out.push(`<path data-part="pool" class="wc-beam" d="${k.pathOf(pool, true)}"/>`);
  out.push(S(k.cylinder(LAMP[0], 0, 2, SHADE_Z[1], ARM_Z - SHADE_Z[1], P, 16), { mat: "cromo", tone: "mid", crease: "none" }));
  const F = up(LAMP[0], 0, SHADE_Z[0]);
  out.push(S(G.lathe([[0, 13.4], [0, 14], [10, 7, 1], [SHADE_Z[1] - SHADE_Z[0], 4.2], [SHADE_Z[1] - SHADE_Z[0], 0]], F, P), { mat: "lampara", tone: "mid", inner: L(G.arcOf(F, 2, 13.1, P, { slope: -0.75 }), { mat: "lampara", tone: "faint" }) }));
  out.push(S(G.sphereOf([LAMP[0], 0, SHADE_Z[0] - 1.5], 4.6, P), { tone: "hi", lit: true, className: "wc-bulb" }));
  return out.join("");
}

const T0 = 40;
const pointerAt = (T) => {
  const a = DIAL_FROM + ((T - M.T_MIN) / (M.T_MAX - M.T_MIN)) * SWEEP;
  const [x, y] = DIAL;
  return k.lineOnTop([x, y], [x + Math.sin(a) * 4.6, y - Math.cos(a) * 4.6], DIAL_Z + 4.6, P);
};

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "Banco del ciclo del agua: una caja de vidrio sobre una base. Dentro, una bandeja con agua iluminada y calentada por una lámpara; el vapor sube y se condensa en un dedo metálico frío que baja de una tapa con hielo; las gotas caen en un pluviómetro graduado. Una perilla regula la temperatura del agua.",
  body: [
    bench(),
    lampBack(),
    inside(),
    glass(),
    dial(),
    `<path data-part="pointer" class="iso-line m-papel" data-tone="lit" data-free="end" d="${pointerAt(T0)}" style="stroke-width:1.1"/>`,
    lampFront(),
  ],
});

const CONTROLS = `
<div class="wc-panel">
  <label class="wc-slider" for="wc-t"><span>Temperatura del agua <b data-wc="tval">${T0} °C</b></span>
    <input id="wc-t" type="range" min="${M.T_MIN}" max="${M.T_MAX}" step="1" value="${T0}">
  </label>
  <button type="button" class="wc-btn" data-wc="empty">Vaciar pluviómetro</button>
  <dl class="wc-read">
    <div><dt>Temperatura del agua</dt><dd data-wc="t">${T0} °C</dd></div>
    <div><dt>Presión de vapor de saturación</dt><dd data-wc="es">73,7 hPa</dd></div>
    <div><dt>Evaporación relativa (20 °C = 1)</dt><dd data-wc="rel">×4,1</dd></div>
    <div><dt>Lluvia en la maqueta (esquema)</dt><dd data-wc="mm">0,0 mm</dd></div>
  </dl>
  <p class="wc-help">Arrastra a la izquierda o a la derecha sobre el banco, o usa las flechas del teclado, para cambiar la temperatura.</p>
</div>`;

const EXTRA_CSS = `
.iso-page{width:min(1060px,100% - 16px)!important;margin:10px auto 18px!important}
.iso-figure{margin:0!important}
.iso-plate{padding:46px 16px 44px}
.iso-stage{outline:none;border-radius:6px;touch-action:pan-y;cursor:ew-resize}
.iso-stage:focus-visible{box-shadow:0 0 0 2px var(--anatomy-blue)}
.iso{--wc-water:#2f9cff;--wc-glass:#8fd8ff;--wc-glass-edge:hsl(196 55% 68%);--wc-warm:#ffc46b;--wc-vapor:#e4f5ff}
.iso[data-theme="light"]{--wc-water:#2272d6;--wc-glass:#5aa9d8;--wc-glass-edge:hsl(204 50% 42%);--wc-warm:#f09a20;--wc-vapor:#6fa9d6}
.wc-water{fill:var(--wc-water);opacity:.62}
.wc-glass .iso-fill{fill:none!important}.wc-glass .iso-shade,.wc-glass .iso-top{fill:var(--wc-glass)!important;opacity:.085}
.wc-glass .iso-edge{stroke:var(--wc-glass-edge)}
.wc-gwater .iso-fill,.wc-gwater .iso-shade,.wc-gwater .iso-top{fill:var(--wc-water)!important;opacity:.7}
.wc-beam{fill:var(--wc-warm);opacity:0;mix-blend-mode:screen;pointer-events:none}
.iso[data-theme="light"] .wc-beam{mix-blend-mode:multiply}
.wc-bulb .iso-shade,.wc-bulb .iso-fill{fill:var(--wc-warm)!important}
.iso .wc-bulb{--anatomy-lit:#fff0cc;--anatomy-lit-top:#ffeec4;--anatomy-lit-shade:#ffc46b}
.iso[data-theme="light"] .wc-bulb{--anatomy-lit:#a85d00;--anatomy-lit-top:#ffe3a6;--anatomy-lit-shade:#f09a20}
.wc-vapor circle{fill:var(--wc-vapor)}
.iso .iso-swatch[data-mark="lit"] path{stroke:var(--wc-warm)}
.wc-drops circle{fill:var(--wc-water)}
.wc-panel{display:grid;grid-template-columns:1fr auto;gap:10px 16px;align-items:center;margin:12px 0 4px;color:var(--anatomy-text);font-size:14px}
.wc-slider{display:grid;gap:4px}
.wc-slider b{color:var(--anatomy-strong);font-variant-numeric:tabular-nums}
.wc-slider input{width:100%;accent-color:var(--wc-warm);min-height:28px}
.wc-btn{font:inherit;color:var(--anatomy-strong);background:var(--anatomy-card);border:1px solid var(--anatomy-mid);border-radius:8px;padding:8px 14px;cursor:pointer;min-height:40px}
.wc-btn:hover{border-color:var(--anatomy-hi)}
.wc-btn:focus-visible{outline:2px solid var(--anatomy-blue);outline-offset:2px}
.wc-read{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0}
.wc-read div{background:var(--anatomy-card);box-shadow:0 0 0 1px var(--anatomy-lo);padding:8px 10px;border-radius:6px;min-width:0}
.wc-read dt{font-size:11.5px;color:var(--anatomy-muted)}
.wc-read dd{margin:2px 0 0;font:600 19px/1.2 var(--anatomy-mono);color:var(--anatomy-strong);font-variant-numeric:tabular-nums}
.wc-read div:nth-child(4) dd{color:var(--wc-water)}
.wc-help{grid-column:1/-1;margin:0;font-size:12.5px;color:var(--anatomy-muted)}
@media (max-width:620px){.wc-read{grid-template-columns:repeat(2,minmax(0,1fr))}.wc-panel{grid-template-columns:1fr}.wc-read dd{font-size:16px}}
`;

const live = `
${MODEL_SRC}
const P = ${JSON.stringify(P)};
const WC = ${JSON.stringify({ TRAY, TRAY_Z, WATER0, GAUGE, TUBE_Z, FUNNEL_Z, FINGER, DIAL, DIAL_Z, DIAL_FROM, SWEEP, TRAY_AREA: (TRAY.w - 4.4) * (TRAY.d - 4.4) })};
const stage = document.querySelector(".iso-stage");
const fig = stage.querySelector("svg");
const part = (n) => fig.querySelector('[data-part="' + n + '"]');
const elWater = part("water"), elG = part("gwater"), elVapor = part("vapor"), elDrops = part("drops"), elBeam = part("beam"), elPool = part("pool"), elPtr = part("pointer");
const corner = document.querySelector("[data-readout]");
const q = (n) => document.querySelector('[data-wc="' + n + '"]');
const slider = document.getElementById("wc-t");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const fmt = (v, n = 1) => v.toFixed(n).replace(".", ",");
let wcT = Number(slider.value), wcMM = 0, wcClock = 0, wcFrame = 0, wcLast = 0, wcVisible = false, wcDrip = 0;
const wcDropsLive = [];
const wcVap = Array.from({ length: 46 }, (_, i) => ({ x: WC.TRAY.x + 6 + ((i * 37) % 56), y: WC.TRAY.y + 6 + ((i * 53) % 44), ph: (i * 0.6180339) % 1, sp: 0.16 + ((i * 29) % 10) / 100 }));
function wcPointer(T) {
  const a = WC.DIAL_FROM + ((T - T_MIN) / (T_MAX - T_MIN)) * WC.SWEEP;
  const [x, y] = WC.DIAL;
  return lineOnTop([x, y], [x + Math.sin(a) * 4.6, y - Math.cos(a) * 4.6], WC.DIAL_Z + 4.6, P);
}
function wcStatic() {
  const es = magnus(wcT);
  const rel = (magnus(wcT) - magnus(T_COLD)) / (magnus(20) - magnus(T_COLD));
  q("tval").textContent = wcT + " °C"; q("t").textContent = wcT + " °C";
  q("es").textContent = fmt(es) + " hPa";
  q("rel").textContent = "×" + fmt(rel);
  elPtr.setAttribute("d", wcPointer(wcT));
  const glow = 0.05 + 0.18 * (wcT - T_MIN) / (T_MAX - T_MIN);
  elBeam.style.opacity = glow.toFixed(3); elPool.style.opacity = (glow * 0.45).toFixed(3);
  stage.setAttribute("aria-valuenow", String(wcT));
  stage.setAttribute("aria-valuetext", wcT + " grados; presión de vapor " + fmt(es) + " hectopascales");
}
function wcDraw() {
  const [gx, gy] = WC.GAUGE;
  // agua recogida: el tubo sube AMP veces la lluvia; la bandeja baja lo mismo en volumen
  const lvl = wcMM * AMP;
  elG.innerHTML = lvl > 0.05 ? '<g class="wc-gwater">' + solidSvg(cylinder(gx, gy, TUBE_R - 0.6, WC.TUBE_Z[0] + 0.5, lvl, P, 36), { tone: "mid", crease: "none" }) + "</g>" : "";
  const drop = (lvl * Math.PI * (TUBE_R - 0.6) ** 2) / WC.TRAY_AREA;
  const inner = { x: WC.TRAY.x + 2.2, y: WC.TRAY.y + 2.2, w: WC.TRAY.w - 4.4, d: WC.TRAY.d - 4.4, r: 1 };
  elWater.setAttribute("d", onTop(ringOf(inner, 3), WC.WATER0 - drop, P, true));
  q("mm").textContent = fmt(wcMM) + " mm";
  corner.textContent = wcT + " °C · " + fmt(wcMM) + " mm";
}
function wcAnim(dt) {
  const rate = rainRate(wcT);
  const share = Math.min(1, rate / rainRate(T_MAX));
  const out = [];
  const tip = [WC.GAUGE[0], WC.GAUGE[1], WC.FINGER.z0];
  wcVap.forEach((v, i) => {
    if (i / wcVap.length > 0.15 + 0.85 * share) return;
    const u = (wcClock * v.sp * (0.6 + rate) + v.ph) % 1;
    const a = [v.x, v.y, WC.WATER0], b = [v.x + 25, v.y * 0.5, 80], c = [tip[0] - 4, tip[1], tip[2] + 8];
    const p = [0, 1, 2].map((j) => (1 - u) * (1 - u) * a[j] + 2 * u * (1 - u) * b[j] + u * u * c[j]);
    const [sx, sy] = iso(p, P);
    const alpha = Math.sin(Math.PI * u) * 0.8;
    out.push('<circle cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="' + (0.9 + u * 1.1).toFixed(2) + '" opacity="' + alpha.toFixed(2) + '"/>');
  });
  elVapor.innerHTML = '<g class="wc-vapor">' + out.join("") + "</g>";
  // gotas: una cada (0,25 mm de lluvia) caen del dedo frío al embudo
  if (wcMM < GAUGE_MM) { wcMM = Math.min(GAUGE_MM, wcMM + rate * dt); wcDrip += rate * dt; }
  if (wcDrip > 0.12) { wcDrip -= 0.12; wcDropsLive.push({ z: tip[2] - 0.5, v: 0 }); }
  const drops = [];
  for (let i = wcDropsLive.length - 1; i >= 0; i--) {
    const d = wcDropsLive[i];
    d.v += 160 * dt; d.z -= d.v * dt;
    if (d.z < WC.FUNNEL_Z[1] - 4) { wcDropsLive.splice(i, 1); continue; }
    const [sx, sy] = iso([tip[0], tip[1], d.z], P);
    drops.push('<circle cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="1.2"/>');
  }
  const swell = (wcDrip / 0.12);
  const [tx, ty] = iso([tip[0], tip[1], tip[2] - 0.6 - swell * 0.8], P);
  drops.push('<circle cx="' + tx.toFixed(1) + '" cy="' + ty.toFixed(1) + '" r="' + (0.5 + swell * 0.8).toFixed(2) + '"/>');
  elDrops.innerHTML = '<g class="wc-drops">' + drops.join("") + "</g>";
}
function wcTick(now) {
  const dt = wcLast ? Math.min((now - wcLast) / 1000, 1 / 20) : 1 / 60;
  wcLast = now; wcClock += dt;
  wcAnim(dt); wcDraw();
  if (wcMM >= GAUGE_MM) { wcMM = 0; wcDropsLive.length = 0; }
  wcFrame = wcVisible && !still.matches ? requestAnimationFrame(wcTick) : 0;
}
const wcRun = () => { if (!wcFrame && wcVisible && !still.matches) { wcLast = 0; wcFrame = requestAnimationFrame(wcTick); } };
function wcSet(T) { wcT = Math.max(T_MIN, Math.min(T_MAX, Math.round(T))); slider.value = String(wcT); wcStatic(); wcDraw(); }
slider.addEventListener("input", () => wcSet(Number(slider.value)));
q("empty").addEventListener("click", () => { wcMM = 0; wcDropsLive.length = 0; wcDraw(); });
stage.addEventListener("keydown", (e) => {
  let to = null;
  if (e.key === "ArrowRight" || e.key === "ArrowUp") to = wcT + 2;
  if (e.key === "ArrowLeft" || e.key === "ArrowDown") to = wcT - 2;
  if (e.key === "Home") to = T_MIN;
  if (e.key === "End") to = T_MAX;
  if (to === null) return;
  e.preventDefault(); wcSet(to);
});
let wcDrag = null;
stage.addEventListener("pointerdown", (e) => { wcDrag = { x: e.clientX, t: wcT, id: e.pointerId }; });
stage.addEventListener("pointermove", (e) => {
  if (!wcDrag || e.pointerId !== wcDrag.id) return;
  const dx = e.clientX - wcDrag.x;
  if (Math.abs(dx) < 6 && !wcDrag.moved) return;
  if (!wcDrag.moved) { wcDrag.moved = true; try { stage.setPointerCapture(e.pointerId); } catch (_) {} }
  wcSet(wcDrag.t + (dx / fig.getBoundingClientRect().width) * 1.4 * (T_MAX - T_MIN));
});
const wcEnd = () => { wcDrag = null; };
window.addEventListener("pointerup", wcEnd);
window.addEventListener("pointercancel", wcEnd);
new IntersectionObserver((entries) => { wcVisible = entries[entries.length - 1].isIntersecting; if (wcVisible) wcRun(); }, { rootMargin: "80px 0px" }).observe(stage);
if (still.matches) wcMM = 6;

if (window.parent !== window) {
  const postHeight = () => window.parent.postMessage({ tipo: "figura-alto", nombre: "ciclo-agua", alto: Math.ceil(document.documentElement.scrollHeight) }, "*");
  new ResizeObserver(postHeight).observe(document.body);
  postHeight();
}
window.__wc = { set: wcSet, fill: (mm) => { wcMM = mm; wcDraw(); }, state: () => ({ T: wcT, mm: wcMM }) };
wcStatic(); wcDraw(); wcAnim(0);
`;

const body = k
  .plateHtml({
    fig: "Fig 3",
    title: "Banco del ciclo del agua",
    hint: "Arrastra ← → para cambiar la temperatura",
    readout: `${T0} °C · 0,0 mm`,
    keys: [
      { mark: "lit", label: "Lámpara: calienta el agua (evaporación)" },
      { mark: "raised", label: "Vaso con hielo y dedo metálico frío: el vapor se condensa y gotea" },
      { mark: "blue", label: "Agua: bandeja, gotas y pluviómetro" },
    ],
    caption:
      "Demostración cualitativa. Al subir la temperatura del agua aumenta su presión de vapor de saturación (fórmula de Magnus: e_s = 6,112·exp(17,62·T/(243,12+T)) hPa; 23,3 hPa a 20 °C y 73,7 hPa a 40 °C), y en la maqueta la evaporación crece en proporción a e_s(T) − e_s(2 °C). El vapor sube, se enfría en el dedo metálico con hielo, se condensa en gotas y «llueve» en el pluviómetro. El embudo tiene el doble de radio que el tubo, así que el agua sube en el tubo 4 veces lo que mide la lluvia: por eso cada marca del tubo es 1 mm de lluvia. El agua que baja en la bandeja es la misma que se recoge. Los milímetros y la rapidez son de la maqueta, no una predicción de lluvia real.",
    body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Banco del ciclo del agua: las flechas cambian la temperatura del agua" aria-valuemin="${M.T_MIN}" aria-valuemax="${M.T_MAX}" aria-valuenow="${T0}">${svg}</div>`,
  })
  .replace("<figcaption", `${CONTROLS}<figcaption`);

let html = k.pageHtml({ title: "Banco del ciclo del agua · Cartago Viva 360", theme, body, script: kitScript() + live, width: 1060 });
html = html.replace('<html lang="en">', '<html lang="es"><!-- Figura generada con el kit isométrico de la habilidad «anatomy» (Copyright (c) 2026 Ryan, licencia MIT; el código del kit va incrustado en este archivo). -->').replace("</style>", `${EXTRA_CSS}${MAT.materialCss()}</style>`);
const outDir = join(ROOT, "figuras");
mkdirSync(outDir, { recursive: true });
const name = theme === "light" ? "ciclo-agua-claro.html" : "ciclo-agua.html";
writeFileSync(join(outDir, name), html);
console.log("escrito", join(outDir, name), (html.length / 1024).toFixed(0) + " KB");
