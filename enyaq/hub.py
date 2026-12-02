"""Shared in-memory state: latest sample, endpoint snapshots, event log, charging-session tracking."""

import asyncio
import logging
import time

from .alerts import Alerts
from . import brands
from .config import Settings, mask_email
from .store import Store

log = logging.getLogger("enyaq.hub")


class Hub:
    def __init__(self, settings: Settings, store: Store) -> None:
        self.settings = settings
        self.store = store
        self.connected = False
        self.model: str | None = None
        self.vin: str | None = None
        self.capabilities: list[str] = []   # dashboard actions this car offers (set by the data source)
        self.last: dict | None = None
        self.events: list[dict] = []
        self.snaps: dict[str, dict] = store.load_snapshots()
        self.subscribers: set[asyncio.Queue] = set()
        self.session = {"id": store.last_session_id(), "energy": 0.0, "last_ts": None,
                        "last_power": 0.0, "active": False}
        self.alerts = Alerts(self)

    def reset(self) -> None:
        """Forget live state after an account change; clients resync on the 'reset' message."""
        self.connected, self.model, self.vin, self.last, self.snaps = False, None, None, None, {}
        self.capabilities = []
        self.session = {"id": self.store.last_session_id(), "energy": 0.0, "last_ts": None,
                        "last_power": 0.0, "active": False}
        self.alerts.reset()
        self.push({"reset": True})

    def push(self, msg: dict) -> None:
        for q in list(self.subscribers):
            try:
                q.put_nowait(msg)
            except asyncio.QueueFull:  # slow client: it will resync on reconnect
                self.subscribers.discard(q)

    def add_event(self, kind: str, text: str) -> None:
        ev = {"ts": time.time(), "kind": kind, "text": text}
        self.events = ([ev] + self.events)[:120]
        self.push({"event": ev})

    def set_snapshot(self, name: str, data: dict | None, error: str | None = None) -> None:
        ts = time.time()
        if error is not None:
            prev = self.snaps.get(name, {})
            self.snaps[name] = {**prev, "error": error, "error_ts": ts}
        else:
            self.snaps[name] = {"ts": ts, "data": data}
            self.store.save_snapshot(name, ts, data or {})
            if name == "air_conditioning":
                self.alerts.on_climate(data)
        self.push({"snap": name})

    def ingest(self, s: dict) -> None:
        """Record a charge sample and integrate energy per charging session (trapezoid rule)."""
        now = time.time()
        sess = self.session
        charging = s["state"] == "CHARGING"
        if charging and not sess["active"]:
            sess.update(id=sess["id"] + 1, energy=0.0, last_ts=None, active=True)
            self.add_event("session", f"Début de session #{sess['id']}")
        elif not charging and sess["active"]:
            sess["active"] = False
            self.add_event("session", f"Fin de session #{sess['id']} : {sess['energy']:.2f} kWh")
        if charging:
            if sess["last_ts"] is not None:
                sess["energy"] += (sess["last_power"] + (s["power"] or 0)) / 2 * (now - sess["last_ts"]) / 3600
            sess["last_ts"], sess["last_power"] = now, s["power"] or 0
        s.update(ts=now, session=sess["id"], session_active=sess["active"], energy_kwh=sess["energy"])
        self.store.add_sample(s)
        self.last = s
        self.alerts.on_sample(s)
        self.push({"sample": s})

    def view(self) -> dict:
        cfg = self.settings
        brand = brands.get(cfg.brand)
        return {
            "brand": brand.id, "brand_label": brand.label, "brand_app": brand.app, "tested": brand.tested,
            "brands": [{"id": b.id, "label": b.label, "app": b.app, "tested": b.tested} for b in brands.BRANDS.values()],
            "capabilities": self.capabilities,
            "connected": self.connected, "demo": cfg.demo, "model": self.model, "vin": self.vin,
            "last": self.last, "events": self.events,
            "battery_kwh": cfg.battery_kwh, "price": cfg.price_kwh, "grid_v": cfg.grid_v,
            "carto_key": cfg.carto_key, "notify": self.alerts.view(),
            "login_required": not cfg.has_credentials and not cfg.demo,
            "account": mask_email(cfg.email) if cfg.has_credentials and not cfg.demo else "",
            "snap_ts": {n: v.get("ts") for n, v in self.snaps.items()},
            "snap_err": {n: v["error"] for n, v in self.snaps.items() if "error" in v},
        }
