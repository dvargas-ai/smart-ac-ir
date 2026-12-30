#pragma once

#include <Arduino.h>
#include <ir_Tcl.h>

void beginLan(IRTcl112Ac& state, void (*send)(bool turbo, bool sleep, bool wasComfortActive));
void handleLan();
void printLanAddress();
void provisionLan(const String& fields);
bool lanBusy();            // Hay un apagado repitiéndose o en vigilancia.
void checkPowerOff(float supply);  // Un promedio por minuto de la salida de aire.
