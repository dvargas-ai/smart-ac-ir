# Infraestructura

- `docker-compose.yml` (cuando exista): mosquitto, api, ntfy.
- `mosquitto/` — `mosquitto.conf` (solo LAN, usuario/contraseña; el archivo de contraseñas no se versiona).
- `ntfy/` — configuración del servidor de notificaciones.

Fase 1: laptop. Fase posterior: servidor de bajo consumo (teléfono viejo, PC viejo o Raspberry Pi). Acceso remoto solo vía Tailscale; nunca abrir puertos.
