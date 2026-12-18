"""Synthetic provider payloads only. No network access or stored provider samples."""

from datetime import datetime, timedelta

import httpx
import pytest
from fastapi.testclient import TestClient

from backend.fog import main
from backend.fog import provider as p
from backend.fog.engine import IST


@pytest.fixture()
def local(monkeypatch, tmp_path):
    monkeypatch.setenv("FOG_DB", str(tmp_path / "rail.db"))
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
    for i in range(10):
        assert client.get("/api/rail/names?q=Demo" + str(i)).is_success
    assert client.get("/api/rail/names?q=another").status_code == 429
    assert len(calls) == 10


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
    assert result["scheduledBuffer"] == 33
    assert result["risk"]["buffer"] == (33 if fault == "none" else None)
    assert result["risk"]["level"] == ("Low" if fault == "none" else "Unknown")


def test_fog_bands_follow_imd():
    from backend.fog.provider import fog_level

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
    from backend.fog.provider import Call, plausible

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

    from backend.fog import provider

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
