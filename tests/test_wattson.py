"""Wattson (the mascot): look validation, the settings API, and the rename migrations (data folder, startup entry)."""

import sys

import pytest
from fastapi.testclient import TestClient

from enyaq import autostart, config, wattson
from enyaq.app import create_app
from enyaq.store import Store
from tests.test_app import make_settings


# ---------------- validation ----------------
def test_defaults_describe_a_grey_expert_cat():
    d = wattson.DEFAULTS
    assert d["name"] == "Wattson" and d["fur"] == "gris" and d["glasses"] == "expert" and d["tone"] == "jovial"


def test_clean_fills_defaults_and_accepts_valid_choices():
    out = wattson.clean({"fur": "roux", "hat": "casque", "name": "Rex"})
    assert out["fur"] == "roux" and out["hat"] == "casque" and out["name"] == "Rex"
    assert out["eyes"] == wattson.DEFAULTS["eyes"] and out["dock"] is True


@pytest.mark.parametrize("bad", [
    {"fur": "arc-en-ciel"}, {"pattern": 3}, {"tone": "<script>"}, {"name": ""}, {"name": "x" * 21},
    {"name": "<b>Rex</b>"}, {"name": 7}, {"dock": "oui"}, "pas un dict", None, ["fur"],
])
def test_clean_rejects_anything_unexpected(bad):
    with pytest.raises(ValueError):
        wattson.clean(bad)


def test_clean_ignores_unknown_keys():
    assert "evil" not in wattson.clean({"evil": "x", "fur": "noir"})


def test_load_survives_corruption():
    assert wattson.load(None) == wattson.DEFAULTS
    assert wattson.load("{not json") == wattson.DEFAULTS
    assert wattson.load('{"fur": "nope"}') == wattson.DEFAULTS


# ---------------- API ----------------
@pytest.fixture
def client(tmp_path):
    app = create_app(make_settings(), Store(tmp_path / "w.db"))
    with TestClient(app, base_url="http://127.0.0.1:8765") as c:
        c.token = app.state.token
        yield c


def test_api_returns_defaults_then_remembers(client):
    assert client.get("/api/wattson").json() == wattson.DEFAULTS
    r = client.post("/api/wattson", json={"fur": "creme", "name": "Mimi", "dock": False}, headers={"X-Enyaq-Token": client.token})
    assert r.status_code == 200 and r.json()["fur"] == "creme"
    got = client.get("/api/wattson").json()
    assert got["name"] == "Mimi" and got["fur"] == "creme" and got["dock"] is False


def test_api_post_needs_the_token(client):
    assert client.post("/api/wattson", json={"fur": "noir"}).status_code == 403
    assert client.get("/api/wattson").json()["fur"] == "gris"


def test_api_rejects_bad_looks_and_keeps_the_old_one(client):
    h = {"X-Enyaq-Token": client.token}
    client.post("/api/wattson", json={"fur": "noir"}, headers=h)
    assert client.post("/api/wattson", json={"fur": "violet-fluo"}, headers=h).status_code == 400
    assert client.post("/api/wattson", content=b"not json", headers={**h, "Content-Type": "application/json"}).status_code == 400
    assert client.get("/api/wattson").json()["fur"] == "noir"


def test_the_page_ships_wattson(client):
    html = client.get("/").text
    assert "<title>Wattson</title>" in html and 'id="wtBubble"' in html and 'data-tab="wattson"' in html
    assert "chat expert en VE" not in html
    for f in ("wattson.js", "favicon.png"):
        assert client.get(f"/static/{f}").status_code == 200


# ---------------- rename migrations ----------------
def test_data_folder_is_copied_once_from_the_old_name(tmp_path, monkeypatch):
    old, new = tmp_path / "EnyaqMonitor", tmp_path / "Wattson"
    (old / "data").mkdir(parents=True)
    (old / "data" / "enyaq.db").write_text("history")
    (old / ".env").write_text("SKODA_EMAIL=me@example.com\n")
    monkeypatch.setattr(config, "FROZEN", True)
    monkeypatch.setattr(config, "HOME", new)
    monkeypatch.delenv("ENYAQ_HOME", raising=False)
    assert config.migrate_home() is True
    assert (new / "data" / "enyaq.db").read_text() == "history" and (new / ".env").exists()
    assert old.exists()                       # the old copy is left alone
    assert config.migrate_home() is False     # and it never runs twice


def test_migration_does_nothing_from_source(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "FROZEN", False)
    monkeypatch.setattr(config, "HOME", tmp_path / "Wattson")
    assert config.migrate_home() is False


@pytest.mark.skipif(sys.platform != "win32", reason="registry")
def test_old_startup_entry_is_replaced(monkeypatch):
    import winreg

    key = r"Software\EnyaqMonitorTest\RunMigrate"
    monkeypatch.setattr(autostart, "RUN_KEY", key)
    try:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key) as k:
            winreg.SetValueEx(k, autostart.OLD_NAME, 0, winreg.REG_SZ, r'"C:\old\EnyaqMonitor.exe" --autostart')
        autostart.migrate()
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key) as k:
            names = [winreg.EnumValue(k, i)[0] for i in range(winreg.QueryInfoKey(k)[1])]
        assert autostart.NAME in names and autostart.OLD_NAME not in names
        autostart.migrate()                   # nothing to migrate: stays as it is
    finally:
        autostart.disable()
        for sub in (key,):
            try:
                winreg.DeleteKey(winreg.HKEY_CURRENT_USER, sub)
            except OSError:
                pass


def test_tray_icon_has_cat_ears():
    from enyaq.tray import GREEN, render

    img = render({"color": GREEN, "glyph": "47", "mode": "idle"})
    assert img.size == (64, 64)
    assert img.getpixel((14, 12))[3] > 0 and img.getpixel((50, 12))[3] > 0   # both ears are drawn
    assert img.getpixel((2, 2))[3] == 0                                      # but the corners stay transparent


def test_charts_do_not_compound_their_height_on_scaled_screens():
    """Regression: chart() re-read a height attribute that it overwrote with height * devicePixelRatio, so on any screen
    scaled above 100 % the charts grew on every redraw (the page scrolled forever)."""
    from pathlib import Path

    js = (Path(__file__).resolve().parent.parent / "static" / "app.js").read_text(encoding="utf-8")
    body = js[js.index("function chart("):js.index("const L = 38")]
    assert "dataset.h" in body and "style.height" in body
    assert body.count("getAttribute('height')") == 1      # read once, never again after the attribute is rewritten
