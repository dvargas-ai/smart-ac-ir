# Entrega a Codex: Fase 1 con hardware real (guiar al dueño)

> Escrito por Claude el 2026-12-15. Léelo entero junto con `AGENTS.md`. **Las reglas de `AGENTS.md` §0 siguen valiendo: nada de git.**
> Esta tarea es la **T7** de `AGENTS.md`.

> **ESTADO AL 2026-12-15, ~22:50 (nota de Claude): empieza por aquí.**
> - Receptor montado y probado: comandos básicos capturados en `firmware/ir-research/captures/`.
> - **Emisor montado y verificado sin corriente.** Transistor 2N2222A en **E-B-C** (H47 = E, H46 = B, H45 = C).
>   - D23 → H54, 470 Ω I54–I46, 10 kΩ G46–G40, LED en J51 (+) / J49 (−), I49 → I45, 100 Ω I51–H56, J56 → riel rojo izquierdo (VIN), 100 µF en el riel izquierdo.
>   - Las 5 pruebas de continuidad están superadas; el detalle está en `docs/bitacora/2026-12-15.md`.
> - **Siguiente paso:**
>   1. Enchufar el USB y medir el riel izquierdo (≈ 4,5–5 V) y el derecho (≈ 3,3 V).
>   2. Escribir y cargar `firmware/ir-tx-test` (F1.3).
>   3. Probar con la cámara del celular y en lazo con el receptor. Si el LED brilla poco o falla el lazo, girar el transistor 180°.
>   4. Probar con el aire real (F1.4).
> - Algunos cables son largos y salen de la protoboard: el morado I49→I45, el naranja de la fila 40 y el azul de la fila 47. Eléctricamente están bien (verificado con Ω), pero si estorban, propón cambiarlos por cables cortos.

---

## 1. Tu papel

El dueño **no sabe nada de electrónica**. Intentó seguir un diagrama y se perdió por la perspectiva: no supo si estaba conectando bien. Tu trabajo es **llevarlo de la mano** hasta que el ESP32 **lea su control** y **replique la señal** para encender el aire. Eso hace falta:

1. **Una simulación visual realista** de su protoboard, paso a paso (§4).
2. Instrucciones de **una sola acción por mensaje**. Después de cada paso, pídele **una foto** y revísala antes de seguir.
3. **Pruebas con el multímetro** en cada etapa, para no dañar nada (§5).
4. **Código C++ comentado en español**, línea por línea, para que lo entienda (§7).
5. Todo **anotado** para que Claude lo revise después (§8).

Tono: cercano, sin jerga. Si usas una palabra técnica, explícala en la misma frase ("GND, que es el negativo o tierra").

## 2. Lo que ya está hecho (2026-12-15, con Claude)

| Hecho | Detalle |
|---|---|
| Compra | Electromundo (Milagro), $31,55. Detalle en `docs/bitacora/2026-12-15.md`. |
| Driver USB | La placa trae el chip **CP2102**. Se instaló el driver oficial de Silicon Labs y el ESP32 aparece en **COM9**. |
| Prueba 0 | `firmware/hello-esp32` cargado: el LED azul parpadea y el serie dice "Hola desde el ESP32". ✅ |
| Lector IR | `firmware/ir-research` (IRrecvDumpV2, receptor en **GPIO27**) **ya está cargado** en el ESP32. El receptor todavía no está conectado. |
| Diagrama | `docs/guias/montaje-receptor-ir.svg`. **No le sirvió al dueño**: hay que reemplazarlo por la simulación de §4. |
| Fotos reales | `docs/guias/fotos/`: la protoboard en la orientación en que la ve el dueño y el ESP32 por arriba y por abajo. **Úsalas como referencia.** |

Herramientas:
- PlatformIO: `~/.platformio/penv/Scripts/pio.exe` (en PowerShell: `$env:USERPROFILE\.platformio\penv\Scripts\pio.exe`).
- Plataforma fijada en `espressif32 @ 6.10.0`: IRremoteESP8266 falla con el core Arduino 3.x. **No la cambies.**
- Para subir el programa: `pio run -t upload --upload-port COM9` dentro de la carpeta del proyecto.
- Para leer el serie, usa pyserial del entorno de PlatformIO (`~/.platformio/penv/Lib/site-packages`), 115200 baudios. **Tú mismo puedes leer COM9**: no le pidas al dueño que copie texto de una terminal.

## 3. Hardware exacto que tiene el dueño

- **ESP32 DevKit V1** (ESP-WROOM-32), 30 pines ya soldados y micro-USB.
  - Fila de arriba, con el USB a la derecha: `D23 D22 TX0 RX0 D21 D19 D18 D5 TX2 RX2 D4 D2 D15 GND 3V3`. **3V3** queda en la esquina del USB, del lado del botón BOOT.
  - Fila de abajo: `EN VP VN D34 D35 D32 D33 D25 D26 D27 D14 D12 D13 GND VIN`. **VIN** queda en la esquina del USB, del lado del botón EN.
  - Verifícalo con `fotos/esp32-devkitv1-arriba.jpg`.
- **Protoboard MB-102** de 830 puntos. En la foto, el dueño la tiene **vertical**: dos bloques (A–E a la derecha, F–J a la izquierda), filas numeradas de 0 a 60 a lo largo y rieles `− +` a cada lado. **Los rieles están cortados a la mitad**, cerca de la fila 30. Compruébalo con el multímetro (§5.2).
- **Receptor IR suelto con blindaje metálico**, tipo 1838 (VS1838B/HX1838). No es el módulo KY-022. El pinout típico, mirando la bolita con las patas hacia abajo, es **OUT – GND – VCC**. **Confírmalo con una foto de cerca antes de energizar**: invertir VCC y GND puede quemarlo.
- **3 transistores 2N2222A** en cápsula de plástico TO-92. El orden de las patas **varía según el fabricante**: identifícalo con el zócalo **hFE** del multímetro (§5.4).
- **3 LED IR transparentes de 5 mm.** La pata larga es el ánodo (+) y el lado plano es el cátodo (−).
- Resistencias, 3 de cada una: **47 Ω, 100 Ω, 470 Ω y 10 kΩ**. Todavía no se han medido.
- Capacitores: **2 de 100 µF** electrolíticos, con polaridad (la franja marca el −), y **2 cerámicos de 100 nF "104"**, sin polaridad.
- Jumpers macho-macho y macho-hembra.
- Multímetro **DT832**: tiene V DC, Ω, diodo y zócalo hFE. Casi seguro **no tiene pitido de continuidad**: usa Ω 200 o el modo diodo.

## 4. La simulación visual (lo primero que debes hacer)

Crea `docs/guias/protoboard/index.html`, una página **autocontenida** (sin CDN ni Internet) que el dueño abre con doble clic:

- Dibuja la protoboard **exactamente como en `fotos/protoboard-mb102-orientacion.jpg`**: vertical, con los mismos números y letras impresos, en la misma posición y con los colores de los rieles. Que el dueño pueda poner la página al lado de su protoboard y verlas **iguales**.
- Dibuja el ESP32 como en `fotos/esp32-devkitv1-arriba.jpg`, sobre la mesa al lado de la protoboard, con sus etiquetas de pines legibles.
- Muestra un **paso a la vez**, con los botones "Anterior / Siguiente". En cada paso:
  - Resalta en color **los agujeros exactos** (por ejemplo "fila 10, columna A") y deja apagado el resto.
  - Dibuja el componente **como se ve en la realidad**, con sus colores reales: las bandas de las resistencias, el "104" del capacitor, la franja del electrolítico, la bolita del receptor, la cara plana del transistor y la pata larga del LED.
  - Pon un recuadro de **vista lateral o de cerca** del componente que diga hacia dónde mira y qué pata es cuál.
  - Explica **en una frase** qué hace ese componente ("este capacitor es un mini depósito de energía para que el receptor no lea ruido").
  - Pon una **casilla de "¿qué debo ver?"** y, si toca, la **medición con el multímetro** de ese paso.
- Agrega un modo "vista final" con todo el circuito montado.
- Haz **una pestaña por etapa**: Receptor (F1.1) y Emisor (F1.2).
- Pruébala tú mismo en el navegador y saca capturas antes de dársela al dueño.

Usa **pocos agujeros y bien separados**, sin componentes apretados. Pon el receptor cerca de un borde para que "vea" el control.

## 5. Seguridad y pruebas con el multímetro

### 5.1 Reglas de oro (repíteselas al dueño)

1. **Se cablea siempre con el USB desconectado.** Se enchufa solo después de que revises la foto.
2. Nunca unir **3V3 o VIN con GND** directamente: es un cortocircuito.
3. **El receptor va a 3V3**, nunca a VIN. El LED IR es lo **único** que va a VIN (5 V), y siempre a través del transistor y de su resistencia.
4. Revisa la polaridad: receptor, LED, electrolítico (la franja va a −) y transistor.
5. Si algo se calienta, huele raro o la luz roja del ESP32 se apaga: **desenchufa el USB ya**.
6. El ESP32 se apoya sobre madera, nunca sobre metal. No toques las patas con los dedos mojados.
7. Las puntas del multímetro **no tocan dos pines vecinos a la vez**.

### 5.2 Antes de montar, sin corriente

- **Resistencias:** pon el multímetro en Ω, en la escala 2k para 47, 100 y 470, y en la 20k para la de 10k. Mide cada una y escribe el valor. Se acepta ±5 %. Enséñale también el código de colores con la imagen de la simulación.
- **Rieles:** en Ω 200, mete dos jumpers en el mismo riel, uno arriba y otro abajo. Si marca cerca de 0, está unido. Si marca "1" (infinito), está cortado. Así se comprueba el corte de la fila 30.
- **LED IR:** pon el modo diodo, la punta roja en la pata larga y la negra en la corta. Debe marcar unos 1,0–1,2 V. Al revés debe marcar "1".

### 5.3 Con corriente, antes de conectar el receptor

- Enchufa el USB solo con los cables de 3V3 y GND puestos en los rieles.
- Pon el multímetro en **V DC, escala 20 V**. La punta roja va al riel + y la negra al riel −. Debe marcar **unos 3,3 V** (de 3,2 a 3,4).
- Si marca 0 o un valor negativo, los cables están invertidos o en otro riel. **Desenchufa y corrige.**
- Desenchufa y luego pon el receptor.

### 5.4 Transistor 2N2222A (zócalo hFE)

- Pon el selector en **hFE** y prueba el transistor en el lado **NPN** del zócalo, con las 3 patas en E-B-C en distintos órdenes.
- El orden correcto da un número de **100 a 300**. Los incorrectos dan 0 o un número muy bajo.
- Anota cuál pata es E, B y C con la **cara plana mirando hacia el dueño**. Pon ese orden en la simulación.

### 5.5 Con el receptor montado

- Mide entre las patas VCC y GND del receptor: debe marcar unos 3,3 V.
- Mide la pata OUT contra GND **sin pulsar el control**: debe marcar unos 3,3 V, porque la salida está en alto en reposo. Al pulsar el control, el valor baja un poco por un momento.

## 6. Fases para dejarlo funcionando

### F1.1 Receptor: leer el control del aire

1. Arma el receptor según la simulación: OUT a D27, VCC a 3V3, GND a GND y 100 nF entre VCC y GND, muy cerca del receptor.
2. Haz las pruebas de §5.3 y §5.5.
3. Escribe `firmware/tools/capture_ir.py`, un script **comentado** que lee COM9 y guarda cada captura en `firmware/ir-research/captures/AAAA-MM-DD/<boton>-<n>.txt`. Debe preguntar en la terminal qué botón se va a pulsar.
4. El dueño apunta el control al receptor desde unos 30 cm. Para cada botón (Encender, Apagar, 16, 24 y 31 °C, cada modo, cada velocidad, Swing, Turbo, Eco y Sueño), toma **3 capturas**.
5. Resultado esperado: el lector debería mostrar `Protocol : TCL112AC` y un estado decodificado (Power, Mode, Temp, Fan…).
   - Si sale `UNKNOWN`, guarda el **raw** y anótalo.
   - Si hay *overflow*, sube el buffer.
6. Escribe `firmware/ir-research/captures/RESUMEN.md`: qué protocolo es, una tabla de botón → estado decodificado, y si las 3 capturas coinciden.

### F1.2 Emisor: el LED IR con transistor

Circuito: el LED IR **no** se conecta directo al pin, porque el pin del ESP32 no da suficiente corriente.

```
D23 ──[470 Ω]──┬── B (base del 2N2222A)
               │
             [10 kΩ]          VIN (5 V) ──[100 Ω]── ánodo LED IR (pata larga)
               │                                     cátodo LED (pata corta)
GND ───────────┴── E (emisor)                          │
                   C (colector) ───────────────────────┘
100 µF entre VIN (+) y GND (−, la franja), cerca del LED. VIN y GND en el OTRO riel, separado del de 3V3.
```

- Corriente del LED: aproximadamente (5 − 1,3 − 0,2) / 100 ≈ 35 mA, en pulsos. Es seguro. El LED de 47 Ω da más alcance (unos 75 mA en pulsos) y **se prueba solo si 100 Ω no alcanza**.
- **Separa los rieles:** 3V3 en el lado A–E y VIN (5 V) en el lado F–J. Márcalo muy claro en la simulación, porque es el error más fácil de cometer.
- Prueba sin aire acondicionado: el LED IR es invisible al ojo, pero **la cámara del celular lo ve** (mejor la frontal). Al transmitir, debe verse un destello violeta.
- **Prueba de lazo:** con el receptor montado, el ESP32 transmite y su propio receptor debe leer el mismo código.

### F1.3 Firmware de transmisión: `firmware/ir-tx-test/`

- Proyecto PlatformIO con la misma plataforma fijada y `IRremoteESP8266 @ 2.8.6`.
- Usa la clase `IRTcl112Ac` en **GPIO23**.
- Que reciba órdenes por el monitor serie, por ejemplo `on`, `off`, `temp 24`, `mode cool`, `fan auto`, y que imprima lo que envía.
- Plan B: si TCL112AC no enciende el aire, reproduce los **raw** capturados en F1.1 con `sendRaw` a 38 kHz.
- Pon comentarios **en español** en cada bloque, explicando qué hace y por qué, para alguien que nunca programó un microcontrolador.

### F1.4 Prueba con el aire real

- Haz **10 intentos en cada una de 3 posiciones**: el lugar real de montaje, a 1 m y a 3 m.
- Anota cada intento como éxito (pita y cambia) o fallo, y calcula el % de éxito con un **intervalo de Wilson del 95 %**.
- Guarda todo en `docs/experimentos/fase1-transmision.md`.
- **Criterio:** ≥ 9/10 en la posición real. Si no se cumple, cambia la resistencia del LED a 47 Ω o mejora la orientación.

### Después (no ahora)

La Fase 2 (sensores SHT31 y DS18B20, ESPHome y MQTT) necesita piezas que todavía no se compran. Al terminar la F1.4, **para** y deja anotado qué sigue.

## 7. Normas del código

- C++ con Arduino y PlatformIO. Usa nombres en inglés y **comentarios en español** abundantes, pensados para un principiante.
- Cada carpeta de firmware lleva un `README.md` con: qué hace, cómo cargarlo (los comandos exactos), qué se debe ver y qué hacer si falla.
- Los scripts de Python van en `firmware/tools/`, con dependencias mínimas (pyserial).
- Nada de contraseñas ni IP reales.

## 8. Orden de carpetas y documentación

```
firmware/
  hello-esp32/        (Claude, ya hecho)
  ir-research/        (Claude, ya hecho)  + captures/  ← tú
  ir-tx-test/         ← tú
  tools/capture_ir.py ← tú
docs/guias/
  protoboard/index.html  ← tú (simulación)
  fotos/                 ← fotos de referencia (agrega las que mande el dueño, con nombre claro)
docs/experimentos/fase1-transmision.md ← tú
docs/bitacora/codex/AAAA-MM-DD.md      ← tu bitácora, como siempre
```

En la bitácora añade una sección **"Sesión de hardware con el dueño"** con:
- Cada paso que hizo el dueño y la foto con la que lo verificaste.
- Cada medición del multímetro, con su valor.
- Lo que falló y cómo se arregló.
- Qué componente quedó en qué agujero (el montaje final), para que Claude lo pueda revisar sin estar presente.

Actualiza `RESUMEN.md` con el estado de T7.

## 9. Revisión de Claude del trabajo previo (2026-12-15, rápida)

- Pruebas ejecutadas:
  - `backend`: 8 aprobadas.
  - `data-science`: 15 aprobadas.
  - `app`: 8 aprobadas con Vitest, y `tsc --noEmit` sin errores.
- No encontré secretos ni IP reales en el código.
- Pendiente para la revisión completa (la hará Claude más adelante):
  - Leer el diff entero.
  - `.codex-attachments/` debe ir al `.gitignore`.
  - Los cambios en `firmware/esphome/secrets.yaml.example`.
  - El borrador `brisa.yaml` (T6).
- **No arregles nada de esto ahora**: concéntrate en la T7.
