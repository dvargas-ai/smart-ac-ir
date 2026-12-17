from dataclasses import replace
from datetime import UTC, datetime, timedelta
from math import exp

import pytest

from climate_ds.simulation import ClimateSimulator, CommandSource, Fan, Mode, SimulationConfig, TargetState

START = datetime(2026, 1, 5, 5, tzinfo=UTC)


@pytest.fixture
def config() -> SimulationConfig:
    return SimulationConfig.load()


def test_unpowered_room_matches_the_rc_solution(config: SimulationConfig) -> None:
    config = replace(config, outdoor_amplitude_c=0, temperature_noise_c=0)
    simulator = ClimateSimulator(config, start_at=START)
    reading = simulator.step()
    resistance = config.resistance_k_per_w
    equilibrium = config.outdoor_mean_c + resistance * config.internal_heat_w
    expected = equilibrium + (config.initial_room_c - equilibrium) * exp(
        -config.step_seconds / (resistance * config.capacity_j_per_k)
    )
    assert reading.room_c == pytest.approx(expected)
    assert reading.sampled_at == START + timedelta(seconds=config.step_seconds)
    assert not reading.compressor_active


def test_cooling_lowers_room_and_supply_temperature(config: SimulationConfig) -> None:
    cooling = ClimateSimulator(config, start_at=START)
    comparison = ClimateSimulator(config, start_at=START)
    initial = cooling.reading
    change = cooling.apply_command(TargetState(power=True, target_c=22))
    assert change.source == CommandSource.APP
    for _ in range(30 * 60 // config.step_seconds):
        cooling.step()
        comparison.step()

    assert cooling.reading.room_c < initial.room_c - 1
    assert cooling.reading.room_c < comparison.reading.room_c - 1
    assert cooling.reading.supply_c < cooling.reading.room_c - 4
    assert cooling.reading.compressor_active


def test_compressor_cycles_with_hysteresis_and_minimum_times(config: SimulationConfig) -> None:
    config = replace(config, outdoor_mean_c=29, outdoor_amplitude_c=0, temperature_noise_c=0)
    simulator = ClimateSimulator(config, start_at=START)
    simulator.apply_command(TargetState(power=True, target_c=24))
    transitions = []
    for _ in range(12 * 3600 // config.step_seconds):
        before = simulator.reading
        after = simulator.step()
        if before.compressor_active != after.compressor_active:
            transitions.append((before.sampled_at, after.compressor_active))
            if after.compressor_active:
                assert before.room_c >= 24 + config.hysteresis_half_band_c
            else:
                assert before.room_c <= 24 - config.hysteresis_half_band_c

    assert len(transitions) >= 5
    for (start, active), (end, next_active) in zip(transitions, transitions[1:]):
        assert active != next_active
        minimum = config.min_compressor_on_s if active else config.min_compressor_off_s
        assert (end - start).total_seconds() >= minimum


def test_remote_changes_mode_and_short_restart_respects_rest_time(config: SimulationConfig) -> None:
    simulator = ClimateSimulator(config, start_at=START)
    cooling = TargetState(power=True, target_c=22)
    simulator.apply_command(cooling)
    assert simulator.step().compressor_active

    remote = simulator.capture_remote(TargetState(power=True, target_c=25, mode=Mode.FAN, fan=Fan.HIGH))
    assert remote.source == CommandSource.REMOTE
    assert remote.occurred_at == START + timedelta(seconds=config.step_seconds)
    assert simulator.target == remote.target
    assert not simulator.step().compressor_active

    simulator.apply_command(cooling)
    remaining_steps = config.min_compressor_off_s // config.step_seconds - 1
    for _ in range(remaining_steps):
        assert not simulator.step().compressor_active
    assert simulator.step().compressor_active
    simulator.apply_command(replace(cooling, power=False))
    assert not simulator.step().compressor_active


def test_dry_mode_removes_humidity_and_fan_changes_supply(config: SimulationConfig) -> None:
    low, high, dry, off = (ClimateSimulator(config, start_at=START) for _ in range(4))
    low.apply_command(TargetState(power=True, target_c=22, fan=Fan.LOW))
    high.apply_command(TargetState(power=True, target_c=22, fan=Fan.HIGH))
    dry.apply_command(TargetState(power=True, target_c=22, mode=Mode.DRY))
    for _ in range(20 * 60 // config.step_seconds):
        for simulator in (low, high, dry, off):
            simulator.step()

    assert dry.reading.compressor_active
    assert 0 <= dry.reading.room_rh_pct < low.reading.room_rh_pct < off.reading.room_rh_pct <= 100
    assert low.reading.supply_c < high.reading.supply_c
    assert low.reading.room_c == high.reading.room_c


def test_outdoor_daily_cycle_and_reproducible_noise(config: SimulationConfig) -> None:
    same_seed = ClimateSimulator(config, start_at=START)
    other_seed = ClimateSimulator(replace(config, seed=config.seed + 1), start_at=START)
    simulator = ClimateSimulator(config, start_at=START)
    assert simulator.reading == same_seed.reading
    assert simulator.reading != other_seed.reading
    assert simulator.reading is simulator.reading
    for _ in range(24 * 3600 // config.step_seconds):
        sample = simulator.step()
        assert sample == same_seed.step()
        if sample.sampled_at == START + timedelta(hours=15):
            assert sample.outdoor_c == pytest.approx(config.outdoor_mean_c + config.outdoor_amplitude_c)
    assert simulator.reading.outdoor_c == pytest.approx(
        ClimateSimulator(config, start_at=START).reading.outdoor_c
    )


@pytest.mark.parametrize(
    "values",
    [
        {"power": 1},
        {"target_c": 24.5},
        {"target_c": 15},
        {"target_c": 32},
        {"mode": "heat"},
        {"fan": "quiet"},
    ],
)
def test_contract_rejects_invalid_commands(values: dict) -> None:
    with pytest.raises(ValueError):
        TargetState(**values)


def test_config_and_clock_reject_invalid_inputs(config: SimulationConfig) -> None:
    with pytest.raises(ValueError, match="step_seconds"):
        replace(config, step_seconds=7)
    with pytest.raises(ValueError, match="resistance_k_per_w"):
        replace(config, resistance_k_per_w=float("nan"))
    with pytest.raises(ValueError, match="zona horaria"):
        ClimateSimulator(config, start_at=START.replace(tzinfo=None))
