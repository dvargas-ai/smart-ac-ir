from datetime import UTC, datetime, time
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

Mode = Literal["cool", "dry", "fan"]
Fan = Literal["auto", "low", "medium", "high"]
Temperature = Annotated[int, Field(strict=True, ge=16, le=31)]
Extra = Literal["swing_vertical", "swing_horizontal", "eco", "turbo", "sleep", "i_feel", "display", "mute", "clean", "gentle_wind"]
Rating = Literal["cold", "comfortable", "hot"]


def stamp(value: datetime | None = None) -> str:
    current = value or datetime.now(UTC)
    if current.utcoffset() is None:
        raise ValueError("La fecha requiere zona horaria")
    return current.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Target(Model):
    power: bool
    target_c: Temperature
    mode: Mode
    fan: Fan
    extras: dict[Extra, bool] = Field(default_factory=dict)


class Command(Model):
    command_id: UUID
    target: Target
    timer_minutes: Annotated[int, Field(strict=True, ge=30, le=480, multiple_of=30)] | None = None


class Schedule(Model):
    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    enabled: bool
    days: list[Annotated[int, Field(strict=True, ge=1, le=7)]] = Field(min_length=1, max_length=7)
    local_time: Annotated[str, Field(pattern=r"^\d{2}:\d{2}$")]
    target: Target

    @field_validator("local_time")
    @classmethod
    def check_time(cls, value):
        time.fromisoformat(value)
        return value

    @field_validator("days")
    @classmethod
    def check_days(cls, value):
        if len(set(value)) != len(value):
            raise ValueError("Los días deben ser únicos")
        return sorted(value)


class ScheduleWrite(Schedule):
    expected_revision: Annotated[int, Field(ge=1)]


class Limits(Model):
    min_target_c: Temperature = 18
    max_continuous_minutes: Annotated[int, Field(strict=True, ge=1, le=10080)] = 480


class LimitsWrite(Limits):
    expected_revision: Annotated[int, Field(ge=1)]


class Preferences(Model):
    room_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)] = "Dormitorio"
    electricity_rate_usd_per_kwh: Annotated[Decimal, Field(ge=0, max_digits=9, decimal_places=5)] | None = None


class SleepFeedback(Model):
    rating: Rating


class IrFeedback(Model):
    heard_beep: bool
