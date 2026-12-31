"""Descarga los datos reales de la nube a data/raw/, que no se sube a git.

Solo lee. Pide el correo y la contraseña de la app en la terminal y no los guarda.
"""

import getpass
import json
import re
from datetime import UTC, datetime
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[4]
RAW = ROOT / "data-science" / "data" / "raw"
PAGE = 500
TABLES = {
    "telemetry": ("ts", "ts,room_c,room_rh_pct,supply_c"),
    "state_history": ("occurred_at", "occurred_at,source,target"),
}


def read_settings(path: Path) -> dict[str, str]:
    lines = path.read_text(encoding="utf-8-sig").splitlines()
    pairs = (line.split("=", 1) for line in lines if "=" in line and not line.startswith("#"))
    return {name.strip(): value.split(" #")[0].strip() for name, value in pairs}


def read_table(get, table: str) -> list[dict]:
    """Lee una tabla completa por páginas de posición, en orden de tiempo."""
    time, fields = TABLES[table]
    rows: list[dict] = []
    while True:
        # Con el orden por hora, lo que llegue durante la descarga queda al final.
        page = get(f"{table}?select={fields}&order={time}&limit={PAGE}&offset={len(rows)}")
        rows += page
        if len(page) < PAGE:
            return rows


def read_outdoor(settings: dict[str, str]) -> list[dict]:
    """Temperatura exterior por hora de Open-Meteo, con la misma zona aproximada que usa la app."""
    lat, lon = settings.get("VITE_WEATHER_LAT"), settings.get("VITE_WEATHER_LON")
    if not lat or not lon:
        return []
    query = urlencode({"latitude": lat, "longitude": lon, "hourly": "temperature_2m,relative_humidity_2m",
                       "past_days": 92, "forecast_days": 1, "timezone": "UTC"})
    with urlopen(f"https://api.open-meteo.com/v1/forecast?{query}", timeout=30) as reply:
        hourly = json.load(reply)["hourly"]
    now = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M")
    return [{"ts": f"{ts}:00+00:00", "outdoor_c": temp, "outdoor_rh_pct": rh}
            for ts, temp, rh in zip(hourly["time"], hourly["temperature_2m"], hourly["relative_humidity_2m"])
            if ts <= now]


def main() -> None:
    settings = read_settings(ROOT / ".env")
    url, key = settings["VITE_SUPABASE_URL"], settings["VITE_SUPABASE_ANON_KEY"]
    if not re.fullmatch(r"https://[a-z0-9]+\.supabase\.co", url) or not key.startswith("sb_publishable_"):
        raise SystemExit("La configuración de la nube en .env no es válida.")

    def call(path: str, token: str | None = None, data: dict | None = None):
        headers = {"apikey": key, "Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        body = None if data is None else json.dumps(data).encode()
        with urlopen(Request(url + path, data=body, headers=headers), timeout=30) as reply:
            return json.load(reply)

    print("Descarga de datos de Brisa (solo lectura).")
    email = input("Correo de la app: ").strip()
    password = getpass.getpass("Contraseña (no se ve al escribir): ")
    try:
        token = call("/auth/v1/token?grant_type=password", data={"email": email, "password": password})["access_token"]
    except HTTPError as error:
        raise SystemExit(f"No se pudo entrar (HTTP {error.code}). Revisa el correo y la contraseña.") from None
    finally:
        del password

    data = {table: read_table(lambda path: call(f"/rest/v1/{path}", token), table) for table in TABLES}
    if not data["telemetry"]:
        raise SystemExit("Esa cuenta no tiene lecturas de Brisa. No se guardó nada.")
    try:
        data["outdoor"] = read_outdoor(settings)
    except OSError:
        print("Aviso: no se pudo leer la temperatura exterior; se sigue sin ella.")
        data["outdoor"] = []

    RAW.mkdir(parents=True, exist_ok=True)
    path = RAW / f"brisa-{datetime.now(UTC):%Y%m%dT%H%M%SZ}.json"
    partial = path.with_suffix(".tmp")
    partial.write_text(json.dumps(data), encoding="utf-8")
    partial.replace(path)
    print(f"Listo: {len(data['telemetry'])} lecturas, {len(data['state_history'])} cambios del aire "
          f"y {len(data['outdoor'])} horas de clima.")


if __name__ == "__main__":
    main()
