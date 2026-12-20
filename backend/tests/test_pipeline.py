"""Scripted scenarios, replay, domain events, train/date index, live weather and auth."""

import httpx
import pytest
from fastapi.testclient import TestClient

from backend.rail_relay import live_weather, main, store
from backend.rail_relay.engine import Scenario, evaluate, stations
from backend.tests.test_core import guest, trip


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("RAIL_RELAY_DB", str(tmp_path / "test.db"))
    monkeypatch.setattr(main.store, "TABLE", None)
    for name in ("BUS", "POOL", "CLIENT", "SNS_TOPIC"):
        monkeypatch.delenv(name, raising=False)
    return TestClient(main.app)


def journey(api, headers):
    return api.post("/api/journeys", headers=headers, json=trip()).json()


def current(api, headers):
    return api.get("/api/state", headers=headers).json()["journeys"][0]


def advance(monkeypatch, seconds):
    t = main.now() + seconds
    monkeypatch.setattr(main, "now", lambda: t)
    main.tick()


def test_live_mode_excludes_demo_data(api, monkeypatch):
    headers = guest(api)
    demo = journey(api, headers)
    monkeypatch.setenv("RAIL_RELAY_DEMO", "0")

    assert api.post("/api/auth/demo").status_code == 404
    assert api.get("/api/replays").status_code == 404
    assert api.post("/api/search", json=trip()["query"]).status_code == 404
    assert (
        api.post(
            f"/api/journeys/{demo['id']}/replay",
            headers=headers,
            json={"version": 1, "tape": "fog-morning"},
        ).status_code
        == 404
    )
    network = api.get("/api/network").json()
    assert network["demo"] is False
    assert network["services"] == {} and network["events"] == []
    assert network["weatherSource"] == "Unavailable"
    assert all(
        value is None for hours in network["weather"].values() for value in hours
    )
    state = api.get("/api/state", headers=headers).json()
    assert state["journeys"] == state["alerts"] == []

    monkeypatch.setenv("RAIL_RELAY_DEMO", "1")
    assert current(api, headers)["id"] == demo["id"]


def test_standard_public_mode_preserves_saved_simulations(api, monkeypatch):
    headers = guest(api)
    saved = journey(api, headers)
    monkeypatch.setenv("RAIL_RELAY_PUBLIC_DEMO", "0")

    network = api.get("/api/network").json()
    assert network["demo"] is False
    assert network["services"] == {} and network["events"] == []
    weather = api.get("/api/weather/stations", headers=headers).json()
    assert weather["weatherSource"] == "Unavailable"
    assert current(api, headers)["id"] == saved["id"]


def play(api, monkeypatch, headers, tape):
    j = journey(api, headers)
    path = "/api/journeys/" + j["id"] + "/replay"
    started = api.post(path, headers=headers, json={"tape": tape, "version": 1})
    assert started.is_success, started.text
    levels = [current(api, headers)["level"]]
    for _ in range(started.json()["steps"] - 1):
        advance(monkeypatch, main.GAP + 1)
        levels.append(current(api, headers)["level"])
    return j, levels


def test_platform_change_script(api, monkeypatch):
    headers = guest(api)
    j, levels = play(api, monkeypatch, headers, "platform-change")
    assert levels[0] == "Low"
    assert levels[2] in ("High", "Critical")  # late platform change plus delay
    assert levels[-1] == "Low"
    state = current(api, headers)
    assert state["replay"]["done"] and not state.get("due")
    changed = evaluate(trip(), Scenario(kind="Platform change"))
    assert changed["legs"][1]["start"]["platform"] == "10"
    assert changed["risks"][0]["changed"] == "7"
    kinds = [
        a["reason"] for a in api.get("/api/state", headers=headers).json()["alerts"]
    ]
    assert "Platform change" in kinds


def test_cancelled_connection_script(api, monkeypatch):
    headers = guest(api)
    j, levels = play(api, monkeypatch, headers, "cancelled-connection")
    state = current(api, headers)
    assert state["last"] == "Cancellation" and levels[-1] == "Critical"
    assert state["route"]["legs"][1]["status"] == "Cancellation"
    backup = state["route"]["alternatives"][0]
    assert backup["legs"][1]["number"] != "10202"
    alerts = api.get("/api/state", headers=headers).json()["alerts"]
    assert alerts[0]["reason"] == "Cancellation"
    assert "Backup train" in alerts[0]["message"]


def test_cancelled_run_stays_excluded_after_switch(api, monkeypatch):
    headers = guest(api)
    j, levels = play(api, monkeypatch, headers, "cancelled-connection")

    state = current(api, headers)
    path = "/api/journeys/" + j["id"]

    cancelled_run = state["route"]["legs"][1]["id"]
    backup = state["route"]["alternatives"][0]

    switched = api.post(
        path + "/switch",
        headers=headers,
        json={"key": backup["key"], "version": state["version"]},
    )

    assert switched.is_success

    updated = current(api, headers)

    assert all(
        leg["id"] != cancelled_run
        for leg in updated["route"]["alternatives"]
        for leg in leg["legs"]
    )


def test_replay_and_history(api, monkeypatch):
    headers = guest(api)
    j, levels = play(api, monkeypatch, headers, "winter-replay")
    state = api.get("/api/state", headers=headers).json()
    assert state["journeys"][0]["replay"]["mode"] == "Replay"
    assert {a["mode"] for a in state["alerts"][:-1]} == {"Replay"}
    history = len(state["journeys"][0]["history"])
    path = "/api/journeys/" + j["id"] + "/replay"
    version = state["journeys"][0]["version"]
    again = api.post(
        path, headers=headers, json={"tape": "history", "version": version}
    )
    assert again.json()["mode"] == "Replay" and again.json()["steps"] == history
    for _ in range(history):
        advance(monkeypatch, main.GAP + 1)
    replayed = current(api, headers)
    assert replayed["last"] == "Recovered" and replayed["replay"]["done"]
    assert len(replayed["history"]) == history  # a replay does not re-record itself
    # A manual update stops a running replay.
    api.post(
        path,
        headers=headers,
        json={"tape": "fog-morning", "version": replayed["version"]},
    )
    v = current(api, headers)["version"]
    manual = {"scenario": {"kind": "Normal"}, "version": v}
    api.post("/api/journeys/" + j["id"] + "/events", headers=headers, json=manual)
    assert current(api, headers)["replay"] is None
    assert (
        api.post(
            path, headers=headers, json={"tape": "nope", "version": v + 1}
        ).status_code
        == 404
    )
    forged = {**manual, "version": v + 1, "replay": "fog-morning"}
    assert (
        api.post(
            "/api/journeys/" + j["id"] + "/events", headers=headers, json=forged
        ).status_code
        == 422
    )


def test_catalog(api):
    tapes = {t["id"]: t for t in api.get("/api/replays").json()}
    assert {"platform-change", "cancelled-connection", "winter-replay"} <= set(tapes)
    assert tapes["winter-replay"]["mode"] == "Replay"
    assert api.get("/api/health").json()["mode"] == "Simulation and replay"


def test_train_day_index(api):
    headers = guest(api)
    owner = main.session(headers["Authorization"])
    j = journey(api, headers)
    assert store.watchers("10101", "2026-12-18") == [(owner, j["id"])]
    assert store.watchers("10202", "2026-12-18") == [(owner, j["id"])]
    state = api.get("/api/state", headers=headers).json()
    path = "/api/journeys/" + j["id"]
    dense = {"scenario": {"kind": "Dense fog"}, "version": 1}
    api.post(path + "/events", headers=headers, json=dense)
    state = api.get("/api/state", headers=headers).json()["journeys"][0]
    alt = state["route"]["alternatives"][0]
    api.post(path + "/switch", headers=headers, json={"key": alt["key"], "version": 2})
    assert store.watchers("10202", "2026-12-18") == []
    new = alt["legs"][1]["number"]
    assert store.watchers(new, alt["legs"][1]["day"]) == [(owner, j["id"])]
    api.delete(path, headers=headers)
    assert store.watchers("10101", "2026-12-18") == []


def test_weather_event_reevaluates_watchers(api, monkeypatch):
    headers = guest(api)
    j = journey(api, headers)
    emitted = []
    monkeypatch.setattr(
        main, "emit", lambda kind, d: emitted.append((kind, d)) or main.handle(kind, d)
    )
    bands = {code: "clear" for code in stations}
    monkeypatch.setattr(live_weather, "bands", lambda day, s: dict(bands))
    main.forecast_check()
    first = [d for k, d in emitted if k == "WeatherForecastUpdated"]
    assert first and set(first[0]["stations"]) == set(stations)
    before = current(api, headers)["version"]
    emitted.clear()
    main.forecast_check()
    assert not emitted  # unchanged bands publish nothing
    bands["CNB"] = "dense"
    main.forecast_check()
    updates = [d for k, d in emitted if k == "WeatherForecastUpdated"]
    assert updates[0]["stations"] == ["CNB"]
    assert main.refresh({"day": "2026-12-18", "stations": ["CNB"]}) == 1
    assert current(api, headers)["version"] > before
    assert main.refresh({"day": "2026-12-18", "stations": ["JP"]}) == 0
    assert j


def test_live_weather_parsing(monkeypatch):
    monkeypatch.setenv("WEATHER_LIVE", "1")
    live_weather.cache.update(expires=0, grid=None)
    hours = [f"2026-12-18T{h:02d}:00" for h in range(24)]

    def get(url, params, **kw):
        n = len(params["latitude"].split(","))
        row = {
            "hourly": {
                "time": hours,
                "visibility": [120.0] * 24,
                "temperature_2m": [9.4] * 24,
            }
        }
        return httpx.Response(200, json=[row] * n, request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx, "get", get)
    from datetime import date

    from backend.rail_relay.engine import conditions, midnight

    w = conditions("CNB", midnight(date(2026, 12, 18)) + 7 * 60)
    assert w == {
        "visibility": 120,
        "temp": 9,
        "condition": "Dense fog",
        "source": "Open-Meteo",
        "time": "2026-12-18T07:00",
    }
    assert live_weather.bands(date(2026, 12, 18), stations)["CNB"] == "dense"
    # Outside the forecast window the sample model fills in, and says so.
    assert conditions("CNB", midnight(date(2027, 3, 1)))["source"] == "Sample"
    live_weather.cache.update(expires=0, grid=None)

    def down(*a, **kw):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(httpx, "get", down)
    assert conditions("CNB", midnight(date(2026, 12, 18)))["source"] == "Sample"
    live_weather.cache.update(expires=0, grid=None)


def test_network_labels_weather_source(api):
    body = api.get("/api/network?day=2026-12-18").json()
    assert body["weatherSource"] == "Sample"
    assert body["weather"]["CNB"][7]["source"] == "Sample"


def test_judge_demo_login(api):
    token = api.post("/api/auth/demo").json()["token"]
    headers = {"Authorization": "Bearer " + token}
    state = api.get("/api/state", headers=headers).json()
    assert state["name"] == "Judge demo"
    assert len(state["journeys"]) == 1
    assert len(state["journeys"][0]["route"]["legs"]) == 2
    other = {"Authorization": "Bearer " + api.post("/api/auth/demo").json()["token"]}
    jid = state["journeys"][0]["id"]
    assert api.delete("/api/journeys/" + jid, headers=other).status_code == 404


def test_cognito_mode(api, monkeypatch):
    import base64
    import json

    import boto3
    from botocore.exceptions import ClientError

    calls = []
    issuer = "https://cognito-idp.ap-south-1.amazonaws.com/pool"

    def mock_token(subject, client="client-id"):
        claims = {
            "iss": issuer,
            "client_id": client,
            "token_use": "access",
            "sub": subject,
        }
        payload = (
            base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
        )
        return f"header.{payload}.signature"

    valid = {mock_token("judge-1"): "judge-1", mock_token("judge-2"): "judge-2"}

    class Cognito:
        def get_user(self, AccessToken):
            calls.append(AccessToken)
            if AccessToken not in valid:
                raise ClientError(
                    {"Error": {"Code": "NotAuthorizedException"}}, "GetUser"
                )
            return {
                "Username": "Judge-One",
                "UserAttributes": [{"Name": "sub", "Value": valid[AccessToken]}],
            }

        def global_sign_out(self, AccessToken):
            calls.append("out")
            del valid[AccessToken]

    monkeypatch.setattr(boto3, "client", lambda service: Cognito())
    monkeypatch.setenv("POOL", "pool")
    monkeypatch.setenv("CLIENT", "client-id")
    monkeypatch.setenv("AWS_REGION", "ap-south-1")
    monkeypatch.setenv("LOGIN_ORIGIN", "https://login.example.com")
    health = api.get("/api/health").json()
    assert health["auth"] == "Cognito"
    assert health["cognito"] == {
        "region": "ap-south-1",
        "client": "client-id",
        "loginOrigin": "https://login.example.com",
    }
    body = {"username": "judge-one", "password": "long-enough-pass"}
    assert api.post("/api/auth/register", json=body).status_code == 400
    assert api.post("/api/auth/login", json=body).status_code == 400
    headers = {"Authorization": "Bearer " + mock_token("judge-1")}
    state = api.get("/api/state", headers=headers).json()
    assert state["name"] == "judge-one"
    saved = journey(api, headers)
    assert (
        api.get("/api/state", headers=headers).json()["journeys"][0]["id"]
        == saved["id"]
    )
    other = {"Authorization": "Bearer " + mock_token("judge-2")}
    assert api.get("/api/state", headers=other).json()["journeys"] == []
    assert (
        api.get(f"/api/journeys/{saved['id']}/risk", headers=other).status_code == 404
    )
    wrong_app = {"Authorization": "Bearer " + mock_token("judge-1", "other-app")}
    assert api.get("/api/state", headers=wrong_app).status_code == 401
    assert (
        api.get("/api/state", headers={"Authorization": "Bearer x.y.z"}).status_code
        == 401
    )
    # Guests and the judge demo still use local sessions in deployed mode.
    assert api.get("/api/state", headers=guest(api)).is_success
    assert api.delete("/api/session", headers=headers).is_success and "out" in calls
    assert api.get("/api/state", headers=headers).status_code == 401


def test_users_cannot_reach_each_others_journeys(api):
    owner, intruder = guest(api), guest(api)
    j = journey(api, owner)
    path = "/api/journeys/" + j["id"]
    event = {"scenario": {"kind": "Dense fog"}, "version": 1}
    assert api.post(path + "/events", headers=owner, json=event).is_success
    alerts = api.get("/api/state", headers=owner).json()["alerts"]
    attempts = [
        api.post(path + "/events", headers=intruder, json={**event, "version": 2}),
        api.post(
            path + "/simulate",
            headers=intruder,
            json={"scenario": event["scenario"], "pref": {}},
        ),
        api.post(
            path + "/switch", headers=intruder, json={"key": j["key"], "version": 2}
        ),
        api.post(
            path + "/replay",
            headers=intruder,
            json={"tape": "fog-morning", "version": 2},
        ),
        api.delete(path, headers=intruder),
    ]
    assert [r.status_code for r in attempts] == [404] * 5
    assert all("Dense fog" not in r.text and j["key"] not in r.text for r in attempts)
    seen = api.get("/api/state", headers=intruder).json()
    assert seen["journeys"] == [] and seen["alerts"] == []
    api.patch("/api/notifications/" + alerts[0]["id"], headers=intruder)
    api.patch("/api/notifications/all", headers=intruder)
    assert not any(
        a["read"] for a in api.get("/api/state", headers=owner).json()["alerts"]
    )
    assert current(api, owner)["version"] == 2
    unauthenticated = api.post(path + "/simulate", json={"scenario": {}, "pref": {}})
    assert unauthenticated.status_code == 401
