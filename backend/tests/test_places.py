"""Weather page stations: major stations by default, the traveller's own first."""

import httpx
import pytest
from fastapi.testclient import TestClient

from backend.rail_relay import main, places
from backend.tests.test_core import guest


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("RAIL_RELAY_DB", str(tmp_path / "test.db"))
    monkeypatch.setattr(main.store, "TABLE", None)
    for name in ("BUS", "POOL", "CLIENT", "SNS_TOPIC"):
        monkeypatch.delenv(name, raising=False)
    places.forecast_cache.clear()
    return TestClient(main.app)


def test_city_names():
    assert places.city("Kanpur Central") == "Kanpur"
    assert places.city("Agra Cantt") == "Agra"
    assert places.city("Itarsi Jn") == "Itarsi"
    assert places.city("Hazrat Nizamuddin") == "Hazrat Nizamuddin"


def test_major_stations_by_default(api, monkeypatch):
    monkeypatch.setenv("RAIL_RELAY_DEMO", "0")
    body = api.get("/api/weather/stations", headers=guest(api)).json()
    codes = [s["code"] for s in body["stations"]]
    assert codes[:4] == ["NDLS", "CSMT", "HWH", "MAS"]
    assert len(codes) == places.DEFAULT_COUNT
    assert not any(s["personal"] for s in body["stations"])


def test_searched_stations_come_first_per_account(api, monkeypatch):
    monkeypatch.setenv("RAIL_RELAY_DEMO", "0")

    def geocoding(url, params, timeout):
        assert params["name"] == "Itarsi"
        return httpx.Response(
            200,
            json={"results": [{"latitude": 22.61, "longitude": 77.76}]},
            request=httpx.Request("GET", url),
        )

    monkeypatch.setattr(places.httpx, "get", geocoding)
    mine, other = guest(api), guest(api)
    saved = api.post(
        "/api/places",
        headers=mine,
        json={
            "stations": [
                {"code": "ET", "name": "Itarsi Jn"},
                {"code": "HWH", "name": "Howrah"},
            ]
        },
    ).json()
    assert saved == {"saved": ["ET", "HWH"]}
    body = api.get("/api/weather/stations", headers=mine).json()
    first = body["stations"][:2]
    assert [s["code"] for s in first] == ["ET", "HWH"]
    assert all(s["personal"] for s in first)
    assert [s["code"] for s in body["stations"]].count("HWH") == 1
    theirs = api.get("/api/weather/stations", headers=other).json()
    assert theirs["stations"][0]["code"] == "NDLS"


def test_demo_journey_stations_and_sample_weather(api):
    from backend.tests.test_core import trip

    headers = guest(api)
    api.post("/api/journeys", headers=headers, json=trip())
    body = api.get("/api/weather/stations", headers=headers).json()
    personal = [s["code"] for s in body["stations"] if s["personal"]]
    assert personal and set(personal) <= set(main.stations)
    assert all(body["weather"][c][7] for c in personal)
