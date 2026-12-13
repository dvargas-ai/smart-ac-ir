# Auditoría técnica independiente — Prototipo de climatización inteligente

**Versión:** 1.0 · **Fecha:** 2026-12-12 · **Revisor:** Claude (segunda opinión sobre la planificación hecha con ChatGPT)
**Documento auditado:** [`docs/contexto/Contexto_Prototipo_Climatizacion_Claude.md`](../contexto/Contexto_Prototipo_Climatizacion_Claude.md)

> **Cómo leer esto.** Marco cada afirmación con su nivel de certeza:
> ✅ **Verificable en ficha/documentación oficial** (dato que conozco de la hoja de datos o la doc; aun así revisa la variante que compres).
> ⚠️ **Probable, pero verificar** (comportamiento reportado por la comunidad, o depende de la variante o versión).
> ❓ **Desconocido** (no tengo la ficha o la variante exacta; no relleno el vacío).
> En esta sesión **no navegué por internet**: los precios son los del documento (históricos) o estimaciones marcadas como tales. No he contactado tiendas.

---

## 0. Resumen ejecutivo (lee esto si solo lees una cosa)

**El proyecto es viable y es un buen proyecto de portafolio, pero el plan actual tiene el orden de riesgos invertido y una pieza que sobra.** Mis cinco cambios principales:

1. **Quita la batería del alcance (no solo "posponer").** Si se va la luz, el aire acondicionado también se apaga y el router probablemente también: una batería no le da al sistema su función principal (controlar el aire). A cambio añade el mayor riesgo físico del proyecto (una LiPo de 5 Ah cargándose en tu dormitorio), el IP5306 no es un *power-path* real, y el ESP32 con Wi-Fi siempre activo apenas llegaría a ~1 día. Esto elimina ~7 piezas de la BOM y toda la fase 4. Detalle en §3.5.
2. **Lo primero que se valida es el protocolo IR, no la placa.** Es el único riesgo que puede tumbar el proyecto. Se puede validar con ~USD 15 de componentes (ESP32 + receptor) en una tarde, usando `IRrecvDumpV2` de IRremoteESP8266, que identifica automáticamente más de 100 protocolos de aires y muestra el estado decodificado. Si tienes acceso a un teléfono Xiaomi/Redmi/Poco con emisor IR, puedes hacer una prueba preliminar **gratis** (§4.1).
3. **Añade un segundo sensor de temperatura en la salida de aire del split (DS18B20 sumergible, ~USD 3).** Es la mejora de mayor valor por dólar de todo el proyecto: la diferencia entre el aire de salida y el de la habitación permite **inferir cuándo el compresor está encendido**, sin tocar la red eléctrica. Eso da (a) confirmación física de que el aire obedeció la orden, (b) ciclo de trabajo del compresor y (c) una **estimación** de energía. Convierte tu proyecto de "control remoto con gráficas" en uno de *soft sensing* / modelado físico. Reutiliza las resistencias de 4,7 kΩ que ya ibas a comprar.
4. **Simplifica el stack:** ESPHome (firmware) + MQTT (Mosquitto) + FastAPI + SQLite + **PWA web** en lugar de React Native, y **ntfy** para notificaciones. React Native/Expo es un proyecto en sí mismo y no aporta nada a tu perfil de datos. Los horarios básicos deben ejecutarse **en el propio ESP32** para que el control funcione con la laptop apagada.
5. **Empieza a registrar datos lo antes posible** (en cuanto el sensor funcione, incluso antes de que el IR o la app estén listos) y **construye un simulador térmico** de la habitación desde ya, para desarrollar el pipeline, la API y la app mientras esperas el hardware. El ML necesita semanas de datos reales: el reloj de datos debe arrancar en la semana 2, no en la 10.

**Qué comprar primero:** solo la "BOM mínima de validación" de §2.3 (≈ USD 40–55 incluyendo multímetro). **Nada** de batería, cargador, interruptor ni conectores de potencia.

---

## 1. Veredicto de viabilidad y riesgos

### 1.1 Qué puede hacer cada quien

| Tarea | Tú solo (principiante) | Con revisión de tu compañero de Mecatrónica | No intentar todavía |
|---|---|---|---|
| Montaje en protoboard alimentado por USB (≈ 15 conexiones, todas ≤ 5 V) | ✅ siguiendo la tabla de conexiones de §3.3 | Revisión visual **antes** del primer encendido (5 min) | — |
| Soldar los pines del SHT31 (si no vienen soldados) | Puedes aprender, es una soldadura fácil | ✅ lo ideal para la primera vez | — |
| Firmware ESPHome, backend, app, datos, ML | ✅ es tu zona | — | — |
| Captura y análisis de protocolo IR | ✅ | — | — |
| Versión en placa perforada (perfboard) soldada | Con práctica | ✅ | — |
| Diseño de PCB en KiCad | Puedes dibujarla | ✅ revisión de esquema y layout obligatoria | Fabricar antes de tener el prototipo estable ≥ 2 semanas |
| Batería LiPo / cargador | — | — | ❌ fuera de alcance (§3.5) |
| Medir consumo eléctrico real del aire | — | — | ❌ requiere electricista cualificado (220 V); solo con equipo comercial instalado por profesional |
| Abrir la unidad interior o introducir el sensor dentro de ella | — | — | ❌ el sensor de salida se fija **por fuera** de las rejillas |

### 1.2 Matriz de riesgos (gravedad × probabilidad)

| # | Riesgo | Gravedad | Probabilidad | Mitigación | ¿Bloquea compras? |
|---|---|---|---|---|---|
| R1 | El protocolo IR no es TCL112AC ni otro soportado | Alta (sin IR no hay proyecto) | ~~Media~~ **Baja (2026-12-13):** un celular con IR y perfil TCL controla el aire ⚠️ | `IRrecvDumpV2` primero; si es desconocido, captura *raw* y reproducción de estados fijos (funciona aunque no se decodifique); análisis de bits | **Sí**: valida antes de comprar cualquier cosa no esencial |
| R2 | Incendio/daño por batería LiPo en dormitorio | Muy alta | Baja-media | **Eliminar la batería** | Sí (no comprarla) |
| R3 | Señal de 5 V hacia un GPIO (quema el ESP32) | Alta | Media en principiantes | Receptor IR y sensores a 3,3 V; checklist con multímetro antes de energizar | No |
| R4 | Doble alimentación USB + VIN (corrientes de retorno) | Media | Media | Solo USB en la v1; nada conectado a VIN salvo el driver IR, que **consume** de ese pin, no lo alimenta | No |
| R5 | Datos sesgados: el sensor mide el calor del ESP32 o el chorro del aire | Media (arruina el ML en silencio) | **Alta** | SHT31 en cable de 20–30 cm, fuera de la caja y del chorro; prueba de autocalentamiento (§7.2) | No |
| R6 | Muy pocos datos/episodios para ML | Media | **Alta** | Registrar desde la semana 2; diseño de experimentos; modelos simples; simulador | No |
| R7 | *Scope creep* (voz, LLM, batería, RN, PCB…) y abandono | Alta | **Alta** | MVP explícito (§5.1) y criterios de salida por fase | No |
| R8 | Automatización causa ciclos cortos del compresor | Media | Baja-media | Tiempos mínimos encendido/apagado (≥ 3–5 min), modo recomendación antes que acción | No |
| R9 | Red Wi-Fi solo 5 GHz o con *band steering* agresivo | Media | Baja-media | Comprobar que el router emite en **2,4 GHz** (el ESP32 clásico no usa 5 GHz) ✅ | **Sí**: compruébalo hoy, cuesta cero |
| R10 | Dependencia de la laptop 24/7 | Media | Alta si no se planifica | Horarios en el ESP32; servidor de bajo consumo más adelante (§5.4) | No |
| R11 | ~~El aire es *inverter*~~ **Resuelto (2026-12-12): no es inverter**; el compresor cicla on/off | — | — | El *soft sensor* de ciclo de trabajo aplica directamente. Etiqueta: 3,516 kW, EER 3,25, 5,1 A, 541 kWh/año declarados (ver `media/fotos/equipo/`) | No |
| R12 | Privacidad: los datos de temperatura revelan ocupación y rutinas | Media | Media | Publicar datos con desplazamiento temporal/agregados; nunca audio ni ubicación | No |

### 1.3 Bloqueos antes de comprar (costo cero, hazlos esta semana)

1. Confirmar que tu Wi-Fi tiene **2,4 GHz** (R9).
2. Fotografiar el mando por delante y por detrás (modelo y código) y la etiqueta de la **unidad exterior** (¿dice "Inverter"?) → guardar en `media/fotos/equipo/`.
3. Si alguien de tu entorno tiene un teléfono con emisor IR (muchos Xiaomi/Redmi/Poco): app de mando universal → perfil "TCL" o "Longtime" → ¿responde el aire? Si responde, la probabilidad de que TCL112AC funcione sube mucho (no es prueba definitiva) ⚠️.
4. Decidir que la v1 es **solo USB** (este documento lo recomienda).

---

## 2. Auditoría componente por componente

### 2.1 Decisiones por pieza

| Pieza original | Decisión | Motivo |
|---|---|---|
| ESP32 DevKit V1 30 pines (ESP-WROOM-32, CP2102) | **Conservar** | Es el ESP32 con más documentación, soporte completo en ESPHome e IRremoteESP8266, periférico RMT ideal para IR ✅. La variante USB-C es aceptable; verifica que el chip USB tenga driver para Windows (CP2102 o CH340/CH9102) y que el cable sea **de datos**. Un ESP32-C3/S3 no aporta nada aquí y tiene menos ejemplos. |
| GY-SHT31-D | **Conservar** (o SHT40/SHT45 si está más barato) | Precisión típica ±0,2–0,3 °C ✅, adecuada para modelar. Evita DHT11/DHT22 y AHT10 (peor estabilidad). El módulo GY-SHT31-D suele traer **ya** resistencias pull-up de I²C ⚠️ (verifica con multímetro: ~10 kΩ entre SDA y VIN) → no hacen falta las de 4,7 kΩ para I²C. |
| KY-022 (receptor 38 kHz) | **Conservar**, alimentado a **3,3 V** | El receptor tipo 1838 funciona de ~2,7 a 5,5 V ⚠️ (según fabricante del clon). A 3,3 V su salida es compatible con el GPIO. Si lo alimentas a 5 V, la salida puede llegar a 5 V → riesgo R3. TSOP38238 (Vishay) es mejor documentado si lo encuentras al mismo precio. El orden de pines del KY-022 varía entre fabricantes: verifícalo (§3.4). |
| KY-005 (emisor en módulo) | **Quitar** | Redundante con el driver amplificado. Conectado directo al GPIO da poco alcance (corriente limitada a ~10–20 mA) y algunos módulos no traen resistencia. Si quieres un "emisor de prueba", un TSAL6200 extra es más útil. |
| TSAL6200 × 3 | **Conservar, cantidad 2** (1 + 1 repuesto) | IF continua 100 mA, pico 200 mA (tp/T = 0,5, tp = 100 µs), ángulo de media intensidad ±17°, 940 nm ✅. Si no lo encuentras: cualquier LED IR de 940 nm, 5 mm, **con ficha** que indique IF ≥ 100 mA. Evita LEDs IR "genéricos" sin datos. |
| PN2222A × 3 | **Conservar, cantidad 3** (son centavos) | Suficiente para ~70–100 mA con margen enorme (IC máx. 600 mA–1 A según fabricante ✅). ⚠️ **Trampa de pinout:** PN2222A (onsemi/Fairchild) suele ser **E-B-C** mirando la cara plana; P2N2222A es **C-B-E**. Mídelo siempre (§3.4). Un MOSFET lógico no simplifica nada aquí: los de montaje superficial (AO3400) no entran en protoboard y los TO-220 típicos (IRLZ44N) no están bien caracterizados a 3,3 V de puerta. **No cambiar.** |
| LED verde y rojo × 2 c/u | **Conservar 1 c/u** (+1 repuesto opcional) | Útiles para estado. Ojo: un LED "verde puro" (InGaN) tiene Vf ≈ 3 V y apenas enciende a 3,3 V con 330 Ω; el verde clásico (Vf ≈ 2,1 V) funciona bien. |
| Pulsador 6×6 × 2 | **Opcional** | La DevKit ya trae el botón **BOOT (GPIO0)**, utilizable como botón de usuario después del arranque ✅. Para el MVP no hace falta. Si lo compras, no necesita resistencia: usa el pull-up interno del GPIO32 ✅. |
| 47 Ω 1/2 W × 5 | **Conservar, 1/4 W basta**, cantidad 3 | Ver cálculo §3.2: ~0,25 W solo en el peor caso de encendido continuo; con modulación la media es < 0,05 W. Si ya tienes 1/2 W, sirve. |
| 470 Ω × 5 | **Conservar** | Resistencia de base del transistor. |
| 330 Ω × 5 | **Conservar** | LEDs indicadores. |
| 10 kΩ 1 % × 5 | **Conservar como 10 kΩ normales** | Ya no para la batería; ahora como **pull-down de base** del transistor (evita que el LED IR se active durante el arranque) y usos generales. |
| 4,7 kΩ × 5 | **Conservar, cambia el uso** | Pull-up del bus 1-Wire del **DS18B20** (nuevo). No para I²C. |
| 100 nF × 5 | **Conservar** | Desacoplo del receptor IR y del DS18B20 cerca del sensor. |
| 100 µF 16 V × 3 | **Conservar, cantidad 2** | Reserva local de corriente para los pulsos del LED IR, junto al driver. |
| 470 µF 16 V × 2 | **Quitar** | Solo tenía sentido con la batería. |
| IP5306, LiPo 5.000 mAh, conector JST-PH, interruptor SPST, cable 22 AWG rojo/negro, termorretráctil | **Quitar del proyecto** | §3.5. El termorretráctil volverá a ser útil para el cable del DS18B20 y la versión soldada; cómpralo entonces. |
| Adaptador USB 5 V / 2 A | **Conservar como "verificar si ya tienes"** | El sistema consume < 300 mA en picos ⚠️ (Wi-Fi ~ 240 mA pico + LED IR ~ 70 mA). Cualquier cargador de teléfono de calidad de 5 V / 1 A o más sirve. Evita los genéricos sin marca. |
| Cable USB de datos × 1–2 | **Conservar 1** (+1 si es barato) | Muchos cables solo cargan: si Windows no detecta el puerto COM, prueba otro cable antes de culpar a la placa. |
| Protoboard 830 puntos | **Conservar, cantidad 2** | Una DevKit de 30 pines en una sola protoboard de 830 deja **solo una fila libre** por lado. Truco estándar: dos protoboards lado a lado y la DevKit montada a caballo entre ambas. |
| Jumpers M-M y M-H, 20 cm | **Conservar**, paquetes de 40 si es más barato | M-H para llevar el SHT31 fuera de la protoboard. |
| UTP CAT5e sólido 24 AWG | **Conservar 1–2 m** | Excelente para puentes cortos **y** para el cable del sensor SHT31 (par trenzado para SDA/GND y SCL/3V3). |
| Tira de pines macho | **Conservar** (centavos) | Por si el SHT31 o el DS18B20 la necesitan. |
| Multímetro DT830B | **Conservar** (imprescindible) | Continuidad, voltajes, prueba de diodo para identificar pines del transistor y polaridad de LED. |
| Pelacables y alicate de corte | **Conservar** | — |
| Medidor USB V/A | **Conservar** (recomendado) | Mide el consumo real del dispositivo: dato para tu documentación y para cualquier decisión futura de alimentación. |
| Shield de borneras ESP32 | **Posponer** | Útil en la versión permanente; en protoboard no hace falta. |
| **NUEVO: DS18B20 sumergible (encapsulado de acero, cable 1–3 m)** | **Añadir** (1, o 2 si es muy barato) | Sensor de temperatura del **aire de salida** del split. Base del *soft sensor* del compresor (§6). 1-Wire, 3,0–5,5 V ✅, resolución 0,0625 °C ✅ (precisión ±0,5 °C, suficiente para medir *diferencias*). Ojo con falsificaciones: algunos clones fallan en modo parásito → usa **alimentación de 3 cables**, no parásita. |
| **NUEVO (opcional): kit básico de soldadura** | **Opcional** | Saber soldar THT es una habilidad de un fin de semana y te da independencia para la perfboard y la PCB. Tu compañero puede enseñarte. |

### 2.2 Piezas faltantes que el plan no tenía

- **Resistencia pull-down de base (10 kΩ).** Sin ella, durante el reinicio el GPIO queda flotante y el LED IR puede quedarse encendido o emitir ruido.
- **Condensador de reserva junto al LED IR (100 µF)** y **100 nF junto al receptor IR**. Las hojas de datos de los receptores Vishay recomiendan filtrar la alimentación ✅.
- **Segundo sensor de temperatura (DS18B20)** y su pull-up de 4,7 kΩ.
- **Cinta de doble cara / bridas** para fijar el sensor por fuera de la rejilla del split.

### 2.3 BOM corregida

La versión editable está en [`hardware/bom/bom_v1_usb.csv`](../../hardware/bom/bom_v1_usb.csv). Resumen:

**A. Compra inmediata: validación IR + prototipo USB**

| Cant. | Pieza | Especificación | Precio de referencia (USD) | Fuente del precio |
|---:|---|---|---:|---|
| 1 | ESP32 DevKit V1 | ESP-WROOM-32, 30 pines, CP2102/CH340, USB-C o micro-USB | 9,95 | Doc. contexto (histórico) |
| 1 | Receptor IR | KY-022 o VS1838B/TSOP38238, 38 kHz | 2,50 | Doc. contexto (histórico) |
| 2 | LED IR | TSAL6200 940 nm 5 mm, o equivalente con ficha (IF ≥ 100 mA) | ~0,50–1,50 c/u | Estimado, verificar |
| 3 | Transistor | PN2222A TO-92 | ~0,15 c/u | Estimado, verificar |
| 3+3+3+5+5 | Resistencias 1/4 W | 47 Ω, 470 Ω, 330 Ω, 10 kΩ, 4,7 kΩ | ~1,00 total | Estimado, verificar |
| 2 + 5 | Condensadores | 100 µF 16 V electrolítico; 100 nF cerámico | ~0,80 total | Estimado, verificar |
| 1 + 1 | LED 5 mm | rojo + verde (Vf ≈ 2 V) | ~0,20 total | Estimado, verificar |
| 2 | Protoboard | 830 puntos MB-102 | 2,59–4,50 c/u | Doc. contexto (histórico) |
| 1 + 1 | Jumpers | M-M y M-H 20 cm (paquete) | 1,00–1,50 c/u | Doc. contexto (histórico) |
| 1 | Cable USB | De **datos**, conector según placa | ~2–3 | Estimado, verificar |
| 1 | Multímetro | DT830B o similar | 6,50 | Doc. contexto (histórico) |
| — | Pelacables, alicate de corte | — | ~5–8 | Estimado, verificar |

Subtotal de validación IR sin sensores: **≈ USD 30–40** (incluyendo multímetro y herramientas).

**B. Compra inmediata (misma orden): sensores para datos**

| Cant. | Pieza | Precio de referencia (USD) | Fuente |
|---:|---|---:|---|
| 1 | GY-SHT31-D (o SHT40) | 8,50 | Doc. contexto (histórico) |
| 1 | DS18B20 sumergible, cable ≥ 1 m (ideal 2–3 m) | ~2,50–4,00 | Estimado, verificar |
| 1–2 m | UTP CAT5e sólido | ~0,50–1,00 | Estimado, verificar |
| 1 | Medidor USB V/A | ~5–8 | Estimado, verificar |

**Total A + B ≈ USD 45–60.** Más barato que el rango anterior de 46–97 y con más valor para datos.

**C. Condicionada (solo después de pasar la Fase 2)**: shield de borneras o perfboard + regletas hembra, conectores JST-XH, kit de soldadura, termorretráctil, filamento para carcasa.

**D. Eliminada:** KY-005, IP5306, LiPo, JST-PH, interruptor, 470 µF, cable 22 AWG para potencia.

---

## 3. Diseño electrónico (etapa USB)

### 3.1 Esquema lógico

```text
                USB 5 V (del PC o cargador)
                      │
               ┌──────┴───────────────────────────────┐
               │      ESP32 DevKit V1                 │
               │  VIN/5V ●──────────┬─────────────┐   │
               │                    │ +           │   │
               │                  100µF         47Ω   │
               │                    │ −           │   │
               │                   GND         ┌──┴─┐ │
               │                               │ ▼  │ TSAL6200 (ánodo arriba)
               │                               └──┬─┘ │
               │                                  │C  │
               │  GPIO23 ●──470Ω──┬────────────B─(PN2222A)
               │                 10kΩ             │E  │
               │                  │               │   │
               │                 GND             GND  │
               │                                      │
               │  3V3 ●──┬── SHT31 VIN ── SDA→GPIO21, SCL→GPIO22
               │         ├── KY-022 VCC (+100nF a GND) ── OUT→GPIO27
               │         └── 4,7kΩ ──┐
               │  GPIO4  ●───────────┴── DS18B20 DATA (amarillo)
               │                         DS18B20 VDD (rojo)→3V3, GND (negro)→GND
               │  GPIO25 ●──330Ω── LED verde ── GND
               │  GPIO26 ●──330Ω── LED rojo  ── GND
               │  GPIO0 (botón BOOT integrado) o GPIO32 ── pulsador ── GND
               └──────────────────────────────────────┘
```

**Cambios respecto a la propuesta anterior:** GPIO34 (batería) desaparece; se añade **GPIO4 para el DS18B20**. GPIO4, 21, 22, 23, 25, 26, 27 y 32 no son pines de arranque (*strapping*): los de arranque del ESP32 son 0, 2, 5, 12 y 15 ✅. GPIO27 y GPIO23 son válidos para RMT ✅.

### 3.2 Cálculos del driver IR

Datos: alimentación del LED desde el pin 5V/VIN (≈ 4,7–5,0 V cuando la placa está en USB, porque muchas DevKit tienen un diodo entre VBUS y VIN ⚠️), Vf del TSAL6200 ≈ 1,35 V a 100 mA ✅, VCE(sat) del PN2222A ≈ 0,2–0,3 V.

**Resistencia del LED (colector):**

- Con 47 Ω: I = (4,8 − 1,35 − 0,25) / 47 ≈ **68 mA** de pico.
- Con 33 Ω: ≈ 97 mA.

**Recomiendo mantener 47 Ω por una razón que el plan anterior no mencionaba: es *seguro ante fallos*.** Si un bug del firmware deja el GPIO en alto, el LED queda encendido en continuo a ~68 mA, por debajo de los 100 mA continuos de la ficha ✅. Con 33 Ω quedaría justo en el límite. 68 mA de pico modulados a 38 kHz alcanzan sin problema 4–6 m con línea de vista ⚠️ (verificar en tu habitación). Solo si el alcance falla, prueba 33 Ω o dos LEDs en serie (desde 5 V: R ≈ (4,8 − 2,7 − 0,25) / 0,07 ≈ 27 Ω) para cubrir más ángulo.

**Potencia en la resistencia:** peor caso continuo 0,068² × 47 ≈ 0,22 W → 1/4 W está al límite en el peor caso; 1/2 W da holgura (aquí el plan anterior tenía razón). En operación normal (portadora con ciclo útil 33–50 % y tramas de < 200 ms) la media es < 0,05 W.

**Resistencia de base:** para saturar con seguridad se usa IB ≈ IC / 10–20 → 3,5–7 mA.
IB = (3,3 − 0,8) / 470 ≈ **5,3 mA** ✅ (el ESP32 entrega por defecto ~20 mA por GPIO; máximo absoluto 40 mA ✅). Con 330 Ω serían 7,6 mA: también válido. **Mantener 470 Ω.**

**Pull-down de base:** 10 kΩ entre base y GND. Roba 0,08 mA, insignificante.

### 3.3 Tabla de conexiones (preliminar — confirmar con las piezas reales)

| # | Desde | Hasta | Notas / cómo verificar |
|---|---|---|---|
| 1 | ESP32 GND | Riel azul (−) de ambas protoboards | Algunos rieles MB-102 están **partidos a la mitad**: comprueba continuidad extremo a extremo |
| 2 | ESP32 3V3 | Riel rojo (+) de 3,3 V | **Nunca** conectar el riel de 3,3 V con el de 5 V |
| 3 | ESP32 VIN/5V | Fila independiente "5V" | Solo para el LED IR |
| 4 | SHT31 VIN / GND / SDA / SCL | 3V3 / GND / GPIO21 / GPIO22 | Por cable de 20–30 cm |
| 5 | KY-022 VCC / GND / OUT | 3V3 / GND / GPIO27 | El orden de pines varía: verificar serigrafía (S = señal, + = VCC, − = GND) |
| 6 | 100 nF | Entre VCC y GND del receptor, lo más cerca posible | Sin polaridad |
| 7 | GPIO23 | 470 Ω → base del PN2222A | — |
| 8 | 10 kΩ | Base → GND | — |
| 9 | Emisor PN2222A | GND | — |
| 10 | Colector PN2222A | Cátodo del TSAL6200 (pata corta, lado plano) | — |
| 11 | Ánodo del TSAL6200 (pata larga) | 47 Ω → fila 5V | — |
| 12 | 100 µF | + a fila 5V, − a GND, junto al LED | **Polaridad**: franja blanca = negativo |
| 13 | DS18B20 rojo / negro / amarillo | 3V3 / GND / GPIO4 | Colores habituales, **verificar** con la ficha del vendedor |
| 14 | 4,7 kΩ | GPIO4 → 3V3 | Pull-up 1-Wire |
| 15 | GPIO25 → 330 Ω → ánodo LED verde; cátodo → GND | — | — |
| 16 | GPIO26 → 330 Ω → ánodo LED rojo; cátodo → GND | — | — |

### 3.4 Procedimiento de prueba paso a paso (para quien no sabe electrónica)

**Antes de conectar nada a la placa:**

1. **Transistor:** multímetro en modo diodo (símbolo ▶|). Busca la pata que, con la punta roja, marca ~0,6–0,7 V hacia **las otras dos**: esa es la **base**. Entre base-emisor suele marcar unas centésimas más que base-colector. Anota el orden real en `hardware/pruebas/`.
2. **LED IR:** modo diodo, rojo al ánodo (pata larga) → debe marcar ~1,0–1,2 V. Al revés: nada.
3. **Protoboard:** modo continuidad, comprueba que cada riel conduce de extremo a extremo.

**Montaje por etapas (cada etapa: montar → revisar → energizar → medir → probar):**

4. **Etapa 0 — solo la placa.** Conecta USB. Mide 3V3–GND (≈ 3,3 V) y VIN–GND (≈ 4,7–5 V). Carga un programa vacío. Si no aparece el puerto COM: cable de datos y driver CP210x/CH340.
5. **Etapa 1 — receptor IR.** Monta filas 1, 2, 5, 6. Desconectado del USB, mide que la salida del receptor **no** esté conectada a 5 V. Carga `IRrecvDumpV2` (§4.2). Pulsa el mando: deben aparecer tramas.
6. **Etapa 2 — emisor IR.** Monta filas 3, 7–12. Antes de energizar, que tu compañero revise (5 min). Prueba con la **cámara del teléfono** (la frontal suele ver el IR): el LED parpadea en violeta al transmitir.
   Medición de corriente: con un programa de prueba que ponga GPIO23 en alto **3 segundos**, mide la tensión en la resistencia de 47 Ω: I = V / 47 → debe dar ~60–75 mA. Si da > 100 mA, algo está mal: desconecta.
7. **Etapa 3 — sensores.** SHT31 y DS18B20. Verifica en el log lecturas coherentes (± 1 °C entre ambos estando juntos en el mismo sitio, tras 15 min).
8. **Etapa 4 — LEDs y botón.**
9. **Prueba térmica:** tras 1 h encendido, toca el transistor y la resistencia de 47 Ω: tibios como mucho.

**Cuándo acudir al compañero:** antes de energizar la Etapa 2; para soldar los pines del SHT31; para la versión en perfboard; y siempre que algo se caliente o huela.

### 3.5 Batería: por qué la quito del proyecto (no solo la pospongo)

1. **No aporta la función principal.** Si hay apagón, el aire acondicionado no funciona. El router probablemente tampoco. Mantener vivo el ESP32 solo permitiría seguir registrando la temperatura durante el corte (valor menor: puedes registrar los apagones de otra forma, como hueco en los datos + marca de reinicio).
2. **Autonomía irreal sin sacrificar la función.** ESP32 con Wi-Fi siempre conectado + DevKit (LED de encendido, regulador AMS1117, chip USB) consume del orden de 80–150 mA de media ⚠️ (medir con el medidor USB). Con 5 Ah y 85 % de eficiencia eso da ~21–39 h, y menos con la degradación. El *deep sleep* rompe la capacidad de recibir órdenes al instante.
3. **IP5306:** ⚠️ comportamientos ampliamente reportados del chip genérico: se apaga solo si la carga baja de ~50 mA durante unos segundos (el ESP32 en *modem sleep* puede quedar por debajo) y la salida se interrumpe brevemente al conectar o desconectar el cargador, reiniciando el ESP32. Es decir, **no es un *power-path*/UPS**, como ya sospechaba el plan anterior. Verificable solo con el módulo concreto.
4. **Riesgo:** una LiPo de 5 Ah de procedencia dudosa, cargándose en un dormitorio, es el único riesgo del proyecto con consecuencias graves para personas.

**Si en el futuro quieres registrar durante apagones** (que en Ecuador son relevantes), la solución segura y barata es comercial: un **power bank de marca con carga *pass-through*** o un mini-UPS de 5 V para router + dispositivo. Se compra, se prueba con el medidor USB, y no se diseña nada. El ADC y el divisor de 10 kΩ desaparecen con la batería.

---

## 4. Compatibilidad IR

### 4.1 Qué sabemos y qué no

- **TCL112AC** está implementado en IRremoteESP8266 (clase `IRTcl112Ac`, trama de 112 bits = 14 bytes con checksum) ✅ y en ESPHome como `climate: platform: tcl112` ✅. Que el fabricante sea TCL **lo hace candidato, no compatible**: las marcas usan varios protocolos y los OEM a veces reutilizan mandos de terceros. ❓
- Alternativas que IRremoteESP8266 también decodifica y que aparecen en equipos de marcas blancas: TCL96AC, Coolix (Midea), Gree, Kelvinator, etc. **No hay que adivinar:** `IRrecvDumpV2` prueba todos los decodificadores automáticamente.
- Casi todos los mandos de aire envían **el estado completo** en cada pulsación ✅. Consecuencia buena: cada orden enviada es naturalmente **idempotente** (reenviar "frío, 24 °C, ventilador auto" produce el mismo estado). Consecuencia: grabar "un código por botón" no basta; hay que poder **construir** la trama.

### 4.2 Método reproducible

1. **Herramienta:** PlatformIO (VS Code) con IRremoteESP8266, ejemplo `IRrecvDumpV2`. Ajustes: `kRecvPin = 27`, `kCaptureBufferSize = 1024`, `kTimeout = 50` (ms, recomendado para aires en el propio ejemplo), `kTolerance = 25`.
   ⚠️ Históricamente hubo incompatibilidades de IRremoteESP8266 con el *core* Arduino-ESP32 3.x. Si no compila, fija en `platformio.ini` una plataforma `espressif32` basada en el core 2.0.x. Verifica el estado actual del repositorio antes de empezar.
   (ESPHome también puede volcar señales con `remote_receiver: dump: all`, pero decodifica muchos menos protocolos de aires. Para **identificar**, IRremoteESP8266 es superior; para el **firmware final**, ESPHome es más cómodo. Por eso son dos etapas.)
2. **Protocolo de captura:** mando a 20–50 cm, sin luz solar directa. Para cada botón: anota **qué muestra la pantalla del mando** antes y después, pulsa **5 veces**, guarda la salida en `firmware/ir-research/captures/AAAA-MM-DD_<boton>_<estado>.txt`.
3. **Si decodifica como TCL112AC (u otro):** el volcado incluye una descripción tipo `Power: On, Mode: Cool, Temp: 24C, Fan: Auto…`. Compara campo por campo con la pantalla del mando → **matriz de verificación de decodificación**.
4. **Si sale `UNKNOWN`:** guarda las capturas *raw*. Análisis en Python (`data-science/notebooks/01_ir_protocol_analysis.ipynb`): convertir tiempos a bits, alinear tramas, hacer *diff* entre capturas que difieren en un solo parámetro (24 °C vs 25 °C), inferir campos y checksum (suma de bytes, XOR…). Esto, por cierto, es un excelente artefacto de análisis de datos para tu portafolio. Plan B mientras tanto: reproducir las tramas *raw* de **un conjunto fijo de estados** (p. ej., 6 temperaturas × 2 ventiladores en frío + apagado): funciona aunque no entiendas el protocolo.
5. **Prueba de transmisión:** con el mismo protocolo (clase `IRac` o `IRTcl112Ac`), envía estados y anota si el aire **pita** y cambia. Prueba diseñada, no anecdótica: por cada comando prioritario, **10 repeticiones × 3 posiciones** (frente a 3 m, 30° de lado, rebote en pared). Reporta la tasa de éxito con **intervalo de Wilson** (p. ej., "29/30, IC 95 % 83–99 %").
6. **Funciones especiales** (Turbo, Eco, Health, Display, Swing H/V, Mute, Sleep, I Feel): una por una; registra "decodifica / transmite / el aire responde / sin efecto visible". La documentación del mando ya advierte que algunas dependen del modelo.
7. **I Feel (a investigar):** en algunos protocolos el mando envía su propia temperatura medida para que el aire regule con ella. Si tu protocolo lo admite ❓, tu dispositivo podría enviar la temperatura del SHT31 y que el aire regule según lo que mides a la altura de la cama, no en su retorno a 2 m de altura. Mejora de confort real; verificar en la implementación del protocolo.

### 4.3 Sincronización de estado

Modelo de estados que la app debe mostrar (el plan anterior lo planteó bien; lo concreto):

| Campo | Fuente | Ejemplo |
|---|---|---|
| `desired_state` | Último comando aceptado por el backend | frío 24 °C auto |
| `last_sent` | Confirmación del ESP32 de que transmitió (timestamp) | 21:03:05 |
| `last_remote_observed` | Trama del mando original decodificada por el receptor | frío 23 °C a las 21:10 (origen: mando) |
| `physical_estimate` | **Inferido** del ΔT entre salida y habitación (DS18B20 − SHT31) | "enfriando" / "solo ventilador" / "apagado", con confianza |
| `connectivity` | Último mensaje del ESP32 / LWT de MQTT | en línea, visto hace 12 s |

El receptor solo "oye" el mando si está dentro de su campo de visión: el estado del mando es **evidencia**, no verdad. `physical_estimate` es lo más cercano a una confirmación real que puedes tener sin tocar la electrónica del aire.

---

## 5. Arquitectura de software

### 5.1 MVP vs extras

**MVP (lo que define "funciona"):** encender/apagar, modo frío, temperatura, ventilador; lectura de T/HR de la habitación y del aire de salida; estado de conexión; 2–4 horarios que se ejecutan **en el ESP32**; historial y gráfico de 24 h/7 días; alerta "dispositivo desconectado".
**Fase siguiente:** origen de comando, estado estimado, predicción de tiempo hasta consigna, recomendaciones, notificaciones, reportes semanales.
**Extras (no bloquean nada):** voz/LLM, acceso remoto, funciones especiales, app nativa.

### 5.2 Stack recomendado y comparación

| Capa | Recomendación | Alternativa descartada y por qué |
|---|---|---|
| Identificación IR | PlatformIO + IRremoteESP8266 (`IRrecvDumpV2`) | — |
| Firmware | **ESPHome** con `climate: tcl112` (si el protocolo coincide) + `remote_receiver` para sincronizar con el mando + `sensor` SHT3x y Dallas + `time` SNTP | **C++ propio (PlatformIO + IRac + MQTT + WiFiManager):** más control, pero tendrías que escribir reconexión, OTA, aprovisionamiento Wi-Fi, logs… ESPHome los trae. Pasa a C++ (o a un *external component* de ESPHome) **solo** si el protocolo no está soportado o necesitas funciones que ESPHome no expone (Turbo, Eco…). |
| Comunicación | **MQTT** (componente `mqtt:` de ESPHome) con broker **Mosquitto** | **API nativa de ESPHome:** pensada para Home Assistant; desde Python requiere la librería `aioesphomeapi`, que existe, pero acopla tu backend a un protocolo específico. MQTT es estándar, desacoplado, depurable con `mosquitto_sub`, y aporta *Last Will* para detectar desconexión. **HTTP directo al ESP32:** obliga a sondear y no da eventos. |
| Backend | **Python + FastAPI** + cliente MQTT asíncrono (`aiomqtt`) + **SQLite (modo WAL)** + Pydantic | PostgreSQL/Timescale/InfluxDB: excesivos para ~45 mil filas/mes. Exporta **Parquet** para análisis. |
| Frontend | **PWA web** (React + TypeScript + Vite) servida por el propio backend | **React Native/Expo:** compilación, tiendas, permisos, otro lenguaje de UI. Tu valor está en los datos; una PWA funciona en Android y en la laptop. Si más adelante quieres aprender móvil nativo, es un extra. |
| Notificaciones | **ntfy** (autoalojable, app Android que sobrevive a las restricciones de segundo plano) | Web Push en PWA: exige HTTPS válido y *service worker*; frágil en LAN. FCM: requiere cuenta de Google y app nativa. |
| Acceso remoto (extra) | **Tailscale** (VPN, además da certificados HTTPS para la PWA) | Abrir puertos en el router: **no**. |
| Análisis/ML | pandas, NumPy, scikit-learn, statsmodels, SciPy, lifelines o scikit-survival, MAPIE (*conformal*), pandera (validación de datos) | Redes neuronales/RL: sin datos suficientes ni necesidad (§6.4). |
| Orquestación | `docker compose` (mosquitto, api, ntfy) — opcional en la fase laptop | Kubernetes, etc.: no. |

### 5.3 Flujo y dónde corre cada cosa

```mermaid
flowchart LR
    subgraph Dispositivo[ESP32 · ESPHome]
      IRtx[Emisor IR] ; IRrx[Receptor IR] ; S1[SHT31 habitación] ; S2[DS18B20 salida aire]
      SCH[Horarios locales + límites]
    end
    subgraph Servidor[Laptop → luego servidor de bajo consumo]
      MQ[(Mosquitto)]
      API[FastAPI]
      DB[(SQLite)]
      ML[Jobs de análisis/ML]
      NT[ntfy]
    end
    Phone[PWA en el teléfono] <-->|HTTP/WebSocket LAN| API
    Dispositivo <-->|MQTT Wi-Fi 2,4 GHz| MQ
    MQ <--> API
    API --> DB
    DB --> ML --> API
    API --> NT --> Phone
    IRtx -->|IR| AC[Aire acondicionado]
    Remote[Mando original] -->|IR| IRrx
```

### 5.4 Funcionamiento con la laptop apagada

- **El control no debe depender del servidor.** Los horarios se ejecutan en el ESP32: ESPHome sincroniza la hora por SNTP y puede disparar acciones a una hora. Para horarios **editables desde la app**, el patrón práctico es un número fijo de "ranuras" (p. ej., 4) expuestas como entidades `datetime`/`number`/`switch` con `restore_value` ⚠️ (verifica las capacidades de tu versión de ESPHome): la app las escribe por MQTT y el ESP32 las conserva tras reinicios.
- Los **límites de seguridad** también van en el ESP32: consigna entre 18 y 28 °C, tiempo mínimo entre apagado y encendido ≥ 3–5 min.
- Con el servidor apagado **no hay** registro de datos ni notificaciones. Se acepta y se **marca**: los huecos quedan como `missing` en el dataset, no se interpolan en silencio.
- **Servidor 24/7 más adelante**, en orden de preferencia: (1) un teléfono Android viejo con Termux (consume ~1 W y su batería hace de UPS) ⚠️ experimental; (2) un PC viejo o *thin client* usado; (3) Raspberry Pi (verifica precio local, suele ser caro en Ecuador). Evita la nube para el control: rompe tu requisito de control local.

### 5.5 Contrato de API (borrador)

MQTT (si usas ESPHome, los tópicos los genera ESPHome con `topic_prefix: climate/bedroom`; el backend solo se suscribe y publica):

| Tópico | Dirección | Contenido |
|---|---|---|
| `climate/bedroom/status` | ESP32 → | `online`/`offline` (LWT) |
| `climate/bedroom/sensor/room_temperature/state` | ESP32 → | °C |
| `climate/bedroom/sensor/supply_air_temperature/state` | ESP32 → | °C |
| `climate/bedroom/climate/ac/…/state` y `…/command` | ↔ | modo, consigna, ventilador (formato ESPHome) |

REST (FastAPI, prefijo `/api/v1`):

| Método y ruta | Uso |
|---|---|
| `GET /status` | Estado combinado (los 5 campos de §4.3) |
| `POST /commands` | Cuerpo: `{command_id: uuid, target: {mode, setpoint, fan}, source}`. Valida límites, deduplica por `command_id` (idempotencia), última escritura gana, registra evento. Responde `202` |
| `GET /telemetry?from&to&resolution` | Series para gráficos |
| `GET/POST/DELETE /schedules` | Sincroniza las ranuras con el ESP32 |
| `GET /events` | Bitácora (origen: app/mando/horario/automatización) |
| `GET /predictions/time-to-target?setpoint=24` | Predicción con intervalo |
| `WS /stream` | Actualizaciones en vivo |

Seguridad: un solo usuario, contraseña con hash (argon2/bcrypt) y token de sesión; Mosquitto con usuario/contraseña y escuchando solo en la LAN; secretos en `.env` y `secrets.yaml`, **nunca** en Git (ya configurado en `.gitignore`).

---

## 6. Ciencia de Datos e IA: cómo convertir esto en un proyecto de portafolio fuerte

La idea central: **lo diferenciador no es "usé ML", sino que construiste tus propios datos, los instrumentaste con criterio físico, diseñaste experimentos y validaste modelos honestamente.** Eso es exactamente lo que un entrevistador no ve en los proyectos de Kaggle.

### 6.1 Fundamento de datos (obligatorio, alto valor, bajo riesgo)

- **Dos tablas principales:** `telemetry` (cada 30–60 s: ts UTC, device_id, room_temp, room_rh, supply_temp, rssi, uptime, fw_version, flags de calidad) y `events` (cambios de estado con `source` y `command_id`). Más `episodes` (derivada).
- **Contratos de datos** con Pydantic (ingesta) y **pandera** (validación por lote): rangos físicos, saltos imposibles, sensores congelados (varianza cero durante 30 min), reloj desincronizado.
- **Reporte automático de calidad diario:** % de completitud, huecos, reinicios del ESP32, deriva entre sensores.
- **Variables externas:** temperatura y humedad exteriores de **Open-Meteo** (API gratuita, sin clave, con históricos y pronóstico) para las coordenadas de Milagro. Fuente identificada y reproducible.
- **Variables derivadas físicas:** punto de rocío, índice de calor, ΔT salida-habitación, tasa de enfriamiento (°C/min).
- **Ficha del dataset (*datasheet for datasets*)** y versionado: instantáneas Parquet fechadas con hash. DVC es opcional; no hace falta al principio.
- **Datos sintéticos claramente separados** (`data/synthetic/`), generados por el simulador de §6.3.

### 6.2 Casos de uso priorizados

| Prio | Caso | Por qué vale | Datos necesarios | Esfuerzo |
|---|---|---|---|---|
| **1** | ***Soft sensor* del compresor** (encendido/apagado) a partir de ΔT salida-habitación | Única forma de saber lo que hace el aire sin tocar la red. Da confirmación de órdenes, ciclo de trabajo y estimación de energía | 2–3 semanas + sesiones etiquetadas | Bajo-medio |
| **2** | **Modelo térmico de caja gris (RC)** de la habitación | Interpretable (constante de tiempo, capacidad de enfriamiento efectiva), funciona con pocos datos, permite simular y comparar contra modelos de caja negra | 3–4 semanas de episodios + T exterior | Medio |
| **3** | **Tiempo hasta la consigna con análisis de supervivencia** | Los episodios que no llegan a la consigna son **censurados por la derecha**; tratarlos como "datos faltantes" o descartarlos sesga el modelo. Pocos proyectos estudiantiles lo hacen bien | ≥ 40–60 episodios | Medio |
| **4** | **Pre-enfriamiento recomendado con intervalos calibrados** (*conformal prediction*) | "Enciende a las 21:35 para tener 24 °C a las 22:00 (80 % de las veces llega entre 21:52 y 22:06)". Útil de verdad y muestra cuantificación de incertidumbre | Sale de 2 y 3 | Bajo, una vez hecho lo anterior |
| **5** | **Detección de fallos basada en modelo** | Los residuales del modelo RC delatan una ventana abierta, un rendimiento degradado o un **filtro sucio** (enfriamiento más lento semana a semana). **Experimento natural:** limpiar el filtro y medir el cambio | Meses, pero crece solo | Bajo-medio |
| **6** | **Experimento controlado de confort nocturno** | Diseño cruzado aleatorizado: cada noche se sortea una estrategia (p. ej., 24 °C fijo vs 23 → 25 °C escalonado). Medidas: valoración de sueño 1–5 por la mañana y ciclo de trabajo estimado. Análisis con tamaños de efecto e IC por *bootstrap*. Pura ciencia de datos experimental | ~30 noches | Bajo |
| 7 | Preferencias del usuario | Con un solo usuario hay pocas interacciones: empezar con reglas + registrar aceptación de recomendaciones; modelo solo si hay datos | Meses | Bajo |
| 8 | Control predictivo (MPC) con el modelo RC | Optimizar horario minimizando el ciclo de trabajo estimado con banda de confort. Avanzado, solo en modo recomendación | Requiere 2 validado | Alto |
| — | ~~Autonomía de batería~~ | Desaparece con la batería | — | — |

### 6.3 Detalle de los tres casos estrella

**(1) Soft sensor del compresor.**
- *Señal:* ΔT = T_habitación − T_salida y su derivada. Con el compresor encendido, el aire de salida suele estar ~8–15 °C por debajo del de la habitación ⚠️ (lo medirás); en "solo ventilador", ΔT ≈ 0.
- *Modelo:* baseline de umbral con histéresis → HMM de 2 estados o detección de puntos de cambio (`ruptures`). Sin redes.
- *Etiquetas:* 3–5 sesiones de 1–2 h anotando a mano cuándo arranca/para la unidad exterior (se oye), con una pequeña app de etiquetado en la PWA (botón "compresor ON/OFF" con timestamp).
- *Métricas:* F1 por estado, error en la detección de transiciones (minutos), error en la duración de ciclo.
- *Producto:* ciclo de trabajo diario y **energía estimada** = ciclo × potencia nominal (1.082 W) + ventilador. Presentarlo **siempre** como estimación con rango de incertidumbre (la potencia real varía con la temperatura exterior) y **nunca** como "ahorro demostrado". Si el aire es *inverter* (R11), el modelo cambia a estimar la capacidad de enfriamiento continua a partir del ΔT.

**(2) Modelo RC.** Ecuación de un nodo:
`C·dT/dt = (T_ext − T)/R − u(t)·Q_ac + Q_int`
donde `u(t)` sale del *soft sensor*. Se ajustan R, C, Q_ac y Q_int con `scipy.optimize.least_squares` sobre episodios. Comparación honesta, **por episodios y en orden cronológico** (*rolling-origin*):
persistencia → mediana histórica → RC → *gradient boosting* con covariables → **híbrido** (RC + GBM sobre el residual). Métrica: MAE por horizonte (5, 15, 30, 60 min). El resultado interesante para una entrevista es *cuándo* gana cada uno.
Además, el modelo RC **es tu simulador**: con parámetros plausibles puedes generar datos sintéticos desde ya para desarrollar el pipeline y la app antes de tener hardware.

**(3) Supervivencia.** Episodio = desde que se pide frío hasta que T ≤ consigna + 0,5 °C durante 5 min (definición escrita y versionada). Censura = el usuario apaga o cambia la consigna antes. Baseline Kaplan-Meier → Weibull AFT / Cox con covariables (T inicial, T exterior, consigna, hora, ventilador) → *random survival forest* si hay datos. Métricas: índice de concordancia, Brier integrado, MAE en episodios no censurados, cobertura del intervalo.

### 6.4 Lo que **no** recomiendo

- **Redes neuronales / LSTM / Transformers** para la serie temporal: con un dispositivo y semanas de datos, un modelo físico + GBM gana o empata y se explica mejor.
- **Aprendizaje por refuerzo** para controlar el aire: necesita miles de episodios, explora acciones malas y provoca ciclos cortos del compresor.
- **Validación con *split* aleatorio de filas:** fuga temporal garantizada. Siempre por episodios o por bloques de días.
- **"Ahorro de energía"** como afirmación: sin medidor eléctrico es una estimación.

### 6.5 MLOps ligero (suficiente y creíble)

- Pipeline reproducible con comandos (`make data`, `make features`, `make train`, `make report`) o un script `pipeline.py`.
- Modelos guardados con metadatos (versión del dataset, hash, métricas, fecha) en `data-science/models/`.
- Monitorización semanal: deriva de residuales y cobertura de los intervalos; reentrenamiento programado.
- Modo **recomendación** (el sistema sugiere y tú aceptas) antes de cualquier acción automática; registrar aceptación/rechazo, que es en sí un dataset.

### 6.6 IA generativa (extra, bien acotado)

Si quieres un componente de LLM: un asistente con *tool calling* que **solo** pueda invocar los endpoints validados (`set_state`, `create_schedule`, `get_status`), con los mismos límites que la app, y que también genere un resumen semanal en lenguaje natural a partir de métricas ya calculadas. El control nunca depende de él ni de internet.

### 6.7 Qué podrás mostrar en una entrevista

- Un **dataset IoT real publicado** (Kaggle o Zenodo con DOI), con ficha y datos anonimizados/desplazados en el tiempo.
- Un **informe técnico** (Quarto/Jupyter → HTML) con: arquitectura, calidad de datos, *soft sensor* validado, modelo RC vs ML con evaluación temporal, supervivencia, intervalos *conformal* calibrados, experimento nocturno.
- **Demo en video** de 2 minutos: app → aire responde → gráfico ΔT confirma.
- Frases de CV **con resultados medidos** (rellenar al final, nunca antes), p. ej.: "Diseñé un *soft sensor* que infiere el estado del compresor con F1 = __ a partir de dos sensores de temperatura" / "Predicción del tiempo hasta la consigna con MAE = __ min frente a __ min del baseline, validada en __ episodios".

---

## 7. Plan de pruebas y transición a PCB

### 7.1 Qué se puede simular y qué no

| Herramienta | Sí sirve para | No puede garantizar |
|---|---|---|
| **ngspice (en KiCad)** | Driver IR: corriente del LED, saturación del transistor, flancos a 38 kHz, potencia en resistencias, con modelos SPICE del PN2222A y un LED con Vf ajustada | Alcance óptico, compatibilidad del protocolo, Wi-Fi |
| **Wokwi** | Lógica del firmware en Arduino/PlatformIO: botones, LEDs, sensores que existan en su catálogo (DS18B20 y DHT22 sí ⚠️; el SHT31 verificar), receptor IR con mando NEC, Wi-Fi simulado y MQTT. **No ejecuta ESPHome** ⚠️ | Tiempos reales del protocolo TCL112, comportamiento del aire, consumo, temperatura |
| **ERC/DRC de KiCad** | Errores de conexión, reglas del fabricante, *footprints* | Que el circuito funcione |
| **Simulador RC propio** | Pipeline de datos, API, app, modelos | Comportamiento térmico real de tu habitación |

### 7.2 Pruebas físicas con criterio de aceptación

| Prueba | Criterio de aceptación |
|---|---|
| Alimentación | 3V3 entre 3,2 y 3,4 V; 5V ≥ 4,6 V con el LED IR transmitiendo |
| Corriente LED IR | 55–80 mA con 47 Ω (medido en la resistencia) |
| Alcance IR | ≥ 29/30 éxitos a 3 m de frente; documentar ángulos y rebotes |
| Decodificación del mando | 100 % de coincidencia campo a campo en la matriz de botones prioritarios |
| Autocalentamiento | Diferencia SHT31 vs DS18B20 juntos lejos de la placa < 0,5 °C tras 1 h; repetir con el SHT31 junto al ESP32 para **cuantificar** el sesgo |
| Wi-Fi | ≥ 99 % de mensajes de telemetría recibidos en 72 h; reconexión automática < 60 s tras reiniciar el router |
| Reinicio | Tras cortar la alimentación, los horarios y límites persisten |
| Térmica | Ningún componente supera "tibio" tras 24 h |
| Estabilidad | 7 días sin intervención antes de diseñar la PCB |

### 7.3 Transición recomendada: protoboard → perfboard → PCB

Añado un paso intermedio que el plan no tenía: **una versión soldada en placa perforada** con regletas hembra para la DevKit. Es barata, local, se hace en una tarde con tu compañero, elimina los contactos a presión y te permite usar el dispositivo semanas mientras diseñas la PCB. Fabricar PCB implica normalmente un pedido internacional (JLCPCB/PCBWay) con envío y trámites de aduana en Ecuador que hay que verificar; no tiene sentido hacerlo hasta que el diseño deje de cambiar.

**PCB portadora (de acuerdo con el plan anterior):** la DevKit va en regletas hembra (reutilizable), no se diseña RF desde cero. Requisitos:
- La **antena** de la DevKit sobresale del borde de la PCB o queda sin cobre (ni planos ni pistas) debajo, siguiendo las indicaciones de Espressif para el módulo WROOM ✅.
- Conectores **JST-XH** de 3 pines para SHT31 (4 pines) y DS18B20; LED IR y receptor en el borde frontal.
- Puntos de prueba: 3V3, 5V, GND, GPIO23, GPIO27.
- Pistas de 5 V para el LED ≥ 0,5 mm (corriente baja; holgura de fabricación).
- Agujeros de montaje M3 coincidiendo con la carcasa.
- Archivos: `.kicad_pro`, `.kicad_sch`, `.kicad_pcb`, Gerbers + taladros, BOM, PDF del esquema, STEP (para la carcasa). Revisión independiente del compañero antes de pedir.

**Primera puesta en marcha de la PCB:** inspección visual → continuidad 3V3/5V/GND sin cortos → energizar sin DevKit y medir → insertar DevKit → repetir las pruebas de §7.2.

---

## 8. Carcasa y producto final

- **Ubicación (decisión clave antes de diseñar):** el dispositivo va en un estante/escritorio **con línea de vista** al receptor del split (2–4 m), el SHT31 a la altura de la cama y fuera del chorro, y el DS18B20 llevado por cable hasta la rejilla de salida, sujeto **por fuera** con brida o cinta, sin entrar en la unidad. 1-Wire tolera sin problema 2–3 m de cable.
- **Óptica:** LED IR en un túnel opaco corto (reduce rebotes hacia otro aire idéntico) y receptor IR en una ventana separada, con el LED **sin ver directamente** al receptor (si no, el dispositivo se "oye a sí mismo").
- **Térmica:** el SHT31 fuera de la caja principal, en una pequeña cápsula ventilada (tipo escudo de radiación con lamas) o al menos a 10 cm de la DevKit con ranuras de ventilación por debajo.
- **Mecánica:** dos piezas atornilladas (M3 con insertos térmicos o tuercas), holguras de 0,2–0,3 mm para impresión FDM, puerto USB accesible, LEDs visibles por "tubos de luz" o agujeros, acceso al botón BOOT.
- **Material:** PETG está bien para una caja de baja tensión; no es certificación ignífuga (sin batería, el riesgo térmico es mínimo).
- **Herramienta:** FreeCAD sirve. Como eres programador, considera **CAD por código** (build123d o CadQuery, en Python): paramétrico, versionable en Git y coherente con tu perfil. OpenSCAD es aún más simple. Primero imprime una **prueba de encaje** (solo la base con los postes) antes de la caja final.
- **Archivos:** fuente (`.FCStd` o `.py`), STEP y STL en `enclosure/`.

---

## 9. Roadmap y costes

### 9.1 Ruta con dependencias

| Semana | Entregable | Depende de | Quién |
|---|---|---|---|
| 0 (ya) | Chequeos de costo cero (§1.3); repositorio Git; esquema de datos; **simulador RC + datos sintéticos**; esqueleto de FastAPI | — | Tú |
| 1 | Compra de la BOM A+B; revisión del montaje | Chequeos | Tú + compañero (revisión) |
| 1–2 | **Puerta 1: protocolo IR identificado** y matriz de decodificación | Hardware | Tú |
| 2 | Sensores funcionando y **registro de datos iniciado** (aunque sea con un script simple a CSV/SQLite) | Hardware | Tú |
| 2–3 | **Puerta 2: transmisión IR validada** (tasa de éxito con IC) | Puerta 1 | Tú |
| 3–5 | ESPHome + MQTT + backend + PWA mínima; horarios en el ESP32; alerta de desconexión vía ntfy | Puerta 2 | Tú |
| 4–6 | Versión soldada en perfboard; ubicación definitiva de los sensores | Puerta 2 | Compañero + tú |
| 5–8 | Reporte de calidad de datos; episodios; etiquetado del compresor; *soft sensor* | ≥ 3 semanas de datos | Tú |
| 7–10 | Modelo RC, comparación con ML, supervivencia, *conformal*; modo recomendación en la app | *Soft sensor* | Tú |
| 8–12 | Experimento nocturno (~30 noches) | Sistema estable | Tú |
| 10–13 | **Puerta 3: 7 días estable** → PCB en KiCad, revisión, pedido | Perfboard estable | Tú + compañero |
| 12–15 | Carcasa (prueba de encaje → final) | Medidas reales de la PCB | Tú |
| 15–16 | Portafolio: README, informe, dataset, video | Todo lo anterior | Tú |

El calendario de ~16 semanas que proponía el plan anterior es razonable; el cambio clave es **adelantar el inicio de la recolección de datos y la validación IR**, y quitar la fase de batería.

### 9.2 Presupuesto

| Bloque | Estimado (USD) | Confianza |
|---|---:|---|
| BOM A (validación IR + herramientas) | 30–40 | Media (mezcla de precios históricos y estimados) |
| BOM B (sensores + medidor USB) | 15–20 | Media |
| Perfboard, regletas, JST-XH, termorretráctil | 5–10 | Baja (estimado) |
| PCB (5 unidades) + envío internacional | 10–40 + aduana | Baja: **verificar** envío y régimen de importación vigente |
| Carcasa impresa (servicio local o impresora propia) | 5–15 | Baja |
| Kit de soldadura (opcional) | 10–20 | Baja |
| **Total del proyecto completo** | **≈ 75–145** | Sin la batería ni el cargador |

### 9.3 Acciones que puedes hacer hoy mismo

1. Comprobar el Wi-Fi de 2,4 GHz, fotografiar mando y unidad exterior, y probar con un teléfono con IR si tienes uno a mano.
2. `git init` en esta carpeta y primer commit de la estructura.
3. Cotizar la BOM A+B en **una** tienda (la que tenga ESP32, SHT31 y DS18B20 juntos), pidiendo que te confirmen **stock** y si el SHT31 viene con pines soldados.
4. Instalar VS Code + PlatformIO, y Python 3.12 + entorno virtual para `backend/` y `data-science/`.
5. Escribir el simulador RC (`data-science/src/climate_ds/simulation/`) y generar una semana de datos sintéticos.

---

## 10. Resumen de discrepancias con el plan anterior

| Recomendación anterior | Veredicto | Motivo / evidencia |
|---|---|---|
| ESP32 DevKit V1 | ✅ Confirmo | Soporte maduro; RMT para IR |
| SHT31 | ✅ Confirmo | Precisión adecuada; pull-ups normalmente incluidos en el módulo ⚠️ |
| KY-022 a 3,3 V | ✅ Confirmo | Evita 5 V en GPIO |
| KY-005 | ❌ Rechazo | Redundante con el driver discreto |
| TSAL6200 ×3 | 🔧 Corrijo a 2 | 1 + 1 repuesto basta |
| PN2222A + 47 Ω + 470 Ω | ✅ Confirmo con argumento nuevo | 47 Ω mantiene el LED bajo 100 mA continuo en caso de fallo; añado pull-down de 10 kΩ |
| MOSFET lógico como alternativa | ❌ Rechazo | No mejora nada a esta corriente y complica el montaje |
| Resistencias 4,7 kΩ para I²C | 🔧 Corrijo el uso | El módulo ya trae pull-ups ⚠️; se usan para el DS18B20 |
| Electrolíticos 470 µF | ❌ Rechazo | Sin batería no hacen falta |
| Pulsador ×2 | 🔧 Opcional | Se puede usar el botón BOOT (GPIO0) |
| Batería IP5306 + LiPo 5 Ah | ❌ **Rechazo** (fuera de alcance) | Sin función útil en un apagón, riesgo alto, no es *power-path*, autonomía marginal |
| Divisor ADC 10k/10k | ❌ Desaparece | Sin batería; además, con batería convendría 100k/100k para reducir el consumo continuo |
| 1 protoboard 830 | 🔧 Corrijo a 2 | Ancho de la DevKit de 30 pines |
| No comprar soldador | 🔧 Matizo | Opcional pero recomendable aprender; necesario para perfboard/PCB |
| ESPHome como firmware inicial | 🔧 Matizo | Primero IRremoteESP8266 para **identificar**; ESPHome para el producto |
| API nativa ESPHome | ❌ Prefiero MQTT | Estándar, desacoplado, LWT, depurable |
| FastAPI + SQLite | ✅ Confirmo | Suficiente y simple; añadir Parquet para análisis |
| React Native | ❌ Reemplazo por PWA | Menos complejidad, mismo resultado para el usuario |
| Notificaciones Android sin mecanismo definido | 🔧 Propongo ntfy | Funciona en segundo plano y es autoalojable |
| Horarios en el backend | 🔧 Corrijo | Deben vivir en el ESP32 para funcionar sin servidor |
| KiCad + FreeCAD + Wokwi | ✅ Confirmo con matices | Wokwi no ejecuta ESPHome ⚠️; considerar CAD por código |
| PCB portadora (no RF desde cero) | ✅ Confirmo | Añado paso intermedio de perfboard |
| Casos ML (tiempo a consigna, temperatura futura, anomalías…) | 🔧 Reordeno y amplío | *Soft sensor* del compresor, modelo RC, supervivencia con censura, *conformal*, experimento cruzado |
| Registro cada minuto | 🔧 Matizo | 30–60 s; los eventos por separado; flags de calidad |
| Estructura de repositorio `smart-climate/` | 🔧 Amplío | Ver `README.md` en la raíz: añade `infra/`, `media/`, ADRs y separación clara de datos |
| No intervenir 220 V, no exponer a internet, no prometer ahorro | ✅ Confirmo totalmente | — |

### Fuentes para verificar (no consultadas en vivo en esta sesión)

- IRremoteESP8266 — repositorio, `SupportedProtocols.md`, `src/ir_Tcl.h`, ejemplo `IRrecvDumpV2`: https://github.com/crankyoldgit/IRremoteESP8266
- ESPHome IR Climate (tabla de plataformas y soporte de receptor): https://esphome.io/components/climate/climate_ir/
- ESPHome MQTT: https://esphome.io/components/mqtt/
- ESP32 — *strapping pins*, GPIO y ADC: https://docs.espressif.com/projects/esp-idf/en/stable/esp32/
- Diseño de hardware ESP32-WROOM-32 (zona de exclusión de antena): *ESP32 Hardware Design Guidelines*, Espressif
- Vishay TSAL6200 (ficha técnica) y receptores TSOP382xx
- onsemi PN2222A / P2N2222A (comparar pinouts)
- Sensirion SHT3x-DIS (ficha técnica); Analog Devices/Maxim DS18B20
- Open-Meteo: https://open-meteo.com/
- ntfy: https://ntfy.sh/ · Tailscale: https://tailscale.com/

---

## Respuesta a la pregunta final

**¿Qué cambiaría hoy?** Sacar la batería del proyecto, añadir el DS18B20 en la salida de aire, cambiar React Native por una PWA y mover los horarios al ESP32.

**¿Qué compraría primero?** Solo la BOM A + B (≈ USD 45–60). Si quieres minimizar aún más el riesgo, compra primero solo ESP32 + receptor IR + cable (≈ USD 13) y valida el protocolo antes del resto.

**¿Qué evidencia exigiría antes de cada etapa?**

| Puerta | Evidencia |
|---|---|
| Antes de comprar el resto | Protocolo identificado (volcado decodificado guardado) o, como mínimo, tramas *raw* estables y repetibles |
| Antes de escribir la app | Tasa de éxito de transmisión ≥ 95 % (con IC) en los comandos prioritarios |
| Antes del ML | ≥ 3 semanas de datos con ≥ 95 % de completitud, reporte de calidad y definición escrita de episodio |
| Antes de automatizar | Modelo que supera al baseline en evaluación temporal y modo recomendación probado ≥ 2 semanas |
| Antes de la PCB | 7 días estable en perfboard, esquema revisado por el compañero, ERC/DRC limpios |
| Antes de la carcasa final | Prueba de encaje impresa y verificación de alcance IR con la carcasa puesta |
