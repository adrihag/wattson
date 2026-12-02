"""Volkswagen group (VW, Cupra/Seat, Audi) through the CarConnectivity library.

The library is synchronous (requests + threads): every call goes through one dedicated worker thread, because its
object model is not thread-safe. Its generic vehicle model is translated into the same snapshots the MySkoda source
produces, so the dashboard needs no brand-specific code; `capabilities()` tells it which controls exist.
"""

import asyncio
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import suppress
from datetime import datetime, timezone
from typing import Any

from . import brands, config
from .hub import Hub

log = logging.getLogger("enyaq.vag")

MIN_INTERVAL = 180      # the connectors refuse anything faster: the VW backends rate-limit aggressively
IDLE_INTERVAL = 300
CHARGE_STATE = {"CHARGING": "CHARGING", "READY_FOR_CHARGING": "READY_FOR_CHARGING", "CONSERVATION": "CONSERVING",
                "ERROR": "ERROR", "DISCHARGING": "CHARGING"}


# ---------- reading the library's model (attributes may be missing, disabled, or in other units) ----------

def attr(obj: Any, path: str) -> Any:
    """Dotted lookup that never raises: returns None when any link is missing."""
    for part in path.split("."):
        obj = getattr(obj, part, None)
        if obj is None:
            return None
    return obj


def value(a: Any) -> Any:
    return getattr(a, "value", None) if a is not None else None


def name(a: Any) -> str | None:
    """Enum attribute -> 'CHARGING' style name (matches MySkoda's wording)."""
    v = value(a)
    return None if v is None else str(getattr(v, "name", v)).upper()


def km(a: Any) -> float | None:
    v = value(a)
    if v is None:
        return None
    unit = str(getattr(getattr(a, "unit", None), "name", "KM")).upper()
    return v * 1.609344 if unit == "MI" else v / 1000 if unit == "M" else float(v)


def kw(a: Any) -> float | None:
    v = value(a)
    return None if v is None else v / 1000 if str(getattr(getattr(a, "unit", None), "name", "KW")).upper() == "W" else float(v)


def celsius(a: Any) -> float | None:
    v = value(a)
    if v is None:
        return None
    unit = str(getattr(getattr(a, "unit", None), "name", "C")).upper()
    return (v - 32) * 5 / 9 if unit == "F" else v - 273.15 if unit == "K" else float(v)


def iso(a: Any) -> str | None:
    v = value(a)
    return v.isoformat() if isinstance(v, datetime) else None


def has_command(obj: Any, cmd: str) -> bool:
    cmds = getattr(obj, "commands", None)
    try:
        return bool(cmds is not None and cmds.contains_command(cmd))
    except Exception:  # noqa: BLE001
        return False


def settable(a: Any) -> bool:
    return a is not None and bool(getattr(a, "_is_changeable", False))


def pick_drive(v: Any) -> Any:
    with suppress(Exception):
        d = v.get_electric_drive()
        if d is not None:
            return d
    return None


# ---------- vehicle -> dashboard ----------

def capabilities(v: Any) -> set[str]:
    """Which dashboard actions this car/connector really offers (derived from the commands it exposes)."""
    caps: set[str] = set()
    if has_command(v.charging, "start-stop"):
        caps |= {"charging_start", "charging_stop"}
    if settable(attr(v, "charging.settings.target_level")):
        caps.add("set_charge_limit")
    if settable(attr(v, "charging.settings.auto_unlock")):
        caps.add("set_auto_unlock_plug")
    if has_command(v.climatization, "start-stop"):
        caps |= {"climate_start", "climate_stop", "preheat"}
    if settable(attr(v, "climatization.settings.target_temperature")):
        caps.add("set_temperature")
    if settable(attr(v, "climatization.settings.seat_heating")):
        caps.add("set_seats")
    if has_command(v.window_heatings, "start-stop"):
        caps |= {"window_heating_start", "window_heating_stop"}
    if settable(attr(v, "climatization.settings.climatization_at_unlock")):
        caps.add("ac_at_unlock")
    if settable(attr(v, "climatization.settings.climatization_without_external_power")):
        caps.add("ac_without_external_power")
    if has_command(v, "wake-sleep"):
        caps.add("wakeup")
    return caps


def sample_of(v: Any) -> dict | None:
    drive = pick_drive(v)
    soc = value(attr(drive, "level"))
    if soc is None:
        return None
    ch = v.charging
    state = name(attr(ch, "state")) or "UNKNOWN"
    if state in ("OFF", "UNKNOWN", "UNSUPPORTED"):
        plugged = name(attr(ch, "connector.connection_state")) == "CONNECTED"
        state = "READY_FOR_CHARGING" if plugged else "CONNECT_CABLE"
    else:
        state = CHARGE_STATE.get(state, state)
    remaining = None
    eta = value(attr(ch, "estimated_date_reached"))
    if state == "CHARGING" and isinstance(eta, datetime):
        remaining = max(0, int((eta - datetime.now(eta.tzinfo or timezone.utc)).total_seconds() // 60))
    rate = value(attr(ch, "rate"))
    if rate is not None and str(getattr(getattr(attr(ch, "rate"), "unit", None), "name", "KMH")).upper() == "MPH":
        rate *= 1.609344
    return {"soc": float(soc), "range_km": km(attr(drive, "range")), "power": kw(attr(ch, "power")), "state": state,
            "ctype": (name(attr(ch, "type")) if name(attr(ch, "type")) in ("AC", "DC") else None),
            "remaining_min": remaining, "rate_kmh": rate, "target": value(attr(ch, "settings.target_level"))}


def snapshots_of(v: Any, sample: dict | None) -> dict[str, dict]:
    """Same shapes as the MySkoda snapshots the dashboard already renders."""
    out: dict[str, dict] = {}
    ch, cl = v.charging, v.climatization
    plug = name(attr(ch, "connector.connection_state"))
    lock = name(attr(ch, "connector.lock_state"))
    if sample:
        out["charging"] = {"settings": {"target_state_of_charge_in_percent": sample["target"],
                                        "auto_unlock_plug_when_charged": "ON" if value(attr(ch, "settings.auto_unlock")) else "OFF"},
                           "status": {"state": sample["state"], "battery": {"state_of_charge_in_percent": sample["soc"]}}}
        if sample["range_km"] is not None:
            out["driving_range"] = {"car_type": "ELECTRIC", "total_range_in_km": round(sample["range_km"]),
                                    "primary_engine_range": {"engine_type": "ELECTRIC", "current_soc_in_percent": round(sample["soc"]),
                                                             "remaining_range_in_km": round(sample["range_km"])}}
    state = name(attr(cl, "state"))
    if state is not None or settable(attr(cl, "settings.target_temperature")) or has_command(cl, "start-stop"):
        seat = bool(value(attr(cl, "settings.seat_heating")))
        win = name(attr(v, "window_heatings.heating_state"))
        win = "ON" if win == "ON" else "OFF"
        out["air_conditioning"] = {
            "state": state if state in ("HEATING", "COOLING", "VENTILATION") else "OFF",
            "target_temperature": {"temperature_value": celsius(attr(cl, "settings.target_temperature")), "unit_in_car": "CELSIUS"},
            "outside_temperature": {"temperature_value": celsius(attr(v, "outside_temperature")), "unit_in_car": "CELSIUS"},
            "seat_heating_activated": {"front_left": seat, "front_right": seat},
            "window_heating_state": {"front": win, "rear": win},
            "window_heating_enabled": bool(value(attr(cl, "settings.window_heating"))),
            "air_conditioning_at_unlock": bool(value(attr(cl, "settings.climatization_at_unlock"))),
            "air_conditioning_without_external_power": bool(value(attr(cl, "settings.climatization_without_external_power"))),
            "charger_connection_state": plug, "charger_lock_state": lock,
            "heater_source": name(attr(cl, "settings.heater_source")),
            "estimated_date_time_to_reach_target_temperature": iso(attr(cl, "estimated_date_reached")),
            "timers": [], "errors": []}
    lat, lon = value(attr(v, "position.latitude")), value(attr(v, "position.longitude"))
    if lat is not None and lon is not None:
        addr = value(attr(v, "position.location.display_name")) or value(attr(v, "position.location.address"))
        out["parking_position"] = {"parking_position": {"gps_coordinates": {"latitude": lat, "longitude": lon},
                                                        "formatted_address": addr}}
        out["positions"] = {"positions": [{"type": "VEHICLE", "gps_coordinates": {"latitude": lat, "longitude": lon}}]}
    doors, wins = name(attr(v, "doors.open_state")), name(attr(v, "windows.open_state"))
    locked = name(attr(v, "doors.lock_state"))
    status: dict = {"overall": {}, "detail": {}}
    if doors:
        status["overall"]["doors"] = "OPEN" if doors == "AJAR" else doors
    if wins:
        status["overall"]["windows"] = wins
    if locked:
        status["overall"]["locked"] = "YES" if locked == "LOCKED" else "NO"
    for key, path in (("trunk", "doors.doors.trunk"), ("bonnet", "doors.doors.bonnet")):
        d = name(attr(v, path + ".open_state"))
        if d:
            status["detail"][key] = d
    lights = name(attr(v, "lights.light_state"))
    if lights:
        status["overall"]["lights"] = "ON" if lights == "ON" else "OFF"
    if status["overall"] or status["detail"]:
        out["status"] = status
    conn = name(attr(v, "connection_state"))
    vstate = name(attr(v, "state"))
    if conn or vstate:
        out["connection_status"] = {"unreachable": conn in ("OFFLINE", "ERROR"), "in_motion": vstate == "DRIVING",
                                    "ignition_on": vstate == "IGNITION_ON"}
    odo = km(attr(v, "odometer"))
    if odo is not None:
        out["health"] = {"mileage_in_km": round(odo), "warning_lights": []}
    days = value(attr(v, "maintenance.inspection_due_at"))
    dist = km(attr(v, "maintenance.inspection_due_after"))
    if days is not None or dist is not None:
        left = max(0, (days - datetime.now(days.tzinfo)).days) if isinstance(days, datetime) else None
        out["maintenance_report"] = {"inspection_due_in_days": left, "inspection_due_in_km": None if dist is None else round(dist)}
    batt = value(attr(pick_drive(v), "battery.total_capacity"))
    out["info"] = {"specification": {"model": value(attr(v, "model")), "title": value(attr(v, "name")) or value(attr(v, "model")),
                                     "model_year": value(attr(v, "model_year")),
                                     "battery": {"capacity": batt} if batt else {}},
                   "vin": value(attr(v, "vin")), "license_plate": value(attr(v, "license_plate")), "name": value(attr(v, "name")),
                   "software_version": value(attr(v, "software.version"))}
    out["carconnectivity"] = raw_dump(v)
    return out


def raw_dump(v: Any) -> dict:
    """Everything the library knows about the car, minus images, for the 'all data' tab."""
    try:
        d = json.loads(v.as_json())
    except Exception:  # noqa: BLE001
        return {}
    d.pop("images", None)
    return d


# ---------- actions ----------

def apply_action(v: Any, action: str, p: dict) -> str:
    """Run one dashboard action on the library's vehicle (blocking: call it from the worker thread)."""
    from carconnectivity.command_impl import ClimatizationStartStopCommand as CS
    from carconnectivity.units import Temperature

    if action not in capabilities(v):
        raise RuntimeError("commande non disponible pour ce véhicule")
    cl = v.climatization
    if action in ("preheat", "climate_start"):
        if action == "preheat":
            seats = p["seat_left"] or p["seat_right"]
            if settable(attr(cl, "settings.seat_heating")):
                cl.settings.seat_heating.value = seats
            if "window_heating_start" in capabilities(v):
                v.window_heatings.commands.commands["start-stop"].value = "start" if p["windows"] else "stop"
        cl.commands.commands["start-stop"].value = {"command": CS.Command.START, "target_temperature": p["temp"],
                                                    "target_temperature_unit": Temperature.C}
    elif action == "climate_stop":
        cl.commands.commands["start-stop"].value = "stop"
    elif action == "set_temperature":
        cl.settings.target_temperature.value = p["temp"]
    elif action == "set_seats":
        cl.settings.seat_heating.value = p["seat_left"] or p["seat_right"]
    elif action == "window_heating_start":
        v.window_heatings.commands.commands["start-stop"].value = "start"
    elif action == "window_heating_stop":
        v.window_heatings.commands.commands["start-stop"].value = "stop"
    elif action == "ac_at_unlock":
        cl.settings.climatization_at_unlock.value = p["enabled"]
    elif action == "ac_without_external_power":
        cl.settings.climatization_without_external_power.value = p["enabled"]
    elif action == "charging_start":
        v.charging.commands.commands["start-stop"].value = "start"
    elif action == "charging_stop":
        v.charging.commands.commands["start-stop"].value = "stop"
    elif action == "set_charge_limit":
        v.charging.settings.target_level.value = p["limit"]
    elif action == "set_auto_unlock_plug":
        v.charging.settings.auto_unlock.value = p["enabled"]
    elif action == "wakeup":
        v.commands.commands["wake-sleep"].value = "wake"
    else:
        raise RuntimeError(f"action non implémentée : {action}")
    return "ok"


# ---------- connection ----------

def build(brand_id: str, email: str, password: str):
    """Create the library object; the connector logs in right here (raises AuthenticationError on bad credentials)."""
    from carconnectivity.carconnectivity import CarConnectivity

    brand = brands.get(brand_id)
    conf = {"carConnectivity": {"log_level": "error", "connectors": [
        {"type": brand.connector, "config": {"username": email, "password": password, "interval": MIN_INTERVAL}}]}}
    return CarConnectivity(config=conf, tokenstore_file=str(config.DATA_DIR / f"vag-{brand.id}-tokens.json"))


def connector_of(cc: Any) -> Any:
    return next(iter(cc.connectors.connectors.values()))


def electric_vehicles(cc: Any) -> list[Any]:
    garage = cc.garage
    vehicles = [garage.get_vehicle(vin) for vin in garage.list_vehicle_vins()]
    return [v for v in vehicles if v is not None and pick_drive(v) is not None]


def authenticate(brand_id: str, email: str, password: str) -> list[str]:
    """Blocking: log in and return the VINs of the account's electric vehicles."""
    cc = build(brand_id, email, password)
    try:
        connector_of(cc).fetch_all()
        cc.persist()
        return [str(value(v.vin)) for v in electric_vehicles(cc)]
    finally:
        with suppress(Exception):
            cc.shutdown()


def clear_tokens() -> None:
    for f in config.DATA_DIR.glob("vag-*-tokens.json"):
        with suppress(OSError):
            f.unlink()


class VagSource:
    def __init__(self, hub: Hub) -> None:
        self.hub = hub
        self.brand = brands.get(hub.settings.brand)
        self.cc: Any = None
        self.connector: Any = None
        self.vehicle: Any = None
        self.poke = asyncio.Event()
        self._force = False
        self._pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="vag")   # the library is not thread-safe
        self._tasks: set[asyncio.Task] = set()

    async def _call(self, fn, *args):
        return await asyncio.get_running_loop().run_in_executor(self._pool, fn, *args)

    async def run(self) -> None:
        backoff = 10
        while True:
            try:
                await self._session()
            except asyncio.CancelledError:
                self._shutdown()
                raise
            except Exception as e:  # noqa: BLE001
                from carconnectivity.errors import TooManyRequestsError

                self.hub.connected = False
                self.hub.add_event("error", f"{type(e).__name__}: {e}"[:200])
                log.exception("source failed")
                wait = 900 if isinstance(e, TooManyRequestsError) else backoff
                await asyncio.sleep(wait)
                backoff = min(backoff * 2, 300)

    def _shutdown(self) -> None:
        cc, self.cc = self.cc, None
        if cc is not None:
            with suppress(Exception):
                cc.shutdown()
        self._pool.shutdown(wait=False, cancel_futures=True)

    async def _session(self) -> None:
        cfg, hub = self.hub.settings, self.hub
        self.cc = await self._call(build, self.brand.id, cfg.email, cfg.password)
        self.connector = connector_of(self.cc)
        await self._call(self.connector.fetch_all)
        await self._call(self.cc.persist)
        cars = electric_vehicles(self.cc)
        if not cars:
            raise RuntimeError(f"aucun véhicule électrique dans le compte {self.brand.app}")
        self.vehicle = next((c for c in cars if cfg.vin and str(value(c.vin)) == cfg.vin), cars[0])
        hub.vin = str(value(self.vehicle.vin))
        hub.model = value(self.vehicle.name) or value(self.vehicle.model) or self.brand.label
        hub.connected = True
        hub.add_event("system", f"Connecté à {self.brand.app} ({hub.model}) · mise à jour toutes les 3 à 5 min")
        first = True
        while True:
            if not first:
                await self._call(self._update, self._force)
                self._force = False
            first = False
            await self._publish()
            busy = hub.session["active"] or (hub.snaps.get("air_conditioning", {}).get("data") or {}).get("state", "OFF") != "OFF"
            wait = MIN_INTERVAL if busy else max(IDLE_INTERVAL, cfg.poll_idle_s)
            with suppress(asyncio.TimeoutError):
                await asyncio.wait_for(self.poke.wait(), wait)
            self.poke.clear()

    def _update(self, force: bool) -> None:
        """Worker thread. After a command the connector's own cache (max_age) would hide the change: bypass it once."""
        cfg = self.connector.active_config
        saved = cfg.get("max_age")
        try:
            if force:
                cfg["max_age"] = None
            self.connector.update_vehicles()
            self.cc.persist()
        finally:
            cfg["max_age"] = saved

    async def _publish(self) -> None:
        hub = self.hub

        def read():
            s = sample_of(self.vehicle)
            return s, snapshots_of(self.vehicle, s), capabilities(self.vehicle)

        sample, snaps, caps = await self._call(read)
        hub.capabilities = sorted(caps)
        for n, body in snaps.items():
            hub.set_snapshot(n, body)
        if "parking_position" in snaps:
            c = snaps["parking_position"]["parking_position"]
            hub.store.add_location(c["gps_coordinates"]["latitude"], c["gps_coordinates"]["longitude"], c.get("formatted_address"))
        if sample:
            hub.ingest(sample)

    async def execute(self, action: str, p: dict) -> str:
        if self.vehicle is None:
            raise RuntimeError(f"non connecté à {self.brand.app}")
        detail = await self._call(apply_action, self.vehicle, action, p)
        self._force = True
        task = asyncio.create_task(self._refresh_soon())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return detail

    async def _refresh_soon(self) -> None:
        for delay in (15, 45):
            await asyncio.sleep(delay)
            self._force = True
            self.poke.set()
