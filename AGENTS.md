# AGENTS.md: instrucciones para agentes de código (Codex u otros)

> Lee este archivo entero antes de tocar nada. Vale para cualquier agente que trabaje en esta carpeta.
> Escrito el 2026-12-13. Después, otro agente (Claude) y el dueño revisarán **todo** lo que hagas antes de subirlo a GitHub.

---

## 0. Reglas que no se rompen

1. **NADA de git.** No hagas `git commit`, `git push`, `git add`, ramas, `git stash` ni `git reset`, ni toques `.git/`. Todo se queda **en local, sin confirmar**, para revisarlo con `git status` y `git diff`. Hay *hooks* locales que bloquean commit y push; no los quites ni los esquives (`--no-verify` está prohibido).
2. **Documenta absolutamente todo** (ver §5). Si no está anotado, se considera que no se hizo.
3. **No borres ni reescribas** la documentación existente (`docs/auditoria/`, `docs/contexto/`, `docs/decisiones/0001…`, `docs/producto/`, `media/`, `hardware/bom/`). Si algo está mal, anótalo en tu bitácora y propón el cambio; no lo apliques.
4. **Secretos fuera:** nada de contraseñas, tokens ni IPs reales en el código. Usa `.env` (ignorado por git) y actualiza `.env.example`.
5. **Seguridad de red:** el backend escucha en la red local. No abras puertos a Internet ni pongas servicios en la nube.
   - **Excepción aprobada por el dueño (2026-12-16) solo para la T8:** se puede usar **Supabase** (plan gratis) y preparar el despliegue estático de la PWA. El ESP32 se conecta *hacia* la nube y no se abren puertos del router. Las cuentas las crea el dueño y nunca van claves en el código. **No publiques ni despliegues nada** hasta la revisión de Claude.
6. **No inventes hardware.** El ESP32 todavía no existe físicamente. Todo lo que dependa del aire real se hace contra el **simulador** y se marca como `NO PROBADO CON HARDWARE`.
7. **Pregunta antes** de instalar herramientas globales del sistema (Docker, Mosquitto, etc.). Las dependencias del proyecto (pip y npm dentro de la carpeta) sí puedes instalarlas.
8. Idioma: **código e identificadores en inglés**; documentación, comentarios explicativos y textos de la interfaz en **español**.

## 1. Qué es el proyecto

Un dispositivo externo con **ESP32** controla por **infrarrojo** un aire acondicionado split (Longtime CS-12H, fabricado por TCL, 12.000 BTU, **solo frío, no inverter**) sin abrirlo, igual que su control remoto. También mide la temperatura y la humedad del cuarto y la temperatura del aire de salida. Además tiene un **backend local**, una **app web (PWA)** y un componente de **ciencia de datos y ML**, porque es un proyecto de portafolio de un estudiante de Ciencia de Datos e IA.

Lee en este orden:
1. `README.md`: visión, estado y hoja de ruta.
2. `docs/producto/requisitos-app.md`: **todas las funciones de la app** (fuente de verdad funcional).
3. `docs/decisiones/0001-alcance-v1-y-stack.md`: stack decidido.
4. `docs/auditoria/AUDITORIA_TECNICA_v1.md`: diseño técnico completo. Para el software importan sobre todo las secciones de arquitectura, MQTT, datos y ML.
5. `docs/bitacora/`: lo que ya pasó.

### Hechos confirmados
- El aire responde al perfil **TCL** de un celular con infrarrojo. El protocolo candidato es **TCL112AC** (IRremoteESP8266 / ESPHome `tcl112`), todavía **sin confirmar** con el receptor.
- Rango de temperatura del control: **16–31 °C**. Modos: Frío, Seco, Ventilador. Ventilador: Auto, Baja, Media, Alta. Extras: Swing vertical y horizontal, Eco, Turbo, Sueño, I Feel, Display, Mute, Clean y Gentle Wind (todo pendiente de confirmar en la fase 1).
- Potencia nominal 1.082 W y 5,1 A; el compresor cicla encendido y apagado.
- **El infrarrojo va en un solo sentido:** el aire no confirma nada. Por eso el sistema maneja tres estados: **pedido** (lo que pidió el usuario), **enviado** (lo último transmitido o capturado del control físico) y **medido** (sensores y compresor *estimado*).

## 2. Fases del proyecto y dónde estamos

| Fase | Qué | Estado |
|---|---|---|
| 0 | Planificación, auditoría, BOM | ✅ hecha |
| 1 | Validación IR con el hardware (leer el control y transmitir) | ✅ hecha (T7, 2026-12-16) |
| 2 | Firmware ESPHome + sensores + MQTT | pendiente (necesita hardware) |
| 3 | **Backend + app + nube** | ✅ hechas (T1–T5 y T8); se mantienen |
| 4 | Datos y ML (modelo térmico, compresor, tiempo hasta la temperatura objetivo, energía, fallos) | después; ahora solo el simulador y estimaciones sencillas |
| 5 | PCB y carcasa | después |

**Objetivo de tu trabajo:** dejar el software casi terminado con un **dispositivo simulado**, de modo que cuando llegue el ESP32 solo haya que cambiar el simulador por el dispositivo real (misma interfaz y mismos mensajes MQTT).

## 3. Tareas, en orden de prioridad

Haz una a la vez. Al terminar cada una, anótala en la bitácora (§5) y comprueba que funciona.

### T1. Importar el diseño de Figma Make a `app/`
- El dueño eligió un diseño hecho en Figma Make llamado **"Brisa"**. Es un proyecto **Vite + React + TypeScript** con estas pantallas: Control, Estado, Historial, Horarios, Equipo, Ajustes, Primer uso y Guía de estilo. Fuentes: Geist y Geist Mono. Tiene un modelo visual de "pedido / enviado / medido".
- El dueño descargará el código y lo pondrá en `app/design/figma-export/`. **Si esa carpeta no existe o está vacía, detente y pídelo**; no reconstruyas el diseño de memoria.
- **Ya está descargado** (2026-12-13) en `app/design/figma-export/`. Usa React 19, Vite 8, Tailwind CSS v4 y TypeScript. Las pantallas están en `src/screens/`, el estado en `src/store.tsx` y los datos de ejemplo en `src/lib/data.ts`. Esos datos de ejemplo son los que hay que reemplazar en T5.
- Detalles del export que hay que tratar al copiarlo:
  - `FIGMA_MAKE_AGENTS.md.txt` es el AGENTS.md original de Figma Make. Lo renombré porque sus instrucciones ("el servidor ya está corriendo") son solo para Figma: no las sigas.
  - `vite.config.ts` trae unos 10 plugins internos de Figma (`figma*`, `.figma/make/site.json`). En `app/`, déjalo en un `vite.config.ts` limpio con solo `react()`, `tailwindcss()` y el alias `@`. No copies `.figma/`.
  - Usa pnpm (`.mise.toml`, `pnpm-lock.yaml`), que no está instalado. Usa **npm** (borra `pnpm-lock.yaml` en la copia y genera `package-lock.json`), o pregunta antes de instalar pnpm.
  - Cambia el `name` de `package.json` a `brisa-app`.
- Copia el proyecto a `app/` (con `app/src`, `package.json`, etc.) **sin cambiar el aspecto visual**. Conserva `app/README.md` y `app/design/`.
- Comprueba que `npm install` y `npm run dev` funcionan. Anota las versiones.

### T2. Contratos (antes de programar el backend)
Crea en `docs/arquitectura/`:
- `contrato-mqtt.md`: tópicos, *payloads* JSON de ejemplo, QoS, `retain` y *Last Will*. Usa como base la tabla de tópicos de la auditoría (prefijo `climate/<device_id>/…`: `state/desired`, `state/sent`, `telemetry`, `availability`, `event/remote`, `schedules`, etc.).
- `modelo-de-estado.md`: pedido / enviado / medido y cómo se reconcilian (cuándo una orden pasa a "efecto detectado", por ejemplo si la salida de aire baja X °C en N minutos).
- `api.md` (y el OpenAPI que genera FastAPI): endpoints REST y canal en vivo (WebSocket o SSE).
- `esquema-datos.md`: tablas SQLite.
Escribe un ADR nuevo en `docs/decisiones/` por cada decisión importante que tomes (`0002-…md`, `0003-…md`).

### T3. Simulador del aire y del cuarto (`data-science/src/climate_ds/simulation/`)
- Modelo térmico **RC de primer orden**: temperatura del cuarto, temperatura exterior variable durante el día, aire que enfría a potencia fija con **ciclos del compresor con histéresis** (no inverter) y temperatura de salida de aire. Humedad simple.
- Que responda a los comandos (encendido, temperatura objetivo, modo, ventilador) y pueda simular el **uso del control físico**.
- Parámetros en un archivo de configuración. Semilla fija para que sea reproducible.
- Genera también una semana de datos sintéticos en `data-science/data/synthetic/`, **etiquetados como sintéticos**.
- Pruebas con pytest (por ejemplo: con el aire encendido la temperatura baja; el compresor cicla).

### T4. Backend (`backend/`)
- Python 3.12+ (hay 3.13 instalado), **FastAPI**, Pydantic, SQLite en modo **WAL**, y pytest.
- Una capa **`DeviceAdapter`** con dos implementaciones:
  - `SimulatedDevice`: en el mismo proceso, usa el simulador de T3. **Es la de por defecto**: no hay Docker ni Mosquitto instalados.
  - `MqttDevice`: habla con el ESP32 real según `contrato-mqtt.md`. Escríbela y pruébala con *mocks*; márcala `NO PROBADO CON HARDWARE`.
- Funciones mínimas, según `docs/producto/requisitos-app.md`:
  - Enviar comandos y guardar pedido / enviado / medido.
  - Telemetría en vivo y guardado periódico de la telemetría.
  - Historial agregado (día, semana, mes).
  - CRUD de horarios y límites de seguridad. Los horarios **se ejecutan en el dispositivo**; el backend solo los guarda y sincroniza. En el simulador, ejecútalos en el `SimulatedDevice`.
  - Estado del dispositivo.
  - Exportar CSV.
  - Respuesta a "¿cómo dormiste?".
- **Estimaciones sencillas y honestas**, siempre con rango:
  - Compresor estimado por umbral sobre la salida de aire.
  - Energía = ciclo de trabajo × 1.082 W, con ±15 %.
  - Tiempo para llegar a la temperatura objetivo con una regla simple o con el RC.
  - Déjalas detrás de una interfaz para cambiarlas después por los modelos de ML. **No** uses redes neuronales ni modelos complejos ahora.
- Configuración con `.env` (actualiza `.env.example`). Arranque con un solo comando documentado.
- Pruebas con pytest de los endpoints principales.

### T5. Conectar la app al backend
- Sustituye los datos de ejemplo del diseño por llamadas a la API y el canal en vivo, **sin cambiar el diseño**.
- Estados reales: cargando, sin conexión con el dispositivo, orden sin confirmar, sin datos todavía.
- PWA instalable (manifest, service worker básico).
- Pruebas básicas (Vitest) de la lógica, no de los píxeles.

### T6. Borrador del firmware (opcional, solo si sobra tiempo)
- `firmware/esphome/brisa.yaml` con `climate: tcl112`, `remote_transmitter` en GPIO23, `remote_receiver` en GPIO27, DS18B20 en GPIO4 y MQTT según el contrato. Usa **`secrets.yaml`** (no lo crees con datos reales).
- Encabezado obligatorio: `# BORRADOR – NO PROBADO CON HARDWARE`.

### T7. Fase 1 con hardware real: guiar al dueño (HECHA, 2026-12-16)
- El hardware **ya llegó** y el ESP32 funciona (COM9). Desde ahora la regla §0.6 se relaja **solo** para la Fase 1: puedes cargar firmware en el ESP32 del dueño y leer su puerto serie.
- Lee y sigue **`docs/guias/HANDOFF-CODEX-FASE1.md`**: simulación visual de la protoboard, seguridad, pruebas con multímetro, fases F1.1–F1.4 y código comentado.
- El dueño no sabe electrónica: una acción por mensaje y revisa una foto antes de cada vez que haya que enchufar el USB.

### T9. Fase 2: sensores (SIGUIENTE, cuando lleguen las piezas)
- Lee y sigue **`docs/guias/HANDOFF-FASE2.md`**. La regla §0.6 se relaja igual que en la T7: puedes cargar firmware en el ESP32 del dueño y leer su puerto serie.

### T8. Brisa sin la laptop y desde cualquier lugar (HECHA, 2026-12-17)
- Hoy, si se cierra la laptop, se cae todo. El dueño quiere controlar el aire **desde cualquier lugar** sin la PC encendida, como un producto comercial.
- Lee y sigue **`docs/guias/HANDOFF-CODEX-T8-NUBE.md`**: Supabase, el ESP32 saliendo a Internet, la PWA estática con inicio de sesión, horarios locales en el ESP32 y ADR 0007.
- La T7 (Fase 1) está terminada. La Fase 2 (sensores) espera la compra.

### No hacer ahora
- No conectes ni programes hardware real fuera de la T7 y la T8. No elijas otro stack sin un ADR. No subas nada a GitHub. No despliegues en la nube (la T8 solo prepara; publica Claude tras revisar). No entrenes modelos de ML con datos sintéticos presentándolos como resultados reales.

## 4. Entorno

- Windows 11 y PowerShell. Python 3.13, Node 24, npm 11. **No hay** Docker, `uv` ni Mosquitto.
- Python: un entorno virtual por carpeta (`backend/.venv`, `data-science/.venv`), ya ignorados por git. Fija las versiones en `requirements.txt` o `pyproject.toml`.
- Estructura de carpetas: la que describe `README.md`. No crees carpetas raíz nuevas sin anotarlo.

## 5. Cómo documentar (obligatorio)

1. **Bitácora por sesión:** `docs/bitacora/codex/AAAA-MM-DD.md`, una por día y añadiendo al final si ya existe. Cada entrada lleva:
   - Hora aproximada y tarea (T1…T6).
   - **Qué se hizo** y **por qué**.
   - **Archivos creados, modificados o borrados** (lista completa).
   - Comandos para ejecutar o probar, y su resultado (las pruebas que pasan y las que fallan, con el error).
   - Decisiones tomadas y alternativas descartadas.
   - Problemas, dudas, cosas **sin terminar** o **no verificadas**.
2. **Resumen vivo:** `docs/bitacora/codex/RESUMEN.md`. Siempre actualizado, con:
   - Estado de cada tarea T1–T6 (hecha / parcial / no empezada).
   - Cómo arrancar todo desde cero (paso a paso).
   - Lista de **todos** los archivos tocados.
   - Puntos que el revisor debe mirar con cuidado.
   - Preguntas para el dueño.
3. **ADR** en `docs/decisiones/` para las decisiones de arquitectura.
4. Cada carpeta que trabajes (`backend/`, `app/`, `data-science/…`) actualiza su `README.md` con cómo se usa.
5. Sé honesto: si algo no lo probaste, escribe "no probado". Si una prueba falla, deja el error.

## 6. Criterio de "terminado"

- `backend`: se arranca con un comando y las pruebas pasan. La API está documentada y funciona con `SimulatedDevice`.
- `app`: `npm run dev` muestra el diseño "Brisa" con datos reales del backend simulado, y los controles cambian el estado del aire simulado.
- Todo está anotado en `docs/bitacora/codex/` y el `RESUMEN.md` está al día.
- **Nada confirmado en git.**
