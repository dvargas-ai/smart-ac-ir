import asyncio
import json
import sqlite3
import time
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from climate_api.api import create_app
from climate_api.config import Settings
from climate_api.device import MqttDevice, SimulatedDevice
from climate_api.lan_device import LanDevice

BASE = "/api/v1"
TARGET = {"power": True, "target_c": 24, "mode": "cool", "fan": "auto"}


@pytest.fixture
def client(tmp_path):
    app = create_app(Settings(tmp_path / "test.sqlite"))
    with TestClient(app) as client:
        yield client


def test_status_command_remote_and_idempotency(client):
    initial = client.get(BASE + "/status").json()
    assert initial["device"]["online"] and initial["measured"]["room_c"] > 24
    assert initial["sent"]["target"]["power"] is False
    payload = {"command_id": str(uuid4()), "target": TARGET}
    result = client.post(BASE + "/commands", json=payload)
    assert result.status_code == 202 and result.json()["delivery"] == "sent"
    assert result.json()["effect"] == "waiting"
    assert client.post(BASE + "/commands", json=payload).status_code == 200
    assert client.post(BASE + "/commands", json={**payload, "timer_minutes": None}).status_code == 409
    feedback = client.put(BASE + f"/device/ir-tests/{payload['command_id']}/feedback", json={"heard_beep": True})
    assert feedback.json()["simulated"] is True
    remote = client.post(BASE + "/simulation/remote", json={**TARGET, "target_c": 25}).json()
    assert remote["desired"]["target"]["target_c"] == 24
    assert remote["sent"]["source"] == "remote" and remote["sent"]["target"]["target_c"] == 25
    assert remote["desired"]["effect"] == "inconclusive"


def test_lan_reports_ir_without_inventing_sensor_readings(tmp_path, monkeypatch):
    config = Settings(tmp_path / "ir.sqlite", adapter="lan", device_id="brisa-ir",
                      lan_address="192.168.1.20", lan_key="a" * 64)
    adapter = LanDevice(config)
    packet = {"session_id": str(uuid4()), "sequence": 0, "source": "device",
              "command_id": "", "target": {**TARGET, "power": False},
              "timer_remaining_s": 0, "rssi_dbm": -54, "uptime_s": 17,
              "firmware_version": "brisa-ir-lan-1", "supported_extras": ["swing_vertical", "eco", "turbo", "sleep"]}

    def request(path, fields=None):
        if path == "/limits":
            assert fields["session_id"] == packet["session_id"]
            return {"applied": True}
        if path == "/target":
            assert fields["target_c"] == 24 and fields["eco"] == 0
            if fields["sleep"]:
                assert fields["turbo"] == 0 and fields["timer"] == -1
                target = {**TARGET, "extras": {"sleep": True}}
            else:
                assert fields["timer"] == 30 and fields["swing_vertical"] == 1 and fields["turbo"] == 1
                target = {**TARGET, "fan": "high", "extras": {"swing_vertical": True, "turbo": True}}
            packet.update(sequence=packet["sequence"] + 1, source="app", command_id=fields["command_id"],
                          target=target,
                          timer_remaining_s=1800)
        return packet.copy()

    monkeypatch.setattr(adapter, "request", request)
    with TestClient(create_app(config, adapter)) as client:
        for _ in range(50):
            status = client.get(BASE + "/status").json()
            if status["configuration"]["sync_status"] == "applied":
                break
            time.sleep(0.01)
        assert status["device"]["adapter"] == "lan" and status["device"]["online"]
        assert status["device"]["rssi_dbm"] == -54
        assert status["device"]["capabilities"]["extras"] == ["swing_vertical", "eco", "turbo", "sleep"]
        assert status["measured"] is None and status["sent"] is None
        unsupported = client.post(BASE + "/commands", json={
            "command_id": str(uuid4()), "target": {**TARGET, "extras": {"mute": True}},
        })
        assert unsupported.status_code == 422 and unsupported.json()["code"] == "unsupported_feature"
        order = client.post(BASE + "/commands", json={
            "command_id": str(uuid4()), "target": {**TARGET, "extras": {"swing_vertical": True, "turbo": True}},
            "timer_minutes": 30,
        }).json()
        assert order["delivery"] == "sent" and order["effect"] == "not_applicable"
        snapshot = client.get(BASE + "/status").json()
        assert snapshot["sent"]["target"]["power"] and snapshot["sent"]["timer_ends_at"]
        assert snapshot["sent"]["target"]["extras"]["swing_vertical"]
        assert snapshot["sent"]["target"]["extras"]["turbo"] and snapshot["sent"]["target"]["fan"] == "high"
        assert snapshot["measured"] is None
        sleep = client.post(BASE + "/commands", json={
            "command_id": str(uuid4()), "target": {**TARGET, "extras": {"sleep": True}},
        }).json()
        assert sleep["delivery"] == "sent"
        assert client.get(BASE + "/status").json()["sent"]["target"]["extras"] == {"sleep": True}


def test_schedules_limits_and_conflicts(client):
    body = {"label": "Dormir", "enabled": True, "days": [1, 4], "local_time": "22:00",
            "target": TARGET, "expected_revision": 1}
    created = client.post(BASE + "/schedules", json=body)
    assert created.status_code == 201 and created.json()["applied_revision"] == 2
    key = created.json()["item"]["id"]
    assert client.post(BASE + "/schedules", json={**body, "expected_revision": 2}).json()["code"] == "schedule_overlap"
    assert client.put(BASE + "/limits", json={"min_target_c": 25, "expected_revision": 2}).json()["code"] == "safety_limit"
    assert client.put(BASE + f"/schedules/{key}", json={**body, "enabled": False, "expected_revision": 2}).status_code == 200
    assert client.delete(BASE + f"/schedules/{key}", params={"expected_revision": 3}).json()["items"] == []
    assert client.put(BASE + "/limits", json={"min_target_c": 23, "expected_revision": 4}).json()["min_target_c"] == 23
    assert client.post(BASE + "/commands", json={"command_id": str(uuid4()), "target": {**TARGET, "target_c": 22}}).status_code == 409


def test_timer_half_hour_steps_and_cancellation(client):
    for minutes in (30, 90, 150, 480):
        result = client.post(BASE + "/commands", json={
            "command_id": str(uuid4()), "target": TARGET, "timer_minutes": minutes,
        })
        assert result.status_code == 202
        sent = client.get(BASE + "/status").json()["sent"]
        assert datetime.fromisoformat(sent["timer_ends_at"]) - datetime.fromisoformat(sent["occurred_at"]) == timedelta(minutes=minutes)

    for minutes in (0, 31, 151, 510, 150.5, "150"):
        assert client.post(BASE + "/commands", json={
            "command_id": str(uuid4()), "target": TARGET, "timer_minutes": minutes,
        }).status_code == 422

    assert client.post(BASE + "/commands", json={
        "command_id": str(uuid4()), "target": TARGET, "timer_minutes": None,
    }).status_code == 202
    assert client.get(BASE + "/status").json()["sent"]["timer_ends_at"] is None


def test_history_csv_sleep_websocket_and_origins(client):
    assert client.get(BASE + "/telemetry").json()["items"]
    assert len(client.get(BASE + "/history?period=week").json()["items"]) == 7
    assert client.get(BASE + "/telemetry.csv").text.startswith("sampled_at,received_at")
    date = "2026-12-14"
    assert client.get(BASE + f"/sleep-feedback/{date}").json()["rating"] is None
    assert client.put(BASE + f"/sleep-feedback/{date}", json={"rating": "comfortable"}).json()["rating"] == "comfortable"
    assert client.put(BASE + f"/sleep-feedback/{date}", json={"rating": "cold"},
                      headers={"Origin": "https://example.invalid"}).status_code == 403
    with client.websocket_connect(BASE + "/stream") as socket:
        assert socket.receive_json()["sequence"] == 1
        client.post(BASE + "/simulation/remote", json=TARGET)
        assert socket.receive_json()["data"]["sent"]["target"]["power"] is True
    assert "/api/v1/commands" in client.get("/openapi.json").json()["paths"]


def test_sqlite_wal_and_restart(tmp_path):
    config = Settings(tmp_path / "restart.sqlite")
    with TestClient(create_app(config)) as client:
        assert client.get(BASE + "/telemetry").json()["items"]
    with TestClient(create_app(config)) as client:
        assert len(client.get(BASE + "/telemetry").json()["items"]) >= 2
    with sqlite3.connect(config.path) as db:
        assert db.execute("PRAGMA journal_mode").fetchone()[0] == "wal"


def test_device_local_schedule_and_timer():
    device = SimulatedDevice()
    now = datetime.now(UTC)
    device.configuration = {"timezone": "UTC", "limits": {"max_continuous_minutes": 480},
                            "schedules": [{"id": "rule", "enabled": True, "days": [now.isoweekday()],
                                           "local_time": now.strftime("%H:%M"), "target": {**TARGET, "extras": {}}}]}
    events = []
    device.emit = lambda _, payload: events.append(payload)
    device.run_automation(now)
    device.run_automation(now)
    assert len(events) == 1 and events[-1]["source"] == "schedule"
    device.timer_end = now
    device.run_automation(now + timedelta(seconds=1))
    assert events[-1]["source"] == "timer" and not device.target["power"]


def test_mqtt_retained_config_and_unretained_command(tmp_path):
    adapter = MqttDevice(Settings(tmp_path / "mqtt.sqlite", adapter="mqtt"))
    adapter.client = AsyncMock()
    asyncio.run(adapter.command({"target": TARGET}))
    asyncio.run(adapter.sync({"revision": 2}))
    command, config = adapter.client.publish.await_args_list
    assert command.args[0] == "climate/brisa-demo/state/desired"
    assert command.kwargs == {"qos": 1, "retain": False}
    assert config.kwargs == {"qos": 1, "retain": True}
    assert json.loads(config.args[1]) == {"revision": 2, "schema_version": 1}
    events = []
    adapter.emit = lambda topic, message: events.append((topic, message))
    adapter.receive("climate/another/availability", b'{"schema_version":1}')
    adapter.receive("climate/brisa-demo/availability", b'{"schema_version":2}')
    adapter.receive("climate/brisa-demo/availability", b'{"schema_version":1,"online":true}')
    assert events == [("availability", {"schema_version": 1, "online": True})]


def test_mqtt_retained_state_and_out_of_order_events(tmp_path):
    from climate_api.models import stamp
    from climate_api.service import Service

    cfg = Settings(tmp_path / "orders.sqlite", adapter="mqtt")
    svc = Service(cfg)
    session = str(uuid4())
    base = {"session_id": session, "command_id": None, "source": "remote", "occurred_at": stamp(),
            "action": "remote_captured", "target": TARGET}
    recent = {**base, "event_id": str(uuid4()), "sequence": 4}
    prior = {**base, "event_id": str(uuid4()), "sequence": 3, "target": {**TARGET, "target_c": 22}}
    try:
        svc.receive("event/remote", recent)
        svc.receive("state/sent", recent)
        svc.receive("availability", {"session_id": session, "online": True})
        svc.receive("state/sent", prior)
        assert svc.sent()["target"]["target_c"] == 24
        assert svc.row("SELECT COUNT(*) FROM events WHERE type='state_sent'").fetchone()[0] == 2
        svc.receive("schedules/applied", {"session_id": session, "revision": 1,
                    "applied_revision": 99, "status": "applied"})
        assert svc.sync_state()["applied_revision"] is None
    finally:
        svc.db.close()
