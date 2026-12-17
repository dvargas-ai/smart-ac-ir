# Resumen del trabajo de Codex

> **Revisado por Claude el 2026-12-17 y subido a GitHub.** Ver `docs/bitacora/2026-12-17.md` y `docs/guias/HANDOFF-FASE2.md`.

> Mantener siempre actualizado (ver `AGENTS.md` §5). Lo revisan Claude y el dueño antes de subir nada a git.

## Estado de las tareas

| Tarea | Estado | Notas |
|---|---|---|
| T1 · Importar el diseño "Brisa" a `app/` | hecha | Instalación, arranque, compilación y recorrido en Chrome verificados. |
| T2 · Contratos (MQTT, estado, API, datos) | hecha | Cuatro contratos, ADR 0002–0004 y esquema SQLite verificado. OpenAPI generado en T4. |
| T3 · Simulador del aire y del cuarto | hecha | Modelo RC, semana de 20.160 muestras sintéticas y 15 pruebas aprobadas. |
| T4 · Backend FastAPI | hecha | FastAPI y simulador verificados. MQTT con mocks. |
| T5 · Conectar la app al backend | hecha | Control, estado, historial, horarios y equipo conectados. Flujo probado en HTTPS y WSS de la LAN desde Windows. |
| T6 · Borrador del firmware ESPHome | parcial | YAML de laboratorio. Queda el puente al contrato y validación con ESPHome y hardware. |
| T7 · Validación IR con hardware | hecha | Protocolo TCL112AC confirmado por lazo; el aire obedece encendido, apagado, temperatura y Eco desde la PWA. Brillo del LED con 47 Ω no concluyente; series de alcance pendientes. |
| T8 · Brisa sin la laptop (Supabase + Cloudflare Pages) | hecha | Publicada en https://brisa-ac.pages.dev, funciona con la laptop cerrada. Probada por el dueño con datos móviles y desde otra red Wi-Fi (2026-12-17). Sitio viejo de Netlify borrado. |

## Cómo arrancar todo desde cero

1. Abre PowerShell en la raíz del proyecto con Node.js 24 y npm 11 disponibles.
2. Ejecuta `cd app`, luego `npm.cmd install` y `npm.cmd run dev`.
3. Abre [http://localhost:5173/](http://localhost:5173/) o la dirección que imprima Vite. Pulsa `Ctrl+C` en PowerShell para detener el servidor.
4. Para usar Control con el simulador, deja el backend en ejecución con `.\run.ps1` desde `backend/`. Instala antes sus dependencias según su README. La vista `/?preview=1` conserva la demostración de diseño.
5. En otra terminal, desde la raíz ejecuta `cd data-science` y `python -m venv .venv`.
6. Instala el simulador y las dependencias de prueba con `.\.venv\Scripts\python.exe -m pip install -e ".[test]"`.
7. Genera el CSV con `.\.venv\Scripts\python.exe -m climate_ds.simulation.generate` y ejecuta las pruebas con `.\.venv\Scripts\python.exe -m pytest -q`.

8. Para comprobar la compilación PWA en la PC, entra en `app/`, ejecuta `npm.cmd run build` y `npm.cmd run preview`, y abre `http://localhost:4173/`.

9. Para la prueba por Wi-Fi, sigue los pasos de HTTPS y Android del [README de la app](../../../app/README.md).

## Archivos tocados

Creados al iniciar T7. `docs/guias/protoboard/index.html`, `docs/guias/protoboard/README.md` y `docs/bitacora/codex/2026-12-15.md`. Se actualizó este resumen. La [sesión de hardware](2026-12-15.md) registra las comprobaciones pendientes antes de usar el puerto serie.

Foto del dueño guardada durante T7 en `docs/guias/fotos/t7-esp32-usb-derecha-2026-12-15.jpg`.

Foto de ambas placas guardada en `docs/guias/fotos/t7-protoboard-y-esp32-2026-12-15.jpg`.

Foto del multímetro guardada en `docs/guias/fotos/t7-multimetro-dt832-2026-12-15.jpg`. El dueño obtuvo una lectura estable de «0.06 a 0.07» con firme contacto entre las puntas. Pendiente medir el corte del riel azul derecho.

Cables de prueba ubicados en ambos extremos del riel azul derecho. Foto en `docs/guias/fotos/t7-prueba-riel-azul-derecho-2026-12-15.jpg`. El multímetro dio «1» fijo entre extremos y lecturas variables desde unos 19 Ω en la misma mitad, con contactos inestables.

Foto del cable GND conectado en `docs/guias/fotos/t7-gnd-esp32-2026-12-15.jpg`.

Foto de GND y 3V3 conectados en `docs/guias/fotos/t7-gnd-y-3v3-esp32-2026-12-15.jpg`.

Foto de la preparación de la prueba sin alimentación entre rieles en `docs/guias/fotos/t7-puntas-prueba-entre-rieles-2026-12-15.jpg`. Lectura reportada de «1» fijo en 200 Ω.

Foto del selector en 20 V DC en `docs/guias/fotos/t7-dt832-20v-2026-12-15.jpg`.

Foto del ESP32 alimentado para la prueba de rieles en `docs/guias/fotos/t7-esp32-alimentado-rieles-2026-12-15.jpg`.

Foto del USB desconectado y los cables de prueba retirados en `docs/guias/fotos/t7-usb-desconectado-sin-puntas-2026-12-15.jpg`.

Foto frontal del receptor en `docs/guias/fotos/t7-receptor-ir-frente-2026-12-15.jpg`. El dueño identificó el modelo como VS1838B.

Fotos del receptor colocado en `docs/guias/fotos/t7-receptor-montado-arriba-2026-12-15.jpg` y `docs/guias/fotos/t7-receptor-montado-frente-2026-12-15.jpg`. La orientación se corrigió en `docs/guias/protoboard/index.html`.

Foto del capacitor «104» colocado en `docs/guias/fotos/t7-capacitor-104-b9-b10-2026-12-15.jpg`.

Foto del primer extremo del cable de tierra del receptor en `docs/guias/fotos/t7-gnd-receptor-un-extremo-2026-12-15.jpg`. C9 aún queda tapado en la foto.

C9 confirmado en `docs/guias/fotos/t7-gnd-receptor-c9-2026-12-15.jpg`. El plano `docs/guias/protoboard/index.html` sitúa la otra punta justo debajo del blanco.

Foto de tierra del receptor completa en `docs/guias/fotos/t7-gnd-receptor-riel-azul-2026-12-15.jpg`.

Foto del capacitor junto al receptor en `docs/guias/fotos/t7-vcc-receptor-capacitor-estorba-2026-12-15.jpg`. Pendiente verificar su traslado a D9/D10 y la conexión de VCC.

Traslado del capacitor a D9/D10 verificado en `docs/guias/fotos/t7-capacitor-d9-d10-2026-12-15.jpg`. Pendiente reponer los cables rojo y marrón del receptor.

Foto con tierra y VCC repuestos en `docs/guias/fotos/t7-gnd-y-vcc-receptor-2026-12-15.jpg`.

Fotos de OUT a D27 en `docs/guias/fotos/t7-senal-protoboard-2026-12-15.jpg`, `docs/guias/fotos/t7-senal-esp32-arriba-2026-12-15.jpg` y `docs/guias/fotos/t7-senal-esp32-debajo-2026-12-15.jpg`. Añadida la prueba sin corriente a `docs/guias/protoboard/index.html`.

Foto de los cables de prueba del receptor en `docs/guias/fotos/t7-receptor-puntas-e9-e10-2026-12-15.jpg`. El dueño reportó «1» fijo en 200 Ω.

Foto de la escala de voltaje para el receptor en `docs/guias/fotos/t7-dt832-20v-receptor-2026-12-15.jpg`.

Foto de las puntas para medir OUT en `docs/guias/fotos/t7-puntas-out-e8-e9-2026-12-15.jpg`.

Creados `firmware/tools/capture_ir.py` y `firmware/tools/README.md`. Lectura de OUT en reposo reportada en 3,16 V. Capturas del control pendientes.

Primera captura real en `firmware/ir-research/captures/2026-12-15/power-1.txt` y resumen en `firmware/ir-research/captures/RESUMEN.md`. Se actualizó el script para conservar varias tramas consecutivas y se probó con un puerto simulado.

Primera captura real con estado completo en `firmware/ir-research/captures/2026-12-15/power-2.txt`. El registro de capturas incluye ambas tramas de la pulsación.

Primera captura de apagado en `firmware/ir-research/captures/2026-12-15/power-3.txt`. Estado `Power: Off` confirmado y anotado en el registro de capturas.

Intento de bajar temperatura en `firmware/ir-research/captures/2026-12-15/temp-bajar-1.txt`. El dueño vio 25 °C y la trama guardada indica 26 °C. Discrepancia pendiente de confirmar con otra pulsación.

Consigna de 24 °C confirmada en `firmware/ir-research/captures/2026-12-15/temp-bajar-2.txt`, coincidente con la pantalla del control.

Foto del montaje sin cables de prueba en `docs/guias/fotos/t7-receptor-listo-captura-2026-12-15.jpg`.

Foto de la cara plana del transistor en `docs/guias/fotos/t7-transistor-2n2222a-1726-2026-12-15.jpg`. Marcado 2N2222A 1726. Orden de patas pendiente de comprobar.

Foto de la perilla en hFE en `docs/guias/fotos/t7-dt832-hfe-2026-12-15.jpg`.

Fotos del transistor en el lado NPN en `docs/guias/fotos/t7-transistor-en-npn-2026-12-15.jpg` y `docs/guias/fotos/t7-transistor-hfe-invertido-2026-12-15.jpg`. Los primeros intentos dieron `000`. Tras ajustar el contacto apareció `023` en `docs/guias/fotos/t7-transistor-hfe-023-2026-12-15.jpg`. Pendiente comparar la orientación contraria con buen contacto.

El dueño indicó que la cara plana apunta hacia los conectores de las puntas en las fotos `docs/guias/fotos/t7-transistor-hfe-cara-plana-023-2026-12-15.jpg` y `docs/guias/fotos/t7-transistor-hfe-cara-plana-022-2026-12-15.jpg`. La lectura invertida reportada fue `000`. Pendiente corroborar por diodo.

Foto del DT832 en diodo en `docs/guias/fotos/t7-dt832-modo-diodo-2026-12-15.jpg`.

El dueño reportó aproximadamente 746 en modo diodo desde la pata central hacia cada lateral. Resultado consistente con base central. Pendiente distinguir emisor y colector.

Preparación de la medición hFE con extensiones. Azul en B del lado NPN, registrado en `docs/guias/fotos/t7-extension-b-npn-2026-12-15.jpg`.

Verde en E superior y azul en B, foto en `docs/guias/fotos/t7-extensiones-e-b-npn-2026-12-15.jpg`. Falta el cable de C.

Amarillo añadido en C. Las tres extensiones constan en `docs/guias/fotos/t7-extensiones-e-b-c-npn-2026-12-15.jpg`.

Fotos de hFE con extensiones en `docs/guias/fotos/t7-transistor-extensiones-conectadas-2026-12-15.jpg`, `docs/guias/fotos/t7-transistor-hfe-extensiones-000-2026-12-15.jpg` y `docs/guias/fotos/t7-transistor-hfe-extensiones-invertido-2026-12-15.jpg`. Ambas lecturas fueron `000`. Pendiente la comparación en protoboard entre H47, H46 y H45.

Foto horizontal de referencia en `docs/guias/fotos/t7-orientacion-protoboard-transistor-2026-12-15.jpg`. Pendiente foto del transistor solo en H47/H46/H45.

Transistor colocado cerca del 15 inferior en `docs/guias/fotos/t7-transistor-cerca-de-15-2026-12-15.jpg`. Pendiente corregir posición al 45 inferior.

Foto corregida del transistor en H47/H46/H45 en `docs/guias/fotos/t7-transistor-h47-h46-h45-2026-12-15.jpg`. Resistencia de prueba medida en 9,94–10 kΩ. Pendiente revisar su colocación entre I47 e I46.

La nota de estado de las 22:50 en `docs/guias/HANDOFF-CODEX-FASE1.md` sustituyó la comparación externa del transistor. Emisor montado con Claude y revisado sin corriente. Franja del capacitor de 100 µF hacia el riel azul, revisada en `docs/guias/fotos/t7-emisor-polaridad-100uf-2026-12-15.jpg`. Pendientes preparar el DT832 en 20 V DC y medir los dos rieles.

El dueño midió 5 V en el riel del emisor con USB. Pendiente medir el riel de 3,3 V del receptor con ambos circuitos instalados.

Con ambos circuitos instalados el receptor mantuvo 3,28 V. Creados `firmware/ir-tx-test/platformio.ini`, `firmware/ir-tx-test/src/main.cpp` y `firmware/ir-tx-test/README.md`. Actualizado `firmware/README.md`. Compilación, carga por COM9 y diagnóstico serie comprobados. Primera emisión pendiente.

El dueño no vio destello en ninguna orientación del transistor. En lazo se recibieron bloques `UNKNOWN`. La cámara frontal sí mostró el destello del control original. COM9 completó el diagnóstico de cinco tandas. Pendiente probar el LED suelto en modo diodo.

El LED suelto mostró aproximadamente 1,5 V de caída en directa y `1` al invertir las puntas. Pendiente la prueba óptica aislada con corriente limitada.

Primera posición del LED para la prueba aislada en `docs/guias/fotos/t7-led-prueba-aislada-primera-posicion-2026-12-15.jpg`. Pendiente confirmar A20 para la pata larga y A21 para la corta.

El dueño confirmó A20/A21 de palabra y seleccionó una resistencia de 457 Ω para la prueba aislada con 3,3 V.

El [16 de diciembre](2026-12-16.md) se pausó la prueba aislada y se priorizó comprobar fuera del circuito la resistencia original de serie del LED, I51–H56, ante la sospecha de un valor equivocado.

El dueño confirmó y retiró la resistencia de 10 kΩ. Se indicó reconstruir el emisor sin USB ni LED: 10 kΩ en G46–G40, 470 Ω en I54–I46 y 100 Ω en I51–H56. Pendiente la revisión del montaje.

Creados en T1.
- `app/index.html`
- `app/package.json`
- `app/package-lock.json`
- `app/tsconfig.json`
- `app/vite.config.ts`
- `app/public/favicon.png`
- `app/public/icon.svg`
- `app/public/manifest.webmanifest`
- `app/src/App.tsx`
- `app/src/index.css`
- `app/src/main.tsx`
- `app/src/store.tsx`
- `app/src/vite-env.d.ts`
- `app/src/components/Dial.tsx`
- `app/src/components/Icon.tsx`
- `app/src/components/Logo.tsx`
- `app/src/components/TempChart.tsx`
- `app/src/components/ui.tsx`
- `app/src/lib/data.ts`
- `app/src/lib/format.ts`
- `app/src/screens/Control.tsx`
- `app/src/screens/Device.tsx`
- `app/src/screens/History.tsx`
- `app/src/screens/Onboarding.tsx`
- `app/src/screens/Schedules.tsx`
- `app/src/screens/Settings.tsx`
- `app/src/screens/Status.tsx`
- `app/src/screens/StyleGuide.tsx`
- `docs/bitacora/codex/2026-12-13.md`

Modificados en T1.

- `app/README.md`
- `docs/bitacora/codex/RESUMEN.md`


Se creó y retiró `app/public/.gitattributes` durante la importación. npm y Vite generaron `app/node_modules/` y `app/dist/` para las comprobaciones locales.

Creados en T2.

- `docs/arquitectura/api.md`
- `docs/arquitectura/contrato-mqtt.md`
- `docs/arquitectura/esquema-datos.md`
- `docs/arquitectura/modelo-de-estado.md`
- `docs/decisiones/0002-contrato-dispositivo-y-estado.md`
- `docs/decisiones/0003-rest-y-websocket.md`
- `docs/decisiones/0004-persistencia-sqlite.md`

Modificados en T2.

- `backend/README.md`
- `docs/bitacora/codex/2026-12-13.md`
- `docs/bitacora/codex/RESUMEN.md`

Creados en T3.

- `data-science/pyproject.toml`
- `data-science/src/climate_ds/__init__.py`
- `data-science/src/climate_ds/simulation/__init__.py`
- `data-science/src/climate_ds/simulation/config.py`
- `data-science/src/climate_ds/simulation/default.toml`
- `data-science/src/climate_ds/simulation/model.py`
- `data-science/src/climate_ds/simulation/generate.py`
- `data-science/tests/test_simulation.py`
- `data-science/tests/test_week.py`
- `data-science/data/synthetic/brisa-week.csv`
- `data-science/data/synthetic/README.md`
- `docs/decisiones/0005-simulador-termico-rc.md`

Modificados en T3.

- `data-science/README.md`
- `docs/bitacora/codex/2026-12-13.md`
- `docs/bitacora/codex/RESUMEN.md`

El entorno de Python y los archivos de caché de T3 son generados e ignorados.

Creados en el avance de T5.

- `app/public/icon-192.png`
- `app/public/icon-512.png`
- `app/src/service-worker.js`

Modificados en el avance de T5.

- `app/README.md`
- `app/index.html`
- `app/public/manifest.webmanifest`
- `app/src/App.tsx`
- `app/src/main.tsx`
- `app/src/screens/Control.tsx`
- `app/src/screens/Onboarding.tsx`
- `app/src/screens/Settings.tsx`
- `app/vite.config.ts`
- `docs/bitacora/codex/2026-12-13.md`
- `docs/bitacora/codex/RESUMEN.md`

Creados para la vista previa HTTPS de T5.

- `app/scripts/preview-lan.mjs`
- `app/scripts/preview-lan.ps1`
- `Brisa-LAN-CA.crt` (certificado público en la entrega local)

Modificados en la revisión visual y de HTTPS.

- `app/README.md`
- `app/src/index.css`
- `app/src/screens/Control.tsx`
- `app/src/screens/Status.tsx`
- `app/src/screens/StyleGuide.tsx`
- `docs/bitacora/codex/2026-12-13.md`
- `docs/bitacora/codex/RESUMEN.md`

Modificados en la corrección del aviso.

- `app/src/App.tsx`
- `app/src/components/ui.tsx`
- `app/src/screens/Control.tsx`
- `app/README.md`
- `docs/bitacora/codex/2026-12-13.md`
- `docs/bitacora/codex/RESUMEN.md`

Modificados en el ajuste del halo del dial.

- `app/src/components/Dial.tsx`
- `app/README.md`
- `docs/bitacora/codex/2026-12-13.md`
- `docs/bitacora/codex/RESUMEN.md`

Creados al integrar T4, T5 y el borrador T6.

- `backend/requirements.txt`, `backend/run.ps1`, `backend/pytest.ini`
- `backend/src/climate_api/__init__.py`, `backend/src/climate_api/__main__.py`
- `backend/src/climate_api/api.py`, `backend/src/climate_api/config.py`, `backend/src/climate_api/device.py`
- `backend/src/climate_api/estimates.py`, `backend/src/climate_api/models.py`, `backend/src/climate_api/schema.sql`, `backend/src/climate_api/service.py`
- `backend/tests/test_api.py`
- `app/src/lib/api.ts`, `app/src/lib/api.test.ts`, `app/src/lib/liveStore.ts`, `app/src/lib/useHistory.ts`
- `docs/decisiones/0006-proxy-local-y-demo-brisa.md`, `docs/bitacora/codex/2026-12-14.md`
- `firmware/esphome/brisa.yaml`

Modificados en la misma sesión.

- `.env.example`, `backend/README.md`, `docs/arquitectura/api.md`, `docs/bitacora/codex/RESUMEN.md`
- `app/README.md`, `app/package.json`, `app/package-lock.json`, `app/vite.config.ts`, `app/scripts/preview-lan.ps1`
- `app/src/App.tsx`, `app/src/store.tsx`, `app/src/lib/format.ts`, `app/src/components/TempChart.tsx`
- `app/src/screens/Control.tsx`, `app/src/screens/Status.tsx`, `app/src/screens/History.tsx`, `app/src/screens/Schedules.tsx`, `app/src/screens/Device.tsx`, `app/src/screens/Settings.tsx`
- `firmware/README.md`, `firmware/esphome/secrets.yaml.example`

## Puntos para revisar con cuidado

- La revisión de temporizador y gestos modificó `app/index.html`, `app/src/App.tsx`, `app/src/components/ui.tsx`, `app/src/index.css`, `app/src/lib/api.test.ts`, `app/src/screens/Control.tsx`, `app/src/screens/History.tsx`, `app/src/screens/Schedules.tsx`, `app/src/screens/Status.tsx`, `backend/src/climate_api/models.py`, `backend/tests/test_api.py`, `app/README.md`, `backend/README.md`, `docs/arquitectura/api.md` y `docs/arquitectura/contrato-mqtt.md`. Se creó `app/src/lib/timer.ts` y se regeneró `app/dist/`. La [bitácora del 14](2026-12-14.md) registra las pruebas y lo pendiente. El temporizador funciona de 30 min a 8 h con el simulador. En Android físico y con el equipo real está pendiente comprobar esta revisión.

- Revisar los cambios de arranque en `app/vite.config.ts` e `index.html`. Los hashes de los 23 archivos de código, estilos y recursos públicos importados coinciden con la exportación.
- Las ocho pantallas se recorrieron en Chrome de escritorio con los datos de demostración. Comparación píxel a píxel, teléfono físico, instalación de la PWA y carga de fuentes sin red: no probados. **NO PROBADO CON HARDWARE**.
- Las versiones y los intentos de instalación y arranque constan en la [bitácora de T1](2026-12-13.md).

- Revisar el mapeo MQTT a ESPHome, los tiempos y umbrales iniciales y la lógica de sincronización cuando se implementen los adaptadores. Los contratos y las pruebas de SQLite constan en la [bitácora de T2](2026-12-13.md).

- La semana de T3 está etiquetada como sintética. Su SHA-256 se reprodujo con otra ejecución, y la ficha describe qué estado se aplica antes y después de cada instante de muestra. Los parámetros de temperatura, humedad y salida no se calibraron con sensores.

- La vista de presentación se abre con `/?preview=1`. Se comprobó la vista normal a 390 px y la recarga sin red en Chrome local. Hay un lanzador de HTTPS por Wi-Fi. Se validó TLS desde la PC. Se confirmó la regla entrante limitada a la subred local. Falta instalar y verificar desde el teléfono.

- El aviso conserva el desplazamiento de Control y responde a ambos gestos en Chrome emulado. Falta comprobar esa corrección en el Android físico.

- Se verificó el margen del halo del dial a 23 y 24 °C en Chrome. La compilación corregida se sirve por el HTTPS local.

- Revisar la lista para Claude del [14 de diciembre](2026-12-14.md). Quedan Android físico con datos en vivo, autenticación de la instalación y el puente MQTT del firmware de laboratorio.

## Preguntas para el dueño

- Para la instalación LAN, queda por decidir si se añade la autenticación con contraseña y sesión propuesta en la auditoría.

### Animación compartida de selección

Se ajustó al video facilitado por el dueño. `app/src/components/ui.tsx`, `app/src/App.tsx` y `app/src/index.css` comparten la cápsula animada. También se actualizaron `app/src/screens/History.tsx`, `app/src/screens/Schedules.tsx` y `app/README.md` y se regeneró `app/dist/`. La [bitácora del 14](2026-12-14.md) registra la verificación en Chrome móvil y HTTPS LAN. Android físico, Primer uso y Guía de estilo quedan no probados en esta revisión.

### Personalización de apariencia

Se añadieron seis acentos y la intensidad de vidrio en Ajustes. Se crearon `app/src/lib/appearance.ts` y `app/src/lib/appearance.test.ts`. Se actualizaron `app/src/store.tsx`, `app/src/index.css`, `app/src/screens/Settings.tsx`, `app/src/screens/Control.tsx`, `app/src/components/ui.tsx`, `app/src/components/Dial.tsx`, `app/src/components/Logo.tsx` y `app/README.md`. Se regeneró `app/dist/`. El ajuste visual se guardó y se verificó mediante recarga en Chrome móvil emulado. Android físico queda no probado. [Registro del 14](2026-12-14.md).

### Color personalizado y restablecimiento

Se añadieron el selector nativo de color y el restablecimiento de Brisa al 50 % de vidrio. Modificados `app/src/lib/appearance.ts`, `app/src/lib/appearance.test.ts`, `app/src/screens/Settings.tsx`, `app/src/store.tsx`, `app/src/index.css` y `app/README.md`. Se regeneró `app/dist/`. El resultado se verificó en Chrome móvil emulado y mediante HTTPS LAN. El selector nativo de Android físico queda no probado. [Registro del 14](2026-12-14.md).

### Revisión del emisor rearmado

Las tres fotos del rearmado se guardaron en `docs/guias/fotos/` como `t7-emisor-rearmado-1000117935-2026-12-16.jpg`, `t7-emisor-rearmado-1000117936-2026-12-16.jpg` y `t7-emisor-rearmado-1000117937-2026-12-16.jpg`. Se ven las tres resistencias y el LED. Quedan pendientes las conexiones que tapan los conectores, la medición entre rieles con USB desconectado y la prueba de emisión. [Registro del 16](2026-12-16.md).
La medición entre rieles del emisor con el USB desconectado dio «1» estable en 200 Ω. Se indicó reconectar por USB para continuar. La emisión sigue pendiente.
El dueño confirmó que encendió la luz roja del ESP32 tras reconectar el USB. Pendiente repetir la prueba óptica con la cámara lista.
El firmware confirmó por COM9 que ejecutó las cinco tandas de la prueba `led` tras el rearmado. Pendiente comprobar el resultado óptico con la cámara.
El dueño no vio destellos tras el rearmado. Pendiente medir con USB desconectado el recorrido entre el riel rojo del emisor y la pata larga del LED en J51.
El recorrido completo riel rojo–pata larga del LED dio «1» fijo en 200 Ω. Pendiente comprobar el tramo riel rojo–H56 antes de mover componentes.
La medición riel rojo–H56 también dio «1» en 200 Ω. Pendiente revisar el puente J56–riel rojo del emisor con el USB desconectado.
El dueño añadió el puente faltante de J56 al riel rojo. Pendiente comprobar el recorrido completo hasta la pata larga del LED.
Con el puente nuevo, el recorrido completo sigue fuera de escala. Pendiente medir riel rojo–H56 para localizar el corte.
Riel rojo–H56 sigue en «1» tras instalar el puente. Pendiente foto perpendicular del tramo alrededor del número 55 para comprobar la fila real de ambos extremos.
Revisadas las fotos nuevas `docs/guias/fotos/t7-puente-j56-1000117945-2026-12-16.jpg` y `docs/guias/fotos/t7-puente-j56-1000117946-2026-12-16.jpg`. El punto de inserción en H56 queda tapado. Pendiente medir el puente nuevo separado de la protoboard.
El puente separado mide cerca de 0 Ω. Pendiente comprobar la unión J56–pata de 100 Ω usando el extremo libre del puente como punto de medida.
Confirmada continuidad desde J56 hasta el extremo de la resistencia de 100 Ω cercano al 55. Pendiente medir la conexión al riel rojo usando la pata del condensador como contacto.
Confirmada continuidad del riel rojo a la entrada de la resistencia de 100 Ω tras colocar el puente. Pendiente medir hasta el ánodo del LED.
Comprobado el recorrido del riel rojo al ánodo a través de la resistencia de 100 Ω tras añadir el puente J56. Pendiente repetir la prueba óptica.
El ESP32 ejecutó por COM9 las cinco tandas tras corregir el puente J56. Pendiente confirmación visual de la emisión.
No hubo destello tras corregir J56. Pendiente comprobar continuidad del cátodo J49 a la pata H45 del transistor.
Confirmada continuidad del cátodo J49 a H45. Pendiente comprobar H47 a tierra.
H47 a riel azul dio «1». Pendiente revisar o instalar el retorno desde F47 al riel azul del emisor.
El dueño informó que conectó el puente a tierra. Pendiente repetir la medición H47–riel azul.
Encontrado y retirado un puente F46–riel azul que ponía la base directamente a tierra. Confirmada la continuidad H47–riel azul con el puente en F47. Pendiente repetir la prueba óptica.
El ESP32 ejecutó las cinco tandas con la conexión a tierra de F47 corregida. Falta confirmar si la cámara captó el destello.
Posibles destellos tenues tras corregir F47. Se repitieron las cinco tandas con las luces apagadas. Pendiente confirmación visual.
El dueño confirmó destellos tenues con las luces apagadas. Emisión óptica verificada. Quedan la decodificación en lazo y la respuesta del aire.
Lazo verificado para Apagar. El VS1838B recibió las dos tramas TCL112AC de 112 bits y ambas coincidieron byte a byte. Pendiente respuesta del aire real y alcance.
Iniciada F1.4 con una orden de encendido a 24 °C en frío, a 1 m según la preparación indicada. El receptor local confirmó las dos tramas. Pendiente confirmación de la respuesta del aire.
Primer encendido del aire real confirmado por el dueño en la posición preparada para 1 m. La serie de alcance todavía no está completa.
Enviado cambio de 24 a 25 °C en frío con encendido mantenido. Coincidencia exacta en el receptor local. Pendiente respuesta del aire.
El dueño confirmó el cambio a 25 °C con el equipo real. Último estado enviado: encendido, frío a 25 °C, ventilador bajo. Quedan el apagado directo y las pruebas de alcance.
Prueba de alcance iniciada con 26 °C y Apagar separados por 11,03 s. La consola confirmó transmisión y el lazo local no decodificó esta vez. Pendientes distancia y respuesta física para contabilizar el resultado.
El aire aceptó 26 °C. El primer Apagar falló después de mover el emisor unos 20 cm más lejos, junto a la pared. Apagar se repitió desde más cerca. Pendiente confirmar si el aire lo recibió.
Confirmado Apagar desde más cerca. Todavía no se aisló el efecto de distancia y orientación en la posición junto a la pared. Pendiente medir fiabilidad desde la ubicación final.

### Control real por Wi-Fi

Cargado el firmware de laboratorio por COM9. Implementado adaptador LAN, vinculación local y PWA sobre HTTPS en la misma dirección de prueba. `backend/run.ps1` inicia FastAPI después de vincular, y el lanzador de HTTPS de `app/scripts/` sirve la PWA. La PC debe seguir encendida. El nodo puede usar un cargador USB de 5 V tras emparejarse. Pruebas de software aprobadas (9 backend y 8 frontend). Los archivos, la decisión y el detalle están en el [registro del 16](2026-12-16.md). Vinculado a la red doméstica. Verificados la orden Apagar por HTTPS y el reporte del ESP32 por WSS. Pendiente probar desde Android y con el ESP32 en cargador. Horarios semanales y sensores pendientes.
También pasó TypeScript. Se comprobó que el backend arrancó tras la vinculación local.

### Guía real de conexión y control sin sensores

La PWA detecta por separado la PC y el ESP32, guía en el primer uso y habilita Control sin requerir telemetría. Estado e Historial explican las lecturas pendientes. La guía está disponible en Equipo. Verificado en Chrome móvil emulado por HTTPS con el ESP32 real, incluso con WebSocket inaccesible y tras recuperar la red. Android físico pendiente. [Registro y archivos](2026-12-16.md).
El dueño confirmó encendido desde Android. Se corrigió la superposición del texto entre los botones en `app/src/components/Dial.tsx` y se actualizó `app/README.md`. Compilación HTTPS verificada en Chrome móvil emulado a 280, 320, 393 y 412 px, con y sin lectura ambiente.
Restauradas Escenas y Extras y rediseñado Apagar en en `app/src/screens/Control.tsx`. El ESP32 reportó el temporizador de 30 min. El reloj interno del aire y el vencimiento físico siguen pendientes de comprobar. Se registró y restauró una orden enviada durante la prueba. Sensores quedan para fase 2.
Iniciada la validación de extras con el mando original. El lector `firmware/tools/capture_ir.py` admite el firmware LAN y queda documentado en `firmware/tools/README.md`.
Primera trama de la ronda de oscilación guardada con vertical continua y horizontal apagada. La pulsación de origen quedó ambigua. Se abrió otra captura.
Pulsación aislada de Oscilar vertical comprobada en recepción: vertical pasó a Auto, con horizontal apagada. Pendiente capturar reactivación.
Oscilar vertical Auto ↔ continua confirmado en recepción del mando real. Falta retransmisión verificada con la aleta del aire. Siguiente captura: Oscilar horizontal.
Oscilar horizontal On confirmado en la trama del mando con la vertical aún continua. Pendiente confirmar desactivación aislada y respuesta física desde Brisa.
Oscilar horizontal On ↔ Off confirmado en recepción. Pendiente validar el movimiento físico al emitir desde Brisa. Siguiente captura: Eco.
Eco On comprobado en recepción. Al activarlo con el mando, la consigna pasó de 23 a 26 °C. Pendiente Eco Off y emisión desde Brisa.
Eco On ↔ Off confirmado en recepción. Al apagar Eco, el mando dejó la consigna en 26 °C. Siguiente captura: Turbo.
El temporizador emitió Apagar a las 07:15:49 según el ESP32. Esa emisión coincidió con la primera escucha de Turbo. El lector LAN ahora descarta ráfagas que identifica como propias. Pendiente captura aislada del mando.
Se añadió captura por tandas para evitar un turno por botón. Escucha de tres pulsaciones abierta, pendiente recepción. La segunda escucha aislada de Turbo no guardó trama.
La primera tanda grupal no produjo tramas al consultar la escucha activa. Pendiente comprobar una señal básica cerca del receptor antes de repetir Turbo y Sueño.
COM9 no respondió mientras el nodo seguía en Wi-Fi. Se reinició el ESP32 por RTS con el aire reportado apagado y sin temporizador. Confirmado arranque por USB. Pendiente nueva señal del mando.
Recepción recuperada en COM9. Subir temperatura produjo TCL112AC a 29 °C en frío, fan Quiet, Eco y Turbo apagados. Pendiente tanda Turbo y Sueño.
Tanda Turbo y Sueño guardada. Turbo quedó Off en la trama normal de la primera pulsación. Sueño conservó 29 °C y cambió el ventilador de Quiet a Auto en la segunda. Pendiente una tanda de Turbo partiendo de Auto y validación de Sueño.
Turbo en dos pulsaciones alternó ventilador Alta y Auto a 29 °C. El campo estándar Turbo seguía Off y cambiaron bytes adicionales del mando. Siguiente captura: Sueño dos veces desde Auto.
Ya cargada la prueba LAN de Oscilar vertical, Oscilar horizontal y Eco. Las tres opciones se anuncian en HTTPS con el nodo en línea. Pendiente verificar respuestas físicas desde Brisa. Sueño alternó Auto/Quiet a 29 °C sin campo independiente confirmado. Turbo y Sueño siguen en investigación. Detalle de archivos y pruebas en el registro del 16.
Oscilar vertical desde Brisa verificado físicamente por el dueño en Frío. La API registró órdenes horizontales posteriores en modo Ventilador. Pendiente confirmar si movieron la aleta horizontal y probar Eco.
Oscilar horizontal verificado como orden recibida mediante el pitido del aire. El dueño confirmó que su unidad no admite movimiento horizontal. Siguiente prueba física: Eco en Frío.
Eco activado desde Brisa en el aire real: pitido y panel a 26 °C, concordantes con el estado del ESP32. Pendiente comprobar la desactivación.
Confirmado Eco apagado y consigna fija en 26 °C en el aire real. Preparado Turbo con las tramas específicas del mando y conservación de la velocidad previa. Pendiente prueba física de activación y desactivación.
Firmware de prueba de Turbo cargado por COM9 y capacidad visible por HTTPS. Pendiente respuesta física.
Sueño habilitado para pruebas junto con Turbo. ESP32 en línea con ambas capacidades por HTTPS y PWA publicada localmente. Sueño usa Quiet a la misma temperatura y conserva la velocidad normal para restaurarla. Captura, archivos, pruebas y límites en la bitácora del 16.
Turbo y Sueño probados desde Brisa en el aire real. Confirmados los cambios de velocidad y consigna constante a 26 °C. Restan funciones avanzadas. Primera tanda: Display.
Display apagado y encendido confirmados en capturas TCL112AC. Pendiente retransmisión desde Brisa. Siguiente tanda: Mute.
Mute identificado como ventilador silencioso. Rótulo actualizado y compilación servida. Pendiente captura de desactivación.
Mute aislado repitió Quiet activo a 29 °C. Salida de Quiet pendiente. Siguiente prueba: Viento suave.
Viento suave alternó Quiet Off → On en captura. Su trama On coincide con Mute. Siguiente prueba: I Feel.
I Feel alternó los bytes 6 y 11; resultado físico y el significado del valor adicional siguen pendientes. Siguiente captura: Clean con el mando en apagado.
Display integrado en firmware, API y PWA como prueba. El mando de la foto no muestra Clean. Pendiente comprobar la respuesta física de la luz del panel.

- T7 (2026-12-16, 12:15): Display verificado en el aire real. Pendiente aislar Mute apagado y probar I SET. I Feel queda ligado a la fuente de temperatura de fase 2. Sin confirmación para Viento suave o Autolimpieza en el CS-12H.

- T7 (2026-12-16, 12:19): fase 1 cerrada para el alcance validado en el Longtime CS-12H. Control LAN oculta Oscilar horizontal y los extras avanzados que el nodo no anuncia. Luz del panel queda disponible. Diferidos I Feel con sensor, Mute, Viento suave, Autolimpieza e I SET. Cambios en app/src/screens/Control.tsx, app/README.md y las dos bitácoras. Compilación servida por HTTPS, Tipos y 8 pruebas aprobadas.

- T7 (2026-12-16, 12:26): Luz del panel queda accesible directamente desde Extras hasta que haya más funciones avanzadas. Avanzado reutiliza el tirador deslizable. Cambios en Control.tsx, app/README.md y ambas bitácoras. Compilación HTTPS, TypeScript y 8 pruebas verificados.

- T8 (2026-12-16): implementación local preparada para revisión. Supabase, Auth y RLS, PWA estática y firmware por HTTPS. Inicio local: mantener VITE_DATA_SOURCE=local y el arranque existente con FastAPI. Nube: seguir cloud/README.md, configurar el proyecto autorizado en .env, compilar desde app con npm.cmd run build:cloud y vincular el ESP32 por USB tras revisión. Consultar la entrada T8 del 2026-12-16 para los archivos, pruebas y pendientes. El ESP32 real, los datos móviles, el corte de Wi-Fi y la latencia siguen sin verificar.

- Entrega T8 para Claude: docs/guias/REVISION-CLAUDE-T8.md. Panel Supabase revisado en Chrome. Hay un proyecto de tienda en la organización Free y falta provisionar un proyecto aparte para Brisa tras revisión.

- T8 revisión de Claude: aplicados los cinco cambios. NVS coincide a nivel de tabla y queda pendiente comprobar conservación en la placa. TLS persistente con instrumentación y referencia de PC de 430,7 → 226,45 ms. Raíces múltiples y registro público deshabilitado como requisito de puesta en marcha. Archivos y pruebas en la bitácora del 2026-12-16.
- T8 puesta en marcha iniciada. Compilación de subida directa disponible con npm.cmd run build:cloud-direct. Pendiente configuración real y prueba de aceptación.
- T8: la migración se aplicó al proyecto Brisa en Supabase. Dormitorio tiene las dos cuentas asociadas y sigue esperando su primer pulso. Pendientes PostgREST real, .env, vinculación física y publicación.
- T8: .env configurado con valores públicos de Brisa. Siete accesos anónimos rechazados contra PostgREST real. Paquete PEM validado con el host desde PC. Pendiente PostgREST con cuenta ajena y verificación por USB.
- T8: iniciada prueba de cuenta ajena mediante cloud/supabase/check-live.py. Pendiente ingreso local del dueño y resultado antes de conectar la placa.
- T8: aislamiento en PostgREST real verificado con anónimo y con la tercera cuenta. COM9 respondió con Wi-Fi activo antes de la carga. Queda la carga, validación posterior y vínculo de nube.
- T8: firmware cargado en COM9 y Wi-Fi verificado después del reinicio. Queda vincular el nodo a Supabase y comprobar su pulso.
- T8: consola de vinculación abierta en COM9 con --from-env. Pendiente ingreso local y comprobación del primer pulso en Brisa.
- T8: nodo vinculado y primer pulso verificado en Supabase para Dormitorio a las 17:30:20 de Ecuador. Revisión de configuración aplicada 1/1. Quedan PWA pública y prueba física remota.
- T8: PWA de nube compilada y auditada en app/dist para Netlify Drop. Pendientes inicio de sesión, publicación y prueba con datos móviles.
- T8: Netlify Drop recibió el ZIP que contiene app/dist y asignó https://thriving-chimera-dcbaf0.netlify.app/. Estado privado en Netlify; falta acceso público y pruebas remotas.
- T8: PWA pública confirmada sin sesión de Netlify en https://thriving-chimera-dcbaf0.netlify.app/. Pendiente validar órdenes reales con laptop apagada y datos móviles.
- T8: funcionamiento con laptop cerrada reportado por el dueño. Prueba desde otra red y latencias pendientes. Sello Netlify verificado como bloqueado en el plan actual.
- T8: ZIP verificado para Cloudflare Pages Free en app/brisa-cloudflare-pages.zip. Mismo Supabase. Pendientes subida directa y prueba desde el nuevo dominio.
- T8: URL de Cloudflare Pages https://brisa-ac.pages.dev/ publicada por subida directa. Formulario de Brisa verificado sin marca de Netlify. Pendiente prueba de órdenes desde el nuevo dominio.
- T8: funcionamiento en Pages reportado. ZIP de actualización local preparado para Horarios, rapidez de encolado y reanudación. 11 pruebas aprobaron. Pendientes revisión, publicación y medición en el celular.
- T8: actualización de límites, horarios, reanudación y encolado publicada en https://brisa-ac.pages.dev/. Bundle nuevo verificado por HTTPS.
- T8: antes de las 21:00 se confirmaron ambos horarios diarios activos, con configuración 11/11 aplicada y pulso reciente. Ejecución física pendiente de observar.

- T7 (2026-12-17): esquema del montaje IR documentado en el chat, contrastado con la guía, el firmware y la prueba anterior. Archivos tocados en esta consulta: bitácora del día y este resumen. Sin inspección física nueva.

- T7 (2026-12-17): creados docs/guias/protoboard/brisa-montaje.svg y brisa-esquema.svg para mostrar el montaje IR. SVG y referencias verificados con ElementTree. Pendiente cotejar los extremos ocultos en la foto. También se actualizaron la bitácora del día y este resumen.
