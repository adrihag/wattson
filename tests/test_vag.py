"""VAG source: translation of the CarConnectivity model, capabilities and actions, with a fake car (no network)."""

from datetime import datetime, timedelta, timezone

import pytest
from carconnectivity.carconnectivity import CarConnectivity
from carconnectivity.charging import Charging
from carconnectivity.climatization import Climatization
from carconnectivity.command_impl import (ChargingStartStopCommand, ClimatizationStartStopCommand,
                                          WindowHeatingStartStopCommand)
from carconnectivity.drive import ElectricDrive
from carconnectivity.units import Length, Power, Temperature
from carconnectivity.vehicle import ElectricVehicle

from enyaq import vag

VIN = "WVWZZZ1234567890"


def make_car(commands=True):
    cc = CarConnectivity(config={"carConnectivity": {"connectors": [], "log_level": "error"}})
    v = ElectricVehicle(vin=VIN, garage=cc.garage, managing_connector=None)
    cc.garage.add_vehicle(VIN, v)
    v.name._set_value("ID.3 de test")
    v.model._set_value("ID.3")
    v.odometer._set_value(12345.6, unit=Length.KM)
    v.outside_temperature._set_value(7.0, unit=Temperature.C)
    d = ElectricDrive(drive_id="primary", drives=v.drives)
    v.drives.add_drive(d)
    d.level._set_value(42.0)
    d.range._set_value(180.0, unit=Length.KM)
    v.charging.state._set_value(Charging.ChargingState.CHARGING)
    v.charging.power._set_value(7.4, unit=Power.KW)
    v.charging.type._set_value(Charging.ChargingType.AC)
    v.charging.estimated_date_reached._set_value(datetime.now(timezone.utc) + timedelta(minutes=90))
    v.charging.settings.target_level._set_value(80.0)
    v.charging.settings.target_level._is_changeable = commands
    v.climatization.state._set_value(Climatization.ClimatizationState.OFF)
    v.climatization.settings.target_temperature._set_value(21.0, unit=Temperature.C)
    v.climatization.settings.target_temperature._is_changeable = commands
    v.position.latitude._set_value(50.85)
    v.position.longitude._set_value(4.35)
    if commands:
        v.charging.commands.add_command(ChargingStartStopCommand(parent=v.charging.commands))
        v.climatization.commands.add_command(ClimatizationStartStopCommand(parent=v.climatization.commands))
        v.window_heatings.commands.add_command(WindowHeatingStartStopCommand(parent=v.window_heatings.commands))
    return v


def test_sample_translates_charging_state():
    s = vag.sample_of(make_car())
    assert s["soc"] == 42 and s["range_km"] == 180 and s["power"] == 7.4 and s["state"] == "CHARGING"
    assert s["ctype"] == "AC" and s["target"] == 80 and 85 <= s["remaining_min"] <= 90


def test_miles_are_converted():
    v = make_car()
    drive = vag.pick_drive(v)
    drive.range._set_value(100.0, unit=Length.MI)
    assert vag.sample_of(v)["range_km"] == pytest.approx(160.9, abs=.1)


def test_unplugged_car_is_connect_cable():
    v = make_car()
    v.charging.state._set_value(Charging.ChargingState.OFF)
    assert vag.sample_of(v)["state"] == "CONNECT_CABLE"


def test_no_soc_means_no_sample():
    v = make_car()
    vag.pick_drive(v).level._set_value(None)
    assert vag.sample_of(v) is None


def test_snapshots_have_the_shapes_the_dashboard_reads():
    v = make_car()
    snaps = vag.snapshots_of(v, vag.sample_of(v))
    assert snaps["charging"]["settings"]["target_state_of_charge_in_percent"] == 80
    assert snaps["air_conditioning"]["state"] == "OFF"
    assert snaps["air_conditioning"]["target_temperature"]["temperature_value"] == 21
    assert snaps["parking_position"]["parking_position"]["gps_coordinates"] == {"latitude": 50.85, "longitude": 4.35}
    assert snaps["health"]["mileage_in_km"] == 12346
    assert snaps["info"]["vin"] == VIN and snaps["info"]["name"] == "ID.3 de test"
    assert snaps["driving_range"]["total_range_in_km"] == 180
    assert isinstance(snaps["carconnectivity"], dict) and "images" not in snaps["carconnectivity"]


def test_capabilities_follow_the_commands_the_car_exposes():
    caps = vag.capabilities(make_car())
    assert {"charging_start", "charging_stop", "set_charge_limit", "climate_start", "climate_stop", "preheat",
            "set_temperature", "window_heating_start", "window_heating_stop"} <= caps
    assert not caps & {"set_reduced_current", "set_care_mode", "set_seats", "wakeup"}   # not offered by this car/API


def test_read_only_car_offers_no_controls():
    assert vag.capabilities(make_car(commands=False)) == set()


def test_actions_reach_the_library():
    v = make_car()
    seen = []
    cmds = {"charge": v.charging.commands.commands["start-stop"], "climate": v.climatization.commands.commands["start-stop"],
            "window": v.window_heatings.commands.commands["start-stop"]}
    for key, cmd in cmds.items():
        cmd._is_changeable = True
        cmd._add_on_set_hook(lambda _a, value, _k=key: seen.append((_k, value)) or value)
    v.charging.settings.target_level._add_on_set_hook(lambda _a, value: seen.append(("limit", value)) or value)
    vag.apply_action(v, "charging_start", {})
    vag.apply_action(v, "set_charge_limit", {"limit": 90})
    vag.apply_action(v, "preheat", {"temp": 22.5, "seat_left": False, "seat_right": False, "windows": True})
    kinds = [k for k, _ in seen]
    assert "charge" in kinds and "window" in kinds and "climate" in kinds and ("limit", 90.0) in seen
    climate = next(val for k, val in seen if k == "climate")
    assert climate["target_temperature"] == 22.5 and str(climate["command"]) == "start"


def test_unavailable_action_is_refused():
    with pytest.raises(RuntimeError, match="non disponible"):
        vag.apply_action(make_car(), "wakeup", {})
