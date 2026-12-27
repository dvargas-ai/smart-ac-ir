# Carcasa de Brisa (borrador v0.7)

> **No imprimir todavía.** Es un modelo en 3D: nada se ha fabricado ni probado con las piezas reales. Alguien con experiencia debería revisarlo antes.

![Frente](vista-frente.png)

![Costado izquierdo](vista-costado.png)

Las dos primeras son dibujos con luz simulada; el tono real depende del filamento. Vistas técnicas:

![Vistas](vistas.png)

- **Caja:** 94 × 69 × 30 mm, más 3 mm de patas. Base y tapa.
- **Color:** gris grafito mate en tapa y base; franja y marco USB negros.
- **Frente:** franja oscura impresa, con «brisa» en relieve de 0,6 mm, en gris suave. Los dos puntitos son el LED y el receptor, a la misma distancia del centro. Detrás de cada uno va un cuadrito de plástico que deja pasar infrarrojo.
- **Costados:** lisos. Un filamento mate ayuda a disimular las capas de la impresión.
- **Sensor morado (SHT31):** se enchufa en una tira hembra de 4 pines en el borde izquierdo de la placa y queda en una cámara propia, con una pared hacia el ESP32. Respira por siete ranuras del costado izquierdo y cinco por debajo. **Ese costado debe quedar libre.**
- **Atrás:** micro-USB con marco a presión y un enchufe, `SONDA` (3 pines).
- **Cierre:** cuatro tornillos M3 × 16 por debajo, hundidos 3 mm. La pata de adelante a la derecha tapa uno. Antes de levantar la tapa se saca el marco USB.
- **No es hermética:** no protege del agua.

**Descartado por el dueño:** la caja inclinada (`propuesta.html`), la cajita aparte con cable para el sensor, la franja lisa que escondía los puntitos, y los aros y las líneas verticales de la v0.6 (prefirió algo más minimalista).

## Calor sobre el sensor morado (cálculo, no medición)

![Mapa de calor](calor/mapa-calor.png)

[`calor/calor.py`](calor/calor.py) reparte el calor del ESP32 por la caja en cubitos de 1 × 1 × 0,5 mm (necesita `numpy` y `scipy`).

| Caso | Consumo | Sensor marcaría de más |
|---|---|---|
| Favorable | 0,30 W | 1,0 °C |
| **Esperado** | 0,45 W | **2,0 °C** |
| Desfavorable | 0,65 W y sin aire por las rejillas | 4,2 °C |

- El consumo, el aire interior y la pérdida por las paredes son **supuestos**. Con otra malla (1,5 mm) da 1,97 °C y el balance de energía cierra.
- En este cálculo la pared cambia muy poco, y una ranura en la placa baja solo 0,1 a 0,2 °C. El modelo no simula corrientes de aire, que es lo que la pared frena.
- Como el aire sale más caliente, la humedad relativa también se leería más baja.
- **Plan:** con la caja cerrada y varias horas encendida, comparar con un termómetro al lado y restar la diferencia en el programa. Repetir con el aire encendido y apagado: si cambia mucho, una resta fija no alcanza.

## Cuadritos infrarrojos

Dos de 8 × 8 mm y máximo 1,2 mm. Candidato: el borde negro brillante de la TV box del dueño; el control original ya lo atraviesa, pero falta medir su grosor y probarlo con Brisa. También sirve la ventanita de un control viejo o una lámina *IR pass* de 940 nm. **Un plástico negro común puede bloquear el infrarrojo:** pruébalo delante del control original.

## Cómo armarla

El paso a paso animado está en la pestaña **Build it** del modelo 3D (copia en `modelo/build_it.tab.txt`).

## Cómo imprimirla

- Impresora de **filamento (FDM)**, cama de 180 × 180 mm o más.
- **PETG**, capa de 0,2 mm, 3 paredes, relleno de 20 a 25 %, sin soportes. Unos 58 g.
- La franja se imprime con el relieve hacia arriba; se cambia a filamento gris claro en las últimas capas. Si se deja todo negro, el nombre queda solo en relieve.
- [`impresion/`](impresion/): STL de base, tapa, marco USB y franja, y un 3MF. Son **borradores**.

**Precio aproximado:** $25 a 32 solo la impresión, con la tarifa «desde» $2,50/hora + $0,30/gramo de Orquídea Print vista en un buscador el 2026-12-26 (sin confirmar), y suponiendo 3 a 6 horas. No hay ninguna cotización pedida.

## Comprobado en el modelo

- Ninguna pieza choca con otra; los tornillos solo se superponen con su rosca.
- La tapa sube y baja 35 mm sin tocar nada, con la sonda desconectada y el marco USB fuera.
- Las cuatro piezas impresas no necesitan soportes y sus mallas están cerradas.
- ESP32, LED, receptor, sensor, sonda y tornillos coinciden con la [PCB v0.5](../pcb/una-cara/README.md).

## Falta

- Confirmar el sensor morado (12,7 × 10,4 mm, sacado de una foto), el enchufe de 3,81 mm, el condensador de 100 µF, los botones del ESP32 y la cabeza del cable USB (se supone 10,8 × 6,6 mm).
- Conseguir y probar el plástico infrarrojo.
- Imprimir una prueba de ajuste y probar el alcance y la temperatura con la caja cerrada.
