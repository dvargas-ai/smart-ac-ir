# Compra Fase 2: sensores (lista corta, 2026-12-16)

> Preparada por Claude a partir de `bom_v1_usb.csv` (bloque B) y de lo que sobró de la Fase 1.

## Lo que sobró de la Fase 1 (no hay que comprarlo)
- 2 transistores 2N2222A y 2 LED IR.
- 1 capacitor de 100 nF (104) y 1 electrolítico de 100 µF.
- Resistencias: 3 de 47 Ω (amarillo-violeta-negro), 2 de 100 Ω (marrón-negro-marrón), 2 de 10 kΩ (marrón-negro-naranja) y 2 de 470 Ω (amarillo-violeta-marrón).
- **Ninguna de 4,7 kΩ**, que es la que necesita el DS18B20.

## Comprar
| # | Pieza | Especificación | Uso | Precio ref. |
|---|---|---|---|---|
| 1 | Sensor de temperatura y humedad | **GY-SHT31-D con pines soldados**. Alternativa: SHT40 o AHT20. **No** DHT11 | Temperatura y humedad del cuarto (I²C: SDA en GPIO21, SCL en GPIO22, 3V3) | ~$8,50 |
| 2 | Sonda DS18B20 sumergible | Encapsulado de acero, **cable de 5 m** (distancia real ~4,3 m); si no hay, 3 m + 2 m de UTP de cobre | Temperatura del aire de salida del split, para estimar el compresor (GPIO4) | ~$2,50–4 |
| 3 | Resistencia de **4,7 kΩ** (×3) | 1/4 W, **amarillo-violeta-rojo-dorado** | *Pull-up* del DS18B20 entre DATA y 3V3 | ~$0,30 |
| 4 | Jumpers macho-hembra de 30 cm | 1 paquete | Alejar el SHT31 del calor del ESP32 | ~$1–2,50 |
| 5 | Cargador USB de 5 V, ≥1 A, **de marca** | Puede ser uno que ya tengas | Alimentación permanente junto al aire | — |
| 6 | Cable micro-USB de **datos** de 1,5–2 m | Opcional | Llegar hasta donde quede montado | ~$2–3 |

Opcional después: un medidor USB de voltaje y corriente ($5–8), para medir el consumo real.

## Antes de comprar
- Cerrar la Fase 1: girar el transistor y comparar el alcance (ver `docs/bitacora/2026-12-16.md`) y hacer la serie F1.4 de 10 intentos × 3 posiciones.
