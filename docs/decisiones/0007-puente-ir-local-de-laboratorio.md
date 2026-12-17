# 0007 · Puente IR local de laboratorio

**Estado** · Adoptado para la primera prueba con Brisa y hardware.

Android abre Brisa por HTTPS en la PC. FastAPI consulta al ESP32 por HTTP con autenticación Digest dentro de la red privada. Se eligió este puente para reutilizar la secuencia TCL112AC validada y probar el emisor actual sin instalar un broker. El contrato MQTT sigue siendo el diseño para el firmware con sensores y horarios.

El ESP32 guarda el Wi-Fi y la clave de vinculación en sus preferencias. La PC guarda la IPv4 y la clave aleatoria de vinculación en `.env`. El adaptador LAN usa un archivo SQLite separado de la simulación. La IPv4 debe corresponder al ESP32 en la subred privada y mantenerse estable mediante reserva DHCP o redescubrimiento por USB.

El ESP32 informa la sesión, la secuencia IR y el último estado enviado. El servidor actualiza «Enviado» con ese informe. La respuesta del aire se verifica por observación humana durante las pruebas. El firmware aplica los límites de las órdenes de Brisa y ejecuta su temporizador con el reloj monotónico. Una pérdida de alimentación cancela sus temporizadores. El borrador mantiene el registro serie del receptor y todavía no sincroniza el mando físico con Brisa. Horarios semanales y telemetría quedan pendientes.

Para uso en una red doméstica de confianza. El enlace interno Digest no cifra las órdenes. El servicio HTTPS de esta prueba se mantiene en la LAN y usa la configuración local existente.
