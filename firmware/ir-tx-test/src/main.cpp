// Prueba F1.3. El LED IR emite desde el control por USB o desde Brisa por Wi-Fi.
#include <Arduino.h>
#include <IRac.h>
#include <IRrecv.h>
#include <IRutils.h>
#include <ir_Tcl.h>
#include <string.h>
#include "ir_out.h"
#include "lan.h"
#include "cloud.h"
#include "sensors.h"
#include "loop_watch.h"

namespace {
constexpr uint16_t kTransmitPin = 23;
constexpr uint16_t kReceivePin = 27;
constexpr uint32_t kBaudRate = 115200;
constexpr uint16_t kReceiveBuffer = 1024;
constexpr uint8_t kReceiveTimeoutMs = 50;

// La pulsación de 24 °C del mando original contenía estas dos tramas.
// La primera mantiene Quiet apagado. La segunda sirve de plantilla editable.
constexpr uint8_t kQuietOff[kTcl112AcStateLength] = {
    0x23, 0xCB, 0x26, 0x02, 0x00, 0x40, 0x40,
    0x00, 0x80, 0x00, 0x00, 0x00, 0x00, 0x25};
constexpr uint8_t kCaptured24[kTcl112AcStateLength] = {
    0x23, 0xCB, 0x26, 0x01, 0x00, 0x24, 0x03,
    0x07, 0x02, 0x00, 0x00, 0x00, 0x80, 0xC5};

IRTcl112Ac state(kTransmitPin);
IRrecv receiver(kReceivePin, kReceiveBuffer, kReceiveTimeoutMs, true);
decode_results received;

// Se limita el tamaño de los comandos que llegan por serie.
char line[8192];
size_t lineSize = 0;
bool lineTooLong = false;

void printHelp() {
  Serial.println("Comandos: help, status, led, on, off, temp 24, mode cool|dry|fan, fan auto|low|med|high");
}

// Si el receptor recibe una señal, muestra qué escuchó.
// Solo compara con la trama esperada durante una prueba de lazo.
void printReceived(const uint8_t* expected = nullptr) {
  if (!receiver.decode(&received)) {
    if (expected != nullptr) Serial.println("RX lazo: no se recibio una trama");
    return;
  }

  Serial.print("RX: ");
  Serial.print(resultToHumanReadableBasic(&received));
  const String decoded = IRAcUtils::resultAcToString(&received);
  if (decoded.length()) Serial.println("Estado recibido: " + decoded);
  if (!expected && received.decode_type == TCL112AC && received.bits == kTcl112AcBits &&
      !received.overflow && received.state[3] == 0x01) observeCloudRemote(received.state);

  if (expected != nullptr) {
    const bool matches = received.decode_type == TCL112AC &&
                         received.bits == kTcl112AcBits &&
                         !received.overflow &&
                         memcmp(received.state, expected, kTcl112AcStateLength) == 0;
    Serial.println(matches ? "RX lazo: COINCIDE" : "RX lazo: trama distinta");
    if (!matches) Serial.println(resultToSourceCode(&received));
  }
}

// Cinco grupos visibles en la cámara. Las pausas mantienen baja la corriente
// promedio del LED y estos pulsos no forman un comando TCL112AC.
void testLed() {
  receiver.disableIRIn();
  Serial.println("Prueba LED: 5 grupos de pulsos");
  for (uint8_t group = 0; group < 5; group++) {
    rmt_item32_t pulses[6];
    for (rmt_item32_t& pulse : pulses) pulse = irPulse(5000, 15000);
    rmt_write_items(kIrChannel, pulses, 6, true);
    delay(650);
  }
  receiver.enableIRIn();
  Serial.println("Prueba LED terminada");
}

void sendState(bool turbo = false, bool sleep = false, bool wasComfortActive = false) {
  // Repite la secuencia observada en el mando: Quiet y luego el estado.
  // El código TCL112AC deja una pausa entre tramas. Leemos el receptor
  // en esa pausa para que pueda registrar también la segunda.
  uint8_t quietFrame[kTcl112AcStateLength];
  memcpy(quietFrame, kQuietOff, sizeof(quietFrame));
  // Este mando TCL usa bits adicionales distintos del campo Turbo de la biblioteca:
  // byte 6 = C0 activa Turbo y 20 lo quita. Se manda siempre uno de los dos para que
  // la orden de la app mande aunque alguien haya activado Turbo con el control físico
  // y el receptor no lo haya visto. Probado con el aire el 2026-12-23.
  (void)wasComfortActive;
  quietFrame[6] = turbo ? 0xC0 : 0x20;
  // El mando acompaña el estado principal con estas marcas de oscilación.
  if (state.getSwingVertical() == kTcl112AcSwingVOn) quietFrame[7] |= 0x08;
  if (state.getSwingHorizontal()) quietFrame[7] |= 0x90;
  quietFrame[kTcl112AcStateLength - 1] = IRTcl112Ac::calcChecksum(quietFrame);
  loopStep(kStepSend);
  Serial.println("TX Quiet: Off");
  sendTclFrame(quietFrame, sizeof(quietFrame));
  printReceived(quietFrame);

  // getRaw calcula el checksum después de ajustar el estado con la biblioteca.
  uint8_t payload[kTcl112AcStateLength];
  memcpy(payload, state.getRaw(), sizeof(payload));
  if (turbo || sleep) {
    if (turbo) payload[6] |= 0x40;
    // En el mando, Sueño se observó como Quiet y conservó la consigna.
    payload[8] = (payload[8] & 0xF8) | (turbo ? kTcl112AcFanHigh : kTcl112AcFanQuiet);
    payload[kTcl112AcStateLength - 1] = IRTcl112Ac::calcChecksum(payload);
  }
  Serial.println("TX estado: " + state.toString());
  sendTclFrame(payload, sizeof(payload));
  printReceived(payload);
}

// Interpreta órdenes completas. Una entrada inválida no produce pulsos.
void handleCommand(String command) {
  command.trim();
  if (command.startsWith("cloud ")) {
    provisionCloud(command.substring(6));
    return;
  }
  if (command.startsWith("wifi ")) {
    provisionLan(command.substring(5));
    return;
  }
  command.toLowerCase();
  if (command.isEmpty()) return;

  if (command == "help") {
    printHelp();
    return;
  }
  if (command == "status") {
    Serial.println("Estado preparado: " + state.toString());
    return;
  }
  if (command == "network") {
    printLanAddress();
    return;
  }
  if (command == "led") {
    testLed();
    return;
  }

  if (command == "on" || command == "off") {
    state.setPower(command == "on");
  } else if (command.startsWith("temp ")) {
    const char* text = command.c_str() + 5;
    char* end = nullptr;
    const long value = strtol(text, &end, 10);
    if (text == end || *end != '\0' ||
        value < kTcl112AcTempMin || value > kTcl112AcTempMax) {
      Serial.println("Temperatura invalida. Usa un entero de 16 a 31.");
      return;
    }
    state.setTemp(value);
  } else if (command == "mode cool") {
    state.setMode(kTcl112AcCool);
  } else if (command == "mode dry") {
    state.setMode(kTcl112AcDry);
  } else if (command == "mode fan") {
    state.setMode(kTcl112AcFan);
  } else if (command == "fan auto") {
    state.setFan(kTcl112AcFanAuto);
  } else if (command == "fan low") {
    state.setFan(kTcl112AcFanLow);
  } else if (command == "fan med") {
    state.setFan(kTcl112AcFanMed);
  } else if (command == "fan high") {
    state.setFan(kTcl112AcFanHigh);
  } else {
    printHelp();
    return;
  }

  sendState();
}

}  // namespace

void setup() {
  Serial.setRxBufferSize(8192);
  Serial.begin(kBaudRate);
  recoverLoopMemory();

  // El LED queda apagado. El estado inicial se prepara sin enviarlo.
  if (!beginIrOut(kTransmitPin)) Serial.println("ERROR: emisor IR no disponible");
  state.setRaw(kCaptured24);
  state.off();
  receiver.enableIRIn();
  beginLan(state, sendState);
  beginSensors();

  Serial.println("Brisa IR TX listo (GPIO23 / GPIO27)");
  printHelp();
  beginLoopWatch();
}

void loop() {
  loopStep(kStepLan);
  handleLan();
  loopStep(kStepReceiver);
  printReceived();
  loopStep(kStepCloud);
  handleCloud();
  handleSensors();
  loopStep(kStepSerial);

  // Acepta fin de línea CR o LF. Un comando demasiado largo se descarta entero.
  while (Serial.available()) {
    const char character = static_cast<char>(Serial.read());
    if (character == '\r' || character == '\n') {
      if (lineTooLong) {
        Serial.println("Comando demasiado largo");
      } else if (lineSize > 0) {
        line[lineSize] = '\0';
        handleCommand(line);
      }
      lineSize = 0;
      lineTooLong = false;
    } else if (lineSize < sizeof(line) - 1) {
      line[lineSize++] = character;
    } else {
      lineTooLong = true;
    }
  }
  delay(2);
}
