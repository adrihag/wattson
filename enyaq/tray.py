"""System tray icon: live battery level at a glance, a tooltip, and a small menu."""

import logging
import threading
import webbrowser
from datetime import datetime, timedelta

from . import autostart

log = logging.getLogger("enyaq.tray")

GREEN, AMBER, RED, GREY = (47, 179, 109), (255, 159, 28), (255, 107, 107), (122, 138, 130)
STATE_FR = {"CHARGING": "en charge", "READY_FOR_CHARGING": "prête à charger", "CONNECT_CABLE": "non branchée",
            "CONSERVING": "maintien", "CHARGING_INTERRUPTED": "charge interrompue", "CHARGING_ERROR": "erreur de charge",
            "ERROR": "erreur"}


def status(hub) -> dict:
    """Everything the icon needs, as plain data (kept free of GUI code so it is easy to test)."""
    cfg = hub.settings
    if not cfg.has_credentials and not cfg.demo:
        return {"mode": "login", "color": GREY, "glyph": "?", "tip": "Wattson · connexion requise (clique pour ouvrir)",
                "line": "Connexion MySkoda requise"}
    last = hub.last
    if not hub.connected or not last or last.get("soc") is None:
        return {"mode": "offline", "color": GREY, "glyph": "?", "tip": "Wattson · connexion au constructeur…", "line": "Connexion à MySkoda…"}
    soc, state = round(last["soc"]), last["state"]
    charging = state == "CHARGING"
    ac = (hub.snaps.get("air_conditioning") or {}).get("data") or {}
    ac_state = str(ac.get("state", "OFF")).upper()
    climate = "" if ac_state in ("OFF", "NONE", "") else "cool" if ac_state == "COOLING" else "heat"
    label = STATE_FR.get(state, state.replace("_", " ").lower())
    parts = [f"{soc} %"]
    if charging:
        parts.append(f"en charge {last['power']:.1f} kW" if last.get("power") is not None else "en charge")
        if last.get("remaining_min"):
            parts.append("fin vers " + (datetime.now() + timedelta(minutes=last["remaining_min"])).strftime("%H:%M"))
    else:
        if last.get("range_km"):
            parts.append(f"{last['range_km']:.0f} km")
        parts.append(label)
    if climate:
        parts.append("préchauffage" if climate == "heat" else "clim active")
    color = AMBER if charging else RED if soc < 15 else GREEN
    line = " · ".join(parts)
    return {"mode": "charging" if charging else "idle", "color": color, "glyph": str(min(soc, 100)), "climate": climate,
            "tip": ("Wattson · " + line)[:127], "line": line}


def render(st: dict, size: int = 64):
    from PIL import Image, ImageDraw, ImageFont

    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    s = size / 64
    for sx in (1, -1):   # cat ears: Wattson keeps an eye on the battery
        cx = size / 2 + sx * 17 * s
        d.polygon([(cx - sx * 13 * s, 22 * s), (cx + sx * 1 * s, 1 * s), (cx + sx * 15 * s, 22 * s)], fill=st["color"] + (255,))
        d.polygon([(cx - sx * 7 * s, 20 * s), (cx + sx * 1 * s, 8 * s), (cx + sx * 9 * s, 20 * s)], fill=(255, 255, 255, 120))
    d.rounded_rectangle((2, 12 * s, size - 3, size - 3), radius=size // 4, fill=st["color"] + (255,))
    glyph = st["glyph"]
    px = int(size * (0.62 if len(glyph) <= 2 else 0.46))
    font = None
    for name in ("segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"):
        try:
            font = ImageFont.truetype(name, px)
            break
        except OSError:
            continue
    font = font or ImageFont.load_default()
    d.text((size / 2, size / 2 + size * 0.02), glyph, font=font, fill=(255, 255, 255, 255), anchor="mm")
    if st.get("mode") == "charging":   # lightning bolt, bottom right
        s = size / 64
        d.polygon([(48 * s, 40 * s), (40 * s, 54 * s), (46 * s, 54 * s), (43 * s, 62 * s), (56 * s, 46 * s), (49 * s, 46 * s), (53 * s, 40 * s)],
                  fill=(255, 255, 255, 255))
    if st.get("climate"):               # small dot, top right: orange = heating, blue = cooling
        c = (255, 120, 40, 255) if st["climate"] == "heat" else (70, 170, 255, 255)
        d.ellipse((size * 0.66, size * 0.04, size * 0.96, size * 0.34), fill=c, outline=(255, 255, 255, 255), width=max(1, size // 32))
    return img


class Tray:
    def __init__(self, hub, url: str, on_quit) -> None:
        self.hub, self.url, self.on_quit = hub, url, on_quit
        self.icon = None
        self._stop = threading.Event()

    # -- menu actions --
    def open(self, *_) -> None:
        webbrowser.open(self.url)

    def toggle_notify(self, *_) -> None:
        self.hub.alerts.configure(enabled=not self.hub.alerts.enabled)

    def toggle_autostart(self, *_) -> None:
        try:
            if autostart.is_enabled():
                autostart.disable()
                self.hub.add_event("system", "Démarrage avec Windows : désactivé")
            else:
                autostart.enable()
                self.hub.add_event("system", "Démarrage avec Windows : activé")
        except OSError as e:
            log.warning("autostart toggle failed: %s", e)

    def quit(self, *_) -> None:
        self.stop()
        self.on_quit()

    # -- lifecycle --
    def start(self) -> bool:
        try:
            import pystray
            from pystray import Menu, MenuItem as Item

            st = status(self.hub)
            menu = Menu(
                Item("Ouvrir le tableau de bord", self.open, default=True),
                Menu.SEPARATOR,
                Item(lambda _: status(self.hub)["line"], lambda *_: None, enabled=False),
                Menu.SEPARATOR,
                Item("Notifications Windows", self.toggle_notify, checked=lambda _: self.hub.alerts.enabled),
                Item("Démarrer avec Windows", self.toggle_autostart, checked=lambda _: autostart.is_enabled()),
                Menu.SEPARATOR,
                Item("Quitter", self.quit),
            )
            self.icon = pystray.Icon("Wattson", render(st), st["tip"], menu)
            self.icon.run_detached()
        except Exception:  # noqa: BLE001  (no tray available: the app still works headless)
            log.exception("tray unavailable")
            self.icon = None
            return False
        threading.Thread(target=self._refresh_loop, daemon=True, name="tray-refresh").start()
        return True

    def _refresh_loop(self) -> None:
        last = None
        while not self._stop.wait(5):
            try:
                st = status(self.hub)
                key = (st["glyph"], st["color"], st.get("mode"), st.get("climate"))
                if key != last:
                    self.icon.icon = render(st)
                    last = key
                self.icon.title = st["tip"]
            except Exception:  # noqa: BLE001
                log.exception("tray refresh failed")

    def stop(self) -> None:
        self._stop.set()
        if self.icon is not None:
            try:
                self.icon.stop()
            except Exception:  # noqa: BLE001
                pass
