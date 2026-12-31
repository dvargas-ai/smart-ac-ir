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

## Simulador térmico T3

**NO PROBADO CON HARDWARE.** La temperatura de habitación sigue un modelo RC de primer orden con balance `C·dT/dt = (T_ext − T)/R + Q_interna − Q_frío`. La temperatura exterior recorre una curva diaria. En Frío, `Q_frío` es fija mientras el compresor está activo. En Seco usa una fracción fija y retira más humedad. En Ventilador, el compresor queda apagado. La consigna controla las transiciones del termostato con una banda de ±0,35 °C y tiempos mínimos configurables de encendido y reposo. Apagar o pasar a Ventilador detiene el compresor al procesar el siguiente paso y el período mínimo de reposo sigue vigente. La velocidad cambia la caída térmica estimada en la salida. La humedad se aproxima como relajación hacia la humedad exterior más una extracción durante el enfriamiento.

Los parámetros y la semilla están en [default.toml](src/climate_ds/simulation/default.toml). La capacidad térmica, la potencia de frío, la humedad y la respuesta de la sonda de salida son supuestos de demostración. Para representar la hora local, la configuración inicial usa un desplazamiento UTC fijo de −05:00.

### Ejecutar en PowerShell

Desde `data-science/` con Python 3.12 o posterior:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[test]"
.\.venv\Scripts\python.exe -m climate_ds.simulation.generate
.\.venv\Scripts\python.exe -m pytest -q
```

El comando de generación escribe [brisa-week.csv](data/synthetic/brisa-week.csv). Usa `--config ruta/al/archivo.toml` y `--output ruta/al/archivo.csv` para generar otra variante. La [ficha del CSV](data/synthetic/README.md) explica el escenario, las unidades y la cadencia.

### Usar el modelo desde Python

```python
from datetime import UTC, datetime
from climate_ds.simulation import ClimateSimulator, Fan, Mode, SimulationConfig, TargetState

config = SimulationConfig.load()
simulator = ClimateSimulator(config, start_at=datetime(2026, 1, 5, 5, tzinfo=UTC))
simulator.apply_command(TargetState(power=True, target_c=24, mode=Mode.COOL))
sample = simulator.step()
change = simulator.capture_remote(TargetState(power=True, mode=Mode.FAN, fan=Fan.HIGH))
```

`step()` adelanta 30 s con los valores predeterminados. `reading` devuelve la última muestra sin avanzar el reloj ni consumir ruido. `apply_command()` y `capture_remote()` devuelven el instante, el objetivo y el origen de la acción. T4 podrá usar esas operaciones desde `SimulatedDevice` y convertir los resultados a los mensajes del contrato. La ejecución de horarios y la aplicación de límites de la instalación corresponden a ese adaptador.

## Datos reales

Desde la carpeta principal, en PowerShell:

```powershell
.\data-science\.venv\Scripts\python.exe -m climate_ds.real.fetch
```

```powershell
.\data-science\.venv\Scripts\python.exe -m climate_ds.real.report
```

El primero pide el correo y la contraseña de la app en la terminal, no los guarda y solo lee: lecturas, cambios del aire y temperatura exterior por hora de Open-Meteo. El segundo limpia la última descarga y escribe:

| Archivo | Contenido |
|---|---|
| `data/processed/minutes.csv` | Una fila por lectura: sensores, calidad, compresor estimado, estado del aire y clima |
| `data/processed/starts.csv` | Arranques: cuánto tardó el cuarto en llegar a lo pedido, o por qué no se sabe |
| `data/processed/gaps.csv` | Ratos sin lecturas y su causa |
| `data/processed/origen.json` | De qué descarga salió, con su SHA-256 |
| `reports/calidad-datos.html` | Informe de calidad con gráficos |

**Nada de esto se sube a git**, porque muestra las rutinas de la casa. Las definiciones de hueco, compresor, arranque y llegada están al inicio de [`clean.py`](src/climate_ds/real/clean.py). Los tramos que no sirven y las causas conocidas de los huecos se anotan a mano en [`periods.toml`](src/climate_ds/real/periods.toml).

Para empezar a entrenar se esperan 21 días, 95 % del tiempo con datos y 40 arranques útiles, como pide la auditoría. El compresor es una estimación: falta anotar a mano algunas sesiones para medir cuánto acierta.
