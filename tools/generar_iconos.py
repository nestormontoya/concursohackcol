"""Genera los iconos de la app instalable (PWA) a partir del logo vectorial de index.html.

Dibujo propio (sin imágenes de terceros): aro con degradado turquesa→violeta, cordillera,
río y sol, sobre el fondo oscuro de la app. Uso:  python tools/generar_iconos.py
Salida: img/icono-192.png, img/icono-512.png (purpose any) e img/icono-mascara-512.png
(purpose maskable: el dibujo cabe en el 80 % central, zona segura de Android).
"""
from pathlib import Path
from PIL import Image, ImageDraw

RAIZ = Path(__file__).resolve().parent.parent
FONDO = (11, 22, 32, 255)
A, B = (45, 212, 191), (167, 139, 250)


def mezcla(t):
    return tuple(round(A[i] + (B[i] - A[i]) * t) for i in range(3)) + (255,)


def dibujar(lado, escala_dibujo=1.0, esquinas=True):
    s = 4  # superposición x4 para bordes suaves
    n = lado * s
    img = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = int(n * 0.22) if esquinas else 0
    d.rounded_rectangle([0, 0, n - 1, n - 1], radius=r, fill=FONDO)
    # Sistema del logo: viewBox 48×48 centrado.
    k = n * escala_dibujo / 48
    o = (n - 48 * k) / 2
    P = lambda x, y: (o + x * k, o + y * k)
    # Montañas con degradado diagonal (franjas verticales).
    capa = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    dc = ImageDraw.Draw(capa)
    for i in range(n):
        dc.line([(i, 0), (i, n)], fill=mezcla(i / n))
    masc = Image.new('L', (n, n), 0)
    ImageDraw.Draw(masc).polygon([P(6, 32), P(17, 19), P(24, 27), P(31, 16), P(42, 32)], fill=235)
    img.paste(capa, (0, 0), masc)
    # Aro (circunferencia r = 22, trazo 3) con el mismo degradado.
    masc = Image.new('L', (n, n), 0)
    dm = ImageDraw.Draw(masc)
    dm.ellipse([P(2, 2), P(46, 46)], outline=255, width=max(1, int(3 * k)))
    img.paste(capa, (0, 0), masc)
    # Río ondulado.
    pts = []
    for j in range(0, 65):
        x = 8 + 32 * j / 64
        import math
        y = 36 - 2.2 * math.sin((x - 8) / 16 * 2 * math.pi)
        pts.append(P(x, y))
    d.line(pts, fill=(56, 189, 248, 255), width=max(1, int(2.6 * k)), joint='curve')
    # Sol.
    d.ellipse([P(30.5, 7.5), P(37.5, 14.5)], fill=(251, 191, 36, 255))
    return img.resize((lado, lado), Image.LANCZOS)


def main():
    (RAIZ / 'img').mkdir(exist_ok=True)
    dibujar(192, 0.86).save(RAIZ / 'img' / 'icono-192.png')
    dibujar(512, 0.86).save(RAIZ / 'img' / 'icono-512.png')
    dibujar(512, 0.66, esquinas=False).save(RAIZ / 'img' / 'icono-mascara-512.png')
    print('Iconos generados en', RAIZ / 'img')


if __name__ == '__main__':
    main()
