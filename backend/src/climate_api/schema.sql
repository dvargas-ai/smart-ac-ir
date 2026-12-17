PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE devices (
    id TEXT PRIMARY KEY NOT NULL,
    adapter TEXT NOT NULL CHECK (adapter IN ('simulated', 'mqtt', 'lan')),
    model TEXT,
    protocol TEXT,
    protocol_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (protocol_confirmed IN (0, 1)),
    capabilities_json TEXT NOT NULL,
    sensors_json TEXT NOT NULL,
    last_seen_at TEXT,
    current_session_id TEXT,
    current_sent_event_id TEXT REFERENCES events(id),
    current_sent_sequence INTEGER,
    desired_revision INTEGER,
    applied_revision INTEGER,
    sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'applied', 'rejected')),
    sync_reason TEXT,
    FOREIGN KEY (id, desired_revision) REFERENCES configurations(device_id, revision),
    FOREIGN KEY (id, applied_revision) REFERENCES configurations(device_id, revision)
);

CREATE TABLE commands (
    acceptance_id INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    device_id TEXT NOT NULL REFERENCES devices(id),
    session_id TEXT NOT NULL,
    config_revision INTEGER NOT NULL,
    request_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    delivery TEXT NOT NULL CHECK (delivery IN ('pending', 'sent', 'rejected', 'dispatch_failed', 'timed_out')),
    effect TEXT NOT NULL CHECK (effect IN ('waiting', 'detected', 'inconclusive', 'not_applicable')),
    reason TEXT,
    sent_event_id TEXT REFERENCES events(id),
    effect_baseline_supply_c REAL,
    effect_deadline_at TEXT,
    FOREIGN KEY (device_id, config_revision) REFERENCES configurations(device_id, revision)
);

CREATE TABLE events (
    id TEXT PRIMARY KEY NOT NULL,
    device_id TEXT NOT NULL REFERENCES devices(id),
    command_id TEXT REFERENCES commands(id),
    occurred_at TEXT,
    received_at TEXT NOT NULL,
    type TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('app', 'remote', 'schedule', 'timer', 'safety', 'device', 'backend')),
    payload_json TEXT NOT NULL
);

CREATE TABLE telemetry (
    id INTEGER PRIMARY KEY,
    device_id TEXT NOT NULL REFERENCES devices(id),
    session_id TEXT NOT NULL,
    sequence INTEGER NOT NULL CHECK (sequence >= 0),
    sampled_at TEXT,
    received_at TEXT NOT NULL,
    room_c REAL,
    room_rh_pct REAL CHECK (room_rh_pct BETWEEN 0 AND 100),
    supply_c REAL,
    rssi_dbm INTEGER,
    uptime_s INTEGER CHECK (uptime_s >= 0),
    firmware_version TEXT,
    quality_flags_json TEXT NOT NULL,
    estimated_compressor TEXT NOT NULL CHECK (estimated_compressor IN ('active', 'idle', 'unknown')),
    UNIQUE (device_id, session_id, sequence)
);

CREATE TABLE configurations (
    device_id TEXT NOT NULL REFERENCES devices(id),
    revision INTEGER NOT NULL CHECK (revision >= 1),
    timezone TEXT NOT NULL,
    limits_json TEXT NOT NULL,
    schedules_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (device_id, revision)
);

CREATE TABLE settings (
    device_id TEXT PRIMARY KEY NOT NULL REFERENCES devices(id),
    room_name TEXT NOT NULL,
    electricity_rate_usd_per_kwh TEXT
);

CREATE TABLE sleep_feedback (
    device_id TEXT NOT NULL REFERENCES devices(id),
    local_date TEXT NOT NULL,
    rating TEXT NOT NULL CHECK (rating IN ('cold', 'comfortable', 'hot')),
    updated_at TEXT NOT NULL,
    PRIMARY KEY (device_id, local_date)
);

CREATE TABLE ir_test_feedback (
    command_id TEXT PRIMARY KEY NOT NULL REFERENCES commands(id),
    heard_beep INTEGER NOT NULL CHECK (heard_beep IN (0, 1)),
    simulated INTEGER NOT NULL CHECK (simulated IN (0, 1)),
    updated_at TEXT NOT NULL
);

CREATE INDEX commands_recent ON commands(device_id, acceptance_id);
CREATE INDEX commands_pending ON commands(device_id, expires_at) WHERE delivery = 'pending';
CREATE INDEX events_by_device_time ON events(device_id, COALESCE(occurred_at, received_at), id);
CREATE INDEX telemetry_by_device_time ON telemetry(device_id, COALESCE(sampled_at, received_at), id);
