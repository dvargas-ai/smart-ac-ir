"""Guarda las tramas de una pulsación del mando leídas por el puerto serie."""

from argparse import ArgumentParser
from datetime import date
from pathlib import Path
import re
import sys
from time import monotonic
import unicodedata

import serial

CAPTURE_START = "----- Captura #"
LAN_CAPTURE_START = "RX: Protocol"
CAPTURE_ROOT = Path(__file__).resolve().parents[1] / "ir-research" / "captures"


def button_slug(button: str) -> str:
    # El nombre se usa como etiqueta de archivo, sin acentos ni rutas.
    plain = unicodedata.normalize("NFKD", button).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-")[:60]


def read_capture(port, timeout: float, start: str = CAPTURE_START) -> str:
    # El silencio final da tiempo a imprimir también los datos sin decodificar.
    deadline = monotonic() + timeout
    last_received = 0.0
    lines = []
    while monotonic() < deadline:
        data = port.readline()
        if data:
            line = data.decode("utf-8", errors="replace").rstrip("\r\n")
            # Algunos controles mandan una trama especial y luego el estado.
            # Guardamos todas las tramas de una pulsación hasta que haya silencio.
            if lines or line.startswith(start):
                lines.append(line)
            last_received = monotonic()
        elif lines and monotonic() - last_received >= 0.8:
            if start == LAN_CAPTURE_START and any(
                line.startswith(("TX ", "RX lazo:")) for line in lines
            ):
                # El emisor propio puede enviar por temporizador o desde la app.
                lines.clear()
                continue
            break
    else:
        raise TimeoutError("Se agotó el tiempo de captura. No se guardó un bloque parcial.")
    return "\n".join(lines).rstrip() + "\n"


def save_capture(root: Path, button: str, content: str) -> Path:
    folder = root / date.today().isoformat()
    folder.mkdir(parents=True, exist_ok=True)
    # El modo exclusivo evita sobrescribir capturas anteriores del mismo botón.
    number = 1
    while True:
        path = folder / f"{button}-{number}.txt"
        try:
            with path.open("x", encoding="utf-8") as file:
                file.write(content)
            return path
        except FileExistsError:
            number += 1


def main() -> int:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--port", default="COM9", help="Puerto serie del ESP32")
    parser.add_argument("--button", help="Etiqueta del botón. Si se omite, se pide al arrancar.")
    parser.add_argument("--timeout", type=float, default=90.0, help="Segundos para recibir una trama")
    parser.add_argument("--count", type=int, default=1,
                        help="Número de pulsaciones separadas que se guardarán")
    parser.add_argument("--firmware", choices=("dump", "lan"), default="dump",
                        help="Formato serie del lector IR o del firmware Wi-Fi de Brisa")
    args = parser.parse_args()
    if not 1 <= args.timeout <= 600:
        parser.error("--timeout debe estar entre 1 y 600 segundos")
    if not 1 <= args.count <= 12:
        parser.error("--count debe estar entre 1 y 12")

    try:
        button = button_slug(args.button or input("¿Qué botón del control vas a pulsar? "))
        if not button:
            parser.error("Escribe un nombre de botón que contenga letras o números.")
        with serial.Serial(port=None, baudrate=115200, timeout=0.2) as port:
            port.port = args.port
            if args.firmware == "lan":
                # Conserva la sesión Wi-Fi y el temporizador que mantiene el ESP32.
                port.dtr = port.rts = False
            port.open()
            port.reset_input_buffer()
            if args.count == 1:
                print(f"Listo en {args.port}. Pulsa {button} una vez.", flush=True)
            else:
                print(f"Listo en {args.port}. Capturando {args.count} pulsaciones separadas.", flush=True)
            start = LAN_CAPTURE_START if args.firmware == "lan" else CAPTURE_START
            deadline = monotonic() + args.timeout
            for _ in range(args.count):
                capture = read_capture(port, deadline - monotonic(), start)
                path = save_capture(CAPTURE_ROOT, button, capture)
                print(capture, end="")
                print(f"Guardada en {path}", flush=True)
    except (OSError, EOFError) as error:
        print(f"Captura sin guardar: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("Captura cancelada.", file=sys.stderr)
        return 130

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
