"""Carga y valida los parámetros del modelo térmico."""

from dataclasses import dataclass, fields
from importlib.resources import files
from math import isfinite
from pathlib import Path
import tomllib


@dataclass(frozen=True)
class SimulationConfig:
    seed: int
    step_seconds: int
    local_utc_offset_minutes: int
    initial_room_c: float
    initial_room_rh_pct: float
    resistance_k_per_w: float
    capacity_j_per_k: float
    cooling_w: float
    dry_cooling_fraction: float
    internal_heat_w: float
    outdoor_mean_c: float
    outdoor_amplitude_c: float
    outdoor_peak_hour: float
    outdoor_rh_pct: float
    humidity_time_constant_s: float
    cool_rh_removal_pct_per_hour: float
    dry_rh_removal_pct_per_hour: float
    hysteresis_half_band_c: float
    min_compressor_on_s: int
    min_compressor_off_s: int
    supply_time_constant_s: float
    supply_drop_auto_c: float
    supply_drop_low_c: float
    supply_drop_medium_c: float
    supply_drop_high_c: float
    temperature_noise_c: float
    humidity_noise_pct: float

    @classmethod
    def load(cls, path: Path | None = None) -> "SimulationConfig":
        source = Path(path) if path is not None else files(__package__).joinpath("default.toml")
        with source.open("rb") as file:
            return cls(**tomllib.load(file))

    def __post_init__(self) -> None:
        for field in fields(self):
            value = getattr(self, field.name)
            allowed_types = (int,) if field.type is int else (int, float)
            if type(value) not in allowed_types or not isfinite(value):
                raise ValueError(f"Parámetro numérico inválido: {field.name}")

        if self.step_seconds <= 0 or 60 % self.step_seconds:
            raise ValueError("step_seconds debe ser un divisor positivo de 60")
        if not -1440 < self.local_utc_offset_minutes < 1440:
            raise ValueError("Desplazamiento UTC inválido")
        if not 0 <= self.outdoor_peak_hour < 24:
            raise ValueError("La hora del pico exterior debe estar entre 0 y 24 horas")
        if not 0 <= self.initial_room_rh_pct <= 100 or not 0 <= self.outdoor_rh_pct <= 100:
            raise ValueError("La humedad relativa debe estar entre 0 y 100 %")
        if not 0 < self.dry_cooling_fraction <= 1:
            raise ValueError("La fracción de enfriamiento en modo seco debe estar en (0, 1]")

        positive = (
            self.resistance_k_per_w,
            self.capacity_j_per_k,
            self.cooling_w,
            self.humidity_time_constant_s,
            self.hysteresis_half_band_c,
            self.supply_time_constant_s,
        )
        nonnegative = (
            self.internal_heat_w,
            self.outdoor_amplitude_c,
            self.cool_rh_removal_pct_per_hour,
            self.dry_rh_removal_pct_per_hour,
            self.min_compressor_on_s,
            self.min_compressor_off_s,
            self.supply_drop_auto_c,
            self.supply_drop_low_c,
            self.supply_drop_medium_c,
            self.supply_drop_high_c,
            self.temperature_noise_c,
            self.humidity_noise_pct,
        )
        if min(positive) <= 0 or min(nonnegative) < 0:
            raise ValueError("Los parámetros térmicos, tiempos y ruidos deben respetar sus mínimos")
