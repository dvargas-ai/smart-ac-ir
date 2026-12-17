# Herramientas de la prueba infrarroja

Con el firmware de `ir-research` cargado y el montaje del receptor revisado, ejecuta desde la raíz del proyecto en PowerShell:

```powershell
& "$env:USERPROFILE\.platformio\penv\Scripts\python.exe" .\firmware\tools\capture_ir.py
```

El script usa el pyserial de PlatformIO. Pide el nombre del botón, abre COM9 a 115200 baudios y espera una pulsación. Si cambia el puerto, usa `--port COMx`. Puedes indicar el botón de antemano con `--button encender`. Cierra cualquier monitor serie que esté usando ese puerto antes de abrir el script.

La salida de una pulsación se guarda en `firmware/ir-research/captures/AAAA-MM-DD/<botón>-<n>.txt`. Se conservan todas las tramas recibidas hasta que haya una pausa, incluidas las de protocolo desconocido.

La ventana `pair-lan.ps1` usa `pair_lan.py` y el Python de PlatformIO para configurar el Wi-Fi del nodo IR por USB. Mantén las credenciales dentro de la ventana local. `pair_lan.py --discover` permite actualizar la IPv4 guardada sin volver a introducir la contraseña.
Para capturar el mando con el firmware Wi-Fi ya cargado, usa `capture_ir.py --firmware lan --port COM9 --button swing-vertical`. Lee el puerto con DTR y RTS desactivados y conserva los bloques RX de la pulsación.
Para guardar varias pulsaciones de una vez, añade `--count 3` y usa una etiqueta de tanda. Espera unos 4 segundos entre botones y anota el orden. Cada ráfaga se guarda por separado según llega.
