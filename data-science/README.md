# Ciencia de datos e IA

```text
data/raw/        ← exportaciones crudas de SQLite (NO versionado, privado)
data/interim/    ← limpieza intermedia (NO versionado)
data/processed/  ← datasets listos para modelar, Parquet fechado + hash (NO versionado)
data/external/   ← Open-Meteo u otras fuentes externas (NO versionado; script reproducible)
data/synthetic/  ← generados por el simulador RC — SIEMPRE marcados como sintéticos
notebooks/       ← NN_tema.ipynb (01_ir_protocol_analysis, 02_eda, 03_soft_sensor, 04_rc_model, 05_survival…)
src/climate_ds/  ← paquete reutilizable: ingesta, validación (pandera), features, episodios, modelos, simulation/
models/          ← modelos entrenados + metadatos JSON (versión dataset, métricas)
reports/         ← informes Quarto/HTML, reporte de calidad de datos, figuras
```

Prioridad de casos: soft sensor del compresor → modelo térmico RC → tiempo hasta consigna (supervivencia) → pre-enfriamiento con intervalos conformal → detección de fallos → experimento nocturno. Ver auditoría §6.
Regla: evaluación siempre temporal / por episodios, nunca split aleatorio de filas.
