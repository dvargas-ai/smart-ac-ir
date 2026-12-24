# App (PWA · React + TypeScript + Vite)

Panel (T/HR habitación y salida, conexión, última actualización), control de funciones validadas, estado deseado vs observado vs estimado, horarios, historial y gráficos, recomendaciones. Se sirve desde el backend en la LAN.

## Abrir Brisa en Windows

1. Abre PowerShell en la raíz del proyecto y ejecuta:

   ```powershell
   cd app
   npm.cmd install
   npm.cmd run dev
   ```

2. Abre [http://localhost:5173/](http://localhost:5173/) o la dirección que indique Vite si ese puerto está ocupado.
3. Deja PowerShell abierto mientras usas la app. Pulsa `Ctrl+C` para detenerla. En los próximos arranques basta con `npm.cmd run dev` desde `app/` si las dependencias siguen instaladas.

En escritorio, abre `/?preview=1` para acceder al panel **Pantallas** y al panel **Estados** de demostración. En **Control**, los botones + y − cambian la temperatura objetivo de ejemplo.

T1 usa los datos de demostración de Figma Make y el servidor de desarrollo de Vite. Las fuentes Geist y Geist Mono conservan la carga desde Google Fonts. La conexión al backend sigue pendiente de T5. La compilación ya incluye la instalación como PWA descrita abajo. **NO PROBADO CON HARDWARE**.

Entorno comprobado en Windows con Node.js 24.17.0, npm 11.13.0, React 19.3.1, React DOM 19.3.1, Vite 8.4.2, Tailwind CSS 4.3.5 y TypeScript 5.9.3. `npm.cmd run build` genera la compilación en `dist/`.

## Vista móvil e instalación (avance de T5)

La vista principal muestra la app directamente, con el menú inferior y el contenido centrado en pantallas anchas. El marco y los paneles de Figma Make están en la vista de presentación `/?preview=1`.

Desde `app/`, compila y abre el resultado para comprobar el manifiesto y el modo sin conexión en esta PC:

```powershell
npm.cmd run build
npm.cmd run preview
```

Abre [http://localhost:4173/](http://localhost:4173/) o la dirección que indique Vite. La primera visita a la compilación permite que el service worker prepare la caché. Solo se guardan los archivos de la interfaz incluidos en la compilación y los iconos y manifiesto. Las futuras llamadas a la API quedan fuera de la caché. La interfaz usa la tipografía del sistema, disponible también sin red.

Para ver el diseño en un teléfono conectado al mismo Wi‑Fi, ejecuta `npm.cmd run preview -- --host` en la PC y abre la dirección de red que imprima Vite. Para instalar **Brisa** como app en Android, el teléfono necesita abrir la compilación a través de HTTPS con un certificado que reconozca. En Chrome, abre **⋮ → Instalar aplicación**. `localhost` sirve para la prueba en el mismo equipo. La prueba local por HTTPS se prepara con el lanzador de abajo. La instalación en Android físico y la integración con el backend siguen pendientes. [Guía de instalación de PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).

### HTTPS en el Wi-Fi para Android

Desde `app/`, con PowerShell 7 y las dependencias instaladas:

```powershell
npm.cmd run build
.\scripts\preview-lan.ps1 -Address <IPv4-privada-de-esta-PC>
```

Reemplaza el marcador por la IPv4 Wi-Fi que muestra `ipconfig`. El servidor escucha solo en esa IP y usa el puerto 8443. El lanzador muestra la URL, la ubicación de `Brisa-LAN-CA.crt` y su huella SHA-256. Para detener una ejecución iniciada en tu terminal, pulsa `Ctrl+C`.

1. Copia **solo** `Brisa-LAN-CA.crt` al teléfono por USB, por ejemplo a Descargas. Es la parte pública de la CA temporal creada para la prueba. Android modifica su almacén de confianza al instalar una CA, así que usa el archivo que salió de tu PC y quita «Brisa LAN local» de las credenciales de usuario al acabar.
2. En los ajustes de Android, busca **Instalar un certificado** y elige **Certificado de CA**. Las etiquetas varían según el fabricante. Selecciona el archivo que copiaste. [Ayuda de Android](https://support.google.com/pixelphone/answer/2844832).
3. Con el teléfono en el mismo Wi-Fi, abre la URL HTTPS que imprime el lanzador y usa **Instalar** desde el menú. Firefox para Android admite instalar la web desde su propio menú. En Chrome, el resultado puede ser una aplicación o un acceso directo según el teléfono. Brisa y sus recursos se sirven desde esta PC. [Firefox para Android](https://support.mozilla.org/en-US/kb/use-web-apps-firefox-android) · [Instalación de PWA en Android](https://web.dev/learn/pwa/installation).

Si Android no conecta y Windows bloquea entradas, ejecuta una sola vez desde un **PowerShell 7 como administrador** en `app/`:

```powershell
.\scripts\preview-lan.ps1 -Address <misma-IPv4-privada> -AllowLocalFirewall
```

El permiso se limita a Node, al puerto de Brisa, a la interfaz y a la subred local. Al terminar la prueba, puedes retirarlo desde PowerShell como administrador con `Remove-NetFirewallRule -Name BrisaLocalHttps8443`. El lanzador conserva los certificados en `%LOCALAPPDATA%\Brisa\preview-lan`, fuera del proyecto. La clave de la CA se descarta al crear la pareja. El certificado del servidor dura 14 días. Si cambia la IP o vence el certificado, tendrás que copiar e instalar el nuevo archivo público.

### Aviso de Control

El aviso «Cómo sabemos lo que pasa» aparece desde el borde inferior y conserva la posición de Control. Desliza el tirador hacia arriba para ampliarlo y hacia abajo para cerrarlo. Si el texto todavía supera la altura disponible, puedes desplazarlo dentro del aviso. También puedes pulsar el tirador para alternar el tamaño o pulsar el fondo para cerrar. Con teclado, usa las flechas arriba y abajo desde el tirador, o Esc para cerrar.

El indicador de consigna deja que el halo se difumine más allá del borde del área de dibujo del dial, incluso cerca de 23 y 24 °C. Se puede comprobar cambiando la consigna con los botones de subir y bajar en Control.

## Usar Brisa con el simulador

1. Arranca el backend con `.\run.ps1` desde `backend/`. La [guía del backend](../backend/README.md) incluye la instalación inicial.
2. En otra terminal, ejecuta `npm.cmd run dev` desde `app/`. La dirección que imprima Vite abre la app conectada. Para el teléfono, compila y usa el lanzador HTTPS de esta guía.
3. En Control, enciende el aire y cambia la consigna. En Estado podrás ver cómo cambia la salida en los siguientes intervalos de telemetría. Equipo permite simular el uso del mando y registrar una prueba de IR.
4. Desde Historial puedes exportar CSV. En Horarios se editan las reglas del simulador, y en Ajustes se guardan el nombre de la habitación y la tarifa.

`/?preview=1` abre la presentación con datos de ejemplo. La PWA normal muestra lecturas del simulador, marcas de antigüedad y el historial acumulado desde el primer arranque. Si el servicio se detiene, se muestran las últimas lecturas que la aplicación tenga en memoria y se deshabilita el control. `npm.cmd test` prueba la transformación de datos y estados.

### Temporizador y gestos

Con el aire encendido, en Control elige un tiempo en «Apagar en» o pulsa «Personalizado». Escribe la duración en horas con punto o coma. Brisa muestra el resultado antes de activarlo, desde 30 minutos hasta 8 horas, con saltos de media hora. Por ejemplo, 2,1 h queda en 2 h y 2,3 h queda en 2,5 h.

En Horarios, arrastra el tirador del editor hacia arriba para ampliarlo o hacia abajo para cerrarlo. También puedes pulsar el tirador para cambiar su altura. La navegación, los periodos de Historial y los selectores del editor muestran un destello que respeta el ajuste de movimiento reducido.

La cápsula que señala la opción activa se estira al desplazarse y un reflejo recorre su borde. El efecto es común a la navegación inferior y a los selectores segmentados, incluidos Modo, Velocidad del ventilador, Unidades y Tema. Con movimiento reducido, la selección cambia directamente.

### Personalización

En **Ajustes → Personalización**, elige el tema Claro, Oscuro o Sistema, un color de acento y la intensidad del efecto de vidrio. El 50 % reproduce el difuminado habitual de Brisa. El color Brisa recupera el acento original y las otras cinco opciones lo cambian al instante en los controles y el fondo. El color del acento es independiente del tema y de los colores que identifican mediciones, estimaciones o alertas. Las preferencias de apariencia se guardan en el navegador donde las elegiste.

En **Personalizado → Elegir color**, usa el selector del dispositivo para escoger un color fuera de la paleta. Brisa mantiene el color exacto en el fondo y ajusta el tono de los controles si hace falta para que se lean. **Restablecer color y vidrio** vuelve a Brisa y al 50 % en un toque, conservando el tema actual y el último color personalizado por si quieres volver a usarlo.

## Control local con ESP32 real

Tras vincular el ESP32 por USB, arranca el backend de Brisa y abre la PWA HTTPS de la misma red. En **Equipo** debe aparecer el nodo infrarrojo en línea. En **Control** puedes enviar encendido, apagado, temperatura, modo, ventilador y temporizador. El equipo reporta sus transmisiones. El historial de sensores espera mediciones reales y los horarios semanales requieren firmware adicional.

Puedes usar un cargador USB de 5 V para alimentar el ESP32 tras la vinculación. Mantén la PC ejecutando el backend y HTTPS, y el teléfono y el ESP32 en la misma red local.

### Primer uso y diagnóstico

La primera apertura de Brisa muestra el estado del servidor de la PC y del ESP32. Si falta conexión, revisa el Wi-Fi local y pulsa **Comprobar conexión**. Para volver a la guía, abre **Equipo → Revisar conexión**. El teléfono consulta al servidor al abrir, y si cae el canal WebSocket usa HTTPS para seguir comprobando el estado.

Control se habilita cuando el nodo está en línea y tiene su configuración aplicada. Estado e Historial indican cuándo faltan sensores o mediciones. Si ya tenías la PWA instalada, abre la dirección HTTPS otra vez para recibir la compilación actualizada.
En el dial, la temperatura ambiente o el aviso «Sin lectura ambiente» se muestra en el espacio central entre los botones de ajuste.

### Escenas y apagado con el ESP32 real

Las escenas de Control usan la temperatura, el modo y la velocidad disponibles en el dispositivo. Los extras se muestran con su disponibilidad. Brisa habilita cada uno solo cuando el equipo lo anuncia como compatible.

**Apagar en** muestra la hora de apagado, el tiempo restante y la opción de cancelar. En el firmware LAN actual, el ESP32 mantiene la cuenta y emite Apagar al vencer el plazo. El reloj del panel del aire corresponde al temporizador interno del aire. Para esta fase se usa la cuenta del ESP32 y se conservan los pasos de 30 minutos.
En la prueba de laboratorio del ESP32, Oscilar vertical, Oscilar horizontal y Eco se habilitan si la versión del firmware los anuncia. Al activar Eco, Brisa pide 26 °C o el mínimo configurado si es mayor. Al desactivarlo conserva la consigna actual. Atender al panel o a las aletas permite verificar la respuesta física.
Turbo está disponible para la prueba en Frío cuando el firmware lo anuncia. Debe mantener la consigna, poner el ventilador en Alta y recuperar la velocidad anterior al desactivarse.
Sueño está disponible en Frío para la prueba. Brisa muestra Quiet como velocidad activa y conserva la temperatura seleccionada. Turbo y Sueño se prueban uno después del otro.
El botón Mute de este mando corresponde al ventilador silencioso. Su control en Brisa queda pendiente de validación.
En Control → Avanzado, Luz del panel permite probar Display cuando el ESP32 lo ofrece. Autolimpieza sigue pendiente de confirmar para este mando.

### Cierre de fase 1 para el Longtime CS-12H

Control muestra Oscilar vertical, Eco, Turbo, Sueño y, dentro de Avanzado, Luz del panel con el firmware LAN de esta fase. Se retira de Control la oscilación horizontal de este equipo porque la orden provocó un pitido sin mover las aletas horizontalmente. Las filas avanzadas dependen de las capacidades del dispositivo y Autolimpieza queda fuera del perfil Longtime. La demostración conserva sus controles.

Pendientes para futuras fases: I Feel con el sensor del ESP32 y validación de su efecto físico, Ventilador silencioso (Mute) con validación aislada de apagado, y Viento suave, Autolimpieza e I SET si se confirma su comportamiento para este mando.

### Luz del panel y hoja de funciones avanzadas

Mientras Luz del panel sea la única función avanzada disponible en el Longtime, aparece como tarjeta en Extras. Al habilitar otra función avanzada en el dispositivo, la luz vuelve a Avanzado. La hoja abre parcialmente, se amplía deslizando el tirador hacia arriba y se cierra deslizándolo hacia abajo o tocando fuera. En escritorio también cierra con Escape.

## T8 · PWA estática

El desarrollo local usa FastAPI por defecto. Con un proyecto de prueba aprobado, define `VITE_DATA_SOURCE=supabase`, `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en el `.env` del proyecto. Usa una clave pública anon o publishable. Desde app, `npm.cmd run build:cloud` produce `dist-cloud` para la ruta `/smart-ac-ir/`. El modo nube usa la cuenta del dueño y no necesita un proxy FastAPI. Para seguir desarrollando con FastAPI selecciona `VITE_DATA_SOURCE=local`. Datos meteorológicos, preferencias de servidor y estimaciones se conservan en el modo local.

Mientras uses la PWA local, la laptop que aloja FastAPI debe seguir encendida. Windows permite cambiar qué hace al cerrar la tapa en Panel de control → Opciones de energía → Elegir el comportamiento del cierre de la tapa.

### Publicación por subida directa

Ejecuta `npm.cmd run build:cloud-direct` desde app con la URL y la clave pública del proyecto de Brisa en el `.env` local. Genera `app/dist` con base `/` y reemplaza la compilación local previa. Para publicar por subida directa, usa únicamente el contenido de esa carpeta. Antes de subirlo, verifica que contiene el manifest, el service worker y los recursos compilados, y que no incluye el archivo `.env`, mapas de código ni credenciales privadas. Para recuperar la compilación de desarrollo local, usa `npm.cmd run build` con `VITE_DATA_SOURCE=local`.

### Cloudflare Pages por subida directa

La misma compilación de nube con base `/` se puede subir a Cloudflare Pages Free. El paquete listo está en `app/brisa-cloudflare-pages.zip`, con `index.html` en la raíz del ZIP. En el panel de Cloudflare, abre **Workers & Pages → Create application** y elige **Pages → Drag and drop your files**. Sube el ZIP y conserva la URL `.pages.dev` que asigne Cloudflare. La PWA ya contiene la URL y la clave pública del Supabase de Brisa. Sigue usando la cuenta de Brisa y el mismo ESP32. Verifica el inicio de sesión y una orden desde el nuevo dominio antes de dejar de usar el enlace anterior. [Direct Upload de Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/direct-upload/)

### Límites y conexión en Brisa Cloud

El firmware de esta revisión mantiene activos los límites de temperatura y tiempo encendido. En Horarios se ajustan sus valores. El botón «Apagar en» es una cuenta aparte que se inicia en el ESP32 al recibir la orden y se ejecuta por infrarrojo. La cuenta está en memoria y se pierde si la placa se reinicia.

La PWA vuelve a consultar el estado al pasar al primer plano. Si ya tuvo conexión, un fallo aislado de Supabase no cambia el estado a desconectado. Cuando el equipo se consultó recientemente, un pedido reutiliza esa selección y evita una consulta previa. Los cambios sucesivos de control se agrupan durante 150 ms en modo nube. La consulta del ESP32 permanece en dos segundos.

### Temperatura exterior

Estado muestra la temperatura de la calle según Open-Meteo. Define `VITE_WEATHER_LAT` y `VITE_WEATHER_LON` en el `.env` del proyecto con un solo decimal y vuelve a compilar. Quedan visibles en la app publicada, así que usa la zona y no tu dirección. Vacías, no se consulta nada. Ver [ADR 0009](../docs/decisiones/0009-temperatura-exterior-open-meteo.md).
