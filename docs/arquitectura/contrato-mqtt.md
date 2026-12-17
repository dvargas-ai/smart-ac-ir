# Contrato MQTT de Brisa · v1

Contrato previo a la implementación. **NO PROBADO CON HARDWARE**. El adaptador simulado usa los mismos modelos y eventos en memoria. El adaptador MQTT traduce estos mensajes en el límite del backend. La auditoría §5.5 aporta el prefijo y la distinción entre órdenes, reportes y disponibilidad. La correspondencia con las entidades nativas de ESPHome se comprobará al integrar el firmware.

## Transporte

Prefijo `climate/<device_id>/`. El identificador es estable y usa letras ASCII minúsculas, dígitos y guiones. Los mensajes son objetos JSON UTF-8 con `schema_version: 1`. Las marcas de tiempo usan RFC 3339 en UTC. Los ejemplos usan el dispositivo ficticio `brisa-demo`.

| Sufijo | Emisor | QoS | Retener | Uso |
|---|---|---|---|---|
| `availability` | Dispositivo y broker (Last Will) | 1 | sí | Disponibilidad por sesión MQTT |
| `state/desired` | Backend | 1 | no | Orden con objetivo completo y caducidad |
| `state/sent` | Dispositivo | 1 | sí | Último estado emitido por IR o capturado del mando |
| `telemetry` | Dispositivo | 0 | no | Muestra periódica de sensores |
| `event/remote` | Dispositivo | 1 | no | Evento del mando físico, con el ID del correspondiente `state/sent` |
| `event/command_result` | Dispositivo | 1 | no | Rechazo de una orden antes de emitir IR |
| `schedules` | Backend | 1 | sí | Configuración deseada completa de horarios y límites |
| `schedules/applied` | Dispositivo | 1 | sí | Resultado al aplicar una revisión de configuración |

MQTT queda en la LAN con credenciales configuradas fuera del código. El backend publica órdenes y configuración, y el dispositivo publica únicamente sus propios reportes. El dispositivo se suscribe a órdenes con sesión limpia. Las órdenes tardías se descartan por `expires_at`; jamás se retransmiten por haber llegado una reconexión. Si el dispositivo carece de una hora UTC fiable, rechaza órdenes con caducidad y suspende los horarios hasta recuperarla.

## Mensajes

### `availability`

```json
{"schema_version":1,"session_id":"30000000-0000-4000-8000-000000000001","online":true}
```

El dispositivo genera un UUID distinto para cada conexión MQTT. Configura el Last Will con el mismo mensaje y `online: false`. Publica ese mismo valor al desconectarse voluntariamente. El backend considera fuera de línea al dispositivo cuando pierde su propia conexión con el broker. La antigüedad de las lecturas se evalúa por separado.

### `state/desired`

```json
{"schema_version":1,"command_id":"10000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001","target":{"power":true,"target_c":24,"mode":"cool","fan":"auto","extras":{"swing_vertical":true}},"source":"app","issued_at":"2026-12-14T02:00:00Z","expires_at":"2026-12-14T02:00:10Z","config_revision":3,"timer_minutes":60}
```

`mode` admite `cool`, `dry`, `fan`. `fan` admite `auto`, `low`, `medium`, `high`. `target_c` es un entero entre 16 y 31 y se conserva aunque el modo no use consigna. `extras` es un mapa booleano de capacidades habilitadas, con valor apagado para claves omitidas en una orden. La lista candidata usa `swing_vertical`, `swing_horizontal`, `eco`, `turbo`, `sleep`, `i_feel`, `display`, `mute`, `clean` y `gentle_wind`. `timer_minutes` es opcional: omitir conserva el temporizador existente, `null` lo cancela y 30, 60 o 120 lo reemplazan. Apagar cancela el temporizador. Un temporizador llama a la misma lógica local de apagado que un horario.

Ampliación del temporizador personalizado (2026-12-14). El conjunto de duraciones se amplía a cualquier entero múltiplo de 30 entre 30 y 480 minutos, incluidos los extremos. Las órdenes anteriores siguen siendo válidas. El intervalo es del temporizador de Brisa y requiere implementación local en el firmware MQTT. Por ahora se verificó en el simulador. **NO PROBADO CON HARDWARE**.

El dispositivo valida sesión, caducidad, capacidades y que la configuración aplicada coincida con `config_revision`. Deduplica UUID por sesión hasta que caduquen; una entrega repetida no emite IR de nuevo. Un acuse MQTT solo acredita la entrega al broker o al cliente MQTT según el tramo; la aplicación usa los reportes de abajo para reflejar el resultado.

### `state/sent` y `event/remote`

```json
{"schema_version":1,"event_id":"20000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001","sequence":1,"command_id":"10000000-0000-4000-8000-000000000001","source":"app","action":"ir_emitted","occurred_at":"2026-12-14T02:00:01Z","target":{"power":true,"target_c":24,"mode":"cool","fan":"auto","extras":{"swing_vertical":true}}}
```

```json
{"schema_version":1,"event_id":"20000000-0000-4000-8000-000000000002","session_id":"30000000-0000-4000-8000-000000000001","sequence":2,"command_id":null,"source":"remote","action":"remote_captured","occurred_at":"2026-12-14T02:04:30Z","target":{"power":true,"target_c":25,"mode":"cool","fan":"medium","extras":{}}}
```

El segundo objeto se publica en ambos tópicos. El backend deduplica por `event_id` aunque los dos lleguen desordenados. Solo `state/sent` actualiza el estado actual. `sequence` crece dentro de cada sesión MQTT. En una conexión nueva el dispositivo vuelve a publicar el último estado conocido antes de anunciarse disponible. Si republica el mismo evento, mantiene `event_id`, `occurred_at` y el contenido, pero actualiza `session_id` y `sequence`. Si desconoce el estado al reiniciar, elimina el reporte retenido antes de anunciarse disponible. Un reporte retenido de otra sesión puede completar el historial, pero no se presenta como estado vigente de la sesión actual. Los otros orígenes son `schedule`, `timer` y `safety`, todos con `command_id: null` y `action: ir_emitted`.

### `event/command_result`

```json
{"schema_version":1,"event_id":"20000000-0000-4000-8000-000000000003","session_id":"30000000-0000-4000-8000-000000000001","command_id":"10000000-0000-4000-8000-000000000004","occurred_at":"2026-12-14T02:05:00Z","result":"rejected","reason":"expired"}
```

Los motivos de rechazo son `expired`, `wrong_session`, `clock_unavailable`, `config_mismatch`, `invalid_target`, `unsupported_feature`, `safety_limit` e `ir_error`. Los fallos de comunicación sin reporte se resuelven por tiempo de espera en el backend.

### `telemetry`

```json
{"schema_version":1,"session_id":"30000000-0000-4000-8000-000000000001","sequence":6,"sampled_at":"2026-12-14T02:06:00Z","room_c":26.8,"room_rh_pct":61.4,"supply_c":17.2,"rssi_dbm":-54,"uptime_s":510,"firmware_version":"demo","quality_flags":[]}
```

La cadencia inicial es 30 s. `sequence` crece por sesión para este tópico, con contador propio. Un valor inválido o ausente se envía como `null` con una marca por sensor (`room_unavailable`, `humidity_unavailable`, `supply_unavailable`) o `clock_unsynced` si la hora de muestra es desconocida. En ese último caso `sampled_at` es `null`; el backend puede mostrar la recepción como hora aproximada, pero excluye esa muestra de las estimaciones temporales.

### `schedules` y `schedules/applied`

```json
{"schema_version":1,"revision":3,"timezone":"America/Guayaquil","limits":{"min_target_c":18,"max_continuous_minutes":480},"schedules":[{"id":"40000000-0000-4000-8000-000000000001","label":"Dormir","enabled":true,"days":[1,2,3,4,5],"local_time":"22:30","target":{"power":true,"target_c":24,"mode":"cool","fan":"low","extras":{}}}]}
```

```json
{"schema_version":1,"session_id":"30000000-0000-4000-8000-000000000001","revision":3,"applied_revision":3,"status":"applied","reason":null}
```

El dispositivo comprueba la revisión y valida el conjunto completo antes de persistirlo y aplicarlo. Una revisión repetida se acusa sin volver a programar. Si la rechaza, responde con `status: rejected`, un motivo (`invalid_config`, `unsupported_feature`, `storage_error` o `stale_revision`) y el `applied_revision` previo, o `null` si carece de configuración. Una vez reconectado, publica su revisión aplicada con el nuevo identificador de sesión. Los días ISO se numeran del lunes (1) al domingo (7). Una lista vacía desactiva todos los horarios. Las reglas de ejecución y reconciliación están en el [modelo de estado](modelo-de-estado.md).
