# Contexto integral y solicitud de auditoría técnica — Prototipo de climatización inteligente

**Destinatario:** Claude  
**Autor del proyecto:** Damián Vargas, estudiante de Ingeniería en Ciencia de Datos e Inteligencia Artificial, ESPOL, Ecuador.  
**Estado:** planificación y cotización; no se ha validado físicamente el circuito ni el protocolo IR.  
**Propósito de este documento:** transferir el contexto de la conversación con ChatGPT y pedir una segunda opinión técnica independiente antes de comprar, montar o fabricar nada. Las propuestas descritas son hipótesis de diseño, no especificaciones certificadas.

## 1. Qué quiero hacer y por qué

Tengo un aire acondicionado convencional en mi habitación. Quiero convertirlo en un sistema inteligente sin abrirlo, alterar su electrónica interna ni intervenir su alimentación de red. Quiero desarrollar el dispositivo externo, firmware, aplicación móvil, backend, almacenamiento de datos y modelos predictivos, y eventualmente fabricar una PCB y una carcasa propia.

Mi motivación es doble: utilizarlo realmente en casa y crear un proyecto sólido para mi CV, no simplemente un control remoto digital ni un notebook con un dataset descargado. Quiero poder explicar qué diseñé, qué problemas resolví, cómo validé los resultados y qué limitaciones existen.

Soy principiante en electrónica: no sé soldar ni interpretar esquemas con soltura. Mi fortaleza e interés están en software, datos e IA; también estoy aprendiendo estas áreas, por lo que necesito instrucciones progresivas. Tengo un compañero de Mecatrónica que puede ayudarme a revisar circuitos y soldar cuando sea necesario. Mi laptop ASUS TUF A15 FA506NF puede utilizarse como estación de desarrollo y servidor de pruebas; no quiero que tenga que permanecer encendida indefinidamente en la versión final.

Vivo en Ecuador, en la zona de Milagro/Guayas. Prefiero comprar componentes nacionales, idealmente en una o dos tiendas, para evitar envíos internacionales y cargos adicionales. No quiero comprar piezas redundantes ni comprometer seguridad por ahorrar unos dólares.

## 2. Equipo real y alcance

Según las fotografías y etiquetas que analizamos en el chat:

| Dato | Identificación reportada |
|---|---|
| Marca comercial | Longtime |
| Fabricante indicado | TCL Air Conditioner |
| Modelo | CS-12H |
| Unidad interior | CS-12HI |
| Unidad exterior | CS-12HE |
| Capacidad | 12.000 BTU/h |
| Potencia nominal | 1.082 W |
| Alimentación | 208–230 V |
| Refrigerante | R410A |
| Tipo | Split, solo refrigeración |
| Código visto en compartimento del mando | 22013-004239 |

Estos datos se transcribieron de fotos en la conversación; adjuntaré las fotos originales si se necesita verificarlos. El aire de mis abuelos, cuyo mando tenía la pantalla negra, es otro aparato y no forma parte de este proyecto.

### Funciones del mando que queremos estudiar

- Prioritarias: encendido, apagado, temperatura, velocidad de ventilador, modos compatibles y temporizadores.
- Adicionales: Turbo, Eco, Mute, Sleep, Display, Swing vertical/horizontal, I Feel e I Set.
- Combinaciones observadas según la lectura previa del mando: FAN + MUTE (3 s) para Gentle Wind; ambos SWING (3 s) para Clean; SLEEP + DISPLAY (3 s) para Health; ECO (3 s) para calefacción a 8 °C, esta última fuera de alcance al tratarse de refrigeración.
- No asumir que todos esos botones tienen efectos en esta unidad: el propio mando advierte que las funciones dependen del modelo.

## 3. Evolución de la idea

Inicialmente evaluamos BroadLink RM4 Mini, Tuya y un controlador Athom Smart IR & RF433 con ESPHome. Athom ofrecía una buena combinación de ESP32, emisor/receptor y firmware abierto sin soldadura. El carrito con sensor ambiental, adaptador US y envío mostraba USD 38,98 (19,50 + 11,48 + 8). Sin embargo, era un pedido internacional; transportista local, plazo y cargos aduaneros no estaban confirmados. Decidí desarrollar el hardware propio y buscar componentes nacionales.

El nombre provisional usado en la conversación fue Jarvis Climate, pero para presentaciones generales prefiero «Prototipo de climatización inteligente». El nombre comercial no está decidido.

## 4. Arquitectura propuesta

```mermaid
flowchart LR
    U[Usuario / app móvil] <-->|Wi-Fi / API| B[Backend local]
    B <-->|Comandos y telemetría| E[ESP32]
    R[Mando original] -->|IR| RX[Receptor IR]
    RX --> E
    E --> TX[Emisor IR con transistor]
    TX -->|IR| AC[Aire acondicionado]
    S[Sensor SHT31] --> E
    P[Alimentación USB / batería] --> E
    V[Medición de voltaje] --> E
    B --> D[(Historial y dataset)]
    D --> M[Análisis / ML]
    M --> A[Motor de automatizaciones]
    A --> B
```

La flecha IR hacia el aire es unidireccional: no hay confirmación digital de recepción. Escuchar el mando original ayuda a estimar la configuración, pero tampoco prueba que el aire haya ejecutado la orden. La aplicación debe distinguir estado solicitado, último comando observado, estado estimado y dispositivo desconectado. No inventar telemetría del compresor ni consumo eléctrico real.

El protocolo TCL112AC / `tcl112` es un candidato por el fabricante TCL, no una compatibilidad confirmada. Muchos mandos de aire envían tramas con el estado completo, por lo que grabar un código por botón podría no bastar. Investigar ESPHome, IRremoteESP8266 y capturas de pulsos. Verificar frecuencia portadora, tiempos, checksum, repeticiones y funciones especiales. Si falla el protocolo candidato, estudiar alternativas mediante capturas repetidas y comparación controlada.

La exclusividad de la señal se obtiene mediante códigos compatibles y orientación física, no mediante emparejamiento o dirección MAC. Otro aire idéntico podría reaccionar si recibe la misma trama. Se propuso un LED TSAL6200 de 940 nm, relativamente direccional, y una apertura opaca en la carcasa; verificar alcance y reflexiones. No aumentar indiscriminadamente potencia IR.

## 5. BOM candidata para la primera versión (protoboard)

Esta lista reúne la planificación previa y sus ajustes. **No constituye una orden de compra definitiva.** Claude debe auditar necesidad, compatibilidad, cantidades y alternativas antes de cerrarla. Los repuestos son deliberados; distinguirlos del mínimo imprescindible. No todos los precios ni existencias están confirmados.

### Microcontrolador y sensores

| Cant. | Pieza / especificación | Uso |
|---:|---|---|
| 1 | DOIT ESP32 DevKit V1, ESP-WROOM-32, 30 pines, CP2102 preferido, 4 MB flash como referencia | Control, Wi-Fi, ADC, IR; variante USB-C aceptable verificando pinout y puente USB |
| 1 | GY-SHT31-D, módulo I²C con pines soldados | Temperatura y humedad |
| 1 | KY-022, receptor IR de 38 kHz, funcionamiento a 3,3 V | Capturar el mando |
| 1 | KY-005, emisor IR en módulo | Alternativa para ensayos, posiblemente redundante si se usa el circuito amplificado |
| 3 | Vishay TSAL6200, 940 nm, 5 mm | Uno inicialmente; dos repuestos |
| 3 | PN2222A NPN TO-92 | Driver del emisor; comprobar pinout real |
| 2 cada color | LED verde y rojo de 5 mm | Estado, errores y repuestos |
| 2 | Pulsador momentáneo 6 × 6 mm | Configuración/aprendizaje; uno de repuesto |

Alternativas candidatas: SHT30/SHT40/AHT20 para ambiente; VS1838B/TSOP38238 para receptor (verificar alimentación, pinout, AGC y comportamiento con tramas largas); otro LED IR de 940 nm con ficha técnica; P2N2222A/KSP2222A u otro driver adecuado, sin asumir equivalencia de patillaje. Considerar un MOSFET lógico si simplifica o mejora el driver; no elegirlo sin especificar referencia y circuito.

### Pasivos

| Cant. | Valor |
|---:|---|
| 5 | 47 Ω, 1/2 W |
| 5 | 470 Ω, 1/4 W |
| 5 | 330 Ω, 1/4 W |
| 5 | 10 kΩ, 1/4 W, 1 % (medición de batería) |
| 5 | 4,7 kΩ, 1/4 W |
| 5 | Capacitor cerámico 100 nF (104) |
| 3 | Electrolítico 100 µF, 16 V |
| 2 | Electrolítico 470 µF, 16 V |

Los valores son candidatos, no un esquema calculado. Auditar corriente del LED IR, caída de tensión, saturación del transistor, corriente de base admisible del GPIO, potencia y ciclo útil, desacoplo, resistencias de pull-up/pull-down, tolerancias y requisitos de cada módulo. Determinar si faltan resistencias u otros componentes.

### Alimentación y batería (subfase posterior, no requisito para encender el primer prototipo)

| Cant. | Pieza |
|---:|---|
| 1 | IP5306 USB-C, módulo 5 V / 2 A, referencia MOD-CHR52C observada en tienda |
| 1 | Batería LiPo 1S protegida, nominal 3,7 V, objetivo 5.000 mAh, máxima carga 4,2 V |
| 1 par | Conector compatible con batería; JST-PH 2 pines solo si encaja y polaridad/corriente son correctas |
| 1 | Interruptor SPST DC, mínimo 2 A sujeto a dimensionamiento |
| 1 | Adaptador USB 5 V / 2 A de calidad, enchufe US, sujeto a verificación de corriente de carga total |
| 1–2 | Cables USB-A a USB-C de datos (o Micro-USB si corresponde a la placa elegida) |
| 1 kit | Tubos termorretráctiles |

Mi compañero sugirió el IP5306 por su bajo precio (~USD 1,15 en una captura); se encontró también anunciado a USD 1,99. La variante exacta es importante: algunas placas anuncian 2,4 A de carga, tensión 4,2/4,35 V, apagado con carga baja y alimentación simultánea; ninguna de esas propiedades se ha probado en el módulo específico. El conector USB-A o los terminales de batería pueden requerir soldadura. No asumir que «carga y descarga simultánea» equivale a un power-path/UPS sin interrupción.

El MAX17048 fue descartado provisionalmente por falta de disponibilidad nacional confirmada. Alternativa: divisor con dos resistencias de 10 kΩ al 1 %, capacitor 100 nF y ADC1 del ESP32, leyendo la batería, no la salida regulada de 5 V. Esto entrega una estimación por voltaje, no SOC exacto. Auditar atenuación, calibración, carga del ADC, fuga, consumo continuo y posible retroalimentación al ESP32 apagado. Si se requiere detección USB/carga, proponer circuito adicional seguro: no estaba definido en la BOM.

### Montaje y herramientas

| Cant. | Pieza |
|---:|---|
| 1 | Protoboard MB-102/WB-102 de ~830 puntos, de calidad |
| 10 | Jumpers macho-macho, 20 cm |
| 10 | Jumpers macho-hembra, 20 cm |
| 1 m | UTP CAT5e cobre sólido, 24 AWG, no CCA (opcional para puentes cortos) |
| 1 m cada color | Cable flexible rojo y negro 22 AWG para alimentación |
| 1 | Tira de 40 pines macho, paso 2,54 mm (solo si hace falta) |
| 1 | Multímetro DT830B o equivalente, solo para circuito de baja tensión |
| 1 | Pelacables para 22–24 AWG |
| 1 | Alicate de corte electrónica tipo 170 |
| 1 | Medidor USB de voltaje/corriente, recomendable para pruebas de consumo |
| Opcional | Shield de borneras ESP32 30 pines, verificar ancho y pinout |

Originalmente se pidieron 40 jumpers de cada tipo (120); se redujo porque no hacen falta. Si el comercio vende paquetes de 40 muy baratos, puede convenir económicamente. No necesitamos hembra-hembra según el montaje previsto. Revisar si el ancho del DevKit deja filas libres en la protoboard o si conviene un adaptador/segunda placa. No comprar soldador si mi compañero puede realizar las uniones necesarias. No pasar corrientes de carga de batería por contactos improvisados de protoboard.

## 6. Pines candidatos y auditoría eléctrica

| Pin | Uso propuesto |
|---|---|
| GPIO23 | Driver IR |
| GPIO27 | Receptor IR |
| GPIO21 / GPIO22 | I²C SDA / SCL |
| GPIO34 (ADC1) | Medición de batería |
| GPIO25 / GPIO26 | Indicadores verde/rojo |
| GPIO32 | Pulsador |
| 3V3 | Sensores compatibles |
| 5V/VIN | Alimentación, según diseño real |
| GND | Referencia común |

Esto es una asignación lógica, no una guía de cableado. Solicito esquema eléctrico completo y netlist inequívoca después de verificar las fichas de los componentes concretos. Identificar patillas E/B/C, polaridad de LED y capacitores, líneas de protoboard partidas, pull-ups I²C a 3,3 V y posibles señales de 5 V hacia GPIO. Comprobar que no haya conflicto entre alimentación por USB de programación y alimentación externa por VIN; no conectar ambas sin un diseño que lo permita. Proponer puntos de prueba y método de comprobación con multímetro antes de energizar.

## 7. Batería: objetivos y límites de seguridad

Me interesa que pueda funcionar toda la noche y al menos un día sin recargar; también mostrar porcentaje, voltaje, autonomía estimada y aviso al 10 % en la app. Quiero conservar la posibilidad de funcionar conectado a USB y usar batería como respaldo, si es viable.

La autonomía teórica con una batería de 5 Ah a 3,7 V y eficiencia supuesta de 85 % es `5 * 3.7 * 0.85 / (5 * I_A)` horas. A 100 mA de salida serían 31,45 h; a 150 mA, 20,97 h; a 200 mA, 15,73 h. No son mediciones. Debemos medir picos, consumo promedio, pérdidas, capacidad utilizable y degradación; definir si el objetivo de 24 h exige cambiar de placa, firmware o batería. El ESP32 debe poder recibir órdenes sin largos periodos de indisponibilidad: deep sleep tiene un coste funcional.

Una batería protegida no sustituye un cargador correcto. Antes de adquirirla, solicitar ficha, voltaje máximo, corriente de carga/descarga, protección y conector/polaridad. No usar celdas con capacidad inverosímil, dañadas o sin procedencia. No cargar una celda de 4,2 V con un perfil de 4,35 V. Validar temperatura, estabilidad, corte, transición USB/batería, cortocircuito mediante métodos seguros (no provocar cortos deliberados en batería), fijación mecánica y aislamiento. Nunca trabajar con los 208–230 V del aire acondicionado. No dejar una batería en protoboard cargando sin supervisión ni durante el sueño. Si IP5306 resulta inadecuado, mantener USB como primera versión y proponer un módulo power-path apropiado o respaldo comercial seguro con medición viable.

## 8. Software y arquitectura a revisar

Propuesta previa: ESPHome como firmware inicial, C++ para funciones no soportadas, Python/FastAPI, SQLite, React Native/TypeScript, Pandas, NumPy, scikit-learn, Git/GitHub. KiCad para PCB, FreeCAD para carcasa y Wokwi como simulador parcial. No hay código implementado ni repositorio creado que se haya verificado en este chat.

Pido revisar si esta combinación es razonable para mi nivel o si conviene reducir complejidad. Comparar ESPHome frente a PlatformIO/Arduino + IRremoteESP8266; API nativa de ESPHome frente a MQTT/HTTP y requisitos de integración sin Home Assistant. Explicar dónde se ejecuta cada servicio y cómo se comunica. No asumir que ESPHome ofrece automáticamente todas las funciones personalizadas ni que FastAPI puede hablar con él sin un adaptador.

La aplicación debe incluir:
- Panel principal con temperatura/humedad, estado de conexión y última actualización.
- Control remoto de funciones validadas, indicación de estado estimado y origen de comando (app/mando/automatización).
- Horarios y temporizadores, rutinas y reglas locales.
- Batería, alerta al 10 %, autonomía y diagnóstico.
- Historial y gráficos, configuración, opcionalmente voz/texto.

Diseñar autenticación local, provisión Wi-Fi, reconexión, validación de comandos, límites de temperatura, idempotencia, control de concurrencia, timestamps y manejo de fallos. No exponer ESP32 ni FastAPI directamente a Internet; si posteriormente quiero acceso remoto, evaluar VPN o solución autenticada. Voz y LLM son extras: control y temporizadores deben funcionar sin IA ni Internet. Considerar reglas locales y persistencia de horarios, sincronización de reloj y comportamiento tras reinicios.

El backend puede correr en mi laptop durante el desarrollo. Para operación 24/7 debemos comparar un servidor local de bajo consumo, ejecución en el propio ESP32 de reglas básicas y almacenamiento/buffering limitado, o un servicio seguro externo. Si la laptop está apagada, no asumir que sigue habiendo registro o notificaciones. Un aviso Android en segundo plano requiere mecanismo apropiado y pruebas con restricciones del sistema operativo.

## 9. Aprovechamiento real de Ciencia de Datos e IA

Quiero maximizar el valor académico sin agregar complejidad gratuita. El proyecto puede demostrar captura de datos IoT, ingeniería de datos, análisis exploratorio, series temporales, ML, evaluación experimental, despliegue e interfaces.

### Dataset candidato

Registro ambiental cada minuto (43.200 filas en 30 días si no hay pérdidas), y eventos separados para cambios de estado. Variables: timestamp UTC y zona local, temperatura, humedad, consigna, modo y ventilador solicitados, estado estimado, origen del comando, voltaje/SOC estimado, calidad de señal y disponibilidad. Incorporar identificador de dispositivo, versión de firmware, indicador de datos faltantes y flags de calidad. Considerar temperatura exterior de fuente identificada, hora/día, condiciones de ocupación o puertas/ventanas solo si puedo medirlas o registrarlas de forma útil y respetuosa de privacidad.

No confundir cantidad de muestras con cantidad de experimentos independientes. Definir episodios de enfriamiento, criterios de llegada a objetivo (tolerancia y permanencia), datos censurados cuando no se alcanza la consigna, y registro de perturbaciones. El sensor no debe quedar bajo el chorro del aire ni cerca del calor de la PCB.

### Casos de uso candidatos

| Caso | Modelo inicial / baseline | Evaluación |
|---|---|---|
| Predicción del tiempo hasta temperatura objetivo | Mediana histórica o regla física simple, regresión, Random Forest/Gradient Boosting | MAE en minutos, RMSE, cobertura por episodio |
| Predicción de temperatura futura | Persistencia y modelo autorregresivo sencillo; luego modelos con covariables | MAE por horizonte, comparación cronológica |
| Preferencias de usuario | Reglas por horario, frecuencias y modelo ligero si hay suficientes interacciones | Aceptación, correcciones, error de consigna |
| Detección de anomalías | Umbrales y residuales antes de modelos complejos | Falsas alarmas, eventos comprobados |
| Autonomía de batería | Curva calibrada de voltaje y consumo; modelo predictivo solo si aporta | Error de horas restantes, validación por ciclos |

Solicito proponer mejores casos de uso, priorizados por valor, viabilidad, esfuerzo y datos necesarios. Diseñar evaluación temporal sin leakage (separar episodios o periodos, no filas aleatorias), baselines, incertidumbre, drift, versionado de dataset/modelo y reproducibilidad. Evaluar un modo de recomendación antes de permitir acciones automáticas; conservar control manual y evitar ciclos de encendido/apagado excesivos. No vender como «ahorro de energía demostrado» sin medición eléctrica real. No quiero intervenir circuitos de red para medir energía; cualquier futura medición debe ser externa, adecuada y realizada con asesoría cualificada.

## 10. Fases, entregables y criterios de avance

| Fase | Entregable | Criterio de aprobación propuesto |
|---|---|---|
| 0 | BOM revisada, fichas y esquema preliminar | Compatibilidad documentada, coste cotizado, revisión de compañero |
| 1 | Montaje USB en protoboard | Lecturas coherentes, Wi-Fi estable, sin calentamiento anómalo |
| 2 | Captura y reproducción IR | Matriz comando/respuesta probada repetidamente con equipo real |
| 3 | Firmware + API + app mínima | Control local, reconexión, errores visibles, mando original probado |
| 4 | Batería y telemetría | Seguridad y transición validadas, autonomía medida, alerta probada |
| 5 | Pipeline de datos | Datos con timestamps, pérdidas identificables, exportación reproducible |
| 6 | ML y automatizaciones | Baseline comparado, pruebas temporales, control manual y límites |
| 7 | PCB portadora en KiCad | Esquema revisado, ERC/DRC, footprints y alimentación validados |
| 8 | Fabricación y ensamblaje de primera PCB | Pruebas eléctricas y funcionales repetidas; corregir revisión si hace falta |
| 9 | Carcasa 3D y sistema final | Encaje físico, ventilación, IR, temperatura y estabilidad comprobados |
| 10 | Portafolio | README, esquema, BOM, demo, métricas, limitaciones y contribuciones reales |

Propuesta previa de calendario: aproximadamente 16 semanas como orientación, no compromiso. Se puede paralelizar software con pruebas, pero no fabricar PCB antes de estabilizar hardware. El ML necesita datos reales; no bloquear la primera versión útil hasta tener un modelo entrenado.

## 11. PCB y carcasa definitiva

Queremos evitar que el dispositivo permanente dependa de contactos a presión. La primera PCB debería ser preferiblemente una portadora para el DevKit y los módulos ya probados, con conectores fiables y componentes reutilizables, no una PCB RF desde cero. Revisar si esta elección sigue siendo adecuada para alimentación, tamaño, antena y sensor.

KiCad permite ERC, DRC, visor 3D y simulación ngspice de circuitos con modelos compatibles. No puede garantizar por simulación el firmware, Wi-Fi, protocolo del aire, autonomía, ni comportamiento térmico del producto completo. Wokwi puede ayudar en pruebas parciales, no sustituye la validación real. Quiero saber exactamente qué podemos simular, cómo y qué pruebas físicas quedan pendientes. Incluir footprint medido, orientación de conectores, keepout de antena según fabricante, trazas de alimentación dimensionadas, puntos de prueba, desacoplo, montaje y revisión independiente. Generar `.kicad_pro`, `.kicad_sch`, `.kicad_pcb`, Gerbers, taladros, BOM, PDF del esquema y STEP. Para montaje contratado, confirmar requisitos de la empresa y archivos adicionales.

Después diseñar carcasa en FreeCAD u otra herramienta paramétrica, a partir de dimensiones reales. Puerto USB accesible, interruptor, LEDs, abertura IR, ventilación del sensor lejos de fuentes de calor, fijación de placa, compartimento seguro de batería sin compresión, acceso para mantenimiento, tornillos y holguras de impresión. PETG como candidato, no certificación de resistencia al fuego. Entregar STL, STEP y archivo editable. Validar encaje con impresión de prueba antes de la final.

## 12. Compras y presupuesto en Ecuador

Tiendas candidatas mencionadas: Megatrónica (megatronica.cc), Velasco Store (velascostore.com), Sigma Elektronik (sigmagye.net), Electrónica Orellana (orellanaelec.com), Electrónica Castro, Megaelectrónica EC, Electrónica Piqoa, Novatronic (novatronicec.com), Grupo Electrostore (grupoelectrostore.com). Se preparó un encargo para solicitar cotizaciones por WhatsApp, pero **no consta que se hayan enviado mensajes ni recibido cotizaciones**. Verificar los contactos y disponibilidad de nuevo si hace falta. No comprar ni enviar mensajes como parte de esta auditoría.

Precios históricos orientativos encontrados o mencionados en el chat, no comprobados en tiempo real para este documento: ESP32 USB-C $9,95; SHT31 $8,50; KY-022 $2,50; KY-005 $2,45; IP5306 $1,15–1,99; protoboard $2,59–4,50; jumpers $1–1,50 por grupo/paquete; multímetro $6,50; batería 3.500 mAh $17 (protección y corriente de carga desconocidas, no aprobada). El TSAL6200 y la batería protegida de 5.000 mAh eran difíciles de encontrar. Presupuesto previo general $46–97 con herramientas; no representa una cotización completa. PCB y carcasa no incluidas. No extrapolar las ofertas internacionales sin envío e impuestos.

Necesito una BOM mínima para pruebas USB, una ampliación para batería y una lista de opcionales/repuestos, con cantidades justificadas, sustitutos comprobables y dependencias. Si investigas disponibilidad, distinguir precio publicado, stock confirmado, cotización pendiente y coste de envío/IVA. No inventar tiendas ni inventario.

## 13. Estructura de repositorio propuesta

```text
smart-climate/
  hardware/        # BOM, fichas, esquemas, protoboard, PCB
  firmware/        # IR, sensores, gestión de energía, comunicaciones
  backend/         # API, almacenamiento, automatizaciones
  mobile-app/      # interfaz y control
  machine-learning/# datos anonimizados, notebooks, entrenamiento, evaluación
  enclosure/       # CAD y STL
  tests/           # pruebas y resultados
  docs/            # decisiones, seguridad, guías, diagramas
  README.md
  LICENSE
```

Mantener credenciales fuera de Git, documentar contribuciones del compañero, diferenciar datos simulados y reales, y no publicar datos personales de rutinas sin revisar privacidad. El CV debe describir resultados alcanzados, no funcionalidades prometidas.

## 14. Encargo concreto a Claude: segunda opinión independiente

No quiero que simplemente confirmes lo que dijo ChatGPT. Quiero que actúes como revisor técnico de sistemas embebidos, IoT, software y ciencia de datos, buscando errores y proponiendo mejoras justificadas. Si no tienes una ficha técnica o no conoces la variante exacta, dilo; no rellenes el vacío inventando características.

Responde preferiblemente en español y organiza tu auditoría así:

1. **Veredicto de viabilidad:** qué puede hacer un principiante con mi perfil, qué requiere supervisión de Mecatrónica y qué no se debe intentar todavía. Clasifica riesgos por gravedad y probabilidad, y señala bloqueos antes de comprar.
2. **Auditoría componente por componente:** conservar, reemplazar, quitar o posponer; justificar cantidades, compatibilidad, voltajes, corrientes y alternativas nacionales. Identificar redundancias (KY-005 frente a LED discreto, cables, repuestos), piezas faltantes y herramientas imprescindibles. Entregar BOM corregida con especificaciones precisas y separar compras inmediatas de condicionadas.
3. **Diseño electrónico:** esquema propuesto para la etapa USB, cálculos del driver IR y alimentación, tabla de conexiones verificable, procedimiento de pruebas paso a paso para alguien que no sabe electrónica. No dar cableado definitivo si faltan pinouts/fichas. Separar batería como subproyecto, revisar IP5306 y ADC, proponer alternativa segura y realista si falla. Indicar cuándo necesito soldadura y cuándo acudir al compañero.
4. **Compatibilidad IR:** método reproducible para identificar protocolo, capturar tramas, probar funciones, sincronizar estados y manejar comandos no soportados. Contrastar TCL112AC con alternativas sin prometer compatibilidad por marca.
5. **Arquitectura de software:** recomendar un stack mínimo mantenible, diagrama de flujos, interfaces/API, funcionamiento con laptop apagada, red local, persistencia, seguridad y notificaciones. Separar MVP de extras. Explicar trade-offs y evitar dependencias innecesarias.
6. **Ciencia de datos e IA:** proponer mejoras concretas relacionadas con mi carrera. Priorizar por impacto y viabilidad; especificar datos, etiquetas, baselines, validación, métricas, despliegue y resultados que podrían demostrarse en una entrevista. Quiero propuestas útiles, no meter redes neuronales porque sí.
7. **Plan de pruebas y transición a PCB:** qué simular en KiCad/Wokwi, qué probar físicamente, criterios de aceptación medibles, revisión de riesgos, archivos a fabricar y plan de primera puesta en marcha. Explicar qué no puede garantizar una simulación.
8. **Carcasa y producto final:** decisiones mecánicas, térmicas y ópticas, mantenimiento y seguridad. Proponer un diseño inicial viable sin fabricar antes de tener medidas.
9. **Roadmap y costes:** una ruta ordenada con dependencias y entregables, presupuesto sustentado cuando haya fuentes, y una primera lista de acciones que pueda ejecutar inmediatamente. Indicar qué tareas puedo hacer yo y cuáles mi compañero.
10. **Resumen de discrepancias:** tabla de recomendaciones anteriores que confirmas, corriges o rechazas, con motivo y evidencia. No ocultes incertidumbres. Incluye fuentes oficiales o datasheets cuando sea posible, indicando si no pudiste verificarlos.

Mi prioridad es tener primero un prototipo funcional y seguro en protoboard con USB; luego app, datos y validación, batería si supera la revisión, y finalmente PCB y carcasa. Estoy abierto a cambiar cualquier componente o tecnología si mejora el proyecto de verdad, pero quiero conservar el control local, la personalización y el aprendizaje de ciencia de datos.

### Referencias técnicas para verificar (puntos de partida, no auditoría ya realizada)

- ESPHome IR climate: https://esphome.io/components/climate/climate_ir/
- ESPHome ADC: https://esphome.io/components/sensor/adc/
- IRremoteESP8266: https://github.com/crankyoldgit/IRremoteESP8266
- Documentación ESP32 de Espressif: https://docs.espressif.com/projects/esp-idf/en/stable/esp32/
- KiCad: https://www.kicad.org/
- Wokwi: https://docs.wokwi.com/
- Sensirion SHT3x y Vishay TSAL6200: buscar hojas de datos oficiales de las variantes adquiridas.

**Pregunta final:** si tú fueras mi revisor técnico antes de gastar dinero, ¿qué cambiarías hoy, qué comprarías primero y qué evidencia exigirías antes de pasar a la siguiente etapa?
