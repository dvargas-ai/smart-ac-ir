#include "loop_watch.h"

namespace {
constexpr uint32_t kMagic = 0xB215A001;
constexpr const char* kStepNames[] = {"estado", "receptor", "nube", "sonda", "cuarto", "guardar", "serie", "emision"};
static_assert(sizeof(kStepNames) / sizeof(kStepNames[0]) == kStepCount, "un nombre por paso");
}  // namespace

RTC_NOINIT_ATTR LoopMemory loopMemory;

void recoverLoopMemory() {
  const esp_reset_reason_t reason = esp_reset_reason();
  const bool frozen = reason == ESP_RST_TASK_WDT || reason == ESP_RST_INT_WDT || reason == ESP_RST_PANIC;
  if (loopMemory.magic != kMagic || !(frozen || reason == ESP_RST_SW)) loopMemory = {kMagic, 0, kStepLan};
  if (frozen) {
    Serial.printf("BRISA_CONGELADO motivo=%d paso=%s\n", reason,
                  loopMemory.step < kStepCount ? kStepNames[loopMemory.step] : "?");
  }
}

void beginLoopWatch() {
  if (esp_task_wdt_init(kLoopStuckS, true) != ESP_OK) Serial.println("BRISA_VIGILANTE ERROR");
  enableLoopWDT();
}
