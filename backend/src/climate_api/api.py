import asyncio
import base64
import csv
import io
import json
from contextlib import asynccontextmanager, suppress
from datetime import UTC, date, datetime, time, timedelta
from typing import Annotated, Literal
from urllib.parse import urlsplit
from uuid import UUID, uuid4

from fastapi import FastAPI, Query, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse

from .config import Settings
from .device import SimulatedDevice
from .estimates import SimpleEstimator, history
from .models import Command, IrFeedback, LimitsWrite, Preferences, ScheduleWrite, SleepFeedback, Target, stamp
from .service import Problem, Service, encode

PREFIX = "/api/v1"
CSV_COLS = ("sampled_at", "received_at", "room_c", "room_rh_pct", "supply_c", "rssi_dbm", "uptime_s", "firmware_version", "quality_flags")


def error(code, message, details=None):
    return {"code": code, "message": message, "details": details}


def same_origin(headers):
    try:
        origin = urlsplit(headers.get("origin", ""))
    except ValueError:
        return False
    return origin.scheme in {"http", "https"} and origin.netloc == headers.get("host")


def range_bounds(from_at, to_at, days=7):
    end = to_at or datetime.now(UTC)
    start = from_at or end - timedelta(days=days)
    if start.utcoffset() is None or end.utcoffset() is None or start >= end:
        raise Problem(422, "invalid_range", "El intervalo debe crecer y usar zona horaria")
    return stamp(start), stamp(end)


def paging(cursor):
    if cursor is None:
        return "", 0
    try:
        timestamp, id_value = json.loads(base64.urlsafe_b64decode(cursor))
        if not isinstance(timestamp, str) or not isinstance(id_value, int) or id_value < 0:
            raise ValueError("cursor")
        datetime.fromisoformat(timestamp)
        return timestamp, id_value
    except (ValueError, TypeError, OverflowError):
        raise Problem(422, "invalid_cursor", "Cursor inválido") from None


def page(service, kind, bounds, limit, cursor):
    # Ambas expresiones provienen del servidor, nunca de parámetros HTTP.
    field = "sampled_at" if kind == "telemetry" else "occurred_at"
    timestamp = f"COALESCE({field},received_at)"
    rows = service.row(f"""SELECT rowid AS page_id, {timestamp} AS page_time,* FROM {kind}
                          WHERE device_id=? AND {timestamp}>=? AND {timestamp}<? AND ({timestamp},rowid)>(?,?)
                          ORDER BY {timestamp},rowid LIMIT ?""",
                       (service.device_id, *bounds, *paging(cursor), limit + 1)).fetchall()
    next_cursor = None
    if len(rows) > limit:
        last = rows[limit - 1]
        next_cursor = base64.urlsafe_b64encode(encode([last["page_time"], last["page_id"]]).encode()).decode()
    items = []
    for row in rows[:limit]:
        item = {key: row[key] for key in row.keys() if key not in {"page_id", "page_time"}}
        key = "quality_flags" if kind == "telemetry" else "payload"
        item[key] = json.loads(item.pop(f"{key}_json"))
        items.append(item)
    return {"items": items, "next_cursor": next_cursor}


def next_run(rule, now):
    if not rule["enabled"]:
        return None
    at = time.fromisoformat(rule["local_time"])
    for offset in range(8):
        day = now.date() + timedelta(days=offset)
        candidate = datetime.combine(day, at, now.tzinfo)
        if day.isoweekday() in rule["days"] and candidate > now:
            return stamp(candidate)
    return None


def create_app(settings=None, adapter=None):
    settings = settings or Settings.load()
    estimator = SimpleEstimator()

    @asynccontextmanager
    async def lifespan(app):
        service = Service(settings, adapter)
        app.state.service = service
        await service.adapter.sync(service.configuration())
        task = asyncio.create_task(service.adapter.run())
        await asyncio.sleep(0)
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
            service.db.close()

    app = FastAPI(title="Brisa · API local", version="1.0.0", lifespan=lifespan)

    def service():
        return app.state.service

    @app.middleware("http")
    async def protect_writes(request: Request, call_next):
        if request.method in {"POST", "PUT", "DELETE", "PATCH"} and (
            ("origin" in request.headers and not same_origin(request.headers))
            or request.headers.get("sec-fetch-site") == "cross-site"
        ):
            return JSONResponse(error("invalid_origin", "Origen de navegador no autorizado"), status_code=403)
        return await call_next(request)

    @app.exception_handler(Problem)
    async def handle_problem(_request, exc):
        return JSONResponse(error(exc.code, exc.message), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def handle_validation(_request, exc):
        return JSONResponse(error("invalid_input", "Revisa los campos de la solicitud",
                                  [{"field": ".".join(map(str, item["loc"])), "type": item["type"]} for item in exc.errors()]),
                            status_code=422)

    @app.get(PREFIX + "/status")
    async def status():
        return service().status()

    @app.get(PREFIX + "/device")
    async def device():
        return service().status()["device"]

    @app.post(PREFIX + "/commands", status_code=202)
    async def commands(request: Command, response: Response):
        result, created = await service().command(request)
        if not created:
            response.status_code = 200
        return result

    @app.get(PREFIX + "/commands/{command_id}")
    async def get_command(command_id: UUID):
        service().expire()
        result = service().command_result(str(command_id))
        if not result:
            raise Problem(404, "command_not_found", "No se encontró el comando")
        return result

    def schedules():
        config = service().configuration()
        sync = service().sync_state()
        now = datetime.now(service().zone)
        applied = {rule["id"]: rule for rule in service().configuration(sync["applied_revision"])["schedules"]} if sync["applied_revision"] else {}
        return {"items": [{**rule, "next_run_at": next_run(rule, now) if applied.get(rule["id"]) == rule else None}
                          for rule in config["schedules"]], **sync}

    @app.get(PREFIX + "/schedules")
    async def get_schedules():
        return schedules()

    @app.post(PREFIX + "/schedules", status_code=201)
    async def create_schedule(request: ScheduleWrite):
        rule = {"id": str(uuid4()), **request.model_dump(exclude={"expected_revision"})}
        await service().configure(request.expected_revision, rules=[*service().configuration()["schedules"], rule])
        return {"item": rule, **schedules()}

    @app.put(PREFIX + "/schedules/{rule_id}")
    async def update_schedule(rule_id: UUID, request: ScheduleWrite):
        rule = {"id": str(rule_id), **request.model_dump(exclude={"expected_revision"})}
        existing = service().configuration()["schedules"]
        if not any(item["id"] == str(rule_id) for item in existing):
            raise Problem(404, "schedule_not_found", "No se encontró el horario")
        await service().configure(request.expected_revision, rules=[rule if item["id"] == str(rule_id) else item for item in existing])
        return {"item": rule, **schedules()}

    @app.delete(PREFIX + "/schedules/{rule_id}")
    async def delete_schedule(rule_id: UUID, expected_revision: Annotated[int, Query(ge=1)]):
        existing = service().configuration()["schedules"]
        rules = [item for item in existing if item["id"] != str(rule_id)]
        if len(rules) == len(existing):
            raise Problem(404, "schedule_not_found", "No se encontró el horario")
        await service().configure(expected_revision, rules=rules)
        return schedules()

    @app.get(PREFIX + "/limits")
    async def get_limits():
        return {**service().configuration()["limits"], **service().sync_state()}

    @app.put(PREFIX + "/limits")
    async def update_limits(request: LimitsWrite):
        await service().configure(request.expected_revision, limits=request.model_dump(exclude={"expected_revision"}))
        return await get_limits()

    @app.get(PREFIX + "/settings")
    async def get_settings():
        return service().preferences()

    @app.put(PREFIX + "/settings")
    async def update_settings(request: Preferences):
        return service().save_preferences(request)

    @app.get(PREFIX + "/telemetry")
    async def telemetry(from_at: Annotated[datetime | None, Query(alias="from")] = None,
                        to: datetime | None = None, limit: Annotated[int, Query(ge=1, le=1000)] = 100, cursor: str | None = None):
        return page(service(), "telemetry", range_bounds(from_at, to), limit, cursor)

    @app.get(PREFIX + "/events")
    async def events(from_at: Annotated[datetime | None, Query(alias="from")] = None,
                     to: datetime | None = None, limit: Annotated[int, Query(ge=1, le=1000)] = 100, cursor: str | None = None):
        return page(service(), "events", range_bounds(from_at, to), limit, cursor)

    @app.get(PREFIX + "/history")
    async def get_history(period: Literal["day", "week", "month"] = "day",
                          day: Annotated[date | None, Query(alias="date")] = None):
        return history(service(), period, day or datetime.now(service().zone).date(), estimator)

    @app.get(PREFIX + "/telemetry.csv")
    async def export(from_at: Annotated[datetime | None, Query(alias="from")] = None, to: datetime | None = None):
        bounds = range_bounds(from_at, to, days=30)

        async def stream():
            buffer = io.StringIO()
            writer = csv.DictWriter(buffer, fieldnames=CSV_COLS, extrasaction="ignore")
            writer.writeheader()
            yield buffer.getvalue()
            cursor = None
            while True:
                buffer.seek(0)
                buffer.truncate(0)
                result = page(service(), "telemetry", bounds, 1000, cursor)
                for item in result["items"]:
                    writer.writerow({**item, "quality_flags": encode(item["quality_flags"])})
                yield buffer.getvalue()
                cursor = result["next_cursor"]
                if cursor is None:
                    break

        return StreamingResponse(stream(), media_type="text/csv",
                                 headers={"Content-Disposition": 'attachment; filename="brisa-telemetry.csv"'})

    @app.get(PREFIX + "/predictions/time-to-target")
    async def predict(target_c: Annotated[int, Query(ge=16, le=31)]):
        snapshot = service().status()
        sent = snapshot["sent"]
        cooling = sent and sent["target"]["power"] and sent["target"]["mode"] != "fan"
        estimate = estimator.eta(snapshot["measured"], target_c) if cooling else None
        return {"estimate": estimate, "reason": None if estimate is not None else "missing_or_inactive"}

    @app.get(PREFIX + "/sleep-feedback/{local_date}")
    async def read_sleep(local_date: date):
        result = service().row("SELECT rating FROM sleep_feedback WHERE device_id=? AND local_date=?",
                               (service().device_id, local_date.isoformat())).fetchone()
        return {"local_date": local_date, "rating": result[0] if result else None}

    @app.put(PREFIX + "/sleep-feedback/{local_date}")
    async def write_sleep(local_date: date, body: SleepFeedback):
        svc = service()
        with svc.db:
            svc.row("INSERT OR REPLACE INTO sleep_feedback VALUES (?,?,?,?)",
                    (svc.device_id, local_date.isoformat(), body.rating, stamp()))
        return await read_sleep(local_date)

    @app.put(PREFIX + "/device/ir-tests/{command_id}/feedback")
    async def feedback(command_id: UUID, body: IrFeedback):
        svc = service()
        command = svc.command_result(str(command_id))
        if not command:
            raise Problem(404, "command_not_found", "No se encontró el comando")
        if command["delivery"] != "sent":
            raise Problem(409, "command_not_sent", "La orden aún no se emitió")
        simulated = settings.adapter == "simulated"
        with svc.db:
            svc.row("INSERT OR REPLACE INTO ir_test_feedback VALUES (?,?,?,?)",
                    (str(command_id), body.heard_beep, simulated, stamp()))
        return {"command_id": command_id, "heard_beep": body.heard_beep, "simulated": simulated}

    @app.post(PREFIX + "/simulation/remote")
    async def remote(target: Target):
        if not isinstance(service().adapter, SimulatedDevice):
            raise Problem(404, "simulation_only", "Acción disponible en el simulador")
        service().adapter.report_target(target.model_dump(), "remote")
        return service().status()

    @app.websocket(PREFIX + "/stream")
    async def stream(socket: WebSocket):
        if "origin" in socket.headers and not same_origin(socket.headers):
            await socket.close(code=1008)
            return
        await socket.accept()
        sequence = 0
        inbound = asyncio.create_task(socket.receive())
        try:
            while True:
                svc = service()
                changed = svc.changed
                sequence += 1
                await socket.send_json({"type": "snapshot", "sequence": sequence, "data": svc.status()})
                update = asyncio.create_task(changed.wait())
                try:
                    ready, _ = await asyncio.wait({update, inbound}, timeout=2, return_when=asyncio.FIRST_COMPLETED)
                    if inbound in ready:
                        if inbound.result()["type"] == "websocket.disconnect":
                            return
                        inbound = asyncio.create_task(socket.receive())
                finally:
                    update.cancel()
        except WebSocketDisconnect:
            pass
        finally:
            inbound.cancel()

    return app


app = create_app()
