# Modelo de estado de Brisa · v1

Contrato previo a la implementación. **NO PROBADO CON HARDWARE**.

| Vista | Fuente | Cuándo cambia |
|---|---|---|
| Pedido (`desired`) | Última orden aceptada por REST | Al validar y guardar una orden nueva, con su objetivo, hora e identificador |
| Enviado (`sent`) | Última trama emitida por el dispositivo o capturada del mando | Al recibir un reporte vigente del dispositivo, incluso si el origen es un horario |
| Medido (`measured`) | Última muestra de sensores aceptada | Al aceptar una muestra del adaptador; el compresor se muestra como estimación separada |

Cada vista puede ser `null` antes del primer dato. Se muestran su fecha, procedencia y antigüedad. La orden más reciente conserva su resultado aunque más tarde cambie el estado enviado. Si el usuario usa el mando físico, se actualiza Enviado y se indica el origen y la hora. Pedido conserva la última orden de la app y no se reenvía para intentar igualar ambas vistas. Lo mismo ocurre con horarios, temporizador y límites locales.

## Ciclo de una orden

1. El backend valida objetivo, disponibilidad y revisión de configuración aplicada. En una transacción guarda Pedido y registra la orden con `delivery: pending`. Un UUID repetido con el mismo cuerpo devuelve la orden existente. Con otro cuerpo, devuelve conflicto.
2. El backend publica una sola vez por orden aceptada. El dispositivo dispone de hasta 10 s desde la aceptación para procesarla. El reporte correlacionado de emisión cambia la entrega a `sent`. Un rechazo del dispositivo la cambia a `rejected`. Un fallo de transporte confirmado antes de publicar se registra como `dispatch_failed`; si el resultado es incierto, vence como `timed_out`.
3. Un reporte tardío correlacionado puede reconciliar `timed_out` con `sent` si trae evidencia del mismo comando. La hora de emisión sigue siendo la del dispositivo. Una orden no se reenvía automáticamente tras un reinicio. Las órdenes pendientes recuperadas se mantienen hasta su límite de espera y se resuelven por reporte o vencimiento.
4. Cuando cambia el objetivo durante una espera, la app presenta la orden más reciente. Una orden anterior puede cerrarse y quedar en el historial. El Enviado actual se ordena por sesión vigente y secuencia de dispositivo, no por la hora de llegada al backend. Reintentar voluntariamente después de un fallo usa otro UUID.

## Evidencia térmica

`effect` tiene estados `waiting`, `detected`, `inconclusive` y `not_applicable`. Es una inferencia separada de `delivery`.

- La comprobación inicial aplica al encendido en frío desde un estado conocido que no enfriaba, con una muestra válida dentro de los 90 s previos a la emisión. Ese valor de salida se toma como línea base. Si la línea base falta o la orden solo cambia una consigna estando en frío, `effect` queda en `not_applicable`.
- Durante los 5 min siguientes a la emisión, dos muestras válidas consecutivas deben mostrar una salida al menos 3 °C por debajo de la línea base y 4 °C por debajo de la habitación al mismo tiempo. Las dos muestras deben estar separadas por menos de 90 s y ser posteriores a la emisión. Al cumplirse se marca `detected`.
- Al vencer la ventana, perder la conexión durante la comprobación o recibir un cambio posterior del mando, horario u otra orden emitida, una comprobación pendiente pasa a `inconclusive`. La app presenta un efecto no observado como «sin confirmar». Los umbrales son parámetros iniciales del simulador.

## Estimaciones y datos antiguos

- Una lectura queda antigua tras 90 s sin muestra válida o cuando el dispositivo está fuera de línea. La app puede mostrar el último valor con su marca de antigüedad. Un sensor ausente se muestra como desconocido. Se evalúa la calidad sensor por sensor.
- El compresor se estima sobre `room_c - supply_c`, con encendido a partir de 4 °C y reposo hasta 2 °C cuando se esperan ciclos de frío. Entre ambos umbrales se conserva el estado anterior o `unknown` si aún no hay evidencia. Muestras inválidas o antiguas dejan la estimación en `unknown`. Se muestran el estado estimado y el tiempo observado desde el último cambio conocido.
- La energía se basa en la duración estimada del compresor activo multiplicada por 1,082 kW. El rango inicial es ±15 % sobre el tramo observado; el costo multiplica el valor y los límites por la tarifa vigente de la consulta. Los huecos mayores de 90 s se excluyen completos, y se incluye cobertura. El ciclo de trabajo divide el tiempo activo por el tiempo observado con clasificación válida. Los resultados sin cobertura suficiente para calcular un valor se devuelven como `null`.
- El tiempo a consigna devuelve valor y rango, con método y causa si el cálculo no está disponible. T4 implementará una regla inicial o el modelo RC detrás de una interfaz sustituible.

## Configuración y ejecución local

Horarios y límites son una instantánea versionada. El backend guarda la revisión deseada y muestra `pending`, `applied` o `rejected` según el acuse del dispositivo. En una desconexión puede guardar cambios para sincronizarlos después. Para emitir órdenes desde la app necesita una revisión aplicada vigente que coincida con el último valor deseado.

La primera revisión tiene la lista vacía, la temperatura mínima en 18 °C y el máximo continuo en 480 minutos como valores iniciales de demostración. El backend persiste y sincroniza esa revisión antes de aceptar la primera orden.

El dispositivo conserva la última configuración aplicada, ejecuta horarios y temporizador localmente y aplica la temperatura mínima a órdenes y encendidos programados. Las reglas para el mismo día y minuto activas a la vez se rechazan en la validación. Una ejecución se identifica por horario, fecha y hora local, de modo que ocurre una vez aun cuando el reloj repita el minuto o se reaplique la configuración. Una ejecución perdida al recuperar el reloj o arrancar no se recupera retroactivamente. La zona de la primera instalación es `America/Guayaquil`. El cálculo de la próxima ejecución usa la configuración aplicada. El apagado por tiempo continuo mide el tiempo desde el último cambio conocido a encendido y se ejecuta una vez por ese ciclo. La captura del mando puede actualizar ese seguimiento, pero el dispositivo no puede impedir una orden física antes de capturarla.

## T8 · Interpretación de estados en la nube

En modo Supabase un pedido en cola vive hasta veinte segundos. Una transmisión IR del ESP32 o una captura del mando cambia `device_state` y conserva su origen. La emisión informa qué hizo el ESP32. Una lectura de `telemetry` informa qué midieron los sensores. Se considera que el nodo está sin conexión si han pasado dos minutos desde el último pulso.
