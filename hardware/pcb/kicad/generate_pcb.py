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

# Reference labels moved where they don't overlap other silkscreen.
REF_LABEL = {"R1": (44.0, 47.0, 90), "R2": (48.4, 39.9, 0), "R5": (15.5, 47.0, 90), "D1": (39.9, 79.5, 0)}
for fp in board.GetFootprints():
    if fp.GetReference() in REF_LABEL:
        x, y, a = REF_LABEL[fp.GetReference()]
        fp.Reference().SetPosition(pcbnew.VECTOR2I(MM(x), MM(y)))
        fp.Reference().SetTextAngleDegrees(a)

for ref in HOLES:
    x, y = HOLE_PLACE[ref]
    footprint(FP["HOLE"], ref, "M3", x, y).SetBoardOnly(True)  # not in the schematic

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

# Silkscreen notes for whoever solders it.
for text, x, y, size in [
    ("BRISA v0.1", 18, 77.0, 1.5),
    ("USB del ESP32 aqui", 12, 25, 1.0),
    ("antena fuera de la placa ->", 33, 25, 1.0),
    ("LED IR: apunta al aire ->", 20, 81.5, 0.9),
]:
    t = pcbnew.PCB_TEXT(board)
    t.SetText(text)
    t.SetLayer(pcbnew.F_SilkS)
    t.SetPosition(pcbnew.VECTOR2I(MM(x), MM(y)))
    t.SetTextSize(pcbnew.VECTOR2I(MM(size), MM(size)))
    t.SetTextThickness(MM(size * 0.15))
    board.Add(t)

pcbnew.ZONE_FILLER(board).Fill(board.Zones())
out = HERE / "brisa.kicad_pcb"
pcbnew.SaveBoard(str(out), board)

# Report pad positions of the ESP32 headers so the orientation can be checked.
for fp in board.GetFootprints():
    if fp.GetReference() in ("J1", "J2"):
        pads = {p.GetNumber(): p.GetPosition() for p in fp.Pads()}
        p1, p15 = pads["1"], pads["15"]
        print(fp.GetReference(), "pin1", pcbnew.ToMM(p1.x), pcbnew.ToMM(p1.y),
              "pin15", pcbnew.ToMM(p15.x), pcbnew.ToMM(p15.y))
print("brisa.kicad_pcb:", len(board.GetFootprints()), "huellas,", len(nets), "redes")
