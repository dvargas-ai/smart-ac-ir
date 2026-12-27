# Brisa · Aire acondicionado inteligente sin abrir el aire

![Fase](https://img.shields.io/badge/fase-1%20✅%20·%20nube%20✅%20·%202%20sensores%20✅-blue)
![ESP32](https://img.shields.io/badge/hardware-ESP32-black)
![App](https://img.shields.io/badge/app-React%20%2B%20TypeScript%20PWA-61DAFB)
![Nube](https://img.shields.io/badge/nube-Supabase%20%2B%20Cloudflare%20Pages-3ECF8E)
![Backend](https://img.shields.io/badge/backend-Python%20%2F%20FastAPI-3776AB)
![Licencia](https://img.shields.io/badge/licencia-MIT-green)

> **EN:** An ESP32 infrared device that turns an ordinary split air conditioner into a smart one, **without opening or modifying the AC**. It is controlled from a phone app anywhere in the world, keeps schedules even without internet, and is the base for a data-science / ML pipeline on room thermal behaviour. Built by a data-science student with zero prior electronics experience, documented step by step.

Convertí un aire acondicionado split común (Longtime CS-12H, fabricado por TCL, 12.000 BTU, no inverter) en un aire inteligente. Lo hice con un **dispositivo externo** que le habla por **infrarrojo**, igual que su control remoto. No abrí el equipo ni toqué sus 220 V. Hoy lo controlo desde el celular **desde cualquier lugar**, con la laptop apagada.

![La app Brisa: control, estado, escenas, rutinas e historial](media/capturas/app-resumen.jpg)
<sub>Capturas de la app en el modo de demostración (`/?preview=1`), con datos de ejemplo. La app real se conecta al ESP32 a través de la nube.</sub>

---

## Lo que ya funciona

| | Resultado | Evidencia |
|---|---|---|
| **Leer el control original** | Se decodificó el protocolo **TCL112AC** (tramas de 14 bytes) con un receptor VS1838B. | [capturas](firmware/ir-research/captures/RESUMEN.md) |
| **Hablarle al aire desde el ESP32** | La trama emitida, recibida en lazo por el propio receptor, coincide byte a byte. El aire obedece desde la app: encendido, apagado, temperatura y Eco (las demás funciones se están probando). | [ir-tx-test](firmware/ir-tx-test/README.md) |
| **Control desde cualquier lugar** | PWA estática en Cloudflare Pages, con Supabase (Auth, Postgres con RLS y Realtime). El ESP32 solo hace conexiones **salientes** por HTTPS: no se abre ningún puerto del router. Funciona con la laptop cerrada. | [ADR 0008](docs/decisiones/0008-brisa-supabase.md) · [nube](cloud/README.md) |
| **Rutinas sin internet** | Los horarios y los límites de seguridad se guardan y ejecutan **en el ESP32**. | [modelo de estado](docs/arquitectura/modelo-de-estado.md) |
| **Medir si el aire enfría** | Una sonda DS18B20 en la salida del aire manda su lectura a la nube cada minuto. Primera prueba real: al encenderlo desde la app, la salida bajó de **27,4 °C a 9,0 °C** en unos 5 minutos. | [bitácora](docs/bitacora/2026-12-24.md) |
| **Pruebas** | App 34/34 (Vitest) · backend 9/9 · simulador 15/15 (pytest) · base en la nube 3/3 (incluye el aislamiento entre cuentas, RLS) · los 3 firmwares compilan. | ver *Cómo probarlo* |

## El prototipo

<table>
  <tr>
    <th width="50%">Fase 1: funcionando en casa</th>
    <th width="50%">Detalle del emisor IR</th>
  </tr>
  <tr>
    <td><img src="docs/guias/fotos/prototipo-fase1-2026-12-18.jpg" width="500" alt="Prototipo de la fase 1 encendido: ESP32 y circuito infrarrojo en la protoboard"></td>
    <td><img src="docs/guias/fotos/t7-emisor-rearmado-1000117936-2026-12-16.jpg" width="500" alt="LED infrarrojo, transistor 2N2222A y resistencias en la protoboard"></td>
  </tr>
  <tr>
    <td>ESP32 + protoboard, alimentado por un cargador USB de 5 V.</td>
    <td>LED IR de 940 nm controlado por un transistor 2N2222A (470 Ω en la base, 47 Ω en el LED).</td>
  </tr>
  <tr>
    <th width="50%">Fase 2: el circuito completo</th>
    <th width="50%">Fase 2: la sonda en la salida del aire</th>
  </tr>
  <tr>
    <td><img src="docs/guias/fotos/prototipo-fase2-2026-12-26.jpg" width="500" alt="ESP32 y protoboard con el emisor y el receptor infrarrojos, el sensor SHT31 y la bornera de la sonda"></td>
    <td><img src="docs/guias/fotos/sonda-en-la-salida-2026-12-26.jpg" width="500" alt="Sonda metálica DS18B20 sujeta en la salida del aire acondicionado"></td>
  </tr>
  <tr>
    <td>ESP32 a la derecha. En la protoboard: emisor y receptor IR arriba, la sonda en la bornera verde y el SHT31 (morado), que mide temperatura y humedad del cuarto.</td>
    <td>DS18B20 sujeta por fuera, con la punta en el aire que sale. No se abrió el equipo.</td>
  </tr>
</table>

**¿Cómo funciona cada conexión?** → [El circuito explicado desde cero](docs/electronica/circuito-actual.md) · **PCB en diseño** → [v0.5 de una sola cara](hardware/pcb/una-cara/README.md) · **Carcasa en diseño** → [v0.7 para impresión 3D](hardware/carcasa/README.md)

<img src="hardware/carcasa/vista-frente.png" width="500" alt="Modelo 3D de la carcasa en gris grafito, con el nombre brisa en el frente">

<sub>Modelo 3D de la carcasa. Ni la placa ni la carcasa se han fabricado todavía.</sub>

Esquema y montaje: [esquema eléctrico](docs/guias/protoboard/brisa-esquema.svg) · [montaje en protoboard](docs/guias/protoboard/brisa-montaje.svg) · [guía interactiva paso a paso](docs/guias/protoboard/index.html) · [más de 50 fotos del proceso](docs/guias/fotos/).

## Cómo funciona

```mermaid
flowchart LR
    U[App Brisa<br/>PWA en Cloudflare Pages] -- "HTTPS + Realtime<br/>(inicio de sesión)" --> S[(Supabase<br/>Auth · Postgres · RLS)]
    E[ESP32<br/>emisor + receptor IR] -- "HTTPS saliente<br/>sondeo cada 2 s" --> S
    E -- infrarrojo TCL112AC --> AC[Aire acondicionado<br/>sin modificar]
    R[Control original] -- infrarrojo --> E
    E -. "horarios y límites<br/>se ejecutan aquí" .-> E
```

**Tres estados, porque el infrarrojo va en un solo sentido** (el aire nunca confirma nada):
- **Pedido:** lo que elegiste en la app.
- **Enviado:** lo último que transmitió el ESP32, o lo que capturó del control físico.
- **Medido:** lo que dicen los sensores. Ya se miden la temperatura de salida del aire, y la temperatura y la humedad del cuarto.

Más detalle en el [modelo de estado](docs/arquitectura/modelo-de-estado.md).

También existe un **modo local** (FastAPI + SQLite, con un ESP32 real o simulado) para desarrollar sin internet. Ver [backend](backend/README.md).

## Hoja de ruta

- [x] **Fase 0: planificación.** Requisitos, [auditoría técnica](docs/auditoria/AUDITORIA_TECNICA_v1.md), lista de materiales y [ADR 0001](docs/decisiones/0001-alcance-v1-y-stack.md).
- [x] **Fase 1: validación IR con hardware real.** Lectura del control, emisión desde el ESP32 y el aire obedeciendo.
- [x] **App, backend y simulador.** PWA "Brisa", FastAPI y un simulador térmico RC con una semana de [datos sintéticos](data-science/data/synthetic/README.md).
- [x] **Control desde cualquier lugar.** Supabase + Cloudflare Pages, sin depender de la laptop.
- [x] **Fase 2: sensores.** Temperatura del aire de salida (sonda DS18B20) y temperatura y humedad del cuarto (SHT31), guardadas en la nube cada minuto. Ver la [lista de compra](hardware/bom/compra_fase2_sensores.md).
- [ ] **Fase 3: datos y ML (juntando datos reales).** Antes de entrenar, comparar los sensores con un termómetro. Después: sensor virtual del compresor, modelo térmico de caja gris frente a boosting, tiempo hasta la temperatura objetivo, energía con intervalos y detección de fallos. Todo evaluado con datos **reales**.
- [ ] **Fase 4: hardware final.** PCB diseñada en KiCad y soldada a mano, más carcasa impresa en 3D. Los dos diseños están en curso; falta fabricarlos.

## Qué incluye el proyecto

| Área | Qué se hace aquí |
|---|---|
| **Ciencia de datos / IA** | Simulador físico reproducible (RC de primer orden con histéresis del compresor), datos sintéticos etiquetados como tales, estimaciones siempre con rango y un diseño listo para validación temporal honesta. |
| **Software** | PWA en React 19 + TypeScript, FastAPI, Postgres con RLS y funciones `security definer`, Realtime, pruebas automatizadas y decisiones documentadas en [ADR](docs/decisiones/). |
| **Embebidos / IoT** | ESP32 con PlatformIO, ingeniería inversa de un protocolo IR, TLS con varias CA raíz, NVS, LittleFS y ejecución local de horarios. |
| **Método** | Riesgos validados primero, y una [bitácora de laboratorio](docs/bitacora/) fechada de cada sesión, con sus errores incluidos. |

## Seguridad

- **Nunca** se abre ni se modifica el aire, ni se trabaja con 220 V. Todo va por USB a 5 V.
- Ningún puerto abierto en el router: el ESP32 solo inicia conexiones salientes.
- El registro público está deshabilitado. RLS separa al dueño, al dispositivo y a terceros, y hay una prueba automatizada de eso.
- No hay secretos en el repositorio: se usan `.env` y `secrets.yaml` (ver [`.env.example`](.env.example)).
- Límites de seguridad opcionales en el propio equipo: temperatura mínima y apagado automático.

## Cómo probarlo

```powershell
# App (modo demostración, sin hardware): http://localhost:5173/?preview=1
cd app; npm install; npm run dev

# Pruebas
cd app; npm test -- --run
cd backend; .\.venv\Scripts\python.exe -m pytest -q
cd data-science; .\.venv\Scripts\python.exe -m pytest -q
cd cloud; node --test supabase/rls.test.mjs supabase/long-poll.test.mjs supabase/state-history.test.mjs
```

Para instalar cada parte: [app](app/README.md) · [backend](backend/README.md) · [nube](cloud/README.md) · [firmware](firmware/README.md) · [ciencia de datos](data-science/README.md).

## Estructura

```text
├── app/            PWA "Brisa" (React + TypeScript + Vite + Tailwind)
├── backend/        FastAPI + SQLite, modo local y simulador
├── cloud/          Migraciones de Supabase y pruebas de permisos (RLS)
├── firmware/       ir-research (lectura del control), ir-tx-test (firmware actual), esphome (borrador)
├── data-science/   Simulador térmico, datos sintéticos y, más adelante, modelos
├── hardware/       PCB, carcasa, listas de materiales y compras
├── docs/           Auditoría, requisitos, arquitectura, ADR, guías con fotos y bitácoras
└── media/          Fotos del equipo y capturas de la app
```

## Cómo se hizo

Soy estudiante de Ciencia de Datos e IA y empecé este proyecto **sin saber nada de electrónica**. Lo construí con dos asistentes de IA:
- **Codex** programó y me guió en el montaje, siguiendo [`AGENTS.md`](AGENTS.md).
- **Claude** revisó cada entrega antes de subirla.

Cada sesión, con sus errores, mediciones con el multímetro y correcciones, está en [`docs/bitacora/`](docs/bitacora/).

## Autor

**Damián Vargas**, estudiante de Ingeniería en Ciencia de Datos e Inteligencia Artificial en la ESPOL (Ecuador).

## Licencia

El software se publica bajo [MIT](LICENSE). Cuando se publiquen, el hardware irá bajo CERN-OHL-P y los datos bajo CC BY 4.0.
