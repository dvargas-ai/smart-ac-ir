"""Comprueba la placa de una cara midiendo el COBRE, no los nombres de las redes (Python de KiCad).

Sigue qué toca con qué en la cara de abajo (pads y pistas) y lo compara con las conexiones que
ya funcionan en la protoboard, escritas a mano desde docs/electronica/circuito-actual.md y
docs/bitacora/2026-12-23.md y 2026-12-24.md. Esta versión no lleva puentes de alambre.
"""
import sys
from pathlib import Path

import pcbnew

HERE = Path(__file__).parent
UNIDAS = [
    ("GPIO23 a la 470 Ω", "J1.1", "R1.1"), ("470 Ω a la base", "R1.2", "Q1.2"),
    ("10 kΩ de la base", "R2.1", "Q1.2"), ("10 kΩ a tierra", "R2.2", "J2.14"),
    ("Emisor a tierra", "Q1.1", "J2.14"), ("VIN a la 47 Ω", "J2.15", "R3.1"),
    ("47 Ω al ánodo (pata larga)", "R3.2", "D1.2"), ("Cátodo al colector", "D1.1", "Q1.3"),
    ("100 µF (+) a 5 V", "C2.1", "J2.15"), ("100 µF (−) a tierra", "C2.2", "J2.14"),
    ("Receptor OUT a GPIO27", "U1.1", "J2.10"), ("Receptor GND", "U1.2", "J1.14"),
    ("Receptor VCC a 3V3", "U1.3", "J1.15"), ("100 nF a tierra", "C1.1", "U1.2"),
    ("100 nF a VCC", "C1.2", "U1.3"), ("Los dos GND del ESP32", "J1.14", "J2.14"),
    ("SHT31 VIN a 3V3", "J4.1", "J1.15"), ("SHT31 GND", "J4.2", "J1.14"),
    ("SHT31 SCL a GPIO22", "J4.3", "J1.2"), ("SHT31 SDA a GPIO21", "J4.4", "J1.5"),
    ("Sonda GND (café)", "J5.2", "J1.14"), ("Sonda DATA (azul) a GPIO4", "J5.3", "J1.11"),
    ("Sonda 3V3 (naranja)", "J5.1", "J1.15"), ("4,7 kΩ a DATA", "R4.1", "J5.3"),
    ("4,7 kΩ a 3V3", "R4.2", "J1.15"), ("Prueba GND", "TP1.1", "J1.14"),
    ("Prueba 5 V", "TP2.1", "J2.15"), ("Prueba 3V3", "TP3.1", "J1.15"),
]
# Un punto de cada conexión distinta: ninguno puede tocar a otro.
SEPARADAS = {"5 V": "J2.15", "3,3 V": "J1.15", "GND": "J1.14", "GPIO23": "J1.1", "base": "Q1.2",
             "cátodo": "D1.1", "ánodo": "D1.2", "GPIO27": "J2.10", "GPIO22": "J1.2",
             "GPIO21": "J1.5", "GPIO4": "J1.11"}

board = pcbnew.LoadBoard(str(HERE / "brisa-una-cara.kicad_pcb"))
LAYER = pcbnew.B_Cu
items = [(f"{f.GetReference()}.{p.GetNumber()}", p) for f in board.GetFootprints() for p in f.Pads()
         if p.IsOnLayer(LAYER) and p.GetNumber()]
items += [(f"pista{i}", t) for i, t in enumerate(board.GetTracks()) if t.IsOnLayer(LAYER)]
items += [(f"letra{i}", d) for i, d in enumerate(board.GetDrawings()) if d.IsOnLayer(LAYER)]
shapes = [(name, it.GetEffectiveShape(LAYER)) for name, it in items]
parent = {name: name for name, _ in shapes}


def root(a):
    while parent[a] != a:
        a = parent[a]
    return a


for i, (a, sa) in enumerate(shapes):
    for b, sb in shapes[i + 1:]:
        if sa.Collide(sb, 0):
            parent[root(a)] = root(b)

fails = 0


def check(ok, desc):
    global fails
    fails += not ok
    print("  OK " if ok else "  MAL", desc)


print("Conexiones que debe tener:")
for desc, a, b in UNIDAS:
    check(root(a) == root(b), f"{desc} ({a}–{b})")
print("Separaciones:")
names = list(SEPARADAS)
for i, a in enumerate(names):
    choques = [b for b in names[i + 1:] if root(SEPARADAS[a]) == root(SEPARADAS[b])]
    if i < len(names) - 1:
        check(not choques, f"{a} no toca a ninguna de las siguientes" + (f": choca con {choques}" if choques else ""))
usados = {root(p) for p in SEPARADAS.values()}
libres = [n for n, _ in shapes if n.startswith(("J1.", "J2.")) and root(n) not in usados]
check(len(libres) == 30 - 9 and len({root(n) for n in libres}) == len(libres),
      f"{len(libres)} pines libres del ESP32, sueltos y sin tocarse")
check(all(t.GetLayer() == LAYER for t in board.GetTracks()), "Todas las pistas en la cara de abajo, sin vías")
check(not any(f.GetReference().startswith("JP") for f in board.GetFootprints()), "Sin puentes de alambre")
# Sitios que exige la carcasa (hardware/carcasa/README.md): origen al centro, y hacia atrás, en mm.
CAJA = {"J1.1": (-12.7, -15.86), "J1.15": (-12.7, 19.7), "J2.1": (12.7, -15.86), "J2.15": (12.7, 19.7),
        "D1.1": (-24.27, -19.5), "D1.2": (-21.73, -19.5), "U1.1": (11.46, -27), "U1.3": (16.54, -27),
        "H1": (-33, 14), "H2": (33, 14), "H3": (-33, -24), "H4": (33, -24)}
pads = {}
for f in board.GetFootprints():
    for p in f.Pads():
        q = p.GetPosition()
        xy = (pcbnew.ToMM(q.x) - 39, 31 - pcbnew.ToMM(q.y))
        pads[f"{f.GetReference()}.{p.GetNumber()}"] = xy
        if f.GetReference().startswith("H"):
            pads[f.GetReference()] = xy
off = {k: pads[k] for k, v in CAJA.items() if max(abs(pads[k][0] - v[0]), abs(pads[k][1] - v[1])) > 0.05}
check(not off, f"ESP32, LED, receptor y tornillos calzan con la carcasa {off or ''}")
mid = (pads["J5.1"][0] + pads["J5.3"][0]) / 2
check(abs(mid - 23.5) < 0.05, "Enchufe J5 centrado en su entrada de la carcasa")
# El sensor morado cuelga fuera de la placa: VIN hacia el frente y SDA hacia atrás.
want = {"J4.1": (-35.5, -8.31), "J4.4": (-35.5, -0.69)}
check(all(max(abs(pads[k][0] - x), abs(pads[k][1] - y)) < 0.05 for k, (x, y) in want.items()),
      "Tira J4 del sensor morado en su cámara de la carcasa")

print("RESULTADO:", "todo coincide" if not fails else f"{fails} problemas")
sys.exit(bool(fails))
