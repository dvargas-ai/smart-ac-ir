# Entrega a Codex · T8: Brisa sin la laptop y desde cualquier lugar

> Escrito por Claude el 2026-12-16 a pedido del dueño. Léelo entero junto con `AGENTS.md`. **Nada de git** (regla §0.1).
> El dueño **aprobó** salir a la nube para esta tarea: ver la excepción de §0.5 en `AGENTS.md`.

---

## 1. El problema

Hoy todo depende de la laptop. Si el dueño la cierra, se cae la app y ya no puede controlar el aire.

- **Por qué pasa:** el backend FastAPI y la PWA corren en la laptop, y el ESP32 recibe las órdenes por la LAN desde ese backend. Con la tapa cerrada, Windows suspende la laptop: sin servidor no hay app ni órdenes.
- **Lo que pidió el dueño:** *"controlarlo desde donde sea, así esté en Narnia"*, como un producto comercial, **sin depender de la laptop encendida**.

## 2. Objetivo y criterio de "terminado"

Con la laptop **apagada**, el ESP32 enchufado a su cargador y el celular **con datos móviles** (no el Wi-Fi de casa):

1. El dueño abre Brisa desde una URL pública HTTPS (instalable como PWA) e **inicia sesión**.
2. Ve el estado: enviado, conexión del ESP32 y, cuando haya sensores, lo medido.
3. Pulsa Encender, Apagar, temperatura, modo, ventilador o un extra, y **el aire obedece en ≤ 3 s**.
4. Los horarios y límites siguen funcionando **aunque se caiga Internet** (se ejecutan en el ESP32).
5. La telemetría se guarda en la nube para el historial y para el ML. Si no hay Internet, se guarda en el ESP32 y se sube después.
6. Nadie más que el dueño puede ver ni controlar su aire.

## 3. Ruta elegida: Supabase + PWA estática + ESP32 que sale a Internet

```
 [Celular, desde cualquier lugar]            [Nube, plan gratis]                 [Casa]
  Brisa PWA (GitHub Pages)  ⇄ HTTPS/WSS ⇄  Supabase                  ⇄ HTTPS ⇄  ESP32 (cargador)
  inicio de sesión (Auth)                    · Auth (dueño y equipo)               · lee órdenes pendientes
  Realtime: estado en vivo                   · Postgres (órdenes, estado,          · aplica IR (TCL112AC)
                                               telemetría, horarios, límites)      · sube estado y telemetría
                                             · RLS: solo el dueño y su equipo      · horarios y límites locales
```

Por qué esta ruta (escríbelo como **ADR 0007**, con las alternativas):
- **No necesita PC ni servidor encendido.** El ESP32 abre la conexión hacia la nube, así que no hay que abrir puertos del router ni exponer la casa.
- **Postgres** guarda el historial para la ciencia de datos: SQL, exportar CSV y pandas. Es lo que más luce en el portafolio.
- **Auth y RLS** ya vienen incluidos: el inicio de sesión y la regla de que solo el dueño ve sus datos no hay que programarlos desde cero.
- Plan gratis suficiente. Un proyecto gratuito se pausa tras 7 días **sin peticiones**, y el ESP32 hace peticiones todo el tiempo. **Confirma esto en la documentación actual de Supabase** y anota la fuente.
- **Alternativas descartadas** (explícalas en el ADR):
  - *Tailscale + backend en la laptop*: sigue dependiendo de la PC.
  - *Bróker MQTT en la nube (HiveMQ/EMQX) + PWA por MQTT-WSS*: no tiene dónde guardar el historial si nadie se suscribe, y las credenciales del bróker quedarían en el navegador.
  - *Firebase*: sirve, pero sin SQL. Menos útil para la parte de datos.
  - *Backend FastAPI en un hosting gratis*: los planes gratis se duermen y se pierden datos.

Si al investigar encuentras un bloqueo real (precio, límites, librerías del ESP32), **detente, anótalo y propón una alternativa** antes de cambiar de ruta.

## 4. Diseño

### 4.1 Datos (Postgres en Supabase)
Adapta `docs/arquitectura/esquema-datos.md` y el contrato de estados (pedido / enviado / medido). Tablas mínimas:
- `devices`: id, dueño (`auth.uid`), nombre, versión de firmware, `last_seen`.
- `commands`: id, device_id, payload JSON (el estado pedido), `created_at`, `status` (`pending`, `sent`, `failed`), `sent_at` y error.
- `device_state`: una fila por equipo con el último estado **enviado**, su origen (`app`, `remote` o `schedule`) y la hora.
- `telemetry`: device_id, ts y las columnas de sensores, que por ahora pueden quedar vacías. Agrega un índice por (device_id, ts).
- `schedules` y `limits`: los guarda la app y el ESP32 los copia y los ejecuta localmente.
- **RLS en todas las tablas:**
  - El dueño ve y escribe solo lo de sus equipos.
  - El usuario del equipo solo puede leer `commands`, `schedules` y `limits` de su equipo, actualizar el estado de sus `commands` y escribir `device_state` y `telemetry`.
- Guarda las migraciones en `cloud/supabase/migrations/*.sql`. Es una carpeta raíz nueva: **anótala en el README**.

### 4.2 ESP32 (`firmware/ir-tx-test` → evolucionar o crear `firmware/brisa-cloud/`)
- Un **usuario de Supabase propio para el equipo** (email y contraseña de equipo). Se guarda en las preferencias (NVS) con una herramienta de vinculación parecida a `pair_lan`. **Nunca en el código ni en git.**
- **Nunca** pongas la `service_role` key en el ESP32 ni en la PWA. La clave `anon` sí puede ir en la PWA, porque es pública por diseño y la protegen las RLS.
- Conexión: HTTPS con TLS a PostgREST. Al arrancar, inicia sesión y obtiene el JWT. Lo **renueva** antes de que venza.
- **Órdenes:** consulta las órdenes pendientes cada **2 s**. Si el plan gratis no lo permite, usa el menor intervalo que sí se pueda y anótalo. Para cada una: valida los límites, transmite por IR, la marca como `sent` y actualiza `device_state`.
- Si encuentras una librería estable, Supabase Realtime en el ESP32 es una mejora opcional. **Primero que funcione con consultas periódicas.**
- **Control físico:** lo que capture el receptor se sube a `device_state` con origen `remote`.
- **Funcionar sin Internet:**
  - Los horarios y límites se guardan en NVS y se ejecutan con la hora de NTP.
  - La telemetría se guarda en LittleFS y se sube después.
  - Si se cae el Wi-Fi, reconecta con espera creciente.
- Pulso de vida: `last_seen` cada 30–60 s. La app muestra "sin conexión con el equipo" si pasan más de 2 minutos.
- Comentarios en español para principiantes y marca `NO PROBADO CON HARDWARE` lo que no se pruebe con el aire real.

### 4.3 PWA (`app/`)
- Crea un adaptador nuevo en la capa de datos (`app/src/lib/`) que hable con Supabase: auth, lectura y escritura y Realtime para el estado. **Mantén el adaptador actual** (backend local) para el desarrollo con el simulador, elegible por variable de entorno (`VITE_DATA_SOURCE=supabase|local`).
- Pantalla de inicio de sesión con el estilo Brisa, **sin cambiar el diseño** del resto: enlace mágico por email, o email y contraseña.
- Estados honestos: "orden enviada al equipo", "el equipo la transmitió" y "equipo sin conexión desde hh:mm".
- Despliegue como sitio estático: **prepara** la configuración para GitHub Pages (ruta base del repo `smart-ac-ir`). **No publiques nada**: el despliegue lo hace Claude con el dueño después de la revisión.
- Vitest para el adaptador nuevo, con mocks de Supabase.

### 4.4 El backend FastAPI no se borra
- Sigue sirviendo para el **simulador**, las pruebas y el **ML** (leyendo de Supabase o de un CSV exportado).
- Documenta en `backend/README.md` su papel nuevo: en producción ya no está en el camino de control.
- Mueve las estimaciones (compresor, energía y tiempo hasta la temperatura objetivo) donde tengan sentido: vistas SQL o cálculo en la PWA. **Primero que funcione el control**; las estimaciones después.

## 5. Lo que debe hacer el dueño (no lo hagas tú)

**No crees cuentas a su nombre.** Pídele, paso a paso y con capturas:
1. Crear una cuenta gratis en Supabase y un proyecto. Pedirle solo la **URL del proyecto** y la **clave anon**, que deben ir a `.env` y no al chat si se puede.
2. Crear el usuario del dueño y el usuario del equipo, o hacerlo con la herramienta de vinculación.
3. Activar GitHub Pages: esto **después** de la revisión de Claude.

Ninguna clave va en el código. Actualiza `.env.example` solo con los nombres de las variables.

## 6. Arreglo inmediato mientras tanto (opcional, 10 min)

- Documenta en `app/README.md` que, **en modo local**, la laptop no debe suspenderse. Explica cómo: *Panel de control → Opciones de energía → Elegir el comportamiento del cierre de la tapa → "No hacer nada"*. Esto lo hace el dueño si quiere.
- Es un parche: la solución es la T8.
- Verifica y anota si **hoy** el ESP32 ya ejecuta los horarios sin backend. Si no lo hace, es parte de la T8.

## 7. Orden sugerido
1. ADR 0007 y el diseño de tablas y RLS, revisados con el dueño en lenguaje simple.
2. Migraciones SQL y pruebas de RLS: que un usuario ajeno no pueda leer ni escribir.
3. Firmware: inicio de sesión, consulta periódica de órdenes, IR y `device_state`. Prueba con el aire real.
4. PWA: inicio de sesión y control. Prueba con **datos móviles y la laptop apagada**: ese es el criterio de §2.
5. Telemetría, horarios y límites locales, y el respaldo sin Internet.
6. Documentación: README de cada carpeta, bitácora y `RESUMEN.md`.

## 8. Para la revisión de Claude (anota en la bitácora)

- Qué cuentas se crearon y quién las creó. **No anotes ninguna clave.**
- Las pruebas de RLS y sus resultados.
- Latencia medida desde que se pulsa hasta que el aire pita: 10 intentos, con datos móviles.
- Qué pasa si se corta el Wi-Fi de casa 10 minutos y después vuelve.
- Arreglo pendiente detectado por Claude: en `firmware/ir-tx-test/README.md`, la ruta de `pair-lan.ps1` aparece rota (`.irmware	ools…`) por barras invertidas mal escapadas. Corrígela.
