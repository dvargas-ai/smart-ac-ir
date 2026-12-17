#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

void beginCloud();
bool cloudEnabled();
void provisionCloud(const String& json);
void handleCloud();
void cloudReport(const String& report, const char* overrideSource = nullptr);
bool bufferCloudTelemetry(JsonObjectConst sample);
void observeCloudRemote(const uint8_t* raw);
bool applyCloudTarget(JsonObjectConst target, int timer, const char* origin, const String& command);
void setCloudLimits(int minimum, int maximum);

