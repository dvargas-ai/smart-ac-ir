# PCB de Brisa · especificación v0.1

> Borrador de Claude del 2026-12-17. **Ya existe el proyecto de KiCad 10** en [`kicad/`](kicad/): esquema completo (ERC sin errores) y placa con las piezas colocadas, el contorno, los agujeros y el plano de tierra. **Falta rutear las pistas**, lo que se hará a mano y juntos para aprender.

![Vista 3D de la PCB v0.1 (sin pistas todavía)](vistas/pcb-3d-arriba.png)
> Junta en una sola placa el circuito que ya funciona en la protoboard (Fase 1) y deja **listos los conectores de la Fase 2**, para fabricarla una sola vez.
> Circuito explicado conexión por conexión en [`docs/electronica/circuito-actual.md`](../../docs/electronica/circuito-actual.md).

## 1. Decisiones de diseño

| Decisión | Por qué |
|---|---|
| **El ESP32 DevKit V1 va enchufado sobre tiras de pines hembra**, no soldado | Se puede sacar para reprogramarlo o cambiarlo. Además se evita soldar el módulo, que es lo más delicado. |
| **Solo componentes de agujero pasante (THT)** | Son los más fáciles para aprender a soldar con un cautín básico. Nada de montaje superficial (SMD). |
| Alimentación **por el micro-USB del propio ESP32** | Es lo que ya funciona. No agrega reguladores ni fuentes nuevas. Se sigue tomando 5 V de VIN para el LED y 3,3 V del ESP32 para los sensores. |
| Dos placas de 2 capas, con un **plano de tierra** en la capa inferior | Es lo estándar y lo más barato. El plano de tierra reduce el ruido y simplifica las pistas. |
| El LED IR, en el borde de la placa **y además** con un conector de 2 pines opcional | La placa puede quedar en la pared de enfrente, apuntando al aire. Si hace falta, el LED se lleva con un cable al lugar con mejor línea de vista. |
| La huella de un **segundo LED IR** queda sin poblar (DNP) | Si el alcance no basta, se agrega otro LED **en serie**, sin rediseñar. Ver §4. |
| Conectores para los sensores, nunca sensores soldados | El SHT31 debe quedar **lejos del calor del ESP32**, y la sonda DS18B20 tiene ~4,3 m de cable. |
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
    ESP -- "I²C GPIO21/22" --> J3[Conector SHT31<br/>4 pines]
    ESP -- "1-Wire GPIO4 + 4,7 kΩ" --> J4[Bornera DS18B20<br/>3 tornillos]
```

## 3. Lista de redes (*netlist*)

| Red | Se conecta a |
|---|---|
| **+5V** | U1 VIN · C2 (+) · R3 (lado del LED) · TP2 |
| **+3V3** | U1 3V3 · U2 VCC · C1 · J3 VCC · J4 VCC · R4 · TP3 |
| **GND** | U1 GND (las dos patas) · U2 GND · C1 · C2 (−) · Q1 emisor · R2 · J3 GND · J4 GND · TP1 |
| IR_TX | U1 GPIO23 · R1 |
| IR_BASE | R1 · R2 · Q1 base |
| LED_A | R3 · D1 ánodo (o J2 pin 1) |
| LED_K | D1 cátodo (o D1b, si se puebla) · Q1 colector · J2 pin 2 |
| IR_RX | U2 OUT · U1 GPIO27 |
| I2C_SDA | U1 GPIO21 · J3 SDA |
| I2C_SCL | U1 GPIO22 · J3 SCL |
| ONEWIRE | U1 GPIO4 · J4 DATA · R4 (y R4b en paralelo, DNP) |

## 4. Lista de materiales de la placa

| Ref. | Pieza | Valor / modelo | Huella (KiCad) | ¿Ya la tienes? |
|---|---|---|---|---|
| U1 | ESP32 DevKit V1 (30 pines) | DOIT | 2 tiras hembra de 1×15, paso 2,54 mm | ✅ (faltan las tiras hembra, ~$1) |
| U2 | Receptor IR | VS1838B | TO-92 en línea, 3 pines | ✅ |
| Q1 | Transistor NPN | 2N2222A | TO-92 | ✅ (sobraron 2) |
| D1 | LED IR 940 nm | 5 mm | LED_D5.0mm | ✅ (sobraron 2) |
| D1b | Segundo LED IR (DNP) | 5 mm | LED_D5.0mm, en serie con D1 | ✅ |
| R1 | Resistencia de base | 470 Ω, 1/4 W | Axial, paso de 10,16 mm | ✅ |
| R2 | *Pull-down* de base | 10 kΩ | Axial | ✅ |
| R3 | Resistencia del LED | 47 Ω (**22 Ω** si se puebla D1b) | Axial | ✅ 47 Ω |
| R4 | *Pull-up* 1-Wire | 4,7 kΩ | Axial | 🛒 Fase 2 |
| R4b | *Pull-up* extra (DNP) | 4,7 kΩ (en paralelo: 2,35 kΩ, por el cable largo) | Axial | 🛒 |
| C1 | Desacople del receptor | 100 nF cerámico | C_Disc, paso de 5 mm | ✅ |
| C2 | Reserva para el LED | 100 µF / 25 V electrolítico | CP_Radial D5.0mm | ✅ |
| J2 | LED remoto (opcional) | Tira macho de 2 pines | PinHeader 1×2 | 🛒 ~$0,20 |
| J3 | Sensor SHT31 | Tira hembra de 4 pines (VCC, GND, SCL, SDA) | PinSocket 1×4 | 🛒 ~$0,20 |
| J4 | Sonda DS18B20 | Bornera de 3 tornillos, paso de 5,08 mm | TerminalBlock 1×3 | 🛒 ~$0,40 |
| TP1–3 | Puntos de prueba | Lazos de alambre o pines | TestPoint | — |

**Cuenta del segundo LED (D1b):** si se pone en serie, la caída es 1,5 + 1,5 (lo que medimos en el LED) + 0,2 (transistor) = 3,2 V. Con 5 V quedan 1,8 V para la resistencia: 1,8 V / 22 Ω ≈ 80 mA de pico. Así los dos LED brillan como uno solo con 47 Ω, pero alumbran el doble de área. **Verificar en protoboard antes de fabricar.**

## 5. Cuidados del dibujo (para el layout)

1. **Medir con un calibrador** la distancia entre las dos filas de pines del ESP32 de este proyecto. En las DevKit V1 de 30 pines suele ser de 22,86 o 25,4 mm. **Es el error más común**: si la medida está mal, el ESP32 no entra en la placa.
2. La **antena del ESP32** (el extremo con la pista en zigzag) debe quedar **fuera del borde** de la placa o sobre una zona sin cobre. Si queda sobre el plano de tierra, el Wi-Fi empeora.
3. El VS1838B y su C1 van juntos, con C1 a menos de 5 mm.
4. La pista del LED (+5V → R3 → D1 → Q1 → GND) debe ser corta y ancha: 0,8 mm o más. El resto de pistas pueden ser de 0,3 mm.
5. Marcar en la serigrafía: la polaridad de C2 y del LED, la cara plana de Q1 y U2, y el nombre de cada borne de J4 (VCC, DATA, GND).
6. El receptor (U2) y el LED (D1) en **bordes opuestos**, para que el propio LED no "ciegue" al receptor.
7. Cuatro agujeros de montaje M3 en las esquinas, para la carcasa.

## 6. Plan de trabajo

| Paso | Quién | Estado |
|---|---|---|
| 1. Esta especificación | Claude | ✅ |
| 2. Instalar KiCad 10 (gratis) | Claude, con permiso del dueño (2026-12-17) | ✅ |
| 3. Dibujar el esquema en KiCad y pasar la revisión eléctrica (ERC) | Claude, generado desde `kicad/diseno.py` | ✅ 0 violaciones · [PDF](vistas/esquema.pdf) |
| 4. Probar el segundo LED en la protoboard (opcional) | El dueño | ⏳ |
| 5a. Colocar las piezas, contorno de 50 × 84 mm, 4 agujeros M3 y plano de tierra | Claude | ✅ La revisión de reglas (DRC) solo marca las 26 conexiones por rutear |
| 5b. **Rutear las pistas** (+5V, +3V3 y señales) y repetir la DRC | **El dueño, guiado** | ⏳ |
| 6. Esperar a que la Fase 2 funcione estable una semana | — | ⏳ |
| 7. Generar los Gerbers y pedir a JLCPCB o PCBWay (5 placas: ~$2–5 más el envío a Ecuador) | El dueño | ⏳ |
| 8. Soldar: primero las resistencias (lo más bajo), luego capacitores, transistor, receptor, tiras de pines y borneras | El dueño, con guía de seguridad | ⏳ |

## 7. Cómo regenerar el diseño

`kicad/diseno.py` es la **única fuente de verdad**: piezas, conexiones y posiciones. Si cambias algo ahí, regenera:

```powershell
cd hardware/pcb/kicad
python generate_schematic.py
& "$env:LOCALAPPDATA\Programs\KiCad\10.0\bin\python.exe" generate_pcb.py
```

⚠️ `generate_pcb.py` **reescribe la placa entera**: úsalo solo antes de rutear. Después de empezar a rutear, los cambios se hacen en KiCad (*Actualizar PCB desde el esquema*).

Para abrirlo: doble clic en `kicad/brisa.kicad_pro`. Los archivos de fabricación (Gerbers) irán en `fabricacion/`.
