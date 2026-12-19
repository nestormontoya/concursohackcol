"""
Descarga las teselas de RELIEVE y SATÉLITE de Cartago para el modo sin conexión.

  · Relieve: Mapzen / AWS Terrain Tiles (codificación terrarium, datos abiertos,
    con atribución) → tiles/dem/{z}/{x}/{y}.png
  · Satélite: Sentinel-2 cloudless 2016 de EOX (CC BY 4.0; las versiones
    posteriores a 2016 son NO comerciales y NO se descargan) → tiles/s2/{z}/{x}/{y}.jpg

NO descarga teselas de Esri ni de tile.openstreetmap.org: sus condiciones de uso
prohíben guardarlas para uso sin conexión.

Uso (desde la raíz del proyecto):
    python tools/descargar_teselas_offline.py            # relieve y satélite
    python tools/descargar_teselas_offline.py dem        # solo relieve
    python tools/descargar_teselas_offline.py s2         # solo satélite

Respeta a los servidores: una petición a la vez, con pausa entre peticiones, y
no vuelve a descargar las teselas que ya existen.
"""
import math
import pathlib
import sys
import time
import urllib.request

RAIZ = pathlib.Path(__file__).resolve().parent.parent
AGENTE = 'offline-tile-fetcher/1.0 (educational use)'

# Recuadro de Cartago y alrededores (lon_min, lat_min, lon_max, lat_max)
RECUADRO = (-76.3, 4.4, -75.5, 5.2)
# Casco urbano de Cartago (para el zoom de más detalle del satélite)
URBANO = (-75.96, 4.70, -75.87, 4.79)
# Colombia entera (mapa físico de Colombia, js/mapa-colombia.js) y recuadro del Laboratorio 3D (js/lab3d.js)
COLOMBIA = (-79.6, -4.4, -66.7, 13.2)
LAB3D = (-77.8, 2.85, -74.0, 6.6)

CAPAS = {
    'dem': {
        'url': 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
        'destino': 'tiles/dem/{z}/{x}/{y}.png',
        'zooms': [(z, COLOMBIA) for z in range(4, 8)] + [(z, RECUADRO) for z in range(8, 13)],
        'pausa': 0.15,
    },
    's2': {
        # «s2cloudless_3857» es la versión 2016 (CC BY 4.0).
        'url': 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
        'destino': 'tiles/s2/{z}/{x}/{y}.jpg',
        'zooms': [(z, LAB3D) for z in range(5, 9)] + [(z, RECUADRO) for z in range(9, 14)] + [(14, URBANO)],
        'pausa': 0.25,
    },
}


def tesela(lon, lat, z):
    """Lon/lat (grados) → índices x, y de la tesela XYZ (Web Mercator)."""
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    r = math.radians(lat)
    y = int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n)
    return x, y


def teselas(recuadro, z):
    x0, y0 = tesela(recuadro[0], recuadro[3], z)   # esquina noroeste
    x1, y1 = tesela(recuadro[2], recuadro[1], z)   # esquina sureste
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            yield x, y


def descargar(nombre):
    c = CAPAS[nombre]
    total = bajadas = bytes_ = 0
    for z, rec in c['zooms']:
        for x, y in teselas(rec, z):
            total += 1
            destino = RAIZ / c['destino'].format(z=z, x=x, y=y)
            if destino.exists() and destino.stat().st_size > 0:
                bytes_ += destino.stat().st_size
                continue
            destino.parent.mkdir(parents=True, exist_ok=True)
            url = c['url'].format(z=z, x=x, y=y)
            for intento in range(3):
                try:
                    req = urllib.request.Request(url, headers={'User-Agent': AGENTE})
                    with urllib.request.urlopen(req, timeout=30) as r:
                        datos = r.read()
                    destino.write_bytes(datos)
                    bajadas += 1
                    bytes_ += len(datos)
                    break
                except Exception as e:  # noqa: BLE001
                    print(f'  reintento {intento + 1} {url}: {e}')
                    time.sleep(2)
            time.sleep(c['pausa'])
    print(f'{nombre}: {total} teselas ({bajadas} nuevas), {bytes_ / 1e6:.1f} MB')


if __name__ == '__main__':
    for n in (sys.argv[1:] or ['dem', 's2']):
        descargar(n)
