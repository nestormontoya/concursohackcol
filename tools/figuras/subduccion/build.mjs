// Figura «Maqueta de subducción» (Cartago Viva 360 IA).
// Construye figuras/subduccion.html con el kit isométrico de la habilidad «anatomy».
// Uso:  node tools/figuras/subduccion/build.mjs [--light]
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

const AZ = Number(process.env.SB_AZ || 66);
const EL = Number(process.env.SB_EL || 28);
const WIDTH = 760;
const HEIGHT = 470;

// ---------- mundo: corte en el plano x–z (x hacia el continente, z arriba); y = profundidad del bloque ----------
const X0 = -180;
const X1 = 180;
const DY = 50; // medio fondo del bloque; la cara de corte está en y = +DY
const ZB = 10; // base del bloque
const SEA = 130;
const PLATE = { x: -236, y: -66, w: 456, d: 192, r: 10 };
const PLINTH = { x: X0 - 8, y: -DY - 8, w: X1 - X0 + 16, d: DY * 2 + 16, r: 3 };
const PROFILE = [[-180, 120], [-60, 120], [-42, 110], [-26, 115], [-8, 124], [10, 130], [40, 134], [72, 152], [84, 156], [110, 156], [124, 150], [150, 146], [180, 140]];
const COAST = 10;
const VOLC = { x: 97, y: DY - 17, z: 156, r: 13, h: 15 };
const SCREW = { y: 92, z: 16, r: 2.4, x0: -199, x1: 3 };
const WHEEL = { x0: -215, x1: -209, r: 13 };
// bandas magnéticas de la placa (anchos irregulares, como las inversiones del campo; esquema).
// El mismo generador se usa en la página; la banda marcada es la que empuja el dedo del carro.
const BANDS = [];
{
  let s = -148;
  let i = 0;
  while (s < 420) {
    const w = 4 + ((i * 7919) % 11);
    BANDS.push([s, s + w]);
    s += w + 5 + ((i * 104729) % 9);
    i++;
  }
}
const MARK = BANDS.findIndex(([a, b]) => (a + b) / 2 >= 4);
const CARR0 = X0 + (BANDS[MARK][0] + BANDS[MARK][1]) / 2; // el dedo empuja la banda marcada
const RULER = { x: -182, y: 103, w: 128, d: 7, r: 0.8 };

// línea superior de la placa de Nazca (suavizada por Chaikin) y su espesor
function chaikin(points, rounds = 3) {
  let pts = points;
  for (let r = 0; r < rounds; r++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}
function clipBelow(points, zmin) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p[1] >= zmin) { out.push(p); continue; }
    const q = points[i - 1];
    if (q && q[1] > zmin) { const t = (q[1] - zmin) / (q[1] - p[1]); out.push([q[0] + (p[0] - q[0]) * t, zmin]); }
    break;
  }
  return out;
}
const SLAB_TOP = clipBelow(chaikin([[-180, 120], [-60, 120], [-42, 110], [-30, 103], [40, 63], [104, 0]]), ZB);
const SLAB_T = 16;
const OCRUST_T = 4;
function offsetLine(points, d) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const tx = b[0] - a[0];
    const tz = b[1] - a[1];
    const n = Math.hypot(tx, tz) || 1;
    return [p[0] + (tz / n) * d, p[1] - (tx / n) * d];
  });
}
const SLAB_BOT = clipBelow(offsetLine(SLAB_TOP, SLAB_T).filter((p) => p[0] >= X0), ZB);
const OCRUST_BOT = clipBelow(offsetLine(SLAB_TOP, OCRUST_T).filter((p) => p[0] >= X0), ZB);
const zOn = (line, x) => {
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    if ((x - a[0]) * (x - b[0]) <= 0 && a[0] !== b[0]) return a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
  }
  return null;
};
const arcLength = (line) => {
  const s = [0];
  for (let i = 1; i < line.length; i++) s.push(s[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  return s;
};
const SLAB_S = arcLength(SLAB_TOP);
// Moho continental y base de la litosfera continental (esquema)
const moho = (x) => (x < 0 ? 108 : x < 60 ? 108 - (12 * x) / 60 : x < 130 ? 96 - (4 * (x - 60)) / 70 : 92 + (8 * (x - 130)) / 50);
const litho = () => 70;
function meetSlab(f) {
  let lo = -40;
  let hi = 100;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (zOn(SLAB_TOP, mid) > f(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}
const X_MOHO = meetSlab(moho);
const X_LITHO = meetSlab(litho);
const TRENCH_X = -42;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, -14, 0), [VOLC.x, VOLC.y, VOLC.z + VOLC.h], [X0, -DY, 120], [X1, -DY, 140], [84, -DY, 156]],
  WIDTH,
  HEIGHT,
  { pad: 20, azimuth: AZ, elevation: EL },
);
const view = k.towardViewer(P);
const at = (p) => k.iso(p, P);
const { S, L } = MAT.conMaterial(k); // S(paths, { tone, mat }) y L(d, { tone, mat }): piezas con color de material
const Dt = (points, style) => k.dotsSvg(points, style);
const front = (x, z) => at([x, DY, z]);
const poly = (pts, closed = true) => k.pathOf(pts.map(([x, z]) => front(x, z)), closed);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

// ---------- banco ----------
function bench() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -14, 10, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 7, -14, 1.6, P, 28), { mat: "caucho", tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -12.4, 2.4, P, 28), { mat: "caucho", tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -10, 10, P, 8, 1.6), { mat: "madera", tone: "mid", inner: L(k.sideSeam(PLATE, -4, P, 8), { mat: "madera", tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { mat: "madera", tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { mat: "laton", tone: "lo" }));
  out.push(Dt(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  const label = { x: 120, y: 98, w: 52, d: 15, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { mat: "laton", tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { mat: "laton", tone: "faint" }));
  [[6, 40, 4.5], [6, 30, 7.5], [6, 44, 10.5]].forEach(([a, b, yy]) => out.push(L(k.lineOnTop([label.x + a, label.y + yy], [label.x + b, label.y + yy], 0.8, P), { mat: "laton", tone: "lo", free: true })));
  out.push(Dt([at([label.x + 2.6, label.y + 7.5, 0.8]), at([label.x + label.w - 2.6, label.y + 7.5, 0.8])], { size: 0.4 }));
  out.push(`<path class="iso-halo" d="${k.haloOf(k.insetPlan(PLINTH, 6), 0, 0.1, P)}" style="filter:blur(6px)"/>`);
  out.push(S(k.slabOf(PLINTH, 0, ZB, P, 3, 0.8), { mat: "baquelita", tone: "mid" }));
  out.push(Dt(k.corners(PLINTH, 3.5).map(([x, y]) => at([x, y, ZB])), { size: 0.45 }));
  return out.join("");
}

// ---------- bloque: cara derecha, relieve superior y cara de corte ----------
function rightFace() {
  const zTop = PROFILE[PROFILE.length - 1][1];
  const R = (y, z) => at([X1, y, z]);
  const face = (z0, z1, cls) => `<path class="${cls}" d="${k.pathOf([R(-DY, z0), R(DY, z0), R(DY, z1), R(-DY, z1)], true)}"/>`;
  const out = [];
  out.push(face(ZB, litho(X1), "sb-asth sb-asth-r"), face(litho(X1), moho(X1), "sb-lith"), face(moho(X1), zTop, "sb-crust"));
  out.push(L(k.pathOf([R(-DY, moho(X1)), R(DY, moho(X1))]), { tone: "lo" }));
  out.push(L(k.pathOf([R(-DY, litho(X1)), R(DY, litho(X1))]), { tone: "faint" }));
  out.push(`<path class="sb-shadeface" d="${k.pathOf([R(-DY, ZB), R(DY, ZB), R(DY, zTop), R(-DY, zTop)], true)}"/>`);
  return out.join("");
}

function topSurface() {
  const out = [];
  const quad = (a, b) => k.pathOf([at([a[0], -DY, a[1]]), at([b[0], -DY, b[1]]), at([b[0], DY, b[1]]), at([a[0], DY, a[1]])], true);
  let waterDone = false;
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [a, b] = [PROFILE[i], PROFILE[i + 1]];
    if (!waterDone && a[0] >= COAST) {
      out.push(`<g data-part="floorstripes"></g>`);
      out.push(`<path class="sb-water" d="${k.pathOf([at([X0, -DY, SEA]), at([COAST, -DY, SEA]), at([COAST, DY, SEA]), at([X0, DY, SEA])], true)}"/>`);
      out.push(L(k.pathOf([at([X0, -DY, SEA]), at([COAST, -DY, SEA])]), { tone: "blue" }));
      out.push(L(k.pathOf([at([X0, -DY, PROFILE[0][1]]), at([X0, -DY, SEA])]) + k.pathOf([at([X0, -DY, SEA]), at([X0, DY, SEA])]), { tone: "blue" }));
      waterDone = true;
    }
    const slope = (b[1] - a[1]) / (b[0] - a[0]);
    const cls = slope > 0.35 ? `iso-shade" data-shade="1` : slope > 0.05 ? `iso-shade" data-shade="2` : slope < -0.05 ? "iso-top sb-lit" : "iso-top";
    const mat = b[0] <= COAST ? "m-basalto" : Math.min(a[1], b[1]) >= 155 ? "m-nieve" : "m-tierra";
    out.push(`<path class="${mat} ${cls}" d="${quad(a, b)}"/>`);
  }
  // pliegues del relieve (líneas de cresta y valle a lo largo del bloque)
  out.push(L(PROFILE.slice(1, -1).map(([x, z]) => k.segment([x, -DY, z], [x, DY, z], P)).join(""), { tone: "faint" }));
  // borde trasero y borde izquierdo (siluetas)
  out.push(L(k.pathOf(PROFILE.map(([x, z]) => at([x, -DY, z]))), { tone: "mid" }));
  out.push(L(k.segment([X0, -DY, PROFILE[0][1]], [X0, DY, PROFILE[0][1]], P), { tone: "mid" }));
  return out.join("");
}

function volcano() {
  const F = G.frameOf([VOLC.x, VOLC.y, VOLC.z - 2], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  const out = [];
  out.push(S(G.solidOf([[0, VOLC.r], [4, VOLC.r * 0.64, 1], [9, VOLC.r * 0.36, 1], [VOLC.h + 1, 2.8]], F, P), { mat: "volcan", tone: "mid" }));
  out.push(L(G.circleOf(F, VOLC.h + 1, 2.8, P, 24), { mat: "volcan", tone: "lo" }));
  out.push(L(G.circleOf(F, VOLC.h + 1, 1.5, P, 20), { mat: "volcan", tone: "faint" }));
  // estación GPS en la costa: pilar y antena (de ahí sale la velocidad medida)
  const gx = 26, gy = 6, gz = 132;
  out.push(S(k.cylinder(gx, gy, 2.6, gz - 1, 2, P, 20), { mat: "acero", tone: "lo" }));
  out.push(S(k.cylinder(gx, gy, 1.2, gz + 1, 7, P, 16), { mat: "cromo", tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(gx, gy, 3.6, gz + 8, 1.2, P, 28), { tone: "hi", lit: true }));
  out.push(Dt([at([gx, gy, gz + 9.2])], { size: 0.6, tone: "hi" }));
  return out.join("");
}

function section() {
  const face = [[X0, ZB], [X1, ZB], ...[...PROFILE].reverse().filter(([x]) => x >= COAST), [X0, SEA]];
  const clip = `<clipPath id="sb-face"><path d="${poly(face)}"/></clipPath>`;
  const grad = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sb-asth-1)"/><stop offset="1" style="stop-color:var(--sb-asth-2)"/></linearGradient>`;
  const out = [`<defs>${grad("sb-asth-g")}</defs>`, clip, `<g clip-path="url(#sb-face)">`];
  out.push(`<path class="sb-asth" d="${poly(face)}"/>`);
  const topFrom = (x0) => PROFILE.filter(([x]) => x > x0);
  const slabFrom = (xa) => SLAB_TOP.filter(([x]) => x <= xa).reverse().filter(([x]) => x >= TRENCH_X);
  // litosfera continental (manto) y corteza continental, apoyadas sobre la placa que baja
  const lith = [[TRENCH_X, zOn(SLAB_TOP, TRENCH_X)], ...topFrom(TRENCH_X), [X1, litho()], [X_LITHO, litho()], ...slabFrom(X_LITHO)];
  out.push(`<path class="sb-lith" d="${poly(lith)}"/>`);
  const mohoPts = [];
  for (let x = X1; x >= X_MOHO; x -= 4) mohoPts.push([x, moho(x)]);
  mohoPts.push([X_MOHO, moho(X_MOHO)]);
  const crust = [[TRENCH_X, zOn(SLAB_TOP, TRENCH_X)], ...topFrom(TRENCH_X), ...mohoPts, ...slabFrom(X_MOHO)];
  out.push(`<path class="sb-crust" d="${poly(crust)}"/>`);
  // placa de Nazca: manto litosférico + corteza oceánica
  out.push(`<path class="sb-slab" d="${poly([...SLAB_TOP, ...[...SLAB_BOT].reverse()])}"/>`);
  out.push(`<path class="sb-ocrust" d="${poly([...SLAB_TOP, ...[...OCRUST_BOT].reverse()])}"/>`);
  out.push(`<clipPath id="sb-slabclip"><path d="${poly([...SLAB_TOP, ...[...SLAB_BOT].reverse()])}"/></clipPath><g clip-path="url(#sb-slabclip)" data-part="stripes"></g>`);
  // agua del océano Pacífico en el corte
  const sea = [[X0, SEA], [COAST, SEA], ...PROFILE.filter(([x]) => x < COAST).reverse()];
  out.push(`<path class="sb-water" d="${poly(sea)}"/>`);
  // magma: gotas que suben desde la placa (≈100 km) hasta la cámara bajo el volcán
  out.push(`<g data-part="melt"></g>`);
  const ch = [];
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; ch.push([VOLC.x - 1 + 11 * Math.cos(a), 129 + 5 * Math.sin(a)]); }
  out.push(`<path class="sb-magma" d="${poly(ch)}"/>`);
  out.push(`<path class="sb-magma" d="${poly([[VOLC.x - 1.6, 133], [VOLC.x + 1.6, 133], [VOLC.x + 1.2, 156.5], [VOLC.x - 1.2, 156.5]])}"/>`);
  // focos sísmicos (zona de Wadati-Benioff) a lo largo de la placa que baja
  const foci = [];
  const sAt = (s) => { for (let i = 0; i < SLAB_S.length - 1; i++) if (s <= SLAB_S[i + 1]) { const t = (s - SLAB_S[i]) / (SLAB_S[i + 1] - SLAB_S[i]); return [SLAB_TOP[i][0] + (SLAB_TOP[i + 1][0] - SLAB_TOP[i][0]) * t, SLAB_TOP[i][1] + (SLAB_TOP[i + 1][1] - SLAB_TOP[i][1]) * t]; } return SLAB_TOP[SLAB_TOP.length - 1]; };
  const sTrench = SLAB_S[SLAB_TOP.findIndex(([x]) => x >= TRENCH_X)];
  [[6, 2.5], [14, 4], [22, 2], [33, 5], [41, 3], [52, 6], [63, 2.5], [74, 4.5], [86, 3], [98, 5.5], [112, 3], [126, 4], [140, 6]].forEach(([ds, depth], i) => {
    const s = sTrench + ds;
    const [x, z] = sAt(s);
    const [x2, z2] = sAt(s + 1);
    const n = Math.hypot(x2 - x, z2 - z) || 1;
    const p = [x + ((z2 - z) / n) * depth, z - ((x2 - x) / n) * depth];
    if (p[1] > ZB + 2) foci.push([front(p[0], p[1]), i]);
  });
  out.push(`<g class="sb-foci">${foci.map(([[cx, cy], i]) => `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="1.3" style="--sb-at:${((i * 0.731) % 1 * 4.2).toFixed(2)}s"/>`).join("")}</g>`);
  // líneas del corte
  out.push(L(poly(SLAB_TOP, false), { tone: "hi" }));
  out.push(L(poly(OCRUST_BOT, false), { tone: "lo" }));
  out.push(L(poly(SLAB_BOT, false), { tone: "mid" }));
  out.push(L(poly([...mohoPts].reverse(), false), { tone: "lo" }));
  out.push(L(poly([[X_LITHO, litho()], [X1, litho()]], false), { tone: "faint", dashed: true }));
  out.push(L(poly([[X0, SEA], [COAST, SEA]], false), { tone: "blue" }));
  out.push(`</g>`);
  // contorno de la cara de corte y aristas del bloque
  out.push(L(poly(PROFILE, false), { tone: "hi" }));
  out.push(L(k.pathOf([front(X0, ZB), front(X1, ZB)]), { tone: "mid" }));
  out.push(L(k.pathOf([front(X0, ZB), front(X0, SEA)]), { tone: "mid" }));
  out.push(L(k.pathOf([front(X1, ZB), front(X1, PROFILE[PROFILE.length - 1][1])]), { tone: "mid" }));
  out.push(L(k.pathOf([at([X1, -DY, ZB]), at([X1, DY, ZB])]), { tone: "mid" }));
  out.push(L(k.pathOf([at([X1, -DY, ZB]), at([X1, -DY, PROFILE[PROFILE.length - 1][1]])]), { tone: "mid" }));
  return out.join("");
}

// ---------- mecanismo: volante, tornillo sinfín, tuerca con índice y regla ----------
function mechanism() {
  const out = [];
  const FX = G.frameOf([0, SCREW.y, SCREW.z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  // riel guía
  out.push(S(k.slabOf({ x: SCREW.x0 + 4, y: SCREW.y - 4, w: SCREW.x1 - SCREW.x0 - 8, d: 8, r: 1 }, 0, 2.4, P, 3, 0.4), { mat: "acero", tone: "mid" }));
  // apoyos con rodamiento
  for (const x of [SCREW.x0 - 6, SCREW.x1]) {
    out.push(S(k.slabOf({ x, y: SCREW.y - 8, w: 6, d: 16, r: 1.2 }, 0, SCREW.z + 8, P, 3, 0.5), { mat: "acero", tone: "mid" }));
    out.push(L(k.sideRing([x + 6, SCREW.y, SCREW.z], 3.6, "x", P, 24), { mat: "acero", tone: "lo" }));
    out.push(Dt([at([x + 3, SCREW.y - 5, SCREW.z + 8]), at([x + 3, SCREW.y + 5, SCREW.z + 8])], { size: 0.4 }));
  }
  // tornillo con rosca helicoidal
  out.push(S(G.disc(SCREW.x0, SCREW.x1, SCREW.r, FX, P), { mat: "cromo", tone: "hi" }));
  const threads = [];
  for (let x = SCREW.x0 + 3; x < SCREW.x1 - 2; x += 2.5) threads.push(k.segment([x, SCREW.y + SCREW.r * 0.2, SCREW.z + SCREW.r * 0.98], [x + 1.2, SCREW.y + SCREW.r * 0.98, SCREW.z + SCREW.r * 0.2], P));
  out.push(L(threads.join(""), { mat: "cromo", tone: "lo" }));
  // eje y volante
  out.push(S(G.disc(WHEEL.x1, SCREW.x0 - 6, 2, FX, P), { mat: "cromo", tone: "mid" }));
  out.push(S(G.disc(WHEEL.x0, WHEEL.x1, WHEEL.r, FX, P), { mat: "laton", tone: "mid", inner: L(G.arcOf(FX, WHEEL.x0 + 1.2, WHEEL.r, P) + G.arcOf(FX, WHEEL.x1 - 1.2, WHEEL.r, P), { mat: "laton", tone: "faint" }) }));
  out.push(L(G.circleOf(FX, WHEEL.x1, WHEEL.r - 1.5, P, 48), { mat: "laton", tone: "lo" }));
  out.push(`<g data-part="wheel" class="m-laton"></g>`);
  out.push(S(G.disc(WHEEL.x1, WHEEL.x1 + 1.6, 3.4, FX, P), { mat: "cromo", tone: "hi" }));
  // regla de desplazamiento: una marca cada 5 km, mayor cada 10 km (desde la posición inicial)
  out.push(S(k.slabOf(RULER, 0, 0.6, P, 3), { mat: "laton", tone: "lo", crease: "none" }));
  const minor = [];
  const major = [];
  for (let km = 0; km <= 110; km += 5) {
    const x = CARR0 + km;
    (km % 10 === 0 ? major : minor).push(k.lineOnTop([x, RULER.y + 0.01], [x, RULER.y + (km % 10 === 0 ? 3.8 : 2.2)], 0.6, P));
  }
  out.push(L(minor.join(""), { mat: "laton", tone: "lo" }), L(major.join(""), { mat: "laton", tone: "mid" }));
  out.push(L(k.lineOnTop([CARR0, RULER.y + 0.01], [CARR0, RULER.y + RULER.d - 0.01], 0.6, P), { mat: "laton", tone: "hi" }));
  return out.join("");
}

function carriage() {
  const out = [];
  const x = CARR0;
  out.push(`<path class="iso-halo" d="${k.haloOf({ x: x - 7, y: SCREW.y - 9, w: 14, d: 18, r: 2 }, 2.4, 0.1, P)}" style="filter:blur(3px)"/>`);
  out.push(S(k.slabOf({ x: x - 6, y: SCREW.y - 8, w: 12, d: 16, r: 1.6 }, 2.4, SCREW.z + 6 - 2.4, P, 3, 0.5), { mat: "acero", tone: "hi", crease: "lo" }));
  out.push(L(k.sideSeam({ x: x - 6, y: SCREW.y - 8, w: 12, d: 16, r: 1.6 }, SCREW.z - 2, P, 3), { mat: "acero", tone: "faint" }));
  out.push(Dt([at([x - 3, SCREW.y - 5, SCREW.z + 6]), at([x + 3, SCREW.y - 5, SCREW.z + 6]), at([x - 3, SCREW.y + 5, SCREW.z + 6]), at([x + 3, SCREW.y + 5, SCREW.z + 6])], { size: 0.4 }));
  // índice que apunta a la regla
  const arm = { x: x - 1.5, y: SCREW.y + 8, w: 3, d: RULER.y + 4 - SCREW.y - 8, r: 0.8 };
  out.push(S(k.slabOf(arm, 3, 1.4, P, 2), { tone: "hi", lit: true }));
  out.push(L(k.lineOnTop([x, arm.y + 1], [x, arm.y + arm.d - 0.2], 4.4, P), { tone: "lit" }));
  // mástil y dedo empujador: apoyado en la cara de corte, sobre la banda marcada de la placa
  const zf = 112;
  out.push(S(k.cylinder(x, SCREW.y, 1.7, SCREW.z + 6, zf - SCREW.z - 6, P, 16), { mat: "cromo", tone: "mid", crease: "none" }));
  out.push(S(k.slabOf({ x: x - 1.6, y: DY + 2, w: 3.2, d: SCREW.y - DY - 0.4, r: 0.8 }, zf - 2, 4, P, 2, 0.3), { mat: "acero", tone: "mid" }));
  out.push(S(k.slabOf({ x: x - 2.6, y: DY, w: 5.2, d: 2.2, r: 0.6 }, zf - 6, 10, P, 2, 0.3), { tone: "hi", lit: true }));
  out.push(Dt([at([x, SCREW.y, zf + 2])], { size: 0.5, tone: "hi" }));
  return out.join("");
}

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "Maqueta de laboratorio en corte: la placa oceánica de Nazca, con su corteza delgada, se hunde bajo la placa Sudamericana frente a Colombia. Se ven el océano, la fosa, la cuña de la costa, la cordillera con un volcán, la cámara de magma, gotas de magma que suben desde la placa y focos sísmicos a lo largo de la placa que baja. Al frente, un volante y un tornillo mueven una tuerca sobre una regla que mide el desplazamiento acumulado de la placa.",
  body: [bench(), rightFace(), topSurface(), volcano(), section(), mechanism(), `<g data-part="carriage">${carriage()}</g>`],
});

const CONTROLS = `
<div class="sb-panel">
  <label class="sb-slider" for="sb-y"><span>Años simulados <b data-sb="yval">0</b></span>
    <input id="sb-y" type="range" min="0" max="${M.YEARS_MAX}" step="10000" value="0">
  </label>
  <button type="button" class="sb-btn" data-sb="play" aria-pressed="true">Pausar</button>
  <dl class="sb-read">
    <div><dt>Años simulados</dt><dd data-sb="years">0</dd></div>
    <div><dt>Velocidad (aprox.)</dt><dd>${String(M.RATE_CM_YR).replace(".", ",")} cm/año</dd></div>
    <div><dt>Desplazamiento acumulado</dt><dd data-sb="disp">0 km</dd></div>
    <div><dt>En una vida (80 años)</dt><dd data-sb="life">4,4 m</dd></div>
  </dl>
  <p class="sb-help">Arrastra a la izquierda o a la derecha sobre la maqueta, usa el deslizador o las flechas del teclado para avanzar o retroceder el tiempo.</p>
</div>`;

const EXTRA_CSS = `
.iso-page{width:min(1060px,100% - 16px)!important;margin:10px auto 18px!important}
.iso-figure{margin:0!important}
.iso-plate{padding:46px 16px 44px}
.iso-stage{outline:none;border-radius:6px;touch-action:pan-y;cursor:ew-resize}
.iso-stage:focus-visible{box-shadow:0 0 0 2px var(--anatomy-blue)}
.iso-line[data-tone="blue"]{stroke:var(--anatomy-blue)}
.iso{--sb-crust:hsl(36 46% 36%);--sb-lith:hsl(24 38% 25%);--sb-asth:hsl(18 78% 34%);--sb-asth-1:hsl(24 86% 44%);--sb-asth-2:hsl(4 72% 17%);--sb-slab:hsl(212 16% 27%);--sb-ocrust:hsl(222 12% 45%);--sb-magma:#ff6a2b;--sb-water:#2b90ea;--sb-water-o:.42;--sb-stripe:#07111c}
.iso[data-theme="light"]{--sb-crust:hsl(38 56% 70%);--sb-lith:hsl(26 46% 58%);--sb-asth:hsl(20 80% 56%);--sb-asth-1:hsl(28 92% 66%);--sb-asth-2:hsl(8 70% 40%);--sb-slab:hsl(214 14% 47%);--sb-ocrust:hsl(222 10% 72%);--sb-magma:#e4441a;--sb-water:#2f86de;--sb-water-o:.34;--sb-stripe:hsl(222 14% 26%)}
.sb-asth{fill:url(#sb-asth-g)}
.sb-crust{fill:var(--sb-crust)}.sb-lith{fill:var(--sb-lith)}.sb-slab{fill:var(--sb-slab)}.sb-ocrust{fill:var(--sb-ocrust)}
.sb-shadeface{fill:#000;opacity:.18}
.iso[data-theme="light"] .sb-shadeface{opacity:.06}
.iso[data-theme="light"] .sb-foci circle{stroke:#5a2a00;stroke-width:.6}
.sb-water{fill:var(--sb-water);opacity:var(--sb-water-o)}
.sb-magma{fill:var(--sb-magma)}
.sb-stripe{fill:var(--sb-stripe);opacity:.55}
.sb-mark{fill:var(--anatomy-lit)}
.sb-melt circle{fill:var(--sb-magma)}
.sb-floor{stroke:var(--anatomy-lo);stroke-width:.6;fill:none}
.sb-floor[data-mark]{stroke:var(--anatomy-lit);stroke-width:1}
.sb-lit{fill:var(--anatomy-top);filter:brightness(1.12)}
.sb-foci circle{fill:var(--anatomy-gold);stroke:var(--sb-magma);stroke-width:.5;opacity:.8;animation:sb-quake 4.2s ease-out infinite;animation-delay:var(--sb-at)}
@keyframes sb-quake{0%{opacity:1;r:2.2}25%{opacity:.8;r:1.5}100%{opacity:.8;r:1.5}}
@media (prefers-reduced-motion:reduce){.sb-foci circle{animation:none;opacity:.8}}
.sb-panel{display:grid;grid-template-columns:1fr auto;gap:10px 16px;align-items:center;margin:12px 0 4px;color:var(--anatomy-text);font-size:14px}
.sb-slider{display:grid;gap:4px}
.sb-slider b{color:var(--anatomy-strong);font-variant-numeric:tabular-nums}
.sb-slider input{width:100%;accent-color:var(--sb-magma);min-height:28px}
.sb-btn{font:inherit;color:var(--anatomy-strong);background:var(--anatomy-card);border:1px solid var(--anatomy-mid);border-radius:8px;padding:8px 14px;cursor:pointer;min-height:40px;min-width:96px}
.sb-btn:hover{border-color:var(--anatomy-hi)}
.sb-btn:focus-visible{outline:2px solid var(--anatomy-blue);outline-offset:2px}
.sb-read{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0}
.sb-read div{background:var(--anatomy-card);box-shadow:0 0 0 1px var(--anatomy-lo);padding:8px 10px;border-radius:6px;min-width:0}
.sb-read dt{font-size:11.5px;color:var(--anatomy-muted)}
.sb-read dd{margin:2px 0 0;font:600 19px/1.2 var(--anatomy-mono);color:var(--anatomy-strong);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.sb-read div:nth-child(3) dd{color:var(--sb-magma)}
.sb-help{grid-column:1/-1;margin:0;font-size:12.5px;color:var(--anatomy-muted)}
@media (max-width:620px){.sb-read{grid-template-columns:repeat(2,minmax(0,1fr))}.sb-panel{grid-template-columns:1fr}.sb-read dd{font-size:16px}}
`;

const live = `
${MODEL_SRC}
const P = ${JSON.stringify(P)};
const SB = ${JSON.stringify({ X0, DY, SLAB_TOP, SLAB_S, TRENCH_X, FLOOR_Z: PROFILE[0][1], FLOOR_END: -60, CARR0, WHEEL, SCREW, MELT: [[80, 27], [86, 70], [92, 110], [96, 125]], PLAY_S: 14, HOLD: 2.5 })};
const stage = document.querySelector(".iso-stage");
const fig = stage.querySelector("svg");
const part = (n) => fig.querySelector('[data-part="' + n + '"]');
const elStripes = part("stripes"), elFloor = part("floorstripes"), elMelt = part("melt"), elCarr = part("carriage"), elWheel = part("wheel");
const corner = document.querySelector("[data-readout]");
const q = (n) => document.querySelector('[data-sb="' + n + '"]');
const slider = document.getElementById("sb-y");
const btn = q("play");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const nf = new Intl.NumberFormat("es-CO");
const fmt = (v, n) => v.toLocaleString("es-CO", { minimumFractionDigits: n, maximumFractionDigits: n });
// bandas magnéticas de la placa (anchos irregulares, como las inversiones del campo; esquema)
const BANDS = ${JSON.stringify(BANDS)};
const MARK = ${MARK}; // banda marcada: la empuja el dedo del carro
const sbFront = (x, z) => iso([x, SB.DY, z], P);
function sbAt(s) {
  const T = SB.SLAB_TOP, S = SB.SLAB_S;
  if (s <= 0) return [T[0][0] + s, T[0][1], T[1][0] - T[0][0], T[1][1] - T[0][1]];
  for (let i = 0; i < S.length - 1; i++) if (s <= S[i + 1]) { const t = (s - S[i]) / (S[i + 1] - S[i]); return [T[i][0] + (T[i + 1][0] - T[i][0]) * t, T[i][1] + (T[i + 1][1] - T[i][1]) * t, T[i + 1][0] - T[i][0], T[i + 1][1] - T[i][1]]; }
  const n = T.length - 1; return [T[n][0], T[n][1], T[n][0] - T[n - 1][0], T[n][1] - T[n - 1][1]];
}
function sbBand(s0, s1, cls) {
  const pts = [];
  const N = Math.max(2, Math.ceil((s1 - s0) / 2));
  for (let j = 0; j <= N; j++) { const [x, z] = sbAt(s0 + ((s1 - s0) * j) / N); pts.push([x, z + 1]); }
  const low = pts.map(([x, z], j) => { const [, , tx, tz] = sbAt(s0 + ((s1 - s0) * j) / N); const n = Math.hypot(tx, tz) || 1; return [x + (tz / n) * 20, z - 1 - (tx / n) * 20]; }).reverse();
  return '<path class="' + cls + '" d="' + pathOf([...pts, ...low].map(([x, z]) => sbFront(x, z)), true) + '"/>';
}
let sbYears = 0, sbPlaying = !still.matches, sbHold = 0, sbFrame = 0, sbLast = 0, sbVisible = false, sbClock = 0;
function sbDraw() {
  const km = displacementKm(sbYears);
  const stripes = [], floor = [];
  for (const [a, b] of BANDS) {
    const s0 = a + km * KM_PER_UNIT, s1 = b + km * KM_PER_UNIT;
    const total = SB.SLAB_S[SB.SLAB_S.length - 1];
    if (s1 < 0 || s0 > total) continue;
    const mark = a === BANDS[MARK][0];
    stripes.push(sbBand(Math.max(0, s0), Math.min(total, s1), mark ? "sb-mark" : "sb-stripe"));
    for (const s of [s0, s1]) { const x = SB.X0 + s; if (s >= 0 && x <= SB.FLOOR_END) floor.push('<path class="sb-floor"' + (mark ? " data-mark" : "") + ' d="' + segment([x, -SB.DY, SB.FLOOR_Z], [x, SB.DY, SB.FLOOR_Z], P) + '"/>'); }
  }
  elStripes.innerHTML = stripes.join("");
  elFloor.innerHTML = floor.join("");
  elCarr.setAttribute("transform", translateAlong(P, [Math.min(km, 125), 0, 0]));
  // volante: 1 vuelta = 5 km de avance (paso esquemático del tornillo)
  const turn = (km / 5) * Math.PI * 2;
  const spokes = [];
  const cx = SB.WHEEL.x1 + 0.02;
  for (let i = 0; i < 4; i++) { const a = turn + (i * Math.PI) / 2; spokes.push(segment([cx, SB.SCREW.y + 3.4 * Math.cos(a), SB.SCREW.z + 3.4 * Math.sin(a)], [cx, SB.SCREW.y + (SB.WHEEL.r - 1.5) * Math.cos(a), SB.SCREW.z + (SB.WHEEL.r - 1.5) * Math.sin(a)], P)); }
  const rim = [];
  for (let i = 0; i < 24; i++) { const a = turn + (i * Math.PI) / 12; const f = depthOf([0, Math.cos(a), Math.sin(a)], P); if (f < 0.12) continue; rim.push(segment([SB.WHEEL.x0 + 0.5, SB.SCREW.y + SB.WHEEL.r * Math.cos(a), SB.SCREW.z + SB.WHEEL.r * Math.sin(a)], [SB.WHEEL.x1 - 0.5, SB.SCREW.y + SB.WHEEL.r * Math.cos(a), SB.SCREW.z + SB.WHEEL.r * Math.sin(a)], P)); }
  elWheel.innerHTML = '<path class="iso-line" data-tone="hi" d="' + spokes.join("") + '"/><path class="iso-line" data-tone="lo" d="' + rim.join("") + '"/>';
  const hu = humanUnits(km);
  const life = humanUnits(displacementKm(80));
  q("yval").textContent = nf.format(sbYears);
  q("years").textContent = nf.format(sbYears);
  q("disp").textContent = fmt(hu.value, hu.unit === "km" ? 1 : 0) + " " + hu.unit;
  q("life").textContent = fmt(life.value, 1) + " " + life.unit;
  corner.textContent = nf.format(sbYears) + " años · " + fmt(hu.value, hu.unit === "km" ? 1 : 0) + " " + hu.unit;
  slider.value = String(sbYears);
  stage.setAttribute("aria-valuenow", String(sbYears));
  stage.setAttribute("aria-valuetext", nf.format(sbYears) + " años; la placa avanzó " + fmt(hu.value, 1) + " " + hu.unit);
}
function sbMelt(t) {
  const out = [];
  const path = SB.MELT;
  for (let i = 0; i < 6; i++) {
    const u = (t * 0.08 + i / 6) % 1;
    const f = u * (path.length - 1), j = Math.min(path.length - 2, Math.floor(f)), r = f - j;
    const x = path[j][0] + (path[j + 1][0] - path[j][0]) * r + Math.sin(t * 1.3 + i) * 1.5;
    const z = path[j][1] + (path[j + 1][1] - path[j][1]) * r;
    const [sx, sy] = sbFront(x, z);
    const a = Math.min(1, u * 6, (1 - u) * 6);
    out.push('<circle cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="' + (1 + 0.8 * Math.sin(i)).toFixed(2) + '" opacity="' + a.toFixed(2) + '"/>');
  }
  elMelt.innerHTML = '<g class="sb-melt">' + out.join("") + '</g>';
}
function sbTick(now) {
  const dt = sbLast ? Math.min((now - sbLast) / 1000, 1 / 20) : 1 / 60;
  sbLast = now; sbClock += dt;
  if (sbPlaying) {
    if (sbYears < YEARS_MAX) sbYears = Math.min(YEARS_MAX, Math.round((sbYears + (YEARS_MAX / SB.PLAY_S) * dt) / 1000) * 1000);
    else { sbHold += dt; if (sbHold > SB.HOLD) { sbYears = 0; sbHold = 0; } }
    sbDraw();
  }
  sbMelt(sbClock);
  sbFrame = sbVisible && !still.matches ? requestAnimationFrame(sbTick) : 0;
}
const sbRun = () => { if (!sbFrame && sbVisible && !still.matches) { sbLast = 0; sbFrame = requestAnimationFrame(sbTick); } };
function sbSet(y, keepPlaying = false) {
  sbYears = Math.max(0, Math.min(YEARS_MAX, Math.round(y / 10000) * 10000));
  if (!keepPlaying) { sbPlaying = false; btn.textContent = "Reproducir"; btn.setAttribute("aria-pressed", "false"); }
  sbDraw();
}
slider.addEventListener("input", () => sbSet(Number(slider.value)));
btn.addEventListener("click", () => {
  sbPlaying = !sbPlaying;
  if (sbPlaying && sbYears >= YEARS_MAX) sbYears = 0;
  btn.textContent = sbPlaying ? "Pausar" : "Reproducir";
  btn.setAttribute("aria-pressed", String(sbPlaying));
  sbRun();
});
stage.addEventListener("keydown", (e) => {
  let to = null;
  if (e.key === "ArrowRight" || e.key === "ArrowUp") to = sbYears + 100000;
  if (e.key === "ArrowLeft" || e.key === "ArrowDown") to = sbYears - 100000;
  if (e.key === "Home") to = 0;
  if (e.key === "End") to = YEARS_MAX;
  if (to === null) return;
  e.preventDefault(); sbSet(to);
});
let sbDrag = null;
stage.addEventListener("pointerdown", (e) => { sbDrag = { x: e.clientX, y0: sbYears, id: e.pointerId }; });
stage.addEventListener("pointermove", (e) => {
  if (!sbDrag || e.pointerId !== sbDrag.id) return;
  const dx = e.clientX - sbDrag.x;
  if (Math.abs(dx) < 6 && !sbDrag.moved) return;
  if (!sbDrag.moved) { sbDrag.moved = true; try { stage.setPointerCapture(e.pointerId); } catch (_) {} }
  sbSet(sbDrag.y0 + (dx / fig.getBoundingClientRect().width) * 1.5 * YEARS_MAX);
});
const sbEnd = () => { sbDrag = null; };
window.addEventListener("pointerup", sbEnd);
window.addEventListener("pointercancel", sbEnd);
new IntersectionObserver((entries) => { sbVisible = entries[entries.length - 1].isIntersecting; if (sbVisible) sbRun(); }, { rootMargin: "80px 0px" }).observe(stage);
if (still.matches) { sbPlaying = false; sbYears = 1000000; btn.textContent = "Reproducir"; btn.setAttribute("aria-pressed", "false"); }

if (window.parent !== window) {
  const postHeight = () => window.parent.postMessage({ tipo: "figura-alto", nombre: "subduccion", alto: Math.ceil(document.documentElement.scrollHeight) }, "*");
  new ResizeObserver(postHeight).observe(document.body);
  postHeight();
}
window.__sb = { set: (y) => sbSet(y), state: () => ({ years: sbYears, km: displacementKm(sbYears) }) };
sbDraw(); sbMelt(0);
`;

const body = k
  .plateHtml({
    fig: "Fig 2",
    title: "Subducción frente a Colombia",
    hint: "Arrastra ← → para mover el tiempo",
    readout: "0 años · 0 km",
    keys: [
      { mark: "lit", label: "Dedo empujador e índice: avanzan con la banda marcada de la placa" },
      { mark: "raised", label: "Regla: una marca cada 5 km de avance" },
      { mark: "red", label: "Magma (rojo) y focos sísmicos (destellos dorados)" },
      { mark: "blue", label: "Océano Pacífico" },
    ],
    caption:
      "Esquema, no a escala: espesores, ángulos y relieve están exagerados. El volante gira el tornillo y el carro empuja con su dedo la banda marcada de la placa oceánica de Nazca (corteza oceánica en gris claro), que se hunde bajo la placa Sudamericana en la fosa del Pacífico; entre la fosa y la costa queda la cuña de material raspado de la placa; a unos 100 km de profundidad libera agua que funde el manto de encima, y ese magma sube hasta la cámara bajo el volcán. Los destellos son focos sísmicos a lo largo de la placa que baja (zona de Wadati-Benioff), dibujados como esquema. La única cifra del modelo es desplazamiento = velocidad × tiempo, con una velocidad de convergencia aproximada de 5,5 cm/año (las mediciones GPS dan unos 5–6 cm/año frente a Colombia; p. ej., Trenkamp et al., 2002).",
    body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Maqueta de subducción: las flechas avanzan o retroceden el tiempo de 100 000 en 100 000 años" aria-valuemin="0" aria-valuemax="${M.YEARS_MAX}" aria-valuenow="0">${svg}</div>`,
  })
  .replace("<figcaption", `${CONTROLS}<figcaption`);

let html = k.pageHtml({ title: "Subducción frente a Colombia · Cartago Viva 360", theme, body, script: kitScript() + live, width: 1060 });
html = html.replace('<html lang="en">', '<html lang="es"><!-- Figura generada con el kit isométrico de la habilidad «anatomy» (Copyright (c) 2026 Ryan, licencia MIT; el código del kit va incrustado en este archivo). -->').replace("</style>", `${EXTRA_CSS}${MAT.materialCss()}</style>`);
const outDir = join(ROOT, "figuras");
mkdirSync(outDir, { recursive: true });
const name = theme === "light" ? "subduccion-claro.html" : "subduccion.html";
writeFileSync(join(outDir, name), html);
console.log("escrito", join(outDir, name), (html.length / 1024).toFixed(0) + " KB", "X_MOHO", X_MOHO.toFixed(1), "X_LITHO", X_LITHO.toFixed(1));
