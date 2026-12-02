"""Data sources: SkodaSource (MySkoda API + MQTT) and DemoSource (simulation, no credentials needed).
Volkswagen-group brands live in vag.py; make_source() picks the right one."""

import asyncio
import json
import logging
import random
import re
import time
from contextlib import suppress
from dataclasses import asdict, is_dataclass
from typing import Any

import aiohttp

from .actions import SPECS
from .hub import Hub

log = logging.getLogger("enyaq.source")

# snapshot name -> MySkoda client method (called as method(vin))
MID_ENDPOINTS = {
    "air_conditioning": "get_air_conditioning",
    "status": "get_status",
    "connection_status": "get_connection_status",
    "driving_range": "get_driving_range",
}
SLOW_ENDPOINTS = {
    "positions": "get_positions",
    "parking_position": "get_parking_position",
    "health": "get_health",
    "maintenance": "get_maintenance",
    "maintenance_report": "get_maintenance_report",
    "info": "get_info",
    "vehicle_renders": "get_vehicle_renders",
    "vehicle_equipment": "get_vehicle_equipment",
    "software_update_status": "get_software_update_status",
    "departure_timers": "get_departure_timers",
    "auxiliary_heating": "get_auxiliary_heating",
    "charging_profiles": "get_charging_profiles",
    "trip_statistics": "get_trip_statistics",
    "single_trips": "get_single_trip_statistics",
    "charging_history": "get_charging_history",
    "driving_score": "get_driving_score",
}
# Škoda sometimes returns shapes the library's strict models reject (e.g. future days with only a date):
# for those we fall back to the raw JSON so the data still reaches the dashboard.
RAW_FALLBACK = {"trip_statistics": "/v1/trip-statistics/{vin}?offsetType=WEEK&offset=0&timezone=Europe%2FBerlin"}
DESERIALIZE_ERRORS = ("InvalidFieldValue", "MissingField", "UnserializableField", "SuitableVariantNotFoundError")


# status.renders is a dict of per-door image URLs (noise); info.renders is a list of car photos (kept)


def snake_keys(o: Any) -> Any:
    """camelCase (raw API) -> snake_case, so raw fallbacks look like the typed models."""
    if isinstance(o, dict):
        return {re.sub(r"(?<!^)(?=[A-Z])", "_", k).lower(): snake_keys(v) for k, v in o.items()}
    if isinstance(o, list):
        return [snake_keys(v) for v in o]
    return o


def to_plain(obj: Any) -> Any:
    if hasattr(obj, "to_json"):
        return _strip(json.loads(obj.to_json()))
    if is_dataclass(obj):
        return _strip(json.loads(json.dumps(asdict(obj), default=str)))
    return _strip(json.loads(json.dumps(obj, default=str)))


def _strip(o: Any) -> Any:
    if isinstance(o, dict):
        return {k: _strip(v) for k, v in o.items() if not (k == "renders" and isinstance(v, dict))}
    if isinstance(o, list):
        return [_strip(v) for v in o]
    return o


def charging_sample(c: Any) -> dict:
    st = c.status
    return {
        "soc": st.battery.state_of_charge_in_percent if st else None,
        "range_km": (st.battery.remaining_cruising_range_in_meters or 0) / 1000 if st else None,
        "power": st.charge_power_in_kw if st else None,
        "state": str(st.state) if st and st.state else "UNKNOWN",
        "ctype": str(st.charge_type) if st and st.charge_type else None,
        "remaining_min": st.remaining_time_to_fully_charged_in_minutes if st else None,
        "rate_kmh": st.charging_rate_in_kilometers_per_hour if st else None,
        "target": c.settings.target_state_of_charge_in_percent,
    }


def climate_active(snap: dict | None) -> bool:
    state = str(((snap or {}).get("data") or {}).get("state", "OFF")).upper()
    return state not in ("OFF", "NONE", "")


class SkodaSource:
    def __init__(self, hub: Hub) -> None:
        self.hub = hub
        self.api = None
        self.vin = ""
        self.poke = asyncio.Event()
        self.poke_slow = False
        self._tasks: set[asyncio.Task] = set()

    async def _burst(self) -> None:
        """The car takes a few seconds to apply a command: re-read its state shortly after."""
        for delay in (5, 7, 10, 20):
            await asyncio.sleep(delay)
            self.poke.set()

    async def run(self) -> None:
        backoff = 10
        while True:
            try:
                await self._session()
            except asyncio.CancelledError:
                raise
            except Exception as e:  # noqa: BLE001
                self.hub.connected = False
                self.api = None
                self.hub.add_event("error", f"{type(e).__name__}: {e}"[:200])
                log.exception("source failed, retry in %ss", backoff)
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, 300)

    async def _session(self) -> None:
        from myskoda import MySkoda

        cfg, hub = self.hub.settings, self.hub
        async with aiohttp.ClientSession() as http:
            api = MySkoda(http, mqtt_enabled=False)
            await api.connect(cfg.email, cfg.password)
            self.api = api
            vins = await api.list_vehicle_vins()
            if not vins:
                raise RuntimeError("aucun véhicule dans le compte MySkoda")
            self.vin = cfg.vin or vins[0]
            info = await api.get_info(self.vin)
            hub.vin = self.vin
            hub.model = info.specification.title or info.specification.model
            hub.capabilities = sorted(SPECS)
            hub.connected = True
            hub.add_event("system", f"Connecté à MySkoda ({hub.model})")

            async def on_event(ev: Any) -> None:
                hub.add_event("mqtt", f"{type(ev).__name__}: {getattr(ev, 'data', '') or ''}"[:200])
                self.poke.set()

            mqtt_task = asyncio.create_task(self._mqtt_task(api, on_event))   # live events are a bonus: polling never waits for them
            try:
                await self._poll_loop(api)
            finally:
                mqtt_task.cancel()

    async def _mqtt_task(self, api: Any, on_event: Any) -> None:
        """Connect the live event stream in the background, retrying until it works."""
        warned = False
        while True:
            try:
                await api.enable_mqtt()        # the library enforces its own (long) connect timeout
                api.subscribe_events(on_event)
                self.hub.add_event("system", "Événements en direct connectés ✅")
                return
            except asyncio.CancelledError:
                raise
            except Exception as e:  # noqa: BLE001
                log.warning("MQTT indisponible: %s", type(e).__name__)
                if not warned:
                    warned = True
                    self.hub.add_event("system", f"Événements en direct indisponibles ({type(e).__name__}) : mise à jour par sondage, nouvel essai toutes les 2 min")
                await asyncio.sleep(120)

    async def _group(self, api: Any, endpoints: dict[str, str]) -> None:
        for name, method in endpoints.items():
            try:
                self.hub.set_snapshot(name, to_plain(await getattr(api, method)(self.vin)))
            except Exception as e:  # noqa: BLE001  (capabilities differ per car)
                if name in RAW_FALLBACK and type(e).__name__ in DESERIALIZE_ERRORS:
                    try:
                        raw = await api.rest_api._make_get_request(RAW_FALLBACK[name].format(vin=self.vin))
                        self.hub.set_snapshot(name, snake_keys(json.loads(raw)))
                        continue
                    except Exception as e2:  # noqa: BLE001
                        e = e2
                self.hub.set_snapshot(name, None, error=f"{type(e).__name__}: {e}"[:160])
            await asyncio.sleep(0.3)  # be gentle with the API
        if "positions" in endpoints:
            self._record_position()

    def _record_position(self) -> None:
        pos = (self.hub.snaps.get("positions", {}).get("data") or {}).get("positions") or []
        park = (self.hub.snaps.get("parking_position", {}).get("data") or {}).get("parking_position")
        try:
            if park:
                c = park["gps_coordinates"]
                self.hub.store.add_location(c["latitude"], c["longitude"], park.get("formatted_address"))
            elif pos:
                c = pos[0]["gps_coordinates"]
                self.hub.store.add_location(c["latitude"], c["longitude"], None)
        except (KeyError, TypeError):
            pass

    async def _poll_loop(self, api: Any) -> None:
        cfg, hub = self.hub.settings, self.hub
        due = {"charging": 0.0, "mid": 0.0, "slow": 0.0}
        last_run = 0.0
        while True:
            now = time.monotonic()
            if due["charging"] <= now:
                c = await api.get_charging(self.vin)
                hub.set_snapshot("charging", to_plain(c))
                hub.ingest(charging_sample(c))
                due["charging"] = now + (cfg.poll_charging_s if hub.session["active"] else cfg.poll_idle_s)
            if due["mid"] <= now:
                await self._group(api, MID_ENDPOINTS)
                busy = hub.session["active"] or climate_active(hub.snaps.get("air_conditioning"))
                due["mid"] = time.monotonic() + (cfg.poll_climate_s if busy else 300)
            if due["slow"] <= now:
                await self._group(api, SLOW_ENDPOINTS)
                due["slow"] = time.monotonic() + cfg.poll_slow_s
            wait = max(1.0, min(due.values()) - time.monotonic())
            with suppress(asyncio.TimeoutError):
                await asyncio.wait_for(self.poke.wait(), wait)
            if self.poke.is_set():
                self.poke.clear()
                if time.monotonic() - last_run > 5:  # coalesce bursts of MQTT events
                    due["charging"] = due["mid"] = 0.0
                    if self.poke_slow:
                        due["slow"], self.poke_slow = 0.0, False
                last_run = time.monotonic()

    async def execute(self, name: str, p: dict) -> str:
        from myskoda.models.air_conditioning import (
            AirConditioningAtUnlock, AirConditioningWithoutExternalPower, SeatHeating, WindowHeating)

        a, v = self.api, self.vin
        if a is None:
            raise RuntimeError("non connecté à MySkoda")
        if name == "preheat":
            await a.set_seats_heating(v, SeatHeating(front_left=p["seat_left"], front_right=p["seat_right"]))
            await a.set_windows_heating(v, WindowHeating(window_heating_enabled=p["windows"]))
            await a.start_air_conditioning(v, p["temp"])
        elif name == "climate_start":
            await a.start_air_conditioning(v, p["temp"])
        elif name == "climate_stop":
            await a.stop_air_conditioning(v)
        elif name == "set_temperature":
            await a.set_target_temperature(v, p["temp"])
        elif name == "set_seats":
            await a.set_seats_heating(v, SeatHeating(front_left=p["seat_left"], front_right=p["seat_right"]))
        elif name == "window_heating_start":
            await a.start_window_heating(v)
        elif name == "window_heating_stop":
            await a.stop_window_heating(v)
        elif name == "ac_without_external_power":
            await a.set_ac_without_external_power(
                v, AirConditioningWithoutExternalPower(air_conditioning_without_external_power_enabled=p["enabled"]))
        elif name == "ac_at_unlock":
            await a.set_ac_at_unlock(v, AirConditioningAtUnlock(air_conditioning_at_unlock_enabled=p["enabled"]))
        elif name == "charging_start":
            await a.start_charging(v)
        elif name == "charging_stop":
            await a.stop_charging(v)
        elif name == "set_charge_limit":
            await a.set_charge_limit(v, p["limit"])
        elif name == "set_reduced_current":
            await a.set_reduced_current_limit(v, p["reduced"])
        elif name == "set_care_mode":
            await a.set_battery_care_mode(v, p["enabled"])
        elif name == "set_auto_unlock_plug":
            await a.set_auto_unlock_plug(v, p["enabled"])
        elif name == "wakeup":
            await a.wakeup(v)
        else:  # validate() already whitelists; keep this as a hard stop
            raise RuntimeError(f"action non implémentée : {name}")
        self.poke_slow = False
        self.poke.set()
        task = asyncio.create_task(self._burst())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return "ok"


class DemoSource:
    """Simulated car: DC charge with taper, climate that reacts to commands, fake position and data."""

    def __init__(self, hub: Hub) -> None:
        self.hub = hub
        self.soc = 18.0
        self.ac = {"on": False, "temp": 21.0, "seat_left": False, "seat_right": False, "windows": False}
        self.settings = {"target": 80, "reduced": False, "care": True, "unlock_plug": True,
                         "charging_paused": False, "limit": 80}
        self.tick = 0

    def _snaps(self) -> dict[str, dict]:
        ac = self.ac
        cap = self.hub.settings.battery_kwh
        return {
            "charging": {"errors": [], "is_vehicle_in_saved_location": True,
                         "settings": {"available_charge_modes": ["MANUAL", "TIMER"], "max_charge_current_ac":
                                      "REDUCED" if self.settings["reduced"] else "MAXIMUM",
                                      "auto_unlock_plug_when_charged": "PERMANENT" if self.settings["unlock_plug"] else "OFF",
                                      "charging_care_mode": "ACTIVE" if self.settings["care"] else "INACTIVE",
                                      "preferred_charge_mode": "MANUAL",
                                      "target_state_of_charge_in_percent": self.settings["limit"]},
                         "status": {"state": "CHARGING", "battery": {"state_of_charge_in_percent": round(self.soc)}}},
            "air_conditioning": {
                "state": "COOLING" if ac["on"] else "OFF", "target_temperature": {"temperature_value": ac["temp"], "unit_in_car": "CELSIUS"},
                "outside_temperature": {"temperature_value": 6.5, "unit_in_car": "CELSIUS"},
                "seat_heating_activated": {"front_left": ac["seat_left"], "front_right": ac["seat_right"]},
                "window_heating_state": {"front": "ON" if ac["windows"] and ac["on"] else "OFF", "rear": "ON" if ac["windows"] and ac["on"] else "OFF"},
                "window_heating_enabled": ac["windows"], "air_conditioning_at_unlock": False,
                "air_conditioning_without_external_power": True, "charger_connection_state": "CONNECTED",
                "charger_lock_state": "LOCKED", "heater_source": "ELECTRIC", "timers": [], "errors": []},
            "status": {"overall": {"doors": "CLOSED", "doors_locked": "YES", "lights": "OFF", "locked": "YES", "windows": "CLOSED"},
                       "detail": {"bonnet": "CLOSED", "sunroof": "CLOSED", "trunk": "CLOSED"}},
            "connection_status": {"unreachable": False, "in_motion": False, "battery_protection_limit_on": False, "ignition_on": False},
            "driving_range": {"car_type": "ELECTRIC", "total_range_in_km": round(self.soc * 5.3),
                              "primary_engine_range": {"engine_type": "ELECTRIC", "current_soc_in_percent": round(self.soc),
                                                       "remaining_range_in_km": round(self.soc * 5.3)}},
            "positions": {"positions": [{"type": "VEHICLE", "gps_coordinates": {"latitude": 50.8503, "longitude": 4.3517},
                                         "address": {"street": "Rue Neuve", "house_number": "12", "zip_code": "1000", "city": "Bruxelles", "country": "Belgique", "country_code": "BE"}}]},
            "parking_position": {"parking_position": {"gps_coordinates": {"latitude": 50.8503, "longitude": 4.3517},
                                                      "formatted_address": "Rue Neuve 12, 1000 Bruxelles"}},
            "health": {"mileage_in_km": 18432, "warning_lights": [], "captured_at": "2026-11-16T08:00:00Z"},
            "maintenance_report": {"inspection_due_in_days": 214, "inspection_due_in_km": 11500, "oil_service_due": None},
            "info": {"specification": {"model": "Enyaq", "title": "Enyaq 85 (démo)", "trim_level": "85 Loft", "exterior_colour": "Bleu Race", "model_year": 2025,
                                     "manufacturing_date": "2024-09-04", "body": "SUV", "battery": {"capacity": cap}, "engine": {"power": 210},
                                     "max_charging_power": 135, "exterior_dimensions": {"length": 4649, "width": 1879, "height": 1616}},
                     "vin": "DEMO0000000000000", "license_plate": "1-ABC-123", "name": "Ma démo", "software_version": "5.2",
                     "capabilities": {"capabilities": [{"id": "CHARGING"}, {"id": "AIR_CONDITIONING"}, {"id": "PARKING_POSITION"}]}},
            "software_update_status": {"status": "UPDATE_AVAILABLE", "current_software_version": "5.2.0", "release_notes_url": "https://example.com/notes"},
            "departure_timers": {"timers": []},
            "trip_statistics": {"overall_average_electric_consumption": 17.2, "overall_average_speed_in_kmph": 48, "overall_travel_time_in_min": 412, "overall_mileage_in_km": 312,
                                "detailed_statistics": [{"date": "2026-11-14", "mileage_in_km": 120, "travel_time_in_min": 150, "average_electric_consumption": 17.9, "average_speed_in_kmph": 52},
                                                        {"date": "2026-11-15", "mileage_in_km": 47, "travel_time_in_min": 58, "average_electric_consumption": 21.3, "average_speed_in_kmph": 48}]},
            "single_trips": {"daily_trips": []},
            "charging_history": {"periods": []},
            "driving_score": {"max_score": 100, "daily_score": {"main": 92}, "weekly_score": {"main": 86, "braking": 95, "in_flow": 73, "acceleration": 92, "energy_level": 100, "favorable_conditions": 84, "excessive_trip": 100, "average_consumption": 53},
                              "monthly_score": {"main": 85}, "quarterly_score": {"main": 87}},
            "vehicle_equipment": {"equipment": [{"name": "Pompe à chaleur", "description": "Chauffe l'habitacle en consommant moins d'énergie.", "video_url": "", "video_thumbnail_url": ""},
                                         {"name": "Sièges chauffants", "description": "Chauffage des sièges avant.", "video_url": "", "video_thumbnail_url": ""}]},
        }

    async def run(self) -> None:
        hub = self.hub
        hub.store.set_meta("has_demo_data", "1")  # so a later real login can wipe it
        hub.connected, hub.vin, hub.model = True, "DEMO0000000000000", "Enyaq 85 (démo)"
        hub.capabilities = sorted(SPECS)
        hub.add_event("system", "Mode démo : données simulées")
        cap = hub.settings.battery_kwh
        while True:
            self.tick += 1
            limit = self.settings["limit"]
            charging = self.soc < limit and not self.settings["charging_paused"]
            p = 0.0
            if charging:
                p = max(8.0, min(135 * (1 - max(0, self.soc - 45) / 55) ** 1.6 + random.uniform(-1.5, 1.5), 135.0))
                self.soc += p * (1 / 3600) / cap * 100
            rem = max(0, int((limit - self.soc) / max(p, 5) * cap / 100 * 60)) if charging else 0
            hub.ingest({"soc": round(self.soc, 1), "range_km": self.soc * 5.3, "power": round(p, 1),
                        "state": "CHARGING" if charging else "READY_FOR_CHARGING", "ctype": "DC",
                        "remaining_min": rem, "rate_kmh": p * 5.5, "target": limit})
            if self.tick % 5 == 1:
                for name, body in self._snaps().items():
                    hub.set_snapshot(name, body)
            if self.tick % 60 == 0:
                hub.add_event("mqtt", "ServiceEventChangeSoc (simulé)")
            await asyncio.sleep(1)

    async def execute(self, name: str, p: dict) -> str:
        await asyncio.sleep(0.8)  # fake MQTT round trip
        a, s = self.ac, self.settings
        if name == "preheat":
            a.update(on=True, temp=p["temp"], seat_left=p["seat_left"], seat_right=p["seat_right"], windows=p["windows"])
        elif name == "climate_start":
            a.update(on=True, temp=p["temp"])
        elif name == "climate_stop":
            a["on"] = False
        elif name == "set_temperature":
            a["temp"] = p["temp"]
        elif name == "set_seats":
            a.update(seat_left=p["seat_left"], seat_right=p["seat_right"])
        elif name == "window_heating_start":
            a["windows"] = True
        elif name == "window_heating_stop":
            a["windows"] = False
        elif name == "charging_start":
            s["charging_paused"] = False
        elif name == "charging_stop":
            s["charging_paused"] = True
        elif name == "set_charge_limit":
            s["limit"] = p["limit"]
        elif name == "set_reduced_current":
            s["reduced"] = p["reduced"]
        elif name == "set_care_mode":
            s["care"] = p["enabled"]
        elif name == "set_auto_unlock_plug":
            s["unlock_plug"] = p["enabled"]
        for n, body in self._snaps().items():
            if n in ("air_conditioning", "charging"):
                self.hub.set_snapshot(n, body)
        return "ok (simulé)"


def make_source(hub: Hub):
    """The data source for the configured brand (None until an account is saved)."""
    cfg = hub.settings
    if cfg.demo:
        return DemoSource(hub)
    if not cfg.has_credentials:
        return None
    if cfg.brand == "skoda":
        return SkodaSource(hub)
    from .vag import VagSource

    return VagSource(hub)
