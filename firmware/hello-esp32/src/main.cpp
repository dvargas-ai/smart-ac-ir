// Prueba 0: si el LED azul de la placa parpadea y el monitor serie imprime
// "Hola desde el ESP32", la PC, el cable y la placa funcionan.
#include <Arduino.h>

static const int kLedPin = 2;  // LED azul integrado en la mayoría de ESP32 DevKit V1

void setup() {
  pinMode(kLedPin, OUTPUT);
  Serial.begin(115200);
  delay(500);
  Serial.println("Hola desde el ESP32");
}

void loop() {
  digitalWrite(kLedPin, HIGH);
  delay(500);
  digitalWrite(kLedPin, LOW);
  delay(500);
  Serial.printf("Funcionando: %lu s\n", millis() / 1000);
}
