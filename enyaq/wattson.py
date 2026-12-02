"""Wattson's look (the mascot): which choices exist, validation, and the stored value.

The browser draws him; the server only keeps the settings so they follow the user across browsers. Everything coming
from the page is checked against the fixed lists below: nothing free-form is stored except the cat's first name."""

import json
import re

CHOICES = {
    "fur": ("gris", "noir", "roux", "blanc", "creme", "chocolat", "bleu"),
    "pattern": ("uni", "tigre", "chaussettes", "smoking"),
    "eyes": ("vert", "ambre", "bleu", "violet", "rose"),
    "glasses": ("expert", "soleil", "aucune"),
    "hat": ("aucun", "casque", "casquette", "bonnet", "couronne"),
    "collar": ("electrique", "ambre", "rose", "bleu", "rouge"),
    "tone": ("jovial", "expert", "sobre"),
}
DEFAULTS = {"name": "Wattson", "fur": "gris", "pattern": "uni", "eyes": "vert", "glasses": "expert", "hat": "aucun",
            "collar": "electrique", "tone": "jovial", "dock": True}
NAME_RE = re.compile(r"^[\w '’-]{1,20}$")
META_KEY = "wattson"


def clean(payload: object) -> dict:
    """Validate a settings payload from the page; raises ValueError on anything unexpected."""
    if not isinstance(payload, dict):
        raise ValueError("réglages invalides")
    out = dict(DEFAULTS)
    for key, allowed in CHOICES.items():
        if key in payload:
            if payload[key] not in allowed:
                raise ValueError(f"« {key} » : valeur inconnue")
            out[key] = payload[key]
    if "name" in payload:
        name = payload["name"]
        if not isinstance(name, str) or not NAME_RE.match(name.strip()):
            raise ValueError("prénom : 20 caractères maximum (lettres, chiffres, espace, ' ou -)")
        out["name"] = name.strip()
    if "dock" in payload:
        if not isinstance(payload["dock"], bool):
            raise ValueError("« dock » doit être un booléen")
        out["dock"] = payload["dock"]
    return out


def load(raw: str | None) -> dict:
    """The stored settings, falling back to the defaults for anything missing or corrupted."""
    try:
        return clean(json.loads(raw)) if raw else dict(DEFAULTS)
    except (ValueError, TypeError):
        return dict(DEFAULTS)
