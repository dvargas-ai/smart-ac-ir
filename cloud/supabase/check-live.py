"""Comprueba PostgREST desde una cuenta real sin vínculo con Brisa."""

import getpass
import json
from pathlib import Path
import re
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen


TABLES = ("devices", "commands", "device_state", "schedules", "limits", "telemetry")


def run():
    root = Path(__file__).resolve().parents[2]
    settings = dict(
        line.split("=", 1)
        for line in (root / ".env").read_text(encoding="utf-8-sig").splitlines()
        if line.startswith(("VITE_SUPABASE_URL=", "VITE_SUPABASE_ANON_KEY="))
    )
    url = settings["VITE_SUPABASE_URL"].strip()
    key = settings["VITE_SUPABASE_ANON_KEY"].strip()
    if not re.fullmatch(r"https://[a-z0-9]+\.supabase\.co", url) or not key.startswith("sb_publishable_"):
        raise ValueError("Configuración pública inválida.")

    def request(path, data=None, token=None):
        headers = {"apikey": key, "Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        body = None if data is None else json.dumps(data).encode()
        try:
            with urlopen(Request(url + path, data=body, headers=headers), timeout=12) as reply:
                return reply.status, json.loads(reply.read() or "null")
        except HTTPError as error:
            return error.code, json.loads(error.read() or "null")

    email = input("Correo de la tercera cuenta de prueba: ").strip()
    password = getpass.getpass("Contraseña de la cuenta de prueba: ")
    status, response = request("/auth/v1/token?grant_type=password", {"email": email, "password": password})
    del password
    if status != 200 or not response.get("access_token"):
        raise ValueError(f"Supabase rechazó el inicio de sesión de prueba (HTTP {status}).")
    token = response["access_token"]

    results = {}
    for table in TABLES:
        status, rows = request(f"/rest/v1/{table}?select=*&limit=1", token=token)
        results[table] = {"http": status, "sin_filas": rows == []}
        if status != 200 or rows != []:
            raise ValueError(f"La cuenta de prueba no quedó aislada de {table} (HTTP {status}).")

    status, response = request(
        "/rest/v1/rpc/brisa_poll", {"p_revision": 0, "p_heartbeat": False}, token
    )
    code = response.get("code") if isinstance(response, dict) else None
    if status != 403 or code != "42501":
        raise ValueError(f"Resultado inesperado en brisa_poll (HTTP {status}, código {code}).")
    results["brisa_poll"] = {"http": status, "codigo": code}
    return results


if __name__ == "__main__":
    report = Path(sys.argv[1])
    try:
        results = {"resultado": "aprobado", "pruebas": run()}
    except (OSError, ValueError, KeyError) as error:
        results = {"resultado": "error", "detalle": str(error)}
    report.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Prueba de permisos:", results["resultado"])
    if results["resultado"] == "error":
        print(results["detalle"])
