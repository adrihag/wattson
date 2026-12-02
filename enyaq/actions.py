"""Whitelisted vehicle commands: validation, throttling, audit. No S-PIN features (lock/unlock) on purpose."""

import time
from typing import Any, Callable


class ActionError(Exception):
    pass


def _temp(p: dict) -> float:
    try:
        t = float(p["temp"])
    except (KeyError, TypeError, ValueError):
        raise ActionError("temperature manquante") from None
    if not 15.5 <= t <= 30:
        raise ActionError("température hors plage (15.5–30 °C)")
    return round(t * 2) / 2


def _bool(p: dict, key: str) -> bool:
    v = p.get(key)
    if not isinstance(v, bool):
        raise ActionError(f"'{key}' doit être un booléen")
    return v


def _limit(p: dict) -> int:
    v = p.get("limit")
    if not isinstance(v, int) or isinstance(v, bool) or not 50 <= v <= 100 or v % 10:
        raise ActionError("limite de charge : 50 à 100 par pas de 10")
    return v


def _none(_: dict) -> dict:
    return {}


# name -> (validator returning clean params, minimum seconds between two calls, human label)
SPECS: dict[str, tuple[Callable[[dict], dict], int, str]] = {
    "preheat": (lambda p: {"temp": _temp(p), "seat_left": _bool(p, "seat_left"),
                           "seat_right": _bool(p, "seat_right"), "windows": _bool(p, "windows")}, 5,
                "Préchauffage / climatisation"),
    "climate_start": (lambda p: {"temp": _temp(p)}, 5, "Démarrer la climatisation"),
    "climate_stop": (_none, 5, "Arrêter la climatisation"),
    "set_temperature": (lambda p: {"temp": _temp(p)}, 3, "Température cible"),
    "set_seats": (lambda p: {"seat_left": _bool(p, "seat_left"), "seat_right": _bool(p, "seat_right")}, 3,
                  "Sièges chauffants (avec clim)"),
    "window_heating_start": (_none, 5, "Dégivrage vitres ON"),
    "window_heating_stop": (_none, 5, "Dégivrage vitres OFF"),
    "ac_without_external_power": (lambda p: {"enabled": _bool(p, "enabled")}, 3, "Clim sans prise"),
    "ac_at_unlock": (lambda p: {"enabled": _bool(p, "enabled")}, 3, "Clim au déverrouillage"),
    "charging_start": (_none, 10, "Démarrer la charge"),
    "charging_stop": (_none, 10, "Arrêter la charge"),
    "set_charge_limit": (lambda p: {"limit": _limit(p)}, 5, "Limite de charge"),
    "set_reduced_current": (lambda p: {"reduced": _bool(p, "reduced")}, 5, "Courant AC réduit"),
    "set_care_mode": (lambda p: {"enabled": _bool(p, "enabled")}, 5, "Mode soin batterie"),
    "set_auto_unlock_plug": (lambda p: {"enabled": _bool(p, "enabled")}, 5, "Déverrouillage auto prise"),
    "wakeup": (_none, 3600, "Réveiller le véhicule (3 max/jour)"),
}


class Throttle:
    def __init__(self) -> None:
        self._last: dict[str, float] = {}

    def check(self, name: str, interval: int) -> None:
        now = time.monotonic()
        wait = self._last.get(name, -1e9) + interval - now
        if wait > 0:
            raise ActionError(f"trop rapide, réessaie dans {int(wait) + 1} s")
        self._last[name] = now


def validate(name: str, params: Any) -> tuple[dict, int]:
    spec = SPECS.get(name)
    if spec is None:
        raise ActionError(f"action inconnue : {name}")
    if not isinstance(params, dict):
        raise ActionError("paramètres invalides")
    return spec[0](params), spec[1]
