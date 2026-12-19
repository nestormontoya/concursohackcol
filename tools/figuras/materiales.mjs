// Paleta de materiales compartida por las figuras isométricas (sismógrafo, subducción, ciclo del agua).
// Cada material redefine las fichas de tono del kit «anatomy» (relleno, cara superior, las cuatro
// sombras laterales y los cuatro tonos de línea) para su propio grupo, en tema oscuro y en tema claro.
// Así cada pieza conserva el sombreado de cuatro caras del kit, pero con el color de su material.
// Uso en build.mjs:  S(paths, { tone, mat: "acero" })  →  clase «m-acero» en el sólido.

const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const hsl = (h, s, l) => `hsl(${h} ${clamp(s).toFixed(0)}% ${clamp(l).toFixed(1)}%)`;

// h, s: tono y saturación; d: luminosidad base en tema oscuro; c: en tema claro.
// papel: materiales claros que en ambos temas llevan tinta oscura encima.
export const MATERIALES = {
  acero: { h: 208, s: 24, d: 42, c: 72 }, // acero azulado de columnas, brazos y soportes
  cromo: { h: 200, s: 16, d: 58, c: 82 }, // metal pulido (masa, tornillo, varillas)
  laton: { h: 41, s: 74, d: 47, c: 60, tinta: true }, // latón de perillas, tornillos y placas
  madera: { h: 27, s: 46, d: 31, c: 55 }, // banco de madera
  baquelita: { h: 14, s: 26, d: 19, c: 30 }, // patas y caja de reloj (baquelita oscura)
  caucho: { h: 215, s: 14, d: 17, c: 28 }, // ruedas y apoyos de caucho
  papel: { h: 44, s: 62, d: 85, c: 92, papel: true }, // papel crema del registro
  aguamarina: { h: 170, s: 70, d: 44, c: 52 }, // acento de la app (índices, plumilla)
  frio: { h: 198, s: 40, d: 52, c: 76 }, // condensador metálico frío
  hielo: { h: 192, s: 70, d: 80, c: 88, papel: true }, // cubos de hielo
  lampara: { h: 38, s: 62, d: 40, c: 62 }, // pantalla de la lámpara (esmalte cálido)
  basalto: { h: 222, s: 10, d: 36, c: 58 }, // corteza oceánica
  tierra: { h: 96, s: 36, d: 33, c: 54 }, // superficie continental con vegetación
  nieve: { h: 205, s: 30, d: 88, c: 97, papel: true }, // cumbres nevadas
  volcan: { h: 18, s: 30, d: 30, c: 46 }, // cono volcánico de ceniza y lava
};

function tokens({ h, s, papel, tinta }, l, light) {
  // Fichas de relleno: la cara superior es la más clara; shade-0 es la cara más oscura.
  const fill = light || papel
    ? { s0: l - 15, s1: l - 10, s2: l - 6, s3: l - 2, paper: l, face: l + 4, top: l + 8 }
    : { s0: l - 10, s1: l - 5, s2: l, s3: l + 5, paper: l - 3, face: l + 4, top: l + 11 };
  const top = Math.min(fill.top, papel ? 99 : 96);
  // Tonos de línea: claros sobre material oscuro (tema oscuro), oscuros sobre material claro.
  const lines = light || papel || tinta
    ? { hi: hsl(h, s * 0.55, Math.max(10, Math.min(22, l - 45))), mid: hsl(h, s * 0.45, l - 34), lo: hsl(h, s * 0.4, l - 24), faint: hsl(h, s * 0.35, l - 13) }
    : { hi: hsl(h, s * 0.7, Math.max(78, l + 30)), mid: hsl(h, s * 0.6, l + 22), lo: hsl(h, s * 0.55, l + 13), faint: hsl(h, s * 0.5, l + 7) };
  return [
    `--anatomy-paper:${hsl(h, s, fill.paper)}`,
    `--anatomy-face:${hsl(h, s, fill.face)}`,
    `--anatomy-top:${hsl(h, s, top)}`,
    `--anatomy-shade-0:${hsl(h, s, fill.s0)}`,
    `--anatomy-shade-1:${hsl(h, s, fill.s1)}`,
    `--anatomy-shade-2:${hsl(h, s, fill.s2)}`,
    `--anatomy-shade-3:${hsl(h, s, fill.s3)}`,
    `--anatomy-hi:${lines.hi}`,
    `--anatomy-mid:${lines.mid}`,
    `--anatomy-lo:${lines.lo}`,
    `--anatomy-faint:${lines.faint}`,
    `--anatomy-dot:${lines.hi}`,
  ].join(";");
}

// Fondo de la app: azul noche (oscuro) y papel claro (claro), con acentos aguamarina y dorado.
const BASE = `
.iso{
  --anatomy-page:#081929;--anatomy-card:#0b2034;--anatomy-text:#a9bdcf;--anatomy-strong:#eef6fc;--anatomy-muted:#7590a8;
  --anatomy-paper:#0b2034;--anatomy-face:#11293f;--anatomy-top:#163350;
  --anatomy-shade-0:#08182a;--anatomy-shade-1:#0b1e32;--anatomy-shade-2:#0e243a;--anatomy-shade-3:#122a43;
  --anatomy-lit-top:#2a7f76;--anatomy-lit-shade:#1d5f59;
  --anatomy-hi:#d4e5f2;--anatomy-mid:#6283a0;--anatomy-lo:#33536f;--anatomy-faint:#1f3a55;--anatomy-lit:#76eddb;
  --anatomy-halo:#01060c;--anatomy-halo-opacity:.85;--anatomy-dot:#d4e5f2;
  --anatomy-red:#ff6f6f;--anatomy-green:#6be0a0;--anatomy-blue:#7fb2ff;--anatomy-gold:#ffca80;
}
.iso[data-theme="light"]{
  --anatomy-page:#f3eee2;--anatomy-card:#fcf9f1;--anatomy-text:#4b5562;--anatomy-strong:#13202c;--anatomy-muted:#78828d;
  --anatomy-paper:#fcf9f1;--anatomy-face:#ffffff;--anatomy-top:#ffffff;
  --anatomy-shade-0:#ddd6c7;--anatomy-shade-1:#e6e0d3;--anatomy-shade-2:#eee9de;--anatomy-shade-3:#f6f2ea;
  --anatomy-lit-top:#bff3ea;--anatomy-lit-shade:#94e1d4;
  --anatomy-hi:#1c2a37;--anatomy-mid:#7b8794;--anatomy-lo:#b0b3b3;--anatomy-faint:#d5d2c9;--anatomy-lit:#0b8a77;
  --anatomy-halo:#7d725c;--anatomy-halo-opacity:.3;--anatomy-dot:#2c3640;
  --anatomy-red:#d3343a;--anatomy-green:#2a9a60;--anatomy-blue:#2c5fd4;--anatomy-gold:#b9770f;
}
.iso-swatch[data-mark="lit"] path{stroke:var(--anatomy-lit)}
`;

export function materialCss(names = Object.keys(MATERIALES)) {
  const out = [BASE];
  for (const n of names) {
    const m = MATERIALES[n];
    out.push(`.iso .m-${n}{${tokens(m, m.d, false)}}`);
    out.push(`.iso[data-theme="light"] .m-${n}{${tokens(m, m.c, true)}}`);
  }
  // el papel del registro: tintas oscuras y colores de tinta de oficina en ambos temas
  out.push(`.iso .m-papel{--anatomy-blue:#1f55d0;--anatomy-red:#cf2027;--anatomy-lit:#0b8a77}`);
  return out.join("\n");
}

// Envuelve los atajos S/L del kit para aceptar { mat }.
export function conMaterial(k) {
  const cls = (style = {}) => [style.mat ? `m-${style.mat}` : "", style.className || ""].filter(Boolean).join(" ") || undefined;
  return {
    S: (paths, style = {}) => k.solidSvg(paths, { ...style, className: cls(style) }),
    L: (d, style = {}) => k.lineSvg(d, { ...style, className: cls(style) }),
  };
}
