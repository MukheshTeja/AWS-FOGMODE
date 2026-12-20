"""Synthetic provider payloads only. No network access or stored provider samples."""

from datetime import datetime, timedelta

import httpx
import pytest
from fastapi.testclient import TestClient

from backend.rail_relay import main
from backend.rail_relay import provider as p
from backend.rail_relay.engine import IST


def test_live_journey_requires_walking_time_and_uses_boarding_date(monkeypatch):
    day = datetime.now(IST).date() + timedelta(days=1)
    next_day = day + timedelta(days=1)
    calls = []

    def match(number, origin, destination, departure, arrival, offset):
        return p.Match(
            trainNo=number,
            trainName="Test " + number,
            fromStation=origin,
            toStation=destination,
            departure=departure,
            arrival=arrival,
            fromStationDayOffset=0,
            toStationDayOffset=offset,
        )

    def between(origin, destination, boarding):
        calls.append((origin, destination, boarding))
        if destination == "CNB":
            return [match("12230", origin, destination, "20:00", "23:55", 0)]
        if boarding == next_day:
            return [
                match("12003", origin, destination, "00:05", "01:30", 0),
                match("12557", origin, destination, "00:35", "02:00", 0),
            ]
        return []

    forecasts = []

    def forecast(points):
        forecasts.append(points)
        return [
            {
                "time": [day.isoformat() + "T23:00", next_day.isoformat() + "T00:00"],
                "visibility": [4000, 180],
            }
        ]

    monkeypatch.setattr(p, "between", between)
    monkeypatch.setattr(p, "forecast", forecast)
    monkeypatch.setattr(
        p,
        "train_board",
        lambda code, day: [
            p.BoardTrain.model_validate(
                {
                    "from": "NDLS" if code == "NDLS" else "CNB",
                    "to": "CNB" if code == "NDLS" else "LKO",
                    "arrival": "02:00",
                    "departure": "20:00",
                }
            )
        ],
    )
    result = p.journey_search(
        p.JourneySearch(origin="NDLS", destination="LKO", day=day)
    )
    assert result["checkedInterchanges"][0] == "CNB"
    assert ("CNB", "LKO", next_day) in calls
    assert len(result["journeys"]) == len(forecasts) == 1
    choice = result["journeys"][0]
    assert choice["legs"][1]["number"] == "12557"
    assert choice["transfer"]["wait"] == 40
    assert choice["transfer"]["buffer"] == 40 - choice["transfer"]["walk"]
    assert choice["transfer"]["weather"]["visibilityM"] == 180
    assert choice["transfer"]["weather"]["complete"] is True


def test_live_journey_finds_two_changes_automatically(monkeypatch):
    day = datetime.now(IST).date() + timedelta(days=1)
    timetable = {
        ("NDLS", "CNB"): ("12001", "05:00", "07:00"),
        ("CNB", "PRYJ"): ("12002", "08:00", "10:00"),
        ("PRYJ", "LKO"): ("12003", "11:15", "13:00"),
    }

    def between(origin, destination, boarding):
        service = timetable.get((origin, destination))
        if not service or boarding != day:
            return []
        number, departure, arrival = service
        return [
            p.Match(
                trainNo=number,
                trainName=number,
                fromStation=origin,
                toStation=destination,
                departure=departure,
                arrival=arrival,
                fromStationDayOffset=0,
                toStationDayOffset=0,
            )
        ]

    def forecast(via, inbound):
        assert via == inbound["destination"]
        hours, visibility = ((7, 8), [8000, 120]) if via == "CNB" else ((10,), [9000])
        return {
            "time": [f"{day.isoformat()}T{hour:02d}:00" for hour in hours],
            "visibility": visibility,
            "weather_code": [95, 45] if via == "CNB" else [0],
        }

    monkeypatch.setattr(p, "between", between)
    monkeypatch.setattr(p, "train_board", lambda code, day: [])
    monkeypatch.setattr(p, "interchange_forecast", forecast)
    result = p.journey_search(
        p.JourneySearch(origin="NDLS", destination="LKO", day=day)
    )
    assert len(result["journeys"]) == 1
    journey = result["journeys"][0]
    assert [leg["number"] for leg in journey["legs"]] == ["12001", "12002", "12003"]
    kanpur, prayagraj = journey["transfers"]
    assert [kanpur["station"], prayagraj["station"]] == ["CNB", "PRYJ"]
    assert kanpur["weather"]["visibilityM"] == 120
    assert kanpur["weather"]["adverse"] == "Thunderstorms forecast"
    assert kanpur["weather"]["complete"] is True
    assert prayagraj["weather"]["complete"] is False
    assert all(
        change["buffer"] >= p.TRANSFER_RESERVE for change in journey["transfers"]
    )


def test_live_journey_finds_four_trains_across_two_days(monkeypatch):
    day = datetime.now(IST).date() + timedelta(days=1)
    next_day = day + timedelta(days=1)
    boards = {
        "TEK": ("TEK", "CTC"),
        "CTC": ("CTC", "SC"),
        "VSG": ("SC", "VSG"),
        "MAO": ("VSG", "MAO"),
    }
    timetable = {
        ("TEK", "CTC", day): [("90001", "20:00", "23:30")],
        ("CTC", "SC", next_day): [("90002", "00:30", "04:30")],
        ("SC", "VSG", next_day): [
            ("90009", "04:40", "10:30"),
            ("90003", "05:45", "11:45"),
        ],
        ("VSG", "MAO", next_day): [("90004", "13:00", "13:55")],
    }
    lookups = []

    def board(code, _day):
        lookups.append(code)
        if code not in boards:
            return []
        start, end = boards[code]
        return [
            p.BoardTrain(
                **{"from": start, "to": end},
                departure="05:00",
                arrival="12:00",
            )
        ]

    def between(origin, destination, boarding):
        lookups.append((origin, destination, boarding))
        return [
            p.Match(
                trainNo=number,
                trainName=number,
                fromStation=origin,
                toStation=destination,
                departure=departure,
                arrival=arrival,
                fromStationDayOffset=0,
                toStationDayOffset=0,
            )
            for number, departure, arrival in timetable.get(
                (origin, destination, boarding), []
            )
        ]

    monkeypatch.setattr(p, "train_board", board)
    monkeypatch.setattr(p, "between", between)
    monkeypatch.setattr(p, "interchange_forecast", lambda *_: None)
    result = p.journey_search(
        p.JourneySearch(origin="TEK", destination="MAO", day=day)
    )
    assert len(lookups) <= p.MAX_ROUTE_LOOKUPS
    assert len(lookups) == len(set(lookups))
    assert result["limited"] is False
    assert len(result["journeys"]) == 1
    journey = result["journeys"][0]
    assert [leg["number"] for leg in journey["legs"]] == [
        "90001",
        "90002",
        "90003",
        "90004",
    ]
    assert [change["station"] for change in journey["transfers"]] == [
        "CTC",
        "SC",
        "VSG",
    ]
    assert journey["legs"][-1]["startDay"] == next_day


@pytest.fixture()
def local(monkeypatch, tmp_path):
    monkeypatch.setenv("RAIL_RELAY_DB", str(tmp_path / "rail.db"))
    monkeypatch.setattr(main.store, "TABLE", None)
    monkeypatch.setattr(p, "enabled", lambda: True)
    monkeypatch.setenv("IRCTC_API_KEY", "synthetic")
    monkeypatch.setattr(p, "cache", {})
    monkeypatch.setattr(p, "requests", [])
    requests = []

    def fetch(url, params, **kw):
        requests.append((url, params))
        obj = {"success": True, "extra": "discard this", "data": []}
        if url.endswith("stations"):
            obj["data"] = [{"code": "AAA", "name": "Demo A", "extra": "discard this"}]
        if url.endswith("/availability"):
            obj.update(
                trainNumber="55555",
                quota="GN",
                availability=[],
                **{"class": "3A", "from": "AAA", "to": "BBB"},
            )
        if url.endswith("/fare"):
            obj.update(
                trainNumber="55555",
                quota="GN",
                fares=[{"class": "3A", "className": "Test class", "totalFare": 100}],
                **{"from": "AAA", "to": "BBB"},
            )
        if url.endswith("/55555"):
            obj["data"] = {
                "trainNo": "55555",
                "trainName": "Test",
                "originCode": "AAA",
                "destinationCode": "BBB",
                "stations": [
                    {"code": "AAA", "name": "Test A"},
                    {"code": "BBB", "name": "Test B"},
                ],
            }
        return httpx.Response(200, json=obj, request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx, "get", fetch)
    client = TestClient(main.app)
    token = client.post("/api/auth/guest").json()["token"]
    client.headers.update({"Authorization": "Bearer " + token})
    return client, requests


def test_restricted_lookup(local):
    client, calls = local
    assert client.get("/api/rail/names?q=A").status_code == 422
    assert client.get("/api/rail/xxxxx/schedule").status_code == 422
    assert (
        client.get(
            "/api/rail/between?origin=A&destination=A&day=2026-12-21"
        ).status_code
        == 422
    )
    assert TestClient(main.app).get("/api/rail/stations?q=AAA").status_code == 401
    assert not calls


def test_station_cache_and_projection(local):
    client, calls = local
    for _ in range(2):
        assert client.get("/api/rail/stations?q=AAA").json() == [
            {"code": "AAA", "name": "Demo A", "state": None}
        ]
    assert len(calls) == 1
    assert client.get("/api/rail/55555/schedule").json()["stations"][1]["code"] == "BBB"


def test_station_search_skips_malformed_rows(local, monkeypatch):
    client, _ = local
    payload = [
        {"code": "ST", "name": "Surat"},
        {"code": "SURAT5KM", "name": "07:00"},
        {"code": "BAD", "name": "07:00"},
        {"code": "UDN", "name": "Udhna Jn"},
        None,
    ]

    def fetch(url, **kwargs):
        return httpx.Response(
            200,
            json={"success": True, "data": payload},
            request=httpx.Request("GET", url),
        )

    monkeypatch.setattr(httpx, "get", fetch)
    response = client.get("/api/rail/stations?q=surat")
    assert response.status_code == 200
    assert [(row["code"], row["name"]) for row in response.json()] == [
        ("ST", "Surat"),
        ("UDN", "Udhna Jn"),
    ]
    payload[:] = [{"code": "BADCODE123", "name": "Invalid"}]
    assert client.get("/api/rail/stations?q=abcd").status_code == 502
    payload.clear()
    assert client.get("/api/rail/stations?q=xyz").json() == []


def test_fare_segment_and_date(local):
    client, calls = local
    assert (
        client.get("/api/rail/55555/fares?origin=AAA&destination=BBB").json()["fares"][
            0
        ]["coach"]
        == "3A"
    )
    assert (
        client.get("/api/rail/55555/fares?origin=BBB&destination=AAA").status_code
        == 502
    )
    day = datetime.now(IST).date() + timedelta(days=5)
    path = "/api/rail/55555/seats?origin=AAA&destination=BBB&day=" + str(day)
    assert client.get(path + "&coach=3A").is_success
    assert calls[-1][1]["date"] == day.strftime("%d-%m-%Y")
    assert client.get(path + "&coach=CC").status_code == 502


def test_local_limit(local):
    client, calls = local
    for i in range(24):
        assert client.get("/api/rail/names?q=Demo" + str(i)).is_success
    assert client.get("/api/rail/names?q=another").status_code == 429
    assert len(calls) == 24


@pytest.mark.parametrize(
    "fault", ["none", "duplicate", "missing", "stale", "wrong-date", "mismatch"]
)
def test_live_connection(local, monkeypatch, fault):
    client, _ = local
    now = datetime.now(IST)

    def train(number):
        return p.Schedule(
            trainNo=number,
            trainName="Fixture",
            originCode="AAA",
            destinationCode="BBB",
            stations=[
                p.Call(code="AAA", name="Start"),
                p.Call(
                    code="CHG", name="Central JN", arrival="10:00", departure="11:00"
                ),
                p.Call(code="BBB", name="End"),
            ],
        )

    def lookup(number, day):
        update = now - timedelta(minutes=80 if fault == "stale" else 3)
        stop = p.Halt(
            stationName="Central Junction",
            day=1,
            date="00-Jan" if fault == "wrong-date" else day.strftime("%d-%b"),
            delayMin=5,
            arrives="10:06" if fault == "mismatch" else "10:05",
            departs="11:05",
        )
        return p.Report(
            trainNumber=number,
            trainName="Fixture",
            lastUpdated=update.strftime("%d %b %Y %H:%M"),
            stops=[]
            if fault == "missing"
            else [stop, stop]
            if fault == "duplicate"
            else [stop],
        )

    monkeypatch.setattr(p, "schedule", train)
    monkeypatch.setattr(p, "lookup", lookup)
    result = client.post(
        "/api/rail/connection",
        json=dict(
            first="11111",
            second="22222",
            station="CHG",
            firstDay=str(now.date()),
            secondDay=str(now.date()),
            preferences={"extra": 2},
        ),
    ).json()
    # A small station with no platform yet: 60 min gap less an 11 + 2 min walk.
    assert result["scheduledBuffer"] == 47
    assert result["risk"]["buffer"] == (47 if fault == "none" else None)
    assert result["risk"]["level"] == ("Low" if fault == "none" else "Unknown")


def test_fog_bands_follow_imd():
    from backend.rail_relay.provider import fog_level

    assert [fog_level(v) for v in (None, 49, 50, 199, 200, 499, 500, 999, 1000)] == [
        "unknown",
        "very_dense",
        "dense",
        "dense",
        "moderate",
        "moderate",
        "shallow",
        "shallow",
        "clear",
    ]


def test_plausible_drops_misplaced_stop():
    from backend.rail_relay.provider import Call, plausible

    def call(code, lat, lng, km):
        return Call(code=code, name=code, lat=lat, lng=lng, distanceKm=km)

    rows = [
        call("A", 28.6, 77.2, 0),
        call("B", 25.3, 88.6, 190),
        call("C", 28.3, 79.4, 250),
    ]
    assert [s.code for s in plausible(rows)] == ["A", "C"]


def test_provider_out_of_credits(monkeypatch):
    import httpx
    import pytest
    from fastapi import HTTPException

    from backend.rail_relay import provider

    monkeypatch.setenv("IRCTC_API_KEY", "x")
    monkeypatch.setenv("IRCTC_ENABLED", "1")
    monkeypatch.delenv("AWS_LAMBDA_FUNCTION_NAME", raising=False)
    monkeypatch.setattr(
        httpx,
        "get",
        lambda *a, **k: httpx.Response(402, request=httpx.Request("GET", "http://x")),
    )
    provider.cache.clear()
    with pytest.raises(HTTPException) as e:
        provider.fetch("trains/12230", {}, dict, 1)
    assert e.value.status_code == 503 and "credits" in e.value.detail


def test_key_comes_from_ssm_on_aws(monkeypatch):
    import sys
    import types

    calls = []

    class Client:
        def get_parameter(self, Name, WithDecryption):
            calls.append((Name, WithDecryption))
            return {"Parameter": {"Value": "from-ssm"}}

    monkeypatch.setitem(
        sys.modules, "boto3", types.SimpleNamespace(client=lambda name: Client())
    )
    monkeypatch.delenv("IRCTC_API_KEY", raising=False)
    monkeypatch.setenv("IRCTC_ENABLED", "1")
    monkeypatch.setenv("AWS_LAMBDA_FUNCTION_NAME", "Service")
    monkeypatch.setenv("IRCTC_KEY_PARAMETER", "/rail-relay/irctc-api-key")
    monkeypatch.setattr(p, "stored_key", None)
    assert p.enabled()
    assert p.api_key() == "from-ssm"
    assert calls == [("/rail-relay/irctc-api-key", True)]
