"""Settings: .env / environment, with the MySkoda password kept in the Windows Credential Manager."""

import os
import shutil
import sys
from contextlib import suppress
from dataclasses import dataclass
from pathlib import Path

from . import brands

FROZEN = getattr(sys, "frozen", False)   # running as the packaged .exe
# ROOT holds the bundled read-only files (static/); HOME holds what belongs to the user (.env, data/).
ROOT = Path(getattr(sys, "_MEIPASS", "")) if FROZEN else Path(__file__).resolve().parent.parent
HOME = (Path(os.environ["ENYAQ_HOME"]) if os.environ.get("ENYAQ_HOME")      # tests / side-by-side instances
        else Path(os.environ.get("APPDATA", Path.home())) / "Wattson" if FROZEN else ROOT)
DATA_DIR = HOME / "data"
KEYRING_SERVICE = "enyaq-monitor"   # unchanged on purpose: renaming it would forget every saved password


def migrate_home() -> bool:
    """The packaged app used to live in %APPDATA%\\EnyaqMonitor: copy it to the new folder once (the old one stays)."""
    old = HOME.parent / "EnyaqMonitor"
    if not FROZEN or os.environ.get("ENYAQ_HOME") or HOME.exists() or not old.exists():
        return False
    try:
        shutil.copytree(old, HOME)
        return True
    except OSError:
        return False


def _read_env_file() -> dict[str, str]:
    out: dict[str, str] = {}
    f = HOME / ".env"
    if f.exists():
        for line in f.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                out[k.strip()] = v.strip().strip('"')
    return out


def _password(email: str, env: dict[str, str]) -> str:
    if env.get("SKODA_PASSWORD"):  # plain-text fallback, discouraged
        return env["SKODA_PASSWORD"]
    try:
        import keyring

        return keyring.get_password(KEYRING_SERVICE, email) or ""
    except Exception:  # noqa: BLE001
        return ""


@dataclass(frozen=True)
class Settings:
    email: str
    password: str
    vin: str
    demo: bool
    battery_kwh: float
    price_kwh: float
    grid_v: float
    poll_charging_s: int
    poll_idle_s: int
    poll_climate_s: int
    poll_slow_s: int
    host: str
    port: int
    carto_key: str = ""
    notify: bool = True
    notify_step: int = 10
    tray: bool = True
    brand: str = "skoda"

    @property
    def has_credentials(self) -> bool:
        return bool(self.email and self.password)


def load() -> Settings:
    env = {**_read_env_file(), **os.environ}
    email = env.get("SKODA_EMAIL", "")
    password = _password(email, env) if email else ""
    demo = env.get("DEMO", "0") == "1"  # no credentials -> idle, waiting for the login page
    return Settings(
        email=email,
        password=password,
        vin=env.get("SKODA_VIN", ""),
        demo=demo,
        battery_kwh=float(env.get("BATTERY_KWH", "77")),
        price_kwh=float(env.get("PRICE_EUR_KWH", "0.25")),
        grid_v=float(env.get("GRID_VOLTAGE", "230")),
        poll_charging_s=max(10, int(env.get("POLL_CHARGING_S", "20"))),
        poll_idle_s=max(30, int(env.get("POLL_IDLE_S", "120"))),
        poll_climate_s=max(15, int(env.get("POLL_CLIMATE_S", "60"))),
        poll_slow_s=max(120, int(env.get("POLL_SLOW_S", "900"))),
        host=env.get("HOST", "127.0.0.1"),
        port=int(env.get("PORT", "8765")),
        carto_key=env.get("CARTO_KEY", ""),
        notify=env.get("NOTIFY", "1") != "0",
        notify_step=int(env.get("NOTIFY_STEP", "10")),
        tray=env.get("TRAY", "1") != "0",
        brand=brands.get(env.get("BRAND")).id,
    )


def _update_env(set_: dict[str, str], remove: tuple[str, ...] = ()) -> None:
    """Rewrite .env, keeping every other line untouched."""
    f = HOME / ".env"
    drop = set(remove) | set(set_)
    lines = [l for l in (f.read_text(encoding="utf-8").splitlines() if f.exists() else [])
             if l.split("=", 1)[0].strip() not in drop]
    lines = [f"{k}={v}" for k, v in set_.items() if v] + lines
    f.write_text("\n".join(lines) + "\n", encoding="utf-8")


def save_account(email: str, password: str, vin: str = "", brand: str = "skoda") -> None:
    """Password -> Windows Credential Manager (raises if unavailable: never falls back to plain text)."""
    import keyring

    keyring.set_password(KEYRING_SERVICE, email, password)
    _update_env({"SKODA_EMAIL": email, "SKODA_VIN": vin, "BRAND": brand}, remove=("SKODA_PASSWORD",))


def clear_account() -> None:
    email = _read_env_file().get("SKODA_EMAIL", "")
    if email:
        with suppress(Exception):
            import keyring

            keyring.delete_password(KEYRING_SERVICE, email)
    _update_env({}, remove=("SKODA_EMAIL", "SKODA_VIN", "SKODA_PASSWORD", "BRAND"))


def mask_email(email: str) -> str:
    name, _, dom = email.partition("@")
    return f"{name[:1]}***@{dom}" if dom else ""
