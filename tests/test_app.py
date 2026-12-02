import pytest
from fastapi.testclient import TestClient

from enyaq import config
from enyaq.actions import ActionError, validate
from enyaq.app import create_app
from enyaq.store import Store

HOST = {"host": "127.0.0.1:8765"}


def make_settings(**kw) -> config.Settings:
    base = dict(email="", password="", vin="", demo=True, battery_kwh=77, price_kwh=.25, grid_v=230,
                poll_charging_s=20, poll_idle_s=120, poll_climate_s=60, poll_slow_s=900, host="127.0.0.1", port=8765,
                notify=False)
    return config.Settings(**{**base, **kw})


@pytest.fixture
def client(tmp_path):
    app = create_app(make_settings(), Store(tmp_path / "t.db"))
    with TestClient(app, base_url="http://127.0.0.1:8765") as c:
        c.token = app.state.token
        yield c


def post(c, name, params=None, token=True, **headers):
    h = {"X-Enyaq-Token": c.token} if token else {}
    return c.post("/api/action", json={"name": name, "params": params or {}}, headers={**h, **headers})


def test_rejects_foreign_host(client):
    assert client.get("/api/state", headers={"host": "evil.example:8765"}).status_code == 403


def test_index_embeds_token(client):
    assert client.token in client.get("/").text


def test_action_requires_token(client):
    assert post(client, "climate_stop", token=False).status_code == 403
    assert post(client, "climate_stop", **{"X-Enyaq-Token": "wrong"}).status_code == 403


def test_action_rejects_foreign_origin(client):
    assert post(client, "climate_stop", origin="https://evil.example").status_code == 403


def test_unknown_and_lock_actions_rejected(client):
    assert post(client, "unlock", {"spin": "1234"}).status_code == 400
    assert post(client, "rm_rf").status_code == 400


@pytest.mark.parametrize("params", [{"temp": 10}, {"temp": 99}, {"temp": "abc"}, {}])
def test_temperature_bounds(params):
    with pytest.raises(ActionError):
        validate("climate_start", params)


def test_charge_limit_validation():
    assert validate("set_charge_limit", {"limit": 80})[0] == {"limit": 80}
    for bad in (45, 110, "80", True):
        with pytest.raises(ActionError):
            validate("set_charge_limit", {"limit": bad})


def test_temperature_rounds_to_half_degree():
    assert validate("climate_start", {"temp": 21.3})[0] == {"temp": 21.5}


def test_preheat_in_demo_updates_state_and_audit(client):
    import time
    time.sleep(1.5)  # let the demo source publish its first snapshots
    r = post(client, "preheat", {"temp": 22.5, "seat_left": True, "seat_right": False, "windows": True})
    assert r.status_code == 200, r.text
    ac = client.get("/api/data/air_conditioning").json()["data"]
    assert ac["state"] != "OFF" and ac["target_temperature"]["temperature_value"] == 22.5
    assert ac["seat_heating_activated"]["front_left"] is True
    assert client.get("/api/actions").json()[0]["name"] == "preheat"


def test_throttle(client):
    import time
    time.sleep(1.5)
    assert post(client, "climate_stop").status_code == 200
    assert post(client, "climate_stop").status_code == 400


def test_read_endpoints(client):
    import time
    time.sleep(2.5)
    state = client.get("/api/state").json()
    assert state["connected"] and state["demo"] and state["last"]["soc"] is not None
    assert {"charging", "air_conditioning", "positions", "health"} <= set(client.get("/api/data").json())
    assert client.get("/api/history?hours=1").json()
    assert client.get("/api/data/nope").status_code == 404


# ---------------- login page ----------------
def idle_client(tmp_path, monkeypatch, vins=("VIN1",), fail=False):
    """App with no credentials (waiting for login); keyring/.env writes and MySkoda auth are stubbed."""
    saved = {}
    monkeypatch.setattr(config, "save_account", lambda e, p, v="", b="skoda": saved.update(email=e, password=p, vin=v, brand=b))
    monkeypatch.setattr(config, "clear_account", lambda: saved.clear())

    async def fake_auth(brand, email, password):
        if fail:
            raise PermissionError("bad credentials")
        return list(vins)

    app = create_app(make_settings(demo=False), Store(tmp_path / "l.db"), authenticate=fake_auth)
    c = TestClient(app, base_url="http://127.0.0.1:8765")
    c.token = app.state.token
    return c, saved


def login(c, **body):
    return c.post("/api/login", json={"email": "me@example.com", "password": "pw", **body},
                  headers={"X-Enyaq-Token": c.token})


def test_login_required_when_no_credentials(tmp_path, monkeypatch):
    c, _ = idle_client(tmp_path, monkeypatch)
    with c:
        s = c.get("/api/state").json()
        assert s["login_required"] and not s["connected"] and s["account"] == ""


def test_login_needs_token(tmp_path, monkeypatch):
    c, _ = idle_client(tmp_path, monkeypatch)
    with c:
        assert c.post("/api/login", json={"email": "a@b.c", "password": "x"}).status_code == 403


def test_login_success_saves_and_never_returns_password(tmp_path, monkeypatch):
    c, saved = idle_client(tmp_path, monkeypatch)
    with c:
        r = login(c)
        assert r.status_code == 200 and r.json() == {"ok": True}
        assert saved == {"email": "me@example.com", "password": "pw", "vin": "", "brand": "skoda"}
        s = c.get("/api/state").json()
        assert not s["login_required"] and s["account"] == "m***@example.com"
        assert "pw" not in c.get("/api/state").text


def test_login_refused_saves_nothing(tmp_path, monkeypatch):
    c, saved = idle_client(tmp_path, monkeypatch, fail=True)
    with c:
        r = login(c)
        assert r.status_code == 401 and "pw" not in r.text
        assert saved == {} and c.get("/api/state").json()["login_required"]


def test_login_locks_after_repeated_failures(tmp_path, monkeypatch):
    c, _ = idle_client(tmp_path, monkeypatch, fail=True)
    with c:
        assert [login(c).status_code for _ in range(5)] == [401] * 5
        assert login(c).status_code == 429


def test_login_multiple_vehicles_asks_for_choice(tmp_path, monkeypatch):
    c, saved = idle_client(tmp_path, monkeypatch, vins=("A", "B"))
    with c:
        r = login(c)
        assert r.json() == {"ok": False, "choose_vin": ["A", "B"]} and saved == {}
        assert login(c, vin="B").json() == {"ok": True} and saved["vin"] == "B"
        assert login(c, vin="Z").json().get("choose_vin")  # unknown VIN is not accepted


def test_login_validates_input(tmp_path, monkeypatch):
    c, _ = idle_client(tmp_path, monkeypatch)
    with c:
        assert login(c, email="nope").status_code == 400
        assert login(c, password="").status_code == 400
        assert login(c, password=123).status_code == 400


def test_logout_clears_account(tmp_path, monkeypatch):
    c, saved = idle_client(tmp_path, monkeypatch)
    with c:
        login(c)
        assert c.post("/api/logout", headers={"X-Enyaq-Token": c.token}).json() == {"ok": True}
        assert saved == {} and c.get("/api/state").json()["login_required"]


def test_login_wipes_leftover_demo_data(tmp_path, monkeypatch):
    store = Store(tmp_path / "l.db")
    store.set_meta("has_demo_data", "1")
    store.log_action("preheat", {}, True, "demo")
    monkeypatch.setattr(config, "save_account", lambda *a, **k: None)

    async def ok(brand, email, password):
        return ["VIN1"]

    app = create_app(make_settings(demo=False), store, authenticate=ok)
    with TestClient(app, base_url="http://127.0.0.1:8765") as c:
        assert login(Obj(c, app.state.token)).status_code == 200
    assert store.actions() == [] and store.get_meta("has_demo_data") == "0"


class Obj:  # tiny adapter so login() can be reused
    def __init__(self, client, token):
        self._c, self.token = client, token

    def post(self, *a, **k):
        return self._c.post(*a, **k)


def test_login_with_another_brand_is_remembered(tmp_path, monkeypatch):
    c, saved = idle_client(tmp_path, monkeypatch)
    with c:
        assert login(c, brand="audi").status_code == 200
        assert saved["brand"] == "audi" and c.get("/api/state").json()["brand"] == "audi"
        assert login(c, brand="tesla").status_code == 400


def test_action_refused_when_car_lacks_the_capability(client):
    client.app.state.hub.capabilities = ["charging_start"]
    r = post(client, "set_care_mode", {"enabled": True})
    assert r.status_code == 400 and "pas disponible" in r.json()["detail"]
    assert post(client, "charging_start").status_code == 200
