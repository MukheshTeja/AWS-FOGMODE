"""What-if simulator, Monte Carlo chance, festivals, ETA estimates and new endpoints."""

from datetime import date, datetime, timedelta, timezone

from backend.rail_relay import chance, eta, festivals, places
from backend.rail_relay import provider as p
from backend.tests.test_core import guest
from backend.tests.test_pipeline import api, journey  # noqa: F401


def test_chance_is_monotonic_and_bounded():
    roomy = chance.simulate(60, 10, 25, 6)
    tight = chance.simulate(10, 10, 25, 6)
    missed = chance.simulate(-30, 10, 25, 6)
    assert 0 <= missed["chance"] < tight["chance"] < roomy["chance"] <= 100
    assert roomy["low"] <= roomy["likely"] <= roomy["high"]
    assert chance.simulate(None, 10, 25, 6) is None


def test_chance_is_repeatable():
    assert chance.simulate(20, 8, 20, 5) == chance.simulate(20, 8, 20, 5)


def plan(arrival="10:00", departure="10:45", **change):
    return {
        "plan": {
            "arrival": arrival,
            "departure": departure,
            "platform": "Different",
            "profile": "Standard",
        },
        "change": change,
    }


def test_what_if_needs_no_session(api):  # noqa: F811
    body = api.post("/api/what-if", json=plan()).json()
    assert body["baseline"]["chance"] == body["changed"]["chance"]
    assert body["reasons"] == []


def test_what_if_delay_lowers_chance(api):  # noqa: F811
    body = api.post("/api/what-if", json=plan(firstLate=40, fog="Dense fog")).json()
    assert body["changed"]["chance"] < body["baseline"]["chance"]
    assert body["reasons"]


def test_what_if_crosses_midnight(api):  # noqa: F811
    body = api.post("/api/what-if", json=plan("23:40", "00:30")).json()
    assert body["baseline"]["wait"] == 50


def test_what_if_cancelled(api):  # noqa: F811
    body = api.post("/api/what-if", json=plan(cancelled=True)).json()
    assert body["changed"]["chance"] == 0


def test_what_if_rejects_bad_input(api):  # noqa: F811
    assert api.post("/api/what-if", json=plan(firstLate=999)).status_code == 422
    assert api.post("/api/what-if", json=plan("25:00")).status_code == 422


def test_festival_windows():
    assert [f["name"] for f in festivals.around(date(2027, 10, 27))] == ["Diwali"]
    assert festivals.around(date(2027, 6, 10)) == []


def test_festival_endpoint(api):  # noqa: F811
    assert api.get("/api/festivals?day=2027-03-21").json()[0]["name"] == "Holi"


def report(status, stops, delay=None, updated=None):
    return p.Report(
        trainNumber="12345",
        trainName="Fixture",
        currentLocation=stops[0][0],
        locationStatus=status,
        currentDelayMin=delay,
        lastUpdated=None,
        updatedAt=updated,
        totalDistanceKm=None,
        totalHalts=None,
        stops=[
            p.Halt(
                stationName=name,
                day=1,
                date=None,
                arrives=None,
                departs=None,
                delayMin=late,
                status=state,
                distanceKm=km,
                platform=None,
            )
            for name, state, late, km in stops
        ],
    )


def test_expected_delay_ranges():
    r = report(
        "departed from A",
        [("A", "passed", 40, 0), ("B", "current", 45, 100), ("C", "upcoming", 0, 600)],
        delay=45,
    )
    rows = eta.expected(r)
    assert [x["kind"] for x in rows] == ["Reported", "Reported", "Expected"]
    last = rows[-1]
    assert last["low"] <= last["delay"] <= last["high"]
    assert last["delay"] <= 45


def test_service_status_and_staleness():
    old = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    r = report("Cancelled", [("A", "upcoming", 0, 0)], updated=old)
    assert eta.service_status(r) == "Cancelled"
    assert eta.report_age(r) >= 119
    assert (
        eta.service_status(report("Diverted via X", [("A", None, 0, 0)])) == "Diverted"
    )
    assert (
        eta.service_status(report("yet to start", [("A", None, 0, 0)])) == "Not started"
    )


def test_fog_hint():
    assert places.fog_hint(9, 8.5, 3, 97, 10) == "Fog likely"
    assert places.fog_hint(20, 10, 15, 50, 0) is None
    assert places.fog_hint(None, 8, 3, 97, 10) is None


def test_journey_read_endpoints(api):  # noqa: F811
    headers = guest(api)
    j = journey(api, headers)
    risk = api.get(f"/api/journeys/{j['id']}/risk", headers=headers).json()
    assert "risks" in risk and "weakest" in risk
    assert isinstance(
        api.get(f"/api/journeys/{j['id']}/alternatives", headers=headers).json(), list
    )
    weather = api.get(f"/api/weather/routes/{j['id']}", headers=headers).json()
    assert weather and {"train", "code", "weather"} <= set(weather[0])
    assert api.get("/api/journeys/nope/risk", headers=headers).status_code == 404


def test_notifications_need_session(api):  # noqa: F811
    assert api.get("/api/notifications").status_code == 401
    headers = guest(api)
    assert api.get("/api/notifications", headers=headers).json() == []
