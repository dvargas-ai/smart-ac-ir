import asyncio
import sys

import uvicorn

from .config import Settings

settings = Settings.load()
server = uvicorn.Server(uvicorn.Config(
    "climate_api.api:app", host=settings.host, port=settings.port, proxy_headers=False
))
try:
    if sys.platform == "win32" and settings.adapter == "mqtt":
        with asyncio.Runner(loop_factory=asyncio.SelectorEventLoop) as runner:
            runner.run(server.serve())
    else:
        server.run()
except KeyboardInterrupt:
    pass
