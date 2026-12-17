# ir-research: identificar el protocolo IR del aire

Lector basado en `IRrecvDumpV2` (IRremoteESP8266 2.8.6, core Arduino 2.0.x).

**Cableado del receptor:** OUT → GPIO27, VCC → 3V3, GND → GND, con un capacitor de 100 nF entre VCC y GND junto al receptor.

```powershell
cd firmware/ir-research
~/.platformio/penv/Scripts/pio.exe run -t upload
~/.platformio/penv/Scripts/pio.exe device monitor
```

Las capturas se guardan en `captures/` (una por botón y estado, con fecha).
