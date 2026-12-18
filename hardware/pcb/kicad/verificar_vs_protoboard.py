"""Comprueba que la PCB conecta exactamente lo mismo que la protoboard que ya funciona.

La lista PROTOBOARD de abajo está escrita a mano desde docs/electronica/circuito-actual.md
(no desde diseno.py), para que sea una comprobación independiente: si alguien cambia una
conexión en el diseño por error, esta prueba falla.

Se ejecuta con el Python de KiCad:
    & "$env:LOCALAPPDATA\\Programs\\KiCad\\10.0\\bin\\python.exe" verificar_vs_protoboard.py
"""
import sys
from pathlib import Path

import pcbnew

HERE = Path(__file__).parent

# Cada línea: (qué es en la protoboard, pata A, pata B). "Unidas" = mismo cable o misma fila.
# Las patas del ESP32 se nombran por la tira y el número: J1 = lado 3V3, J2 = lado VIN.
PROTOBOARD = [
    # Emisor
    ("GPIO23 va a la resistencia de 470 Ω", "J1.1", "R1.1"),
    ("La 470 Ω llega a la base del 2N2222A", "R1.2", "Q1.2"),
    ("La 10 kΩ va de la base…", "R2.1", "Q1.2"),
    ("…a tierra", "R2.2", "J2.14"),
    ("El emisor del 2N2222A va a tierra", "Q1.1", "J2.14"),
    ("VIN (5 V) llega a la resistencia de 47 Ω", "J2.15", "R3.1"),
    ("La 47 Ω llega a la pata larga (ánodo) del LED", "R3.2", "D1.2"),
    ("La pata corta (cátodo) del LED va al colector", "D1.1", "Q1.3"),
    ("El condensador de 100 µF va entre 5 V…", "C2.1", "J2.15"),
    ("…y tierra", "C2.2", "J2.14"),
    # Receptor
    ("OUT del VS1838B va a GPIO27", "U1.1", "J2.10"),
    ("GND del receptor va a tierra", "U1.2", "J1.14"),
    ("VCC del receptor va a 3V3", "U1.3", "J1.15"),
    ("El condensador de 100 nF va entre VCC…", "C1.1", "U1.3"),
    ("…y GND del receptor", "C1.2", "U1.2"),
    # Las dos tierras del ESP32 son la misma
    ("GND de un lado y del otro del ESP32", "J1.14", "J2.14"),
]

# Patas que en la protoboard NO deben tocarse (un error aquí quemaría algo o no funcionaría).
NUNCA_UNIDAS = [
    ("5 V con 3,3 V", "J2.15", "J1.15"),
    ("5 V con tierra", "J2.15", "J2.14"),
    ("3,3 V con tierra", "J1.15", "J1.14"),
    ("GPIO23 directo a la base (sin la 470 Ω)", "J1.1", "Q1.2"),
    ("LED sin resistencia (VIN directo al ánodo)", "J2.15", "D1.2"),
    ("Receptor a 5 V (debe ir a 3,3 V)", "U1.3", "J2.15"),
]


def main() -> int:
    board = pcbnew.LoadBoard(str(HERE / "brisa.kicad_pcb"))
    net_of = {}
    for fp in board.GetFootprints():
        for pad in fp.Pads():
            net_of[f"{fp.GetReference()}.{pad.GetNumber()}"] = pad.GetNetname()

    fails = 0
    print("Conexiones de la protoboard que la PCB debe tener:")
    for desc, a, b in PROTOBOARD:
        ok = net_of.get(a) and net_of.get(a) == net_of.get(b)
        fails += not ok
        print(f"  {'OK ' if ok else 'MAL'} {desc}  ({a} y {b} → {net_of.get(a)} / {net_of.get(b)})")
    print("Cosas que nunca deben estar unidas:")
    for desc, a, b in NUNCA_UNIDAS:
        ok = net_of.get(a) != net_of.get(b)
        fails += not ok
        print(f"  {'OK ' if ok else 'MAL'} {desc} no están unidas")

    # Que la placa no tenga cables sin trazar (lo mismo que mira la DRC).
    board.BuildConnectivity()
    unrouted = board.GetConnectivity().GetUnconnectedCount(False)
    fails += unrouted != 0
    print(f"Conexiones sin pista: {unrouted}")
    print("RESULTADO:", "todo coincide con la protoboard ✅" if not fails else f"{fails} problemas ❌")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
