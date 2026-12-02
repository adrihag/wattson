import sys
import winreg
from types import SimpleNamespace

import pytest

from enyaq import autostart, config
from enyaq.tray import AMBER, GREEN, GREY, RED, render, status


def fake_hub(last=None, connected=True, creds=True, demo=False, ac=None):
    cfg = SimpleNamespace(has_credentials=creds, demo=demo)
    return SimpleNamespace(settings=cfg, connected=connected, last=last,
                           snaps={"air_conditioning": {"data": ac}} if ac else {})


def sample(soc=47, state="CHARGING", power=5.6, rem=275, rng=180):
    return {"soc": soc, "state": state, "power": power, "remaining_min": rem, "range_km": rng}


def test_charging_icon_and_tooltip():
    st = status(fake_hub(sample()))
    assert st["color"] == AMBER and st["glyph"] == "47" and st["mode"] == "charging"
    assert "47 %" in st["tip"] and "en charge 5.6 kW" in st["tip"] and "fin vers" in st["tip"]


def test_idle_green_and_low_red():
    assert status(fake_hub(sample(state="READY_FOR_CHARGING")))["color"] == GREEN
    low = status(fake_hub(sample(soc=9, state="CONNECT_CABLE")))
    assert low["color"] == RED and "non branchée" in low["tip"]


def test_offline_and_login_are_grey():
    assert status(fake_hub(connected=False))["color"] == GREY
    login = status(fake_hub(creds=False))
    assert login["color"] == GREY and "connexion requise" in login["tip"] and login["tip"].startswith("Wattson")


def test_climate_dot_flagged():
    assert status(fake_hub(sample(), ac={"state": "HEATING"}))["climate"] == "heat"
    assert status(fake_hub(sample(), ac={"state": "COOLING"}))["climate"] == "cool"
    assert status(fake_hub(sample(), ac={"state": "OFF"}))["climate"] == ""


def test_tooltip_fits_windows_limit():
    assert len(status(fake_hub(sample(rem=9999)))["tip"]) <= 127


def test_render_produces_distinct_icons():
    imgs = {k: render(status(fake_hub(s))) for k, s in {"charge": sample(), "idle": sample(state="READY_FOR_CHARGING"), "full": sample(100, "READY_FOR_CHARGING")}.items()}
    assert all(i.size == (64, 64) for i in imgs.values())
    assert imgs["charge"].tobytes() != imgs["idle"].tobytes() != imgs["full"].tobytes()


@pytest.mark.skipif(sys.platform != "win32", reason="registry")
def test_autostart_toggle(monkeypatch):
    key = r"Software\EnyaqMonitorTest\Run"
    monkeypatch.setattr(autostart, "RUN_KEY", key)
    try:
        assert not autostart.is_enabled()
        autostart.enable()
        assert autostart.is_enabled()
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key) as k:
            value = winreg.QueryValueEx(k, autostart.NAME)[0]
        assert "pythonw.exe" in value and str(config.ROOT / "run.py") in value and value.count('"') == 4
        autostart.disable()
        assert not autostart.is_enabled()
        autostart.disable()                       # idempotent
    finally:
        try:
            winreg.DeleteKey(winreg.HKEY_CURRENT_USER, key)
            winreg.DeleteKey(winreg.HKEY_CURRENT_USER, r"Software\EnyaqMonitorTest")
        except OSError:
            pass
