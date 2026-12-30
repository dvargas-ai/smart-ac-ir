// Sonda DS18B20 de la salida del aire: DATA en GPIO4 con 4,7 kΩ a 3V3.
// SHT31 del cuarto (temperatura y humedad): I2C, SDA en GPIO21 y SCL en GPIO22.
#include "sensors.h"

#include <Arduino.h>
#include <ArduinoJson.h>
#include <DallasTemperature.h>
#include <OneWire.h>
#include <Wire.h>
#include "cloud.h"
#include "lan.h"
#include "loop_watch.h"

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

struct Average {
  float sum = 0;
  uint8_t count = 0;
  void add(float value) { sum += value; ++count; }
  float value() const { return roundf(sum / count * 100) / 100; }
};
Average supply, roomTemperature, roomHumidity;

constexpr uint8_t kRoomSda = 21;
constexpr uint8_t kRoomScl = 22;
constexpr uint8_t kRoomAddress = 0x44;  // Con el pin AD sin conectar.
constexpr uint32_t kRoomConversionMs = 20;  // 15 ms como máximo, más un margen.
bool roomConverting = false;
uint32_t roomRequestedAt = 0;

uint8_t crc8(const uint8_t* data) {
  uint8_t crc = 0xFF;
  for (uint8_t i = 0; i < 2; ++i) {
    crc ^= data[i];
    for (uint8_t bit = 0; bit < 8; ++bit) crc = crc & 0x80 ? (crc << 1) ^ 0x31 : crc << 1;
  }
  return crc;
}

// Una medida de alta precisión, sin retener el bus mientras convierte.
bool requestRoom() {
  Wire.beginTransmission(kRoomAddress);
  Wire.write(0x24);
  Wire.write(0x00);
  return Wire.endTransmission() == 0;
}

void readRoom() {
  uint8_t data[6];
  if (Wire.requestFrom(kRoomAddress, static_cast<uint8_t>(sizeof(data))) != sizeof(data)) return;
  for (uint8_t& value : data) value = Wire.read();
  if (crc8(data) != data[2] || crc8(data + 3) != data[5]) return;
  roomTemperature.add(-45 + 175 * ((data[0] << 8 | data[1]) / 65535.0f));
  roomHumidity.add(100 * ((data[3] << 8 | data[4]) / 65535.0f));
}

bool isValid(float celsius) {
  // 85 °C es el valor de arranque del chip y -127 indica que no respondió.
  return celsius >= -40 && celsius <= 80;
}

void save() {
  JsonDocument sample;
  if (supply.count) sample["supply_c"] = supply.value();
  if (roomTemperature.count) {
    sample["room_c"] = roomTemperature.value();
    sample["room_rh_pct"] = roomHumidity.value();
  }
  // Un sensor sin lectura no se manda: nunca se inventa un valor.
  const bool stored = bufferCloudTelemetry(sample.as<JsonObjectConst>());
  if (supply.count) Serial.printf("BRISA_SENSOR salida=%.2f C muestras=%u\n", supply.value(), supply.count);
  else Serial.println("BRISA_SENSOR salida sin lectura");
  if (roomTemperature.count) {
    Serial.printf("BRISA_SENSOR cuarto=%.2f C humedad=%.2f %% muestras=%u\n",
                  roomTemperature.value(), roomHumidity.value(), roomTemperature.count);
  } else {
    Serial.println("BRISA_SENSOR cuarto sin lectura");
  }
  Serial.printf("BRISA_SENSOR guardada=%s\n", stored ? "si" : "no");
}
}  // namespace

void beginSensors() {
  probe.setWaitForConversion(false);
  requestedAt = millis() - kReadEveryMs;
  Wire.begin(kRoomSda, kRoomScl);
  roomRequestedAt = millis() - kReadEveryMs;
  savedAt = millis();
}

// No bloquea: la conversión tarda 750 ms y el infrarrojo se sigue atendiendo.
void handleSensors() {
  const uint32_t now = millis();
  loopStep(kStepProbe);
  if (converting && now - requestedAt >= kConversionMs) {
    converting = false;
    const float celsius = probe.getTempC(address);
    if (isValid(celsius)) {
      supply.add(celsius);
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
  loopStep(kStepRoom);
  if (roomConverting && now - roomRequestedAt >= kRoomConversionMs) {
    roomConverting = false;
    readRoom();
  } else if (!roomConverting && now - roomRequestedAt >= kReadEveryMs) {
    roomConverting = requestRoom();
    // No sirve `now`: la sonda pudo ocupar varios milisegundos en esta misma vuelta
    // y el SHT31 se leería antes de terminar de medir.
    roomRequestedAt = millis();
  }
  if (now - savedAt >= kSaveEveryMs) {
    savedAt = now;
    loopStep(kStepSave);
    save();
    if (supply.count) checkPowerOff(supply.value());
    supply = roomTemperature = roomHumidity = Average();
  }
}
