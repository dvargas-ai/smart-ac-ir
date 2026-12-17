"""Vincula Brisa por USB usando credenciales leídas de la entrada estándar."""

import argparse
import json
import re
import secrets
import sys
import time
from ipaddress import IPv4Address
from pathlib import Path
from urllib.request import (
    HTTPDigestAuthHandler, HTTPPasswordMgrWithDefaultRealm, ProxyHandler, build_opener,
)

import serial

ROOT = Path(__file__).resolve().parents[2]


def exchange(port_name, password, ssid, key):
    with serial.Serial(port=None, baudrate=115200, timeout=0.3) as port:
        port.port = port_name
        port.dtr = False
        port.rts = False
        port.open()
        port.reset_input_buffer()
        if ssid is not None:
            message = f"wifi {ssid.encode().hex()}:{password.encode().hex()}:{key}\n"
            port.write(message.encode("ascii"))
            port.flush()
        deadline = time.monotonic() + 35
        while time.monotonic() < deadline:
            port.write(b"network\n")
            poll_until = time.monotonic() + 1
            while time.monotonic() < poll_until:
                line = port.readline().decode("ascii", errors="replace").strip()
                if line == "BRISA_SETUP INVALIDO":
                    raise ValueError("El ESP32 rechazó la configuración Wi-Fi")
                if line.startswith("BRISA_IP "):
                    address = IPv4Address(line.split()[1])
                    if address.is_private and not address.is_loopback and not address.is_link_local:
                        return address
    raise ConnectionError("El ESP32 no obtuvo IP. Revisa el nombre y la clave de la red de 2,4 GHz")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", default="COM9")
    parser.add_argument("--discover", action="store_true")
    args = parser.parse_args()
    path = ROOT / ".env"
    previous = path.read_text(encoding="utf-8-sig") if path.exists() else ""
    existing = re.search(r"^BRISA_ESP32_KEY=([0-9a-f]{64})$", previous, re.MULTILINE)
    if args.discover and not existing:
        raise ValueError("Primero vincula el ESP32 al Wi-Fi")
    key = existing[1] if existing else secrets.token_hex(32)
    ssid, password = None, None
    if not args.discover:
        values = json.loads(sys.stdin.buffer.readline())
        ssid, password = values["ssid"], values["password"]
        if not 1 <= len(ssid.encode()) <= 32 or not 8 <= len(password.encode()) <= 63:
            raise ValueError("Revisa el nombre de red y la longitud de la clave (8 a 63 bytes)")
    address = exchange(args.port, password, ssid, key)
    url = f"http://{address}"
    passwords = HTTPPasswordMgrWithDefaultRealm()
    passwords.add_password(None, url, "brisa", key)
    with build_opener(ProxyHandler({}), HTTPDigestAuthHandler(passwords)).open(url + "/status", timeout=3) as response:
        data = json.loads(response.read(4096))
        if data.get("firmware_version") != "brisa-ir-lan-1":
            raise ValueError("No se reconoció el firmware de Brisa en la red")
    updates = {"BRISA_ADAPTER": "lan", "BRISA_ESP32_ADDRESS": str(address), "BRISA_ESP32_KEY": key}
    lines = [line for line in previous.splitlines() if line.split("=", 1)[0].strip() not in updates]
    lines.extend(f"{name}={value}" for name, value in updates.items())
    temporary = ROOT / "brisa-pair.env.local"
    temporary.write_text("\n".join(lines) + "\n", encoding="utf-8")
    temporary.replace(path)
    print(f"ESP32 vinculado por Wi-Fi ({address}).")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError) as exc:
        sys.exit(str(exc))
