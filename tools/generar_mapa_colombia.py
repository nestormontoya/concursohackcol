"""
Genera los datos del componente MapaColombia (js/mapa-colombia.js) en data/colombia/.

  relieve.webp            Relieve sombreado con tintas hipsométricas y batimetría, en
                          Web Mercator (z7, ~1,2 km/píxel), para usarlo como fuente
                          «image» de MapLibre. Funciona SIN conexión.
                          Fuente: Mapzen Terrain Tiles (terrarium) en AWS Open Data
                          (SRTM, GMTED2010, ETOPO1...). Atribución requerida.
  relieve.json            Esquinas geográficas exactas de la imagen (para MapLibre).
  fosa.geojson            Eje de la fosa de Colombia: punto MÁS PROFUNDO del DEM por
                          franja de latitud frente al Pacífico (derivado, no dibujado a mano).
  departamentos.geojson   Departamentos simplificados (topología compartida).
  contorno.geojson        Contorno nacional (arcos usados una sola vez) y máscara
                          para atenuar los países vecinos.
                          Fuente: geoBoundaries gbOpen COL ADM1 (IGAC), CC BY 4.0,
                          tomado de la copia de Atlas Studio (colombia-departments.topojson).
  rios.geojson            Ríos principales. © colaboradores de OpenStreetMap (ODbL).
  ciudades.geojson        Ciudades. Natural Earth populated places (dominio público).
  sismos_m4_1990.json     Sismos M >= 4 de Colombia desde 1990, compactos
                          [lon, lat, prof_km, mag, año]. USGS (dominio público).

Uso:  python tools/generar_mapa_colombia.py   (requiere numpy y Pillow; descarga 64 teselas)
"""
import io, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAL = os.path.join(RAIZ, 'data', 'colombia')
ATLAS = os.environ.get('ATLAS_DATA', r'C:/Archivos/Atlas Studio/Atlas-Studio-v5/Atlas-Studio-v5')
CACHE = os.environ.get('CACHE_TESELAS', os.path.join(os.environ.get('TEMP', '.'), 'terrarium_cache'))
Z = 7
BBOX = (-90.0, -8.0, -58.0, 17.0)          # lon0, lat0, lon1, lat1 (margen amplio: pantallas anchas)
os.makedirs(SAL, exist_ok=True); os.makedirs(CACHE, exist_ok=True)


def merc_px(lon, lat, z=Z):
    n = 256 * 2 ** z
    x = (lon + 180) / 360 * n
    r = math.radians(lat)
    y = (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n
    return x, y


def px_lonlat(x, y, z=Z):
    n = 256 * 2 ** z
    lon = x / n * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    return lon, lat


def tesela(t):
    x, y = t
    f = os.path.join(CACHE, f'{Z}_{x}_{y}.png')
    if not os.path.exists(f):
        url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png'
        with urllib.request.urlopen(url, timeout=60) as r:
            open(f, 'wb').write(r.read())
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.float64)
    return t, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def relieve():
    x0, y0 = merc_px(BBOX[0], BBOX[3]); x1, y1 = merc_px(BBOX[2], BBOX[1])
    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
    tiles = [(x, y) for x in range(tx0, tx1 + 1) for y in range(ty0, ty1 + 1)]
    with ThreadPoolExecutor(8) as ex:
        res = dict(ex.map(tesela, tiles))
    W, H = (tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256
    dem = np.zeros((H, W))
    for (x, y), a in res.items():
        dem[(y - ty0) * 256:(y - ty0 + 1) * 256, (x - tx0) * 256:(x - tx0 + 1) * 256] = a
    # recorte a píxeles enteros
    cx0, cy0, cx1, cy1 = int(x0) - tx0 * 256, int(y0) - ty0 * 256, int(math.ceil(x1)) - tx0 * 256, int(math.ceil(y1)) - ty0 * 256
    dem = dem[cy0:cy1, cx0:cx1]
    gx0, gy0 = tx0 * 256 + cx0, ty0 * 256 + cy0
    gx1, gy1 = tx0 * 256 + cx1, ty0 * 256 + cy1
    esquinas = [px_lonlat(gx0, gy0), px_lonlat(gx1, gy0), px_lonlat(gx1, gy1), px_lonlat(gx0, gy1)]
    H, W = dem.shape

    # ----- sombreado multidireccional (tamaño real del píxel según la latitud) -----
    lat_fila = np.array([px_lonlat(gx0, gy0 + i + 0.5)[1] for i in range(H)])
    m_px = 156543.03392 * np.cos(np.radians(lat_fila)) / 2 ** Z          # metros por píxel
    exag = 9.0                                                       # exageración vertical (relieve legible a 1,2 km/píxel)
    dzdy, dzdx = np.gradient(dem)
    dzdx = dzdx / m_px[:, None] * exag
    dzdy = dzdy / m_px[:, None] * exag
    pend = np.arctan(np.hypot(dzdx, dzdy))
    aspecto = np.arctan2(-dzdx, dzdy)
    def luz(az, alt):
        az, alt = math.radians(az), math.radians(alt)
        return np.clip(np.sin(alt) * np.cos(pend) + np.cos(alt) * np.sin(pend) * np.cos(az - aspecto - math.pi / 2), 0, 1)
    sombra = 0.5 * luz(315, 40) + 0.2 * luz(270, 45) + 0.2 * luz(345, 50) + 0.1 * luz(225, 55)
    plano = math.sin(math.radians(45))
    sombra = sombra / plano                                            # 1 = terreno plano

    # ----- tintas hipsométricas (tierra) y batimétricas (mar) -----
    tierra = [(-1, '#5d8a55'), (100, '#6f9a5c'), (300, '#93ab68'), (700, '#bfbb7f'), (1200, '#cfb07a'),
              (2000, '#b98d5e'), (2800, '#9a7458'), (3500, '#8d7a6e'), (4200, '#b7aca3'), (4700, '#e9e6e2'), (6000, '#ffffff')]
    mar = [(-8000, '#040d1c'), (-5000, '#071a33'), (-3500, '#0b2747'), (-2000, '#11365c'),
           (-1000, '#184a72'), (-200, '#22618a'), (-50, '#2f7a9c'), (0, '#3f8fad')]
    def rampa(v, tabla):
        xs = np.array([t[0] for t in tabla], float)
        cs = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for _, c in tabla], float)
        return np.stack([np.interp(v, xs, cs[:, k]) for k in range(3)], -1)
    es_mar = dem <= 0
    col = np.where(es_mar[..., None], rampa(dem, mar), rampa(dem, tierra))
    # tierra: sombreado marcado; mar: suave
    k = np.where(es_mar, 0.35, 0.85)[..., None]
    f = 1 + k * (sombra[..., None] - 1)
    col = col * f
    # brillo en laderas iluminadas (sin saturar)
    col = col + np.where(es_mar, 0, np.clip(sombra - 1.05, 0, 1) * 40)[..., None]
    img = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8))
    img.save(os.path.join(SAL, 'relieve.webp'), 'WEBP', quality=76, method=6)
    json.dump({'coordinates': [[round(a, 6), round(b, 6)] for a, b in esquinas], 'zoom_fuente': Z,
               'ancho': W, 'alto': H,
               'fuente': 'Mapzen Terrain Tiles (terrarium) en AWS Open Data: SRTM, GMTED2010, ETOPO1. Procesado por tools/generar_mapa_colombia.py'},
              open(os.path.join(SAL, 'relieve.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print('relieve', W, H, os.path.getsize(os.path.join(SAL, 'relieve.webp')) // 1024, 'KB')

    # ----- eje de la fosa: punto más profundo por franja de latitud (Pacífico colombiano) -----
    pts = []
    for lat in np.arange(-0.5, 5.51, 0.25):
        yy = int(merc_px(-80, lat)[1]) - gy0
        fila = dem[max(yy - 3, 0):yy + 4, :].mean(0)
        x = int(merc_px(-76.8, lat)[0]) - gx0           # desde tierra firme hacia el oeste
        while x > 0 and fila[x] > -200: x -= 1          # borde de la plataforma (-200 m)
        ancho = int(1.3 / (360 / (256 * 2 ** Z)))       # buscar hasta 1,3° al oeste del borde
        xa = max(x - ancho, 0)
        i = int(np.argmin(fila[xa:x]))
        lon = px_lonlat(gx0 + xa + i + 0.5, gy0 + yy)[0]
        pts.append((round(lon, 3), round(float(lat), 3), round(float(fila[xa + i]))))
    # suavizado ligero (media móvil de 3) y solo donde la fosa es profunda
    lons = np.array([p[0] for p in pts]); lons_s = np.convolve(np.pad(lons, 1, mode='edge'), np.ones(3) / 3, 'valid')
    linea = [[round(float(lo), 3), p[1]] for lo, p in zip(lons_s, pts) if p[2] < -2800]
    print('fosa', [(p[1], p[0], p[2]) for p in pts])
    json.dump({'type': 'FeatureCollection', 'features': [{'type': 'Feature',
               'properties': {'nombre': 'Fosa de Colombia', 'metodo': 'mínimo del DEM terrarium por franja de 0,25° de latitud, suavizado (aprox.)'},
               'geometry': {'type': 'LineString', 'coordinates': linea}}]},
              open(os.path.join(SAL, 'fosa.geojson'), 'w', encoding='utf8'), ensure_ascii=False)


# ---------------- vectores ----------------
def dp(puntos, tol):
    """Douglas-Peucker iterativo."""
    if len(puntos) < 3: return puntos
    a = np.array(puntos); keep = np.zeros(len(a), bool); keep[0] = keep[-1] = True
    pila = [(0, len(a) - 1)]
    while pila:
        i, j = pila.pop()
        if j <= i + 1: continue
        p, q = a[i], a[j]; d = q - p; L = np.hypot(*d)
        seg = a[i + 1:j]
        dist = np.abs(d[0] * (seg[:, 1] - p[1]) - d[1] * (seg[:, 0] - p[0])) / L if L > 0 else np.hypot(*(seg - p).T)
        k = int(np.argmax(dist))
        if dist[k] > tol:
            keep[i + 1 + k] = True; pila += [(i, i + 1 + k), (i + 1 + k, j)]
    return [[round(x, 4), round(y, 4)] for x, y in a[keep]]


def unir_tramos(partes):
    """Une los tramos de OSM que se tocan por sus extremos (los rótulos necesitan líneas largas)."""
    partes = [list(map(tuple, l)) for l in partes if len(l) > 1]
    cambio = True
    while cambio:
        cambio = False
        for i in range(len(partes)):
            for j in range(len(partes)):
                if i == j: continue
                a, b = partes[i], partes[j]
                cerca = lambda p, q: abs(p[0] - q[0]) < 0.03 and abs(p[1] - q[1]) < 0.03   # tolera huecos < ~3 km
                if cerca(a[-1], b[0]): nueva = a + b
                elif cerca(a[-1], b[-1]): nueva = a + b[::-1]
                elif cerca(a[0], b[0]): nueva = a[::-1] + b
                elif cerca(a[0], b[-1]): nueva = b + a
                else: continue
                partes[i] = nueva; del partes[j]; cambio = True; break
            if cambio: break
    return [list(map(list, l)) for l in partes]


def vectores():
    t = json.load(open(os.path.join(ATLAS, 'data', 'colombia-departments.topojson'), encoding='utf8'))
    arcs = [dp(a, 0.004) for a in t['arcs']]
    def arco(i): return arcs[i] if i >= 0 else arcs[~i][::-1]
    def anillo(lst):
        c = []
        for i in lst:
            a = arco(i); c += a if not c else a[1:]
        return c
    usos = {}
    feats = []
    for g in t['objects']['departments']['geometries']:
        polys = [g['arcs']] if g['type'] == 'Polygon' else g['arcs']
        for poly in polys:
            for ring in poly:
                for i in ring: usos[i if i >= 0 else ~i] = usos.get(i if i >= 0 else ~i, 0) + 1
        coords = [[anillo(r) for r in p] for p in polys]
        pr = g['properties']
        feats.append({'type': 'Feature', 'properties': {'nombre': pr['shapeName'], 'iso': pr['shapeISO']},
                      'geometry': {'type': 'MultiPolygon', 'coordinates': coords}})
    json.dump({'type': 'FeatureCollection', 'fuente': 'geoBoundaries gbOpen COL ADM1 (IGAC), CC BY 4.0; simplificado', 'features': feats},
              open(os.path.join(SAL, 'departamentos.geojson'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    # contorno: arcos usados una sola vez, encadenados en anillos con su orientación de uso
    orient = []
    for g in t['objects']['departments']['geometries']:
        polys = [g['arcs']] if g['type'] == 'Polygon' else g['arcs']
        for poly in polys:
            for ring in poly:
                for i in ring:
                    if usos[i if i >= 0 else ~i] == 1: orient.append(arco(i))
    por_inicio = {}
    for a in orient: por_inicio.setdefault(tuple(a[0]), []).append(a)
    usados, anillos = set(), []
    for a in orient:
        if id(a) in usados: continue
        r = list(a); usados.add(id(a))
        while tuple(r[-1]) != tuple(r[0]):
            sig = [b for b in por_inicio.get(tuple(r[-1]), []) if id(b) not in usados]
            if not sig: break
            usados.add(id(sig[0])); r += sig[0][1:]
        anillos.append(r)
    cerrados = [r for r in anillos if tuple(r[0]) == tuple(r[-1]) and len(r) > 3]
    marco = [[-100, -30], [-50, -30], [-50, 30], [-100, 30], [-100, -30]]
    json.dump({'type': 'FeatureCollection', 'features': [
        {'type': 'Feature', 'properties': {'tipo': 'contorno'}, 'geometry': {'type': 'MultiLineString', 'coordinates': anillos}},
        {'type': 'Feature', 'properties': {'tipo': 'mascara'}, 'geometry': {'type': 'Polygon', 'coordinates': [marco] + [r[::-1] for r in cerrados]}}]},
        open(os.path.join(SAL, 'contorno.geojson'), 'w', encoding='utf8'), separators=(',', ':'))
    print('departamentos', len(feats), 'anillos', len(anillos), 'cerrados', len(cerrados))

    r = json.load(open(os.path.join(ATLAS, 'data', 'colombia-rivers.geojson'), encoding='utf8'))
    rios = []
    for f in r['features']:
        p = f['properties']
        if p.get('rank', 9) > 2: continue
        g = f['geometry']; ls = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        ls = unir_tramos(ls)
        rios.append({'type': 'Feature', 'properties': {'nombre': p['name'], 'rango': p['rank']},
                     'geometry': {'type': 'MultiLineString', 'coordinates': [dp(l, 0.006) for l in ls]}})
    # rótulos de punto, girados según el rumbo local del río (más estables que la colocación sobre la línea)
    LAT_ROT = {'Río Magdalena': [8.2, 3.6], 'Río Cauca': [7.6, 3.9], 'Río Atrato': [6.6], 'Río Meta': [5.6], 'Río Guaviare': [3.0],
               'Río Caquetá': [-0.7], 'Río Putumayo': [-1.6], 'Río Amazonas': [-3.9], 'Río Orinoco': [5.4]}
    for f in list(rios):
        nom = f['properties']['nombre']
        for lat_obj in LAT_ROT.get(nom, []):
            mejor = None
            for l in f['geometry']['coordinates']:
                for k in range(3, len(l) - 3):
                    d = abs(l[k][1] - lat_obj) + (0 if nom != 'Río Amazonas' else 0)
                    if mejor is None or d < mejor[0]: mejor = (d, l, k)
            if not mejor: continue
            _, l, k = mejor
            (x0, y0), (x1, y1) = l[max(k - 4, 0)], l[min(k + 4, len(l) - 1)]
            ang = -math.degrees(math.atan2(y1 - y0, (x1 - x0) * math.cos(math.radians(y0)) or 1e-9))
            if ang > 90: ang -= 180
            if ang < -90: ang += 180
            rios.append({'type': 'Feature', 'properties': {'nombre': nom, 'rango': 1, 'rotulo': 1, 'giro': round(ang, 1)},
                         'geometry': {'type': 'Point', 'coordinates': l[k]}})
    json.dump({'type': 'FeatureCollection', 'fuente': '© colaboradores de OpenStreetMap (ODbL), vía Atlas Studio; simplificado', 'features': rios},
              open(os.path.join(SAL, 'rios.geojson'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))

    c = json.load(open(os.path.join(ATLAS, 'data', 'colombia-places.geojson'), encoding='utf8'))
    ciudades = []
    for f in c['features']:
        p = f['properties']
        if p['scalerank'] <= 6 or p['name'] in ('Cartago', 'Pereira', 'Armenia', 'Quibdó', 'Neiva', 'Buenaventura'):
            ciudades.append({'type': 'Feature', 'properties': {'nombre': p['name'], 'rango': p['scalerank'],
                             'capital': 1 if p['adm0cap'] else 0},
                             'geometry': {'type': 'Point', 'coordinates': [round(p['longitude'], 3), round(p['latitude'], 3)]}})
    json.dump({'type': 'FeatureCollection', 'fuente': 'Natural Earth populated places (dominio público)', 'features': ciudades},
              open(os.path.join(SAL, 'ciudades.geojson'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))

    s = json.load(open(os.path.join(ATLAS, 'offline', 'data', 'sismos-colombia-m4-1990.geojson'), encoding='utf8'))
    import datetime
    filas = []
    for f in s['features']:
        lo, la, pr = f['geometry']['coordinates'][:3]
        if not (-83.5 <= lo <= -65.5 and -5 <= la <= 14.5): continue
        filas.append([round(lo, 3), round(la, 3), round(pr or 0, 1), f['properties']['mag'],
                      datetime.datetime.fromtimestamp(f['properties']['time'] / 1000, datetime.timezone.utc).year])
    json.dump({'fuente': 'USGS Earthquake Hazards Program, catálogo ComCat (dominio público). M >= 4 desde 1990.',
               'generado_usgs': s['metadata'].get('generated'), 'campos': ['lon', 'lat', 'prof_km', 'mag', 'anio'], 'datos': filas},
              open(os.path.join(SAL, 'sismos_m4_1990.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print('rios', len(rios), 'ciudades', len(ciudades), 'sismos', len(filas))


if __name__ == '__main__':
    pasos = sys.argv[1:] or ['relieve', 'vectores']
    if 'vectores' in pasos: vectores()
    if 'relieve' in pasos: relieve()
