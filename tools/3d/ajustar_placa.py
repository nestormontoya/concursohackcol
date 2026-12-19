"""
Ajuste de la superficie de la placa de Nazca que se hunde bajo Cartago
(zona de Wadati-Benioff) a partir de los hipocentros REALES de data/sismos.geojson.

Cómo correrlo (desde la carpeta del proyecto):
    python tools/3d/ajustar_placa.py

Qué hace
1. Lee los sismos (USGS ComCat, M >= 4, 200 km alrededor de Cartago).
2. Proyecta lon/lat a km locales alrededor de Cartago (equirrectangular local:
   x = Δlon·111,32·cos(lat0) hacia el ESTE, y = Δlat·110,57 hacia el NORTE).
   Error de esta proyección < 0,5 % en ±2° de latitud: suficiente para un modelo 3D educativo.
3. Toma solo los focos intermedios (profundidad >= 60 km): son los que dibujan la placa
   que subduce; los someros son corteza continental y se excluyen.
4. Ajusta z(x, y) = a + b·x + c·y + d·x² + e·x·y + f·y² por mínimos cuadrados
   ROBUSTOS (pesos de Huber, mínimos cuadrados reponderados) para que unos pocos sismos
   atípicos no tuerzan la superficie.
5. Recorta la malla a la envolvente convexa de los focos usados (más 15 km), sin
   extrapolar hasta la superficie.
6. Informa buzamiento (del plano lineal ajustado), dirección de buzamiento, RMS
   y residuos por franja de latitud.
7. Exporta:
   - assets/3d/placa_nazca.json  (malla en km locales: vértices, triángulos, metadatos) → la usa js/lab3d.js
   - assets/3d/placa_nazca.glb   (la misma malla con trimesh, para abrirla en Blender o un visor glTF)

Etiqueta en la app: «Modelo (ajuste propio)». No es un modelo oficial de la placa (p. ej. Slab2 del USGS).
"""
import json
import math
import os
import sys

import numpy as np
from scipy.spatial import ConvexHull, Delaunay

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LON0, LAT0 = -75.9117, 4.7464  # Cartago (igual que js/datos.js)
KX = 111.32 * math.cos(math.radians(LAT0))
KY = 110.57
PROF_MIN = 60.0


def proyectar(lon, lat):
    return (np.asarray(lon) - LON0) * KX, (np.asarray(lat) - LAT0) * KY


def disenio(x, y):
    return np.column_stack([np.ones_like(x), x, y, x * x, x * y, y * y])


def huber_irls(A, z, k=1.345, iters=50):
    w = np.ones(len(z))
    for _ in range(iters):
        W = np.sqrt(w)
        coef, *_ = np.linalg.lstsq(A * W[:, None], z * W, rcond=None)
        r = z - A @ coef
        s = 1.4826 * np.median(np.abs(r - np.median(r))) or 1.0
        u = np.abs(r) / (k * s)
        w_new = np.where(u <= 1, 1.0, 1.0 / u)
        if np.allclose(w, w_new, atol=1e-6):
            break
        w = w_new
    return coef, r, w


def main():
    with open(os.path.join(RAIZ, 'data', 'sismos.geojson'), encoding='utf-8') as fh:
        gj = json.load(fh)
    lon = np.array([f['geometry']['coordinates'][0] for f in gj['features']])
    lat = np.array([f['geometry']['coordinates'][1] for f in gj['features']])
    prof = np.array([f['properties']['prof_km'] for f in gj['features']], dtype=float)
    x, y = proyectar(lon, lat)
    sel = prof >= PROF_MIN
    xs, ys, zs = x[sel], y[sel], prof[sel]
    print(f'Sismos totales: {len(prof)}; focos >= {PROF_MIN:.0f} km usados: {sel.sum()}')

    # Plano lineal (para buzamiento) y superficie cuadrática (para la malla)
    A1 = np.column_stack([np.ones_like(xs), xs, ys])
    c1, r1, _ = huber_irls(A1, zs)
    gx, gy = c1[1], c1[2]  # km de profundidad por km horizontal
    buz = math.degrees(math.atan(math.hypot(gx, gy)))
    azim = (math.degrees(math.atan2(gx, gy)) + 360) % 360  # 0 = norte, 90 = este (hacia donde se hunde)
    A2 = disenio(xs, ys)
    c2, r2, w2 = huber_irls(A2, zs)
    rms1 = float(np.sqrt(np.mean(r1 ** 2)))
    rms2 = float(np.sqrt(np.mean(r2 ** 2)))
    print(f'Plano: buzamiento {buz:.1f}° hacia azimut {azim:.0f}° ; RMS {rms1:.1f} km')
    print(f'Cuadrática: RMS {rms2:.1f} km ; coeficientes {np.round(c2, 5).tolist()}')

    # Residuos por franja de latitud
    franjas = []
    for a, b in [(2.9, 4.0), (4.0, 5.0), (5.0, 5.6), (5.6, 6.6)]:
        m = (lat[sel] >= a) & (lat[sel] < b)
        if m.sum():
            franjas.append({'lat': [a, b], 'n': int(m.sum()), 'residuo_medio_km': round(float(r2[m].mean()), 1),
                            'rms_km': round(float(np.sqrt((r2[m] ** 2).mean())), 1)})
    for f in franjas:
        print('  franja', f)

    # Malla regular recortada a la envolvente convexa (+15 km)
    pts = np.column_stack([xs, ys])
    hull = ConvexHull(pts)
    cen = pts[hull.vertices].mean(axis=0)
    hv = pts[hull.vertices]
    d = hv - cen
    hv_exp = hv + d / np.linalg.norm(d, axis=1)[:, None] * 15.0
    tri_hull = Delaunay(hv_exp)
    paso = 6.0
    gxs = np.arange(math.floor(hv_exp[:, 0].min() / paso) * paso, hv_exp[:, 0].max() + paso, paso)
    gys = np.arange(math.floor(hv_exp[:, 1].min() / paso) * paso, hv_exp[:, 1].max() + paso, paso)
    GX, GY = np.meshgrid(gxs, gys)
    GZ = (disenio(GX.ravel(), GY.ravel()) @ c2).reshape(GX.shape)
    dentro = (tri_hull.find_simplex(np.column_stack([GX.ravel(), GY.ravel()])) >= 0).reshape(GX.shape)
    dentro &= (GZ >= 40) & (GZ <= zs.max() + 10)  # sin subir a la superficie ni bajar más allá de los focos
    ny, nx = GX.shape
    idx = -np.ones(GX.shape, dtype=int)
    verts = []
    for j in range(ny):
        for i in range(nx):
            if dentro[j, i]:
                idx[j, i] = len(verts)
                verts.append([round(float(GX[j, i]), 2), round(float(GY[j, i]), 2), round(float(GZ[j, i]), 2)])
    caras = []
    for j in range(ny - 1):
        for i in range(nx - 1):
            a, b, c, e = idx[j, i], idx[j, i + 1], idx[j + 1, i], idx[j + 1, i + 1]
            if a >= 0 and b >= 0 and c >= 0:
                caras.append([int(a), int(b), int(c)])
            if b >= 0 and e >= 0 and c >= 0:
                caras.append([int(b), int(e), int(c)])
    zr = [v[2] for v in verts]
    print(f'Malla: {len(verts)} vértices, {len(caras)} triángulos, profundidad {min(zr):.0f}–{max(zr):.0f} km')

    meta = {
        'titulo': 'Superficie de la placa de Nazca en subducción (ajuste propio)',
        'etiqueta': 'Modelo (ajuste propio)',
        'metodo': ('Mínimos cuadrados robustos (Huber, IRLS) de z = a + bx + cy + dx² + exy + fy² '
                   f'sobre {int(sel.sum())} hipocentros USGS con profundidad >= {PROF_MIN:.0f} km; '
                   'malla de 6 km recortada a la envolvente convexa de los focos (+15 km).'),
        'unidades': 'km; x hacia el este, y hacia el norte, z = profundidad positiva hacia abajo; origen en Cartago',
        'origen_lonlat': [LON0, LAT0],
        'kx_km_por_grado': KX, 'ky_km_por_grado': KY,
        'focos_usados': int(sel.sum()),
        'buzamiento_grados': round(buz, 1),
        'azimut_buzamiento_grados': round(azim, 0),
        'rms_plano_km': round(rms1, 1),
        'rms_cuadratica_km': round(rms2, 1),
        'coeficientes_cuadratica': [float(v) for v in c2],
        'residuos_por_latitud': franjas,
        'fuente_datos': 'USGS Earthquake Catalog (ComCat), data/sismos.geojson',
        'generado_por': 'tools/3d/ajustar_placa.py (numpy + scipy; .glb con trimesh)',
    }
    salida = {'meta': meta, 'vertices': verts, 'caras': caras}
    ruta = os.path.join(RAIZ, 'assets', '3d', 'placa_nazca.json')
    with open(ruta, 'w', encoding='utf-8') as fh:
        json.dump(salida, fh, ensure_ascii=False, separators=(',', ':'))
    print('Escrito', ruta, os.path.getsize(ruta), 'bytes')

    try:
        import trimesh
        V = np.array(verts, dtype=float)
        # glTF: Y hacia arriba → (x, -z, -y)
        Vg = np.column_stack([V[:, 0], -V[:, 2], -V[:, 1]])
        malla = trimesh.Trimesh(vertices=Vg, faces=np.array(caras), process=False)
        malla.export(os.path.join(RAIZ, 'assets', '3d', 'placa_nazca.glb'))
        print('Escrito assets/3d/placa_nazca.glb')
    except Exception as exc:  # el .glb es opcional
        print('Sin .glb:', exc, file=sys.stderr)


if __name__ == '__main__':
    main()
