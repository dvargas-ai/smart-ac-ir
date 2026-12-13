# Requisitos de la app (v1)

> Qué tiene que hacer la app, sin decir cómo debe verse. El diseño visual se explora aparte (ver [`app/design/prompt-figma-ai.md`](../../app/design/prompt-figma-ai.md)).
>
> Etiquetas: **[v1]** imprescindible para la primera versión · **[v1.1]** poco después · **[futuro]** cuando haya datos suficientes.

## Contexto que condiciona el diseño

- **El infrarrojo va en un solo sentido.** El aire no confirma que recibió la orden, así que la app distingue tres estados:
  - **Deseado:** lo que pediste.
  - **Supuesto:** lo último que se envió o que se vio en el control original.
  - **Medido:** temperaturas y compresor estimado.
- **También se usa el control físico.** El dispositivo escucha el control original y la app se sincroniza cuando alguien lo usa.
- **El aire es solo frío y no inverter**: el compresor se enciende y se apaga por ciclos. Los modos son Frío, Seco y Ventilador, más los extras Eco, Turbo, Sueño y Swing (vertical y horizontal). Los que aparezcan dependen de lo que confirme la fase 1.
- **Un solo usuario, una habitación, un aire.** Se usa en la red de casa y por VPN desde fuera. No hay cuentas ni registro.
- **Todo lo calculado por modelos se presenta como estimación**, con su rango de incertidumbre.

## 1. Control [v1]
1. Encender y apagar.
2. Temperatura objetivo de 16 a 31 °C (el rango del control), en pasos de 1 °C.
3. Modo: Frío, Seco o Ventilador.
4. Velocidad del ventilador: Auto, Baja, Media o Alta.
5. Extras: Swing vertical y horizontal, Eco, Turbo y Sueño. Funciones avanzadas en un lugar secundario: I Feel, luz de la pantalla (Display), silenciar el pitido (Mute), autolimpieza (Clean) y viento suave (Gentle Wind). Aparecen solo las que el protocolo confirme en la fase 1.
6. Respuesta inmediata al tocar, con indicación de *enviando → enviado*. Si el dispositivo no responde, error con opción de reintentar.
7. Aviso cuando el estado cambió desde el control físico ("cambiado con el control remoto hace 2 min").
8. **Escenas** de un toque [v1.1]: "Dormir", "Enfriar rápido", "Ahorro".
9. **Temporizador rápido**: apagar en 30 min, 1 h o 2 h.

## 2. Estado del cuarto (en vivo) [v1]
1. Temperatura y humedad de la habitación.
2. Temperatura del aire que sale del aparato.
3. **Compresor estimado**: trabajando o en reposo, con el tiempo que lleva en ese estado.
4. **Tiempo estimado** para llegar a la temperatura objetivo, con rango (por ejemplo "≈ 18 min, entre 12 y 26").
5. Temperatura exterior (de un servicio meteorológico) [v1.1].
6. Hora de la última lectura y aviso si los datos tienen más de X minutos.

## 3. Historial y análisis [v1 básico, futuro avanzado]
1. Gráfico de la temperatura de la habitación, la temperatura objetivo y la salida de aire, con los periodos de compresor encendido marcados. Vistas de día, semana y mes.
2. Ciclo de trabajo del compresor (% del tiempo).
3. **Energía y costo estimados** (kWh y USD según la tarifa que configure el usuario), con rango.
4. Horas de uso por día y comparación con la semana anterior.
5. Tiempo típico de enfriamiento y su evolución [futuro].
6. Exportar datos a CSV [v1.1].

## 4. Avisos e inteligencia [v1.1 / futuro]
1. **Enfría más lento de lo normal**: posible filtro sucio, ventana abierta o calor extremo.
2. Recordatorio para limpiar el filtro (por horas de uso).
3. "Se quedó encendido sin nadie" o "lleva X horas seguidas".
4. Dispositivo desconectado.
5. Sugerencias explicadas, por ejemplo: "Con 25 °C en vez de 23 °C ahorrarías ≈ 12 % con un confort similar" [futuro].
6. **Valoración del sueño o el confort**: una pregunta de un toque por la mañana ("¿Cómo dormiste? frío / bien / calor"). Alimenta el experimento de confort nocturno [v1.1].

## 5. Horarios y automatizaciones [v1]
1. Reglas por hora y días de la semana: encender con un estado dado o apagar.
2. Activar y desactivar cada regla. Ver la próxima ejecución.
3. **Los horarios se ejecutan en el dispositivo**: siguen funcionando aunque el servidor o el celular estén apagados.
4. **Límites de seguridad** editables: temperatura mínima permitida y apagado tras N horas continuas.
5. Pre-enfriar para llegar a 24 °C a las 22:30, usando el modelo para decidir cuándo encender [futuro].

## 6. Dispositivo [v1]
1. Estado de la conexión: en línea o fuera de línea, intensidad del Wi-Fi, tiempo encendido, versión del firmware.
2. Probar el envío: "¿El aire pitó?" Sí o No. Ese registro mide la fiabilidad del infrarrojo.
3. Info del aire (modelo, protocolo detectado) y de los sensores.
4. Reiniciar y buscar actualizaciones [v1.1].

## 7. Ajustes [v1]
1. Nombre de la habitación.
2. Unidades (°C / °F).
3. Tarifa eléctrica (USD/kWh).
4. Notificaciones: activar por tipo, horas de silencio.
5. Tema claro u oscuro, o según el sistema.
6. Acerca de: versión, enlace al repositorio.

## 8. Estados y casos especiales (el diseño debe cubrirlos)
1. **Primera vez**: conectar con el dispositivo (descubrirlo en la red o escribir su dirección). No hay cuentas.
2. **Dispositivo desconectado**: muestra los últimos datos conocidos marcados como antiguos y no deja enviar órdenes.
3. **Orden sin confirmar**: el infrarrojo no confirma la recepción, así que la app muestra lo enviado y, si la temperatura de salida no cambia en unos minutos, sugiere revisar.
4. Pantallas sin datos todavía (los primeros días).
5. Errores de red y modo sin conexión de la PWA.

## 9. Requisitos no funcionales
- **PWA** instalable en Android, que funcione bien en un celular en vertical. La versión de escritorio es secundaria.
- Respuesta del control en menos de 1 s en la red de casa.
- Interfaz en **español**.
- Accesible: buen contraste y botones grandes (se usa en la cama, con una mano, de noche).
- Sin datos personales fuera de la red de casa. Acceso remoto solo por VPN.
