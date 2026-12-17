# El circuito de Brisa explicado desde cero

> Escrito por Claude el 2026-12-17 para aprender electrónica con el propio proyecto.
> Describe el montaje que **funciona hoy** en la protoboard (Fase 1).
> Dibujos: [esquema eléctrico](../guias/protoboard/brisa-esquema.svg) · [montaje en protoboard](../guias/protoboard/brisa-montaje.svg) · [guía interactiva paso a paso](../guias/protoboard/index.html).

## 1. La idea en una frase

El ESP32 es un pequeño computador. Para hablarle al aire, **parpadea un LED infrarrojo** muy rápido con el mismo "código Morse" que usa el control remoto. Para aprender ese código, **escucha** el control con un receptor infrarrojo.

```text
      ESCUCHAR (receptor)                        HABLAR (emisor)
Control ──IR──► VS1838B ──► GPIO27    GPIO23 ──► transistor ──► LED IR ──IR──► Aire
                   ▲   alimentado con 3,3 V               ▲   alimentado con 5 V (VIN)
```

## 2. Conceptos que necesitas (solo 6)

| Concepto | En palabras simples |
|---|---|
| **Voltaje (V)** | La "presión" de la electricidad. El USB da 5 V; el ESP32 trabaja con 3,3 V. |
| **Corriente (mA)** | Cuánta electricidad pasa. Un pin del ESP32 aguanta unos 12 mA con seguridad; el LED IR quiere bastante más. |
| **Resistencia (Ω)** | Un "estrechamiento" que limita la corriente. **Ley de Ohm:** I = V / R. |
| **GND (tierra)** | El punto de referencia, el "0 V". **Todas las tierras deben estar unidas**: si no, los voltajes no significan nada. |
| **GPIO** | Un pin del ESP32 que el programa puede poner en 3,3 V (alto) o 0 V (bajo), o usar para leer. |
| **Protoboard** | Cada columna de 5 agujeros (A–E o F–J) está conectada por dentro. Los rieles largos (+ y −) recorren el borde. El canal del centro **separa** A–E de F–J. |

## 3. Tabla completa de conexiones

### 3.1 Alimentación (dos rieles separados a propósito)

| Desde | Hacia | Para qué |
|---|---|---|
| ESP32 **3V3** | Riel + del receptor (arriba) | El receptor VS1838B funciona con 3,3 V, y así su salida nunca supera los 3,3 V que soporta el ESP32. |
| ESP32 **GND** | Riel − del receptor | Tierra del receptor. |
| ESP32 **VIN** (≈5 V del USB) | Riel + del emisor (abajo) | El LED se alimenta del USB **directo**, no del regulador de 3,3 V del ESP32, que es pequeño. |
| ESP32 **GND** | Riel − del emisor | Tierra del emisor. Es la misma tierra que la del receptor (ambas salen del ESP32). |

### 3.2 Receptor infrarrojo (escuchar el control)

| Pieza | Conexión | Por qué |
|---|---|---|
| **VS1838B** pata VCC (A10) | Riel + de 3,3 V | Alimentación. |
| VS1838B pata GND (A9) | Riel − | Tierra. |
| VS1838B pata OUT (A8) | **GPIO27** (cable negro desde C8) | Entrega los pulsos ya "limpios". En reposo marca ≈3,3 V (lo medimos: 3,16 V) y baja a 0 V cuando llega luz IR modulada a 38 kHz. |
| Capacitor **100 nF** ("104") en D9–D10 | Entre VCC y GND, **pegado** al receptor | Es un **desacople**: una pequeña reserva de energía que filtra el ruido de la alimentación. Sin él, el receptor puede leer basura. Va lo más cerca posible del componente. |

> El VS1838B hace casi todo solo: tiene dentro un filtro que solo deja pasar luz parpadeando a 38 kHz. Por eso no lo confunden ni el sol ni los focos.

### 3.3 Emisor infrarrojo (hablarle al aire)

El problema: el LED IR necesita ~70 mA y el pin del ESP32 da como mucho ~12 mA. La solución es un **transistor** usado como **interruptor**: el pin del ESP32 solo da la "orden" con poca corriente, y el transistor deja pasar la corriente grande desde los 5 V.

| Pieza | Conexión | Por qué |
|---|---|---|
| **GPIO23** | Resistencia de **470 Ω** (I54–I46) → **base** del transistor (H46) | La resistencia de base limita la corriente que sale del pin: (3,3 − 0,7) / 470 ≈ **5,5 mA**. Es poca para el ESP32 y suficiente para "abrir" el transistor del todo. |
| Resistencia de **10 kΩ** (G46–G40 → F40 → GND) | Entre la base y tierra | Es un **pull-down**: mientras el ESP32 arranca, el pin queda "flotando" y podría encender el LED al azar. Esta resistencia mantiene la base en 0 V hasta que el programa toma el control. |
| Transistor **2N2222A** (NPN), con la cara plana hacia el LED | E = H47 · B = H46 · C = H45 | Funciona así: entra corriente a la **base** → se conectan **colector** y **emisor**. Es un interruptor del "lado bajo" (*low-side*): corta la tierra del LED. |
| **Emisor** (H47) | F47 → riel − (GND) | Por aquí sale la corriente del LED hacia tierra. *(Esta conexión fue una de las dos fallas que encontró Codex: antes iba de F46, la base, a GND.)* |
| Riel + 5 V | J56 → resistencia de **47 Ω** (H56–I51) → **ánodo** del LED (J51, pata larga) | La resistencia limita la corriente del LED: (5 − 1,5 − 0,2) / 47 ≈ **70 mA** mientras está encendido. Como el LED parpadea (38 kHz, y solo durante los "1"), la corriente promedio es mucho menor y no se quema. *(Antes era de 100 Ω ≈ 33 mA, con menos alcance. El puente J56 era la otra falla: no hacía contacto.)* |
| **Cátodo** del LED (J49, pata corta) | Puente morado I49 → I45 = **colector** | Cuando el transistor conduce, la corriente recorre 5 V → 47 Ω → LED → transistor → GND, y el LED emite. |
| Capacitor **100 µF** electrolítico | Entre el riel + y el riel − del emisor, **franja hacia el −** | Una "reserva" que entrega los picos de corriente del LED sin que baje el voltaje del USB. **Tiene polaridad**: al revés se daña (puede inflarse). La franja marca la pata negativa. |

### 3.4 Lo que **no** se conecta

- Nada toca los 220 V del aire. Todo es USB a 5 V.
- El LED no va directo a un pin del ESP32: lo dañaría o se vería muy débil.

## 4. Cómo viaja una orden, de la app a la luz

1. Tocas "24 °C" en la app → Supabase guarda la orden.
2. El ESP32 pregunta cada 2 s por HTTPS si hay órdenes nuevas, y recibe la tuya.
3. El programa arma la **trama TCL112AC**: 14 bytes con encendido, modo, temperatura, ventilador…
4. La librería IRremoteESP8266 convierte esos bits en pulsos: cada bit es un tiempo de luz y un tiempo de oscuridad, y la luz va **modulada a 38 kHz**.
5. GPIO23 sube y baja → el transistor abre y cierra → el LED parpadea en infrarrojo (invisible al ojo, visible en la cámara del celular).
6. El receptor del aire entiende la trama y obedece. El aire **no responde**: por eso la app habla de "enviado" y no de "confirmado".

## 5. ¿Y el "código C"? ¿Dónde va?

El programa del ESP32 está escrito en **C++** (C con algunas comodidades extra) usando el entorno **Arduino** y **PlatformIO**. Se compila en la PC y se graba por el cable USB en la memoria flash del ESP32. Desde ahí arranca solo cada vez que recibe corriente: ya no necesita la PC.

| Carpeta | Qué es |
|---|---|
| [`firmware/hello-esp32`](../../firmware/hello-esp32/) | El primer programa: hace parpadear el LED azul de la placa. Sirvió para probar que la placa y el cable funcionaban. |
| [`firmware/ir-research`](../../firmware/ir-research/) | Programa para **escuchar** el control (GPIO27) y guardar sus tramas. Así se descubrió el protocolo TCL112AC. |
| [`firmware/ir-tx-test`](../../firmware/ir-tx-test/) | **El firmware actual**: emite por GPIO23, se conecta al Wi-Fi y a Supabase, ejecuta los horarios y guarda la configuración. Sus archivos: `src/main.cpp` (arranque y pruebas), `src/lan.cpp` (estado del aire, horarios, límites), `src/cloud.cpp` (conexión a la nube). |
| [`firmware/esphome`](../../firmware/esphome/) | Un borrador alternativo en ESPHome (YAML), sin usar por ahora. |

Para compilar y grabar: abre la carpeta en VS Code con PlatformIO y pulsa **Upload**, o desde la terminal: `pio run -t upload`.

## 6. Mediciones reales que respaldan esto

| Medición | Valor | Dónde quedó |
|---|---|---|
| Riel del receptor | 3,28 V con ambos circuitos montados | bitácora de Codex del 2026-12-15 |
| Riel del emisor | ≈5 V | ídem |
| OUT del receptor en reposo | 3,16 V | ídem |
| Transistor en modo diodo | ≈746–757 mV de la base a cada lateral (es un NPN sano) | ídem y `docs/bitacora/2026-12-16.md` |
| Lazo IR | La trama emitida y la recibida coinciden byte a byte | `firmware/ir-tx-test/README.md` |

## 7. Qué agrega la Fase 2

| Sensor | Pines | Pieza extra |
|---|---|---|
| SHT31 o AHT20 (temperatura y humedad del cuarto) | **I²C**: SDA → GPIO21, SCL → GPIO22, alimentado con 3,3 V | Ninguna: el módulo ya trae sus resistencias. |
| DS18B20 (temperatura de la salida de aire) | **1-Wire**: DATA → GPIO4, alimentado con 3,3 V | **4,7 kΩ** entre DATA y 3,3 V (*pull-up*: el bus 1-Wire necesita que algo lo "levante" a 3,3 V). |

Más detalle en [`docs/guias/HANDOFF-FASE2.md`](../guias/HANDOFF-FASE2.md). La PCB que junta todo esto está en [`hardware/pcb/`](../../hardware/pcb/README.md).
