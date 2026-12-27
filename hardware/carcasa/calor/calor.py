"""Estima cuánto calienta el ESP32 al sensor morado dentro de la caja v0.6. Es un cálculo, no una medición.

Divide la caja en cubitos (1 x 1 x 0,5 mm) y resuelve el equilibrio térmico: por dónde se va el calor
y a qué temperatura queda cada parte. Coordenadas de la carcasa en mm. Uso: python calor.py
"""
import sys

import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import cg

W, D, H, CX, R = 94.0, 69.0, 30.0, -4.5, 12.0
LINKS = ("placa", "tira hembra", "aire")


def solve(power, k_air, h_out, vent, k_pcb, divider=True, slits=True, dx=1.0, dz=0.5):
    """Devuelve grados por encima del cuarto: sensor, aire de su cámara, ESP32, y el balance de energía."""
    x = np.arange(CX - W / 2 + dx / 2, CX + W / 2, dx)
    y = np.arange(-D / 2 + dx / 2, D / 2, dx)
    z = np.arange(dz / 2, H, dz)
    X, Y, Z = np.meshgrid(x, y, z, indexing="ij")

    def rounded(inset):
        r = R - inset
        qx = np.maximum(abs(X - CX) - (W / 2 - inset - r), 0)
        qy = np.maximum(abs(Y) - (D / 2 - inset - r), 0)
        return qx**2 + qy**2 <= r * r

    def box(cx, cy, sx, sy, z0, z1):
        return (abs(X - cx) <= sx / 2) & (abs(Y - cy) <= sy / 2) & (Z >= z0) & (Z <= z1)

    inside = rounded(0)
    cavity = rounded(2.5) & (Z > 2.5) & (Z < 27.5)
    k = np.where(cavity, k_air, 0.2)  # PETG macizo: 0,2 W/m·K
    # Postes y pared que separa la cámara.
    for px, py in ((-33, -24), (33, -24), (-33, 14), (33, 14)):
        k[(np.hypot(X - px, Y - py) <= 4) & cavity] = 0.2
    if divider:
        k[box(-33, 0, 1.2 if dx <= 1.2 else dx, 64, 2.5, 27.5) & cavity] = 0.2
    # Aberturas: rejillas de arriba y de abajo, y ranuras de la cámara.
    k[box(CX, 4, 46, 2, 27.5, 30) | box(CX, -4, 46, 2, 27.5, 30) | box(CX, 12, 46, 2, 27.5, 30)] = k_air
    for sy in (-16, -8, 0, 8, 16):
        k[box(0, sy, 28, 2, 0, 2.5)] = k_air
    if slits:
        for i in range(7):
            k[box(-50, -13.5 + 3 * i, 5, 1.4, 9, 22)] = k_air
        for i in range(5):
            k[box(-43, -13 + 4.5 * i, 9, 2, 0, 2.5)] = k_air
    kz = k.copy()
    pcb = box(0, 0, 78, 62, 6.5, 8.1) & cavity
    k[pcb] = k_pcb
    kz[pcb] = 0.3
    esp = box(0, 4.15, 28.5, 51.7, 19.1, 20.7)
    k[esp] = 12.0  # placa del ESP32 con planos de cobre
    kz[esp] = 0.4
    chip = box(0, -6, 15.8, 17.6, 20.7, 23.8)
    k[chip] = kz[chip] = 5.0
    pins = box(-12.7, 1.92, 2.5, 38.1, 8.1, 19.1) | box(12.7, 1.92, 2.5, 38.1, 8.1, 19.1)
    k[pins], kz[pins] = 0.25, 7.0  # 30 pines de latón dentro de plástico
    mod = box(-40.7, -4.5, 12.7, 10.4, 19.1, 20.7)
    k[mod], kz[mod] = 6.0, 0.4
    link = box(-35.5, -4.5, 2.5, 10.2, 8.1, 19.1)
    k[link], kz[link] = 0.25, 7.0  # los 4 pines del sensor

    n = X.size
    idx = np.arange(n).reshape(X.shape)
    m = 1e-3
    rows, cols, vals = [], [], []
    diag = np.zeros(n)
    face = ((0, k, dx * dz * m, dx * m), (1, k, dx * dz * m, dx * m), (2, kz, dx * dx * m * m, dz * m))
    for ax, kk, area, step in face:
        if ax < 2:
            area *= m
        a, b = [slice(None)] * 3, [slice(None)] * 3
        a[ax], b[ax] = slice(None, -1), slice(1, None)
        a, b = tuple(a), tuple(b)
        both = inside[a] & inside[b]
        g = (2 * kk[a] * kk[b] / (kk[a] + kk[b]) * area / step)[both]
        i, j = idx[a][both], idx[b][both]
        rows += [i, j]
        cols += [j, i]
        vals += [-g, -g]
        np.add.at(diag, i, g)
        np.add.at(diag, j, g)
        # Caras que dan al cuarto: pierden calor por aire y radiación. Debajo de la caja, la mitad.
        for s, first in ((a, True), (b, False)):
            other = b if first else a
            edge = inside[s] & ~inside[other]
            np.add.at(diag, idx[s][edge], h_out * area)
        lo, hi = np.take(idx, 0, ax), np.take(idx, -1, ax)
        diag[lo[inside.ravel()[lo]]] += (h_out / 2 if ax == 2 else h_out) * area
        diag[hi[inside.ravel()[hi]]] += h_out * area
    # Aire que entra y sale por las rejillas, en W por grado.
    main = cavity & (X > -32.4) & (k == k_air)
    room = cavity & (X < -33.6) & (k == k_air)
    diag[idx[main]] += vent[0] / main.sum()
    if slits:
        diag[idx[room]] += vent[1] / room.sum()
    q = np.zeros(n)
    q[idx[chip]] += 0.75 * power / chip.sum()  # el resto sale del regulador y el chip USB
    reg = box(0, 20, 16, 10, 19.1, 20.7)
    q[idx[reg]] += 0.25 * power / reg.sum()
    keep = inside.ravel()
    new = np.cumsum(keep) - 1
    r, c, v = new[np.concatenate(rows)], new[np.concatenate(cols)], np.concatenate(vals)
    d = diag[keep]
    A = coo_matrix((v, (r, c)), shape=(d.size, d.size)).tocsr() + diags(d)
    t, info = cg(A, q[keep], rtol=1e-7, maxiter=6000, M=diags(1 / d))
    T = np.zeros(n)
    T[keep] = t
    out = (A @ np.ones(d.size)) @ t  # calor que sale al cuarto
    T = T.reshape(X.shape)
    return T[mod].mean(), T[room].mean(), T[chip].max(), out / power, info, (x, y, z, T)


# (potencia W, aire interior W/m·K, pérdida exterior W/m²·K, ventilación W/°C [ESP32, sensor], placa W/m·K)
CASES = {
    "favorable": (0.30, 0.08, 11.0, (0.010, 0.006), 1.0),
    "esperado": (0.45, 0.10, 9.0, (0.005, 0.003), 1.8),
    "desfavorable": (0.65, 0.13, 7.0, (0.0, 0.0), 2.6),
}
RUNS = [(n, c, {}) for n, c in CASES.items()]
RUNS += [("esperado, sin pared", CASES["esperado"], {"divider": False}),
         ("esperado, sin ranuras del sensor", CASES["esperado"], {"slits": False}),
         ("esperado, malla de 1,5 mm (control)", CASES["esperado"], {"dx": 1.5, "dz": 0.75})]

if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    with ProcessPoolExecutor(3) as ex:
        jobs = [ex.submit(solve, *c, **kw) for _, c, kw in RUNS]
        print(f"{'caso':38} sensor  cámara  ESP32  balance   (°C por encima del cuarto)")
        for (name, _, _), job in zip(RUNS, jobs):
            s, a, e, bal, info, field = job.result()
            print(f"{name:38} {s:5.2f}  {a:5.2f}  {e:5.1f}  {bal:6.3f} {'' if info == 0 else 'NO CONVERGE'}")
            if name == "esperado":
                np.savez_compressed(sys.argv[1], x=field[0], y=field[1], z=field[2], T=field[3]) if len(sys.argv) > 1 else None
