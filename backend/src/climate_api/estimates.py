from datetime import UTC, date, datetime, time, timedelta
from typing import Protocol

from .models import stamp


class Estimator(Protocol):
    def eta(self, measured, target_c): ...
    def energy(self, active_seconds): ...


def estimate_compressor(sample, previous):
    if not sample.get("sampled_at") or sample.get("room_c") is None or sample.get("supply_c") is None:
        return "unknown"
    delta = sample["room_c"] - sample["supply_c"]
    if delta >= 4:
        return "active"
    if delta <= 2:
        return "idle"
    if previous and previous.get("sampled_at"):
        gap = datetime.fromisoformat(sample["sampled_at"]) - datetime.fromisoformat(previous["sampled_at"])
        if timedelta() < gap <= timedelta(seconds=90):
            return previous["estimated_compressor"]
    return "unknown"


def interval(value, unit, method, low, high):
    return {"value": round(value, 4), "low": round(value * low, 4), "high": round(value * high, 4),
            "unit": unit, "method": method}


class SimpleEstimator:
    def eta(self, measured, target_c):
        if not measured or measured["stale"] or measured["room_c"] is None:
            return None
        return interval(max(0, measured["room_c"] - target_c) / 0.06, "min", "fixed_cooling_rate", 0.7, 1.5)

    def energy(self, active_seconds):
        return interval(active_seconds * 1.082 / 3600, "kWh", "estimated_duty", 0.85, 1.15)


def calendar_bounds(period, day, zone):
    if period == "day":
        first, end = day, day + timedelta(days=1)
    elif period == "week":
        first = day - timedelta(days=day.weekday())
        end = first + timedelta(days=7)
    else:
        first = day.replace(day=1)
        end = (first + timedelta(days=32)).replace(day=1)
    return tuple(datetime.combine(value, time(), zone).astimezone(UTC) for value in (first, end))


def series(service, start, end, stride, estimator):
    sql = """SELECT t.*, (SELECT json_extract(e.payload_json,'$.target.target_c') FROM events e
          WHERE e.device_id=t.device_id AND e.type='state_sent' AND e.occurred_at<=t.sampled_at
          ORDER BY e.occurred_at DESC,e.rowid DESC LIMIT 1) AS target_c
          FROM telemetry t WHERE device_id=? AND sampled_at>=? AND sampled_at<? ORDER BY sampled_at,id"""
    rows = list(service.row(sql, (service.device_id, stamp(start - timedelta(seconds=90)), stamp(end + timedelta(seconds=90)))))
    times = [datetime.fromisoformat(row["sampled_at"]) for row in rows]
    slots = []
    active_total = observed_total = 0
    left = start
    index = 0
    now = datetime.now(UTC)
    while left < end:
        right = min(left + stride, end)
        while index + 1 < len(times) and times[index + 1] <= left:
            index += 1
        active = observed = 0
        means = {key: [] for key in ("room_c", "room_rh_pct", "supply_c", "target_c")}
        j = index
        while j < len(times) and times[j] < right and times[j] <= now:
            row = rows[j]
            if times[j] >= left:
                for key, values in means.items():
                    if row[key] is not None:
                        values.append(row[key])
            if j + 1 < len(times):
                gap = (times[j + 1] - times[j]).total_seconds()
                status = row["estimated_compressor"]
                if 0 < gap <= 90 and rows[j + 1]["session_id"] == row["session_id"] and status != "unknown":
                    seconds = max(0, (min(right, times[j + 1], now) - max(left, times[j])).total_seconds())
                    observed += seconds
                    if status == "active":
                        active += seconds
            j += 1
        denominator = max(0, (min(right, now) - left).total_seconds())
        slots.append({"from": stamp(left), "to": stamp(right),
                      **{key: round(sum(values) / len(values), 2) if values else None for key, values in means.items()},
                      "compressor_duty_pct": round(active / observed * 100, 2) if observed else None,
                      "observed_seconds": observed, "coverage_pct": round(observed / denominator * 100, 2) if denominator else None,
                      "energy": estimator.energy(active) if observed else None})
        active_total += active
        observed_total += observed
        left = right
    return slots, observed_total, active_total


def history(service, period, day: date, estimator):
    start, end = calendar_bounds(period, day, service.zone)
    stride = timedelta(hours=1) if period == "day" else timedelta(days=1)
    slots, observed, active = series(service, start, end, stride, estimator)
    rate = service.preferences()["electricity_rate_usd_per_kwh"]

    def cost(energy):
        if energy is None or rate is None:
            return None
        return {**energy, **{key: round(energy[key] * float(rate), 4) for key in ("value", "low", "high")}, "unit": "USD"}

    for slot in slots:
        slot["cost"] = cost(slot["energy"])
    energy = estimator.energy(active) if observed else None
    previous = None
    if period == "week":
        _, previous_observed, previous_active = series(service, start - timedelta(days=7), start, stride, estimator)
        if previous_observed:
            previous = round(previous_active / 3600, 3)
    return {"period": period, "timezone": str(service.zone), "from": stamp(start), "to": stamp(end), "items": slots,
            "summary": {"observed_seconds": observed, "estimated_usage_hours": round(active / 3600, 3) if observed else None,
                        "previous_week_usage_hours": previous, "energy": energy, "cost": cost(energy),
                        "compressor_duty_pct": round(active / observed * 100, 2) if observed else None}}
