from csv import DictReader
from dataclasses import replace
from datetime import datetime, timedelta

import pytest

from climate_ds.simulation import ClimateSimulator, SimulationConfig
from climate_ds.simulation.generate import write_week


def test_week_is_complete_labeled_and_reproducible(tmp_path) -> None:
    config = SimulationConfig.load()
    path = tmp_path / "week.csv"
    expected_count = 7 * 24 * 120
    assert write_week(path, config) == expected_count
    first_bytes = path.read_bytes()
    assert write_week(path, config) == expected_count
    assert path.read_bytes() == first_bytes

    with path.open(encoding="utf-8", newline="") as file:
        rows = list(DictReader(file))

    assert len(rows) == expected_count
    assert all(row["is_synthetic"] == "true" for row in rows)
    assert {row["mode"] for row in rows} == {"cool", "dry", "fan"}
    assert {row["compressor_active"] for row in rows} == {"true", "false"}
    assert {row["command_source"] for row in rows} == {"", "app", "remote", "schedule"}
    assert all(0 <= float(row["room_rh_pct"]) <= 100 for row in rows)
    times = [datetime.fromisoformat(row["sampled_at"]) for row in rows]
    assert rows[0]["sampled_at"] == "2026-01-05T05:00:00Z"
    assert all(end - start == timedelta(seconds=30) for start, end in zip(times, times[1:]))
    assert times[-1] - times[0] + timedelta(seconds=30) == timedelta(days=7)
    assert max(float(row["outdoor_c"]) for row in rows) == 32.5


def test_failed_export_preserves_existing_csv(tmp_path, monkeypatch) -> None:
    path = tmp_path / "week.csv"
    path.write_text("anterior", encoding="utf-8")

    def fail_step(self):
        raise RuntimeError("Fallo de integración simulado")

    monkeypatch.setattr(ClimateSimulator, "step", fail_step)
    with pytest.raises(RuntimeError, match="Fallo de integración"):
        write_week(path, replace(SimulationConfig.load(), step_seconds=60))
    assert path.read_text(encoding="utf-8") == "anterior"
    assert list(tmp_path.iterdir()) == [path]
