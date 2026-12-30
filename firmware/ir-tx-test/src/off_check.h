#pragma once

#include <stdint.h>

// El infrarrojo va en un solo sentido: el aire no confirma que se apagó. La sonda de
// salida sí lo delata. Con el aire apagado la salida se templa; si sigue encendido, el
// compresor vuelve a arrancar y la salida cae otra vez.
// Umbrales sacados de los registros del 24 y 25 de diciembre de 2026: en dos apagados
// reales bajó como mucho 3,5 °C y nunca llegó a menos de 22 °C; en el apagado que no
// llegó cayó de 20,2 a 9,6 °C.
class OffCheck {
 public:
  void start() {
    watching_ = true;
    resends_ = 0;
    restart();
  }
  void stop() { watching_ = false; }
  bool watching() const { return watching_; }

  // Recibe el promedio de cada minuto. Devuelve true si hay que repetir el apagado.
  bool add(float supply) {
    if (!watching_) return false;
    ++minutes_;
    if (supply > highest_) highest_ = supply;
    const bool dropped = highest_ - supply >= kDropC;
    const bool stillCold = minutes_ >= kColdMinutes && supply < kColdC;
    if (dropped || stillCold) {
      if (resends_ >= kMaxResends) {
        watching_ = false;
        return false;
      }
      ++resends_;
      restart();
      return true;
    }
    if (minutes_ >= kWatchMinutes) watching_ = false;
    return false;
  }

 private:
  static constexpr float kDropC = 5;
  static constexpr float kColdC = 15;
  static constexpr uint8_t kColdMinutes = 15;
  static constexpr uint8_t kWatchMinutes = 30;
  static constexpr uint8_t kMaxResends = 3;

  void restart() {
    minutes_ = 0;
    highest_ = -100;
  }

  bool watching_ = false;
  uint8_t resends_ = 0;
  uint8_t minutes_ = 0;
  float highest_ = -100;
};
