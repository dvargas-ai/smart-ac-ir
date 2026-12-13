# Smart AC · Climatización inteligente sin tocar el aire

![Estado](https://img.shields.io/badge/estado-en%20desarrollo-orange)
![Fase](https://img.shields.io/badge/fase-1%20·%20validaci%C3%B3n%20IR-blue)
![ESP32](https://img.shields.io/badge/hardware-ESP32-black)
![Python](https://img.shields.io/badge/backend-Python%20%2F%20FastAPI-3776AB)
![Licencia](https://img.shields.io/badge/licencia-MIT-green)

> **EN:** An external ESP32 infrared device, local backend, web app and data/ML pipeline that turns an ordinary split air conditioner into a smart, data-driven system, **without opening or modifying the AC**. Work in progress.

Convierto un aire acondicionado split convencional en un sistema inteligente con un **dispositivo externo** que habla con el aire por **infrarrojo**, igual que su control remoto. No hace falta abrir el equipo ni tocar sus 220 V. Encima de eso construyo una app, un backend y un pipeline de **ciencia de datos** para entender y optimizar cómo se enfría la habitación.

---

## 🎯 Objetivo

1. **Controlar el aire desde el celular**: encendido, temperatura, modo, ventilador y horarios, desde la casa o desde fuera.
2. **Medir**: temperatura y humedad de la habitación y del aire que sale, guardadas como serie temporal.
3. **Aprender de los datos**: estimar cuándo está trabajando el compresor, predecir cuánto tarda la habitación en llegar a la temperatura deseada, estimar el consumo y detectar anomalías como un filtro sucio.

## 🏁 Resultado final esperado

- Un dispositivo pequeño en una carcasa impresa en 3D, alimentado por USB, apuntando al aire.
- Una app web instalable en el celular (PWA) con el control y las gráficas.
- Un backend local que guarda el historial y envía notificaciones.
- Modelos e informes reproducibles sobre el comportamiento térmico de la habitación, evaluados con **métricas medidas**, no prometidas.

```mermaid
flowchart LR
    U[📱 App web / PWA] -- HTTPS --> B[Backend FastAPI<br/>+ SQLite]
    B <-- MQTT --> E[ESP32<br/>emisor + receptor IR<br/>sensores de temperatura]
    E -- infrarrojo --> AC[❄️ Aire acondicionado<br/>sin modificar]
    R[🎛️ Control original] -- infrarrojo --> E
    B --> DS[📊 Ciencia de datos / ML<br/>notebooks + modelos]
    B --> N[🔔 Notificaciones]
```

## 📍 Estado actual

**Fase 1: validar la comunicación infrarroja.** Es el mayor riesgo del proyecto: sin infrarrojo no hay proyecto, así que se comprueba antes que todo lo demás.

| Fecha | Avance |
|---|---|
| 2026-12-12 | Planificación y [auditoría técnica independiente](docs/auditoria/AUDITORIA_TECNICA_v1.md) del diseño. Equipo identificado: Longtime CS-12H (fabricado por TCL), 12.000 BTU, **no inverter**. |
| 2026-12-13 | ✅ **Prueba preliminar superada:** un celular con emisor IR y el perfil **TCL** controla el aire (encendido, temperatura, modo). Es muy probable que el protocolo sea TCL112AC. |
| Próximo | Llegan los componentes, armo el circuito en protoboard, leo el control original con un receptor IR y envío comandos desde el ESP32. |

## 🗺️ Hoja de ruta

- [x] **Fase 0: planificación.** Requisitos, auditoría técnica, lista de materiales y [primera decisión de arquitectura](docs/decisiones/0001-alcance-v1-y-stack.md).
- [ ] **Fase 1: validación IR.** Decodificar el control original con `IRrecvDumpV2`, transmitir desde el ESP32 y medir la tasa de éxito (por ejemplo 29/30 envíos, con intervalo de confianza).
- [ ] **Fase 2: firmware del producto.** ESPHome con el protocolo del aire, sensores de temperatura y MQTT.
- [ ] **Fase 3: backend y app.** FastAPI, SQLite y la PWA, con horarios y límites de seguridad ejecutados en el propio ESP32.
- [ ] **Fase 4: datos y ML.** Sensor virtual del compresor, modelo térmico de "caja gris" frente a modelos con boosting, tiempo hasta la temperatura objetivo con análisis de supervivencia, intervalos de predicción con conformal prediction y detección de fallos.
- [ ] **Fase 5: hardware final.** PCB o placa con borneras y carcasa impresa en 3D.

## 🧠 Lo que el proyecto demuestra

| Área | Qué se hace aquí |
|---|---|
| **Ciencia de datos / IA** | Series temporales reales, modelos físicos frente a modelos de ML, validación temporal honesta (sin mezclar el futuro con el pasado), cuantificación de incertidumbre, diseño de experimentos y contratos de datos. |
| **Ingeniería de software** | API REST, MQTT, una PWA en TypeScript, pruebas y decisiones documentadas (ADR). |
| **Sistemas embebidos / IoT** | ESP32, protocolos infrarrojos, sensores y diseño electrónico básico con criterios de seguridad. |
| **Ingeniería en general** | Gestión de riesgos, validación por fases y una bitácora de laboratorio fechada. |

## 🛡️ Principios de seguridad

- **Nunca** se abre ni se modifica el aire acondicionado, ni se trabaja con 220 V.
- Alimentación **solo por USB a 5 V**, sin baterías de litio.
- El ESP32 y el backend **no se exponen a Internet**: el acceso remoto va por VPN (Tailscale).
- Las credenciales nunca se suben al repositorio (ver [`.env.example`](.env.example)).

## 📂 Estructura del repositorio

```text
├── docs/            Contexto, auditoría, decisiones (ADR), arquitectura, seguridad, guías, bitácora
├── hardware/        Lista de materiales, esquemas, PCB (KiCad), pruebas y mediciones
├── firmware/        ir-research (PlatformIO), esphome (firmware del producto), custom
├── backend/         Python: FastAPI + MQTT + SQLite
├── app/             PWA (React + TypeScript + Vite)
├── data-science/    Datos, notebooks, paquete de análisis y ML, modelos, informes
├── infra/           Mosquitto, ntfy, docker-compose
├── enclosure/       Carcasa: CAD, STEP, STL
├── tests/           Pruebas de sistema de extremo a extremo
└── media/           Fotos del equipo y del montaje, videos y diagramas
```

Cada carpeta tiene su propio `README.md` con su contenido y sus reglas.

## 📏 Reglas del repositorio

1. **Secretos fuera de Git**: `.env`, `secrets.yaml` y las credenciales de Wi-Fi y MQTT nunca se suben.
2. **Datos**: los datos crudos de la casa no se publican por privacidad. Los datos **sintéticos** van en `data/synthetic/` y se marcan como tales.
3. **Decisiones**: todo cambio de tecnología o de componente se documenta como ADR en [`docs/decisiones/`](docs/decisiones/).
4. **Resultados medidos, no prometidos**: toda afirmación del README viene con su evidencia (fotos, capturas, métricas).

## 👤 Autor

**Damián Vargas**, estudiante de Ingeniería en Ciencia de Datos e Inteligencia Artificial en la ESPOL (Ecuador).

## 📄 Licencia

El software se publica bajo [MIT](LICENSE). Cuando se publiquen, el hardware irá bajo CERN-OHL-P y los datos bajo CC BY 4.0.
