"""Crea brisa.pretty: huellas de KiCad con pads más grandes, para una sola cara (Python de KiCad)."""
import re
import sys
from pathlib import Path

import pcbnew

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from diseno import FOOTPRINTS  # noqa: E402

FP_DIR = Path(pcbnew.__file__).parents[3] / "share" / "kicad" / "footprints"
OUT = HERE / "brisa.pretty"
OUT.mkdir(exist_ok=True)
MM = pcbnew.FromMM

plugin = pcbnew.PCB_IO_MGR.FindPlugin(pcbnew.PCB_IO_MGR.KICAD_SEXP)
PAD_LAYERS = pcbnew.LSET()
# KiCad obliga a que un pad con agujero exista también arriba; esa capa no se fabrica.
for layer in (pcbnew.F_Cu, pcbnew.B_Cu, pcbnew.B_Mask):
    PAD_LAYERS.AddLayer(layer)


for name, (source, (w, h)) in FOOTPRINTS.items():
    lib, original = source.split(":")
    fp = pcbnew.FootprintLoad(str(FP_DIR / f"{lib}.pretty"), original)
    fp.SetFPID(pcbnew.LIB_ID("brisa", name))
    for pad in fp.Pads():
        pad.SetShape(pcbnew.PAD_SHAPE_CIRCLE if w == h else pcbnew.PAD_SHAPE_OVAL)
        pad.SetSize(pcbnew.VECTOR2I(MM(w), MM(h)))
        pad.SetLayerSet(PAD_LAYERS)
    if name == "VS1838B":  # el lente sobresale de la placa: sin su arco en la serigrafía
        for item in list(fp.GraphicalItems()):
            if item.GetLayer() == pcbnew.F_SilkS and item.GetShape() == pcbnew.SHAPE_T_ARC:
                fp.Remove(item)
    plugin.FootprintSave(str(OUT), fp)
print(len(FOOTPRINTS), "huellas en", OUT.name)
