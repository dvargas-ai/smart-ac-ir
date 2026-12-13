# Equipo real — datos transcritos de las fotos (2026-12-12)

## Etiqueta técnica (unidad interior)
| Campo | Valor |
|---|---|
| Marca / modelo | Longtime CS-12H (interior CS-12HI, exterior CS-12HE) |
| Tipo | Split, solo refrigeración, **no inverter** (confirmado por el usuario) |
| Capacidad | 12.000 BTU/h = 3,516 kW |
| Potencia nominal / corriente | 1.082 W / 5,1 A |
| Índice de eficiencia (EER) | 3,25 W/W — clase A (NTE INEN 2495) |
| Consumo anual declarado | 541 kWh (modo refrigeración; ≈ 500 h equivalentes a plena carga) |
| Alimentación | 208–230 V, 60 Hz, monofásico |
| Refrigerante | R410a, 460 g |
| Fabricante / importador | TCL Air Conditioner (Zhongshan) Co., Ltd / Macrielectro S.A. |

## Mando
- Marca serigrafiada: longtime. **Sin número de modelo visible.**
- Códigos: `22013-004239` (probable número de pieza interno), `GS240925002197R0` (probable lote/serie; ¿fecha 2024-09-25?), tapa `GZL-P17004-0?` (número de molde).
- Botones: ON/OFF, ▲▼, MODE, TURBO, TIMER, FAN, ECO, MUTE, SWING vertical, SWING horizontal, SLEEP, DISPLAY, I FEEL, I SET; bloqueo (candado) indicado sobre MODE–TURBO–TIMER.
- Combinaciones (etiqueta trasera): Gentle Wind = FAN+MUTE 3 s; Clean = ambos SWING 3 s; Health = SLEEP+DISPLAY 3 s; 8 °C heat = ECO 3 s.
- Pantalla en la foto: modo frío, 25 °C.

## Prueba preliminar de protocolo (2026-12-13)
- Celular Infinix Note 50 Pro (emisor IR integrado), app de control universal, perfil **TCL** → el aire **responde** a encendido, temperatura y modo.
- Conclusión: es muy probable que el protocolo sea de la familia TCL (candidato principal: TCL112AC). **Falta la confirmación definitiva** con `IRrecvDumpV2` (decodificación del mando original).
