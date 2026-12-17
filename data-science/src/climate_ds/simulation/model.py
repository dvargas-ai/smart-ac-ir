"""Modelo de una habitación con un equipo de potencia térmica fija."""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
from enum import StrEnum
from math import cos, exp, tau
from random import Random

from .config import SimulationConfig


class Mode(StrEnum):
    COOL = "cool"
    DRY = "dry"
    FAN = "fan"


class Fan(StrEnum):
    AUTO = "auto"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class CommandSource(StrEnum):
    APP = "app"
    REMOTE = "remote"
    SCHEDULE = "schedule"
    TIMER = "timer"
    SAFETY = "safety"


@dataclass(frozen=True)
class TargetState:
    power: bool = False
    target_c: int = 24
    mode: Mode = Mode.COOL
    fan: Fan = Fan.AUTO

    def __post_init__(self) -> None:
        if type(self.power) is not bool:
            raise ValueError("power debe ser booleano")
        if type(self.target_c) is not int or not 16 <= self.target_c <= 31:
            raise ValueError("target_c debe ser un entero de 16 a 31 °C")
        object.__setattr__(self, "mode", Mode(self.mode))
        object.__setattr__(self, "fan", Fan(self.fan))


@dataclass(frozen=True)
class StateChange:
    occurred_at: datetime
    source: CommandSource
    target: TargetState


@dataclass(frozen=True)
class Reading:
    sampled_at: datetime
    room_c: float
    room_rh_pct: float
    supply_c: float
    outdoor_c: float
    compressor_active: bool


class ClimateSimulator:
    """Avanza por pasos fijos sin depender del reloj del sistema."""

    def __init__(self, config: SimulationConfig, *, start_at: datetime) -> None:
        if start_at.utcoffset() is None:
            raise ValueError("start_at requiere zona horaria")
        self.config = config
        self._time = start_at.astimezone(UTC)
        self._local_zone = timezone(timedelta(minutes=config.local_utc_offset_minutes))
        self._step_duration = timedelta(seconds=config.step_seconds)
        self._random = Random(config.seed)
        self._target = TargetState()
        self._room_c = config.initial_room_c
        self._room_rh_pct = config.initial_room_rh_pct
        self._supply_c = config.initial_room_c
        self._compressor_active = False
        self._last_switch_at = self._time - timedelta(seconds=config.min_compressor_off_s)
        self._reading = self._take_reading()

    @property
    def target(self) -> TargetState:
        return self._target

    @property
    def reading(self) -> Reading:
        return self._reading

    def apply_command(self, target: TargetState, *, source: CommandSource = CommandSource.APP) -> StateChange:
        self._target = target
        return StateChange(occurred_at=self._time, source=source, target=target)

    def capture_remote(self, target: TargetState) -> StateChange:
        return self.apply_command(target, source=CommandSource.REMOTE)

    def step(self) -> Reading:
        """Integra un intervalo y toma una muestra al terminarlo."""
        config = self.config
        seconds = config.step_seconds
        self._update_compressor()
        outdoor_c = self._outdoor_c(self._time + self._step_duration / 2)
        cooling_fraction = config.dry_cooling_fraction if self.target.mode == Mode.DRY else 1.0
        cooling_w = config.cooling_w * cooling_fraction if self._compressor_active else 0.0

        # Solución exacta del RC para forzantes constantes durante este paso.
        room_equilibrium_c = outdoor_c + config.resistance_k_per_w * (config.internal_heat_w - cooling_w)
        thermal_constant_s = config.resistance_k_per_w * config.capacity_j_per_k
        self._room_c = _relax(self._room_c, room_equilibrium_c, seconds, thermal_constant_s)

        humidity_equilibrium_pct = config.outdoor_rh_pct
        if self._compressor_active:
            removal = (
                config.dry_rh_removal_pct_per_hour
                if self.target.mode == Mode.DRY
                else config.cool_rh_removal_pct_per_hour
            )
            humidity_equilibrium_pct -= removal * config.humidity_time_constant_s / 3600
        self._room_rh_pct = _bounded_humidity(
            _relax(self._room_rh_pct, humidity_equilibrium_pct, seconds, config.humidity_time_constant_s)
        )

        supply_equilibrium_c = self._room_c
        if self._compressor_active:
            supply_drop_c = {
                Fan.AUTO: config.supply_drop_auto_c,
                Fan.LOW: config.supply_drop_low_c,
                Fan.MEDIUM: config.supply_drop_medium_c,
                Fan.HIGH: config.supply_drop_high_c,
            }[self.target.fan]
            supply_equilibrium_c -= supply_drop_c * cooling_fraction
        self._supply_c = _relax(self._supply_c, supply_equilibrium_c, seconds, config.supply_time_constant_s)

        self._time += self._step_duration
        self._reading = self._take_reading()
        return self._reading

    def _outdoor_c(self, timestamp: datetime) -> float:
        local = timestamp.astimezone(self._local_zone)
        hour = local.hour + local.minute / 60 + (local.second + local.microsecond / 1_000_000) / 3600
        phase = tau * (hour - self.config.outdoor_peak_hour) / 24
        return self.config.outdoor_mean_c + self.config.outdoor_amplitude_c * cos(phase)

    def _update_compressor(self) -> None:
        config = self.config
        elapsed_s = (self._time - self._last_switch_at).total_seconds()
        if not self.target.power or self.target.mode == Mode.FAN:
            active = False
        elif self._compressor_active:
            below_band = self._room_c <= self.target.target_c - config.hysteresis_half_band_c
            active = not (below_band and elapsed_s >= config.min_compressor_on_s)
        else:
            above_band = self._room_c >= self.target.target_c + config.hysteresis_half_band_c
            active = above_band and elapsed_s >= config.min_compressor_off_s

        if active != self._compressor_active:
            self._compressor_active = active
            self._last_switch_at = self._time

    def _take_reading(self) -> Reading:
        temperature_noise = self.config.temperature_noise_c
        humidity_noise = self.config.humidity_noise_pct
        return Reading(
            sampled_at=self._time,
            room_c=self._room_c + self._random.uniform(-temperature_noise, temperature_noise),
            room_rh_pct=_bounded_humidity(self._room_rh_pct + self._random.uniform(-humidity_noise, humidity_noise)),
            supply_c=self._supply_c + self._random.uniform(-temperature_noise, temperature_noise),
            outdoor_c=self._outdoor_c(self._time),
            compressor_active=self._compressor_active,
        )


def _relax(value: float, equilibrium: float, seconds: int, time_constant: float) -> float:
    return equilibrium + (value - equilibrium) * exp(-seconds / time_constant)


def _bounded_humidity(value: float) -> float:
    return min(100.0, max(0.0, value))
