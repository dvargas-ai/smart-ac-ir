import asyncio
import json
import logging
from abc import ABC, abstractmethod
from datetime import UTC, datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

import aiomqtt
from climate_ds.simulation import ClimateSimulator, SimulationConfig, TargetState

from .models import stamp

log = logging.getLogger(__name__)
TOPICS = {"availability", "state/sent", "telemetry", "event/remote", "event/command_result", "schedules/applied"}


class DeviceAdapter(ABC):
    def __init__(self):
        self.emit = lambda topic, message: None
        self.configuration = None

    @abstractmethod
    async def run(self): ...

    @abstractmethod
    async def command(self, packet): ...

    @abstractmethod
    async def sync(self, configuration): ...


class SimulatedDevice(DeviceAdapter):
    def __init__(self):
        super().__init__()
        self.started = datetime.now(UTC)
        self.model = ClimateSimulator(SimulationConfig.load(), start_at=self.started)
        self.session = str(uuid4())
        self.sequence = 0
        self.samples = 0
        self.target = {"power": False, "target_c": 24, "mode": "cool", "fan": "auto", "extras": {}}
        self.timer_end = None
        self.powered_since = None
        self.executed = set()

    async def run(self):
        self.emit("availability", {"online": True, "session_id": self.session})
        if self.configuration:
            await self.sync(self.configuration)
        self.report_target(self.target, "device")
        self.sample()
        while True:
            await asyncio.sleep(self.model.config.step_seconds)
            self.tick()

    def tick(self):
        self.model.step()
        self.run_automation(self.model.reading.sampled_at)
        self.sample()

    def run_automation(self, now):
        if self.configuration is None:
            return
        limits = self.configuration["limits"]
        if self.powered_since and now >= self.powered_since + timedelta(minutes=limits["max_continuous_minutes"]):
            self.report_target({**self.target, "power": False}, "safety")
        elif self.timer_end and now >= self.timer_end:
            self.report_target({**self.target, "power": False}, "timer")

        local = now.astimezone(ZoneInfo(self.configuration["timezone"]))
        minute = local.strftime("%H:%M")
        for rule in self.configuration["schedules"]:
            key = (rule["id"], local.date(), minute)
            if rule["enabled"] and local.isoweekday() in rule["days"] and minute == rule["local_time"] and key not in self.executed:
                self.executed = {previous for previous in self.executed if previous[1] == local.date()}
                self.executed.add(key)
                target = rule["target"] if rule["target"]["power"] else {**self.target, "power": False}
                self.report_target(target, "schedule")

    def sample(self):
        reading = self.model.reading
        self.samples += 1
        self.emit("telemetry", {
            "session_id": self.session, "sequence": self.samples, "sampled_at": stamp(reading.sampled_at),
            "room_c": round(reading.room_c, 2), "room_rh_pct": round(reading.room_rh_pct, 2),
            "supply_c": round(reading.supply_c, 2), "outdoor_c": round(reading.outdoor_c, 2),
            "rssi_dbm": None, "uptime_s": int((reading.sampled_at - self.started).total_seconds()),
            "firmware_version": "simulator", "quality_flags": [],
        })

    def report_target(self, target, source, command_id=None, timer=...):
        now = datetime.now(UTC)
        physical = TargetState(**{key: value for key, value in target.items() if key != "extras"})
        if source == "remote":
            self.model.capture_remote(physical)
        else:
            self.model.apply_command(physical)
        if target["power"] and not self.target["power"]:
            self.powered_since = now
        if not target["power"]:
            self.powered_since = self.timer_end = None
        elif timer is not ...:
            self.timer_end = now + timedelta(minutes=timer) if timer else None
        self.target = target
        self.sequence += 1
        self.emit("state/sent", {
            "event_id": str(uuid4()), "session_id": self.session, "sequence": self.sequence,
            "command_id": command_id, "source": source, "occurred_at": stamp(now), "target": target,
            "action": "remote_captured" if source == "remote" else "ir_emitted",
            "timer_ends_at": stamp(self.timer_end) if self.timer_end else None,
        })

    async def command(self, packet):
        self.report_target(packet["target"], "app", packet["command_id"], packet.get("timer_minutes", ...))

    async def sync(self, configuration):
        self.configuration = configuration
        revision = configuration["revision"]
        self.emit("schedules/applied", {
            "session_id": self.session, "revision": revision, "applied_revision": revision,
            "status": "applied", "reason": None,
        })


class MqttDevice(DeviceAdapter):
    """Adaptador MQTT. NO PROBADO CON HARDWARE."""

    def __init__(self, settings, client_factory=aiomqtt.Client):
        super().__init__()
        self.settings = settings
        self.client_factory = client_factory
        self.prefix = f"climate/{settings.device_id}"
        self.client = None

    async def run(self):
        while True:
            try:
                async with self.client_factory(
                    self.settings.mqtt_host, port=self.settings.mqtt_port,
                    username=self.settings.mqtt_user, password=self.settings.mqtt_password, timeout=5,
                ) as client:
                    self.client = client
                    await client.subscribe(f"{self.prefix}/#", qos=1)
                    if self.configuration is not None:
                        await self.sync(self.configuration)
                    async for message in client.messages:
                        self.receive(str(message.topic), message.payload)
            except (aiomqtt.MqttError, OSError):
                log.warning("Broker MQTT desconectado; se reintentará la conexión.")
            finally:
                self.client = None
                self.emit("availability", {"online": False})
            await asyncio.sleep(2)

    def receive(self, topic, payload):
        suffix = topic.removeprefix(f"{self.prefix}/")
        if suffix not in TOPICS:
            return
        if not payload and suffix == "state/sent":
            self.emit(suffix, None)
            return
        try:
            message = json.loads(payload)
        except (ValueError, TypeError):
            return
        if isinstance(message, dict) and message.get("schema_version") == 1:
            self.emit(suffix, message)

    async def command(self, packet):
        if self.client is None:
            raise ConnectionError("Broker MQTT desconectado")
        await self.publish("state/desired", packet, retain=False)

    async def sync(self, configuration):
        self.configuration = configuration
        if self.client is not None:
            await self.publish("schedules", configuration, retain=True)

    async def publish(self, topic, payload, *, retain):
        await self.client.publish(
            f"{self.prefix}/{topic}", json.dumps({**payload, "schema_version": 1}), qos=1, retain=retain,
        )
