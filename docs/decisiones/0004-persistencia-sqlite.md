# 0004 — Historial SQLite y revisiones de configuración

**Estado** Propuesta para revisión · **Fecha** 2026-12-13

## Contexto

El ADR 0001 eligió SQLite. La app necesita reconciliar mensajes repetidos y presentar historial sin perder la relación con la configuración de cada orden.

## Decisión

Usar transacciones y WAL en SQLite, con identidades estables para deduplicar y tiempos UTC más la zona de la instalación. Guardar telemetría y eventos crudos, la entrega de cada orden y las revisiones completas de horarios y límites. Calcular los agregados en consulta y devolver la cobertura temporal junto con las estimaciones.

## Alternativas y consecuencias

Se consideraron el sobrescrito del último estado, la normalización de todos los horarios y la persistencia de agregados. Las revisiones completas simplifican el envío y la recuperación del dispositivo con una sola instantánea. El historial de revisiones crece con cada cambio, y el costo de las consultas de historial deberá comprobarse con el volumen del simulador.

[Esquema de datos](../arquitectura/esquema-datos.md)
