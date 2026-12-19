// Modelo del banco del ciclo del agua (figura «ciclo-agua.html»). DEMOSTRACIÓN CUALITATIVA.
// Cifra verdadera: presión de vapor de saturación del agua con la fórmula de Magnus
//   e_s(T) = 6,112 · exp(17,62·T / (243,12 + T))  hPa,  T en °C  (válida aprox. de −45 a 60 °C).
// La tasa de evaporación de la maqueta se toma proporcional a e_s(T_agua) − e_s(T_frío):
// es una aproximación de tendencia (no incluye viento, humedad del aire ni área real), por eso
// los milímetros recogidos son de la maqueta (esquema), no una predicción de lluvia real.

export const T_MIN = 20; // °C
export const T_MAX = 60; // °C
export const T_COLD = 2; // °C, superficie fría con hielo (supuesto)
export const GAUGE_MM = 14; // capacidad del pluviómetro de la maqueta, mm de lluvia
export const FUNNEL_R = 14; // radio del embudo (unidades de dibujo)
export const TUBE_R = 7; // radio del tubo medidor
export const AMP = (FUNNEL_R / TUBE_R) ** 2; // el tubo amplifica la lectura: 1 mm de lluvia sube (14/7)² = 4 mm en el tubo

export const magnus = (T) => 6.112 * Math.exp((17.62 * T) / (243.12 + T)); // hPa

// mm de lluvia de la maqueta por segundo de animación (esquema): 0,4 mm/s a 40 °C
export const rainRate = (T) => (0.4 * (magnus(T) - magnus(T_COLD))) / (magnus(40) - magnus(T_COLD));
