"""When to notify: charge milestones, charge stopped/finished, preheat started/ended."""

import sys
import threading
import time
from datetime import datetime
from typing import Callable

from . import notify

STOP_REASONS = {
    "CONNECT_CABLE": "le câble a été débranché",
    "CHARGING_ERROR": "erreur de charge",
    "ERROR": "erreur de charge",
    "CHARGING_INTERRUPTED": "charge interrompue (borne, programmation ou limite de courant ?)",
    "READY_FOR_CHARGING": "la voiture est branchée mais ne charge plus",
    "CONSERVING": "maintien de la batterie",
}


def _hm(minutes: float) -> str:
    return f"{int(minutes // 60)} h {int(minutes % 60):02d}"


class Alerts:
    def __init__(self, hub, send: Callable[[str, str], object] = notify.toast) -> None:
        self.hub, self.send = hub, send
        self._dispatch = lambda fn, *a: threading.Thread(target=fn, args=a, daemon=True).start()
        self.reset()

    def reset(self) -> None:
        self.prev_state: str | None = None
        self.last_level: int | None = None   # None = no charge seen running in this process
        self.stop_seen = 0
        self.ac_on: bool | None = None
        self.last_stop_action = -1e9

    # -- settings (persisted in the DB so the UI can change them) --
    @property
    def enabled(self) -> bool:
        v = self.hub.store.get_meta("notify_enabled")
        return self.hub.settings.notify if v is None else v == "1"

    @property
    def step(self) -> int:
        try:
            return max(5, min(50, int(self.hub.store.get_meta("notify_step") or self.hub.settings.notify_step)))
        except ValueError:
            return 10

    def configure(self, enabled: bool | None = None, step: int | None = None) -> None:
        if enabled is not None:
            self.hub.store.set_meta("notify_enabled", "1" if enabled else "0")
        if step is not None:
            self.hub.store.set_meta("notify_step", str(step))

    def view(self) -> dict:
        return {"enabled": self.enabled, "step": self.step, "supported": sys.platform == "win32"}

    # -- sending --
    def _fire(self, title: str, body: str, force: bool = False) -> None:
        if not (force or self.enabled):
            return
        self.hub.add_event("notify", f"🔔 {title} — {body}")
        self._dispatch(self.send, title, body)

    def test(self) -> None:
        self._fire("🔔 Notifications actives", "Tu seras prévenu des paliers de charge, des arrêts et du préchauffage.", force=True)

    def note_action(self, name: str) -> None:
        if name == "climate_stop":
            self.last_stop_action = time.monotonic()

    # -- charge --
    def on_sample(self, s: dict) -> None:
        state, soc, target = s["state"], s["soc"], s["target"]
        charging = state == "CHARGING"
        was = self.prev_state == "CHARGING"
        self.prev_state = state
        step = self.step
        if charging and soc is not None:
            self.stop_seen = 0
            level = int(soc // step)
            if not was or self.last_level is None:
                self.last_level = level      # baseline: do not announce the level we started at
            elif level > self.last_level:
                self.last_level = level
                if target and soc >= target - 1:
                    return                   # the "charge terminée" notice will follow: don't double up
                bits =[f"{s['power']:.1f} kW" if s.get("power") is not None else None,
                        f"encore {_hm(s['remaining_min'])}" if s.get("remaining_min") else None,
                        f"objectif {target} %" if target else None]
                self._fire(f"🔋 {level * step} % atteints", " · ".join(b for b in bits if b))
            return
        if self.last_level is None:
            return                           # no charge was running: nothing to report
        self.stop_seen += 1
        if self.stop_seen < 2:
            return                           # the API sometimes flaps for one poll: wait for confirmation
        reached = bool(target) and soc is not None and soc >= target - 1
        if reached:
            self._fire("🎉 Charge terminée", f"Batterie à {soc:.0f} % · {s.get('energy_kwh') or 0:.1f} kWh ajoutés")
        else:
            reason = STOP_REASONS.get(state, state.replace("_", " ").lower())
            goal = f" sur {target} %" if target else ""
            self._fire("⚠️ La charge s'est arrêtée", f"{'—' if soc is None else f'{soc:.0f}'} %{goal} — {reason}")
        self.last_level, self.stop_seen = None, 0

    # -- climate --
    def on_climate(self, ac: dict | None) -> None:
        state = str((ac or {}).get("state", "OFF")).upper()
        on = state not in ("OFF", "NONE", "")
        prev, self.ac_on = self.ac_on, on
        if prev is None or prev == on:
            return
        if on:
            t = ((ac or {}).get("target_temperature") or {}).get("temperature_value")
            eta = (ac or {}).get("estimated_date_time_to_reach_target_temperature")
            bits = [f"cible {t:.1f} °C" if t is not None else None]
            if eta:
                try:
                    bits.append(f"prêt vers {datetime.fromisoformat(eta).astimezone().strftime('%H:%M')}")
                except ValueError:
                    pass
            self._fire("❄️ Climatisation lancée" if state == "COOLING" else "🔥 Préchauffage lancé", " · ".join(b for b in bits if b) or "la voiture a bien reçu l'ordre")
        elif time.monotonic() - self.last_stop_action > 120:   # not caused by the user's own "stop"
            self._fire("✅ Préchauffage terminé", "La climatisation s'est arrêtée.")
