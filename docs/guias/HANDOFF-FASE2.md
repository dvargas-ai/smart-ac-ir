# Fase 2: sensores (guía de arranque para Codex y el dueño)

> Escrita por Claude el 2026-12-17, al cerrar la revisión de la Fase 1 y la T8 y subir todo a GitHub.
> Úsala cuando lleguen las piezas de [`hardware/bom/compra_fase2_sensores.md`](../../hardware/bom/compra_fase2_sensores.md).
> Las reglas de siempre siguen vigentes ([`AGENTS.md`](../../AGENTS.md)): nada de git, todo documentado, una acción por mensaje y revisar una foto antes de cada vez que se enchufe el USB.

## 1. Punto de partida (verificado el 2026-12-17)

- **Firmware actual:** `firmware/ir-tx-test`, con IR TX en GPIO23 e IR RX en GPIO27. Compila al 62,6 % de la flash y al 17,5 % de la RAM, así que hay espacio para los sensores.
- **Nube:**
  - Supabase ya tiene la tabla `telemetry` (`room_c`, `room_rh_pct`, `supply_c`) y la función `brisa_telemetry`.
  - El firmware ya tiene la cola de telemetría en LittleFS (`/telemetry-live` → `/telemetry-send`). Solo falta llenarla con lecturas reales.
- **App:** las pantallas Estado e Historial ya muestran temperatura, humedad y salida de aire cuando hay datos. Hoy dicen "sin datos todavía".
- **Pruebas en verde:** app 19/19, backend 9/9, simulador 15/15, RLS 1/1, y los 3 firmwares compilan.

## 2. Antes de conectar sensores (lo hace el dueño, guiado)

1. **Aplicar la migración `cloud/supabase/migrations/002_telemetry_guard.sql`** en el SQL Editor del proyecto **Brisa** de Supabase. Solo ese proyecto: no se abren los otros proyectos del dueño.
   - Descarta muestras con fecha futura o de hace más de 2 días, para que un reloj mal puesto no ensucie el historial.
   - Ya está probada en `cloud/supabase/rls.test.mjs`.
2. Cerrar los pendientes de la Fase 1, si da tiempo:
   - Serie F1.4 de 10 intentos × 3 posiciones, para medir la tasa de éxito con su intervalo.
   - Prueba del alcance con el LED de 47 Ω.

## 3. Montaje (sin USB hasta revisar la foto)

| Pieza | Pin del ESP32 | Notas |
|---|---|---|
| SHT31 / AHT20 (I²C) | SDA → GPIO21, SCL → GPIO22, VCC → 3V3, GND → GND | Con jumpers de 30 cm. **Al menos a 10 cm del ESP32** (el Wi-Fi y el regulador lo calientan y suben la lectura 1–3 °C si está pegado; Gemini sugirió 3 cm como mínimo absoluto) y fuera del chorro directo del aire. Comprobación: con el ESP32 encendido 30 min, la lectura no debe cambiar si alejas el sensor 10 cm más. |
| DS18B20 (sonda) | DATA → GPIO4, VCC → 3V3, GND → GND | **4,7 kΩ entre DATA y 3V3.** La punta va en la rejilla de salida del split. Con el cable de ~4,3 m, probar primero con 4,7 kΩ; si falla, bajar a 2,2 kΩ (dos de 4,7 kΩ en paralelo). |

Pruebas con el multímetro antes de enchufar:
- Sin corriente: que no haya continuidad entre 3V3 y GND.
- Con USB: 3,3 V en el VCC de cada sensor.

## 4. Firmware (Codex)

1. Agregar a `lib_deps`: `adafruit/Adafruit SHT31 Library` (o AHTX0), `paulstoffregen/OneWire` y `milesburton/DallasTemperature`. Fijar las versiones.
2. Leer cada 10 s.
   - Guardar en la cola existente una muestra por minuto (promedio): `ts` (hora NTP), `room_c`, `room_rh_pct` y `supply_c`.
   - Si un sensor falla, mandar `null` en ese campo. No inventar valores.
3. Crear primero un sketch de diagnóstico (`firmware/sensor-test`) que solo imprima las lecturas por serie. Integrar en `ir-tx-test` después de validarlo.
4. Medir y anotar en la bitácora:
   - Temperatura del cuarto frente a un termómetro de referencia.
   - Cuánto baja la salida de aire al arrancar el compresor (Δ y tiempo).
   Con eso se calibra el umbral de "efecto detectado" del [modelo de estado](../arquitectura/modelo-de-estado.md).

## 5. Después: datos y ML (Fase 3)

- Juntar al menos 2–3 semanas de datos **reales** antes de entrenar nada.
- Los datos crudos de la casa **no** se suben al repositorio (ver `.gitignore`).
- Comparar el simulador RC con los datos reales: es el primer resultado honesto del proyecto.

## 6. Mejoras anotadas en la revisión (no bloquean la Fase 2)

- **Apagado automático y rutinas (prioridad baja):** el dueño lo deja desactivado y lo valora solo como medida de seguridad. Hoy el apagado automático cuenta desde que se enciende y puede cortar una rutina larga. La app ya permite desactivarlo y avisa del conflicto. Mejor solución, que requiere reprogramar el ESP32: no contar el apagado automático mientras haya una rutina con hora de apagado en curso.
- **Contraseña del dispositivo en NVS sin cifrar.** Es aceptable para un prototipo en casa. En el producto final: activar *flash encryption* del ESP32.
- ~~Netlify~~: Claude borró el despliegue viejo el 2026-12-17 (ahora responde 404). El único sitio es https://brisa-ac.pages.dev.
- ✅ **T8 probada por el dueño:** controla el aire con datos móviles y desde otra red Wi-Fi. Opcional: 10 órdenes cronometradas y una rutina ejecutándose con el Wi-Fi caído.
