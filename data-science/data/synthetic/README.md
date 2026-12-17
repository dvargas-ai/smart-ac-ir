# Semana sintética de Brisa

**DATOS SINTÉTICOS · NO PROBADO CON HARDWARE**

[`brisa-week.csv`](brisa-week.csv) contiene 20.160 muestras a intervalos de 30 s. Cubre desde el 5 de enero de 2026 a las 00:00 hasta el 12 de enero de 2026 a las 00:00, con el extremo final excluido, en hora local de Ecuador continental (UTC−05:00). Se generó con el modelo RC de T3 y la semilla 42. La fecha y las acciones diarias forman un escenario ficticio. Incluye noches con frío, tardes alternadas en Seco y Ventilador, ajustes desde la app y eventos del mando. No contiene lecturas ni horarios personales.

| Columna | Contenido |
|---|---|
| `sampled_at` | Instante de la muestra en UTC (ISO 8601, sufijo `Z`) |
| `is_synthetic` | `true` en todas las filas |
| `room_c`, `supply_c` | Lecturas sintéticas de habitación y salida en °C, con ruido acotado |
| `room_rh_pct` | Humedad relativa sintética en porcentaje, de 0 a 100 |
| `outdoor_c` | Temperatura en °C de la curva diaria idealizada, sin ruido de sensor |
| `compressor_active` | Estado interno simulado del compresor durante el intervalo que termina en la muestra; la primera fila representa reposo inicial |
| `power`, `target_c`, `mode`, `fan` | Objetivo vigente para el intervalo que empieza en la muestra |
| `command_source` | `app`, `remote` o `schedule` si hubo cambio en ese instante; vacío en el resto |

Cuando coinciden una medición y una orden, la fila conserva la lectura del paso anterior y registra el objetivo que se aplicará al siguiente paso. Los eventos marcados como `schedule` son acciones del escenario de generación. Las mediciones tienen dos decimales y el archivo usa UTF-8, comas y punto decimal.

Con la configuración predeterminada, el archivo tiene 1.525.191 bytes y SHA-256 `7b85a81a979654e8b5200609f64f39e79789ddf6563b8a2f9fa3e1bfc9c778ff`. Los comandos de regeneración están en el [README de ciencia de datos](../../README.md). La humedad, la potencia de enfriamiento, el retardo de salida y el perfil exterior son supuestos del simulador. La serie sirve para desarrollar gráficas, validar formatos y probar estimaciones de forma controlada. La validación de desempeño requiere mediciones reales.
