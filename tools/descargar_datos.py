"""Descarga los datos reales que usa Cartago Viva 360 IA y los guarda en data/.

Fuentes:
  - Gobernación del Valle del Cauca, servicio cartográfico CARTAGO (ArcGIS FeatureServer):
    comunas, barrios, perímetros y áreas de conservación (geometrías oficiales).
  - OpenStreetMap / Nominatim: límites de municipios vecinos (ODbL, con atribución).
  - USGS Earthquake Catalog: sismos M >= 4 a menos de 200 km de Cartago desde 1970.
  - NOAA CPC: índice ONI (El Niño / La Niña).

Uso:  python tools/descargar_datos.py
Solo usa la biblioteca estándar de Python.
"""
import json
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DATA = RAIZ / "data"
DATA.mkdir(exist_ok=True)
UA = {"User-Agent": "cartago-viva-360-ia/1.0 (proyecto educativo)"}
CARTAGO = (4.7464, -75.9117)  # lat, lon (centro aproximado de la cabecera)

GOB = "https://infraestructura.valledelcauca.gov.co/server/rest/services/Hosted/CARTAGO/FeatureServer"
CAPAS_GOB = {
    5: "comunas",
    7: "barrios",
    21: "perimetro_municipal",
    9: "perimetro_urbano",
    11: "reservas_forestales",
    6: "equipamientos_colectivos",
    8: "espacio_publico",
}

MUNICIPIOS = [
    ("Cartago", "Valle del Cauca"), ("Ansermanuevo", "Valle del Cauca"),
    ("Alcalá", "Valle del Cauca"), ("Obando", "Valle del Cauca"),
    ("Toro", "Valle del Cauca"), ("La Victoria", "Valle del Cauca"),
    ("Ulloa", "Valle del Cauca"), ("La Unión", "Valle del Cauca"),
    ("Zarzal", "Valle del Cauca"), ("El Cairo", "Valle del Cauca"),
    ("Argelia", "Valle del Cauca"), ("El Águila", "Valle del Cauca"),
    ("Versalles", "Valle del Cauca"), ("Roldanillo", "Valle del Cauca"),
    ("Pereira", "Risaralda"), ("Quimbaya", "Quindío"), ("Filandia", "Quindío"),
]


def get(url, binario=False):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=90) as r:
        datos = r.read()
    return datos if binario else datos.decode("utf-8")


def guardar(nombre, obj):
    ruta = DATA / nombre
    ruta.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"  -> {ruta.name}: {ruta.stat().st_size/1024:.0f} KB")


def ahora():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def capas_gobernacion():
    for capa, nombre in CAPAS_GOB.items():
        print(f"Gobernación capa {capa} ({nombre})")
        feats, offset = [], 0
        while True:
            q = urllib.parse.urlencode({
                "where": "1=1", "outFields": "*", "outSR": 4326, "f": "geojson",
                "geometryPrecision": 6, "maxAllowableOffset": 0.00002,
                "resultOffset": offset, "resultRecordCount": 1000,
            })
            gj = json.loads(get(f"{GOB}/{capa}/query?{q}"))
            lote = gj.get("features", [])
            feats += lote
            if len(lote) < 1000:
                break
            offset += 1000
        for f in feats:
            p = f.get("properties") or {}
            f["properties"] = {k: v for k, v in p.items()
                               if not k.lower().startswith(("shape", "globalid"))}
        guardar(f"{nombre}.geojson", {
            "type": "FeatureCollection", "features": feats,
            "metadata": {"fuente": "Gobernación del Valle del Cauca — servicio cartográfico CARTAGO",
                         "url": f"{GOB}/{capa}", "descargado": ahora()}})


def municipios():
    feats = []
    for nombre, depto in MUNICIPIOS:
        q = urllib.parse.urlencode({
            "q": f"{nombre}, {depto}, Colombia", "format": "geojson", "polygon_geojson": 1,
            "polygon_threshold": 0.0008, "limit": 1, "featuretype": "settlement"})
        try:
            gj = json.loads(get(f"https://nominatim.openstreetmap.org/search?{q}"))
            f = gj["features"][0]
            if f["geometry"]["type"] not in ("Polygon", "MultiPolygon"):
                q2 = q.replace("featuretype=settlement", "")
                gj = json.loads(get(f"https://nominatim.openstreetmap.org/search?{q2}"))
                f = gj["features"][0]
            f["properties"] = {"nombre": nombre, "departamento": depto,
                               "osm": f["properties"].get("display_name")}
            print(f"  {nombre}: {f['geometry']['type']}")
            feats.append(f)
        except Exception as e:  # noqa: BLE001
            print(f"  {nombre}: sin polígono ({e})")
        time.sleep(1.1)  # política de uso de Nominatim: 1 consulta por segundo
    guardar("municipios.geojson", {
        "type": "FeatureCollection", "features": feats,
        "metadata": {"fuente": "© OpenStreetMap contributors (ODbL), vía Nominatim",
                     "descargado": ahora()}})


def instituciones():
    """Colegios, universidades e instituciones técnicas de Cartago en OpenStreetMap."""
    print("OSM instituciones educativas")
    feats, vistos = [], set()
    for clase, nivel in (("school", "Colegio / escuela"), ("university", "Universidad"), ("college", "Institución técnica o tecnológica")):
        q = urllib.parse.urlencode({"q": clase, "format": "json", "limit": 50, "bounded": 1,
                                    "viewbox": "-75.98,4.80,-75.86,4.70"})
        for x in json.loads(get(f"https://nominatim.openstreetmap.org/search?{q}")):
            nombre = (x.get("name") or "").strip()
            clave = (nombre.lower(), round(float(x["lat"]), 3))
            if not nombre or clave in vistos:
                continue
            vistos.add(clave)
            feats.append({"type": "Feature",
                          "geometry": {"type": "Point", "coordinates": [float(x["lon"]), float(x["lat"])]},
                          "properties": {"nombre": nombre, "nivel": nivel, "osm": f"{x['osm_type']}/{x['osm_id']}"}})
        time.sleep(1.1)
    print(f"  {len(feats)} instituciones con nombre")
    guardar("instituciones.geojson", {"type": "FeatureCollection", "features": feats,
                                      "metadata": {"fuente": "© OpenStreetMap contributors (ODbL), vía Nominatim",
                                                   "nota": "Lista no exhaustiva: incluye solo lo mapeado en OSM.",
                                                   "descargado": ahora()}})


def rios():
    """Cauces de ríos y quebradas con nombre alrededor de Cartago (OSM vía Overpass)."""
    print("OSM ríos y quebradas")
    consulta = ('[out:json][timeout:60];way["waterway"~"^(river|stream)$"]["name"]'
                '(4.66,-76.02,4.82,-75.84);out tags geom;')
    datos = None
    for espejo in ("https://maps.mail.ru/osm/tools/overpass/api/interpreter",
                   "https://overpass-api.de/api/interpreter"):
        try:
            req = urllib.request.Request(espejo, data=urllib.parse.urlencode({"data": consulta}).encode(),
                                         headers={**UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=90) as r:
                datos = json.loads(r.read().decode("utf-8"))
            break
        except Exception as e:  # noqa: BLE001
            print(f"  {espejo}: {e}")
    feats = [{"type": "Feature",
              "geometry": {"type": "LineString", "coordinates": [[p["lon"], p["lat"]] for p in el["geometry"]]},
              "properties": {"nombre": el["tags"].get("name"), "tipo": el["tags"].get("waterway")}}
             for el in (datos or {}).get("elements", []) if el.get("geometry")]
    print(f"  {len(feats)} tramos")
    guardar("rios.geojson", {"type": "FeatureCollection", "features": feats,
                             "metadata": {"fuente": "© OpenStreetMap contributors (ODbL), vía Overpass",
                                          "descargado": ahora()}})


def _overpass(consulta):
    """Ejecuta una consulta Overpass probando varios espejos."""
    for espejo in ("https://maps.mail.ru/osm/tools/overpass/api/interpreter",
                   "https://overpass-api.de/api/interpreter",
                   "https://overpass.kumi.systems/api/interpreter",
                   "https://overpass.private.coffee/api/interpreter") * 3:   # 3 vueltas: los espejos se saturan a ratos
        try:
            req = urllib.request.Request(espejo, data=urllib.parse.urlencode({"data": consulta}).encode(),
                                         headers={**UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            print(f"  {espejo}: {e}")
    return {"elements": []}


def _dentro(p, geom):
    """Punto en polígono / multipolígono (regla par‑impar sobre los anillos)."""
    if geom["type"] not in ("Polygon", "MultiPolygon"):   # p. ej. Quimbaya solo tiene un punto
        return False
    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    for poly in polys:
        dentro = False
        for anillo in poly:
            j = len(anillo) - 1
            for i in range(len(anillo)):
                xi, yi = anillo[i][:2]; xj, yj = anillo[j][:2]
                if (yi > p[1]) != (yj > p[1]) and p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi:
                    dentro = not dentro
                j = i
        if dentro:
            return True
    return False


def corregimientos():
    """
    Centros poblados rurales (corregimientos y caseríos) a menos de 22 km de
    Cartago, según OpenStreetMap. La capa «Sistema de Asentamientos» de la
    Gobernación tiene los polígonos de centros poblados pero SIN nombre, por eso
    los nombres vienen de OSM. El municipio de cada punto NO se toma de etiquetas
    sueltas: se CALCULA con los límites municipales de data/municipios.geojson.
    Criterio: place=village o hamlet (sin las veredas sueltas) y las localidades
    que OSM ubica en Cartago; se excluyen las cabeceras municipales.
    """
    print("OSM corregimientos y centros poblados")
    import math
    datos = _overpass('[out:json][timeout:60];(node[place~"^(village|hamlet|locality|neighbourhood)$"]'
                      f'(around:22000,{CARTAGO[0]},{CARTAGO[1]}););out body;')
    munis = json.loads((DATA / "municipios.geojson").read_text(encoding="utf-8"))["features"]
    cabeceras = {f["properties"]["nombre"].lower() for f in munis} | {"la virginia", "estación pereira"}
    feats = []
    for el in datos["elements"]:
        t = el.get("tags", {}); nombre = t.get("name"); lugar = t.get("place")
        if not nombre or nombre.lower() in cabeceras or nombre.lower().startswith("vereda"):
            continue
        es_cartago = "cartago" in (t.get("is_in") or "").lower()
        if lugar == "locality" and not es_cartago:
            continue
        if lugar == "neighbourhood" and nombre != "Puerto Caldas":  # los barrios urbanos ya están en la capa de barrios
            continue
        p = [el["lon"], el["lat"]]
        muni = next((f["properties"] for f in munis if _dentro(p, f["geometry"])), None)
        if not muni and t.get("is_in"):   # respaldo: etiqueta is_in de OSM («Colombia; Quindío; Quimbaya»)
            partes = [x.strip() for x in t["is_in"].replace(",", ";").split(";") if x.strip()]
            if len(partes) >= 3:
                muni = {"nombre": partes[2], "departamento": partes[1]}
        dlat = math.radians(p[1] - CARTAGO[0]); dlon = math.radians(p[0] - CARTAGO[1])
        a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(CARTAGO[0])) * math.cos(math.radians(p[1])) * math.sin(dlon / 2) ** 2
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": p},
                      "properties": {"nombre": nombre, "tipo_osm": lugar,
                                     "municipio": muni["nombre"] if muni else None,
                                     "departamento": muni["departamento"] if muni else None,
                                     "dist_km": round(2 * 6371.0088 * math.asin(math.sqrt(a)), 1),
                                     "poblacion_osm": t.get("population"),
                                     "osm": f"node/{el['id']}"}})
    feats.sort(key=lambda f: f["properties"]["dist_km"])
    print(f"  {len(feats)} centros poblados")
    if not feats:
        print("  sin datos: se conserva el archivo anterior")
        return
    guardar("corregimientos.geojson", {"type": "FeatureCollection", "features": feats,
                                       "metadata": {"fuente": "© OpenStreetMap contributors (ODbL), vía Overpass; municipio calculado con límites municipales OSM",
                                                    "radio_km": 22, "descargado": ahora()}})


def sentidos_viales():
    """
    Vías de UN SOLO SENTIDO del área urbana de Cartago (OSM: oneway=yes/-1) y
    límites de velocidad mapeados (maxspeed). Se guarda, por vía, la lista
    ORDENADA de nodos OSM: el sentido permitido va del nodo i al nodo i+1
    (o al revés si oneway=-1). La app compara cada par de nodos consecutivos
    de una ruta con estas listas para AUDITAR que el vehículo no vaya en contravía.
    """
    print("OSM sentidos viales de Cartago")
    datos = _overpass('[out:json][timeout:90];way["highway"]["oneway"~"^(yes|-1|1|true)$"]'
                      '(4.70,-75.96,4.79,-75.87);out body;')
    vias = []
    for el in datos["elements"]:
        t = el.get("tags", {})
        if not el.get("nodes"):
            continue
        vias.append({"id": el["id"], "nombre": t.get("name") or t.get("ref") or "vía sin nombre",
                     "tipo": t.get("highway"), "sentido": -1 if t.get("oneway") == "-1" else 1,
                     "bici_contraflujo": t.get("oneway:bicycle") == "no" or t.get("cycleway") == "opposite",
                     "maxspeed": t.get("maxspeed"), "nodos": el["nodes"]})
    print(f"  {len(vias)} vías de un solo sentido")
    if not vias:
        print("  sin datos: se conserva el archivo anterior")
        return
    guardar("sentidos_viales.json", {"fuente": "© OpenStreetMap contributors (ODbL), vía Overpass",
                                     "bbox": [-75.96, 4.70, -75.87, 4.79], "descargado": ahora(), "vias": vias})


def calles():
    """
    CALLEJERO de Cartago para ubicar direcciones colombianas SIN enviarlas a
    ningún servicio externo («Carrera 6 # 13-50» se resuelve en el navegador:
    cruce de la Carrera 6 con la Calle 13 y 50 m hacia la Calle 14).
    Se guardan las vías con nombre (geometría simplificada a 5 decimales ≈ 1 m).
    """
    print("OSM callejero de Cartago")
    datos = _overpass('[out:json][timeout:120];way["highway"]["name"]'
                      '["highway"!~"^(footway|path|steps|track|cycleway|bridleway|construction|proposed)$"]'
                      '(4.70,-75.96,4.79,-75.87);out tags geom;')
    feats = []
    for el in datos["elements"]:
        g = el.get("geometry")
        if not g or len(g) < 2:
            continue
        feats.append({"type": "Feature",
                      "geometry": {"type": "LineString", "coordinates": [[round(p["lon"], 5), round(p["lat"], 5)] for p in g]},
                      "properties": {"nombre": el["tags"]["name"], "tipo": el["tags"].get("highway")}})
    print(f"  {len(feats)} tramos con nombre")
    if not feats:
        print("  sin datos: se conserva el archivo anterior")
        return
    guardar("calles.geojson", {"type": "FeatureCollection",
                               "metadata": {"fuente": "© OpenStreetMap contributors (ODbL), vía Overpass", "descargado": ahora()},
                               "features": feats})


def sismos():
    print("USGS sismos")
    q = urllib.parse.urlencode({
        "format": "geojson", "latitude": CARTAGO[0], "longitude": CARTAGO[1],
        "maxradiuskm": 200, "minmagnitude": 4, "starttime": "1970-01-01", "orderby": "time"})
    gj = json.loads(get(f"https://earthquake.usgs.gov/fdsnws/event/1/query?{q}"))
    feats = []
    for f in gj["features"]:
        p = f["properties"]
        lon, lat, prof = f["geometry"]["coordinates"]
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]},
                      "properties": {"id": f["id"], "mag": p["mag"], "lugar": p["place"],
                                     "tiempo": p["time"], "prof_km": prof,
                                     "tipo_mag": p.get("magType"), "url": p.get("url"),
                                     "sentido": p.get("felt"), "mmi": p.get("mmi")}})
    print(f"  {len(feats)} sismos")
    guardar("sismos.geojson", {"type": "FeatureCollection", "features": feats,
                               "metadata": {"fuente": "USGS Earthquake Catalog (ComCat)",
                                            "consulta": "M>=4, radio 200 km de Cartago, desde 1970",
                                            "descargado": ahora()}})


def oni():
    print("NOAA ONI")
    txt = get("https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt")
    serie = []
    for linea in txt.splitlines()[1:]:
        partes = linea.split()
        if len(partes) == 4:
            serie.append({"temporada": partes[0], "anio": int(partes[1]),
                          "sst": float(partes[2]), "oni": float(partes[3])})
    print(f"  {len(serie)} temporadas; última {serie[-1]}")
    guardar("oni.json", {"fuente": "NOAA Climate Prediction Center — Oceanic Niño Index (ONI)",
                         "url": "https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt",
                         "descargado": ahora(), "serie": serie})


if __name__ == "__main__":
    import sys
    pasos = {f.__name__: f for f in (capas_gobernacion, sismos, oni, municipios, instituciones, rios, corregimientos, sentidos_viales, calles)}
    elegidos = [pasos[n] for n in sys.argv[1:] if n in pasos] or list(pasos.values())
    for paso in elegidos:
        try:
            paso()
        except Exception as e:  # noqa: BLE001
            print(f"ERROR en {paso.__name__}: {e}")
