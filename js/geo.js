/**
 * ============================================================================
 *  MÓDULO: Geo — utilidades geográficas y de física sísmica
 * ============================================================================
 *  RESPONSABILIDAD  Funciones PURAS (sin DOM ni red): distancias, áreas,
 *                   centroides, pertenencia a polígonos y fórmulas sísmicas.
 *                   Es el módulo más fácil de auditar y probar por separado.
 *  DEPENDENCIAS     Ninguna.
 *  CONVENCIONES     Coordenadas siempre en orden GeoJSON [lon, lat].
 *                   Distancias en km; áreas en km²; energía en J.
 *  MODELOS
 *    · Haversine con R = 6371,0088 km (radio medio IUGG).
 *    · Energía radiada: log10(E/J) ≈ 1,5·Mw + 4,8 (Gutenberg–Richter).
 *    · Velocidades sísmicas promedio supuestas: Vp = 6,0 km/s; Vs = 3,5 km/s.
 *  Todos los resultados físicos son APROXIMACIONES EDUCATIVAS.
 * ============================================================================
 */
const Geo = (() => {
  const R = 6371.0088; // radio medio terrestre, km
  const rad = (g) => (g * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;

  /** Distancia de gran círculo (Haversine) en km entre [lon,lat] y [lon,lat]. */
  function distanciaKm(a, b) {
    const dLat = rad(b[1] - a[1]);
    const dLon = rad(b[0] - a[0]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  /** Punto destino desde [lon,lat] con rumbo (grados) y distancia (km). */
  function destino(o, rumbo, dKm) {
    const d = dKm / R, b = rad(rumbo), f1 = rad(o[1]), l1 = rad(o[0]);
    const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(b));
    const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
    return [deg(l2), deg(f2)];
  }

  /** Polígono circular (GeoJSON) de radio rKm alrededor de c=[lon,lat]. */
  function circulo(c, rKm, n = 72) {
    const anillo = [];
    for (let i = 0; i <= n; i++) anillo.push(destino(c, (360 * i) / n, rKm));
    return { type: 'Polygon', coordinates: [anillo] };
  }

  function anillos(geom) {
    if (!geom) return [];
    if (geom.type === 'Polygon') return [geom.coordinates];
    if (geom.type === 'MultiPolygon') return geom.coordinates;
    return [];
  }

  /** Área (aprox., proyección local) de un anillo en km², con signo. */
  function areaAnillo(r) {
    let s = 0;
    const lat0 = rad(r[0][1]);
    for (let i = 0; i < r.length - 1; i++) {
      const x1 = r[i][0] * Math.cos(lat0), y1 = r[i][1];
      const x2 = r[i + 1][0] * Math.cos(lat0), y2 = r[i + 1][1];
      s += x1 * y2 - x2 * y1;
    }
    return (s / 2) * (111.32 * 111.32);
  }

  /** Área total en km² (polígonos exteriores menos huecos). */
  function areaKm2(geom) {
    return anillos(geom).reduce((t, pol) =>
      t + Math.abs(areaAnillo(pol[0])) - pol.slice(1).reduce((h, r) => h + Math.abs(areaAnillo(r)), 0), 0);
  }

  /** Centroide del polígono exterior más grande (para rótulos). */
  function centroide(geom) {
    if (!geom) return null;
    if (geom.type === 'Point') return geom.coordinates;
    let mejor = null, aMax = -1;
    for (const pol of anillos(geom)) {
      const a = Math.abs(areaAnillo(pol[0]));
      if (a > aMax) { aMax = a; mejor = pol[0]; }
    }
    if (!mejor) return null;
    let cx = 0, cy = 0, A = 0;
    for (let i = 0; i < mejor.length - 1; i++) {
      const [x1, y1] = mejor[i], [x2, y2] = mejor[i + 1];
      const f = x1 * y2 - x2 * y1;
      A += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
    }
    if (Math.abs(A) < 1e-12) return mejor[0];
    return [cx / (3 * A), cy / (3 * A)];
  }

  function enAnillo(p, r) {
    let dentro = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) dentro = !dentro;
    }
    return dentro;
  }

  /** ¿El punto [lon,lat] está dentro del polígono/multipolígono? */
  function dentroDe(p, geom) {
    return anillos(geom).some((pol) => enAnillo(p, pol[0]) && !pol.slice(1).some((h) => enAnillo(p, h)));
  }

  function bbox(geom) {
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const pol of anillos(geom)) for (const [x, y] of pol[0]) {
      b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
    }
    return b;
  }

  /**
   * Distancia mínima (km) de un punto p=[lon,lat] a una polilínea.
   * Proyección equirectangular local: error < 0,1 % a escala de ciudad.
   */
  function distanciaALineaKm(p, coords) {
    const kx = 111.32 * Math.cos(rad(p[1])), ky = 110.57;
    let min = Infinity;
    for (let i = 1; i < coords.length; i++) {
      const ax = (coords[i - 1][0] - p[0]) * kx, ay = (coords[i - 1][1] - p[1]) * ky;
      const bx = (coords[i][0] - p[0]) * kx, by = (coords[i][1] - p[1]) * ky;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
      min = Math.min(min, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return min;
  }

  /* ---- Física sísmica (modelos educativos) ---- */
  /** Energía radiada aproximada en J: log10(E) = 1.5 M + 4.8 */
  const energiaJ = (M) => 10 ** (1.5 * M + 4.8);
  const TNT_J = 4.184e9; // 1 tonelada de TNT
  const VP = 6.0, VS = 3.5; // km/s, velocidades corticales promedio supuestas

  function fmtCientifico(x, dig = 2) {
    if (!isFinite(x)) return '—';
    const e = Math.floor(Math.log10(Math.abs(x)));
    const m = x / 10 ** e;
    const sup = String(e).replace(/-/g, '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
    return `${m.toFixed(dig).replace('.', ',')} × 10${sup}`;
  }

  function fmtNum(x, dig = 1) {
    return Number(x).toLocaleString('es-CO', { maximumFractionDigits: dig, minimumFractionDigits: dig });
  }

  return { distanciaKm, distanciaALineaKm, destino, circulo, areaKm2, centroide, dentroDe, bbox, energiaJ, TNT_J, VP, VS, fmtCientifico, fmtNum };
})();
