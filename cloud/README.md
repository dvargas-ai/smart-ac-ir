# Brisa en Supabase

Preparación local. Aplicar la migración y publicar la PWA después de la revisión de Claude.

```powershell
npm.cmd ci --prefix cloud
node --test cloud/supabase/rls.test.mjs cloud/supabase/long-poll.test.mjs cloud/supabase/state-history.test.mjs
```

La prueba usa PostgreSQL embebido, con dos identidades vinculadas, una cuenta ajena y una sesión anónima. Emula Auth con un UID de sesión. Para aceptar el despliegue, repite las comprobaciones con usuarios reales del proyecto de ensayo y valida PostgREST y Realtime.

## Puesta en marcha después de la revisión

1. El dueño crea el proyecto Free en Supabase. Antes de vincular el ESP32 o publicar, entra en **Authentication → Sign In / Providers** y desactiva **Allow new users to sign up**. Guarda y comprueba que la opción esté desactivada. [Configuración de Supabase Auth](https://supabase.com/docs/guides/auth/general-configuration)
2. Crea desde **Authentication → Users** dos usuarios de correo y contraseña, uno para el dueño y otro para el ESP32. Aplica `supabase/migrations/001_brisa.sql` desde el SQL Editor. Con la sesión de administrador crea la asociación, usando los UUID de Authentication.

   ```sql
   insert into public.devices(owner_id, node_id, name)
   values ('UUID-DEL-DUEÑO', 'UUID-DEL-NODO', 'Dormitorio');
   ```

3. Completa la URL y la clave pública en el `.env` local. La contraseña de cada usuario se escribe solo al iniciar sesión o al vincular el nodo. Elige una CA raíz que valide el host del proyecto y sigue el README del firmware.
4. Ejecuta `npm.cmd run build:cloud` en `app`. El resultado está en `app/dist-cloud` con base `/smart-ac-ir/`. Tras la revisión, publica **el contenido compilado** como artefacto de GitHub Pages con HTTPS.
5. Prueba con la laptop apagada y datos móviles. Mide diez veces el tiempo hasta que el aire responde. Corta el Wi-Fi de casa diez minutos con una regla que venza durante el corte. Confirma reconexión, tiempo de expiración de pedidos, horarios y límites. Cuando existan sensores, repite con la cola de muestras.

## Contrato

`devices` guarda identidad y pulso, `commands` la cola y resultado de cada pedido, `device_state` la última emisión o recepción IR y `telemetry` las muestras. Las órdenes pendientes caducan a los 20 segundos. `schedules` y `limits` llevan revisión de configuración. La zona de horarios de esta instalación es America/Guayaquil. El nodo descarga hasta ocho horarios y confirma la revisión después de guardar la configuración en NVS.

La exportación CSV se realiza con los permisos de la cuenta del dueño. La telemetría es privada. Mantén un solo ESP32 activo por identidad de nodo.


Para comprobar el aislamiento con una cuenta de prueba sin vínculo, ejecuta `python cloud/supabase/check-live.py ruta-del-informe.json`. Usa la configuración pública de `.env`. La consola pide las credenciales y el informe solo incluye los resultados de permisos.

## Espera abierta (003)

`supabase/migrations/003_long_poll.sql` agrega `brisa_wait`, que el firmware usa en lugar de preguntar cada 2 s. Aplicada en Brisa el 2026-12-20: la mediana entre crear una orden y emitirla bajó de 1,62 s a 0,53 s. Detalle en [la bitácora](../docs/bitacora/2026-12-20.md).

## Registro de cambios del aire (004)

`supabase/migrations/004_state_history.sql` crea `state_history`: una fila por cada cambio del aire, con su hora, su origen (app, control, horario, temporizador o límite) y el estado completo. La llena un disparador de `device_state`, solo la lee el dueño y nadie la edita desde la app. Aplicada en Brisa el 2026-12-25; antes de esa fecha no hay registro completo.

## Uso, energía y costo (005)

`supabase/migrations/005_usage.sql` agrega `brisa_usage`, que suma las horas enfriando a partir de los dos sensores, y la tabla `preferences`, que guarda la tarifa (0,10 USD/kWh al inicio) y el nombre del cuarto. Aplicada en Brisa el 2026-12-27. En una instalación nueva debe aplicarse antes de publicar la app: sin ella, Historial muestra un error.

`supabase/migrations/009_compressor_rule.sql` reemplaza la función `brisa_usage`: cuenta solo cuando trabaja el compresor, y ya no los minutos en que la salida sigue fría tras parar. Aplicada en Brisa el 2026-12-30. No cambia tablas ni datos.

## Avisos en el teléfono (006 y brisa-push)

`supabase/migrations/006_alerts.sql` detecta tres avisos (control remoto, aire que parece encendido y sonda fuera de sitio) y los guarda en `alerts`. `supabase/functions/brisa-push/index.ts` los cifra y los manda al teléfono. Aplicado en Brisa el 2026-12-27.

Orden de instalación:

1. Aplica `006_alerts.sql` en el SQL Editor.
2. Crea la Edge Function `brisa-push` con ese archivo y deja **Verify JWT** encendido. No necesita secretos escritos a mano; crea su par de claves la primera vez que un teléfono activa los avisos.
3. Publica la app y activa **Ajustes → Avisos en este teléfono** en cada teléfono.

Pruebas, sin tocar la nube: `cd cloud/supabase` y `node --test alerts.test.mjs push.test.mjs`.

## Estado deducido de la sonda (007)

`supabase/migrations/007_detected_state.sql` corrige `device_state` cuando los sensores muestran un encendido o un apagado que Brisa no oyó. Esos cambios llevan origen `sensor` y no envían órdenes al aire; la temperatura elegida queda sin confirmar. Necesita la 006 y la versión de `brisa-push` que conoce el aviso `stopped`. Aplicada en Brisa el 2026-12-27.

`supabase/migrations/008_stopped_rule.sql` corrige la regla de apagado de la 007, que fallaba si el cuarto ya estaba caliente. Aplicada en Brisa el 2026-12-29.
