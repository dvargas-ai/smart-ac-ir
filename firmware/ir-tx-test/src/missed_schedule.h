#pragma once

// Horarios que cayeron mientras el ESP32 estaba sin corriente (un bajón del regulador o
// un corte). Al volver se cumple solo el más reciente: los anteriores ya no importan.
// Un apagado se cumple hasta 8 h después, porque evita que el aire quede encendido.
// Un encendido, solo hasta 30 min: nadie espera que el aire arranque solo horas más tarde.
constexpr long kLateOffMinutes = 480;
constexpr long kLateOnMinutes = 30;

// `alive` es el último minuto en que el equipo funcionó con hora y `last`, el del último
// horario cumplido. `powerAt(minuto)` devuelve 1 si ese horario enciende, 0 si apaga y
// -1 si no hay horario. Devuelve el minuto que hay que cumplir, o -1.
template <typename PowerAt>
long missedMinute(long now, long alive, long last, PowerAt powerAt) {
  if (alive < 0) return -1;  // Sin registro previo no se sabe si se perdió algo.
  for (long minute = now - 1; minute > alive && minute > last && now - minute <= kLateOffMinutes; --minute) {
    const int power = powerAt(minute);
    if (power < 0) continue;
    return power == 0 || now - minute <= kLateOnMinutes ? minute : -1;
  }
  return -1;
}
