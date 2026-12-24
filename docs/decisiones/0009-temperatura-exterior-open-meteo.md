# 0009 — Temperatura exterior con Open-Meteo

**Estado:** aceptada · **Fecha:** 2026-12-24

## Contexto

Estado tiene un espacio para la temperatura de la calle y no hay sensor exterior. Ese dato servirá para explicar cuánto tarda el cuarto en enfriar.

## Decisión

La PWA consulta Open-Meteo directamente cada 15 minutos mientras Estado está abierto. No usa clave ni cambia el ESP32 ni Supabase. Las coordenadas van en `VITE_WEATHER_LAT` y `VITE_WEATHER_LON`, redondeadas a un decimal (unos 11 km). Sin ellas no se consulta nada.

## Alternativas

- **Sensor exterior:** más exacto, pero es otro equipo que alimentar y proteger de la lluvia.
- **Consultar desde el ESP32 o guardar en Supabase:** añade firmware y una migración. Para análisis se puede pedir después el historial de Open-Meteo por fecha.

## Consecuencias

- Es la estimación de un modelo para la zona, no una medida en la ventana. La app lo indica con «Clima: Open-Meteo».
- Un dato de más de 90 minutos deja de mostrarse.
- Open-Meteo recibe la zona aproximada y la IP de quien abre Estado. Las coordenadas redondeadas se pueden leer en la app publicada.
- El plan gratuito es para uso no comercial: habría que revisarlo si Brisa se vende.
