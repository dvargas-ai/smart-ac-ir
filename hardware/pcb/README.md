# PCB de Brisa · especificación v0.1

> **Versión actual en diseño: [v0.5 de una sola cara](una-cara/README.md)** (2026-12-26). Este documento describe la v0.1 de dos caras, que se conserva. Su bornera J5 quedó con la entrada de cables hacia adentro: habría que girarla antes de fabricarla.

> Diseño de Claude del 2026-12-17 en **KiCad 10**, en [`kicad/`](kicad/). Esquema y placa **completos, con todas las pistas**:
> - Revisión eléctrica del esquema (ERC): **0 errores**.
> - Revisión de reglas de la placa (DRC): **0 errores y 0 conexiones sin hacer**.
> - Comparación automática con la protoboard que ya funciona: **22/22 OK** (ver §8).
>
> **Diseño sujeto a cambios** mientras el proyecto esté en proceso: esta puede no ser la versión definitiva, y aún no está confirmado si se puede fabricar en Ecuador.
>
> **Todavía no se fabrica**: falta probar la placa impresa en papel y que la Fase 2 funcione estable. El ESP32 ya se midió y encaja (§6, paso 5c).

| Vista 3D desde arriba | Las pistas, etapa por etapa |
|---|---|
| ![Vista 3D de la PCB v0.1](vistas/pcb-3d-arriba.png) | ![Pistas por etapas](vistas/pistas-por-etapas.png) |

> Junta en una sola placa el circuito que ya funciona en la protoboard (Fase 1) y deja **listos los conectores de la Fase 2**, para fabricarla una sola vez.
> Circuito explicado conexión por conexión en [`docs/electronica/circuito-actual.md`](../../docs/electronica/circuito-actual.md).

## 1. Decisiones de diseño

| Decisión | Por qué |
|---|---|
| **El ESP32 DevKit V1 va enchufado sobre tiras de pines hembra**, no soldado | Se puede sacar para reprogramarlo o cambiarlo. Además se evita soldar el módulo, que es lo más delicado. |
| **Solo componentes de agujero pasante (THT)** | Son los más fáciles para aprender a soldar con un cautín básico. Nada de montaje superficial (SMD). |
| Alimentación **por el micro-USB del propio ESP32** | Es lo que ya funciona. No agrega reguladores ni fuentes nuevas. Se sigue tomando 5 V de VIN para el LED y 3,3 V del ESP32 para los sensores. |
| Dos placas de 2 capas, con un **plano de tierra** en la capa inferior | Es lo estándar y lo más barato. El plano de tierra reduce el ruido y simplifica las pistas. |
| El LED IR, en el borde de la placa **y además** con un conector de 2 pines opcional (J3) | La placa puede quedar en la pared de enfrente, apuntando al aire. Si hace falta, el LED se lleva con un cable al lugar con mejor línea de vista. |
| **Un solo LED**, igual que en la protoboard | La primera versión tenía espacio para un segundo LED en serie, pero obligaba a cruzar pistas y no está probado. Se quitó: hoy el alcance alcanza. Si un día falta, se usa J3 con un LED más cerca del aire. |
| Conectores para los sensores, **nunca sensores soldados en la placa** | El ESP32 se calienta (el Wi-Fi y el regulador sueltan calor) y falsearía la lectura. El SHT31 va con cable, **a 10 cm o más del ESP32** y fuera del chorro directo del aire. La sonda DS18B20 tiene ~4,3 m de cable y va en la salida del aire. |
| Puntos de prueba en GND, 3V3 y 5V | Para medir con el multímetro sin buscar dónde apoyar las puntas. |
| **No se fabrica hasta que la Fase 2 funcione estable** al menos una semana | Lo recomienda la [auditoría técnica](../../docs/auditoria/AUDITORIA_TECNICA_v1.md) (§7): cambiar el circuito después de fabricar cuesta dinero y tiempo. |

## 2. Diagrama de bloques

```mermaid
flowchart LR
    USB[USB 5 V<br/>del cargador] --> ESP[ESP32 DevKit V1<br/>sobre pines hembra]
    ESP -- VIN 5 V --> TX[Emisor IR<br/>2N2222A + LED + 47 Ω<br/>100 µF]
    ESP -- GPIO23 --> TX
    ESP -- 3V3 --> RX[Receptor VS1838B<br/>+ 100 nF]
    RX -- OUT --> G27[GPIO27]
    ESP -- "I²C GPIO21/22" --> J4[Conector SHT31<br/>4 pines]
    ESP -- "1-Wire GPIO4 + 4,7 kΩ" --> J5[Bornera DS18B20<br/>3 tornillos]
```

## 3. Lista de redes (*netlist*)

Los nombres son los de KiCad. El ESP32 son **J1** (fila del lado 3V3) y **J2** (fila del lado VIN).

| Red | Se conecta a | Ancho de pista |
|---|---|---|
| **+5V** | J2 pin 15 (VIN) · C2 (+) · R3 · TP2 | 0,6 mm |
| **+3V3** | J1 pin 15 (3V3) · U1 VCC · C1 · J4 VCC · J5 VCC · R4 · R5 · TP3 | 0,5 mm |
| **GND** | J1 pin 14 · J2 pin 14 · U1 · C1 · C2 (−) · Q1 emisor · R2 · J4 · J5 · TP1 | Sin pistas: **plano de cobre** en la cara de abajo |
| IR_TX | J1 pin 1 (GPIO23) · R1 | 0,3 mm |
| IR_BASE | R1 · R2 · Q1 base | 0,3 mm |
| LED_A | R3 · D1 ánodo · J3 pin 2 | 0,4 mm |
| LED_K | D1 cátodo · J3 pin 1 · Q1 colector | 0,4 mm |
| IR_RX | U1 OUT · J2 pin 10 (GPIO27) | 0,3 mm |
| I2C_SDA | J1 pin 5 (GPIO21) · J4 SDA | 0,3 mm |
| I2C_SCL | J1 pin 2 (GPIO22) · J4 SCL | 0,3 mm |
| ONEWIRE | J1 pin 11 (GPIO4) · J5 DATA · R4 · R5 | 0,3 mm |

El LED pide unos 70 mA en pulsos cortos. Una pista de 0,4 mm aguanta cerca de 1 A, así que sobra margen.

## 4. Lista de materiales de la placa

| Ref. | Pieza | Valor / modelo | Huella (KiCad) | ¿Ya la tienes? |
|---|---|---|---|---|
| J1, J2 | Zócalo del ESP32 DevKit V1 (30 pines) | 2 tiras hembra de 1×15, paso 2,54 mm | PinSocket 1×15 | 🛒 ~$1 |
| U1 | Receptor IR | VS1838B | 3 pines en línea | ✅ |
| Q1 | Transistor NPN | 2N2222A | TO-92 | ✅ |
| D1 | LED IR 940 nm | 5 mm | LED_D5.0mm | ✅ |
| R1 | Resistencia de base | 470 Ω, 1/4 W | Axial, paso de 10,16 mm | ✅ |
| R2 | *Pull-down* de base | 10 kΩ | Axial | ✅ |
| R3 | Resistencia del LED | 47 Ω | Axial | ✅ |
| R4 | *Pull-up* 1-Wire | 4,7 kΩ | Axial | 🛒 Fase 2 |
| R5 | *Pull-up* extra (sin poblar) | 4,7 kΩ: en paralelo con R4 da 2,35 kΩ, por si el cable largo falla | Axial | — |
| C1 | Desacople del receptor | 100 nF cerámico | C_Disc, paso de 5 mm | ✅ |
| C2 | Reserva para el LED | 100 µF / 25 V electrolítico | CP_Radial D5.0mm | ✅ |
| J3 | LED remoto (opcional, sin poblar) | Tira macho de 2 pines | PinHeader 1×2 | — |
| J4 | Sensor SHT31 | Tira hembra de 4 pines (VCC, GND, SCL, SDA) | PinSocket 1×4 | 🛒 ~$0,20 |
| J5 | Sonda DS18B20 | Bornera de 3 tornillos, paso de 5,08 mm | TerminalBlock 1×3 | 🛒 ~$0,40 |
| TP1–3 | Puntos de prueba (GND, 5V, 3V3) | Lazos de alambre o pines | TestPoint | — |
| H1–H4 | Agujeros de montaje | M3 | MountingHole 3,2 mm | — |

## 5. Cuidados del dibujo (para el layout)

1. **Medir con un calibrador** la distancia entre las dos filas de pines del ESP32 de este proyecto. En las DevKit V1 de 30 pines suele ser de 22,86 o 25,4 mm. **Es el error más común**: si la medida está mal, el ESP32 no entra en la placa.
2. La **antena del ESP32** (el extremo con la pista en zigzag) debe quedar **fuera del borde** de la placa o sobre una zona sin cobre. Si queda sobre el plano de tierra, el Wi-Fi empeora.
3. El VS1838B y su C1 van juntos, con C1 a menos de 5 mm.
4. La pista del LED (+5V → R3 → D1 → Q1 → GND) debe ser corta y más ancha que las de señal. Quedó en 0,4–0,6 mm (ver §3).
5. Marcar en la serigrafía: la polaridad de C2 y del LED, la cara plana de Q1 y U1, y el nombre de cada borne de J5 (VCC, DATA, GND).
6. El receptor (U1) y el LED (D1) **separados** (unos 35 mm), para que el propio LED no "ciegue" al receptor.
7. Cuatro agujeros de montaje M3 en las esquinas, para la carcasa.

## 6. Plan de trabajo

| Paso | Quién | Estado |
|---|---|---|
| 1. Esta especificación | Claude | ✅ |
| 2. Instalar KiCad 10 (gratis) | Claude, con mi permiso (2026-12-17) | ✅ |
| 3. Dibujar el esquema en KiCad y pasar la revisión eléctrica (ERC) | Claude, generado desde `kicad/diseno.py` | ✅ 0 violaciones · [PDF](vistas/esquema.pdf) |
| 4. Colocar las piezas, contorno de 50 × 84 mm, 4 agujeros M3 y plano de tierra | Claude | ✅ |
| 5. Trazar las pistas en 4 etapas (alimentación, emisor, receptor, sensores) y pasar la DRC | Claude, con imágenes de cada etapa para que yo las revisara | ✅ 0 errores, 0 sin conectar |
| 5b. Comparar la placa con la protoboard (`verificar_vs_protoboard.py`) | Claude | ✅ 22/22 |
| 5c. Medir el ESP32 (separación entre filas) | Yo, con regla (2026-12-17) | ✅ ~25 mm entre filas, ~35 mm a lo largo de cada fila y placa de 50 × 28 mm: coincide con 25,4 mm y 15 pines × 2,54 mm |
| 5d. Imprimir la placa a escala 1:1 ([`imprimir/brisa-pcb-tamano-real.pdf`](imprimir/brisa-pcb-tamano-real.pdf)) y pinchar las piezas | Yo | ⏳ |
| 6. Esperar a que la Fase 2 funcione estable una semana | — | ⏳ |
| 7. Generar los Gerbers y pedir a JLCPCB o PCBWay (5 placas: ~$2–5 más el envío a Ecuador) | Yo | ⏳ |
| 8. Soldar: primero las resistencias (lo más bajo), luego capacitores, transistor, receptor, tiras de pines y borneras | Yo, con guía de seguridad | ⏳ |

## 7. Cómo regenerar el diseño

`kicad/diseno.py` es la **única fuente de verdad**: piezas, conexiones y posiciones. Si cambias algo ahí, regenera:

```powershell
cd hardware/pcb/kicad
python generate_schematic.py
& "$env:LOCALAPPDATA\Programs\KiCad\10.0\bin\python.exe" generate_pcb.py
```

Las pistas también están en `diseno.py` (`TRACKS`). Con `$env:BRISA_STAGE = 2` se dibujan solo las etapas 1 y 2, que es como se hicieron las imágenes de [`vistas/pistas/`](vistas/pistas/).

⚠️ `generate_pcb.py` **reescribe la placa entera**. Si alguien mueve algo a mano en KiCad, debe pasar el cambio a `diseno.py` o dejar de usar el generador.

Para abrirlo: doble clic en `kicad/brisa.kicad_pro`. Los archivos de fabricación (Gerbers) irán en `fabricacion/`.

## 8. Cómo sabemos que va a funcionar

Dibujar la placa no prueba nada por sí solo. Estas son las comprobaciones, de la más automática a la más real:

1. **ERC (revisión eléctrica del esquema):** KiCad comprueba que no haya patas sueltas ni salidas en corto. Resultado: 0 errores.
2. **DRC (revisión de reglas de la placa):** comprueba que cada conexión del esquema tenga su pista, que ninguna pista toque otra que no debe, que haya separación suficiente para que la fábrica la haga y que nada se salga del borde. Resultado: 0 errores y 0 sin conectar.
3. **Comparación con la protoboard:** `kicad/verificar_vs_protoboard.py` tiene una lista escrita a mano desde [`circuito-actual.md`](../../docs/electronica/circuito-actual.md) (no desde el diseño), con las 16 conexiones que ya funcionan y 6 que nunca deben existir, como 5 V con 3,3 V. Resultado: 22/22 OK.
   ```powershell
   & "$env:LOCALAPPDATA\Programs\KiCad\10.0\bin\python.exe" hardware/pcb/kicad/verificar_vs_protoboard.py
   ```
4. **Lo que el software no puede comprobar** (lo reviso yo antes de pedir la placa):
   - Que la **distancia entre las filas del ESP32** sea 25,4 mm. Se mide con calibrador. Si es 22,86 mm, se cambia una línea en `diseno.py`.
   - Imprimir la placa en papel **a escala 1:1**, pinchar las patas de cada pieza real y comprobar que entran.
5. **Al soldar** (cuando llegue): antes de enchufar el ESP32, medir con el multímetro entre TP1 (GND) y TP2/TP3, y comprobar que **no hay corto**. Luego, con el ESP32 puesto, medir 5 V en TP2 y 3,3 V en TP3. Después, cargar el firmware de siempre y repetir las pruebas de la Fase 1.

## 9. Cómo se ve impresa y dónde fabricarla

**Serigrafía (lo impreso en blanco).** La placa ya trae todo lo necesario para soldar sin otro documento:
- Cada pieza con su nombre **y su valor** (R1 470Ω, C2 100µF, Q1 2N2222A…).
- Los nombres de los 30 pines del ESP32 junto a J1 y J2.
- Los pines de los conectores (SDA, SCL, GND y 3V3 en J4; 3V3, DATA y GND en J5).
- Los puntos de prueba marcados como GND, 5V y 3V3.
- La firma: "BRISA v0.1 · Damián Vargas · 2026" y el link del repositorio.

**Color.** La vista 3D está en **azul con letras blancas**: así la quise. El color no se dibuja, se elige al hacer el pedido (verde, azul, negro, rojo…). Para ver la vista en otro color, define `$env:BRISA_MASK = "Green"` y regenera.

**Archivos de fábrica (Gerbers).** Son el "PDF" que entiende una fábrica de placas: un archivo por capa (cobre de arriba, cobre de abajo, serigrafía, máscara, contorno) más uno con los agujeros. **Todavía no se generan**: se hará cuando la Fase 2 esté probada.

**¿Dónde hacerla?** Esta placa necesita **dos capas** (pistas arriba y tierra abajo), **máscara de color** y **serigrafía**.
- Muchos talleres locales hacen placas artesanales de una sola capa, sin máscara ni letras. Antes de pedirla en un local (por ejemplo Megatrónica), hay que preguntar: *"¿hacen PCB de doble capa con agujeros metalizados, máscara antisoldante azul y serigrafía, a partir de Gerbers?"*.
- Si no la hacen, la alternativa es JLCPCB o PCBWay: 5 placas por unos $2–5 más el envío a Ecuador. Se piden **solo las placas, sin ensamblar**, y se sueldan en casa.
- Si solo hubiera opción de una capa, se puede rediseñar con pistas de tierra en lugar del plano.
