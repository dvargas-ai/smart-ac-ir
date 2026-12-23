// Sonda DS18B20 de la salida del aire: DATA en GPIO4 con 4,7 kΩ a 3V3.
#include "sensors.h"

#include <Arduino.h>
#include <ArduinoJson.h>
#include <DallasTemperature.h>
#include <OneWire.h>
#include "cloud.h"

namespace {
constexpr uint8_t kProbePin = 4;
constexpr uint32_t kReadEveryMs = 10000;
constexpr uint32_t kSaveEveryMs = 60000;
constexpr uint32_t kConversionMs = 800;  // 750 ms a 12 bits, más un margen.

OneWire oneWire(kProbePin);
DallasTemperature probe(&oneWire);
DeviceAddress address;
bool found = false;
bool converting = false;
uint32_t requestedAt = 0;
uint32_t savedAt = 0;
float sum = 0;
uint8_t samples = 0;

bool isValid(float celsius) {
  // 85 °C es el valor de arranque del chip y -127 indica que no respondió.
  return celsius >= -40 && celsius <= 80;
}

void save() {
  if (samples == 0) {
    Serial.println("BRISA_SENSOR salida sin lectura");
    return;
  }
  const float average = sum / samples;
  JsonDocument sample;
  sample["supply_c"] = roundf(average * 100) / 100;
  const bool stored = bufferCloudTelemetry(sample.as<JsonObjectConst>());
  Serial.printf("BRISA_SENSOR salida=%.2f C muestras=%u guardada=%s\n", average, samples,
                stored ? "si" : "no");
}
}  // namespace

void beginSensors() {
  probe.setWaitForConversion(false);
  requestedAt = millis() - kReadEveryMs;
  savedAt = millis();
}

// No bloquea: la conversión tarda 750 ms y el infrarrojo se sigue atendiendo.
void handleSensors() {
  const uint32_t now = millis();
  if (converting && now - requestedAt >= kConversionMs) {
    converting = false;
    const float celsius = probe.getTempC(address);
    if (isValid(celsius)) {
      sum += celsius;
      ++samples;
    } else {
      found = false;  // Se vuelve a buscar por si se soltó un cable.
    }
  } else if (!converting && now - requestedAt >= kReadEveryMs) {
    requestedAt = now;
    if (!found) {
      probe.begin();
      found = probe.getAddress(address, 0);
    }
    if (found) converting = probe.requestTemperaturesByAddress(address);
  }
  if (now - savedAt >= kSaveEveryMs) {
    savedAt = now;
    save();
    sum = 0;
    samples = 0;
  }
}
