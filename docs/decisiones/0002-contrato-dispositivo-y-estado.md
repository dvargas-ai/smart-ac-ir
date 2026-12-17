# 0002 — Contrato del dispositivo y reconciliación

**Estado** Propuesta para revisión · **Fecha** 2026-12-13

## Contexto

Brisa necesita trabajar con un simulador ahora y un ESP32 después. La emisión infrarroja y la medición térmica aportan evidencias diferentes. El mando físico puede cambiar el estado entre dos órdenes de la app.

## Decisión

Usar la misma interfaz de dispositivo para el simulador en proceso y para el adaptador MQTT. Especificar mensajes v1 con objetivos completos, órdenes con caducidad y reportes correlacionados por UUID. Retener disponibilidad, último estado enviado y configuración. Persistir horarios y límites como una instantánea de revisión creciente que el dispositivo valida y aplica para operar por su cuenta. La app conserva Pedido, Enviado y Medido por separado.

## Alternativas y consecuencias

Se consideraron exponer directamente las entidades de ESPHome al frontend, retener las órdenes y ejecutar horarios desde FastAPI. El contrato común reduce el acoplamiento al firmware. Las órdenes con caducidad permiten descartar entregas atrasadas. El dispositivo necesita persistencia y un reloj válido para ejecutar horarios. La integración deja pendiente comprobar el mapeo a ESPHome y los umbrales con lecturas reales.

[Contrato MQTT](../arquitectura/contrato-mqtt.md) · [Modelo de estado](../arquitectura/modelo-de-estado.md)
