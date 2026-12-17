import asyncio
import json
import re
from datetime import UTC, datetime, timedelta
from ipaddress import IPv4Address, IPv4Network
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import (
    HTTPDigestAuthHandler, HTTPPasswordMgrWithDefaultRealm, HTTPRedirectHandler,
    ProxyHandler, Request, build_opener,
)
from uuid import UUID, uuid5

from .device import DeviceAdapter
from .models import Target, stamp


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class LanDevice(DeviceAdapter):
    """Puente de laboratorio entre FastAPI y el emisor IR en la red privada."""

    def __init__(self, settings):
        super().__init__()
        address = IPv4Address(settings.lan_address or "0.0.0.0")
        private_networks = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
        if not any(address in IPv4Network(network) for network in private_networks):
            raise ValueError("BRISA_ESP32_ADDRESS debe ser la IPv4 privada del ESP32")
        if not re.fullmatch(r"[0-9a-f]{64}", settings.lan_key or ""):
            raise ValueError("Configura BRISA_ESP32_KEY con la herramienta de vinculación")
        self.url = f"http://{address}"
        passwords = HTTPPasswordMgrWithDefaultRealm()
        passwords.add_password(None, self.url, "brisa", settings.lan_key)
        self.http = build_opener(ProxyHandler({}), NoRedirect(), HTTPDigestAuthHandler(passwords))
        self.lock = asyncio.Lock()
        self.session = None
        self.sequence = 0
        self.applied = None
        self.reported_online = False
        self.diagnostics = {}
        self.extras = []

    def request(self, path, fields=None):
        data = urlencode(fields).encode("ascii") if fields is not None else None
        with self.http.open(Request(self.url + path, data=data), timeout=2) as response:
            packet = json.loads(response.read(4096))
        if not isinstance(packet, dict):
            raise ValueError("Respuesta inválida")
        return packet

    def ingest(self, packet):
        session = str(UUID(packet["session_id"]))
        seq = packet["sequence"]
        target = Target.model_validate(packet["target"]).model_dump()
        source = packet["source"]
        if type(seq) is not int or seq < 0 or source not in {"app", "timer", "safety", "device"}:
            raise ValueError("Estado IR inválido")
        command_id = str(UUID(packet["command_id"])) if source == "app" else None
        remaining = packet["timer_remaining_s"]
        if type(remaining) is not int or not 0 <= remaining <= 480 * 60:
            raise ValueError("Temporizador inválido")
        if self.session != session:
            self.session, self.sequence, self.applied = session, 0, None
        self.diagnostics = {key: packet[key] for key in ("rssi_dbm", "uptime_s", "firmware_version")}
        supported = packet.get("supported_extras", [])
        if not isinstance(supported, list):
            raise ValueError("Capacidades inválidas")
        self.extras = [name for name in ("swing_vertical", "swing_horizontal", "eco", "turbo", "sleep", "display") if name in supported]
        self.reported_online = True
        self.emit("availability", {"online": True, "session_id": session})
        if seq > self.sequence:
            self.sequence = seq
            now = datetime.now(UTC)
            self.emit("state/sent", {
                "event_id": str(uuid5(UUID(session), str(seq))), "session_id": session, "sequence": seq,
                "command_id": command_id, "source": source, "occurred_at": stamp(now),
                "target": target, "action": "ir_emitted",
                "timer_ends_at": stamp(now + timedelta(seconds=remaining)) if remaining else None,
            })

    def offline(self):
        if self.reported_online:
            self.reported_online = False
            self.emit("availability", {"online": False, "session_id": self.session})

    async def run(self):
        while True:
            async with self.lock:
                try:
                    self.ingest(await asyncio.to_thread(self.request, "/status"))
                    if self.configuration is not None:
                        await self.apply_configuration()
                except (OSError, TypeError, KeyError, ValueError):
                    self.offline()
            await asyncio.sleep(3)

    async def apply_configuration(self):
        configuration = self.configuration
        revision = configuration["revision"]
        if revision == self.applied:
            return
        result = await asyncio.to_thread(self.request, "/limits", {
            "session_id": self.session,
            "limit": configuration["limits"]["max_continuous_minutes"],
            "minimum": configuration["limits"]["min_target_c"],
        })
        if result.get("applied") is not True:
            raise ValueError("El ESP32 no aplicó los límites")
        self.applied = revision
        self.emit("schedules/applied", {
            "session_id": self.session, "revision": revision, "applied_revision": revision,
            "status": "applied", "reason": None,
        })

    async def sync(self, configuration):
        self.configuration = configuration

    async def command(self, packet):
        async with self.lock:
            if (not self.reported_online or packet["session_id"] != self.session
                    or packet["config_revision"] != self.applied
                    or datetime.now(UTC) >= datetime.fromisoformat(packet["expires_at"])):
                raise ConnectionError("El ESP32 no puede aceptar esta orden")
            target = packet["target"]
            timer = packet.get("timer_minutes", -1)
            try:
                reply = await asyncio.to_thread(self.request, "/target", {
                    "command_id": packet["command_id"], "session_id": self.session,
                    "power": int(target["power"]), "target_c": target["target_c"],
                    "mode": target["mode"], "fan": target["fan"],
                    "timer": timer if timer is not None else 0,
                    **{name: int(target["extras"].get(name, False)) for name in self.extras
                       if name != "display" or name in target["extras"]},
                })
                self.ingest(reply)
            except HTTPError as exc:
                if exc.code not in {400, 409}:
                    raise
                self.emit("event/command_result", {
                    "session_id": self.session, "command_id": packet["command_id"], "reason": "device_rejected",
                })
