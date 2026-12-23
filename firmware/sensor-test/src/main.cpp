// Fase 2, diagnóstico de la sonda DS18B20. Probado con la sonda real el 2026-12-23.
// Cableado: DATA -> GPIO4, VCC -> 3V3, GND -> GND, y 4,7 kΩ entre DATA y 3V3.
#include <Arduino.h>
#include <DallasTemperature.h>
#include <OneWire.h>

constexpr uint8_t kProbePin = 4;
constexpr uint8_t kIrTxPin = 23;
constexpr uint32_t kReadEveryMs = 2000;

OneWire oneWire(kProbePin);
DallasTemperature probe(&oneWire);

void setup() {
  // El LED infrarrojo queda apagado: este programa no manda nada al aire.
  pinMode(kIrTxPin, OUTPUT);
  digitalWrite(kIrTxPin, LOW);
  Serial.begin(115200);
  delay(500);
  Serial.println("\nBrisa: prueba de la sonda DS18B20 en GPIO4");
}

void loop() {
  // Se busca en cada vuelta para poder arreglar un cable flojo y ver si aparece.
  probe.begin();
  DeviceAddress address;
  if (!probe.getAddress(address, 0)) {
    Serial.println("SIN SONDA: revisa DATA, 3V3, GND y la resistencia de 4,7k");
    delay(kReadEveryMs);
    return;
  }

  probe.requestTemperatures();
  const float celsius = probe.getTempC(address);
  if (celsius == DEVICE_DISCONNECTED_C) {
    Serial.println("LECTURA FALLIDA: la sonda aparece, pero los datos llegan mal");
  } else if (celsius == 85.0f) {
    // 85 °C es el valor de arranque del chip, no una medida real.
    Serial.println("LECTURA DESCARTADA: 85 C es el valor de arranque");
  } else {
    Serial.printf("Sonda: %.2f C\n", celsius);
  }
  delay(kReadEveryMs);
}
