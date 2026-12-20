# Prueba de transmisión TCL112AC · F1.3

Este firmware usa el LED IR en D23 y el receptor VS1838B en D27. Emplea el protocolo y las dos tramas que se vieron al [capturar 24 °C](../ir-research/captures/2026-12-15/temp-bajar-2.txt). Al arrancar prepara frío a 24 °C y ventilador bajo con el estado apagado. La primera transmisión requiere una orden por USB.

Desde esta carpeta en PowerShell:

```powershell
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" run
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" run -t upload --upload-port COM9
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" device monitor --port COM9 --baud 115200 --eol LF --echo
```

Envía `status` para ver la configuración sin emitir. Las órdenes `on`, `off`, `temp 24`, `mode cool` y `fan auto` generan una señal. Cada una conserva los demás ajustes. Se aceptan también los modos `dry`, `fan` y las velocidades `low`, `med`, `high`. La consigna admite enteros de 16 a 31 °C.

Para ver el LED en una cámara sensible a infrarrojos, usa `led`. Emite cinco grupos de pulsos separados con una portadora de 38 kHz, sin formar un comando TCL112AC.

En la prueba de lazo, apunta el LED hacia la lente del receptor. Una trama recibida con los mismos 14 bytes muestra `RX lazo: COINCIDE`. Si falta una trama, revisa la orientación y la distancia. El dato recibido en lazo verifica la señal que salió del montaje. La respuesta del aire se comprueba aparte en F1.4.

## Vinculación Wi-Fi con Brisa

Conecta la placa por USB y carga el firmware con PlatformIO. En Windows, desde la raíz, ejecuta `powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File ./firmware/tools/pair-lan.ps1`. Escribe el nombre y la clave de tu Wi-Fi de 2,4 GHz en la ventana local. Al lograr conexión, la configuración necesaria para FastAPI queda en `.env`. La contraseña Wi-Fi queda en las preferencias del ESP32.

Después puedes alimentar el ESP32 por su conector USB con un cargador de 5 V. Conserva una sola fuente de alimentación. Ejecuta el backend y la PWA HTTPS en la PC. Si cambia la IP, vuelve a conectar la placa por USB y ejecuta `pair_lan.py --discover` con el Python de PlatformIO. El control local por serie sigue disponible para diagnóstico.

### Prueba de Oscilar y Eco

El firmware LAN anuncia Oscilar vertical, Oscilar horizontal y Eco a Brisa. La trama normal incluye los indicadores TCL112AC capturados del mando. La trama especial se comprueba contra las muestras de oscilación y recalcula su checksum. La combinación horizontal activa con vertical en Auto se derivó de las muestras y queda pendiente de captura aislada. Para validar físicamente, apunta el LED al aire, enciende en Frío y comprueba el movimiento de cada aleta por separado y la señal del panel al activar Eco. Sueño y Turbo quedan en investigación.

### Prueba de Turbo

Se reproduce la variante observada en el mando de esta unidad. La trama normal cambia el bit `0x40` del byte de modo y la velocidad IR a Alta, y la trama especial alterna el byte 6 entre `C0` y `20`. Se recalculan ambos checksums. Mientras Turbo está activo, el ESP32 guarda la velocidad anterior y la restaura al desactivarlo. Se conserva la temperatura. La correspondencia con el efecto físico se verifica en el aire. Sueño sigue pendiente.

### Prueba de Sueño

La prueba de Sueño reproduce la velocidad Quiet y la trama especial de las capturas del mando, manteniendo la consigna. Al salir, se recupera la velocidad seleccionada previamente. Turbo y Sueño se prueban por separado porque el firmware cambia de uno al otro. El efecto térmico del modo Sueño a largo plazo queda pendiente de comprobar.
La prueba de Display usa el campo Light de TCL112AC, con la polaridad observada en el mando. Si el cliente omite Display, el firmware conserva el valor actual.

## T8 · Enlace directo con Supabase

**NO PROBADO CON HARDWARE.** Compila con `pio run -d firmware/ir-tx-test`. Se eligió `min_spiffs.csv` para obtener dos ranuras de aplicación de 1,875 MiB y 128 KiB de LittleFS para el búfer de telemetría. La tabla anterior y la nueva conservan NVS en `0x9000` con tamaño `0x5000`. Durante la primera carga normal tras el cambio, usa la misma placa y evita borrar toda la flash. Tras reiniciar, verifica que `network` sigue mostrando la IP y que Brisa recupera el pulso sin repetir la vinculación. LittleFS cambió de ubicación. En el primer arranque se inicializa con formato si el montaje falla y avisa por serie si el respaldo queda indisponible.

Una vez programado el firmware, ejecuta desde la raíz `python firmware/tools/pair_cloud.py --port COM9` con el Python de PlatformIO. El paquete PEM predeterminado incluye GTS Root R1, GTS Root R4 e ISRG Root X1. La herramienta comprueba que el paquete valida el host real de Supabase antes de enviar nada por USB. La contraseña se guarda sin cifrar en NVS en este prototipo. Quien tenga acceso físico a la flash podría extraerla, por lo que la cuenta del nodo debe seguir limitada a su propio equipo. Con `cloud off` por USB se limpia el perfil de nube y, tras reiniciar, se vuelve al perfil LAN guardado. [Google Trust Services](https://pki.goog/repository/) · [Let's Encrypt](https://letsencrypt.org/certificates/)

Para renovar las raíces, descarga los PEM de fuentes oficiales y concatena al menos dos raíces distintas. Incluye la que valida el host del proyecto. Ejecuta `python firmware/tools/pair_cloud.py --port COM9 --update-ca --ca ruta-al-paquete.pem`. La actualización compara la URL con la ya vinculada, conserva las credenciales y reinicia el equipo.

Para medir la red en el ESP32 de pruebas, compila primero con `-DBRISA_TLS_TIMING -DBRISA_TLS_NO_REUSE` en `PLATFORMIO_BUILD_FLAGS` y luego con solo `-DBRISA_TLS_TIMING`. Registra por USB al menos diez líneas `BRISA_TLS poll` HTTP 200 por variante, con la misma red y proyecto. Compara la mediana de `ms` y el `heap` disponible. La marca `socket_previo` indica si había una conexión abierta antes de la consulta. La prueba de extremo a extremo se cronometra aparte hasta que responde el aire.

En modo nube, HTTPS y la autenticación corren en una tarea separada. Los límites, el temporizador y los horarios guardados corren en el bucle local. Al arrancar sin hora sincronizada, los horarios esperan NTP. La cola de telemetría conserva hasta 60 muestras pendientes de envío y admite otras 60 mientras se sincroniza el lote previo. La lectura real de sensores se conecta a `bufferCloudTelemetry` en fase 2. La flash de la placa de laboratorio no cifra las credenciales en NVS.

Desde el 2026-12-20 la tarea de red usa `brisa_wait` (espera abierta de hasta 4,5 s, ver `cloud/supabase/migrations/003_long_poll.sql`). Si el proyecto no tiene esa función, vuelve sola a `brisa_poll` cada 2 s. Con `BRISA_TLS_TIMING`, las líneas `BRISA_TLS poll` de la espera abierta marcan ~4,9 s cuando no llegan órdenes.
