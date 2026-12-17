# 0008 — Control remoto de Brisa con Supabase

**Estado:** preparado para revisión · **Fecha:** 2026-12-16

## Decisión

El ESP32 inicia conexiones HTTPS salientes a Supabase y emite las órdenes por TCL112AC. La PWA estática inicia sesión con una cuenta del dueño y usa Postgres Changes para recibir novedades. Postgres conserva el último estado y el historial. FastAPI sigue disponible para laboratorio, simulación y análisis de datos.

El número 0007 que indicaba el handoff ya corresponde al puente IR local. Se conserva ese ADR y se usa el siguiente número libre.

## Identidades

El dueño y el nodo usan usuarios distintos de Supabase Auth. El emparejamiento lo crea el administrador del proyecto. RLS y permisos de columna limitan la cola a órdenes del dueño para su equipo. Las RPC del nodo comprueban el UID de equipo y derivan el dispositivo en la base. El ESP32 usa una CA de confianza y guarda sus credenciales en NVS. La PWA contiene únicamente una clave pública.

## Costo y límites

El plan gratuito incluye solicitudes de API ilimitadas, 500 MB de base de datos y 5 GB de salida. La consulta cada dos segundos equivale a unas 1,3 millones de solicitudes en 30 días. Hay que medir el tráfico real del proyecto y el tamaño de las respuestas antes de decidir si se mantiene ese intervalo. Supabase pausa proyectos con baja actividad durante siete días. La actividad normal del nodo debería reducir ese riesgo, pero Supabase no garantiza que baste. [Precios](https://supabase.com/pricing) · [Pausa por inactividad](https://supabase.com/docs/guides/platform/free-project-pausing)

## Alternativas consideradas

- Tailscale con el backend actual requiere una máquina encendida en casa.
- MQTT gestionado con WSS requiere almacenamiento y gestión adicional del acceso para la PWA.
- Firebase sirve para acceso remoto. Postgres facilita el análisis del historial con SQL.
- FastAPI en hosting gratis añade un proceso que puede suspenderse y un almacenamiento que depende del proveedor.

## Consecuencias

El acceso remoto depende de Internet en ambos extremos. Un corte de Wi-Fi permite ejecutar horarios guardados y límites mientras el nodo conserva la hora. Un arranque sin hora válida requiere sincronización antes de ejecutar horarios. La confirmación registra la emisión IR. La prueba física del aire sigue siendo la única comprobación directa de que obedeció.

