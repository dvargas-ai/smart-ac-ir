"""Vincula el nodo por USB. La contraseña se pide sin mostrarla."""
import argparse
import base64
import getpass
import json
from pathlib import Path
import re
import socket
import ssl
import time

import serial


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", required=True)
    bundled_roots = Path(__file__).resolve().parents[1] / "ir-tx-test/certs/supabase-roots.pem"
    parser.add_argument("--ca", default=bundled_roots, type=Path, help="Paquete de raíces TLS en PEM")
    parser.add_argument("--update-ca", action="store_true", help="Actualiza solo las raíces de un nodo ya vinculado")
    parser.add_argument("--from-env", action="store_true", help="Lee la URL y la clave pública del .env local")
    args = parser.parse_args()

    public_settings = {}
    if args.from_env:
        env_path = Path(__file__).resolve().parents[2] / ".env"
        try:
            public_settings = dict(
                line.split("=", 1)
                for line in env_path.read_text(encoding="utf-8-sig").splitlines()
                if line.startswith(("VITE_SUPABASE_URL=", "VITE_SUPABASE_ANON_KEY="))
            )
        except OSError as error:
            parser.error(f"No se pudo leer el .env local: {error}")
    raw_url = public_settings.get("VITE_SUPABASE_URL", "") if args.from_env else input("URL del proyecto Supabase: ")
    url = raw_url.strip().rstrip("/")
    if not re.fullmatch(r"https://[a-z0-9]+\.supabase\.co", url):
        parser.error("URL de proyecto inválida.")
    try:
        ca = args.ca.read_text(encoding="ascii").strip() + "\n"
        if len(ca) > 7000:
            parser.error("El paquete PEM supera 7000 bytes.")
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        context.load_verify_locations(cadata=ca)
        if context.cert_store_stats()["x509_ca"] < 2:
            parser.error("El paquete PEM debe contener al menos dos CA distintas.")
        host = url.removeprefix("https://")
        with socket.create_connection((host, 443), timeout=6) as connection:
            with context.wrap_socket(connection, server_hostname=host):
                pass
    except (OSError, UnicodeError) as error:
        parser.error(f"No se pudo validar el certificado TLS del proyecto: {error}")

    payload = {"url": url, "ca": ca}
    if args.update_ca:
        payload["update_ca"] = True
    else:
        key = (public_settings.get("VITE_SUPABASE_ANON_KEY", "") if args.from_env
               else getpass.getpass("Clave pública anon o publishable: ")).strip()
        if not key.startswith("sb_publishable_"):
            try:
                part = key.split(".")[1]
                claims = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))
                if claims.get("role") != "anon":
                    parser.error("La clave JWT debe tener rol anon.")
            except (ValueError, IndexError, TypeError):
                parser.error("Usa una clave anon o publishable.")
        email = input("Correo de la cuenta del equipo: ").strip()
        password = getpass.getpass("Contraseña de la cuenta del equipo: ")
        if not email or not password:
            parser.error("Introduce el correo y la contraseña del equipo.")
        payload.update(key=key, email=email, password=password)
    message = ("cloud " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
    if len(message) > 8192:
        parser.error("La configuración supera el tamaño admitido por el ESP32.")
    with serial.Serial(port=None, baudrate=115200, timeout=0.3, write_timeout=4) as port:
        port.port = args.port
        port.dtr = False
        port.rts = False
        port.open()
        port.write(message)
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            line = port.readline().strip()
            if line == b"BRISA_CLOUD GUARDADO":
                print("Vinculación guardada. El equipo se reinicia.")
                return
            if line.startswith(b"BRISA_CLOUD "):
                raise SystemExit("El equipo rechazó la vinculación.")
    raise SystemExit("El ESP32 no confirmó la vinculación.")


if __name__ == "__main__":
    main()

