# Backend (Python · FastAPI · MQTT · SQLite)

- `src/climate_api/` — app FastAPI: ingesta MQTT (`aiomqtt`), API REST `/api/v1`, WebSocket, validación de comandos (límites, idempotencia por `command_id`), envío a ntfy.
- `tests/` — pytest.

Contrato de API y tópicos MQTT: auditoría §5.5 (se moverá a `docs/arquitectura/`).

## Contratos de Brisa (T2)

Los contratos previos a la implementación están en [API](../docs/arquitectura/api.md), [MQTT](../docs/arquitectura/contrato-mqtt.md), [modelo de estado](../docs/arquitectura/modelo-de-estado.md) y [SQLite](../docs/arquitectura/esquema-datos.md). El backend podrá arrancarse en T4 y el adaptador simulado será el predeterminado. FastAPI generará entonces `/openapi.json` y `/docs`.

## Ejecutar el backend local

Desde `backend/` en PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\run.ps1
```

Tras instalar las dependencias basta con `.\run.ps1`. Abre [OpenAPI interactivo](http://127.0.0.1:8765/docs) o [el JSON generado](http://127.0.0.1:8765/openapi.json). La toma de muestras es cada 30 s; el WebSocket emite una instantánea inicial y cambios en vivo. SQLite conserva lecturas, órdenes y horarios. La simulación empieza apagada al reiniciar el proceso.

Los valores del archivo opcional `.env` de la raíz se combinan con el entorno, con prioridad para este último. Las rutas de datos relativas se resuelven desde la raíz. Para probar el mando usa `POST /api/v1/simulation/remote` con el mismo esquema de objetivo. Los endpoints de CSV y de prueba IR mantienen el origen de simulación. La humidificación, temperatura y evidencia térmica provienen del modelo de T3. Los extras disponibles en modo simulado se registran en el objetivo. El modelo térmico opera sobre encendido, modo, consigna y ventilador.

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

`BRISA_ADAPTER=mqtt` selecciona el puente MQTT, con usuario y contraseña de la instalación. Está verificado con dobles de prueba. **NO PROBADO CON HARDWARE**. El firmware de laboratorio usa otro prefijo hasta validar la traducción completa. Mantén el backend en la interfaz local y utiliza la vista previa HTTPS para el teléfono.

Para programar «Apagar en», envía una orden de encendido o de ajuste con `timer_minutes` como entero entre 30 y 480, en incrementos de 30. Usa `null` para cancelarlo u omite el campo para conservarlo. El simulador devuelve la fecha en `sent.timer_ends_at`.

## Prueba local con el emisor real

La ventana de vinculación del firmware configura `BRISA_ADAPTER=lan`, `BRISA_ESP32_ADDRESS` y `BRISA_ESP32_KEY` en el archivo privado `.env`. Arranca FastAPI con `.ackendun.ps1` desde la raíz. El adaptador espera una IPv4 privada y usa Digest con el ESP32. Guarda las órdenes reales en `data-science/data/raw/brisa-ir.sqlite` por defecto. Usa `BRISA_LAN_DATABASE` para cambiar esa ruta. `BRISA_ADAPTER=simulated` vuelve a utilizar la base de simulación.

`GET /api/v1/status` muestra el nodo y su señal Wi-Fi. `POST /api/v1/commands` envía el estado al ESP32 y registra su reporte IR. Medido permanece vacío hasta conectar sensores. Las altas o cambios de horarios semanales devuelven `unsupported_feature` en modo LAN.
El adaptador LAN habilita Oscilar vertical, Oscilar horizontal y Eco cuando el firmware los anuncia en su estado. Los transporta como parte del estado completo y registra los valores que devuelve el ESP32.
El adaptador LAN acepta y transporta Turbo cuando el firmware lo anuncia, junto con las capacidades de oscilación y Eco.
Con el firmware LAN que declara Sueño, el adaptador transporta y reporta ese extra. En Sueño, el campo de velocidad estándar conserva la preferencia previa y el extra activo identifica el funcionamiento en Quiet.
Display se publica cuando el firmware lo anuncia. Una orden sin ese campo conserva la luz del panel.

## T8 · Papel de FastAPI

La PWA de producción consulta Supabase y el ESP32 recibe órdenes por HTTPS desde allí. FastAPI permanece para simulación, desarrollo, control LAN de laboratorio y modelos. Para análisis en esta fase, exporta las lecturas desde Supabase a CSV y conserva los archivos privados fuera del código. Las estimaciones de nube se incorporan tras tener mediciones.
