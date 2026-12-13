# 0001 — Alcance de la v1 y stack inicial

**Estado:** propuesta (pendiente de tu aprobación) · **Fecha:** 2026-12-12

## Contexto
Auditoría técnica v1 (`docs/auditoria/AUDITORIA_TECNICA_v1.md`).

## Decisión
- v1 alimentada **solo por USB**; batería fuera de alcance.
- Añadir DS18B20 en la salida de aire (soft sensor del compresor).
- Identificación IR con PlatformIO + IRremoteESP8266; firmware de producto con ESPHome + MQTT.
- Backend FastAPI + SQLite; frontend PWA; notificaciones con ntfy.
- Horarios y límites de seguridad ejecutados en el ESP32.

## Alternativas consideradas
IP5306 + LiPo; React Native; API nativa de ESPHome; C++ propio desde el inicio.

## Consecuencias
Menos piezas y riesgo; el control funciona sin servidor; sin registro de datos durante apagones (aceptado y marcado como hueco).
