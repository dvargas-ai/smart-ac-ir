#pragma once

#include <stdint.h>

// Si el ESP32 deja de lograr consultas a la nube, se reinicia solo. El 29 de diciembre de
// 2026 siguió en el Wi-Fi, pero la tarea de red no volvió a pedir nada en toda la noche.
// Si tras reiniciar tampoco lo logra (por ejemplo, no hay Internet), espera una hora.
constexpr uint32_t kFirstQuietS = 10 * 60;
constexpr uint32_t kNextQuietS = 60 * 60;
// Con un apagado en vigilancia se espera a que termine, pero nunca para siempre.
constexpr uint32_t kBusyExtraS = 40 * 60;

// `quiet`: segundos sin una consulta correcta. `retried`: ya se reinició por esto y sigue
// sin lograrlo. `busy`: hay un apagado que se está comprobando o repitiendo.
constexpr bool cloudRestartDue(uint32_t quiet, bool retried, bool busy) {
  return quiet >= (retried ? kNextQuietS : kFirstQuietS) + (busy ? kBusyExtraS : 0);
}

static_assert(!cloudRestartDue(0, false, false), "recién conectado");
static_assert(!cloudRestartDue(599, false, false), "un corte breve no reinicia");
static_assert(cloudRestartDue(600, false, false), "10 min sin nube reinicia");
static_assert(!cloudRestartDue(3599, true, false), "sin Internet no reinicia sin parar");
static_assert(cloudRestartDue(3600, true, false), "vuelve a probar cada hora");
static_assert(!cloudRestartDue(900, false, true), "no interrumpe un apagado en vigilancia");
static_assert(cloudRestartDue(3000, false, true), "ni lo espera para siempre");
