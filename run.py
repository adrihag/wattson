"""Entry point: python run.py [--open] [--no-tray]"""

import asyncio
import logging
import logging.handlers
import sys
import threading
import time
import urllib.request
import webbrowser

import uvicorn

from enyaq import config
from enyaq.app import create_app
from enyaq.tray import Tray


def already_running(cfg) -> bool:
    try:
        with urllib.request.urlopen(f"http://{cfg.host}:{cfg.port}/healthz", timeout=1.5) as r:
            return b'"ok"' in r.read()
    except Exception:  # noqa: BLE001
        return False


def open_when_ready(url: str) -> None:
    for _ in range(60):
        try:
            urllib.request.urlopen(url + "/healthz", timeout=1).close()
            webbrowser.open(url)
            return
        except Exception:  # noqa: BLE001
            time.sleep(0.5)


def main() -> None:
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    handlers: list[logging.Handler] = [logging.handlers.RotatingFileHandler(
        config.DATA_DIR / "enyaq.log", maxBytes=1_000_000, backupCount=3, encoding="utf-8")]
    if sys.stderr is not None:                      # pythonw.exe has no console
        handlers.append(logging.StreamHandler())
    logging.basicConfig(level=logging.INFO, handlers=handlers, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    log = logging.getLogger("enyaq")
    cfg = config.load()
    url = f"http://{cfg.host}:{cfg.port}"

    if already_running(cfg):                        # second launch: just bring the dashboard up
        log.info("déjà en cours d'exécution, ouverture du tableau de bord")
        webbrowser.open(url)
        return

    app = create_app(cfg)
    log.info("démarrage (%s) sur %s", "DÉMO" if cfg.demo else "réel", url)
    # log_config=None: uvicorn's default logging config crashes under pythonw (no stderr) and we log to the file anyway
    server = uvicorn.Server(uvicorn.Config(app, host=cfg.host, port=cfg.port, log_level="warning", log_config=None))
    tray = Tray(app.state.hub, url, on_quit=lambda: setattr(server, "should_exit", True)) if cfg.tray and "--no-tray" not in sys.argv else None
    if tray:
        tray.start()
    if "--open" in sys.argv or (config.FROZEN and "--autostart" not in sys.argv):
        threading.Thread(target=open_when_ready, args=(url,), daemon=True).start()
    try:
        # MQTT (paho) needs add_reader/add_writer, which Windows' default Proactor loop lacks.
        with asyncio.Runner(loop_factory=asyncio.SelectorEventLoop) as runner:
            runner.run(server.serve())
    finally:
        if tray:
            tray.stop()


if __name__ == "__main__":
    main()
