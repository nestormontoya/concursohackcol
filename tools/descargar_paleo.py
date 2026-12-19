"""
descargar_paleo.py — Descarga y simplifica la paleogeografía real para la
simulación «De Pangea a hoy» (js/pangea3d.js).

FUENTE      GPlates Web Service (https://gws.gplates.org), EarthByte Group,
            Universidad de Sídney. Modelo de placas de Müller et al. (2019):
            Müller, R. D., Zahirovic, S., Williams, S. E., et al. (2019).
            A global plate model including lithospheric deformation along major
            rifts and orogens since the Triassic. Tectonics, 38, 1884-1907.
            https://doi.org/10.1029/2018TC005462
LICENCIA    Los modelos y datos de EarthByte se publican con licencia
            Creative Commons Atribución 4.0 (CC BY 4.0); se cita la fuente.

QUÉ BAJA    Para cada paso de tiempo (0 a 250 Ma):
            1. reconstruct/coastlines_low  -> líneas de costa reconstruidas (polígonos)
            2. topology/plate_boundaries   -> límites de placa con su tipo
            3. reconstruct/reconstruct_points -> posición antigua de puntos ancla
               (para rotular continentes y ubicar Colombia en el pasado).
QUÉ HACE    Simplifica con Douglas-Peucker (implementación propia, sin shapely),
            elimina islas diminutas, redondea a 2 decimales y guarda TODO en un
            único archivo compacto: data/paleo_costas.json

USO         python tools/descargar_paleo.py            (desde la raíz del proyecto)
"""
import json
import math
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date

BASE = "https://gws.gplates.org"
MODELO = "MULLER2019"
PASO = int(os.environ.get("PALEO_PASO", "10"))
TIEMPOS = list(range(0, 251, PASO))
TOL_COSTA = 0.40          # grados: tolerancia de Douglas-Peucker para costas
AREA_MIN = 1.5            # grados²: polígonos más pequeños se descartan
TOL_LIMITE = 0.70         # grados: tolerancia para límites de placa

# Puntos ancla (posición de HOY). Se reconstruyen para cada tiempo.
ANCLAS = [
    ("co", "Colombia (Llanos)", -72.0, 4.0),
    ("ct", "Cartago", -75.91, 4.75),
    ("sa", "Sudamérica", -58.0, -12.0),
    ("af", "África", 20.0, 5.0),
    ("na", "Norteamérica", -100.0, 45.0),
    ("eu", "Europa", 15.0, 50.0),
    ("as", "Asia", 100.0, 50.0),
    ("in", "India", 78.0, 20.0),
    ("au", "Australia", 134.0, -25.0),
    ("an", "Antártida", 30.0, -80.0),
    ("ar", "Arabia", 45.0, 23.0),
    # Evidencias de Wegener (lugares de hoy; viajan con su placa)
    ("f1", "Mesosaurus", -50.0, -27.0),
    ("f2", "Mesosaurus", 16.0, -24.0),
    ("f3", "Glossopteris", -45.0, -18.0),
    ("f4", "Glossopteris", 28.0, -20.0),
    ("f5", "Glossopteris", 79.0, 20.0),
    ("f6", "Glossopteris", 60.0, -76.0),
    ("f7", "Glossopteris", 140.0, -28.0),
    ("f8", "Lystrosaurus", 25.0, -30.0),
    ("f9", "Lystrosaurus", 82.0, 24.0),
    ("f10", "Lystrosaurus", 30.0, -76.0),
    ("r1", "Apalaches", -80.0, 37.0),
    ("r2", "Caledónides", -4.0, 57.0),
    ("r3", "Caledónides", 10.0, 62.0),
    ("r4", "Caledónides", -30.0, 72.0),
    ("r5", "Mauritánides", -12.0, 20.0),
    ("h1", "estrías glaciares", -50.0, -22.0),
    ("h2", "tillitas", 22.0, -27.0),
    ("h3", "tillitas", 78.0, 18.0),
    ("h4", "tillitas", 135.0, -30.0),
    ("h5", "tillitas", 90.0, -78.0),
]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, "data", "paleo_costas.json")


def bajar(url, intentos=4):
    for k in range(intentos):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "paleo-descarga-educativa/1.0"})
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # reintento con espera creciente
            if k == intentos - 1:
                raise
            time.sleep(2 + 3 * k)


def dp(pts, tol):
    """Douglas-Peucker iterativo sobre una lista de [lon, lat]."""
    n = len(pts)
    if n < 3:
        return pts
    keep = [False] * n
    keep[0] = keep[-1] = True
    pila = [(0, n - 1)]
    t2 = tol * tol
    while pila:
        a, b = pila.pop()
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        L2 = dx * dx + dy * dy
        dmax, imax = -1.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            if L2 == 0:
                d2 = (px - ax) ** 2 + (py - ay) ** 2
            else:
                u = ((px - ax) * dx + (py - ay) * dy) / L2
                u = max(0.0, min(1.0, u))
                d2 = (ax + u * dx - px) ** 2 + (ay + u * dy - py) ** 2
            if d2 > dmax:
                dmax, imax = d2, i
        if dmax > t2:
            keep[imax] = True
            pila.append((a, imax))
            pila.append((imax, b))
    return [p for p, k in zip(pts, keep) if k]


def area(anillo):
    """Área plana (grados²) por la fórmula del zapatero (solo para filtrar)."""
    s = 0.0
    for i in range(len(anillo)):
        x1, y1 = anillo[i]
        x2, y2 = anillo[(i + 1) % len(anillo)]
        s += x1 * y2 - x2 * y1
    return abs(s) / 2


def plano(pts, dec=2):
    out = []
    for x, y in pts:
        out.append(round(x, dec))
        out.append(round(y, dec))
    return out


TIPO = {"SubductionZone": "s", "MidOceanRidge": "d", "Transform": "t", "ContinentalRift": "r"}


def procesar(t):
    q = f"time={t}&model={MODELO}"
    costas = bajar(f"{BASE}/reconstruct/coastlines_low/?{q}")
    pols = []
    for f in costas["features"]:
        g = f["geometry"]
        anillos = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        for pol in anillos:
            ext = pol[0]
            if area(ext) < AREA_MIN:
                continue
            s = dp(ext, TOL_COSTA)
            if len(s) >= 4:
                pols.append(plano(s[:-1] if s[0] == s[-1] else s))
    limites = []
    try:
        top = bajar(f"{BASE}/topology/plate_boundaries/?{q}")
        for f in top["features"]:
            tipo = TIPO.get((f.get("properties") or {}).get("type"), "o")
            g = f["geometry"]
            lineas = [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]
            for ln in lineas:
                s = dp(ln, TOL_LIMITE)
                if len(s) >= 2:
                    limites.append([tipo, plano(s, 1)])
    except Exception as e:
        print(f"  t={t}: sin límites de placa ({e})", file=sys.stderr)
    pts = ",".join(f"{a[2]},{a[3]}" for a in ANCLAS)
    rp = bajar(f"{BASE}/reconstruct/reconstruct_points/?points={pts}&{q}")
    puntos = []
    for lon, lat in rp["coordinates"]:
        puntos.append(None if abs(lon) > 900 else [round(lon, 2), round(lat, 2)])
    print(f"  t={t:3d} Ma: {len(pols)} polígonos, {len(limites)} límites")
    return {"t": t, "costas": pols, "limites": limites, "puntos": puntos}


def main():
    print(f"Descargando {len(TIEMPOS)} pasos del modelo {MODELO}…")
    with ThreadPoolExecutor(max_workers=4) as ex:
        pasos = list(ex.map(procesar, TIEMPOS))
    datos = {
        "meta": {
            "fuente": "GPlates Web Service (gws.gplates.org), EarthByte Group, Universidad de Sídney",
            "modelo": "Müller et al. (2019), Tectonics 38, 1884-1907, doi:10.1029/2018TC005462 (MULLER2019)",
            "licencia": "CC BY 4.0 (datos Müller et al. 2019, según https://www.earthbyte.org/webdav/ftp/Data_Collections/Muller_etal_2019_Tectonics/License.txt); se cita la fuente",
            "capas": "reconstruct/coastlines_low, topology/plate_boundaries, reconstruct/reconstruct_points",
            "descarga": date.today().isoformat(),
            "simplificacion": f"Douglas-Peucker {TOL_COSTA}° (costas) y {TOL_LIMITE}° (límites); se omiten polígonos < {AREA_MIN} grados²; costas con 2 decimales y límites con 1",
            "tipos_limite": {"s": "subducción", "d": "dorsal", "t": "transformante", "r": "rift continental", "o": "otro / inferido"},
            "nota": "Las costas son de la época (incluyen mares epicontinentales); las anclas son puntos de hoy movidos con el modelo de rotación. null = el punto aún no existía en una placa del modelo (p. ej., Cartago está sobre terrenos acrecionados al occidente de Colombia).",
        },
        "anclas": [{"id": a[0], "nombre": a[1], "lon": a[2], "lat": a[3]} for a in ANCLAS],
        "tiempos": TIEMPOS,
        "pasos": pasos,
    }
    os.makedirs(os.path.dirname(SALIDA), exist_ok=True)
    with open(SALIDA, "w", encoding="utf-8") as fh:
        json.dump(datos, fh, ensure_ascii=False, separators=(",", ":"))
    kb = os.path.getsize(SALIDA) / 1024
    print(f"Guardado {SALIDA} ({kb:.0f} KB)")


if __name__ == "__main__":
    main()
