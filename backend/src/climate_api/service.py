import asyncio
import json
import logging
import re
import sqlite3
from math import isfinite
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from .device import MqttDevice, SimulatedDevice
from .estimates import estimate_compressor
from .lan_device import LanDevice
from .models import Limits, Preferences, Target, stamp

log = logging.getLogger(__name__)


class Problem(Exception):
    def __init__(self, status, code, message):
        self.status, self.code, self.message = status, code, message


def encode(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


class Service:
    def __init__(self, settings, adapter=None):
        self.settings = settings
        self.device_id = settings.device_id
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", self.device_id):
            raise ValueError("BRISA_DEVICE_ID debe usar minúsculas, dígitos y guiones")
        self.zone = ZoneInfo(settings.timezone)
        if adapter is not None:
            self.adapter = adapter
        elif settings.adapter == "lan":
            self.adapter = LanDevice(settings)
        elif settings.adapter == "mqtt":
            self.adapter = MqttDevice(settings)
        else:
            self.adapter = SimulatedDevice()
        self.adapter.emit = self.receive
        settings.path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(settings.path)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys = ON")
        version = self.db.execute("PRAGMA user_version").fetchone()[0]
        if version == 1 and settings.adapter == "lan":
            schema = self.db.execute("SELECT sql FROM sqlite_master WHERE name='devices'").fetchone()[0]
            if "'lan'" not in schema:
                self.db.close()
                raise ValueError("Usa una base nueva para el ESP32 en BRISA_LAN_DATABASE")
        if version == 0:
            self.db.executescript(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8") + "\nPRAGMA user_version=1;")
        elif version != 1:
            self.db.close()
            raise ValueError(f"Versión SQLite no compatible: {version}")
        self.session = None
        self.online = False
        self.measured = None
        self.buffer = {}
        self.changed = asyncio.Event()
        self.extras = ["swing_vertical", "swing_horizontal", "eco", "turbo", "sleep", "i_feel", "display", "mute", "clean", "gentle_wind"] if settings.adapter == "simulated" else []
        self.capabilities = {"modes": ["cool", "dry", "fan"], "fans": ["auto", "low", "medium", "high"],
                             "extras": self.extras, "min_target_c": 16, "max_target_c": 31}
        self.sensors = [] if settings.adapter == "lan" else ["room_c", "room_rh_pct", "supply_c"]
        with self.db:
            self.db.execute(
                """INSERT OR IGNORE INTO devices(id, adapter, model, protocol, capabilities_json, sensors_json)
                   VALUES (?,?,?,?,?,?)""",
                (self.device_id, settings.adapter, "Longtime CS-12H", "TCL112AC", encode(self.capabilities), encode(self.sensors)),
            )
            self.db.execute(
                "INSERT OR IGNORE INTO configurations VALUES (?,?,?,?,?,?)",
                (self.device_id, 1, settings.timezone, encode(Limits().model_dump()), "[]", stamp()),
            )
            if settings.adapter == "lan":
                self.db.execute("UPDATE devices SET protocol_confirmed=1 WHERE id=?", (self.device_id,))
            self.db.execute("INSERT OR IGNORE INTO settings VALUES (?,?,'0.10')", (self.device_id, "Dormitorio"))
            self.db.execute(
                """UPDATE devices SET desired_revision=COALESCE(desired_revision,1), current_session_id=NULL,
                   current_sent_event_id=NULL,current_sent_sequence=NULL, applied_revision=NULL,
                   sync_status='pending' WHERE id=?""", (self.device_id,),
            )
        self.row = self.db.execute

    def notify(self):
        previous, self.changed = self.changed, asyncio.Event()
        previous.set()

    def device_row(self):
        return self.row("SELECT * FROM devices WHERE id=?", (self.device_id,)).fetchone()

    def configuration(self, revision=None):
        revision = revision if revision is not None else self.device_row()["desired_revision"]
        row = self.row("SELECT * FROM configurations WHERE device_id=? AND revision=?", (self.device_id, revision)).fetchone()
        return {"revision": revision, "timezone": row["timezone"], "limits": json.loads(row["limits_json"]),
                "schedules": json.loads(row["schedules_json"])}

    def sync_state(self):
        row = self.device_row()
        return {"desired_revision": row["desired_revision"], "applied_revision": row["applied_revision"],
                "sync_status": row["sync_status"], "reason": row["sync_reason"], "timezone": str(self.zone)}

    def record(self, event_id, kind, source, data, command=None):
        return self.row("INSERT OR IGNORE INTO events VALUES (?,?,?,?,?,?,?,?)",
                        (event_id, self.device_id, command, data.get("occurred_at"), stamp(), kind, source, encode(data))).rowcount

    def command_result(self, command_id=None):
        if command_id is None:
            row = self.row("SELECT * FROM commands WHERE device_id=? ORDER BY acceptance_id DESC LIMIT 1", (self.device_id,)).fetchone()
        else:
            row = self.row("SELECT * FROM commands WHERE device_id=? AND id=?", (self.device_id, command_id)).fetchone()
        if not row:
            return None
        return {**json.loads(row["request_json"]), **{key: row[key] for key in (
            "created_at", "expires_at", "updated_at", "delivery", "effect", "reason", "sent_event_id"
        )}}

    def expire(self):
        now = stamp()
        with self.db:
            self.row("""UPDATE commands SET delivery='timed_out',reason='device_timeout',updated_at=?
                      WHERE device_id=? AND delivery='pending' AND expires_at<=?""", (now, self.device_id, now))
            self.row("""UPDATE commands SET effect='inconclusive',updated_at=?
                      WHERE device_id=? AND effect='waiting' AND effect_deadline_at<=?""", (now, self.device_id, now))

    def sent(self):
        device = self.device_row()
        row = self.row("SELECT payload_json FROM events WHERE id=?", (device["current_sent_event_id"],)).fetchone()
        return {**json.loads(row[0]), "session_id": device["current_session_id"],
                "sequence": device["current_sent_sequence"]} if row else None

    async def command(self, request):
        self.expire()
        command = request.model_dump(mode="json", exclude_unset=True)
        command["target"] = request.target.model_dump(mode="json")
        command_id = command["command_id"]
        previous = self.command_result(command_id)
        if previous:
            if any(previous.get(key, ...) != command.get(key, ...) for key in ("target", "timer_minutes")):
                raise Problem(409, "command_conflict", "El identificador ya se usó con otro comando")
            return previous, False
        if not self.online:
            raise Problem(503, "device_offline", "El equipo está fuera de línea")
        sync = self.sync_state()
        if sync["sync_status"] != "applied":
            raise Problem(409, "config_pending", "La configuración sigue pendiente")
        config = self.configuration()
        self.validate_target(command["target"], config["limits"])
        now = datetime.now(UTC)
        expires = stamp(now + timedelta(seconds=10))
        with self.db:
            self.row("""INSERT INTO commands(id,device_id,session_id,config_revision,request_json,created_at,expires_at,updated_at,delivery,effect)
                        VALUES (?,?,?,?,?,?,?,?,'pending','not_applicable')""",
                     (command_id, self.device_id, self.session, config["revision"], encode(command), stamp(now), expires, stamp(now)))
            self.record(str(uuid4()), "command_accepted", "app", {"occurred_at": stamp(now), "target": command["target"]}, command_id)
        self.notify()
        try:
            await self.adapter.command({**command, "source": "app", "session_id": self.session,
                                        "issued_at": stamp(now), "expires_at": expires, "config_revision": config["revision"]})
        except ConnectionError:
            with self.db:
                self.row("UPDATE commands SET delivery='dispatch_failed',reason='broker_offline',updated_at=? WHERE id=?", (stamp(), command_id))
        except Exception:
            log.warning("Resultado de publicación incierto; se esperará el reporte del dispositivo.", exc_info=True)
        self.notify()
        return self.command_result(command_id), True

    def validate_target(self, target, limits):
        if target["power"] and target["target_c"] < limits["min_target_c"]:
            raise Problem(409, "safety_limit", "La consigna está por debajo del límite")
        extras = self.available_extras()
        if any(key not in extras for key, enabled in target["extras"].items() if enabled):
            raise Problem(422, "unsupported_feature", "El dispositivo no ofrece esa función")

    def available_extras(self):
        return getattr(self.adapter, "extras", []) if self.settings.adapter == "lan" else self.extras

    async def configure(self, expected, *, limits=None, rules=None):
        if rules is not None and self.settings.adapter == "lan":
            raise Problem(422, "unsupported_feature", "El firmware de laboratorio aún no ejecuta horarios")
        config = self.configuration()
        if expected != config["revision"]:
            raise Problem(409, "revision_conflict", "La configuración cambió; vuelve a cargarla")
        limits = limits if limits is not None else config["limits"]
        rules = rules if rules is not None else config["schedules"]
        occupied = set()
        for rule in rules:
            if not rule["enabled"]:
                continue
            self.validate_target(rule["target"], limits)
            slots = {(day, rule["local_time"]) for day in rule["days"]}
            if occupied & slots:
                raise Problem(409, "schedule_overlap", "Dos horarios activos coinciden")
            occupied.update(slots)
        revision = expected + 1
        with self.db:
            self.row("INSERT INTO configurations VALUES (?,?,?,?,?,?)",
                     (self.device_id, revision, config["timezone"], encode(limits), encode(rules), stamp()))
            self.row("UPDATE devices SET desired_revision=?,sync_status='pending',sync_reason=NULL WHERE id=?",
                     (revision, self.device_id))
        try:
            await self.adapter.sync(self.configuration(revision))
        except Exception:
            log.warning("La configuración quedó pendiente de sincronización.", exc_info=True)
        self.notify()

    def receive(self, topic, packet):
        try:
            with self.db:
                self.ingest(topic, packet)
        except (KeyError, ValueError, TypeError, OverflowError, sqlite3.IntegrityError):
            log.warning("Mensaje de dispositivo inválido en %s", topic)
            return
        self.notify()

    def ingest(self, topic, packet):
        if topic == "availability":
            online = packet.get("online")
            if type(online) is not bool:
                raise ValueError("availability")
            if online:
                session = str(UUID(packet["session_id"]))
                if self.session != session:
                    self.measured = None
                    self.row("""UPDATE devices SET current_session_id=?,current_sent_event_id=NULL,current_sent_sequence=NULL,
                                applied_revision=NULL,sync_status='pending' WHERE id=?""", (session, self.device_id))
                self.session, self.online = session, True
                self.row("UPDATE devices SET last_seen_at=? WHERE id=?", (stamp(), self.device_id))
                buffered, self.buffer = self.buffer, {}
                for kind, message in buffered.items():
                    if message["session_id"] == self.session:
                        self.ingest(kind, message)
            elif packet.get("session_id") in (None, self.session):
                self.online = False
                self.interrupt_effect()
            return
        if packet is None and topic == "state/sent":
            self.row("UPDATE devices SET current_sent_event_id=NULL,current_sent_sequence=NULL WHERE id=?", (self.device_id,))
            self.interrupt_effect()
            return

        session = str(UUID(packet["session_id"]))
        current = session == self.session
        if not current and topic in {"state/sent", "schedules/applied"}:
            self.buffer[topic] = packet
        if topic in {"state/sent", "event/remote"}:
            self.ingest_sent(topic, packet, current)
        elif topic == "event/command_result":
            command = str(UUID(packet["command_id"]))
            self.row("""UPDATE commands SET delivery='rejected',reason=?,updated_at=?
                        WHERE id=? AND device_id=? AND session_id=? AND delivery IN ('pending','timed_out')""",
                     (packet["reason"], stamp(), command, self.device_id, session))
        elif topic == "schedules/applied" and current:
            self.ingest_configuration(packet)
        elif topic == "telemetry" and current:
            self.ingest_telemetry(packet)

    def ingest_configuration(self, packet):
        revision = packet["revision"]
        applied = packet["applied_revision"]
        if applied is not None:
            known = self.row("SELECT 1 FROM configurations WHERE device_id=? AND revision=?", (self.device_id, applied)).fetchone()
            if not known:
                raise ValueError("Revisión aplicada desconocida")
        if revision == self.device_row()["desired_revision"]:
            self.row("UPDATE devices SET applied_revision=?,sync_status=?,sync_reason=? WHERE id=?",
                     (applied, packet["status"], packet.get("reason"), self.device_id))

    def interrupt_effect(self):
        self.row("UPDATE commands SET effect='inconclusive',updated_at=? WHERE device_id=? AND effect='waiting'",
                 (stamp(), self.device_id))

    def ingest_sent(self, topic, packet, current):
        packet = dict(packet)
        event = str(UUID(packet["event_id"]))
        seq = packet["sequence"]
        if type(seq) is not int or seq < 0:
            raise ValueError("sequence")
        packet["target"] = Target.model_validate(packet["target"]).model_dump()
        packet["occurred_at"] = stamp(datetime.fromisoformat(packet["occurred_at"]))
        command = self.row("SELECT * FROM commands WHERE id=? AND device_id=?",
                           (packet.get("command_id"), self.device_id)).fetchone()
        self.record(event, "state_sent", packet["source"], packet, command["id"] if command else None)
        previous = self.sent()
        previous_seq = self.device_row()["current_sent_sequence"]
        latest = current and topic == "state/sent" and (previous_seq is None or seq > previous_seq)
        if latest:
            self.interrupt_effect()
            self.row("""UPDATE devices SET current_sent_event_id=?,current_sent_sequence=?,last_seen_at=? WHERE id=?""",
                     (event, seq, stamp(), self.device_id))
        if command and command["delivery"] in {"pending", "timed_out"}:
            delivered = datetime.fromisoformat(packet["occurred_at"])
            valid_time = command["created_at"] <= packet["occurred_at"] <= command["expires_at"]
            previous_target = previous["target"] if previous else None
            reference = self.measured if latest and self.measured else {}
            sampled = reference.get("sampled_at")
            eligible = (previous_target is not None and (not previous_target["power"] or previous_target["mode"] != "cool")
                        and packet["target"]["power"] and packet["target"]["mode"] == "cool"
                        and sampled and timedelta() <= delivered - datetime.fromisoformat(sampled) <= timedelta(seconds=90)
                        and reference.get("supply_c") is not None)
            if valid_time and command["session_id"] == packet["session_id"] and packet["source"] == "app":
                self.row("""UPDATE commands SET delivery='sent',effect=?,sent_event_id=?,reason=NULL,updated_at=?,
                            effect_baseline_supply_c=?,effect_deadline_at=? WHERE id=?""",
                         ("waiting" if eligible else "not_applicable", event, stamp(), reference["supply_c"] if eligible else None,
                          stamp(delivered + timedelta(minutes=5)) if eligible else None, command["id"]))

    def ingest_telemetry(self, packet):
        seq = packet["sequence"]
        if type(seq) is not int or seq < 0:
            raise ValueError("sequence")
        packet = dict(packet)
        for key in ("room_c", "room_rh_pct", "supply_c", "outdoor_c", "rssi_dbm", "uptime_s"):
            value = packet.get(key)
            if value is not None and (type(value) not in (int, float) or not isfinite(value)):
                raise ValueError(key)
        if packet.get("sampled_at") is not None:
            packet["sampled_at"] = stamp(datetime.fromisoformat(packet["sampled_at"]))
        packet["received_at"] = stamp()
        prior = self.measured if self.measured and self.measured["session_id"] == packet["session_id"] else None
        if prior and seq <= prior["sequence"]:
            return
        packet["estimated_compressor"] = estimate_compressor(packet, prior)
        cols = ("session_id", "sequence", "sampled_at", "received_at", "room_c", "room_rh_pct", "supply_c",
                "rssi_dbm", "uptime_s", "firmware_version", "quality_flags_json", "estimated_compressor")
        flags = packet.get("quality_flags", [])
        if not isinstance(flags, list) or not all(isinstance(flag, str) for flag in flags):
            raise ValueError("quality_flags")
        self.row("""INSERT OR IGNORE INTO telemetry(device_id,session_id,sequence,sampled_at,received_at,room_c,room_rh_pct,
                    supply_c,rssi_dbm,uptime_s,firmware_version,quality_flags_json,estimated_compressor)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                 (self.device_id, *(encode(flags) if col == "quality_flags_json" else packet.get(col) for col in cols)))
        self.row("UPDATE devices SET last_seen_at=? WHERE id=?", (packet["received_at"], self.device_id))
        self.measured = packet
        if packet.get("sampled_at") and prior and prior.get("sampled_at"):
            self.detect_effect(prior, packet)

    def detect_effect(self, prior, packet):
        waiting = self.row("""SELECT c.*,e.occurred_at FROM commands c JOIN events e ON c.sent_event_id=e.id
                           WHERE c.device_id=? AND c.effect='waiting'""", (self.device_id,)).fetchall()
        for row in waiting:
            if not row["occurred_at"] < prior["sampled_at"] < packet["sampled_at"] <= row["effect_deadline_at"]:
                continue
            if datetime.fromisoformat(packet["sampled_at"]) - datetime.fromisoformat(prior["sampled_at"]) >= timedelta(seconds=90):
                continue
            if all(sample.get("room_c") is not None and sample.get("supply_c") is not None
                   and row["effect_baseline_supply_c"] - sample["supply_c"] >= 3
                   and sample["room_c"] - sample["supply_c"] >= 4 for sample in (prior, packet)):
                self.row("UPDATE commands SET effect='detected',updated_at=? WHERE id=?", (stamp(), row["id"]))

    def status(self):
        self.expire()
        state = self.device_row()
        measured = self.measured
        if measured is None:
            row = self.row("SELECT * FROM telemetry WHERE device_id=? ORDER BY id DESC LIMIT 1", (self.device_id,)).fetchone()
            measured = dict(row) if row else None
            if measured:
                measured["quality_flags"] = json.loads(measured.pop("quality_flags_json"))
        if measured:
            age = datetime.now(UTC) - datetime.fromisoformat(measured.get("sampled_at") or measured["received_at"])
            stale = not self.online or measured["session_id"] != self.session or age.total_seconds() > 90
            measured = {**measured, "stale": stale,
                        "estimated_compressor": "unknown" if stale else measured["estimated_compressor"]}
        device = {"device_id": self.device_id, "adapter": self.settings.adapter, "online": self.online,
                  "last_seen_at": state["last_seen_at"], "model": state["model"], "protocol": state["protocol"],
                  "protocol_confirmed": bool(state["protocol_confirmed"]), "sensors": self.sensors,
                  "capabilities": {**self.capabilities, "extras": self.available_extras()},
                  "applied_revision": state["applied_revision"]}
        for key in ("rssi_dbm", "uptime_s", "firmware_version"):
            device[key] = measured.get(key) if measured else None
        if self.settings.adapter == "lan":
            device.update(getattr(self.adapter, "diagnostics", {}))
        return {"server_time": stamp(), "desired": self.command_result(), "sent": self.sent(),
                "measured": measured, "device": device, "configuration": self.sync_state()}

    def preferences(self):
        return dict(self.row("SELECT room_name,electricity_rate_usd_per_kwh FROM settings WHERE device_id=?",
                             (self.device_id,)).fetchone())

    def save_preferences(self, values: Preferences):
        with self.db:
            self.row("UPDATE settings SET room_name=?,electricity_rate_usd_per_kwh=? WHERE device_id=?",
                     (values.room_name, str(values.electricity_rate_usd_per_kwh)
                      if values.electricity_rate_usd_per_kwh is not None else None, self.device_id))
        return self.preferences()
