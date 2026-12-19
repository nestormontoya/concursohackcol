"""
Genera offline-manifest.json: la lista de TODOS los archivos que la app necesita
para funcionar SIN INTERNET (el «paquete sin conexión»), con su tamaño.

El service worker (sw.js) o el botón «Descargar para usar sin internet» leen esta
lista y precargan cada archivo en la caché del navegador. Regenérela SIEMPRE
después de agregar o cambiar archivos (al final de cada jornada de trabajo):

    python tools/generar_manifest_offline.py

Incluye: index.html, manifest.webmanifest, css/, js/, data/, img/, figuras/,
assets/, vendor/ y tiles/. Excluye: tools/, docs/, .git, archivos de código
fuente de herramientas y los complementos de three.js que la app no importa
(se detectan buscando las rutas «examples/jsm/...» y «three/addons/...» en js/).
"""
import hashlib
import json
import pathlib
import re
import time

RAIZ = pathlib.Path(__file__).resolve().parent.parent
CARPETAS = ['css', 'js', 'data', 'img', 'figuras', 'assets', 'vendor', 'tiles']
SUELTOS = ['index.html', 'manifest.webmanifest']
EXCLUIR_EXT = {'.apk', '.exe', '.py', '.pyc', '.md', '.map', '.ts', '.psd', '.blend', '.blend1', '.log'}
EXCLUIR_DIR = {'descargas', '__pycache__', 'tutorial-video', 'node_modules'}


def addons_three_usados():
    """Complementos de three.js (vendor/three/examples/jsm/...) que algún js/ importa, con sus dependencias."""
    base = RAIZ / 'vendor/three/examples/jsm'
    if not base.exists():
        return set()
    patron = re.compile(r"(?:examples/jsm/|three/addons/)([\w/.-]+?\.js)")
    pendientes = set()
    for f in (RAIZ / 'js').rglob('*.js'):
        pendientes |= set(patron.findall(f.read_text(encoding='utf-8', errors='ignore')))
    usados = set()
    imp = re.compile(r"from\s+['\"](\.{1,2}/[^'\"]+)['\"]")
    while pendientes:
        rel = pendientes.pop()
        rel = rel.replace('/+esm', '')
        if rel in usados or not (base / rel).exists():
            continue
        usados.add(rel)
        txt = (base / rel).read_text(encoding='utf-8', errors='ignore')
        for dep in imp.findall(txt):
            ruta = (base / rel).parent.joinpath(dep).resolve()
            try:
                pendientes.add(ruta.relative_to(base.resolve()).as_posix())
            except ValueError:
                pass
    return usados


def main():
    usados = addons_three_usados()
    archivos = []
    for s in SUELTOS:
        p = RAIZ / s
        if p.exists():
            archivos.append(p)
    for c in CARPETAS:
        d = RAIZ / c
        if not d.exists():
            continue
        for p in sorted(d.rglob('*')):
            if not p.is_file() or p.suffix.lower() in EXCLUIR_EXT or EXCLUIR_DIR & set(p.parts):
                continue
            rel = p.relative_to(RAIZ).as_posix()
            if rel.startswith('vendor/three/examples/jsm/'):
                if rel[len('vendor/three/examples/jsm/'):] not in usados:
                    continue
            if rel == 'vendor/three/build/three.module.js':   # la app usa three.module.min.js (mapa de importación)
                continue
            if rel.startswith('vendor/') and p.name.upper().startswith(('LICENSE', 'README')):
                continue
            archivos.append(p)
    lista, total = [], 0
    huella = hashlib.sha256()
    for p in archivos:
        rel = p.relative_to(RAIZ).as_posix()
        tam = p.stat().st_size
        total += tam
        huella.update(f'{rel}:{tam}:{int(p.stat().st_mtime)}'.encode())
        lista.append({'url': rel, 'bytes': tam})
    por_carpeta = {}
    for a in lista:
        k = a['url'].split('/')[0] if '/' in a['url'] else '(raíz)'
        por_carpeta[k] = por_carpeta.get(k, 0) + a['bytes']
    salida = {
        'nombre': 'Cartago Viva 360 IA — paquete sin conexión',
        'version': huella.hexdigest()[:12],
        'generado': time.strftime('%Y-%m-%dT%H:%M:%S'),
        'total_archivos': len(lista),
        'total_bytes': total,
        'total_mb': round(total / 1e6, 1),
        'por_carpeta_mb': {k: round(v / 1e6, 2) for k, v in sorted(por_carpeta.items())},
        'nota': 'Rutas relativas a la raíz de la app. Se precargan con cache.addAll o en lotes. '
                'Pyodide, VIVA IA, rutas OSRM, clima y sismos en vivo NO se incluyen: necesitan internet.',
        'archivos': lista,
    }
    destino = RAIZ / 'offline-manifest.json'
    destino.write_text(json.dumps(salida, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{destino.name}: {len(lista)} archivos, {total / 1e6:.1f} MB')
    for k, v in salida['por_carpeta_mb'].items():
        print(f'  {k:10s} {v:7.2f} MB')
    if usados:
        print('  complementos three usados:', ', '.join(sorted(usados)))


if __name__ == '__main__':
    main()
