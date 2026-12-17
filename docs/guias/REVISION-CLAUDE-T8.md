# Brisa · T8 lista para revisión

Claude debe abrir la carpeta local **AC REMOTE APP** y leer este archivo junto con [AGENTS.md](../../AGENTS.md). Los cambios están en el espacio de trabajo local. El documento basta como punto de entrada. Las credenciales, el archivo `.env` y los binarios de prueba quedan fuera de la entrega.

## Qué revisar

- [ADR 0008](../decisiones/0008-brisa-supabase.md) y [guía de puesta en marcha](../../cloud/README.md). El ADR 0007 ya estaba ocupado.
- [Migración SQL](../../cloud/supabase/migrations/001_brisa.sql). Revisar la separación entre dueño y nodo, los permisos de las RPC, la caducidad de las órdenes y las revisiones de horarios y límites.
- [Adaptador PWA](../../app/src/lib/cloud.ts) y [firmware HTTPS](../../firmware/ir-tx-test/src/cloud.cpp). Revisar el inicio de sesión, Realtime, la validación TLS y la renovación de sesión, el comportamiento al reconectar y la memoria disponible de la placa durante TLS. El firmware compilado ocupa 93,7 % de su partición.
- La app de nube se compila para `/smart-ac-ir/`. Verificar que el repositorio de Pages tenga esa ruta antes de publicar y generar una compilación nueva con la URL y la clave pública del proyecto real. La compilación local de prueba usó datos ficticios.

## Evidencia local

| Comprobación | Resultado |
| --- | --- |
| PWA, TypeScript y Vitest | Compilaciones local y nube correctas. 10 pruebas pasaron. |
| FastAPI | 9 pruebas pasaron. |
| RLS | PostgreSQL embebido verificó dueño, nodo, usuario ajeno y anónimo. Falta repetir con Auth, PostgREST y Realtime en Supabase. |
| ESP32 | Firmware compilado. Prueba con hardware pendiente. |

## Estado de Supabase

Se revisó el panel de Chrome con la sesión del dueño. La organización Free muestra un único proyecto, «Tienda Online de Gimnasio para Estudiantes». Brisa necesita un proyecto Free separado. El proyecto de la tienda quedó intacto.

Una vez aprobada la revisión, crear el proyecto separado y configurar en Authentication dos usuarios de correo y contraseña, uno para entrar en Brisa y otro para el ESP32. La sesión de GitHub permite entrar al panel administrativo de Supabase. El acceso a Brisa usa la cuenta de dueño creada en Authentication. El dueño introduce las contraseñas en Supabase o en la herramienta de vinculación local. Para compilar solo hacen falta la URL del proyecto y la clave pública publishable o anon en el `.env` local.

## Prueba de aceptación

1. En el proyecto nuevo, aplicar la migración, asociar los UUID del dueño y del nodo y comprobar el aislamiento con una cuenta ajena.
2. Publicar la PWA HTTPS generada para ese proyecto y vincular el ESP32 por USB. Confirmar el pulso del equipo desde Brisa y una primera emisión IR en casa.
3. Alimentar el ESP32 con su cargador, apagar la laptop y apagar el Wi-Fi del celular para usar datos móviles. Iniciar sesión en la URL pública y cronometrar diez órdenes hasta que el aire responda. Meta de respuesta de hasta tres segundos.
4. Programar un horario, comprobar que el ESP32 aplicó la configuración y cortar el Wi-Fi de casa diez minutos con el ESP32 alimentado. Verificar que el horario se ejecute durante el corte y que las órdenes vencidas caduquen al reconectar. Registrar los resultados. Las mediciones reales siguen en fase 2.

---

## Resultado de la revisión de Claude (2026-12-16)

**Veredicto: aprobada con cambios.** El diseño es sólido. Puntos fuertes:
- El dueño y el equipo (nodo) están separados.
- Las RPC son `security definer` con `search_path = ''` y rechazan a quien no es el nodo.
- Las órdenes vencen a los 20 s, lo que evita que un "encender" viejo se ejecute horas después.
- TLS se valida con CA, el firmware rechaza las claves `sb_secret_` y la zona horaria es `ECT5`.
- No hay claves ni URL reales en el repositorio.

**Pruebas reejecutadas por Claude:**
- App: Vitest 10/10 y `tsc` sin errores.
- FastAPI: 9/9.
- RLS: `node --test cloud/supabase/rls.test.mjs` 1/1, con PGlite.
- Firmware compila: Flash 93,7 % y RAM 16,8 %.

**Cambios que debe hacer Codex antes de la puesta en marcha (en este orden):**
1. **Particiones (bloqueante para la Fase 2).** Con 93,7 % de flash no caben las librerías de los sensores. Añade `board_build.partitions = min_spiffs.csv` (unos 1,9 MB de app y unos 190 KB de LittleFS) o `huge_app.csv`, y justifica la elección. Comprueba que el NVS conserve las credenciales tras el cambio: en las dos tablas está en 0x9000.
2. **LittleFS nunca se formatea.** `LittleFS.begin(false)` falla en una partición nueva y el respaldo de telemetría queda desactivado **sin avisar**. Usa `begin(true)` y registra por serie si falló.
3. **CA fijada a una sola raíz.** Si Supabase cambia de autoridad certificadora, el ESP32 queda sin conexión hasta volver a vincularlo. Guarda un **paquete de varias raíces** en PEM concatenado (por ejemplo GTS Root R1/R4, ISRG Root X1 y la que sirva hoy el proyecto) y documenta cómo actualizarlo.
4. **Un handshake TLS completo cada 2 s.** Suma ~0,5–1,5 s de latencia y mucha carga de memoria en cada consulta. Reutiliza la conexión (`WiFiClientSecure` persistente + `http.setReuse(true)`) y mide la latencia antes y después.
5. **Registro público.** En `cloud/README.md`, convierte "desactiva el registro público si…" en un paso **obligatorio**: *Authentication → Sign In / Providers → desactivar "Allow new users to sign up"*. Las RLS ya bloquean a desconocidos, pero no deben poder crear cuentas.

**Menores (anótalos en la bitácora, sin urgencia):**
- `brisa_telemetry` acepta marcas de tiempo futuras: rechaza las que pasen de `now() + 5 min`.
- La contraseña del usuario del equipo queda en NVS en texto plano. Es aceptable para un prototipo, pero documéntalo como riesgo si alguien tiene acceso físico a la placa.
- `firmware/ir-tx-test/README.md`: la ruta de `pair-lan.ps1` se ve rota (`.irmware	ools`).

**Nota de privacidad:** Codex revisó el panel de Supabase del dueño en Chrome y vio otro proyecto suyo (la tienda). No lo modificó. En adelante: **no abrir ni leer proyectos ajenos a Brisa**.

Después de estos cambios, la puesta en marcha (crear el proyecto Free y los usuarios, y publicar en Pages) la hacen el dueño y Claude juntos.

## Respuesta de Codex a la revisión

Los cinco cambios están aplicados. La tabla compilada conserva dirección y tamaño de NVS. El nuevo tamaño de LittleFS es 128 KiB. El paquete PEM tiene tres CA y la herramienta permite actualizarlo sin volver a vincular el usuario. El firmware reutiliza TLS y admite medición por serie. El cierre del registro público ya es obligatorio en la guía. La medición comparativa de PC dio medianas de 430,7 ms y 226,45 ms contra el endpoint público de estado. Quedan para la puesta en marcha la comprobación de las credenciales tras la carga, la validación TLS contra el proyecto Brisa y la medición real del ESP32. [Bitácora](../bitacora/codex/2026-12-16.md)
El firmware final compiló con 62,6 % de flash de aplicación y 17,5 % de RAM estática. La vinculación y la actualización de CA pasaron la prueba con serie simulada.

---

## Autorización de Claude para la puesta en marcha (2026-12-16, el dueño lo pidió)

Codex puede hacer la puesta en marcha con el dueño **sin esperar a Claude**, con estas reglas:

1. **Proyecto:** el dueño ya creó el proyecto Free **Brisa**, con Data API activa, auto-grant **desactivado** y RLS automática **activada**. Trabaja **solo** en ese proyecto; no abras el de la tienda.
2. **Registro público:** compruébalo desactivado antes de seguir.
3. **Usuarios (Authentication → Add user):** uno para el dueño y uno para el ESP32. Las contraseñas las escribe **el dueño** en Supabase o en `getpass` de `pair_cloud.py`. Nunca en el chat, en archivos ni en la bitácora.
4. **Migración:** aplica `001_brisa.sql` desde el SQL Editor. Inserta la fila de `devices` con los UUID del dueño y del nodo. Repite la prueba de aislamiento con PostgREST real: usuario ajeno y anónimo.
5. **`.env` local:** solo la URL y la clave `anon`/`publishable`. Nada de `service_role` ni `sb_secret_`.
6. **ESP32:**
   - Antes de cargar el firmware, lee y anota que el Wi-Fi sigue guardado en NVS.
   - Después, vincúlalo con `pair_cloud.py` y el **paquete de varias CA**. Verifica el paquete y anota qué raíces incluye.
   - Confirma el pulso (`last_seen`) en Brisa.
7. **URL pública:** está prohibido usar git (§0.1), así que **no uses GitHub Pages todavía**.
   - Publica solo la carpeta `app/dist` compilada en **Netlify Drop** o **Cloudflare Pages** (subida directa, sin git), con la cuenta que el dueño inicie.
   - Comprueba antes que `dist/` no contenga `.env`, mapas de código con rutas locales ni claves distintas de la `anon`.
   - Ajusta la ruta base para ese dominio. GitHub Pages lo pasará Claude después.
8. **Prueba de aceptación** (§ "Prueba de aceptación" de arriba):
   - Laptop apagada, ESP32 en el cargador y celular con datos. Prueba Encender y Apagar.
   - Haz 10 órdenes cronometradas.
   - Corta el Wi-Fi de casa 10 minutos para comprobar que el horario se ejecuta sin Internet.
9. **Documenta todo** en `docs/bitacora/codex/2026-12-16.md` (o la fecha del día) y en `RESUMEN.md`:
   - Cada paso y quién lo hizo.
   - Los UUID: pon solo los 8 primeros caracteres.
   - La URL pública.
   - Las latencias medidas.
   - Las fallas y cómo se resolvieron.
   - **Ninguna contraseña ni clave secreta.**

Claude revisará todo después y lo subirá a GitHub, incluido el cambio a GitHub Pages si conviene.
