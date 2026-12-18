"""Generate brisa.kicad_pcb (placement, nets, outline, holes and ground plane) from diseno.py.

Tracks come from diseno.TRACKS; BRISA_STAGE=n draws only stages 1..n (to show the routing step by step).
Run with KiCad's bundled Python:
    "C:/Users/.../KiCad/10.0/bin/python.exe" generate_pcb.py
"""
import os
import sys
import uuid
from pathlib import Path

import pcbnew

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from diseno import BOARD, FP, HOLE_PLACE, HOLES, PARTS, PLACE, TRACKS  # noqa: E402

STAGE = int(os.environ.get("BRISA_STAGE", "4"))  # hasta qué etapa de pistas dibujar

FP_DIR = Path(os.environ.get("KICAD10_FOOTPRINT_DIR",
              Path(pcbnew.__file__).parents[3] / "share" / "kicad" / "footprints"))
MM = pcbnew.FromMM

board = pcbnew.BOARD()
board.SetCopperLayerCount(2)
settings = board.GetDesignSettings()
settings.m_CopperEdgeClearance = MM(0.5)


nets: dict[str, pcbnew.NETINFO_ITEM] = {}


def net(name: str, local: bool = True) -> pcbnew.NETINFO_ITEM:
    # Labels in the schematic are local to the root sheet, so KiCad names those nets "/NAME".
    full = "/" + name if local else name
    if full not in nets:
        nets[full] = pcbnew.NETINFO_ITEM(board, full)
        board.Add(nets[full])
    return nets[full]


def symbol_uuid(ref: str) -> str:
    """Same deterministic UUID that generate_schematic.py gives each symbol (links board and schematic)."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, "brisa/" + ref))


def footprint(fpid: str, ref: str, value: str, x: float, y: float, angle: float = 0):
    lib, name = fpid.split(":")
    fp = pcbnew.FootprintLoad(str(FP_DIR / f"{lib}.pretty"), name)
    fp.SetReference(ref)
    fp.SetValue(value)
    fp.SetPosition(pcbnew.VECTOR2I(MM(x), MM(y)))
    fp.SetOrientationDegrees(angle)
    fp.SetFPIDAsString(fpid)
    board.Add(fp)
    return fp


for ref, (_lib_id, value, fpid, pin_nets, dnp, desc) in PARTS.items():
    x, y, angle = PLACE[ref]
    fp = footprint(fpid, ref, value, x, y, angle)
    fp.SetPath(pcbnew.KIID_PATH("/" + symbol_uuid(ref)))
    fp.SetField("Description", desc)
    if dnp:
        fp.SetDNP(True)
    for pad in fp.Pads():
        name = pin_nets.get(pad.GetNumber())
        if name:
            pad.SetNet(net(name))
        elif ref in ("J1", "J2"):
            # Unused ESP32 pin: same name KiCad gives it in the schematic (marked with an X there).
            pad.SetNet(net(f"unconnected-({ref}-Pin_{pad.GetNumber()}-Pad{pad.GetNumber()})", local=False))

# Silkscreen labels: reference + value for every part, so soldering needs no other document.
# (ref, x, y, angle). The KiCad reference field is hidden and replaced by this text.
PART_LABEL = {
    "R1": ("R1 470Ω", 44.0, 47.08, 90), "R2": ("R2 10k", 48.4, 47.08, 90),
    "R3": ("R3 47Ω", 28.92, 70.5, 0), "R4": ("R4 4k7", 18.6, 47.08, 90),
    "R5": ("R5 4k7", 15.5, 47.08, 90),
    "C1": ("C1 100nF", 34.2, 50.5, 90), "C2": ("C2 100µF", 19.6, 63.4, 0),
    "U1": ("U1 VS1838B", 26.5, 51.4, 0), "Q1": ("Q1 2N2222A", 44.0, 62.0, 0),
    "D1": ("D1 LED IR", 41.6, 80.0, 90), "J3": ("J3 cable", 42.6, 74.0, 0),
    "J4": ("J4 SHT31", 38.92, 52.8, 0), "J5": ("J5 DS18B20", 8.0, 58.4, 0),
    "TP1": ("GND", 28.0, 62.4, 0), "TP2": ("5V", 14.0, 68.4, 0), "TP3": ("3V3", 34.0, 62.4, 0),
}
# Pin names next to the connectors.
PIN_LABEL = [
    ("3V3", 10.4, 54.24, 90), ("DATA", 10.4, 49.16, 90), ("GND", 10.4, 44.08, 90),  # J5
    ("SDA", 36.0, 42.0, 0), ("SCL", 36.0, 44.54, 0), ("GND", 36.0, 47.08, 0), ("3V3", 36.0, 49.62, 0),  # J4
]


def silk(text, x, y, size=0.8, angle=0):
    t = pcbnew.PCB_TEXT(board)
    t.SetText(text)
    t.SetLayer(pcbnew.F_SilkS)
    t.SetPosition(pcbnew.VECTOR2I(MM(x), MM(y)))
    t.SetTextSize(pcbnew.VECTOR2I(MM(size), MM(size)))
    t.SetTextThickness(MM(max(0.12, size * 0.15)))
    t.SetTextAngleDegrees(angle)
    board.Add(t)


for fp in board.GetFootprints():
    ref = fp.GetReference()
    if ref in PART_LABEL:
        text, x, y, a = PART_LABEL[ref]
        fp.Reference().SetVisible(False)
        silk(text, x, y, 0.8, a)
    elif ref in ("J1", "J2"):
        fp.Reference().SetVisible(False)
for text, x, y, a in PIN_LABEL:
    silk(text, x, y, 0.8, a)

# ESP32 pin names, printed under the module (visible while soldering the sockets).
from diseno import ESP_LEFT, ESP_RIGHT  # noqa: E402
for names, row_y, label_y in ((ESP_LEFT, 38.0, 34.6), (ESP_RIGHT, 12.6, 16.0)):
    for n, name in enumerate(names):
        silk(name, 44.0 - 2.54 * n, label_y, 0.8, 90)

for ref in HOLES:
    x, y = HOLE_PLACE[ref]
    hole = footprint(FP["HOLE"], ref, "M3", x, y)
    hole.SetBoardOnly(True)  # not in the schematic
    hole.Reference().SetVisible(False)

# Board outline with rounded look kept simple: a rectangle on Edge.Cuts.
w, h = BOARD
corners = [(0, 0), (w, 0), (w, h), (0, h)]
for (x1, y1), (x2, y2) in zip(corners, corners[1:] + corners[:1]):
    seg = pcbnew.PCB_SHAPE(board)
    seg.SetShape(pcbnew.SHAPE_T_SEGMENT)
    seg.SetLayer(pcbnew.Edge_Cuts)
    seg.SetStart(pcbnew.VECTOR2I(MM(x1), MM(y1)))
    seg.SetEnd(pcbnew.VECTOR2I(MM(x2), MM(y2)))
    seg.SetWidth(MM(0.1))
    board.Add(seg)

for stage, name, width, points in TRACKS:
    if stage > STAGE:
        continue
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        track = pcbnew.PCB_TRACK(board)
        track.SetStart(pcbnew.VECTOR2I(MM(x1), MM(y1)))
        track.SetEnd(pcbnew.VECTOR2I(MM(x2), MM(y2)))
        track.SetWidth(MM(width))
        track.SetLayer(pcbnew.F_Cu)
        track.SetNet(net(name))
        board.Add(track)

# Ground plane on the bottom layer: every GND pad connects to it automatically.
zone = pcbnew.ZONE(board)
zone.SetLayer(pcbnew.B_Cu)
zone.SetNet(net("GND"))
outline = zone.Outline()
outline.NewOutline()
for x, y in [(0.3, 0.3), (w - 0.3, 0.3), (w - 0.3, h - 0.3), (0.3, h - 0.3)]:
    outline.Append(MM(x), MM(y))
zone.SetLocalClearance(MM(0.4))
zone.SetMinThickness(MM(0.25))
board.Add(zone)

# Titles and notes for whoever solders it.
silk("BRISA v0.1", 18.0, 73.8, 1.6)
silk("Damián Vargas · 2026", 18.0, 76.6, 1.0)
silk("github.com/dvargas-ai/smart-ac-ir", 18.0, 78.8, 0.8)
silk("LED IR: apunta al aire ->", 19.0, 81.6, 0.8)
silk("<- USB del ESP32", 13.0, 25.0, 0.9)
silk("antena fuera ->", 37.0, 25.0, 0.9)
silk("J1", 46.6, 38.0, 0.8)
silk("J2", 46.6, 12.6, 0.8)

pcbnew.ZONE_FILLER(board).Fill(board.Zones())
out = HERE / "brisa.kicad_pcb"
pcbnew.SaveBoard(str(out), board)

# Solder mask color: only a preview for the 3D view (the real color is chosen when ordering).
# The Python API does not expose the stackup, so it is written into the file directly.
MASK = os.environ.get("BRISA_MASK", "Blue")
STACKUP = (
    '(stackup (layer "F.SilkS" (type "Top Silk Screen") (color "White"))'
    f' (layer "F.Mask" (type "Top Solder Mask") (color "{MASK}") (thickness 0.01))'
    ' (layer "F.Cu" (type "copper") (thickness 0.035))'
    ' (layer "dielectric 1" (type "core") (thickness 1.51) (material "FR4") (epsilon_r 4.5) (loss_tangent 0.02))'
    ' (layer "B.Cu" (type "copper") (thickness 0.035))'
    f' (layer "B.Mask" (type "Bottom Solder Mask") (color "{MASK}") (thickness 0.01))'
    ' (layer "B.SilkS" (type "Bottom Silk Screen") (color "White"))'
    ' (copper_finish "HAL SnPb") (dielectric_constraints no))'
)
text = out.read_text(encoding="utf-8")
if "(stackup" not in text:
    out.write_text(text.replace("(setup", "(setup\n\t\t" + STACKUP, 1), encoding="utf-8")

# Report pad positions of the ESP32 headers so the orientation can be checked.
for fp in board.GetFootprints():
    if fp.GetReference() in ("J1", "J2"):
        pads = {p.GetNumber(): p.GetPosition() for p in fp.Pads()}
        p1, p15 = pads["1"], pads["15"]
        print(fp.GetReference(), "pin1", pcbnew.ToMM(p1.x), pcbnew.ToMM(p1.y),
              "pin15", pcbnew.ToMM(p15.x), pcbnew.ToMM(p15.y))
print("brisa.kicad_pcb:", len(board.GetFootprints()), "huellas,", len(nets), "redes")
