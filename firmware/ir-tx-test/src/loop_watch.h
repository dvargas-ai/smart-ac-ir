#pragma once

#include <Arduino.h>
#include <esp_system.h>
#include <esp_task_wdt.h>

// El 29 de diciembre de 2026 el programa principal se congeló: no guardó lecturas y, sin
// nadie que vaciara la cola, la tarea de red tampoco volvió a consultar. Este vigilante es
// del propio chip: si el programa principal no da una vuelta en 60 s, reinicia la placa.
constexpr uint32_t kLoopStuckS = 60;

enum LoopStep : uint32_t { kStepLan, kStepReceiver, kStepCloud, kStepProbe, kStepRoom, kStepSave, kStepSerial, kStepSend, kStepCount };

// Memoria que sobrevive a un reinicio propio, pero no a quedarse sin corriente.
struct LoopMemory {
  uint32_t magic;
  uint32_t onSeconds;  // Cuánto lleva encendido el aire; 0 si está apagado.
  uint32_t step;       // En qué estaba el programa.
};
extern LoopMemory loopMemory;

inline void loopStep(LoopStep step) { loopMemory.step = step; }

// Llamar antes de escribir en loopMemory. Tras un corte de luz la deja en cero.
void recoverLoopMemory();
void beginLoopWatch();
