// Prueba 1: lector del control remoto (basado en el ejemplo IRrecvDumpV2 de IRremoteESP8266).
// Receptor IR (VS1838B / KY-022): OUT -> GPIO27, VCC -> 3V3, GND -> GND.
// Abre el monitor serie a 115200 y presiona botones del control apuntando al receptor.
#include <Arduino.h>
#include <IRrecv.h>
#include <IRremoteESP8266.h>
#include <IRac.h>
#include <IRtext.h>
#include <IRutils.h>

const uint16_t kRecvPin = 27;
const uint32_t kBaudRate = 115200;
const uint16_t kCaptureBufferSize = 1024;  // los aires mandan tramas largas
const uint8_t kTimeout = 50;               // ms; necesario para tramas de aire acondicionado
const uint16_t kMinUnknownSize = 12;
const uint8_t kTolerancePercentage = kTolerance;  // 25 %

IRrecv irrecv(kRecvPin, kCaptureBufferSize, kTimeout, true);
decode_results results;
uint32_t captureCount = 0;

void setup() {
  Serial.begin(kBaudRate, SERIAL_8N1);
  while (!Serial) delay(50);
  delay(500);
  Serial.println();
  Serial.println("=== Lector IR listo (GPIO27). Presiona un boton del control ===");
  irrecv.setUnknownThreshold(kMinUnknownSize);
  irrecv.setTolerance(kTolerancePercentage);
  irrecv.enableIRIn();
}

void loop() {
  if (irrecv.decode(&results)) {
    captureCount++;
    Serial.printf("\n----- Captura #%lu (t=%lu ms) -----\n", captureCount, millis());
    if (results.overflow) {
      Serial.println("AVISO: la trama no cupo en el buffer; sube kCaptureBufferSize.");
    }
    Serial.print(resultToHumanReadableBasic(&results));
    String description = IRAcUtils::resultAcToString(&results);
    if (description.length()) {
      Serial.println("Estado decodificado: " + description);
    }
    yield();
    Serial.println(resultToSourceCode(&results));
    yield();
  }
}
