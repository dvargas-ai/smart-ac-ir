"""Generate brisa-una-cara.kicad_sch from diseno.py (v0.5, una sola cara) using KiCad's own symbol libraries.

Each pin gets a net label at its tip, so the schematic is readable block by block
and stays identical to the PCB netlist. Run with any Python 3:
    python generate_schematic.py "C:/Users/.../KiCad/10.0/share/kicad/symbols"
"""
import re
import os
import sys
import uuid
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from diseno import ESP_LEFT, ESP_RIGHT, PARTS  # noqa: E402

LIBS = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(
    os.environ.get("LOCALAPPDATA", "")) / "Programs" / "KiCad" / "10.0" / "share" / "kicad" / "symbols"
ROOT = str(uuid.uuid5(uuid.NAMESPACE_URL, "brisa-una-cara-root"))


def uid(*parts: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, "brisa/" + "/".join(parts)))


def extract(text: str, name: str) -> str:
    """Return the top-level (symbol "name" ...) block, balancing parentheses."""
    start = text.index(f'\n\t(symbol "{name}"') + 1
    depth = 0
    for i in range(start, len(text)):
        if text[i] == "(":
            depth += 1
        elif text[i] == ")":
            depth -= 1
            if depth == 0:
                return text[start:i + 1]
    raise ValueError(name)


def flatten(lib_text: str, name: str) -> str:
    """Resolve (extends ...) by taking the parent's graphics and pins with the child's properties."""
    block = extract(lib_text, name)
    parent = re.search(r'\(extends "([^"]+)"\)', block)
    if not parent:
        return block
    base = flatten(lib_text, parent.group(1))
    base = base.replace(f'(symbol "{parent.group(1)}_', f'(symbol "{name}_')
    child_props = re.findall(r'\n\t\t\(property "(?:[^"]+)".*?\n\t\t\)', block, re.S)
    body = re.sub(r'\n\t\t\(property ".*?\n\t\t\)', "", base, flags=re.S)
    body = body.replace(f'(symbol "{parent.group(1)}"', f'(symbol "{name}"', 1)
    head, rest = body.split("\n", 1)
    return head + "".join(child_props) + "\n" + rest


def pins(block: str) -> dict[str, tuple[float, float]]:
    found = {}
    for m in re.finditer(r'\(pin \w+ \w+\s*\(at ([-\d.]+) ([-\d.]+) [-\d.]+\).*?\(number "([^"]+)"', block, re.S):
        found[m.group(3)] = (float(m.group(1)), float(m.group(2)))
    return found


lib_cache: dict[str, str] = {}
symbols: dict[str, str] = {}
pinmap: dict[str, dict[str, tuple[float, float]]] = {}
for lib_id in {p[0] for p in PARTS.values()} | {"power:PWR_FLAG"}:
    lib, name = lib_id.split(":")
    text = lib_cache.setdefault(lib, (LIBS / f"{lib}.kicad_sym").read_text(encoding="utf-8"))
    block = flatten(text, name)
    pinmap[lib_id] = pins(block)
    symbols[lib_id] = block.replace(f'(symbol "{name}"', f'(symbol "{lib_id}"', 1)

# Schematic position of every part (mm on the A3 sheet), grouped by function.
SCH = {
    "J1": (50.8, 76.2), "J2": (101.6, 76.2),
    "U1": (160.02, 50.8), "C1": (190.5, 50.8),
    "R1": (167.64, 101.6), "R2": (182.88, 109.22), "Q1": (205.74, 101.6),
    "R3": (241.3, 76.2), "D1": (241.3, 88.9),
    "C2": (284.48, 76.2),
    "J4": (160.02, 152.4), "J5": (215.9, 152.4), "R4": (243.84, 152.4),
    "TP1": (299.72, 139.7), "TP2": (314.96, 139.7), "TP3": (330.2, 139.7),
}
TEXTS = [
    (40.64, 30.48, "ESP32 DevKit V1 (va enchufado sobre dos tiras hembra)"),
    (152.4, 30.48, "Recepción IR: escucha el control remoto"),
    (152.4, 68.58, "Emisión IR: el transistor enciende el LED con los 5 V del USB"),
    (152.4, 132.08, "Sensores: enchufes de 3,81 mm"),
    (292.1, 124.46, "Puntos de prueba"),
    (40.64, 175.26, "Brisa PCB v0.5 (una cara) · generado por hardware/pcb/una-cara/generate_schematic.py desde diseno.py"),
]

out = [f'(kicad_sch (version 20231120) (generator "brisa_generate_schematic") (generator_version "10.0")',
       f'  (uuid "{ROOT}") (paper "A3")',
       '  (title_block (title "Brisa · control IR del aire") (date "2026-12-26") (rev "0.4")'
       ' (company "Damián Vargas") (comment 1 "Generado desde diseno.py; no editar a mano"))',
       "  (lib_symbols"]
out += ["    " + s.replace("\n", "\n    ") for s in symbols.values()]
out.append("  )")


def prop(name, value, x, y, hide=False):
    h = " (hide yes)" if hide else ""
    return (f'    (property "{name}" "{value}" (at {x:.2f} {y:.2f} 0)'
            f' (effects (font (size 1.27 1.27)){h}))')


def place(ref, lib_id, value, footprint, x, y, dnp=False, description=""):
    lines = [f'  (symbol (lib_id "{lib_id}") (at {x:.2f} {y:.2f} 0) (unit 1)',
             f'    (exclude_from_sim no) (in_bom yes) (on_board yes) (dnp {"yes" if dnp else "no"})',
             f'    (uuid "{uid(ref)}")',
             prop("Reference", ref, x + 3.81, y - (22.86 if lib_id.endswith("01x15") else 6.35)),
             prop("Value", value, x + 3.81, y - (20.32 if lib_id.endswith("01x15") else -6.35)),
             prop("Footprint", footprint, x, y, True), prop("Datasheet", "~", x, y, True),
             prop("Description", description, x, y, True)]
    lines += [f'    (pin "{n}" (uuid "{uid(ref, "pin", n)}"))' for n in pinmap[lib_id]]
    lines.append(f'    (instances (project "brisa-una-cara" (path "/{ROOT}" (reference "{ref}") (unit 1))))')
    lines.append("  )")
    return lines


def tip(lib_id, number, x, y):
    px, py = pinmap[lib_id][number]
    return round(x + px, 2), round(y - py, 2)


for ref, (lib_id, value, footprint, nets, dnp, description) in PARTS.items():
    x, y = SCH[ref]
    out += place(ref, lib_id, value, f"brisa:{footprint}", x, y, dnp, description)
    for number, net in nets.items():
        tx, ty = tip(lib_id, number, x, y)
        if net is None:
            out.append(f'  (no_connect (at {tx} {ty}) (uuid "{uid(ref, "nc", number)}"))')
            continue
        px, _ = pinmap[lib_id][number]
        angle, justify = (180, "right") if px < 0 else (0, "left")
        out.append(f'  (label "{net}" (at {tx} {ty} {angle}) (effects (font (size 1.27 1.27))'
                   f' (justify {justify} bottom)) (uuid "{uid(ref, "label", number)}"))')

# Name of each ESP32 pin next to its socket, so the schematic reads like the board silkscreen.
for ref, names in (("J1", ESP_LEFT), ("J2", ESP_RIGHT)):
    x, y = SCH[ref]
    for number, name in enumerate(names, start=1):
        _, ty = tip("Connector_Generic:Conn_01x15", str(number), x, y)
        out.append(f'  (text "{name}" (exclude_from_sim no) (at {x + 3.05:.2f} {ty + 0.5:.2f} 0)'
                   f' (effects (font (size 1.27 1.27)) (justify left bottom)) (uuid "{uid(ref, "name", str(number))}"))')

# PWR_FLAG tells the electrical rules check where power comes from (the ESP32 pins).
for i, net in enumerate(["+5V", "+3V3", "GND"]):
    x, y = 299.72 + 15.24 * i, 101.6
    out += place(f"#FLG0{i + 1}", "power:PWR_FLAG", "PWR_FLAG", "", x, y)
    tx, ty = tip("power:PWR_FLAG", "1", x, y)
    out.append(f'  (label "{net}" (at {tx} {ty} 270) (effects (font (size 1.27 1.27))'
               f' (justify right bottom)) (uuid "{uid("flag", net)}"))')

for i, (x, y, text) in enumerate(TEXTS):
    out.append(f'  (text "{text}" (exclude_from_sim no) (at {x} {y} 0)'
               f' (effects (font (size 2 2) bold) (justify left bottom)) (uuid "{uid("text", str(i))}"))')

out.append('  (sheet_instances (path "/" (page "1")))')
out.append(")")
(HERE / "brisa-una-cara.kicad_sch").write_text("\n".join(out) + "\n", encoding="utf-8")
print("brisa-una-cara.kicad_sch:", len(PARTS), "partes")
