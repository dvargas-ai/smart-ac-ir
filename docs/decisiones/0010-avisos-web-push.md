# ADR 0010: avisos con Web Push desde Supabase

- **Fecha:** 2026-12-27
- **Estado:** aplicado; entrega comprobada en un teléfono Android

## Contexto

El dueño quiere que los avisos importantes lleguen al teléfono con Brisa cerrada, y que al tocarlos se abra el aviso completo. La app es una PWA y no hay servidor propio encendido.

## Decisión

- La base detecta los avisos con disparadores sobre `state_history` y `telemetry`, y los guarda en `alerts`.
- `pg_net` llama a la Edge Function `brisa-push`, que cifra el aviso (RFC 8291) y lo firma (RFC 8292) con WebCrypto, sin dependencias.
- El par de claves lo crea la función y queda en `push_config`, que solo lee el rol de servicio.
- La función se despliega con **Verify JWT** encendido: la app entra con la sesión del dueño y la base con la clave pública `anon`. Solo acepta el identificador de un aviso, lo envía una vez y no devuelve sus datos.
- Un fallo al avisar nunca impide guardar el reporte del ESP32.

## Alternativas descartadas

- **Firebase, OneSignal o Telegram:** otra cuenta y otro servicio que vería los avisos.
- **Que avise el ESP32:** más firmware y más carga en el equipo.
- **Consultar cada cierto tiempo desde la app:** el teléfono la detiene al cerrarla.

## Consecuencias

- Cada teléfono debe dar permiso desde Ajustes. Si lo retira, su registro se borra en el siguiente envío.
- Si Supabase o el Internet de la casa fallan, no hay aviso.
- Sin avisos de «equipo sin conexión» por ahora: necesitaría una revisión periódica.
- Los consejos del ML podrán usar el mismo camino con un tipo de aviso nuevo.
