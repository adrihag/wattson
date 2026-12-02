"""Supported brands (Volkswagen group) and how each one is reached."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Brand:
    id: str
    label: str          # shown in the UI
    app: str            # name of the manufacturer's phone app (for the login hint)
    connector: str | None   # CarConnectivity connector type; None = the dedicated MySkoda client
    tested: bool        # validated on a real car by the author


BRANDS: dict[str, Brand] = {b.id: b for b in (
    Brand("skoda", "Škoda", "MySkoda", None, True),
    Brand("volkswagen", "Volkswagen", "We Connect", "volkswagen", False),
    Brand("cupra", "Cupra / Seat", "My CUPRA / My SEAT", "seatcupra", False),
    Brand("audi", "Audi", "myAudi", "audi", False),
)}
DEFAULT_BRAND = "skoda"


def get(brand_id: str | None) -> Brand:
    return BRANDS.get(brand_id or "", BRANDS[DEFAULT_BRAND])
