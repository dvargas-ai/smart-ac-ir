# Backend (Python · FastAPI · MQTT · SQLite)

- `src/climate_api/` — app FastAPI: ingesta MQTT (`aiomqtt`), API REST `/api/v1`, WebSocket, validación de comandos (límites, idempotencia por `command_id`), envío a ntfy.
- `tests/` — pytest.

Contrato de API y tópicos MQTT: auditoría §5.5 (se moverá a `docs/arquitectura/`).
