"""Genera brisa-una-cara.kicad_pcb desde diseno.py (Python de KiCad). Todo el cobre va abajo."""
import sys
import uuid
from pathlib import Path

import pcbnew

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from diseno import ESP_LEFT, ESP_RIGHT, HOLE_FP, HOLE_PLACE, OUTLINE, PARTS, PLACE, TRACKS  # noqa: E402

FP_DIR = Path(pcbnew.__file__).parents[3] / "share" / "kicad" / "footprints"
OUT = HERE / "brisa-una-cara.kicad_pcb"
MM = pcbnew.FromMM

board = pcbnew.BOARD()
board.SetCopperLayerCount(2)  # KiCad no baja de 2; la capa de arriba queda vacía
nets = {}


def at(x, y):
    return pcbnew.VECTOR2I(MM(x), MM(y))


def net(name, local=True):
    full = "/" + name if local else name
    if full not in nets:
        nets[full] = pcbnew.NETINFO_ITEM(board, full)
        board.Add(nets[full])
    return nets[full]


def text(content, x, y, size=0.9, angle=0, layer=pcbnew.F_SilkS, thickness=0.15):
    t = pcbnew.PCB_TEXT(board)
    t.SetText(content)
    t.SetLayer(layer)
    t.SetPosition(at(x, y))
    t.SetTextSize(pcbnew.VECTOR2I(MM(size), MM(size)))
    t.SetTextThickness(MM(thickness))
    t.SetTextAngleDegrees(angle)
    t.SetMirrored(layer == pcbnew.B_Cu)
    board.Add(t)


def line(a, b, layer, width):
    s = pcbnew.PCB_SHAPE(board, pcbnew.SHAPE_T_SEGMENT)
    s.SetLayer(layer)
    s.SetStart(at(*a))
    s.SetEnd(at(*b))
    s.SetWidth(MM(width))
    board.Add(s)


for ref, (_symbol, value, name, pin_nets, dnp, desc) in PARTS.items():
    x, y, angle = PLACE[ref]
    fp = pcbnew.FootprintLoad(str(HERE / "brisa.pretty"), name)
    fp.SetFPID(pcbnew.LIB_ID("brisa", name))
    fp.SetReference(ref)
    fp.SetValue(value)
    fp.SetPosition(at(x, y))
    fp.SetOrientationDegrees(angle)
    fp.SetPath(pcbnew.KIID_PATH("/" + str(uuid.uuid5(uuid.NAMESPACE_URL, "brisa/" + ref))))
    fp.SetField("Description", desc)
    fp.SetDNP(dnp)
    fp.Reference().SetVisible(False)
    board.Add(fp)
    for pad in fp.Pads():
        n = pad.GetNumber()
        if pin_nets.get(n):
            pad.SetNet(net(pin_nets[n]))
        else:
            pad.SetNet(net(f"unconnected-({ref}-Pin_{n}-Pad{n})", local=False))

for ref, (x, y) in HOLE_PLACE.items():
    lib, name = HOLE_FP.split(":")
    fp = pcbnew.FootprintLoad(str(FP_DIR / f"{lib}.pretty"), name)
    fp.SetFPIDAsString(HOLE_FP)
    fp.SetReference(ref)
    fp.SetValue("M3")
    fp.SetPosition(at(x, y))
    fp.SetBoardOnly(True)
    fp.Reference().SetVisible(False)
    board.Add(fp)

for a, b in zip(OUTLINE, OUTLINE[1:] + OUTLINE[:1]):
    line(a, b, pcbnew.Edge_Cuts, 0.1)

# Contorno real del ESP32 (medido en la foto): sobresale 5,8 mm por la antena y 10,3 por el USB.
esp = [(24.75, 1.0), (53.25, 1.0), (53.25, 52.7), (24.75, 52.7)]
for a, b in zip(esp, esp[1:] + esp[:1]):
    line(a, b, pcbnew.Dwgs_User, 0.15)

for name, width, points in TRACKS:
    for a, b in zip(points, points[1:]):
        t = pcbnew.PCB_TRACK(board)
        t.SetStart(at(*a))
        t.SetEnd(at(*b))
        t.SetWidth(MM(width))
        t.SetLayer(pcbnew.B_Cu)
        t.SetNet(net(name))
        board.Add(t)

# ── Letras (si el taller no imprime serigrafía, sirven igual en la hoja de armado) ──
LABELS = [
    ("VIN", 7.2, 39.3, 0), ("GND", 7.2, 36.8, 0), ("SCL", 7.2, 34.2, 0), ("SDA", 7.2, 31.7, 0), ("J4 sensor morado", 9.0, 29.2, 0),
    ("DATA", 57.2, 10.9, 0), ("3V3", 70.4, 8.0, 0), ("J5 SONDA", 63.7, 15.6, 0), ("GND medio", 63.2, 17.2, 0),
    ("R4 4k7", 63.77, 12.6, 0), ("R1 470", 14.08, 37.9, 0), ("R2 10k", 14.08, 40.95, 0),
    ("Q1 2N2222A", 8.0, 46.4, 0), ("D1 LED IR", 16.0, 60.6, 0), ("K", 11.9, 50.5, 0), ("A", 20.1, 50.5, 0),
    ("GND", 64.6, 26.4, 0), ("5V", 59.0, 30.4, 0), ("3V3", 71.0, 34.4, 0),
    ("C2 100uF", 60.75, 43.0, 0), ("R3 47", 50.38, 51.0, 0), ("C1 100nF", 63.0, 51.6, 0),
    ("U1", 59.0, 59.8, 0),
]
for content, x, y, angle in LABELS:
    text(content, x, y, 0.9, angle)
for names, x in ((ESP_LEFT, 29.6), (ESP_RIGHT, 48.4)):
    for i, name in enumerate(names):
        text(name, x, 46.86 - 2.54 * i, 0.9)
text("USB (atrás)", 39.0, 3.0, 1.0)
text("BRISA v0.5", 39.0, 22.0, 1.6, thickness=0.25)
text("Damián Vargas", 39.0, 26.0, 1.1)
text("2026", 39.0, 28.0, 1.1)
text("dvargas-ai/smart-ac-ir", 39.0, 30.0, 0.9)
text("antena", 39.0, 50.0, 1.0)
text("FRENTE", 39.0, 58.0, 1.6, thickness=0.25)
# En el cobre: si se lee al derecho mirando las pistas, la placa no salió en espejo.
text("BRISA v0.5", 38.0, 27.0, 2.0, layer=pcbnew.B_Cu, thickness=0.5)
text("COBRE", 38.0, 32.0, 2.2, layer=pcbnew.B_Cu, thickness=0.5)

pcbnew.SaveBoard(str(OUT), board)
print(OUT.name, len(board.GetFootprints()), "huellas,", len(nets), "redes")
