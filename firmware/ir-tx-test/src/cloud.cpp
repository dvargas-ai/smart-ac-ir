/* NO PROBADO CON HARDWARE. El control local sigue en el hilo principal. */
#include "cloud.h"
#include "cloud_watch.h"
#include "lan.h"
#include "missed_schedule.h"

#include <HTTPClient.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <esp_timer.h>
#include <time.h>

namespace {
Preferences nvs;
constexpr size_t kMaxCaBytes = 7000;
constexpr int kLongPollMs = 4500;  // Por debajo del límite de 8 s de Supabase para cada consulta.
String url, apiKey, email, password, rootCaBundle;
String jwt, refreshToken;
uint32_t refreshAt = 0;
QueueHandle_t inbound, outbound;
SemaphoreHandle_t telemetryLock;
bool telemetryReady = false;  // Hay una muestra nueva; se comparte entre hilos con operaciones atómicas.
JsonDocument config;
long revision = 0;  // Se consulta desde el hilo de IR y se publica con una operación atómica.
long lastScheduleMinute = -1;
bool remoteUsed = false;  // Si se usó el control tras arrancar, no se recupera un horario perdido.
String lastCommand;
// Vigilante (cloud_watch.h). La tarea de red escribe estos valores y el hilo principal los lee.
uint32_t lastPollAt = 0;           // Segundos desde el arranque de la última consulta correcta.
uint32_t deliveredReports = 0;
const char* networkStep = "inicio";  // Para saber dónde se quedó.
int lastStatus = 0;
// Solo del hilo principal: el último informe, que quizá no llegó a la nube.
uint32_t queuedReports = 0;
String latestReport;
bool quietRestart = false;

uint32_t uptimeS() { return esp_timer_get_time() / 1000000; }
void setStep(const char* step) { __atomic_store_n(&networkStep, step, __ATOMIC_RELAXED); }

String serialize(JsonVariantConst value) {
  String buffer;
  serializeJson(value, buffer);
  return buffer;
}

String iso(time_t epoch) {
  char value[25];
  struct tm utc;
  gmtime_r(&epoch, &utc);
  strftime(value, sizeof(value), "%Y-%m-%dT%H:%M:%SZ", &utc);
  return value;
}

bool hasClock() { return time(nullptr) > 1700000000; }

bool push(QueueHandle_t queue, const String& value) {
  auto* message = new String(value);
  if (xQueueSend(queue, &message, 0) == pdTRUE) return true;
  delete message;
  return false;
}

int post(const String& path, const String& body, String& reply, bool authenticated,
         uint16_t timeoutMs = 2200) {
  // El cliente y la conexión pertenecen exclusivamente a la tarea de red.
  static WiFiClientSecure client;
  static HTTPClient http;
  client.setCACert(rootCaBundle.c_str());
  client.setHandshakeTimeout(4);
  #ifdef BRISA_TLS_NO_REUSE
  http.setReuse(false);
  #else
  http.setReuse(true);
  #endif
  http.setConnectTimeout(1800);
  http.setTimeout(timeoutMs);
  if (!http.begin(client, url + path)) return -1;
  http.addHeader("apikey", apiKey);
  if (authenticated) http.addHeader("Authorization", "Bearer " + jwt);
  http.addHeader("Content-Type", "application/json");
  #ifdef BRISA_TLS_TIMING
  const bool socketOpen = client.connected();
  const uint32_t started = millis();
  #endif
  int status = http.POST(body);
  if (status > 0 && status != 204) {
    // Una respuesta a medio leer impediría reutilizar el socket.
    const int expected = http.getSize();
    const String response = http.getString();
    if (expected >= 0 && response.length() != static_cast<size_t>(expected)) status = -1;
    if (status == 200 || status == 201) reply = response;
  }
  __atomic_store_n(&lastStatus, status, __ATOMIC_RELAXED);
  if (status < 0) client.stop();
  http.end();
  #ifdef BRISA_TLS_TIMING
  if (path.startsWith("/rest/v1/rpc/brisa_") && !path.endsWith("report") && !path.endsWith("telemetry"))
    Serial.printf("BRISA_TLS poll socket_previo=%u ms=%lu http=%d heap=%u\n",
                  socketOpen, millis() - started, status, ESP.getFreeHeap());
  #endif
  if (status == 401 && authenticated) refreshAt = 0;
  return status;
}

bool authorize() {
  if (!jwt.isEmpty() && static_cast<int32_t>(refreshAt - millis()) > 0) return true;
  setStep("sesion");
  JsonDocument args, response;
  const bool renew = !refreshToken.isEmpty();
  if (renew) args["refresh_token"] = refreshToken;
  else {
    args["email"] = email;
    args["password"] = password;
  }
  String reply;
  if (post(renew ? "/auth/v1/token?grant_type=refresh_token" : "/auth/v1/token?grant_type=password",
           serialize(args.as<JsonVariantConst>()), reply, false) != 200 ||
      deserializeJson(response, reply)) {
    refreshToken = "";
    jwt = "";
    return false;
  }
  jwt = response["access_token"] | "";
  refreshToken = response["refresh_token"] | "";
  const uint32_t seconds = response["expires_in"] | 3600;
  refreshAt = millis() + (seconds > 60 ? seconds - 60 : 1) * 1000;
  return !jwt.isEmpty();
}

bool reportResult(const String& args) {
  String reply;
  setStep("informe");
  const int status = post("/rest/v1/rpc/brisa_report", args, reply, true);
  return status == 200 || status == 204;
}

void uploadTelemetry() {
  if (!telemetryLock) return;
  setStep("lecturas");
  xSemaphoreTake(telemetryLock, portMAX_DELAY);
  if (!LittleFS.exists("/telemetry-send")) LittleFS.rename("/telemetry-live", "/telemetry-send");
  File file = LittleFS.open("/telemetry-send", "r");
  if (!file) {
    xSemaphoreGive(telemetryLock);
    return;
  }
  JsonDocument batch;
  auto samples = batch.to<JsonArray>();
  while (file.available()) {
    JsonDocument sample;
    if (!deserializeJson(sample, file.readStringUntil('\n'))) samples.add(sample.as<JsonObjectConst>());
  }
  file.close();
  xSemaphoreGive(telemetryLock);
  String reply;
  const int status = samples.size() == 0 ? 204 :
    post("/rest/v1/rpc/brisa_telemetry", "{\"p_samples\":" + serialize(samples) + "}", reply, true);
  Serial.printf("BRISA_CLOUD lecturas=%u http=%d\n", samples.size(), status);
  if (status == 200 || status == 204) {
    xSemaphoreTake(telemetryLock, portMAX_DELAY);
    LittleFS.remove("/telemetry-send");
    xSemaphoreGive(telemetryLock);
  }
}

void network(void*) {
  uint32_t waitMs = 2000, lastHeartbeat = 0;
  // Espera abierta (003_long_poll.sql). Si Supabase aún no tiene brisa_wait (404),
  // se vuelve a la consulta de siempre cada 2 s.
  bool longPoll = true;
  String* pendingReport = nullptr;
  for (;;) {
    const uint32_t started = millis();
    bool success = false;
    if (WiFi.status() == WL_CONNECTED && hasClock() && authorize()) {
      if (!pendingReport) xQueueReceive(outbound, &pendingReport, 0);
      const bool ready = !pendingReport || reportResult(*pendingReport);
      if (pendingReport && ready) {
        delete pendingReport;
        pendingReport = nullptr;
        __atomic_fetch_add(&deliveredReports, 1, __ATOMIC_RELAXED);
      }
      if (ready && uxQueueMessagesWaiting(outbound) == 0 && uxQueueMessagesWaiting(inbound) == 0) {
        JsonDocument args;
        args["p_revision"] = __atomic_load_n(&revision, __ATOMIC_RELAXED);
        const bool heartbeat = lastHeartbeat == 0 || millis() - lastHeartbeat >= 45000;
        args["p_heartbeat"] = heartbeat;
        String reply;
        int status;
        setStep("consulta");
        if (longPoll) {
          args["p_wait_ms"] = kLongPollMs;
          status = post("/rest/v1/rpc/brisa_wait", serialize(args.as<JsonVariantConst>()), reply, true, 9000);
          if (status == 404) {
            longPoll = false;
            Serial.println("BRISA_CLOUD sin brisa_wait: consulta cada 2 s");
          }
        } else {
          status = post("/rest/v1/rpc/brisa_poll", serialize(args.as<JsonVariantConst>()), reply, true);
        }
        success = status == 200;
        if (success) __atomic_store_n(&lastPollAt, uptimeS(), __ATOMIC_RELAXED);
        if (success && reply.length() <= 16000 && push(inbound, reply) && heartbeat) lastHeartbeat = millis();
        // Se sube apenas hay una muestra: una lectura se considera antigua a los 90 s.
        // El pulso reintenta los lotes que hayan fallado.
        if (success && (__atomic_exchange_n(&telemetryReady, false, __ATOMIC_ACQ_REL) || heartbeat))
          uploadTelemetry();
      } else {
        success = ready;
      }
    }
    if (WiFi.status() != WL_CONNECTED) {
      setStep("wifi");
      WiFi.reconnect();
    }
    setStep("pausa");
    // Con espera abierta la siguiente consulta sale enseguida; el mínimo de 1 s evita
    // repetir sin pausa si Supabase responde de inmediato (pulso, configuración).
    waitMs = success ? (longPoll ? 1000 : 2000) : std::min<uint32_t>(waitMs * 2, 60000);
    const auto elapsed = millis() - started;
    vTaskDelay(pdMS_TO_TICKS(elapsed < waitMs ? waitMs - elapsed : 20));
  }
}

void applyConfig(JsonObjectConst value) {
  if (value.isNull()) return;
  const int minimum = value["limits"]["min_target_c"] | 18;
  const int maximum = value["limits"]["max_continuous_minutes"] | 480;
  const long next = value["revision"] | 0L;
  if (next < 1 || minimum < 16 || minimum > 31 || maximum < 1 || maximum > 10080 ||
      value["schedules"].size() > 8) return;
  const String encoded = serialize(value);
  if (nvs.getString("config") != encoded && nvs.putString("config", encoded) == 0) return;
  config.set(value);
  setCloudLimits(minimum, maximum);
  __atomic_store_n(&revision, next, __ATOMIC_RELAXED);
}

JsonObjectConst scheduleAt(long minute) {
  const time_t at = static_cast<time_t>(minute) * 60;
  struct tm local;
  localtime_r(&at, &local);
  char hm[6];
  strftime(hm, sizeof(hm), "%H:%M", &local);
  for (JsonObjectConst rule : config["schedules"].as<JsonArrayConst>()) {
    const String time = rule["local_time"] | "";
    if (!time.startsWith(hm)) continue;
    for (int day : rule["days"].as<JsonArrayConst>()) {
      if (day == (local.tm_wday ? local.tm_wday : 7)) return rule;
    }
  }
  return JsonObjectConst();
}

void runSchedules() {
  if (!hasClock()) return;
  const long minute = time(nullptr) / 60;
  if (lastScheduleMinute == minute) return;
  lastScheduleMinute = minute;
  const long last = nvs.getLong("last-schedule", -1);
  const long alive = nvs.getLong("last-alive", -1);
  nvs.putLong("last-alive", minute);
  if (minute <= last) return;
  long due = minute;
  JsonObjectConst rule = scheduleAt(due);
  if (rule.isNull() && !remoteUsed) {
    due = missedMinute(minute, alive, last, [](long at) {
      const JsonObjectConst missed = scheduleAt(at);
      return missed.isNull() ? -1 : (missed["target"]["power"] | false) ? 1 : 0;
    });
    if (due >= 0) {
      rule = scheduleAt(due);
      Serial.printf("BRISA_HORARIO recuperado con %ld min de retraso\n", minute - due);
    }
  }
  remoteUsed = false;
  if (rule.isNull()) return;
  if (nvs.putLong("last-schedule", due)) applyCloudTarget(rule["target"], -1, "schedule", "");
}

// Pone un informe en la cola y lo recuerda hasta que la tarea de red confirme la entrega.
void queueReport(const String& report) {
  if (!push(outbound, report)) return;
  ++queuedReports;
  latestReport = report;
}

void failCommand(const String& id, const char* reason) {
  JsonDocument report;
  report["p_command"] = id;
  report["p_target"] = nullptr;
  report["p_source"] = "app";
  report["p_timer"] = nullptr;
  report["p_error"] = reason;
  report["p_at"] = iso(time(nullptr));
  queueReport(serialize(report.as<JsonVariantConst>()));
}
void watchCloud() {
  const uint32_t lastPoll = __atomic_load_n(&lastPollAt, __ATOMIC_RELAXED);
  if (lastPoll && quietRestart) {
    quietRestart = false;
    nvs.remove("quiet-restart");
  }
  const uint32_t quiet = uptimeS() - lastPoll;
  if (!cloudRestartDue(quiet, quietRestart, lanBusy())) return;
  // Queda guardado y se muestra al arrancar, para saber dónde se trabó.
  char note[96];
  snprintf(note, sizeof(note), "%s paso=%s http=%d wifi=%d memoria=%u bloque=%u",
           iso(time(nullptr)).c_str(), __atomic_load_n(&networkStep, __ATOMIC_RELAXED),
           __atomic_load_n(&lastStatus, __ATOMIC_RELAXED), WiFi.status() == WL_CONNECTED,
           ESP.getFreeHeap(), ESP.getMaxAllocHeap());
  nvs.putString("quiet-note", note);
  nvs.putBool("quiet-restart", true);
  // Un informe que la nube rechaza (4xx) no se guarda: volvería a bloquear las consultas.
  const int status = __atomic_load_n(&lastStatus, __ATOMIC_RELAXED);
  if (queuedReports != __atomic_load_n(&deliveredReports, __ATOMIC_RELAXED) && (status < 400 || status >= 500)) {
    nvs.putString("unsent", latestReport);
  }
  Serial.printf("BRISA_CLOUD REINICIO %s\n", note);
  Serial.flush();
  ESP.restart();
}
}  // namespace

bool cloudEnabled() { return !url.isEmpty(); }

void beginCloud() {
  nvs.begin("brisa-cloud");
  url = nvs.getString("url");
  if (!cloudEnabled()) return;
  apiKey = nvs.getString("key");
  email = nvs.getString("email");
  password = nvs.getString("password");
  const size_t caSize = nvs.getBytesLength("ca-bundle");
  if (caSize > 0 && caSize <= kMaxCaBytes) {
    std::unique_ptr<char[]> pem(new char[caSize + 1]);
    if (nvs.getBytes("ca-bundle", pem.get(), caSize) == caSize) {
      pem[caSize] = '\0';
      rootCaBundle = pem.get();
    }
  }
  if (rootCaBundle.isEmpty()) rootCaBundle = nvs.getString("ca", "");
  lastCommand = nvs.getString("last-command");
  JsonDocument persisted;
  if (!deserializeJson(persisted, nvs.getString("config"))) applyConfig(persisted.as<JsonObjectConst>());
  configTzTime("ECT5", "pool.ntp.org", "time.google.com");
  if (LittleFS.begin(true)) telemetryLock = xSemaphoreCreateMutex();
  if (!telemetryLock) Serial.println("BRISA_CLOUD ERROR: respaldo LittleFS no disponible");
  inbound = xQueueCreate(1, sizeof(String*));
  outbound = xQueueCreate(16, sizeof(String*));
  quietRestart = nvs.getBool("quiet-restart", false);
  if (nvs.isKey("quiet-note")) Serial.println("BRISA_CLOUD ultimo_reinicio " + nvs.getString("quiet-note"));
  if (outbound && nvs.isKey("unsent")) {
    queueReport(nvs.getString("unsent"));
    nvs.remove("unsent");
  }
  // En el núcleo 0: el receptor infrarrojo y los sensores trabajan en el 1.
  if (inbound && outbound) xTaskCreatePinnedToCore(network, "brisa-https", 12288, nullptr, 1, nullptr, 0);
}

void provisionCloud(const String& json) {
  if (json == "off") {
    if (!nvs.clear()) {
      Serial.println("BRISA_CLOUD ERROR_NVS");
      return;
    }
    Serial.println("BRISA_CLOUD DESACTIVADO");
    Serial.flush();
    ESP.restart();
    return;
  }
  JsonDocument provision;
  if (deserializeJson(provision, json)) {
    Serial.println("BRISA_CLOUD INVALIDO");
    return;
  }
  const String host = provision["url"] | "";
  const String cert = provision["ca"] | "";
  const int nextCertificate = cert.indexOf("-----BEGIN CERTIFICATE-----", 1);
  if (!cert.startsWith("-----BEGIN CERTIFICATE-----") || nextCertificate < 0 ||
      cert.length() > kMaxCaBytes) {
    Serial.println("BRISA_CLOUD INVALIDO_CA");
    return;
  }
  if (provision["update_ca"] == true) {
    if (!cloudEnabled() || host != url ||
        nvs.putBytes("ca-bundle", cert.c_str(), cert.length()) != cert.length()) {
      Serial.println("BRISA_CLOUD ERROR_CA");
      return;
    }
    nvs.remove("ca");
    Serial.println("BRISA_CLOUD GUARDADO");
    Serial.flush();
    ESP.restart();
    return;
  }
  const String key = provision["key"] | "";
  if (!host.startsWith("https://") || !host.endsWith(".supabase.co") ||
      key.isEmpty() || key.startsWith("sb_secret_") ||
      !provision["email"].as<String>().length() || !provision["password"].as<String>().length()) {
    Serial.println("BRISA_CLOUD INVALIDO");
    return;
  }
  if (!nvs.putString("key", key) || !nvs.putString("email", provision["email"].as<String>()) ||
      !nvs.putString("password", provision["password"].as<String>()) ||
      nvs.putBytes("ca-bundle", cert.c_str(), cert.length()) != cert.length() ||
      !nvs.putString("url", host)) {
    Serial.println("BRISA_CLOUD ERROR_NVS");
    return;
  }
  nvs.remove("ca");
  nvs.remove("config");
  nvs.remove("last-command");
  nvs.remove("last-schedule");
  nvs.remove("last-alive");
  Serial.println("BRISA_CLOUD GUARDADO");
  Serial.flush();
  ESP.restart();
}

void handleCloud() {
  if (!cloudEnabled()) return;
  watchCloud();
  runSchedules();
  String* message = nullptr;
  if (!inbound || xQueueReceive(inbound, &message, 0) != pdTRUE) return;
  JsonDocument response;
  const auto error = deserializeJson(response, *message);
  delete message;
  if (error) return;
  applyConfig(response["config"]);
  const JsonObjectConst command = response["command"];
  const String id = command["id"] | "";
  if (id.isEmpty() || !outbound || uxQueueSpacesAvailable(outbound) == 0) return;
  if (!revision || (!response["config"].isNull() && (response["config"]["revision"] | 0L) != revision)) {
    failCommand(id, "Configuración pendiente en el equipo");
    return;
  }
  if (time(nullptr) >= (command["expires_epoch"] | 0L)) {
    failCommand(id, "Orden vencida");
    return;
  }
  if (id == lastCommand) {
    // Tras un reinicio no se repite una emisión de resultado incierto.
    failCommand(id, "Orden ya intentada");
    return;
  }
  if (!nvs.putString("last-command", id)) {
    failCommand(id, "No se pudo guardar el identificador");
    return;
  }
  lastCommand = id;
  const JsonObjectConst payload = command["payload"];
  const int timer = payload["timer_minutes"].isUnbound() ? -1
      : payload["timer_minutes"].isNull() ? 0 : payload["timer_minutes"] | -2;
  if (!applyCloudTarget(payload["target"], timer, "app", id)) failCommand(id, "Orden fuera de los límites");
}

void cloudReport(const String& snapshot, const char* overrideSource) {
  if (overrideSource) remoteUsed = true;
  if (!cloudEnabled() || !outbound || !hasClock()) return;
  JsonDocument reading, args;
  if (deserializeJson(reading, snapshot)) return;
  const String id = overrideSource ? "" : (reading["command_id"] | "");
  const int remaining = reading["timer_remaining_s"] | 0;
  const time_t now = time(nullptr);
  if (id.isEmpty()) args["p_command"] = nullptr;
  else args["p_command"] = id;
  args["p_target"] = reading["target"];
  args["p_source"] = overrideSource ? overrideSource : (reading["source"] | "app");
  if (remaining) args["p_timer"] = iso(now + remaining);
  else args["p_timer"] = nullptr;
  args["p_error"] = nullptr;
  args["p_at"] = iso(now);
  queueReport(serialize(args.as<JsonVariantConst>()));
}

// Se llama desde sensors.cpp con los campos room_c, room_rh_pct y supply_c.
bool bufferCloudTelemetry(JsonObjectConst sample) {
  if (!telemetryLock || !hasClock() || sample.isNull()) return false;
  JsonDocument entry;
  entry["ts"] = iso(time(nullptr));
  for (const char* field : {"room_c", "room_rh_pct", "supply_c"}) {
    if (sample[field].is<float>()) entry[field] = sample[field].as<float>();
  }
  if (entry.size() < 2) return false;
  const String line = serialize(entry.as<JsonVariantConst>()) + "\n";
  xSemaphoreTake(telemetryLock, portMAX_DELAY);
  File file = LittleFS.open("/telemetry-live", "r");
  size_t count = 0;
  while (file && file.available()) if (file.read() == '\n') ++count;
  file.close();
  bool saved = false;
  if (count < 60) {
    file = LittleFS.open("/telemetry-live", "a");
    saved = file && file.print(line) == line.length();
    file.close();
  }
  xSemaphoreGive(telemetryLock);
  if (saved) __atomic_store_n(&telemetryReady, true, __ATOMIC_RELEASE);
  return saved;
}

