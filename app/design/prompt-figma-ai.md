# Prompt para Figma AI

Está en **inglés** porque las herramientas de IA de diseño suelen responder mejor así. Igual pide que los textos de la app salgan en **español**. Abajo hay una traducción para que sepas lo que dice.

Consejo para obtener variantes: usa el mismo prompt varias veces, o cambia solo la última línea ("Make it feel calmer / bolder / more editorial…"), y compara.

---

```text
I'm designing a mobile app (installable PWA, portrait phone first) to control and understand my bedroom air conditioner. Please design the full app yourself: visual identity, layout, navigation, components and interactions are your call. I am NOT giving you a design to copy; I want to see your own interpretation.

What it is
A small device next to my split air conditioner talks to it by infrared, exactly like its remote control, and measures room temperature, humidity and the temperature of the air coming out of the unit. The app is how I use it: from bed, from the couch, or from outside home. It is a personal project for one user, one room and one air conditioner. There are no accounts and no sign-up. It also serves as a data science portfolio piece, so data and estimates matter as much as the buttons.

Important product realities (the design must handle them honestly)
- Infrared is one-way: the AC never confirms it received a command. The app must clearly separate what I asked for, what was last sent, and what is actually measured.
- People still use the physical remote; when they do, the app updates and says so.
- The AC is cooling-only and not inverter: the compressor cycles on and off. Its on/off state is estimated from temperatures, not read directly.
- Anything computed by a model (time to reach the target, energy, cost) is an estimate and must show its uncertainty range, never a fake exact number.

Features
1. Control: power, target temperature 16–31 °C, mode (Cool, Dry, Fan), fan speed (Auto, Low, Medium, High), extras (Swing vertical/horizontal, Eco, Turbo, Sleep), advanced functions in a secondary place (I Feel, display light, mute beep, self-clean, gentle wind), quick sleep timer, one-tap scenes (e.g. Sleep, Cool fast, Save). Clear feedback: sending → sent, and errors with retry.
2. Live room status: room temperature and humidity, air outlet temperature, estimated compressor state and how long it has been in it, estimated time to reach the target (with range), outdoor temperature, freshness of the data.
3. History and insights: charts of room vs target vs outlet temperature with compressor-on periods marked (day / week / month), compressor duty cycle, estimated energy (kWh) and cost (USD), usage hours, comparison with last week, CSV export.
4. Smart alerts: cooling slower than usual (possible dirty filter or open window), filter cleaning reminder, AC left on too long, device offline, and explained suggestions (e.g. "25 °C instead of 23 °C would save ≈12 % with similar comfort"). A one-tap morning question: "How did you sleep? Cold / Good / Hot".
5. Schedules: rules by time and weekday (turn on with a given state, or turn off), enable/disable each, next run visible. They run on the device itself, so they work even if the phone or server is off. Editable safety limits: minimum temperature, auto-off after N continuous hours.
6. Device: online/offline, Wi-Fi strength, uptime, firmware version, detected AC model and protocol, and an infrared test ("Did the AC beep? Yes / No").
7. Settings: room name, °C/°F, electricity price, notification types and quiet hours, light/dark/system theme, about.

States to design
First launch (connect to the device on the home network, no account), device offline (last known data, marked as stale, control disabled), command not confirmed, empty history during the first days, network errors.

Style direction
Modern and premium, inspired by Apple's Liquid Glass / glassmorphism, but interpreted your way. It should feel like a carefully crafted, expensive product made by a real design team: not a generic template, not a typical AI-generated dashboard. Readable at night and usable with one hand in bed. Accessible contrast, touch targets of 44 px or more. All UI text in Spanish (Ecuador). Use realistic sample data (around 27 °C in the room, target 24 °C).

Deliver the main screens (Control, Status/Insights, History, Schedules, Device, Settings), the key states above, and a short style guide (colors, typography, components).
```

---

## Traducción (para que sepas lo que le pides)

> Estoy diseñando una app móvil (PWA instalable, pensada primero para el celular en vertical) para controlar y entender el aire acondicionado de mi cuarto. **Diseña tú la app completa**: identidad visual, distribución, navegación, componentes e interacciones. No te doy un diseño para copiar; quiero ver tu interpretación.
>
> Explica qué es el dispositivo y para qué sirve el proyecto (portafolio de ciencia de datos). Luego las realidades del producto:
> - El infrarrojo va en un solo sentido, así que la app separa lo pedido, lo enviado y lo medido.
> - Se sigue usando el control físico.
> - El aire es solo frío y no inverter, y el estado del compresor es estimado.
> - Todo lo calculado por modelos lleva su rango de incertidumbre.
>
> Después lista las funciones (control, estado en vivo, historial, avisos inteligentes, horarios, dispositivo, ajustes) y los estados especiales (primera vez, desconectado, orden sin confirmar, sin datos, errores).
>
> **Estilo:** moderno y premium, inspirado en Liquid Glass / glassmorphism pero **a su manera**. Que parezca un producto caro hecho por un equipo de diseño real, no una plantilla genérica ni algo hecho por IA. Legible de noche, usable con una mano, con buen contraste, textos en español y datos de ejemplo realistas.
>
> Al final pide las pantallas principales, los estados y una guía de estilo corta.
