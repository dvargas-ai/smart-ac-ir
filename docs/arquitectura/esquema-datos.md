# Esquema SQLite de Brisa · v1

Contrato previo a la implementación. Una base local por instalación, con referencias por dispositivo. Abrir en modo WAL y habilitar `foreign_keys` en cada conexión. Las marcas de tiempo persistidas usan UTC con milisegundos y sufijo `Z`, para que la comparación textual conserve el orden temporal. Los campos JSON contienen modelos previamente validados por el backend. Las fechas de sueño y de horarios tienen semántica local.

## Definición inicial

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE devices (
    id TEXT PRIMARY KEY NOT NULL,
    adapter TEXT NOT NULL CHECK (adapter IN ('simulated', 'mqtt')),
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
```

## Escrituras y consultas

- La base guarda Pedido y Enviado por separado. La última orden se consulta por `acceptance_id`, incluso si dos órdenes tienen la misma marca de tiempo. La aplicación separa la vigencia de un reporte (sesión y secuencia) de su deduplicación histórica (`events.id`). El mando publica un evento por dos tópicos pero queda como una sola fila. Al recibir un reporte vigente se puede actualizar Enviado aunque el evento ya exista.
- La API compara la misma representación canónica validada del cuerpo para resolver la idempotencia de una orden, incluida la diferencia entre omitir el temporizador y enviar `null`. Usa una transacción para guardar la orden y el evento de aceptación antes de publicar. El reporte correlacionado se guarda junto con los cambios de entrega y, si corresponde, con el puntero de Enviado.
- La disponibilidad actual se deriva del adaptador activo. Al reiniciar el backend el último contacto se conserva y el equipo se muestra fuera de línea hasta que el adaptador reporte una conexión. Las actualizaciones de la vista Medido provienen de la sesión vigente; un paquete con menor secuencia ya no reemplaza el de mayor secuencia.
- El backend guarda una fila de telemetría por muestra válida de contrato, con campos nulos si faltan sensores. La restricción de sesión y secuencia descarta duplicados. Para el historial se usan las muestras con hora y calidad aptas. Se asocia a cada lectura la consigna del último reporte de estado que la precede. Las muestras con reloj no sincronizado conservan hora de recepción para consulta y CSV.
- Una revisión guarda la lista completa de horarios y los límites, lo que permite publicar una sola instantánea y conservar las revisiones que explican las órdenes anteriores. El backend serializa las escrituras contra `expected_revision` en una transacción, genera la siguiente revisión y actualiza `desired_revision`. Si se pierde la publicación al broker, publica la última revisión deseada al restablecer la sincronización. Los acuses actualizan `applied_revision` solo si pertenecen a la sesión vigente; un resultado de una revisión anterior no cambia el estado de sincronización de una más nueva.
- Las valoraciones de sueño y de prueba IR se sustituyen por clave sin duplicados. Solo se guarda la respuesta de pitido para una orden con emisión registrada.
- Los agregados se calculan sobre la telemetría y los eventos. La tarifa se guarda como texto decimal para devolver valores consistentes y se aplica al consultar. No se crean tablas de predicciones o de episodios en T4. La migración inicial y la gestión de versión de esquema se incorporarán con el backend.

## T8 · Persistencia en Supabase

El esquema SQLite descrito arriba se usa en modo local. El esquema Postgres está en `cloud/supabase/migrations/001_brisa.sql`. Se registran identidades y latidos en `devices`, pedidos en `commands`, última emisión en `device_state` y lecturas en `telemetry` con clave por equipo y hora. Las filas de `schedules` y `limits` generan revisiones de configuración que confirma el ESP32. El acceso web pasa por Auth y RLS y el nodo usa RPC de alcance limitado. [Guía](../../cloud/README.md).
