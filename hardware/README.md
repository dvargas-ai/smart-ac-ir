# Hardware

- `bom/` — BOM versionada (`bom_v1_usb.csv`). Columna `fuente_precio` distingue precio histórico, estimado y cotización confirmada.
- `datasheets/` — solo fichas de las piezas **que compraste** (nombre: `pieza_fabricante_referencia.pdf`).
- `esquemas/protoboard/` y `esquemas/perfboard/` — diagrama + fotos de cada montaje.
- `pcb/kicad/` — proyecto KiCad. `pcb/fabricacion/rev-A/` — Gerbers, taladros, BOM, PDF del esquema y STEP de cada revisión enviada a fabricar.
- `pruebas/` — mediciones (pinout verificado del transistor, tensiones, corriente del LED IR) con fecha.

Tabla de conexiones y procedimiento de prueba: ver auditoría §3.
