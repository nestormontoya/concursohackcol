"""
Trazado de rayos sísmicos P y S en una Tierra esférica por capas (para «La Tierra en corte»).

Cómo correrlo (desde la carpeta del proyecto):
    python tools/3d/trazar_rayos.py
Salida: assets/3d/rayos_tierra.json (lo lee js/lab3d.js).

Modelo (simplificado, velocidades aproximadas a PREM, Dziewonski y Anderson 1981):
    capa           radio externo (km)  P (km/s)       S (km/s)
    corteza        6371                6,5            3,7         (35 km de espesor, continental)
    manto          6336                8,0 → 13,7     4,5 → 7,3   (tabla por profundidades con los
                                                                   saltos de 410 y 660 km, interpolada)
    núcleo externo 3480                8,06 → 10,36   no hay (líquido)
    núcleo interno 1221                11,03 → 11,26  (S no se traza)
Profundidades de las discontinuidades: Moho 35 km, núcleo 2891 km, núcleo interno 5150 km.

Método: en una esfera, el parámetro del rayo p = r·sen(i)/v se conserva (ley de Snell esférica).
Con η(r) = r/v(r), cada rayo baja hasta el radio de retorno donde η = p y sube simétrico.
    dθ/dr = p / ( r·√(η² − p²) )      dT/dr = η² / ( r·√(η² − p²) )
Se integra numéricamente (regla del punto medio, paso 0,25 km; el último tramo antes del
retorno, de forma analítica para evitar la singularidad 1/√(η² − p²)). Las ondas S que tocan el
núcleo líquido no siguen (no hay S en líquidos): de ahí la zona de sombra de S.
Comprobación independiente: el último rayo P que roza el núcleo y el rayo PKP de menor
distancia fijan la sombra de P; deben salir cerca de 100°–145° (valor clásico 104°–140°).
"""
import json
import math
import os

import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
R = 6371.0
R_MOHO = R - 35.0
R_CMB = 3480.0   # 6371 − 2891
R_ICB = 1221.0   # 6371 − 5150


# Manto: profundidad (km), Vp, Vs — valores APROXIMADOS a PREM, escritos de memoria y redondeados
# (no se copiaron de la tabla publicada); bastan para un modelo educativo de las sombras.
MANTO = np.array([
    [35, 8.04, 4.48], [220, 8.03, 4.44], [400, 8.91, 4.77], [410, 9.13, 4.93],
    [660, 10.20, 5.57], [670, 10.75, 5.95], [1000, 11.42, 6.38], [1500, 12.07, 6.65],
    [2000, 12.64, 6.89], [2500, 13.21, 7.10], [2741, 13.68, 7.27], [2891, 13.72, 7.26]])


def vel(r, onda):
    """Velocidad en km/s a radio r (km). None si la onda no se propaga ahí."""
    if r > R_MOHO:
        return 6.5 if onda == 'P' else 3.7
    if r > R_CMB:
        z = R - r
        col = 1 if onda == 'P' else 2
        return float(np.interp(z, MANTO[:, 0], MANTO[:, col]))
    if onda == 'S':
        return None
    if r > R_ICB:
        x = r / R  # polinomio de PREM para Vp en el núcleo externo (8,06 km/s arriba, 10,36 abajo)
        return 11.0487 - 4.0362 * x + 4.8023 * x * x - 13.5732 * x ** 3
    return 11.03 + 0.23 * (1 - r / R_ICB)


def trazar(p, onda, paso=0.25):
    """Baja desde la superficie; devuelve (camino [(θ°, r)], Δ°, T s, toca_nucleo)."""
    r = R
    theta = 0.0
    t = 0.0
    camino = [(0.0, R)]
    toca = False
    while r > 0:
        rm = r - paso / 2
        v = vel(rm, onda)
        if v is None:  # S llega al núcleo líquido: se detiene
            toca = True
            break
        eta = rm / v
        # ¿El punto de retorno (η = p) cae dentro de este paso? Entonces el último tramo se integra
        # analíticamente (η² − p² ≈ 2p·g·(r − rt)), porque la regla del punto medio diverge ahí.
        v0, v1 = vel(r - 1e-6, onda), vel(r - paso + 1e-6, onda)
        if v0 is not None and v1 is not None and (r - paso) / v1 <= p:
            eta0, eta1 = r / v0, (r - paso) / v1
            if eta0 <= p:
                break
            rt = r - (eta0 - p) / (eta0 - eta1) * paso
            g = (eta0 - p) / max(r - rt, 1e-9)
            k = 2 * math.sqrt(r - rt) / math.sqrt(2 * p * g)
            theta += p / r * k
            t += p * p / r * k
            r = rt
            break
        if eta <= p:
            break  # punto de retorno
        raiz = math.sqrt(eta * eta - p * p)
        theta += p / (rm * raiz) * paso
        t += eta * eta / (rm * raiz) * paso / 1.0
        r -= paso
        if abs(camino[-1][1] - r) >= 40 or abs(camino[-1][0] - math.degrees(theta)) >= 0.8:
            camino.append((math.degrees(theta), r))
    camino.append((math.degrees(theta), r))
    if toca:
        return camino, None, None, True
    # Subida simétrica
    th_ret = theta
    subida = [(2 * math.degrees(th_ret) - a, b) for a, b in reversed(camino[:-1])]
    total = camino + subida
    if abs(r - R_ICB) < 1.0:
        tipo = 'reflejo_ICB'  # se refleja en el núcleo interno (PKiKP): no es una PKP que gire en el líquido
    else:
        tipo = 'interno' if r < R_ICB else ('externo' if r < R_CMB else False)
    return total, math.degrees(2 * th_ret), 2 * t, tipo


def main():
    salida = {'meta': {
        'modelo': 'Tierra esférica por capas, velocidades aproximadas a PREM (simplificado)',
        'radios_km': {'tierra': R, 'moho': R_MOHO, 'nucleo_externo': R_CMB, 'nucleo_interno': R_ICB},
        'profundidades_km': {'moho': 35, 'nucleo_externo': 2891, 'nucleo_interno': 5150},
        'metodo': 'p = r·sen(i)/v constante; integración numérica de dθ/dr y dT/dr (paso 0,25 km)',
        'generado_por': 'tools/3d/trazar_rayos.py (numpy)'}, 'P': [], 'S': []}

    # Barrido fino del parámetro p para hallar las sombras
    def barrido(onda, pmin, pmax, n=700):
        return [(p, *trazar(p, onda, paso=1.0)[1:]) for p in np.linspace(pmin, pmax, n)]

    def plegar(d):
        d = d % 360
        return 360 - d if d > 180 else d

    bP = barrido('P', 1, 780)
    d_manto_max = max(d for p, d, t, n in bP if d is not None and not n)
    pkp = [plegar(d) for p, d, t, n in bP if n == 'externo']
    pkikp = [plegar(d) for p, d, t, n in bP if n == 'interno']
    bS = barrido('S', 100, 1400)
    d_s_max = max(d for p, d, t, n in bS if d is not None)
    print(f'P: último rayo del manto llega a {d_manto_max:.1f}°')
    print(f'PKP (solo núcleo externo): de {min(pkp):.1f}° a {max(pkp):.1f}°')
    print(f'PKIKP (cruza el núcleo interno): de {min(pkikp):.1f}° a {max(pkikp):.1f}°')
    print(f'S: último rayo que no toca el núcleo llega a {d_s_max:.1f}°')
    # La sombra de P va del último rayo del manto al PKP (solo núcleo externo) de menor distancia:
    # ese mínimo es la cáustica que cierra la sombra. Sin cortes ni ajustes: todo el barrido.
    salida['meta']['sombra_P_grados'] = [round(d_manto_max, 1), round(min(pkp), 1)]
    salida['meta']['PKP_todos_grados'] = [round(min(pkp), 1), round(max(pkp), 1)]
    salida['meta']['PKIKP_grados'] = [round(min(pkikp), 1), round(max(pkikp), 1)]
    salida['meta']['sombra_S_desde_grados'] = round(d_s_max, 1)
    salida['meta']['nota'] = ('Sombra clásica: P entre ~104° y ~140°, S más allá de ~104°. '
                              'Las ondas PKIKP (núcleo interno, Lehmann 1936) llegan débiles dentro de la sombra de P.')

    # Rayos para dibujar, elegidos por su parámetro p (s/rad)
    def rayos(onda, ps):
        lista = []
        for p in ps:
            cam, d, t, nuc = trazar(p, onda, paso=0.25)
            pts = [[round(a, 2), round(b, 1)] for a, b in cam]
            lista.append({'p': round(float(p), 1), 'delta': None if d is None else round(plegar(d), 2),
                          'delta_bruto': None if d is None else round(d, 2),
                          't_s': None if t is None else round(t, 1), 'nucleo': nuc, 'pts': pts})
        return lista

    pP = list(np.linspace(300, 760, 9)) + [268, 262] + [250, 230, 200, 160, 110, 60, 20]
    pS = list(np.linspace(520, 1350, 8)) + [500, 490, 470, 420, 340, 250]
    salida['P'] = rayos('P', pP)
    salida['S'] = rayos('S', pS)
    for r in salida['P'] + salida['S']:
        print('p', r['p'], 'Δ', r['delta'], 'T', r['t_s'], 'núcleo', r['nucleo'])
    ruta = os.path.join(RAIZ, 'assets', '3d', 'rayos_tierra.json')
    with open(ruta, 'w', encoding='utf-8') as fh:
        json.dump(salida, fh, ensure_ascii=False, separators=(',', ':'))
    print('Escrito', ruta, os.path.getsize(ruta), 'bytes')


if __name__ == '__main__':
    main()
