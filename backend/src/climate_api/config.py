import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[3]


@dataclass(frozen=True)
class Settings:
    path: Path
    host: str = "127.0.0.1"
    port: int = 8765
    adapter: str = "simulated"
    device_id: str = "brisa-demo"
    timezone: str = "America/Guayaquil"
    mqtt_host: str = "localhost"
    mqtt_port: int = 1883
    mqtt_user: str | None = None
    mqtt_password: str | None = None
    lan_address: str | None = None
    lan_key: str | None = None

    @classmethod
    def load(cls):
        env = {**dotenv_values(ROOT / ".env"), **os.environ}
        adapter = env.get("BRISA_ADAPTER", "simulated")
        if adapter not in {"simulated", "mqtt", "lan"}:
            raise ValueError("BRISA_ADAPTER debe ser simulated, mqtt o lan")
        database = ("data-science/data/raw/brisa-ir.sqlite" if adapter == "lan"
                    else "data-science/data/raw/climate.sqlite")
        return cls(
            path=ROOT / (env.get("BRISA_LAN_DATABASE", database) if adapter == "lan"
                         else env.get("DATABASE_PATH", database)),
            host=env.get("BRISA_HOST", "127.0.0.1"),
            port=int(env.get("BRISA_PORT", "8765")),
            adapter=adapter,
            device_id=env.get("BRISA_DEVICE_ID", "brisa-ir" if adapter == "lan" else "brisa-demo"),
            timezone=env.get("TIMEZONE", "America/Guayaquil"),
            mqtt_host=env.get("MQTT_HOST", "localhost"),
            mqtt_port=int(env.get("MQTT_PORT", "1883")),
            mqtt_user=env.get("MQTT_USER"),
            mqtt_password=env.get("MQTT_PASSWORD"),
            lan_address=env.get("BRISA_ESP32_ADDRESS"),
            lan_key=env.get("BRISA_ESP32_KEY"),
        )
