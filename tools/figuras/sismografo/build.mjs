// Figura «Sismógrafo de tambor» (Cartago Viva 360 IA).
// Construye figuras/sismografo.html con el kit isométrico de la habilidad «anatomy».
// Uso:  node tools/figuras/sismografo/build.mjs [--light]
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

const AZ = Number(process.env.SG_AZ || 62);
const EL = Number(process.env.SG_EL || 38);
const WIDTH = 760;
const HEIGHT = 470;

// ---------- mundo (unidades de dibujo; x a lo largo del papel, z hacia arriba) ----------
const PLATE = { x: -150, y: -46, w: 300, d: 110, r: 8 };
const PLATE_H = 10;
const FOOT_H = 5;
const COL = [-132, 0];
const COL_TOP = 113;
const MASS = [-95, 0];
const MASS_R = 12;
const MASS_Z = [36, 62];
const POT_R = 15;
const POT_H = 28;
const ARM_Z = 116;
const HOOK_Z = 111;
const BED = { x: -52, y: -26, w: 162, d: 58, r: 3 };
const BED_Z = [26, 34];
const PAPER_Z = 34.4;
const PAPER = { x: -60, y: -19, w: 186, d: 38, r: 0.5 };
const PEN_X = -40;
const ROLL = { x: -60, r: 6 };
const DRUM = { x: 126, z: PAPER_Z - 14, r: 14, half: 24 };
const RULER = { x: -44, y: 21.5, w: 148, d: 6.5, r: 0.8 };
const DIAL = [62, 47];
const DIAL_R = 12;
const DIAL_Z = 3.2;
const SWEEP = (270 * Math.PI) / 180;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [COL[0], COL[1], ARM_Z + 10], [DRUM.x + DRUM.r, 40, DRUM.z]],
  WIDTH,
  HEIGHT,
  { pad: 22, azimuth: AZ, elevation: EL },
);
const view = k.towardViewer(P);
const DIAL_FROM = Math.atan2(view[0], -view[1]) + (2 * Math.PI - SWEEP) / 2; // el hueco de la escala mira al lector
const at = (p) => k.iso(p, P);
const { S, L } = MAT.conMaterial(k); // S(paths, { tone, mat }) y L(d, { tone, mat }): piezas con color de material
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const alongY = (x, z) => G.frameOf([x, 0, z], [0, 1, 0], [1, 0, 0], [0, 0, 1]);

// ---------- piezas ----------
function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 18))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { mat: "baquelita", tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { mat: "baquelita", tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { mat: "madera", tone: "mid", inner: L(k.sideSeam(PLATE, -4, P, 8), { mat: "madera", tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { mat: "madera", tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { mat: "laton", tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // regleta de la base (decorativa, mm del banco)
  const strip = { x: -128, y: PLATE.y + PLATE.d - 13, w: 150, d: 6, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { mat: "laton", tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.6, 0.6, [1.8, 3.4], P);
  out.push(L(ticks.minor, { mat: "laton", tone: "lo" }), L(ticks.major, { mat: "laton", tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3, 0.6]), at([strip.x + strip.w - 2, strip.y + 3, 0.6])], { size: 0.45 }));
  // placa de identificación
  const label = { x: 92, y: PLATE.y + PLATE.d - 22, w: 40, d: 13, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { mat: "laton", tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { mat: "laton", tone: "faint" }));
  out.push(L(k.lineOnTop([label.x + 5, label.y + 4], [label.x + 30, label.y + 4], 0.8, P), { mat: "laton", tone: "lo", free: true }));
  out.push(L(k.lineOnTop([label.x + 5, label.y + 6.8], [label.x + 24, label.y + 6.8], 0.8, P), { mat: "laton", tone: "lo", free: true }));
  out.push(L(k.lineOnTop([label.x + 5, label.y + 9.6], [label.x + 33, label.y + 9.6], 0.8, P), { mat: "laton", tone: "lo", free: true }));
  out.push(D([at([label.x + 2.4, label.y + 6.5, 0.8]), at([label.x + label.w - 2.4, label.y + 6.5, 0.8])], { size: 0.4 }));
  return out.join("");
}

function column() {
  const [x, y] = COL;
  const out = [];
  out.push(S(k.cylinder(x, y, 10, 0, 2.4, P, 40, 0.5), { mat: "acero", tone: "lo" }));
  out.push(D([0, 1, 2, 3, 4, 5].map((i) => [x + 7.6 * Math.cos(i * 1.047 + 0.3), y + 7.6 * Math.sin(i * 1.047 + 0.3)]).filter(([px, py]) => (px - x) * view[0] + (py - y) * view[1] > -3).map(([px, py]) => at([px, py, 2.4])), { size: 0.45 }));
  out.push(S(k.cylinder(x, y, 6.2, 2.4, 6, P, 32), { mat: "acero", tone: "mid" }));
  out.push(S(k.cylinder(x, y, 4.5, 8.4, COL_TOP - 8.4, P, 32), { mat: "cromo", tone: "mid", crease: "none", inner: L([40, 75, 100].map((z) => k.sideArc(x, y, 4.5, z, P, 18)).join(""), { mat: "cromo", tone: "faint" }) }));
  const clamp = { x: x - 7, y: y - 7, w: 14, d: 14, r: 2.5 };
  out.push(S(k.slabOf(clamp, COL_TOP, 12, P, 4, 0.6), { mat: "acero", tone: "mid" }));
  out.push(S(k.cylinder(x, y, 3.6, COL_TOP + 12, 2, P, 24), { mat: "acero", tone: "mid" }));
  const thumb = [x - 1, clamp.y + clamp.d + 3];
  out.push(S(k.slabOf({ x: thumb[0] - 1.4, y: clamp.y + clamp.d, w: 2.8, d: 3, r: 0.8 }, COL_TOP + 4, 4, P, 2), { mat: "laton", tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(thumb[0], thumb[1] + 1.4, 2.6, COL_TOP + 3, 6, P, 20), { mat: "laton", tone: "mid" }));
  out.push(L(k.knurl(thumb[0], thumb[1] + 1.4, 2.6, COL_TOP + 3, COL_TOP + 9, 18, P), { mat: "laton", tone: "lo" }));
  return out.join("");
}

function arm() {
  const out = [];
  const beam = { x: COL[0] + 7, y: -3, w: MASS[0] - COL[0] - 7 + 8, d: 6, r: 2 };
  out.push(S(k.slabOf(beam, ARM_Z, 5, P, 4, 0.5), { mat: "acero", tone: "mid" }));
  out.push(D([at([beam.x + 4, 0, ARM_Z + 5]), at([beam.x + beam.w - 4, 0, ARM_Z + 5])], { size: 0.45 }));
  // gancho y tuerca de suspensión
  out.push(S(k.cylinder(MASS[0], 0, 2.6, HOOK_Z + 2, ARM_Z - HOOK_Z - 2, P, 20), { mat: "acero", tone: "mid" }));
  out.push(S(k.cylinder(MASS[0], 0, 1.6, HOOK_Z, 2, P, 16), { mat: "laton", tone: "hi" }));
  out.push(D([at([MASS[0], 0, HOOK_Z])], { size: 0.7, tone: "hi" }));
  return out.join("");
}

function pot() {
  const [x, y] = MASS;
  const out = [];
  out.push(S(k.cylinder(x, y, POT_R + 2.5, 0, 2, P, 48, 0.4), { mat: "acero", tone: "lo" }));
  out.push(D([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [x + (POT_R + 1.3) * Math.cos(i * 0.785 + 0.4), y + (POT_R + 1.3) * Math.sin(i * 0.785 + 0.4)]).filter(([px, py]) => (px - x) * view[0] + (py - y) * view[1] > -6).map(([px, py]) => at([px, py, 2])), { size: 0.4 }));
  out.push(S(k.cylinder(x, y, POT_R, 2, POT_H - 2, P, 56, 0.6), { mat: "acero", tone: "mid", inner: L(k.sideArc(x, y, POT_R, 9, P, 30), { mat: "acero", tone: "faint" }) }));
  out.push(L(k.ring(x, y, POT_R - 1.6, POT_H, P, 56), { mat: "acero", tone: "lo" }));
  out.push(L(k.ring(x, y, POT_R - 5, POT_H, P, 48), { mat: "acero", tone: "faint" }));
  return out.join("");
}

function massGroup() {
  const [x, y] = MASS;
  const out = [];
  out.push(S(k.cylinder(x, y, 1.5, POT_H, MASS_Z[0] - POT_H, P, 16), { mat: "cromo", tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(x, y, MASS_R, MASS_Z[0], MASS_Z[1] - MASS_Z[0], P, 56, 0.8), { mat: "laton", tone: "hi", crease: "lo", inner: L([MASS_Z[0] + 5, MASS_Z[1] - 5].map((z) => k.sideArc(x, y, MASS_R, z, P, 30)).join(""), { mat: "laton", tone: "faint" }) }));
  out.push(L(k.ring(x, y, MASS_R - 3, MASS_Z[1], P, 40), { mat: "laton", tone: "lo" }));
  out.push(D([0, 1, 2, 3].map((i) => [x + (MASS_R - 6) * Math.cos(i * 1.571 + 0.78), y + (MASS_R - 6) * Math.sin(i * 1.571 + 0.78)]).map(([px, py]) => at([px, py, MASS_Z[1]])), { size: 0.45 }));
  out.push(S(k.cylinder(x, y, 2.4, MASS_Z[1], 2.4, P, 20), { mat: "cromo", tone: "mid" }));
  out.push(D([at([x, y, MASS_Z[1] + 2.4])], { size: 0.7, tone: "hi" }));
  // brazo (boom) hasta la plumilla
  const boom = { x: x + MASS_R - 3, y: -1.6, w: PEN_X - (x + MASS_R - 3) + 1, d: 3.2, r: 1 };
  out.push(S(k.slabOf(boom, 40, 3, P, 3, 0.4), { mat: "cromo", tone: "hi", crease: "lo" }));
  out.push(D([at([boom.x + 5, 0, 43]), at([boom.x + boom.w - 8, 0, 43])], { size: 0.4 }));
  // plumilla: punta (lit) y portaplumilla con depósito de tinta
  out.push(S(k.cylinder(PEN_X, 0, 1.1, PAPER_Z, 39.2 - PAPER_Z, P, 16), { tone: "hi", lit: true }));
  const holder = { x: PEN_X - 3, y: -3, w: 6, d: 6, r: 1.2 };
  out.push(S(k.slabOf(holder, 39, 6, P, 3, 0.4), { mat: "acero", tone: "mid" }));
  out.push(S(k.cylinder(PEN_X, 0, 2.1, 45, 3.2, P, 20), { tone: "hi", lit: true }));
  out.push(L(k.ring(PEN_X, 0, 1, 48.2, P, 12), { mat: "acero", tone: "lo" }));
  return out.join("");
}

function bed() {
  const out = [`<path class="iso-halo" d="${k.haloOf(k.insetPlan(BED, 4), 0, 0.1, P)}" style="filter:blur(5px)"/>`];
  for (const [x, y] of byDepth(k.corners(BED, 6))) out.push(S(k.cylinder(x, y, 3, 0, BED_Z[0], P, 20), { mat: "baquelita", tone: "mid", crease: "none" }));
  // rodillo de alimentación con sus soportes (atrás y adelante)
  const RF = alongY(ROLL.x, PAPER_Z - ROLL.r);
  out.push(S(k.slabOf({ x: ROLL.x - 3, y: -27, w: 6, d: 3, r: 0.8 }, 0, PAPER_Z - ROLL.r + 2, P, 3, 0.3), { mat: "acero", tone: "mid" }));
  out.push(S(G.disc(-24, 24, ROLL.r, RF, P), { mat: "caucho", tone: "hi", inner: L(G.arcOf(RF, -19, ROLL.r, P) + G.arcOf(RF, 19, ROLL.r, P), { mat: "caucho", tone: "faint" }) }));
  out.push(S(G.disc(24, 27, 2, RF, P), { mat: "acero", tone: "mid" }));
  out.push(S(k.slabOf({ x: ROLL.x - 3, y: 24, w: 6, d: 3, r: 0.8 }, 0, PAPER_Z - ROLL.r + 2, P, 3, 0.3), { mat: "acero", tone: "mid" }));
  out.push(S(G.disc(27, 28.4, 3, RF, P), { mat: "acero", tone: "mid" }));
  out.push(S(k.slabOf(BED, BED_Z[0], BED_Z[1] - BED_Z[0], P, 3, 0.6), { mat: "baquelita", tone: "mid", inner: L(k.sideSeam(BED, BED_Z[0] + 3, P, 3), { mat: "baquelita", tone: "faint" }) }));
  out.push(D([[BED.x + 3, BED.y + 3], [BED.x + BED.w - 3, BED.y + 3], [BED.x + 3, BED.y + BED.d - 3], [BED.x + BED.w - 3, BED.y + BED.d - 3]].map(([x, y]) => at([x, y, BED_Z[1]])), { size: 0.45 }));
  // regla de tiempo fija: 0 s en la plumilla, una marca cada 5 s de papel
  out.push(S(k.slabOf(RULER, BED_Z[1], 0.6, P, 3), { mat: "laton", tone: "lo", crease: "none" }));
  const top = BED_Z[1] + 0.6;
  const minor = [];
  const major = [];
  for (let s = 0; s <= M.WINDOW + 1e-9; s += 5) {
    const x = PEN_X + M.PAPER * s;
    const big = s % 10 === 0;
    (big ? major : minor).push(k.lineOnTop([x, RULER.y + 0.01], [x, RULER.y + (big ? 3.6 : 2)], top, P));
  }
  out.push(L(minor.join(""), { mat: "laton", tone: "lo" }), L(major.join(""), { mat: "laton", tone: "mid" }));
  out.push(L(k.lineOnTop([PEN_X, RULER.y + 0.01], [PEN_X, RULER.y + RULER.d - 0.01], top, P), { mat: "laton", tone: "hi" }));
  return out.join("");
}

function drumBack() {
  const F = alongY(DRUM.x, DRUM.z);
  const out = [];
  out.push(S(k.slabOf({ x: DRUM.x - 7, y: -34, w: 14, d: 5, r: 1 }, 0, DRUM.z + 4, P, 3, 0.4), { mat: "acero", tone: "mid" }));
  out.push(S(G.disc(-29, -27.5, 4.6, F, P), { mat: "acero", tone: "mid" }));
  out.push(S(G.disc(-27.5, -DRUM.half - 1.2, 2, F, P), { mat: "cromo", tone: "mid" }));
  out.push(S(G.disc(-DRUM.half - 1.2, -DRUM.half, DRUM.r + 1.5, F, P), { mat: "acero", tone: "mid" }));
  out.push(S(G.disc(-DRUM.half, DRUM.half, DRUM.r, F, P), { mat: "papel", tone: "hi", inner: L(G.arcOf(F, -DRUM.half + 0.05, DRUM.r, P) + G.arcOf(F, DRUM.half - 0.05, DRUM.r, P), { mat: "papel", tone: "lo" }) }));
  return out.join("");
}

function drumFront() {
  const F = alongY(DRUM.x, DRUM.z);
  const out = [];
  out.push(S(G.disc(DRUM.half, DRUM.half + 1.2, DRUM.r + 1.5, F, P), { mat: "acero", tone: "mid" }));
  out.push(D(G.dotsOf(F, DRUM.half + 1.2, DRUM.r - 2, 8, P, { all: true }), { size: 0.45 }));
  out.push(S(G.disc(DRUM.half + 1.2, 29, 2, F, P), { mat: "cromo", tone: "mid" }));
  out.push(S(k.slabOf({ x: DRUM.x - 7, y: 29, w: 14, d: 5, r: 1 }, 0, DRUM.z + 4, P, 3, 0.4), { tone: "mid" }));
  out.push(S(G.disc(34, 35.5, 4.6, F, P), { mat: "acero", tone: "mid" }));
  out.push(S(G.disc(35.5, 38, 2, F, P), { mat: "cromo", tone: "mid" }));
  // engrane de arrastre del reloj
  out.push(S(G.disc(38, 41, 10, F, P), { mat: "laton", tone: "mid", inner: k.fadedSvg(G.ribsOf(F, 38, 41, 10, 48, P, { fade: [0.1, 0.55] }), { mat: "laton", tone: "lo" }) }));
  out.push(L(G.circleOf(F, 41, 6.5, P, 40), { mat: "laton", tone: "faint" }));
  out.push(S(G.disc(41, 43, 2.6, F, P), { mat: "laton", tone: "hi" }));
  // caja del motor de reloj con piñón
  const box = { x: DRUM.x - 10, y: 43, w: 20, d: 14, r: 1.6 };
  const PF = alongY(DRUM.x, DRUM.z - 10 - 3.6); // piñón tangente al engrane
  out.push(S(G.disc(39, 43, 3.6, PF, P), { mat: "laton", tone: "mid", inner: k.fadedSvg(G.ribsOf(PF, 39, 43, 3.6, 16, P, { fade: [0.1, 0.55] }), { mat: "laton", tone: "lo" }) }));
  out.push(S(k.slabOf(box, 0, 9, P, 4, 0.6), { mat: "baquelita", tone: "mid", inner: L(k.sideSeam(box, 3, P, 4), { mat: "baquelita", tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(box, 2.4), 9, P, 4), { mat: "baquelita", tone: "faint" }));
  out.push(D(k.corners(box, 1.6).map(([x, y]) => at([x, y, 9])), { size: 0.4 }));
  out.push(S(k.cylinder(box.x + 6, box.y + 7, 2.2, 9, 1.6, P, 20), { tone: "hi", lit: true }));
  return out.join("");
}

function paper() {
  const out = [];
  out.push(S(k.slabOf(PAPER, PAPER_Z - 0.4, 0.4, P, 2), { mat: "papel", tone: "hi", flat: true, crease: "none" }));
  out.push(L(k.lineOnTop([PAPER.x, 0], [PAPER.x + PAPER.w, 0], PAPER_Z, P), { mat: "papel", tone: "faint" }));
  return out.join("");
}

function dial() {
  const [x, y] = DIAL;
  const out = [];
  out.push(S(k.cylinder(x, y, DIAL_R + 2, 0, DIAL_Z, P, 56, 0.6), { mat: "papel", tone: "mid" }));
  const minor = [];
  const major = [];
  for (let d = M.D_MIN; d <= M.D_MAX; d += 10) {
    const a = DIAL_FROM + ((d - M.D_MIN) / (M.D_MAX - M.D_MIN)) * SWEEP;
    const big = d % 50 === 0;
    const r0 = DIAL_R - (big ? 2.8 : 1.3);
    (big ? major : minor).push(k.lineOnTop([x + Math.sin(a) * r0, y - Math.cos(a) * r0], [x + Math.sin(a) * DIAL_R, y - Math.cos(a) * DIAL_R], DIAL_Z, P));
  }
  out.push(L(minor.join(""), { mat: "papel", tone: "lo" }), L(major.join(""), { mat: "papel", tone: "mid" }));
  out.push(L(k.ring(x, y, DIAL_R + 0.01, DIAL_Z, P, 64), { mat: "papel", tone: "faint" }));
  out.push(S(k.cylinder(x, y, 5, DIAL_Z, 4, P, 32), { mat: "laton", tone: "hi" }));
  out.push(L(k.knurl(x, y, 5, DIAL_Z, DIAL_Z + 4, 30, P), { mat: "laton", tone: "lo" }));
  return out.join("");
}

const pointerAt = (d) => {
  const a = DIAL_FROM + ((d - M.D_MIN) / (M.D_MAX - M.D_MIN)) * SWEEP;
  const [x, y] = DIAL;
  return k.lineOnTop([x, y], [x + Math.sin(a) * (DIAL_R - 3), y - Math.cos(a) * (DIAL_R - 3)], DIAL_Z + 4, P);
};

const D0 = 150;
const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "Sismógrafo de tambor sobre un banco. Una masa pesada cuelga de una columna con un brazo; de la masa sale una varilla con una plumilla que escribe sobre una tira de papel. El papel avanza a velocidad constante hacia un tambor movido por un motor de reloj. Junto al papel hay una regla de tiempo. Una perilla fija la distancia al epicentro; la plumilla dibuja primero la llegada de la onda P y después la de la onda S.",
  body: [
    plate(),
    column(),
    pot(),
    bed(),
    drumBack(),
    `<g data-part="drumlines" class="m-papel"></g>`,
    paper(),
    `<path data-part="clock" class="iso-line m-papel" data-tone="mid" data-free="end" d=""/>`,
    `<path data-part="clock0" class="iso-line m-papel" data-tone="hi" data-free="end" d=""/>`,
    `<path data-part="onsetP" class="iso-line m-papel" data-tone="blue" data-free="end" d="" style="stroke-width:1"/>`,
    `<path data-part="onsetS" class="iso-line m-papel" data-tone="red" data-free="end" d="" style="stroke-width:1"/>`,
    `<path data-part="trace" class="iso-line m-papel" data-tone="hi" data-free="start" d="" style="stroke-width:1"/>`,
    drumFront(),
    `<g data-part="mass">${massGroup()}</g>`,
    `<path data-part="wire" class="iso-line" data-tone="mid" d="" style="stroke-width:.9"/>`,
    arm(),
    dial(),
    `<path data-part="pointer" class="iso-line m-papel" data-tone="lit" data-free="end" d="${pointerAt(D0)}" style="stroke-width:1.1"/>`,
    `<circle data-part="hub" cx="${at([DIAL[0], DIAL[1], DIAL_Z + 4])[0].toFixed(1)}" cy="${at([DIAL[0], DIAL[1], DIAL_Z + 4])[1].toFixed(1)}" r="0.9" class="iso-wire-end"/>`,
  ],
});

const CONTROLS = `
<div class="sg-panel">
  <label class="sg-slider" for="sg-d"><span>Distancia al epicentro <b data-sg="dval">${D0} km</b></span>
    <input id="sg-d" type="range" min="${M.D_MIN}" max="${M.D_MAX}" step="5" value="${D0}" aria-describedby="sg-help">
  </label>
  <button type="button" class="sg-btn" data-sg="again">Nuevo sismo</button>
  <dl class="sg-read">
    <div><dt>Distancia d</dt><dd data-sg="d">150 km</dd></div>
    <div><dt>Llega la P · d ÷ 6,0</dt><dd data-sg="tp">25,0 s</dd></div>
    <div><dt>Llega la S · d ÷ 3,5</dt><dd data-sg="ts">42,9 s</dd></div>
    <div><dt>Diferencia S − P</dt><dd data-sg="sp">17,9 s</dd></div>
  </dl>
  <p id="sg-help" class="sg-help">Reloj del sismo: <b data-sg="clock">0 s</b>. El registro corre 8 veces más rápido que en la realidad. Arrastra a la izquierda o a la derecha sobre la figura, o usa las flechas del teclado, para cambiar d.</p>
</div>`;

const EXTRA_CSS = `
.iso-page{width:min(1060px,100% - 16px)!important;margin:10px auto 18px!important}
.iso-figure{margin:0!important}
.iso-plate{padding:46px 16px 44px}
.iso-stage{outline:none;border-radius:6px;touch-action:pan-y;cursor:ew-resize}
.iso-stage:focus-visible{box-shadow:0 0 0 2px var(--anatomy-blue)}
.iso-line[data-tone="blue"]{stroke:var(--anatomy-blue)}
.iso-line[data-tone="red"]{stroke:var(--anatomy-red)}
.sg-panel{display:grid;grid-template-columns:1fr auto;gap:10px 16px;align-items:center;margin:12px 0 4px;color:var(--anatomy-text);font-size:14px}
.sg-slider{display:grid;gap:4px}
.sg-slider b,.sg-help b{color:var(--anatomy-strong);font-variant-numeric:tabular-nums}
.sg-slider input{width:100%;accent-color:var(--anatomy-blue);min-height:28px}
.sg-btn{font:inherit;color:var(--anatomy-strong);background:var(--anatomy-card);border:1px solid var(--anatomy-mid);border-radius:8px;padding:8px 14px;cursor:pointer;min-height:40px}
.sg-btn:hover{border-color:var(--anatomy-hi)}
.sg-btn:focus-visible{outline:2px solid var(--anatomy-blue);outline-offset:2px}
.sg-read{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0}
.sg-read div{background:var(--anatomy-card);box-shadow:0 0 0 1px var(--anatomy-lo);padding:8px 10px;border-radius:6px;min-width:0}
.sg-read dt{font-size:11.5px;color:var(--anatomy-muted);letter-spacing:.02em}
.sg-read dd{margin:2px 0 0;font:600 20px/1.2 var(--anatomy-mono);color:var(--anatomy-strong);font-variant-numeric:tabular-nums}
.sg-read div:nth-child(2) dd{color:var(--anatomy-blue)}
.sg-read div:nth-child(3) dd{color:var(--anatomy-red)}
.sg-help{grid-column:1/-1;margin:0;font-size:12.5px;color:var(--anatomy-muted)}
@media (max-width:620px){.sg-read{grid-template-columns:repeat(2,minmax(0,1fr))}.sg-panel{grid-template-columns:1fr}.sg-read dd{font-size:17px}}
`;

const live = `
${MODEL_SRC}
const P = ${JSON.stringify(P)};
const SG = ${JSON.stringify({ MASS, MASS_Z, HOOK_Z, PEN_X, PAPER_Z, PAPER_Y: PAPER.y, PAPER_END: PAPER.x + PAPER.w, DRUM, DIAL, DIAL_R, DIAL_Z, DIAL_FROM, SWEEP, SPEED: 8, HOLD: 2.6, START: -4 })};
const stage = document.querySelector(".iso-stage");
const fig = stage.querySelector("svg");
const part = (name) => fig.querySelector('[data-part="' + name + '"]');
const elTrace = part("trace"), elClock = part("clock"), elClock0 = part("clock0"), elP = part("onsetP"), elS = part("onsetS");
const elMass = part("mass"), elWire = part("wire"), elPointer = part("pointer"), elDrum = part("drumlines");
const readCorner = document.querySelector("[data-readout]");
const q = (name) => document.querySelector('[data-sg="' + name + '"]');
const slider = document.getElementById("sg-d");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const fmt = (v, n = 1) => v.toFixed(n).replace(".", ",");
let sgD = Number(slider.value), sgT = SG.START, sgHold = 0, sgFrame = 0, sgLast = 0, sgVisible = false;
const sgPaperX = (age) => SG.PEN_X + PAPER * age;
function sgPointer(d) {
  const a = SG.DIAL_FROM + ((d - D_MIN) / (D_MAX - D_MIN)) * SG.SWEEP;
  const [x, y] = SG.DIAL;
  return lineOnTop([x, y], [x + Math.sin(a) * (SG.DIAL_R - 3), y - Math.cos(a) * (SG.DIAL_R - 3)], SG.DIAL_Z + 4, P);
}
function sgReadings() {
  const a = arrivals(sgD);
  q("dval").textContent = sgD + " km";
  q("d").textContent = sgD + " km";
  q("tp").textContent = fmt(a.tP) + " s";
  q("ts").textContent = fmt(a.tS) + " s";
  q("sp").textContent = fmt(a.sp) + " s";
  readCorner.textContent = "d " + sgD + " km · S−P " + fmt(a.sp) + " s";
  stage.setAttribute("aria-valuenow", String(sgD));
  stage.setAttribute("aria-valuetext", sgD + " km; S menos P " + fmt(a.sp) + " segundos");
  elPointer.setAttribute("d", sgPointer(sgD));
}
function sgDrumLines(t) {
  const out = [];
  const n = 16, w = PAPER / SG.DRUM.r;
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2 - w * t;
    const nx = Math.cos(th), nz = Math.sin(th);
    const face = depthOf([nx, 0, nz], P);
    if (face <= 0.02) continue;
    const alpha = Math.min(1, Math.max(0, (face - 0.02) / 0.35));
    const x = SG.DRUM.x + SG.DRUM.r * nx, z = SG.DRUM.z + SG.DRUM.r * nz;
    out.push('<path class="iso-line" data-tone="lo" opacity="' + alpha.toFixed(2) + '" d="' + segment([x, -SG.DRUM.half + 0.05, z], [x, SG.DRUM.half - 0.05, z], P) + '"/>');
  }
  elDrum.innerHTML = out.join("");
}
function sgDraw() {
  const a = arrivals(sgD);
  const t = sgT;
  const u = trace(t, sgD);
  // trazo: del punto más viejo (izquierda del papel hacia el tambor) a la plumilla
  const pts = [];
  const from = Math.max(SG.START, t - (SG.PAPER_END - 2 - SG.PEN_X) / PAPER);
  for (let tau = from; tau < t; tau += 0.06) pts.push([sgPaperX(t - tau), trace(tau, sgD)]);
  pts.push([SG.PEN_X, u]);
  elTrace.setAttribute("d", pts.length > 1 ? onTop(pts, SG.PAPER_Z + 0.02, P) : "");
  // marcas del reloj impresas en el papel cada 10 s desde el origen del sismo
  const ticks = [];
  for (let s = 10; s <= t; s += 10) { const x = sgPaperX(t - s); if (x < SG.PAPER_END - 1) ticks.push(lineOnTop([x, SG.PAPER_Y + 0.01], [x, SG.PAPER_Y + 3], SG.PAPER_Z + 0.02, P)); }
  elClock.setAttribute("d", ticks.join(""));
  elClock0.setAttribute("d", t >= 0 ? lineOnTop([sgPaperX(t), SG.PAPER_Y + 0.01], [sgPaperX(t), SG.PAPER_Y + 5.5], SG.PAPER_Z + 0.02, P) : "");
  elP.setAttribute("d", t >= a.tP ? lineOnTop([sgPaperX(t - a.tP), SG.PAPER_Y + 0.01], [sgPaperX(t - a.tP), SG.PAPER_Y + 8], SG.PAPER_Z + 0.03, P) : "");
  elS.setAttribute("d", t >= a.tS ? lineOnTop([sgPaperX(t - a.tS), SG.PAPER_Y + 0.01], [sgPaperX(t - a.tS), SG.PAPER_Y + 8], SG.PAPER_Z + 0.03, P) : "");
  elMass.setAttribute("transform", translateAlong(P, [0, u, 0]));
  elWire.setAttribute("d", segment([SG.MASS[0], 0, SG.HOOK_Z], [SG.MASS[0], u, SG.MASS_Z[1] + 2.4], P));
  sgDrumLines(t);
  q("clock").textContent = (t < 0 ? "antes del sismo" : fmt(t, 0) + " s");
}
function sgTick(now) {
  const dt = sgLast ? Math.min((now - sgLast) / 1000, 1 / 20) : 1 / 60;
  sgLast = now;
  const end = recordEnd(sgD);
  if (sgT < end) sgT = Math.min(end, sgT + dt * SG.SPEED);
  else { sgHold += dt; if (sgHold > SG.HOLD) { sgT = SG.START; sgHold = 0; } }
  sgDraw();
  sgFrame = sgVisible && !still.matches ? requestAnimationFrame(sgTick) : 0;
}
const sgRun = () => { if (still.matches) { sgT = recordEnd(sgD); sgDraw(); return; } if (!sgFrame && sgVisible) { sgLast = 0; sgFrame = requestAnimationFrame(sgTick); } };
function sgSet(d) {
  sgD = Math.max(D_MIN, Math.min(D_MAX, Math.round(d / 5) * 5));
  slider.value = String(sgD);
  sgT = SG.START; sgHold = 0;
  sgReadings(); sgDraw(); sgRun();
}
slider.addEventListener("input", () => sgSet(Number(slider.value)));
q("again").addEventListener("click", () => sgSet(sgD));
stage.addEventListener("keydown", (e) => {
  let to = null;
  if (e.key === "ArrowRight" || e.key === "ArrowUp") to = sgD + 10;
  if (e.key === "ArrowLeft" || e.key === "ArrowDown") to = sgD - 10;
  if (e.key === "Home") to = D_MIN;
  if (e.key === "End") to = D_MAX;
  if (to === null) return;
  e.preventDefault(); sgSet(to);
});
let sgDrag = null;
stage.addEventListener("pointerdown", (e) => { sgDrag = { x: e.clientX, d: sgD, id: e.pointerId }; });
stage.addEventListener("pointermove", (e) => {
  if (!sgDrag || e.pointerId !== sgDrag.id) return;
  const box = fig.getBoundingClientRect();
  const dx = e.clientX - sgDrag.x;
  if (Math.abs(dx) < 6 && !sgDrag.moved) return;
  if (!sgDrag.moved) { sgDrag.moved = true; try { stage.setPointerCapture(e.pointerId); } catch (_) {} }
  const want = Math.round((sgDrag.d + (dx / box.width) * 1.6 * (D_MAX - D_MIN)) / 5) * 5;
  if (want !== sgD) sgSet(want);
});
const sgEndDrag = () => { sgDrag = null; };
window.addEventListener("pointerup", sgEndDrag);
window.addEventListener("pointercancel", sgEndDrag);
new IntersectionObserver((entries) => { sgVisible = entries[entries.length - 1].isIntersecting; if (sgVisible) sgRun(); }, { rootMargin: "80px 0px" }).observe(stage);
still.addEventListener?.("change", () => sgSet(sgD));

if (window.parent !== window) {
  const postHeight = () => window.parent.postMessage({ tipo: "figura-alto", nombre: "sismografo", alto: Math.ceil(document.documentElement.scrollHeight) }, "*");
  new ResizeObserver(postHeight).observe(document.body);
  postHeight();
}
window.__sg = { set: sgSet, at: (t) => { sgT = t; sgDraw(); }, state: () => ({ d: sgD, t: sgT }) };
sgReadings();
if (still.matches) sgT = recordEnd(sgD);
sgDraw();
`;

const body =
  k.plateHtml({
    fig: "Fig 1",
    title: "Sismógrafo de tambor",
    hint: "Arrastra ← → para cambiar d",
    readout: `d ${D0} km · S−P 17,9 s`,
    keys: [
      { mark: "lit", label: "Plumilla: escribe el movimiento relativo entre la masa y el marco" },
      { mark: "blue", label: "Marca azul: llega la onda P" },
      { mark: "red", label: "Marca roja: llega la onda S" },
      { mark: "raised", label: "Regla de tiempo fija: una marca cada 5 s de papel" },
    ],
    caption:
      "Modelo simplificado de corteza homogénea: la onda P viaja a 6,0 km/s y la S a 3,5 km/s, así que t_P = d/6,0, t_S = d/3,5 y S − P ≈ 0,119·d s (por cada segundo de diferencia el sismo está unos 8,4 km más lejos). La masa colgada tiende a quedarse quieta por inercia mientras el banco se mueve con el suelo; la plumilla registra esa diferencia. La figura se ve desde el banco: por eso parece que la masa se mueve, aunque en realidad es el suelo (y el banco) lo que se sacude. Las marcas finas del papel van cada 10 s desde el origen del sismo. La forma y la amplitud de las ondas son esquemáticas; solo los tiempos de llegada salen del modelo.",
    body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Sismógrafo: las flechas cambian la distancia al epicentro" aria-valuemin="${M.D_MIN}" aria-valuemax="${M.D_MAX}" aria-valuenow="${D0}">${svg}</div>`,
  }).replace("<figcaption", `${CONTROLS}<figcaption`);

let html = k.pageHtml({ title: "Sismógrafo de tambor · Cartago Viva 360", theme, body, script: kitScript() + live, width: 1060 });
html = html.replace('<html lang="en">', '<html lang="es"><!-- Figura generada con el kit isométrico de la habilidad «anatomy» (Copyright (c) 2026 Ryan, licencia MIT; el código del kit va incrustado en este archivo). -->').replace("</style>", `${EXTRA_CSS}${MAT.materialCss()}</style>`);
const outDir = join(ROOT, "figuras");
mkdirSync(outDir, { recursive: true });
const name = theme === "light" ? "sismografo-claro.html" : "sismografo.html";
writeFileSync(join(outDir, name), html);
console.log("escrito", join(outDir, name), (html.length / 1024).toFixed(0) + " KB");
