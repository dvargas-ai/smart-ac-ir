#pragma once

#include <Arduino.h>
#include <driver/rmt.h>

// Emisor infrarrojo con el periférico RMT. Los pulsos los genera el hardware: ni el
// Wi-Fi, ni las interrupciones ni las escrituras en flash pueden cambiarles el ritmo.
constexpr rmt_channel_t kIrChannel = RMT_CHANNEL_0;

inline bool beginIrOut(uint8_t pin) {
  rmt_config_t config = RMT_DEFAULT_CONFIG_TX(static_cast<gpio_num_t>(pin), kIrChannel);
  config.clk_div = 80;       // Una unidad equivale a 1 µs.
  config.mem_block_num = 2;  // 128 pulsos: la trama entera cabe sin recargar la memoria.
  config.tx_config.carrier_en = true;
  config.tx_config.carrier_freq_hz = 38000;
  config.tx_config.carrier_duty_percent = 50;
  return rmt_config(&config) == ESP_OK && rmt_driver_install(kIrChannel, 0, 0) == ESP_OK;
}

inline rmt_item32_t irPulse(uint16_t markUs, uint16_t spaceUs) {
  rmt_item32_t item;
  item.level0 = 1;
  item.duration0 = markUs;
  item.level1 = 0;
  item.duration1 = spaceUs;
  return item;
}

// Mismos tiempos que IRsend::sendTcl112Ac: cabecera, 112 bits (primero el menos
// significativo), marca final y 100 ms de pausa.
inline void sendTclFrame(const uint8_t* data, size_t size) {
  rmt_item32_t items[2 + 14 * 8];
  size_t count = 0;
  if (size != 14) return;
  items[count++] = irPulse(3000, 1650);
  for (size_t i = 0; i < size; ++i) {
    for (uint8_t bit = 0; bit < 8; ++bit) {
      items[count++] = irPulse(500, data[i] >> bit & 1 ? 1050 : 325);
    }
  }
  items[count++] = irPulse(500, 0);
  rmt_write_items(kIrChannel, items, count, true);
  delay(100);
}
