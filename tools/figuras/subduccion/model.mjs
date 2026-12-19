// Modelo de la maqueta de subducción (figura «subduccion.html»).
// Única relación cuantitativa: desplazamiento acumulado = velocidad de convergencia × tiempo.
// Velocidad aproximada de convergencia Nazca–Sudamericana frente a Colombia: unos 5–6 cm/año
// según mediciones GPS (p. ej., Trenkamp et al., 2002). Usamos 5,5 cm/año como valor central.
// La geometría de la maqueta (ángulos, espesores, relieve) es un ESQUEMA, no está a escala.

export const RATE_CM_YR = 5.5; // cm/año (aproximada)
export const YEARS_MAX = 2000000; // 2 millones de años
export const KM_PER_UNIT = 1; // en la maqueta, 1 unidad de dibujo = 1 km horizontal (esquema)

// cm/año × años → km   (1 km = 100 000 cm)
export const displacementKm = (years) => (RATE_CM_YR * years) / 1e5;

export function humanUnits(km) {
  if (km >= 1) return { value: km, unit: "km" };
  const m = km * 1000;
  if (m >= 1) return { value: m, unit: "m" };
  return { value: m * 100, unit: "cm" };
}
