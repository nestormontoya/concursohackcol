// Modelo del sismógrafo de tambor (figura «sismografo.html»).
// Supuesto: corteza homogénea con velocidades medias constantes, las mismas de js/geo.js
// (Geo.VP = 6,0 km/s y Geo.VS = 3,5 km/s). Dominio: distancias epicentrales de 10 a 300 km,
// trayectoria recta por la corteza (sin capas, sin curvatura terrestre, foco somero).
// Solo los TIEMPOS DE LLEGADA son resultado del modelo; la forma y la amplitud de las ondas
// dibujadas son esquemáticas (para que se distingan la llegada P y la llegada S).

export const VP = 6.0; // km/s, onda P (primaria, compresional)
export const VS = 3.5; // km/s, onda S (secundaria, de cizalla)
export const D_MIN = 10; // km
export const D_MAX = 300; // km
export const PAPER = 1.4; // unidades de dibujo por segundo simulado (velocidad del papel)
export const WINDOW = 100; // s de registro que caben entre la plumilla y el tambor

// t = d / v  (s = km / (km/s))
export function arrivals(d) {
  const tP = d / VP;
  const tS = d / VS;
  return { d, tP, tS, sp: tS - tP };
}

// Inversa usada en clase: d = (S − P) / (1/VS − 1/VP) ≈ 8,4 · (S − P)
export const distanceFromSP = (sp) => sp / (1 / VS - 1 / VP);

// Fin del registro de cada ciclo: 30 s después de la S, sin pasar la ventana del papel.
export const recordEnd = (d) => Math.min(arrivals(d).tS + 30, WINDOW);

// Señal ESQUEMÁTICA (desplazamiento relativo masa–marco, en unidades de dibujo).
const env = (x, rise, fall) => (x <= 0 ? 0 : (1 - Math.exp(-x / rise)) * Math.exp(-x / fall));
export function trace(t, d) {
  const { tP, tS } = arrivals(d);
  const scale = Math.sqrt(80 / (d + 80)); // atenuación esquemática con la distancia
  const noise = 0.22 * Math.sin(2 * Math.PI * t / 4.3) + 0.12 * Math.sin(2 * Math.PI * t / 2.1 + 1.3);
  const p = 5 * scale * env(t - tP, 0.25, 7) * Math.sin(2 * Math.PI * (t - tP) / 1.6);
  const s = 12 * scale * env(t - tS, 0.6, 11) * Math.sin(2 * Math.PI * (t - tS) / 3.1 + 0.4);
  return Math.max(-14, Math.min(14, noise + p + s));
}
