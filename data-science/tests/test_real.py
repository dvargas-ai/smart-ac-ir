import json
from datetime import UTC, datetime, timedelta

import pandas as pd

from climate_ds.real.clean import ZONE, clean_minutes, compressor, find_gaps, find_starts, load_periods, prepare
from climate_ds.real.fetch import PAGE, read_table

T0 = datetime(2027, 1, 5, 12, tzinfo=UTC)


def sample(minute, room=28.0, supply=28.0):
    return {"ts": (T0 + timedelta(minutes=minute)).isoformat(), "room_c": room, "room_rh_pct": 60, "supply_c": supply}


def state(minute, power=True, target=24, mode="cool", source="app"):
    return {"occurred_at": (T0 + timedelta(minutes=minute)).isoformat(), "source": source,
            "target": {"power": power, "mode": mode, "target_c": target}}


def cooling(first=0, minutes=60, on_at=10, slope=0.1):
    """Cuarto a 28 °C que baja `slope` por minuto desde `on_at`."""
    rows = []
    for i in range(first, minutes):
        t = i - on_at
        rows.append(sample(i, 28 - max(t, 0) * slope, 28 if t < 0 else max(28 - 8 * (t + 1), 7)))
    return rows


def build(telemetry, states, periods=()):
    return clean_minutes({"telemetry": telemetry, "state_history": states}, list(periods))


def test_compressor_follows_a_real_cycle():
    # Lecturas del 30 de diciembre de 2026: para a las 17:23 y vuelve a las 17:26.
    supply = [7.36, 12.72, 17.34, 18.68, 17.19, 11.25, 8.41]
    assert compressor([26.1] * 7, supply, [True] + [False] * 6) == [True, False, False, False, True, True, True]


def test_compressor_restarts_unknown_after_gap_or_missing_reading():
    assert compressor([26, 26], [8, 18], [True, True]) == [True, None]
    assert compressor([26, 26, 26], [8, None, 18], [True, False, False]) == [True, None, None]


def test_start_reaches_target():
    starts = find_starts(build(cooling(minutes=100, on_at=31), [state(-60, power=False), state(30)]))
    assert len(starts) == 1
    row = starts.iloc[0]
    # 24,5 °C se alcanza a los 35 minutos.
    assert row.reached and row.minutes_to_target in (35, 36) and row.ended_by == "llegó" and row.usable


def test_start_is_censored_not_dropped():
    cases = {
        "se apagó o cambió de modo": [state(9), state(25, power=False)],
        "cambió la temperatura pedida": [state(9), state(25, target=20)],
        "fin de los datos": [state(9)],
        "temperatura pedida desconocida": [state(9, source="sensor")],
    }
    for reason, states in cases.items():
        row = find_starts(build(cooling(minutes=40), states)).iloc[0]
        assert not row.reached and pd.isna(row.minutes_to_target) and row.ended_by == reason
    hot = find_starts(build(cooling(minutes=70, on_at=31), [state(30, target=28)])).iloc[0]
    assert hot.ended_by == "ya estaba en la temperatura" and not hot.usable
    broken = [r for i, r in enumerate(cooling(minutes=80)) if not 20 <= i < 26]
    assert find_starts(build(broken, [state(9)])).iloc[0].ended_by == "hueco"


def test_compressor_cycles_are_not_new_starts_and_gap_marks_start():
    rows = cooling(minutes=30) + [sample(i, 26, 20) for i in range(30, 40)] + [sample(i, 26, 8) for i in range(40, 60)]
    assert len(find_starts(build(rows, [state(9)]))) == 1
    row = find_starts(build(cooling(first=8), [state(-5)])).iloc[0]
    assert row.after_gap and not row.usable


def test_first_stop_is_recorded_even_if_room_is_still_hot():
    rows = cooling(minutes=40, on_at=31) + [sample(i, 27, 15 + (i - 40) * 2) for i in range(40, 44)]
    row = find_starts(build(rows, [state(30)])).iloc[0]
    assert row.first_stop_min == 9 and row.first_stop_room_c == 27 and not row.reached


def test_bad_period_is_excluded_and_impossible_values_removed():
    period = {"start": pd.Timestamp(T0).tz_convert(ZONE), "end": pd.Timestamp(T0 + timedelta(hours=2)).tz_convert(ZONE),
              "quality": "sonda_fuera"}
    minutes = build(cooling(), [state(9)], [period])
    assert set(minutes.quality) == {"sonda_fuera"} and minutes.compressor.isna().all()
    # -127 °C es lo que devuelve una DS18B20 desconectada.
    assert build([sample(0, supply=-127)], [state(-5)]).quality.tolist() == ["falta_sensor"]


def test_gaps_and_known_causes():
    minutes = build([sample(0), sample(1), sample(6), sample(130), sample(140.4)], [state(-5)])
    at = lambda m: pd.Timestamp(T0 + timedelta(minutes=m)).tz_convert(ZONE)
    gaps = find_gaps(minutes, [{"start": at(0), "end": at(7), "cause": "corte de luz"}])
    assert gaps.cause.tolist() == [
        "corte de luz", "sin Internet (deducido)", "sin corriente o reiniciado (deducido)"]


def test_periods_file_is_valid_and_prepare_runs(tmp_path):
    assert all(load_periods())
    path = tmp_path / "brisa-x.json"
    path.write_text(json.dumps({"telemetry": cooling(), "state_history": [state(9)], "outdoor": [
        {"ts": T0.isoformat(), "outdoor_c": 31, "outdoor_rh_pct": 70}]}), encoding="utf-8")
    data = prepare(path)
    assert len(data["minutes"]) == 60 and data["starts"].outdoor_c.iloc[0] == 31


def test_download_reads_every_page():
    rows = list(range(PAGE + 3))
    asked = []

    def get(path):
        asked.append(path)
        start = int(path.rsplit("=", 1)[1])
        return rows[start:start + PAGE]

    assert read_table(get, "telemetry") == rows and len(asked) == 2
