# Firmware

1. `ir-research/` — **Etapa 1 (identificación):** proyecto PlatformIO con IRremoteESP8266 (`IRrecvDumpV2`, `kRecvPin = 27`, `kCaptureBufferSize = 1024`, `kTimeout = 50`). Las capturas se guardan en `captures/AAAA-MM-DD_<boton>_<estado>.txt`.
2. `esphome/` — **Etapa 2 (producto):** `climate-bedroom.yaml` (climate IR + receptor + SHT3x + DS18B20 + MQTT + horarios locales). Copia `secrets.yaml.example` a `secrets.yaml`.
3. `custom/` — solo si el protocolo no está soportado por ESPHome o hacen falta funciones extra (external component en C++).

Pines: IR TX GPIO23, IR RX GPIO27, I²C GPIO21/22, 1-Wire GPIO4, LEDs GPIO25/26, botón GPIO0 (BOOT) o GPIO32.

## Borrador de laboratorio

[`esphome/brisa.yaml`](esphome/brisa.yaml) deja anotada la configuración candidata de TCL112AC, transmisor, receptor, DS18B20 y SHT31. Copia `secrets.yaml.example` a `secrets.yaml` cuando tengas un broker en la LAN. El borrador usa el prefijo `climate/<device_id>/draft` y deja la entidad de clima interna. Así se puede comprobar el cableado y protocolo en la fase de hardware antes de exponer órdenes por MQTT.

Queda pendiente implementar y comprobar la traducción al [contrato MQTT v1](../docs/arquitectura/contrato-mqtt.md), en especial la sesión y Last Will dinámicos, validación antes de transmitir, reportes, temporizador y horarios persistidos. **NO PROBADO CON HARDWARE** ni compilado con ESPHome. [Configuración IR](https://esphome.io/components/climate/climate_ir/) · [DS18B20](https://esphome.io/components/sensor/dallas_temp/) · [MQTT](https://esphome.io/components/mqtt/).

## Emisor de laboratorio

El [proyecto ir-tx-test](ir-tx-test/README.md) usa PlatformIO para transmitir TCL112AC por GPIO23 y verificar la señal con el receptor conectado a GPIO27. Recibe órdenes por el puerto serie y conserva el estado entre órdenes.

El firmware de laboratorio en `ir-tx-test/` admite el puente Wi-Fi temporal para la PWA. Consulta su README para vincular el equipo y usar un cargador USB después de la prueba por cable.
El firmware LAN de laboratorio anuncia las capacidades de Oscilar y Eco para la prueba física con el aire. Véase `ir-tx-test/README.md`.
