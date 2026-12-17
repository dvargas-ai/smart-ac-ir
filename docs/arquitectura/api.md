# API de Brisa · v1

Contrato para FastAPI. El servidor de desarrollo del backend expondrá el OpenAPI generado en `/openapi.json` y la documentación interactiva en `/docs` al implementar T4. El canal WebSocket se documenta aquí. **NO PROBADO CON HARDWARE**.

## Convenciones

Prefijo REST y WebSocket `/api/v1`, con un dispositivo configurado por instalación. JSON con identificadores UUID, horas en RFC 3339 UTC, duraciones explícitas en el nombre del campo y temperaturas en Celsius. Los intervalos de consulta son semiabiertos `[from, to)`. Los ajustes de interfaz pueden mostrar Fahrenheit sin cambiar el contrato.

Formato común de errores `{"code":"device_offline","message":"El equipo está fuera de línea","details":null}`. `422` para campos inválidos, `404` si el recurso no existe, `409` para conflicto de estado o revisión, `503` para dispositivo fuera de línea. Los campos conocidos pero sin datos se devuelven como `null`, y las colecciones vacías como `[]`.

## Control y estado

| Método y ruta | Resultado |
|---|---|
| `GET /status` | `200` con Pedido, Enviado, Medido, dispositivo, configuración y vigencia |
| `POST /commands` | `202` con orden registrada. Si se repite el UUID y el cuerpo, `200` con su resultado existente |
| `GET /commands/{command_id}` | `200` con resultado de entrega y evidencia térmica |
| `GET /device` | `200` con conexión, último contacto, tipo de adaptador, capacidades, sensores y revisión aplicada |
| `GET /events` | `200` con eventos para el intervalo y paginación |

Orden de ejemplo:

```json
{"command_id":"10000000-0000-4000-8000-000000000001","target":{"power":true,"target_c":24,"mode":"cool","fan":"auto","extras":{"swing_vertical":true}},"timer_minutes":60}
```

El backend fija el origen en `app` y valida el objetivo completo con el [contrato MQTT](contrato-mqtt.md). El resultado incluye `command_id`, `target`, `timer_minutes` si se pidió un cambio, `created_at`, `updated_at`, `expires_at`, `delivery`, `effect`, `reason` y `sent_event_id`. La primera respuesta puede tener la entrega pendiente. Los estados y la reconciliación están en el [modelo de estado](modelo-de-estado.md).

La API admite `timer_minutes` de 30 a 480 en múltiplos enteros de 30. La interfaz convierte horas decimales al tramo válido más cercano antes de enviarlas. Omitir el campo conserva el temporizador y enviar `null` lo cancela. El límite de funcionamiento continuo puede apagar el equipo antes.

La respuesta de estado incluye `server_time`, `desired` (resultado de la última orden), `sent` (reporte vigente), `measured` (última muestra con `received_at`, `stale` y `estimated_compressor`), `device`, y `configuration` (estado de sincronización). `device` incluye `device_id`, `adapter` (`simulated` o `mqtt`), `online`, `last_seen_at`, `rssi_dbm`, `uptime_s`, `firmware_version`, `model`, `protocol` (candidato o identificado con `protocol_confirmed`), `sensors`, `capabilities` y `applied_revision`. `capabilities` contiene listas de modos, velocidades y extras admitidos, con el rango de consigna. La app muestra solo controles admitidos por el adaptador.

## Horarios, límites y preferencias

| Método y ruta | Resultado |
|---|---|
| `GET /schedules` | `200` con `items`, sincronización y próxima ejecución por regla |
| `POST /schedules` | `201` con regla guardada y revisión deseada |
| `PUT /schedules/{id}` | `200` con regla completa actualizada y revisión deseada |
| `DELETE /schedules/{id}` | `200` con revisión deseada y estado de sincronización |
| `GET /limits` y `PUT /limits` | `200` con límites y estado de sincronización |
| `GET /settings` y `PUT /settings` | `200` con las preferencias de instalación |

Las escrituras de horarios y límites reciben `expected_revision`, la última revisión deseada que vio el cliente. Para DELETE va en la consulta y para el resto en el cuerpo. Se devuelve `409 revision_conflict` si otra escritura cambió esa revisión. Al crear o reemplazar se recibe `label`, `enabled`, `days`, `local_time` y `target`. Al actualizar límites se recibe `min_target_c` (16–31) y `max_continuous_minutes` (entero positivo). La validación cubre la colección completa. Cada respuesta de configuración indica `desired_revision`, `applied_revision`, `sync_status` y `reason`. `next_run_at` es UTC y puede ser `null` cuando la regla está deshabilitada o aún carece de una revisión aplicada que coincida con sus valores.

Los ajustes guardan `room_name` y `electricity_rate_usd_per_kwh` (decimal no negativo o `null`). Tema, unidades y preferencias de presentación quedan en el cliente. La zona del dispositivo se fija al configurar la instalación. Las funciones futuras de notificaciones, reinicio y actualizaciones conservan su prioridad en los requisitos.

## Telemetría e historial

| Método y ruta | Resultado |
|---|---|
| `GET /telemetry?from&to&limit&cursor` | `200` con muestras en orden cronológico, `next_cursor` y marca de calidad |
| `GET /history?period&date` | `200` con período, zona, series por intervalo, métricas y comparación |
| `GET /telemetry.csv?from&to` | `200 text/csv` con cabecera y muestras crudas en UTF-8 |
| `GET /predictions/time-to-target?target_c` | `200` con `estimate` y un motivo si falta contexto |

`period` admite `day`, `week`, `month`. `date` es una fecha local ISO que selecciona el período completo de calendario, con semanas desde el lunes. El día se agrupa por hora y la semana y el mes por día. Cada intervalo incluye `from`, `to`, medias de consigna enviada, habitación y salida, humedad, `compressor_duty_pct`, `observed_seconds`, `coverage_pct` y rangos de energía y costo. El resumen incluye horas observadas de uso estimado (`estimated_usage_hours`) y la misma métrica para la semana anterior cuando se consulta una semana. Los huecos se representan con valores nulos. En una vista de calendario en curso la cobertura se calcula solo sobre la parte transcurrida.

Un rango se expresa con `value`, `low`, `high`, `unit` y `method`. El CSV incluye las columnas `sampled_at,received_at,room_c,room_rh_pct,supply_c,rssi_dbm,uptime_s,firmware_version,quality_flags`. Las consultas paginadas usan `limit` entero entre 1 y 1000 (100 por defecto) y un cursor opaco con el último par hora/ID. Los eventos muestran tipo, origen, hora, ID, orden asociada cuando corresponde y detalles.

## Valoración del sueño y prueba IR

| Método y ruta | Resultado |
|---|---|
| `GET /sleep-feedback/{date}` | `200` con `local_date` y `rating` que puede ser `null` |
| `PUT /sleep-feedback/{date}` | `200` con el valor guardado para esa fecha local |
| `PUT /device/ir-tests/{command_id}/feedback` | `200` con la respuesta del usuario sobre una orden emitida o simulada |

Sueño recibe `rating` con valores `cold`, `comfortable` o `hot`. La prueba IR recibe `heard_beep` booleano y se asocia a una orden ya emitida. Una prueba en la demo queda identificada como simulada. No modifica la inferencia térmica.

## Canal WebSocket

`WS /api/v1/stream` envía primero una instantánea completa del mismo esquema que `GET /status`. Cada mensaje es `{"type":"snapshot","sequence":1,"data":{...}}`, donde `sequence` crece por conexión. El servidor registra la suscripción y produce el primer mensaje desde el mismo coordinador que serializa las actualizaciones. Cuando hay cambios, puede combinar varios en una nueva instantánea completa. Esto permite al cliente reemplazar el estado anterior sin mezclar versiones. Si una conexión se cae, el cliente marca los datos como antiguos, vuelve a conectarse con espera creciente y usa la primera instantánea para recuperar el estado vigente. Las operaciones de escritura usan REST.

## Límite de acceso de la primera instalación

La API está destinada a la LAN del dueño y a su VPN. La app y la API usan el mismo origen para la instalación local. El prototipo agrega comprobación del origen del navegador en las escrituras y en la apertura del WebSocket y no habilita orígenes comodín. El desarrollo puede usar un proxy local de Vite en T5. El contrato sigue el requisito de una instalación personal sin registro de cuentas. La autenticación adicional propuesta en la auditoría §5.5 queda como decisión a confirmar en la revisión de la instalación LAN.

## Implementación de la prueba local

El [README del backend](../../backend/README.md) indica cómo arrancar FastAPI y consultar su OpenAPI en vivo. Brisa consume las rutas desde su mismo origen mediante el proxy de Vite.

En el modo simulado, `POST /api/v1/simulation/remote` acepta un `target` completo como cuerpo y devuelve la instantánea actualizada. Actualiza Enviado con origen `remote` y conserva Pedido. Los reportes simulados pueden incluir `outdoor_c` en Medido y `timer_ends_at` en Enviado. `configuration.timezone` identifica la zona de la instalación. Son extensiones locales, y el modo MQTT acepta telemetría sin esas extensiones. La instantánea de inicialización del simulador puede usar origen `device`, sin representar una emisión física.
