"""Genera una semana de telemetría etiquetada como sintética."""

from argparse import ArgumentParser
from csv import writer
from dataclasses import replace
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile

from .config import SimulationConfig
from .model import ClimateSimulator, CommandSource, Fan, Mode, TargetState

FIELDS = (
    "sampled_at",
    "is_synthetic",
    "room_c",
    "room_rh_pct",
    "supply_c",
    "outdoor_c",
    "compressor_active",
    "power",
    "target_c",
    "mode",
    "fan",
    "command_source",
)


def _weekly_commands() -> dict[int, tuple[TargetState, CommandSource]]:
    commands = {}
    for day in range(7):
        minutes = day * 24 * 60
        night = TargetState(power=True, target_c=24 if day < 5 else 23, fan=Fan.LOW)
        afternoon = TargetState(
            power=True,
            target_c=25,
            mode=Mode.DRY if day % 2 == 0 else Mode.FAN,
            fan=Fan.MEDIUM,
        )
        if day > 0:
            commands[minutes + 390] = (TargetState(), CommandSource.SCHEDULE)
        commands[minutes + 780] = (afternoon, CommandSource.REMOTE)
        commands[minutes + 900] = (replace(afternoon, power=False), CommandSource.REMOTE)
        commands[minutes + 1320] = (night, CommandSource.SCHEDULE)
        if day in (2, 5):
            commands[minutes + 1380] = (replace(night, target_c=25, fan=Fan.AUTO), CommandSource.APP)
    return commands


def write_week(path: Path, config: SimulationConfig) -> int:
    """Publica el CSV completo por reemplazo y devuelve el número de filas."""
    zone = timezone(timedelta(minutes=config.local_utc_offset_minutes))
    start_at = datetime(2026, 1, 5, tzinfo=zone).astimezone(UTC)
    simulator = ClimateSimulator(config, start_at=start_at)
    commands = _weekly_commands()
    count = 7 * 24 * 3600 // config.step_seconds
    path.parent.mkdir(parents=True, exist_ok=True)

    temp_path = None
    try:
        with NamedTemporaryFile(
            mode="w", encoding="utf-8", newline="", dir=path.parent, delete=False
        ) as file:
            temp_path = Path(file.name)
            csv = writer(file, lineterminator="\n")
            csv.writerow(FIELDS)
            for index in range(count):
                elapsed_s = index * config.step_seconds
                minute, second = divmod(elapsed_s, 60)
                planned = commands.get(minute) if second == 0 else None
                source = ""
                if planned is not None:
                    target, origin = planned
                    if origin == CommandSource.REMOTE:
                        change = simulator.capture_remote(target)
                    else:
                        change = simulator.apply_command(target, source=origin)
                    source = change.source.value

                sample = simulator.reading
                target = simulator.target
                csv.writerow(
                    (
                        sample.sampled_at.isoformat().replace("+00:00", "Z"),
                        "true",
                        f"{sample.room_c:.2f}",
                        f"{sample.room_rh_pct:.2f}",
                        f"{sample.supply_c:.2f}",
                        f"{sample.outdoor_c:.2f}",
                        str(sample.compressor_active).lower(),
                        str(target.power).lower(),
                        target.target_c,
                        target.mode.value,
                        target.fan.value,
                        source,
                    )
                )
                if index + 1 < count:
                    simulator.step()
        temp_path.replace(path)
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)
    return count


def main() -> None:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, help="Ruta al TOML de parámetros")
    parser.add_argument("--output", type=Path, default=Path("data/synthetic/brisa-week.csv"))
    args = parser.parse_args()
    count = write_week(args.output, SimulationConfig.load(args.config))
    print(f"{count} filas SINTÉTICAS escritas en {args.output}")


if __name__ == "__main__":
    main()
