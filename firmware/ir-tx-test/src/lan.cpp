#include "lan.h"
#include "cloud.h"
#include "loop_watch.h"
#include "off_check.h"

#include <Preferences.h>
#include <WebServer.h>
#include <WiFi.h>
#include <esp_system.h>
#include <esp_timer.h>

namespace {
WebServer server(80);
Preferences preferences;
IRTcl112Ac* ac = nullptr;
void (*emitIr)(bool turbo, bool sleep, bool wasComfortActive) = nullptr;
String accessKey;
String session;
String lastCommand;
const char* source = "device";
unsigned long sequence = 0;
// Negativo si se encendió antes de un reinicio propio; por eso «apagado» no es -1.
constexpr int64_t kOff = INT64_MIN;
int64_t onSince = kOff;
int64_t timerDeadline = 0;  // En segundos desde el arranque.
int64_t timerEpoch = 0;     // La misma hora en el reloj real, para recuperarla tras un corte.
uint32_t maxMinutes = 480;
uint8_t minTemperature = 18;
bool started = false;
bool wasConnected = false;
bool turboActive = false;
bool sleepActive = false;
OffCheck offCheck;
int64_t repeatAt = 0;  // Una orden automática se repite una vez, sin nadie mirando.
constexpr int64_t kRepeatAfterS = 5;

int64_t uptime() { return esp_timer_get_time() / 1000000; }

bool clockReady() { return time(nullptr) > 1700000000; }

void setTimer(int64_t seconds) {
  timerDeadline = seconds > 0 ? uptime() + seconds : 0;
  timerEpoch = seconds > 0 && clockReady() ? time(nullptr) + seconds : 0;
}

// Tras un corte de luz el aire vuelve solo al estado que tenía. El ESP32 hace lo mismo
// con el último estado enviado o captado; así coinciden sin emitir nada al arrancar.
struct SavedState {
  int64_t timerEpoch;
  uint8_t raw[kTcl112AcStateLength];
  uint8_t turbo;
  uint8_t sleep;
};

void saveState() {
  SavedState next = {}, stored = {};
  next.timerEpoch = timerEpoch;
  memcpy(next.raw, ac->getRaw(), sizeof(next.raw));
  next.turbo = turboActive;
  next.sleep = sleepActive;
  // Solo se escribe si cambió, para no gastar la memoria.
  if (preferences.getBytesLength("ac-state") == sizeof(stored) &&
      preferences.getBytes("ac-state", &stored, sizeof(stored)) == sizeof(stored) &&
      memcmp(&next, &stored, sizeof(next)) == 0) return;
  if (preferences.putBytes("ac-state", &next, sizeof(next)) != sizeof(next)) {
    Serial.println("BRISA_ESTADO ERROR_NVS");
  }
}

void restoreState() {
  SavedState stored = {};
  if (preferences.getBytesLength("ac-state") != sizeof(stored) ||
      preferences.getBytes("ac-state", &stored, sizeof(stored)) != sizeof(stored) ||
      stored.raw[3] != 0x01 || !IRTcl112Ac::validChecksum(stored.raw)) {
    Serial.println("BRISA_ESTADO sin estado guardado");
    return;
  }
  ac->setRaw(stored.raw);
  const bool powered = ac->getPower();
  turboActive = powered && stored.turbo;
  sleepActive = powered && stored.sleep;
  // El límite de horas empieza de nuevo: durante el corte el aire estuvo apagado.
  onSince = powered ? uptime() : kOff;
  // Salvo que se haya reiniciado solo: el aire siguió encendido y el límite no se perdona.
  if (powered) onSince -= loopMemory.onSeconds;
  timerEpoch = powered ? stored.timerEpoch : 0;
  Serial.printf("BRISA_ESTADO recuperado encendido=%s temporizador=%s\n",
                powered ? "si" : "no", timerEpoch ? "si" : "no");
}

// El temporizador se retoma cuando hay hora. Si venció durante el corte, apaga enseguida.
void syncTimer() {
  if (!clockReady()) return;
  if (timerEpoch && !timerDeadline) {
    timerDeadline = max<int64_t>(1, uptime() + timerEpoch - time(nullptr));
  } else if (timerDeadline && !timerEpoch) {
    timerEpoch = time(nullptr) + timerDeadline - uptime();
    saveState();
  }
}

String bootId() {
  char value[37];
  snprintf(value, sizeof(value), "%08lx-%04lx-4%03lx-8%03lx-%04lx%08lx",
           (unsigned long)esp_random(), (unsigned long)(esp_random() & 0xffff),
           (unsigned long)(esp_random() & 0xfff), (unsigned long)(esp_random() & 0xfff),
           (unsigned long)(esp_random() & 0xffff), (unsigned long)esp_random());
  return value;
}

bool isHex(const String& value) {
  for (unsigned int i = 0; i < value.length(); ++i) {
    if (!isxdigit(static_cast<unsigned char>(value[i]))) return false;
  }
  return true;
}

bool isCommandId(const String& value) {
  if (value.length() != 36) return false;
  for (unsigned int i = 0; i < value.length(); ++i) {
    const char c = value[i];
    if (i == 8 || i == 13 || i == 18 || i == 23) {
      if (c != '-') return false;
    } else if (!isxdigit(static_cast<unsigned char>(c))) {
      return false;
    }
  }
  return true;
}

bool decodeHex(const String& encoded, String& plain) {
  if (encoded.length() % 2 || !isHex(encoded)) return false;
  for (unsigned int i = 0; i < encoded.length(); i += 2) {
    char byte[3] = {encoded[i], encoded[i + 1], '\0'};
    const char value = static_cast<char>(strtol(byte, nullptr, 16));
    if (value == '\0') return false;
    plain += value;
  }
  return true;
}

bool authorize() {
  if (!accessKey.isEmpty() && server.authenticate("brisa", accessKey.c_str())) return true;
  server.requestAuthentication(DIGEST_AUTH, "Brisa ESP32");
  return false;
}

bool readNumber(const char* name, long& value, long min, long max) {
  const String raw = server.arg(name);
  if (raw.isEmpty()) return false;
  char* end = nullptr;
  value = strtol(raw.c_str(), &end, 10);
  return *end == '\0' && value >= min && value <= max;
}

const char* modeName() {
  if (ac->getMode() == kTcl112AcDry) return "dry";
  if (ac->getMode() == kTcl112AcFan) return "fan";
  return "cool";
}

const char* fanName() {
  if (turboActive) return "high";
  switch (ac->getFan()) {
    case kTcl112AcFanLow: return "low";
    case kTcl112AcFanMed: return "medium";
    case kTcl112AcFanHigh: return "high";
    default: return "auto";
  }
}

const char* jsonBool(bool value) { return value ? "true" : "false"; }

String currentReport() {
  const int64_t now = uptime();
  String body = "{\"session_id\":\"" + session + "\",\"sequence\":" + String(sequence);
  body += ",\"firmware_version\":\"brisa-ir-lan-1\",\"rssi_dbm\":" + String(WiFi.RSSI());
  body += ",\"uptime_s\":" + String(static_cast<unsigned long>(now));
  body += ",\"command_id\":\"" + lastCommand + "\",\"source\":\"" + String(source) + "\"";
  body += ",\"timer_remaining_s\":" + String(static_cast<long>(timerDeadline > now ? timerDeadline - now : 0));
  body += ",\"supported_extras\":[\"swing_vertical\",\"swing_horizontal\",\"eco\",\"turbo\",\"sleep\",\"display\"]";
  body += ",\"target\":{\"power\":" + String(jsonBool(ac->getPower()));
  body += ",\"target_c\":" + String(static_cast<int>(ac->getTemp()));
  body += ",\"mode\":\"" + String(modeName()) + "\",\"fan\":\"" + String(fanName()) + "\"";
  body += ",\"extras\":{\"swing_vertical\":" + String(jsonBool(ac->getSwingVertical() == kTcl112AcSwingVOn));
  body += ",\"swing_horizontal\":" + String(jsonBool(ac->getSwingHorizontal()));
  body += ",\"eco\":" + String(jsonBool(ac->getEcono()));
  body += ",\"turbo\":" + String(jsonBool(turboActive));
  body += ",\"sleep\":" + String(jsonBool(sleepActive));
  body += ",\"display\":" + String(jsonBool(ac->getLight())) + "}}}";
  return body;
}

void report() { server.send(200, "application/json", currentReport()); }

void sendTarget(const char* from, const String& command = "", bool wasComfortActive = false) {
  emitIr(turboActive, sleepActive, wasComfortActive);
  source = from;
  lastCommand = command;
  // La trama lleva el estado completo: repetirla no cambia nada si ya llegó.
  repeatAt = strcmp(from, "app") == 0 ? 0 : uptime() + kRepeatAfterS;
  if (ac->getPower()) offCheck.stop();
  else offCheck.start();
  ++sequence;
  saveState();
  cloudReport(currentReport());
}

void setTarget(bool powered, const String& mode, const String& fan, long target,
               long timer, bool swingV, bool swingH, bool eco, bool turbo, bool sleep,
               bool display, const char* origin, const String& command) {
  const bool wasTurbo = turboActive;
  const bool wasComfortActive = wasTurbo || sleepActive;
  turboActive = powered && mode == "cool" && turbo;
  sleepActive = powered && mode == "cool" && !turboActive && sleep;
  ac->setMode(mode == "cool" ? kTcl112AcCool : mode == "dry" ? kTcl112AcDry : kTcl112AcFan);
  ac->setTemp(target);
  if (!wasTurbo || fan != "high") {
    ac->setFan(fan == "auto" ? kTcl112AcFanAuto : fan == "low" ? kTcl112AcFanLow :
               fan == "medium" ? kTcl112AcFanMed : kTcl112AcFanHigh);
  }
  ac->setPower(powered);
  ac->setSwingVertical(swingV ? kTcl112AcSwingVOn : kTcl112AcSwingVOff);
  ac->setSwingHorizontal(swingH);
  ac->setEcono(mode == "cool" && eco && !turboActive && !sleepActive);
  ac->setLight(display);
  const int64_t now = uptime();
  if (!powered) {
    onSince = kOff;
    setTimer(0);
  } else {
    if (onSince == kOff) onSince = now;
    if (timer >= 0) setTimer(timer * 60);
  }
  sendTarget(origin, command, wasComfortActive);
}

void applyTarget() {
  if (!authorize()) return;
  if (server.arg("session_id") != session) {
    server.send(409, "text/plain", "Sesion anterior");
    return;
  }
  const String command = server.arg("command_id");
  const String power = server.arg("power");
  const String mode = server.arg("mode");
  const String fan = server.arg("fan");
  long target, timer, swingV, swingH, eco;
  swingV = swingH = eco = 0;
  long turbo = 0;
  long sleep = 0;
  long display = ac->getLight();
  if (!isCommandId(command) || (power != "0" && power != "1") ||
      (mode != "cool" && mode != "dry" && mode != "fan") ||
      (fan != "auto" && fan != "low" && fan != "medium" && fan != "high") ||
      !readNumber("target_c", target, 16, 31) || (power == "1" && target < minTemperature) ||
      !readNumber("timer", timer, -1, 480) || (timer > 0 && timer % 30 != 0) ||
      (server.hasArg("swing_vertical") && !readNumber("swing_vertical", swingV, 0, 1)) ||
      (server.hasArg("swing_horizontal") && !readNumber("swing_horizontal", swingH, 0, 1)) ||
      (server.hasArg("eco") && !readNumber("eco", eco, 0, 1)) ||
      (server.hasArg("turbo") && !readNumber("turbo", turbo, 0, 1)) ||
      (server.hasArg("sleep") && !readNumber("sleep", sleep, 0, 1)) ||
      (server.hasArg("display") && !readNumber("display", display, 0, 1))) {
    server.send(400, "text/plain", "Orden invalida");
    return;
  }
  if (lastCommand == command) {
    report();
    return;
  }
  setTarget(power == "1", mode, fan, target, timer, swingV, swingH, eco, turbo, sleep,
            display, "app", command);
  report();
}

void applyLimits() {
  if (!authorize()) return;
  if (server.arg("session_id") != session) {
    server.send(409, "text/plain", "Sesion anterior");
    return;
  }
  long limit, minimum;
  if (!readNumber("limit", limit, 1, 10080) || !readNumber("minimum", minimum, 16, 31)) {
    server.send(400, "text/plain", "Limites invalidos");
    return;
  }
  maxMinutes = limit;
  minTemperature = minimum;
  server.send(200, "application/json", "{\"applied\":true}");
}
}  // namespace

bool applyCloudTarget(JsonObjectConst target, int timer, const char* origin, const String& command) {
  const String mode = target["mode"] | "";
  const String fan = target["fan"] | "";
  const int temperature = target["target_c"] | 0;
  const bool power = target["power"] | false;
  if (!target["power"].is<bool>() || (mode != "cool" && mode != "dry" && mode != "fan") ||
      (fan != "auto" && fan != "low" && fan != "medium" && fan != "high") ||
      temperature < (power ? minTemperature : 16) || temperature > 31 ||
      timer < -1 || timer > 480 || (timer > 0 && timer % 30 != 0)) return false;
  const auto extras = target["extras"];
  setTarget(power, mode, fan, temperature, timer, extras["swing_vertical"] | false,
            false, extras["eco"] | false, extras["turbo"] | false, extras["sleep"] | false,
            extras["display"] | ac->getLight(), origin, command);
  return true;
}

void setCloudLimits(int minimum, int maximum) {
  minTemperature = minimum;
  maxMinutes = maximum;
}

void observeCloudRemote(const uint8_t* raw) {
  if (!cloudEnabled()) return;
  ac->setRaw(raw);
  turboActive = raw[6] & 0x40;
  sleepActive = false;
  // Manda quien usó el control: no se repite ni se vigila una orden anterior.
  repeatAt = 0;
  offCheck.stop();
  if (!ac->getPower()) {
    onSince = kOff;
    setTimer(0);
  } else if (onSince == kOff) {
    onSince = uptime();
  }
  saveState();
  cloudReport(currentReport(), "remote");
}

void checkPowerOff(float supply) {
  if (!offCheck.add(supply) || ac->getPower()) return;
  Serial.printf("BRISA_APAGADO la salida se enfria (%.1f C): se repite\n", supply);
  emitIr(false, false, false);
}

void beginLan(IRTcl112Ac& state, void (*send)(bool turbo, bool sleep, bool wasComfortActive)) {
  ac = &state;
  emitIr = send;
  session = bootId();
  preferences.begin("brisa-lan");
  restoreState();
  beginCloud();
  const String ssid = preferences.getString("ssid", "");
  accessKey = preferences.getString("key", "");
  server.on("/status", HTTP_GET, [] { if (authorize()) report(); });
  server.on("/target", HTTP_POST, applyTarget);
  server.on("/limits", HTTP_POST, applyLimits);
  if (ssid.isEmpty() || (!cloudEnabled() && accessKey.isEmpty())) return;
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(ssid.c_str(), preferences.getString("password", "").c_str());
}

void printLanAddress() {
  if (WiFi.status() == WL_CONNECTED) Serial.println("BRISA_IP " + WiFi.localIP().toString());
  else Serial.println("BRISA_WIFI DESCONECTADO");
}

void provisionLan(const String& fields) {
  const int first = fields.indexOf(':');
  const int second = fields.indexOf(':', first + 1);
  String ssid, password;
  const String key = fields.substring(second + 1);
  if (first <= 0 || second <= first || key.length() != 64 || !isHex(key) ||
      !decodeHex(fields.substring(0, first), ssid) || ssid.length() > 32 ||
      !decodeHex(fields.substring(first + 1, second), password) ||
      (password.length() > 0 && (password.length() < 8 || password.length() > 63))) {
    Serial.println("BRISA_SETUP INVALIDO");
    return;
  }
  preferences.putString("ssid", ssid);
  preferences.putString("password", password);
  preferences.putString("key", key);
  Serial.println("BRISA_SETUP GUARDADO");
  Serial.flush();
  ESP.restart();
}

bool lanBusy() { return repeatAt || offCheck.watching(); }

void handleLan() {
  const bool connected = WiFi.status() == WL_CONNECTED;
  if (connected && !wasConnected) {
    if (!started && !cloudEnabled()) {
      server.begin();
      started = true;
    }
    printLanAddress();
  }
  wasConnected = connected;
  if (connected && started) server.handleClient();

  syncTimer();
  if (repeatAt && uptime() >= repeatAt) {
    repeatAt = 0;
    emitIr(turboActive, sleepActive, false);
  }
  loopMemory.onSeconds = onSince == kOff || !ac->getPower() ? 0 : uptime() - onSince;
  if (!loopMemory.onSeconds) return;
  const int64_t now = uptime();
  const bool timeLimit = now >= onSince + maxMinutes * 60;
  if (timeLimit || (timerDeadline && now >= timerDeadline)) {
    ac->off();
    onSince = kOff;
    setTimer(0);
    const bool wasComfortActive = turboActive || sleepActive;
    turboActive = false;
    sleepActive = false;
    sendTarget(timeLimit ? "safety" : "timer", "", wasComfortActive);
  }
}
