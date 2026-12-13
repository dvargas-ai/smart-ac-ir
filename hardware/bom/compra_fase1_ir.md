# Compra Fase 1 — Validación IR (leer el mando + controlar el aire)

Objetivo: comprobar que el ESP32 entiende el mando y que el aire obedece al ESP32. Precios de referencia (no confirmados en tienda).

| ✔ | Cant. | Pieza | Modelo exacto a pedir | Alternativa aceptable | Precio ref. (USD) |
|---|---:|---|---|---|---:|
| ☐ | 1 | Placa ESP32 | **ESP32 DevKit V1 (DOIT), módulo ESP-WROOM-32, 30 pines**, chip USB **CP2102** o **CH340C** | Versión USB-C del mismo; evitar ESP32-C3/S3/CAM | 9,95 |
| ☐ | 1 | Cable USB **de datos** | Del conector que traiga la placa (micro-USB o USB-C) a USB-A | El de un teléfono, si transmite datos | 2–3 |
| ☐ | 1 | Receptor IR | **KY-022** (módulo con receptor 1838 de 38 kHz) | VS1838B suelto o **TSOP38238** (Vishay) | 2,50 |
| ☐ | 2 | LED emisor IR | **Vishay TSAL6200**, 940 nm, 5 mm | Cualquier LED IR **940 nm, 5 mm** que indique ≥ 100 mA | 0,50–1,50 c/u |
| ☐ | 3 | Transistor NPN | **PN2222A**, encapsulado TO-92 (plástico negro) | 2N2222A en TO-92 o P2N2222A (⚠️ patillaje distinto: se mide antes de montar) | 0,15 c/u |
| ☐ | 3 | Resistencia | **47 Ω**, 1/4 W (o 1/2 W) | — | centavos |
| ☐ | 3 | Resistencia | **100 Ω**, 1/4 W (para empezar con un LED IR genérico sin ficha: ~33 mA) | — | centavos |
| ☐ | 3 | Resistencia | **470 Ω**, 1/4 W | 330 Ω | centavos |
| ☐ | 3 | Resistencia | **10 kΩ**, 1/4 W | — | centavos |
| ☐ | 2 | Condensador electrolítico | **100 µF, 16 V** | 100 µF de 10 V a 25 V | 0,20 c/u |
| ☐ | 2 | Condensador cerámico | **100 nF (código 104)** | — | 0,10 c/u |
| ☐ | 1 | Protoboard | **830 puntos (MB-102)** | Una segunda es opcional | 2,59–4,50 |
| ☐ | 1 pack | Jumpers macho-macho | 20 cm (pack de 20–40) | 10–15 cm | 1,00–1,50 |
| ☐ | 1 pack | Jumpers macho-hembra | 20 cm (pack de 20–40) | — | 1,00–1,50 |
| ☐ | 1 | Multímetro | **DT830B** o similar (solo si no tienes) | Cualquiera con modo diodo y continuidad | 6,50 |

**Total estimado:** ≈ USD 22–27 sin multímetro · ≈ USD 29–34 con multímetro.

## Al comprar, pide o revisa

- Que la ESP32 sea la de **30 pines** y te digan qué chip USB trae.
- Que el cable sea **de datos** (pregunta o prueba en la tienda).
- Que el KY-022 venga con sus 3 pines ya soldados.
- Si es posible, que conecten la placa a un PC en la tienda y comprueben que enciende (LED rojo).

## NO comprar todavía

SHT31, DS18B20, LEDs de estado, pulsador, medidor USB, batería ni cargador. Van en la Fase 2, cuando el aire ya responda.

## Mensaje para cotizar (cópialo y envíalo tú)

> Hola, buenas. Quisiera cotizar con disponibilidad:
> 1 ESP32 DevKit V1 30 pines (ESP-WROOM-32, CP2102 o CH340), 1 cable USB de datos para esa placa, 1 receptor IR KY-022, 2 LED infrarrojos 940 nm 5 mm (TSAL6200 si tienen), 3 transistores PN2222A, 3 resistencias de 47 Ω, 3 de 470 Ω, 3 de 10 kΩ, 2 condensadores de 100 µF 16 V, 2 condensadores cerámicos 100 nF, 1 protoboard de 830 puntos, 1 pack de jumpers macho-macho y 1 pack macho-hembra (y un multímetro DT830B).
> ¿Tienen todo en stock y cuál sería el total? Gracias.
