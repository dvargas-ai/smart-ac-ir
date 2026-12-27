# PCB de Brisa v0.5 · una sola cara

> Diseño del 2026-12-26 para hacer la placa en un taller local. Sus medidas salen de la [carcasa](../../carcasa/README.md). La [v0.1 de dos caras](../README.md) se conserva; las v0.2 a v0.4 quedan reemplazadas.
> **No fabricar todavía:** faltan medir los enchufes reales, las medidas mínimas del taller, una semana estable de la Fase 2 y la revisión de mi compañero.

| Piezas (arriba) | Cobre (abajo) |
|---|---|
| ![Vista superior](vistas/3d-arriba.png) | ![Vista inferior](vistas/3d-abajo.png) |

## Qué lleva

- **78 × 62 mm**, con las esquinas cortadas para la caja redondeada. LED y receptor al frente; USB y enchufes atrás.
- **Ningún puente de alambre.** Todo el cobre va abajo y todas las piezas arriba.
- **Sensor morado (J4):** tira hembra de 4 pines de 2,54 mm en el borde izquierdo. De adelante hacia atrás: VIN, GND, SCL, SDA. Se enchufa con el chip hacia arriba y la plaquita hacia afuera.
- **Sonda (J5):** enchufe de 3 pines de 3,81 mm atrás. Visto desde arriba con el USB hacia atrás: DATA (azul), GND (café), 3V3 (naranja).
- **Receptor:** 9 mm más cerca del centro que en la v0.4, para que LED y receptor queden parejos en la caja.
- Se quita **J3**, el conector opcional para un LED externo.
- Siguen las pistas de 0,8 y 1,0 mm, la separación mínima de 0,5 mm y los pads grandes.

## Calor y SHT31

El SHT31 va dentro de la caja, en una cámara separada. Un cálculo estima que marcaría unos 2 °C de más (entre 1 y 4); se corrige midiendo la caja armada. Detalle en la [carcasa](../../carcasa/README.md).

La antena del ESP32 queda al frente. Dos pistas pasan bajo sus bordes laterales; el centro queda libre. Falta comprobar que el Wi-Fi no lo note.

## Comprobaciones

| Revisión | Resultado |
|---|---|
| Eléctrica del esquema (ERC) | 0 errores y 0 avisos |
| Reglas de la placa (DRC): distancias, choques entre piezas y paridad con el esquema | 0 errores, 0 avisos y 0 conexiones sin hacer |
| [`verificar.py`](verificar.py): sigue el cobre y lo compara con la protoboard, incluidos los sensores | Todo coincide ([detalle](verificacion.txt)) |
| Sitio del ESP32, LED, receptor, sensor, sonda y tornillos frente a la carcasa | Coincide (0,05 mm) |
| Prueba del propio comprobador: pista cortada y corto entre 5 V y GPIO27, puestos a propósito | Detecta los dos |

**Prueba en papel (2026-12-26):** el dueño imprimió la hoja y confirmó que los tamaños están bien y que el ESP32 entra. El enchufe de 3,81 mm queda por probar cuando se compre. Es la [hoja a tamaño real](imprimir/brisa-v0.5-tamano-real.pdf), impresa al 100 %.

## Para el taller

Una cara de cobre, FR4 de 1,6 mm, 78 × 62 mm, con las esquinas cortadas 6 mm a 45°. Pista mínima 0,8 mm y separación mínima 0,5 mm. Brocas: 0,8, 0,9, 1,0, 1,2 y 3,2 mm.

El texto «BRISA v0.5 COBRE» debe leerse **al derecho** mirando el lado del cobre. Si sale al revés, la placa quedó en espejo.

Los archivos de fábrica (Gerbers) se generan al final. Solo se usan la capa **B.Cu**, el contorno y los agujeros, más la máscara inferior y la serigrafía superior si el taller las hace. KiCad dibuja también pads en F.Cu: esa capa no se fabrica.

## Regenerar

`diseno.py` es la única fuente de verdad. Desde Git Bash:

```bash
bash regenerar.sh
```

Reescribe huellas, esquema, placa, revisiones y vistas en menos de un minuto. Un cambio hecho a mano en KiCad se pierde. El PDF de la hoja se imprime aparte desde `imprimir/hoja.html`.
