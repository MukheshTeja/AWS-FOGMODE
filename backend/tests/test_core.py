from datetime import date, datetime

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from backend.rail_relay import main, provider
from backend.rail_relay.engine import IST, Pref, Query, Scenario, evaluate, search


def trip(**args):
    q = Query(day="2026-12-18", **args)
    return {"key": search(q)[0]["key"], "query": q.model_dump(mode="json")}


@pytest.mark.parametrize(
    "kind,level,margin",
    [
        ("Normal", "Low", 26),
        ("Dense fog", "Critical", -15),
        ("Both delayed", "Low", 27),
        ("Feed lost", "Unknown", None),
        ("Cancellation", "Critical", None),
        ("Diversion", "Critical", None),
        ("Platform change", "Low", 20),
    ],
)
def test_risk(kind, level, margin):
    route = evaluate(trip(), Scenario(kind=kind))
    c = route["risks"][0]
    assert c["level"] == level and c["buffer"] == margin
    for alt in route["alternatives"]:
        assert alt["legs"][1]["number"] != "10202"
        assert all(x["feasible"] for x in alt["risks"])


def test_transfer_and_stale():
    j = trip()
    a, b, c = [
        evaluate(j, Scenario(), Pref(platform=p))["risks"][0]["transfer"]
        for p in ("Same", "Different", "Unknown")
    ]
    assert a < b < c
    assert evaluate(j, Scenario(), Pref(extra=30))["risks"][0]["buffer"] < 0
    assert (
        evaluate(j, Scenario(kind="Missing updates"))["risks"][0]["uncertainty"]
        > evaluate(j, Scenario())["risks"][0]["uncertainty"]
    )
    assert not evaluate(j, Scenario(kind="Feed lost"))["alternatives"]


def test_dates_and_order():
    q = Query(day="2026-12-17", trains=["10707", "10709"], via=["CNB"])
    assert search(q)[0]["legs"][-1]["day"] == "2026-12-18"
    assert search(q.model_copy(update={"day": date(2026, 12, 18)})) == []
    assert not search(q.model_copy(update={"via": ["AGC"]}))
    assert not search(q.model_copy(update={"trains": ["10709", "10707"]}))
    assert (
        len(
            search(
                Query(day=q.day, destination="BSB", trains=["10101", "10202", "10505"])
            )[0]["risks"]
        )
        == 2
    )


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("RAIL_RELAY_DB", str(tmp_path / "test.db"))
    monkeypatch.setattr(main.store, "TABLE", None)
    monkeypatch.delenv("BUS", raising=False)
    monkeypatch.delenv("POOL", raising=False)
    return TestClient(main.app)


def guest(api):
    return {"Authorization": "Bearer " + api.post("/api/auth/guest").json()["token"]}


def test_lifecycle(api):
    a, b = guest(api), guest(api)
    assert api.get("/api/state").status_code == 401
    assert api.post("/api/search", json={"day": "bad"}).status_code == 422
    j = api.post("/api/journeys", headers=a, json=trip()).json()
    path = "/api/journeys/" + j["id"]
    assert api.delete(path, headers=b).status_code == 404
    event = {"version": 1, "scenario": {"kind": "Dense fog"}}
    assert api.post(path + "/events", json=event, headers=b).status_code == 404
    assert (
        api.post(
            path + "/simulate",
            json={"scenario": event["scenario"], "pref": {}},
            headers=a,
        ).json()["risks"][0]["buffer"]
        < 0
    )
    assert api.post(path + "/events", json=event, headers=a).is_success
    assert api.post(path + "/events", json=event, headers=a).status_code == 409

    def state():
        return api.get("/api/state", headers=a).json()

    assert len(state()["alerts"]) == 2
    alt = state()["journeys"][0]["route"]["alternatives"][0]
    assert api.post(
        path + "/switch", headers=a, json={"key": alt["key"], "version": 2}
    ).is_success
    assert state()["journeys"][0]["level"] == "Low"
    assert api.delete(path, headers=a).is_success
    assert not state()["journeys"]


def test_auto_and_missing(api, monkeypatch):
    a = guest(api)
    j = api.post("/api/journeys", headers=a, json=trip()).json()
    path = "/api/journeys/" + j["id"]
    t = main.now()
    api.post(
        path + "/events", json={"scenario": {}, "version": 1, "auto": True}, headers=a
    )
    for i, kind in enumerate(
        ["Dense fog", "Missing updates", "Both delayed", "Recovered"], 1
    ):
        monkeypatch.setattr(main, "now", lambda: t + i * 35)
        main.tick()
        current = api.get("/api/state", headers=a).json()["journeys"][0]
        assert current["last"] == kind
        if i <= 2:
            assert current["lag"] == 41


def test_accounts(api):
    credentials = {"username": "demo-user", "password": "long-local-test"}
    token = api.post("/api/auth/register", json=credentials).json()["token"]
    headers = {"Authorization": "Bearer " + token}
    assert api.patch("/api/preferences", json={"extra": 7}, headers=headers).is_success
    api.delete("/api/session", headers=headers)
    assert api.get("/api/state", headers=headers).status_code == 401
    headers = {
        "Authorization": "Bearer "
        + api.post("/api/auth/login", json=credentials).json()["token"]
    }
    assert api.get("/api/state", headers=headers).json()["preferences"]["extra"] == 7


@pytest.mark.parametrize("kind", ["timeout", "quota", "malformed"])
def test_provider_failure(monkeypatch, kind):
    monkeypatch.setattr(provider, "enabled", lambda: True)
    monkeypatch.setenv("IRCTC_API_KEY", "unit-test")

    def get(*a, **kw):
        if kind == "timeout":
            raise httpx.ReadTimeout("timeout")
        return httpx.Response(
            429 if kind == "quota" else 200,
            json=[],
            request=httpx.Request("GET", "https://example.org"),
        )

    monkeypatch.setattr(httpx, "get", get)
    with pytest.raises(HTTPException) as exc:
        provider.lookup("99999", datetime.now(IST).date())
    assert exc.value.status_code == (429 if kind == "quota" else 502)


def test_eventbridge_and_sns_boundary(api, monkeypatch):
    import json

    import boto3

    calls = []

    class Client:
        def put_events(self, Entries):
            calls.extend(Entries)
            return {"FailedEntryCount": 0}

        def publish(self, **kwargs):
            calls.append(kwargs)

        def put_object(self, **kwargs):
            calls.append(kwargs)

    def envelope(entry):
        return {
            "id": "event-" + str(calls.index(entry)),
            "source": entry["Source"],
            "detail-type": entry["DetailType"],
            "detail": json.loads(entry["Detail"]),
        }

    def bus(kind):
        return [c for c in calls if c.get("DetailType") == kind]

    monkeypatch.setattr(boto3, "client", lambda service: Client())
    monkeypatch.setenv("BUS", "test-bus")
    monkeypatch.setenv("ARCHIVE", "test-bucket")
    monkeypatch.setenv("SNS_TOPIC", "demo-topic")
    headers = guest(api)
    owner = main.session(headers["Authorization"])
    monkeypatch.setenv("SNS_OWNER", owner)
    j = api.post("/api/journeys", headers=headers, json=trip()).json()
    path = "/api/journeys/" + j["id"] + "/events"
    result = api.post(
        path, headers=headers, json={"scenario": {"kind": "Dense fog"}, "version": 1}
    )
    assert result.json() == {"queued": True}
    status = envelope(bus("TrainStatusUpdated")[0])
    main.worker(status, None)
    main.worker(status, None)  # a redelivered event is ignored by its version
    archived = [c for c in calls if "Bucket" in c]
    assert owner.encode() not in archived[0]["Body"]
    assert len(bus("ConnectionRiskChanged")) == 1
    assert bus("ConnectionRiskChanged")[0]["Detail"].count("Critical")
    requested = bus("NotificationRequested")
    assert len(requested) == 1
    assert not [c for c in calls if "TopicArn" in c]  # email waits for the worker
    main.worker(envelope(requested[0]), None)
    main.worker(envelope(requested[0]), None)  # delivered once per alert
    assert len([c for c in calls if "TopicArn" in c]) == 1
    alerts = api.get("/api/state", headers=headers).json()["alerts"]
    assert alerts[0]["delivery"] == "Sent"
    monkeypatch.setenv("SNS_OWNER", "another-owner")
    assert main.process(
        owner, j["id"], main.Event(version=2, scenario=Scenario(kind="Cancellation"))
    )
    for entry in bus("NotificationRequested")[1:]:
        main.worker(envelope(entry), None)
    assert len([c for c in calls if "TopicArn" in c]) == 1
