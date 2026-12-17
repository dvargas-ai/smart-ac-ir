# hello-esp32: prueba 0

Comprueba que la PC, el cable USB y el ESP32 funcionan. Si todo va bien, el LED azul de la placa parpadea cada segundo y el monitor serie muestra "Hola desde el ESP32".

```powershell
cd firmware/hello-esp32
~/.platformio/penv/Scripts/pio.exe run -t upload
~/.platformio/penv/Scripts/pio.exe device monitor
```
