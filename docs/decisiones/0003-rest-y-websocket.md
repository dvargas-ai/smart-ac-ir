# 0003 — REST para operaciones y WebSocket para estado en vivo

**Estado** Propuesta para revisión · **Fecha** 2026-12-13

## Contexto

La app necesita mostrar resultados de órdenes, cambios del mando y lecturas sin recargar toda la página. La API debe poder documentar y probar las operaciones de consulta y escritura por separado.

## Decisión

Usar REST versionada para consultas y escrituras, con el OpenAPI generado por FastAPI en T4. El WebSocket entrega instantáneas completas de estado y envía una primera instantánea nueva al reconectar. La app puede renderizar de inmediato una acción pendiente y actualizarla cuando llegue el resultado.

## Alternativas y consecuencias

Se consideraron sondeo periódico, SSE y un WebSocket con deltas. Se conservó el WebSocket de la auditoría y se eligieron instantáneas completas por el volumen bajo de un único dispositivo. La conexión necesita reintento y control del origen. La API de escritura sigue disponible por REST. La autenticación adicional para la instalación LAN requiere conciliar la auditoría con el alcance personal definido en los requisitos.

[API](../arquitectura/api.md)
