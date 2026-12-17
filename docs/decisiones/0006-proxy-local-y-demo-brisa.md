# 0006 — API del mismo origen para Brisa

**Estado** Implementado para la prueba local · **Fecha** 2026-12-14

## Decisión

La API y el WebSocket de la PWA usan rutas relativas bajo `/api/v1`. Vite reenvía esas rutas a FastAPI, que escucha en la interfaz local de la PC. Para la prueba desde Android, la vista previa HTTPS existente termina TLS y reenvía HTTP y WebSocket al mismo backend. El servicio conserva el control de origen de las escrituras de navegador y del WebSocket. El service worker sigue cacheando únicamente la interfaz y los iconos.

La ruta normal lee SQLite y el simulador de T3 a través de FastAPI. La presentación de diseño se abre con `/?preview=1` y mantiene sus datos de ejemplo. La sesión del dispositivo, el pedido más reciente y la última emisión capturada siguen siendo independientes.

## Alternativas

Se consideraron exponer otro puerto para FastAPI y configurar CORS, o iniciar un proceso separado de simulación. El proxy reutiliza el certificado local y la única regla de entrada ya acordada. El simulador en el proceso del backend reduce los pasos de inicio de la prueba.

## Revisión

La regla del firewall delimita la LAN, y el acceso de esta prueba sigue el alcance de una instalación personal. Antes de usar MQTT y hardware, se debe resolver la autenticación de la instalación y validar el puente entre ESPHome y el contrato v1. El lanzador de prueba de Vite mantiene el papel de vista previa local.
