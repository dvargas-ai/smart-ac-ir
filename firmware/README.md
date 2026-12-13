# Firmware

1. `ir-research/` — **Etapa 1 (identificación):** proyecto PlatformIO con IRremoteESP8266 (`IRrecvDumpV2`, `kRecvPin = 27`, `kCaptureBufferSize = 1024`, `kTimeout = 50`). Las capturas se guardan en `captures/AAAA-MM-DD_<boton>_<estado>.txt`.
2. `esphome/` — **Etapa 2 (producto):** `climate-bedroom.yaml` (climate IR + receptor + SHT3x + DS18B20 + MQTT + horarios locales). Copia `secrets.yaml.example` a `secrets.yaml`.
3. `custom/` — solo si el protocolo no está soportado por ESPHome o hacen falta funciones extra (external component en C++).

Pines: IR TX GPIO23, IR RX GPIO27, I²C GPIO21/22, 1-Wire GPIO4, LEDs GPIO25/26, botón GPIO0 (BOOT) o GPIO32.
