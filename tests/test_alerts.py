import time

import pytest

from enyaq.hub import Hub
from enyaq.store import Store
from tests.test_app import make_settings


@pytest.fixture
def alerts(tmp_path):
    hub = Hub(make_settings(notify=True), Store(tmp_path / "a.db"))
    a = hub.alerts
    a.sent = []
    a.send = lambda title, body: a.sent.append((title, body))
    a._dispatch = lambda fn, *args: fn(*args)   # run inline so tests are deterministic
    return a


def sample(soc, state="CHARGING", target=80, power=11.0, rem=60, energy=1.5):
    return {"soc": soc, "state": state, "target": target, "power": power, "remaining_min": rem, "energy_kwh": energy}


def test_milestone_every_ten_percent_not_at_start(alerts):
    for soc in (41, 44, 49, 50.2, 55, 59.9, 60.1):
        alerts.on_sample(sample(soc))
    assert [t for t, _ in alerts.sent] == ["🔋 50 % atteints", "🔋 60 % atteints"]


def test_custom_step(alerts):
    alerts.configure(step=20)
    for soc in (35, 39, 41, 59, 61):
        alerts.on_sample(sample(soc))
    assert [t for t, _ in alerts.sent] == ["🔋 40 % atteints", "🔋 60 % atteints"]


def test_charge_stopped_early_needs_two_samples_and_names_reason(alerts):
    for s in (sample(50), sample(52), sample(52, "CONNECT_CABLE")):
        alerts.on_sample(s)
    assert alerts.sent == []                      # one odd sample: could be an API flap
    alerts.on_sample(sample(52, "CONNECT_CABLE"))
    title, body = alerts.sent[0]
    assert "s'est arrêtée" in title and "52 %" in body and "câble" in body


def test_api_flap_is_ignored(alerts):
    for s in (sample(50), sample(51, "CHARGING_INTERRUPTED"), sample(51), sample(52)):
        alerts.on_sample(s)
    assert alerts.sent == []


def test_target_reached_is_celebrated(alerts):
    for s in (sample(78), sample(80), sample(80, "READY_FOR_CHARGING"), sample(80, "READY_FOR_CHARGING")):
        alerts.on_sample(s)
    assert [t for t, _ in alerts.sent] == ["🎉 Charge terminée"]


def test_no_alert_when_charge_was_never_seen_running(alerts):
    for _ in range(4):
        alerts.on_sample(sample(60, "READY_FOR_CHARGING"))
    assert alerts.sent == []


def test_disabled_is_silent(alerts):
    alerts.configure(enabled=False)
    for soc in (49, 51):
        alerts.on_sample(sample(soc))
    assert alerts.sent == [] and alerts.view()["enabled"] is False


def test_preheat_started_and_finished(alerts):
    off = {"state": "OFF"}
    on = {"state": "HEATING", "target_temperature": {"temperature_value": 21.5}}
    alerts.on_climate(off)          # first reading is a baseline
    alerts.on_climate(on)
    alerts.on_climate(off)
    assert [t for t, _ in alerts.sent] == ["🔥 Préchauffage lancé", "✅ Préchauffage terminé"]
    assert "21.5" in alerts.sent[0][1]


def test_user_stop_does_not_announce_end(alerts):
    alerts.on_climate({"state": "OFF"})
    alerts.on_climate({"state": "HEATING"})
    alerts.note_action("climate_stop")
    alerts.on_climate({"state": "OFF"})
    assert [t for t, _ in alerts.sent] == ["🔥 Préchauffage lancé"]


def test_test_notification_ignores_disabled_flag(alerts):
    alerts.configure(enabled=False)
    alerts.test()
    assert len(alerts.sent) == 1
