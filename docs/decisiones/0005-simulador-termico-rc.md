# 0005 — Simulador térmico RC con reloj explícito

**Estado** Implementado para T3 · **Fecha** 2026-12-13

## Contexto

Brisa debe producir telemetría plausible y repetible mientras se valida el ESP32. El equipo es de potencia fija y se necesita observar ciclos completos para desarrollar el historial y las estimaciones.

## Decisión

Usar un RC de primer orden con una solución exponencial por paso. Tratar las potencias y la temperatura exterior como constantes durante cada paso, con la temperatura exterior evaluada en el punto medio. El termostato conmuta una potencia fija con histéresis y tiempos mínimos. Mantener la humedad y la temperatura de salida como aproximaciones separadas. Configurar el modelo con TOML y tomar toda aleatoriedad de un generador local con semilla fija. El llamador aporta la hora inicial y controla cuándo avanza cada paso.

## Alternativas y consecuencias

Se consideraron integrar por Euler con pasos más cortos, usar el reloj del sistema dentro del modelo y generar curvas pregrabadas. La solución por paso conserva el comportamiento del nodo térmico para forzantes constantes. El reloj explícito permite reutilizar la misma clase para el CSV acelerado y para un futuro adaptador que avance a ritmo real. La humedad y las temperaturas de salida requieren calibración con sensores. Los estados internos del compresor se exportan como etiquetas sintéticas y no sustituyen la estimación del compresor en la API.

[Uso y modelo](../../data-science/README.md) · [Ficha del CSV sintético](../../data-science/data/synthetic/README.md)
