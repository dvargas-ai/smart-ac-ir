"""Convierte la descarga en una tabla por minuto y una lista de arranques.

Definiciones (versión 1):
- Hueco: más de 90 s sin lecturas. El ESP32 mide cada 60 s desde que arranca, así que el segundo
  del minuto delata lo que pasó: si cambia, se reinició (casi siempre, por falta de corriente);
  si sigue igual, no se apagó, y faltó Internet más tiempo del que caben lecturas guardadas (60).
- Compresor: se deduce de la salida del aire. Sin etiquetas anotadas a mano, es una estimación.
- Arranque: el compresor empieza a enfriar tras 30 minutos o más sin hacerlo.
- Llegada: el cuarto queda a 0,5 °C o menos sobre lo pedido durante 5 lecturas seguidas.
  Si antes se apaga, cambia lo pedido, hay un hueco o acaban los datos, el arranque queda «censurado».
"""

import json
import tomllib
from datetime import timedelta
from pathlib import Path

import pandas as pd

ZONE = "America/Guayaquil"
GAP_S = 90
REST_MIN = 30
REACHED_MARGIN_C = 0.5
REACHED_SAMPLES = 5
NOT_A_TRIAL = ("temperatura pedida desconocida", "ya estaba en la temperatura")


def load_periods(path: Path | None = None) -> tuple[list[dict], list[dict]]:
    path = path or Path(__file__).with_name("periods.toml")
    data = tomllib.loads(path.read_text(encoding="utf-8"))
    for item in (rows := data["periods"] + data["gaps"]):
        item["start"], item["end"] = (pd.Timestamp(item[k], tz=ZONE) for k in ("start", "end"))
        if item["start"] >= item["end"]:
            raise ValueError(f"Tramo al revés: {item}")
    return rows[: len(data["periods"])], rows[len(data["periods"]):]


def compressor(room: list[float], supply: list[float], fresh: list[bool]) -> list[bool | None]:
    """Compresor en marcha según cómo se mueve la salida del aire de un minuto a otro.

    La salida sigue fría un rato después de parar: por eso manda si sube o baja, no solo el nivel.
    """
    result: list[bool | None] = []
    state = None
    for i, (r, s) in enumerate(zip(room, supply)):
        if pd.isna(r) or pd.isna(s):
            state = None
        else:
            first = fresh[i] or pd.isna(supply[i - 1])
            change = 0.0 if first else s - supply[i - 1]
            if first:
                state = None
            if r - s <= 2 or change >= 1.5:
                state = False
            elif change <= -1.0 or (abs(change) < 0.5 and r - s >= 10):
                state = True
        result.append(state)
    return result


def clean_minutes(raw: dict, periods: list[dict]) -> pd.DataFrame:
    frame = pd.DataFrame(raw["telemetry"])
    frame["ts"] = pd.to_datetime(frame["ts"], utc=True, format="ISO8601").dt.tz_convert(ZONE).astype(f"datetime64[us, {ZONE}]")
    frame = frame.drop_duplicates("ts").sort_values("ts", ignore_index=True)
    # Valores imposibles para estos sensores en un cuarto: se quitan, no se corrigen.
    for column, low, high in (("room_c", 5, 50), ("supply_c", -10, 60), ("room_rh_pct", 1, 100)):
        frame[column] = pd.to_numeric(frame[column]).where(lambda v: v.between(low, high))
    frame["gap_s"] = frame["ts"].diff().dt.total_seconds()
    frame["quality"] = "ok"
    frame.loc[frame["room_c"].isna() | frame["supply_c"].isna(), "quality"] = "falta_sensor"
    for period in periods:
        inside = frame["ts"].between(period["start"], period["end"], inclusive="left")
        frame.loc[inside & (frame["quality"] == "ok"), "quality"] = period["quality"]
    fresh = (frame["gap_s"].isna() | (frame["gap_s"] > GAP_S)).tolist()
    usable = frame["supply_c"].where(frame["quality"].isin(["ok", "techo"]))
    frame["compressor"] = pd.array(compressor(frame["room_c"].tolist(), usable.tolist(), fresh), dtype="boolean")

    states = pd.DataFrame([{
        "ts": row["occurred_at"], "source": row["source"], "power": row["target"].get("power"),
        "mode": row["target"].get("mode"),
        # Un encendido deducido por los sensores no dice qué temperatura eligieron.
        "target_c": None if row["source"] == "sensor" and row["target"].get("power") else row["target"].get("target_c"),
    } for row in raw["state_history"]], columns=["ts", "source", "power", "mode", "target_c"])
    states["ts"] = pd.to_datetime(states["ts"], utc=True, format="ISO8601").dt.tz_convert(ZONE).astype(frame["ts"].dtype)
    states["power"] = states["power"].astype("boolean")
    states["target_c"] = pd.to_numeric(states["target_c"]).astype("float64")
    frame = pd.merge_asof(frame, states.sort_values("ts"), on="ts")

    if raw.get("outdoor"):
        outdoor = pd.DataFrame(raw["outdoor"])
        outdoor["ts"] = pd.to_datetime(outdoor["ts"], utc=True).dt.tz_convert(ZONE).astype(frame["ts"].dtype)
        frame = pd.merge_asof(frame, outdoor.sort_values("ts"), on="ts", direction="nearest",
                              tolerance=timedelta(minutes=45))
    else:
        frame["outdoor_c"] = frame["outdoor_rh_pct"] = float("nan")
    return frame


def find_gaps(minutes: pd.DataFrame, known: list[dict]) -> pd.DataFrame:
    rows = []
    for i in minutes.index[minutes["gap_s"] > GAP_S]:
        start, end = minutes.at[i - 1, "ts"], minutes.at[i, "ts"]
        drift = ((end - start).total_seconds() + 30) % 60 - 30
        guess = "sin Internet (deducido)" if abs(drift) <= 2 else "sin corriente o reiniciado (deducido)"
        cause = next((g["cause"] for g in known if start >= g["start"] and end <= g["end"]), guess)
        rows.append({"start": start, "end": end, "minutes": round((end - start).total_seconds() / 60, 1), "cause": cause})
    return pd.DataFrame(rows, columns=["start", "end", "minutes", "cause"])


def find_starts(minutes: pd.DataFrame) -> pd.DataFrame:
    rows = []
    on = minutes[minutes["compressor"].fillna(False)]
    rest = on["ts"].diff()
    first = on.index[rest.isna() | (rest >= pd.Timedelta(minutes=REST_MIN))]
    for number, i in enumerate(first):
        following = on.index[on.index >= i]
        if number + 1 < len(first):
            following = following[following < first[number + 1]]
        last = following[-1]
        before = minutes.loc[(minutes["ts"] >= minutes.at[i, "ts"] - pd.Timedelta(minutes=REST_MIN)) & (minutes.index <= i)]
        # Sin 30 minutos seguidos de datos antes, no se sabe si de verdad venía de estar parado.
        after_gap = bool((before["gap_s"].isna() | (before["gap_s"] > GAP_S)).any())
        block = minutes.loc[i:last]
        target = block["target_c"].iloc[0] if bool(block["power"].fillna(False).iloc[0]) and block["mode"].iloc[0] == "cool" else None
        row = {"start": minutes.at[i, "ts"], "end": minutes.at[last, "ts"], "after_gap": after_gap,
               "quality": "ok" if (block["quality"] == "ok").all() else block["quality"].mode()[0],
               "room_start_c": minutes.at[i, "room_c"], "outdoor_c": minutes.at[i, "outdoor_c"],
               "target_c": target, "reached": False, "minutes_to_target": None, "ended_by": None,
               "first_stop_min": None, "first_stop_room_c": None}
        # Primera vez que el compresor descansa solo: el aire cree que ya llegó, aunque el cuarto siga más caliente.
        for j in range(i + 1, len(minutes)):
            m = minutes.loc[j]
            if m["gap_s"] > GAP_S or not bool(pd.notna(m["power"]) and m["power"]) or pd.isna(m["compressor"]) or (
                    m["target_c"] != minutes.at[i, "target_c"] and pd.notna(minutes.at[i, "target_c"])):
                break
            if not m["compressor"]:
                row.update(first_stop_min=round((m["ts"] - row["start"]).total_seconds() / 60, 1), first_stop_room_c=m["room_c"])
                break
        if target is None or pd.isna(target):
            row["ended_by"] = "temperatura pedida desconocida"
        elif row["room_start_c"] <= target + REACHED_MARGIN_C:
            row["ended_by"] = "ya estaba en la temperatura"
        else:
            streak = 0
            row["ended_by"] = "fin de los datos"
            for j in range(i, len(minutes)):
                m = minutes.loc[j]
                if j > i and m["gap_s"] > GAP_S:
                    row["ended_by"] = "hueco"
                elif not bool(m["power"]) or m["mode"] != "cool":
                    row["ended_by"] = "se apagó o cambió de modo"
                elif m["target_c"] != target:
                    row["ended_by"] = "cambió la temperatura pedida"
                else:
                    streak = streak + 1 if m["room_c"] <= target + REACHED_MARGIN_C else 0
                    if streak < REACHED_SAMPLES:
                        continue
                    arrived = minutes.at[j - REACHED_SAMPLES + 1, "ts"]
                    row.update(reached=True, ended_by="llegó",
                               minutes_to_target=round((arrived - row["start"]).total_seconds() / 60, 1))
                break
        # Sirve para aprender cuánto tarda: datos buenos, pedido conocido y cuarto más caliente que lo pedido.
        row["usable"] = bool(row["quality"] == "ok" and not after_gap and row["ended_by"] not in NOT_A_TRIAL)
        rows.append(row)
    return pd.DataFrame(rows, columns=["start", "end", "after_gap", "quality", "room_start_c", "outdoor_c", "target_c",
                                       "reached", "minutes_to_target", "ended_by", "first_stop_min", "first_stop_room_c", "usable"])


def latest_raw(folder: Path) -> Path:
    files = sorted(folder.glob("brisa-*.json"))
    if not files:
        raise SystemExit("No hay datos descargados. Primero: python -m climate_ds.real.fetch")
    return files[-1]


def prepare(path: Path) -> dict[str, pd.DataFrame]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    periods, known_gaps = load_periods()
    minutes = clean_minutes(raw, periods)
    return {"minutes": minutes, "gaps": find_gaps(minutes, known_gaps), "starts": find_starts(minutes)}
