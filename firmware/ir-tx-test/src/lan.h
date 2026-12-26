#pragma once

#include <Arduino.h>
#include <ir_Tcl.h>

void beginLan(IRTcl112Ac& state, void (*send)(bool turbo, bool sleep, bool wasComfortActive));
void handleLan();
void printLanAddress();
void provisionLan(const String& fields);
void checkPowerOff(float supply);  // Un promedio por minuto de la salida de aire.
