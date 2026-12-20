import asyncio
import base64
import datetime
import hashlib
import json
import logging
import os
import secrets
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from mangum import Mangum
from pydantic import Field

from . import eta, festivals, live_weather, places, provider, replay, store, whatif
from .engine import (
    IST,
    Pref,
    Query,
    Scenario,
    Strict,
    conditions,
    evaluate,
    instance,
    midnight,
    profiles,
    search,
    services,
    stations,
)


def now():
    return int(time.time())


def uid():
    return secrets.token_hex(12)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


DEMO_EVENT_SOURCE = "rail-relay.demo"


def cognito():
    return os.getenv("POOL") and os.getenv("CLIENT")


def demo_enabled():
    return os.getenv("RAIL_RELAY_DEMO", os.getenv("FOG_DEMO")) == "1"


def public_demo_enabled():
    return demo_enabled() and os.getenv("RAIL_RELAY_PUBLIC_DEMO", "1") == "1"


def require_demo():
    if not demo_enabled():
        raise HTTPException(404, "Demo features are disabled.")


def workspace(owner, name=None, expires=None):
    if store.read(owner)[0]:
        return
    data = {
        "name": name,
        "preferences": Settings().model_dump(),
        "journeys": {},
        "alerts": [],
    }
    if expires:
        data["expires"] = expires
    try:
        store.save(owner, 0, data)
    except HTTPException as error:
        if error.status_code != 409:
            raise


def cognito_owner(token):
    """Validate a Cognito access token with GetUser and map it to the user's workspace."""
    import boto3
    from botocore.exceptions import ClientError

    # GetUser authenticates the token. These checks restrict it to this app and pool.
    _, payload, _ = token.split(".")
    try:
        claims = json.loads(
            base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
        )
    except (ValueError, UnicodeError):
        raise HTTPException(401, "Session expired") from None
    issuer = f"https://cognito-idp.{os.environ['AWS_REGION']}.amazonaws.com/{os.environ['POOL']}"
    if not isinstance(claims, dict) or (
        claims.get("iss"),
        claims.get("client_id"),
        claims.get("token_use"),
    ) != (issuer, os.environ["CLIENT"], "access"):
        raise HTTPException(401, "Session expired")

    try:
        user = boto3.client("cognito-idp").get_user(AccessToken=token)
    except ClientError as error:
        if error.response["Error"]["Code"] in (
            "NotAuthorizedException",
            "UserNotFoundException",
        ):
            raise HTTPException(401, "Session expired") from None
        raise HTTPException(503, "Sign-in service unavailable. Try again.") from None
    attributes = {
        attribute["Name"]: attribute["Value"] for attribute in user["UserAttributes"]
    }
    subject = attributes.get("sub")
    if not subject or subject != claims.get("sub"):
        raise HTTPException(401, "Session expired")
    name = user["Username"].lower()
    owner = "user:" + digest(issuer + "/" + subject)
    workspace(owner, name)
    return owner


def session(authorization: str = Header("")):
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in again")
    token = authorization[7:]
    if cognito() and token.count(".") == 2:
        return cognito_owner(token)
    _, s = store.read("token:" + digest(token))
    if s.get("expires", 0) <= now():
        raise HTTPException(401, "Session expired")
    return s["owner"]


async def clock():
    while True:
        await asyncio.sleep(5)
        try:
            await asyncio.to_thread(tick)
        except Exception:
            logging.exception("Scheduler failed")


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(clock())
    yield
    task.cancel()


app = FastAPI(title="Rail Relay", lifespan=lifespan)
app.include_router(provider.router, dependencies=[Depends(session)])
app.include_router(whatif.router)
handler = Mangum(app, lifespan="off")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("WEB_ORIGIN", "http://localhost:5173").split(","),
    allow_methods=["GET", "POST", "DELETE", "PATCH"],
    allow_headers=["Authorization", "Content-Type"],
    # Let browsers reuse CORS preflight answers instead of repeating them.
    max_age=7200,
)


@app.exception_handler(RequestValidationError)
async def invalid(request, error):
    return JSONResponse(status_code=422, content={"detail": error.errors()[0]["msg"]})


attempts = defaultdict(deque)


class Auth(Strict):
    username: str = Field(pattern=r"^[a-zA-Z0-9._-]{3,32}$")
    password: str = Field(min_length=10, max_length=100)


def throttle(request):
    recent = attempts[request.client.host if request.client else "api"]
    while recent and recent[0] < now() - 60:
        recent.popleft()
    if len(recent) >= 12:
        raise HTTPException(429, "Wait a minute before trying again")
    recent.append(now())


def demo_workspace(owner, expires):
    """An isolated, pre-filled workspace so judges see a monitored transfer at once."""
    workspace(owner, "Judge demo", expires)
    rev, data = store.read(owner)
    day = datetime.datetime.now(IST).date()
    while day.weekday() not in services["10202"]["days"]:
        day += datetime.timedelta(days=1)
    q = Query(day=day, trains=["10101", "10202"], via=["CNB"])
    routes = search(q)
    if routes:
        j = new_journey(routes[0]["key"], q)
        data["journeys"][j["id"]] = j
        record(data, j, "Monitoring started")
        commit(owner, rev, data)
        watch(owner, j)


@app.post("/api/auth/{mode}")
def auth(mode: str, request: Request, body: Auth | None = None):
    name = None
    owner = "guest:" + uid()
    if mode == "demo":
        require_demo()
        throttle(request)
        owner = "demo:" + uid()
    elif mode != "guest":
        if cognito():
            raise HTTPException(400, "Continue to the secure sign-in page")
        if not body or mode not in ("login", "register"):
            raise HTTPException(400, "Enter account details")
        throttle(request)
        name = body.username.lower()
        owner = "user:" + digest(name)
        key = "auth:" + digest(name)
        rev, user = store.read(key)
        salt = user.get("salt", uid())
        password = hashlib.scrypt(
            body.password.encode(), salt=salt.encode(), n=2**14, r=8, p=1
        ).hex()
        if mode == "register":
            if rev:
                raise HTTPException(409, "Username unavailable")
            store.save(key, 0, {"salt": salt, "password": password})
        elif not secrets.compare_digest(password, user.get("password", "")):
            raise HTTPException(401, "Check username and password")
    token = secrets.token_urlsafe(32)
    expires = now() + 86400
    store.save("token:" + digest(token), 0, {"owner": owner, "expires": expires})
    if mode == "demo":
        demo_workspace(owner, expires)
    else:
        workspace(owner, name, None if name else expires)
    return {"token": token}


@app.delete("/api/session")
def logout(authorization: str = Header(...), owner=Depends(session)):
    token = authorization[7:]
    if cognito() and token.count(".") == 2:
        import boto3

        boto3.client("cognito-idp").global_sign_out(AccessToken=token)
        return {"ok": True}
    key = "token:" + digest(token)
    store.save(key, store.read(key)[0], {"expires": now()})
    return {"ok": True}


class Settings(Pref):
    alerts: bool = True


class Create(Strict):
    query: Query
    key: str = Field(max_length=240)


class Preview(Strict):
    scenario: Scenario
    pref: Pref


class Switch(Strict):
    key: str = Field(max_length=240)
    version: int


class Event(Strict):
    scenario: Scenario
    version: int
    auto: bool = False
    replay: str | None = Field(None, max_length=40)
    step: int = Field(0, ge=0, le=40)


class Play(Strict):
    tape: str = Field(max_length=40)
    version: int


GAP = int(os.getenv("REPLAY_GAP", "30"))


@app.get("/api/health")
def health():
    return {
        "mode": "Simulation and replay" if public_demo_enabled() else "Live sources",
        "model": "trend-v1",
        "weather": (
            "Open-Meteo"
            if live_weather.enabled()
            else "Sample"
            if public_demo_enabled()
            else "Unavailable"
        ),
        "auth": "Cognito" if cognito() else "Local",
        # Public identifiers the browser needs to sign in to Cognito directly.
        "cognito": {
            "region": os.getenv("AWS_REGION", ""),
            "client": os.environ["CLIENT"],
            "loginOrigin": os.getenv("LOGIN_ORIGIN"),
        }
        if cognito()
        else None,
    }


@app.get("/api/replays", dependencies=[Depends(require_demo)])
def tapes():
    return replay.catalog()


@app.get("/api/network")
def network(day: datetime.date | None = None):
    day = day or datetime.datetime.now(IST).date()
    if not 2000 <= day.year <= 2099:
        raise HTTPException(422, "Unsupported date")
    demo = public_demo_enabled()
    events = (
        [
            {
                "title": title,
                "code": code,
                "severity": severity,
                "category": category,
                "start": midnight(day) + start,
                "end": midnight(day) + end,
            }
            for title, code, severity, category, start, end in [
                ("Low visibility near Kanpur", "CNB", "High", "Weather", 300, 690),
                (
                    "Footbridge maintenance",
                    "PRYJ",
                    "Moderate",
                    "Maintenance",
                    830,
                    1000,
                ),
                ("Platform works complete", "JP", "Low", "Maintenance", 0, 60),
                ("Morning mist", "ALJN", "Moderate", "Weather", 240, 550),
            ]
        ]
        if demo
        else []
    )
    grid = {
        code: [
            conditions(code, midnight(day) + h * 60)
            if demo
            else live_weather.at(code, midnight(day) + h * 60, stations)
            for h in range(24)
        ]
        for code in stations
    }
    sources = {w["source"] for hours in grid.values() for w in hours if w is not None}
    return {
        "demo": demo,
        "live": provider.enabled(),
        "day": day,
        "stations": stations,
        "profiles": profiles,
        "services": services if demo else {},
        "weather": grid,
        "weatherSource": sources.pop()
        if len(sources) == 1
        else "Mixed"
        if sources
        else "Unavailable",
        "weatherUpdated": live_weather.updated(),
        "events": events,
        "updated": now(),
    }


class Place(Strict):
    code: str = Field(pattern=r"^[A-Z0-9]{1,6}$")
    name: str = Field(min_length=2, max_length=60)


class Places(Strict):
    stations: list[Place] = Field(min_length=1, max_length=3)


@app.post("/api/places")
def add_places(body: Places, owner=Depends(session)):
    """Remember stations from a search or a booked connection for the weather page."""
    found = [
        s
        for p in body.stations
        if (s := places.geocode(p.code, p.name, stations)) is not None
    ]
    if found:
        rev, data = store.read(owner)
        data["places"] = places.remember(data.get("places", []), found)
        store.save(owner, rev, data)
    return {"saved": [s["code"] for s in found]}


@app.get("/api/weather/stations")
def station_weather(day: datetime.date | None = None, owner=Depends(session)):
    """Hourly visibility for the traveller's own stations, then major stations."""
    day = day or datetime.datetime.now(IST).date()
    if not 2000 <= day.year <= 2099:
        raise HTTPException(422, "Unsupported date")
    _, data = store.read(owner)
    personal = list(data.get("places", []))
    if public_demo_enabled():
        seen = {p["code"] for p in personal}
        for j in reversed(data.get("journeys", {}).values()):
            for code in [
                j["query"]["origin"],
                *j["query"]["via"],
                j["query"]["destination"],
            ]:
                if code in stations and code not in seen:
                    seen.add(code)
                    personal.append({"code": code, **stations[code]})
        personal = personal[: places.PERSONAL_LIMIT]
    codes = {p["code"] for p in personal}
    defaults = [{"code": c, **s} for c, s in places.MAJOR.items() if c not in codes][
        : places.DEFAULT_COUNT
    ]
    chosen = [
        {
            "code": p["code"],
            "name": p["name"],
            "lat": p["lat"],
            "lon": p["lon"],
            "personal": True,
        }
        for p in personal
    ] + [{**s, "personal": False} for s in defaults]
    points = {s["code"]: (round(s["lat"], 3), round(s["lon"], 3)) for s in chosen}
    grids = places.hourly(list(set(points.values())))
    weather = {}
    for s in chosen:
        hours = places.day_hours(grids.get(points[s["code"]]), day)
        if public_demo_enabled() and s["code"] in stations and not any(hours):
            hours = [conditions(s["code"], midnight(day) + h * 60) for h in range(24)]
        weather[s["code"]] = hours
    sources = {w["source"] for hours in weather.values() for w in hours if w}
    return {
        "day": day,
        "stations": chosen,
        "weather": weather,
        "weatherSource": sources.pop()
        if len(sources) == 1
        else "Mixed"
        if sources
        else "Unavailable",
        "updated": now(),
    }


# --- Live connections the traveller asked Rail Relay to watch ---------------
CHECK_EVERY = 15 * 60
TRIP_LIMIT = 12


def chance_level(chance):
    if chance is None:
        return "Unknown"
    return (
        "Low"
        if chance >= 85
        else "Moderate"
        if chance >= 55
        else "High"
        if chance >= 25
        else "Critical"
    )


def summarise(result):
    """The few numbers a trip card and an alert need from a connection check."""
    risk = result["risk"]
    live = risk["wait"] is not None
    estimate = result.get("estimate")
    chance = risk.get("chance") if live else (estimate or {}).get("chance")
    margin = risk["buffer"] if live else result["scheduledBuffer"]
    return {
        "live": live,
        "chance": chance,
        "margin": margin,
        "level": risk["level"] if live else chance_level(chance),
        "walk": risk["transfer"],
        "platform": risk["platform"],
        "arrival": result["inbound"]["eta"] or result["inbound"]["scheduled"],
        "departure": result["outbound"]["eta"] or result["outbound"]["scheduled"],
        "sources": [result["inbound"]["source"], result["outbound"]["source"]],
        "weather": result.get("weather"),
    }


def trip_alert(data, t, reason, message, level):
    if not data["preferences"].get("alerts", True):
        return None
    alert = {
        "id": uid(),
        "journey": t["id"],
        "reason": reason,
        "level": level,
        "at": now(),
        "read": False,
        "message": message,
        "channel": "In-app",
        "delivery": "Stored",
        "mode": "Live",
    }
    data["alerts"].insert(0, alert)
    del data["alerts"][60:]
    return alert


def check_trip(data, t, first=False):
    """Re-check one watched connection and raise an alert when it changes."""
    q = provider.Transfer(
        first=t["first"],
        second=t["second"],
        firstDay=t["firstDay"],
        secondDay=t["secondDay"],
        station=t["station"],
        preferences=Pref(**t["preferences"]),
    )
    t["checkedAt"] = now()
    try:
        result = provider.connection(q)
    except HTTPException as error:
        if first:
            raise
        t["error"] = error.detail
        t["due"] = now() + CHECK_EVERY
        return None
    t["error"] = None
    s = summarise(result)
    old = t.get("summary")
    name = result["stationName"]
    t.update(
        stationName=name.title() if name.isupper() else name,
        summary=s,
        level=s["level"],
        result=result,
    )
    t.setdefault("history", []).append(
        {"at": now(), "margin": s["margin"], "chance": s["chance"], "live": s["live"]}
    )
    del t["history"][:-40]
    # Stop watching an hour after the second train leaves.
    t["due"] = None if s["departure"] * 60 < now() - 3600 else now() + CHECK_EVERY
    where = f"at {t['stationName']}"
    if first:
        return trip_alert(
            data,
            t,
            "Watching your connection",
            f"We'll check {t['first']} and {t['second']} {where} and tell you when the change gets riskier.",
            s["level"],
        )
    if old and old["level"] != s["level"]:
        better = ["Critical", "High", "Moderate", "Low"].index(s["level"]) > [
            "Critical",
            "High",
            "Moderate",
            "Low",
            "Unknown",
        ].index(old["level"])
        return trip_alert(
            data,
            t,
            "Connection looks better" if better else f"{s['level']} risk {where}",
            (
                f"You now have about {s['margin']} min after walking."
                if s["margin"] is not None
                else "Train times are unconfirmed."
            )
            + (
                ""
                if better or s["level"] in ("Low", "Moderate")
                else " Look at a later train now."
            ),
            s["level"],
        )
    if old and old["live"] and not s["live"]:
        return trip_alert(
            data,
            t,
            "Live updates stopped",
            "We can't confirm train positions right now, so this check uses the timetable. Confirm on NTES.",
            s["level"],
        )
    if (
        old
        and s["margin"] is not None
        and old["margin"] is not None
        and abs(s["margin"] - old["margin"]) >= 10
    ):
        return trip_alert(
            data,
            t,
            "Your time to change moved",
            f"It was {old['margin']} min, now it's {s['margin']} min after walking.",
            s["level"],
        )
    return None


class Watch(Strict):
    first: str = Field(pattern=r"^[0-9]{5}$")
    second: str = Field(pattern=r"^[0-9]{5}$")
    firstDay: datetime.date
    secondDay: datetime.date
    station: str = Field(pattern=r"^[A-Z0-9]{1,6}$")
    preferences: Pref = Field(default_factory=Pref)


@app.get("/api/trips")
def list_trips(owner=Depends(session)):
    _, data = store.read(owner)
    return list(reversed(data.get("trips", {}).values()))


@app.post("/api/trips")
def watch_trip(body: Watch, owner=Depends(session)):
    rev, data = store.read(owner)
    trips = data.setdefault("trips", {})
    if len(trips) >= TRIP_LIMIT:
        raise HTTPException(400, "Remove a saved journey before adding another")
    same = next(
        (
            t
            for t in trips.values()
            if (t["first"], t["second"], t["firstDay"], t["station"])
            == (body.first, body.second, body.firstDay.isoformat(), body.station)
        ),
        None,
    )
    if same:
        return same
    t = {
        "id": uid(),
        **body.model_dump(mode="json"),
        "created": now(),
    }
    check_trip(data, t, first=True)
    trips[t["id"]] = t
    commit(owner, rev, data)
    return t


@app.post("/api/trips/{tid}/check")
def recheck_trip(tid: str, owner=Depends(session)):
    rev, data = store.read(owner)
    t = data.get("trips", {}).get(tid)
    if not t:
        raise HTTPException(404, "Journey not found")
    if now() - t.get("checkedAt", 0) >= 60:
        check_trip(data, t)
        commit(owner, rev, data)
    return t


@app.delete("/api/trips/{tid}")
def forget_trip(tid: str, owner=Depends(session)):
    rev, data = store.read(owner)
    if tid not in data.get("trips", {}):
        raise HTTPException(404, "Journey not found")
    del data["trips"][tid]
    data["alerts"] = [a for a in data["alerts"] if a["journey"] != tid]
    commit(owner, rev, data)
    return {"ok": True}


@app.get("/api/notifications")
def notifications(owner=Depends(session)):
    return state(owner)["alerts"]


def trip_tick():
    """Background checks for watched live connections that are due."""
    for owner in store.due_keys(now()):
        rev, data = store.read(owner)
        changed = False
        for t in data.get("trips", {}).values():
            if t.get("due") and t["due"] <= now():
                try:
                    check_trip(data, t)
                except Exception:
                    logging.exception("Trip check failed")
                    t.update(error="Check failed", due=now() + CHECK_EVERY)
                changed = True
        if changed:
            try:
                commit(owner, rev, data)
            except HTTPException:
                pass  # the traveller changed something; the next tick retries


@app.get("/api/festivals")
def festival_rush(day: datetime.date):
    return festivals.around(day)


@app.get("/api/live/{number}")
def live(number: str, day: datetime.date, owner=Depends(session)):
    report = provider.lookup(number, day)
    age = eta.report_age(report)
    return {
        **report.model_dump(),
        "service": eta.service_status(report),
        "position": eta.position(report),
        "ageMin": age,
        "stale": age is not None and age > 60,
        "expected": eta.expected(report),
    }


@app.get("/api/train/{number}", dependencies=[Depends(require_demo)])
def train(number: str, day: datetime.date):
    if (
        number not in services
        or not 2000 <= day.year <= 2099
        or day.weekday() not in services[number]["days"]
    ):
        raise HTTPException(404, "No service on this date")
    return instance(number, day)


@app.post("/api/search", dependencies=[Depends(require_demo)])
def find(q: Query):
    return search(q)


def get(data, jid):
    if jid not in data["journeys"]:
        raise HTTPException(404, "Journey not found")
    return data["journeys"][jid]


def commit(owner, rev, data):
    data["due"] = min(
        [
            *(j["due"] for j in data["journeys"].values() if j.get("due")),
            *(t["due"] for t in data.get("trips", {}).values() if t.get("due")),
        ],
        default=None,
    )
    store.save(owner, rev, data)


def record(data, j, reason=None):
    result = evaluate(j)
    r = result["risks"][result["weakest"]] if result["risks"] else None
    level = r["level"] if r else "Direct"
    lag = result["legs"][0]["end"]["delay"]
    kind = j["scenario"]["kind"]
    old = j.get("level")
    if not reason:
        if (
            kind
            in (
                "Cancellation",
                "Diversion",
                "Platform change",
                "Missing updates",
                "Feed lost",
            )
            and kind != j["last"]
        ):
            reason = kind
        elif level != old:
            reason = (
                "Connection recovered"
                if level == "Low" and old != "Direct"
                else f"{level} connection risk"
            )
        elif (
            lag is not None
            and abs(lag - (j.get("lag") or 0)) >= 10
            and now() - j.get("alert_at", 0) >= 60
        ):
            reason = "Delay changed"
    j.update(
        version=j["version"] + 1,
        updated=now(),
        level=level,
        last=kind,
        lag=lag,
        buffer=r["buffer"] if r else None,
    )
    if reason and data["preferences"]["alerts"]:
        j["alert_at"] = now()
        message = r["action"] if r else "Track the scheduled stops."
        if result["alternatives"] and level in ("High", "Critical"):
            message += (
                " Backup train "
                + result["alternatives"][0]["legs"][result["weakest"] + 1]["number"]
                + "."
            )
        data["alerts"].insert(
            0,
            {
                "id": uid(),
                "journey": j["id"],
                "reason": reason,
                "level": level,
                "at": now(),
                "read": False,
                "message": message,
                "channel": "In-app",
                "delivery": "Stored",
                "mode": (j.get("replay") or {}).get("mode", "Simulation"),
            },
        )
        del data["alerts"][60:]
        return data["alerts"][0]


@app.get("/api/state")
def state(owner=Depends(session)):
    _, data = store.read(owner)
    trips = list(reversed(data.get("trips", {}).values()))
    if not demo_enabled():
        # Alerts about simulated journeys stay hidden outside demo mode.
        ids = {t["id"] for t in trips}
        alerts = [a for a in data.get("alerts", []) if a["journey"] in ids]
        return {**data, "journeys": [], "trips": trips, "alerts": alerts}
    return {
        **data,
        "trips": trips,
        "journeys": [
            {**j, "route": evaluate(j)} for j in reversed(data["journeys"].values())
        ],
    }


def runs(key):
    """Train runs ("number@day") in a route key."""
    return [part.split(":")[0] for part in key.split("|")] if key else []


def watch(owner, j, old_key=None):
    """Keep the train/date index in step so weather and train events find journeys."""
    for run in set(runs(old_key)) - set(runs(j["key"])):
        store.unwatch(owner, j["id"], *run.split("@"))
    for run in runs(j["key"]):
        store.watch(owner, j["id"], *run.split("@"))


def new_journey(key, q):
    return {
        "id": uid(),
        "key": key,
        "query": q.model_dump(mode="json"),
        "scenario": Scenario().model_dump(),
        "version": 0,
    }


@app.post("/api/journeys", dependencies=[Depends(require_demo)])
def create(body: Create, owner=Depends(session)):
    rev, data = store.read(owner)
    if len(data["journeys"]) >= 12:
        raise HTTPException(400, "Remove a journey before adding another")
    if not any(r["key"] == body.key for r in search(body.query)):
        raise HTTPException(422, "Search again for an available route")
    j = new_journey(body.key, body.query)
    data["journeys"][j["id"]] = j
    record(data, j, "Monitoring started")
    commit(owner, rev, data)
    watch(owner, j)
    return j


@app.delete("/api/journeys/{jid}")
def delete(jid: str, owner=Depends(session)):
    rev, data = store.read(owner)
    j = get(data, jid)
    del data["journeys"][jid]
    data["alerts"] = [a for a in data["alerts"] if a["journey"] != jid]
    commit(owner, rev, data)
    for run in runs(j["key"]):
        store.unwatch(owner, jid, *run.split("@"))
    return {"ok": True}


@app.get("/api/journeys/{jid}/risk", dependencies=[Depends(require_demo)])
def journey_risk(jid: str, owner=Depends(session)):
    route = evaluate(get(store.read(owner)[1], jid))
    return {"risks": route["risks"], "weakest": route["weakest"]}


@app.get("/api/journeys/{jid}/alternatives", dependencies=[Depends(require_demo)])
def journey_alternatives(jid: str, owner=Depends(session)):
    return evaluate(get(store.read(owner)[1], jid))["alternatives"]


@app.get("/api/weather/routes/{jid}", dependencies=[Depends(require_demo)])
def route_weather(jid: str, owner=Depends(session)):
    route = evaluate(get(store.read(owner)[1], jid))
    return [
        {"train": leg["number"], "code": stop["code"], "weather": stop["weather"]}
        for leg in route["legs"]
        for stop in leg["stops"]
    ]


@app.post("/api/journeys/{jid}/simulate", dependencies=[Depends(require_demo)])
def preview(jid: str, body: Preview, owner=Depends(session)):
    return evaluate(get(store.read(owner)[1], jid), body.scenario, body.pref)


@app.post("/api/journeys/{jid}/switch", dependencies=[Depends(require_demo)])
def switch(jid: str, body: Switch, owner=Depends(session)):
    rev, data = store.read(owner)
    j = get(data, jid)
    if body.version != j["version"] or body.key not in [
        r["key"] for r in evaluate(j)["alternatives"]
    ]:
        raise HTTPException(409, "Recheck alternatives")
    old = j["key"]
    j.update(key=body.key, due=None, replay=None)
    if j["scenario"]["kind"] in (
        "Cancellation",
        "Diversion",
        "Platform change",
        "Both delayed",
    ):
        j["scenario"]["kind"] = (
            "Dense fog" if j["scenario"]["kind"] == "Both delayed" else "Normal"
        )
    j["scenario"]["second"] = 0
    record(data, j, "Monitoring switched")
    commit(owner, rev, data)
    watch(owner, j, old)
    return j


@app.patch("/api/preferences")
def preferences(p: Settings, owner=Depends(session)):
    rev, data = store.read(owner)
    data["preferences"] = p.model_dump()
    if demo_enabled():
        for j in data["journeys"].values():
            j["query"].update(p.model_dump(exclude={"alerts"}))
            record(data, j)
    commit(owner, rev, data)
    return p


@app.patch("/api/notifications/{aid}")
def ack(aid: str, owner=Depends(session)):
    rev, data = store.read(owner)
    for a in data["alerts"]:
        if a["id"] == aid or aid == "all":
            a["read"] = True
    commit(owner, rev, data)
    return {"ok": True}


def process(owner, jid, body):
    rev, data = store.read(owner)
    if not data or jid not in data["journeys"]:
        return False
    j = get(data, jid)
    if j["version"] != body.version:
        return False
    tape = j.get("replay") or {}
    if body.replay and (
        tape.get("tape") != body.replay
        or tape.get("step") != body.step
        or tape.get("done")
    ):
        return False  # a duplicate or a step from a replay that was stopped
    previous = Scenario(**j["scenario"])
    old = j.get("level")

    # Preserve the identity of a cancelled train run across scenario resets.
    if body.scenario.kind == "Cancellation":
        parts = j["key"].split("|")
        if len(parts) > 1:
            cancelled_run = parts[1].split(":")[0]
            cancelled_runs = j.setdefault("cancelled_runs", [])
            if cancelled_run not in cancelled_runs:
                cancelled_runs.append(cancelled_run)

    j["scenario"] = body.scenario.model_dump()
    if body.scenario.kind in ("Missing updates", "Feed lost"):
        # Keep the last report as the baseline while uncertainty grows.
        j["scenario"]["first"] = previous.first + (
            38 if previous.kind in ("Dense fog", "Both delayed") else 0
        )
        j["scenario"]["first"] = min(180, j["scenario"]["first"])
    if body.replay:
        tape["step"] = body.step + 1
        tape["done"] = tape["step"] >= len(tape["steps"])
        j["due"] = None if tape["done"] else now() + GAP
    elif body.auto:
        steps, mode, title = replay.steps("fog-morning", j)
        j["replay"] = {
            "tape": "fog-morning",
            "mode": mode,
            "title": title,
            "steps": steps,
            "step": 0,
            "done": False,
        }
        j["due"] = now() + GAP
    else:
        j["replay"] = None
        j["due"] = None
    if body.replay != "history":
        j.setdefault("history", []).append({"at": now(), "scenario": j["scenario"]})
        del j["history"][:-30]
    alert = record(data, j)
    commit(owner, rev, data)
    logging.info("Evaluated %s version %d risk %s", jid, j["version"], j["level"])
    follow_up(owner, j, old, alert)
    return True


def follow_up(owner, j, old, alert):
    """Publish the domain events that follow a re-evaluation."""
    mode = (j.get("replay") or {}).get("mode", "Simulation")
    if j["level"] != old:
        emit(
            "ConnectionRiskChanged",
            {
                "owner": owner,
                "jid": j["id"],
                "from": old,
                "to": j["level"],
                "version": j["version"],
                "mode": mode,
            },
        )
    if alert:
        emit(
            "NotificationRequested",
            {
                "owner": owner,
                "jid": j["id"],
                "alert": alert["id"],
                "level": alert["level"],
                "reason": alert["reason"],
                "message": alert["message"],
                "mode": mode,
            },
        )


def emit(kind, detail):
    """Put a follow-on event on the bus, or handle it in-process locally."""
    if not os.getenv("BUS"):
        handle(kind, detail)
        return
    import boto3

    try:
        result = boto3.client("events").put_events(
            Entries=[
                {
                    "EventBusName": os.environ["BUS"],
                    "Source": DEMO_EVENT_SOURCE,
                    "DetailType": kind,
                    "Detail": json.dumps(detail),
                }
            ]
        )
        if result["FailedEntryCount"]:
            logging.error("Could not publish %s", kind)
    except Exception:
        # The state change is already committed; a lost follow-on event only
        # delays an email or a metric, so never fail the request for it.
        logging.exception("Could not publish %s", kind)


def deliver(d):
    """NotificationRequested: email the single consenting demo owner, once per alert."""
    if not (os.getenv("SNS_TOPIC") and d["owner"] == os.getenv("SNS_OWNER")):
        return False
    if d["level"] not in ("High", "Critical"):
        return False
    rev, data = store.read(d["owner"])
    alert = next((a for a in data.get("alerts", []) if a["id"] == d["alert"]), None)
    if not alert or alert.get("delivery") == "Sent":
        return False
    import boto3

    boto3.client("sns").publish(
        TopicArn=os.environ["SNS_TOPIC"],
        Subject="Rail Relay " + d.get("mode", "Simulation").lower(),
        Message=d["reason"] + ". " + d["message"],
    )
    alert.update(channel="Email", delivery="Sent")
    store.save(d["owner"], rev, data)
    return True


def refresh(d):
    """WeatherForecastUpdated: re-evaluate journeys on trains calling at changed stations."""
    day = datetime.date.fromisoformat(d["day"])
    changed = set(d["stations"])
    seen = set()
    for number, svc in services.items():
        if not changed & {s["code"] for s in svc["stops"]}:
            continue
        # A run that started the previous evening can still reach these stations today.
        for start in (day - datetime.timedelta(days=1), day):
            for owner, jid in store.watchers(number, start.isoformat()):
                if (owner, jid) in seen:
                    continue
                seen.add((owner, jid))
                rev, data = store.read(owner)
                j = data.get("journeys", {}).get(jid)
                if not j:
                    continue
                old = j.get("level")
                alert = record(data, j, None)
                commit(owner, rev, data)
                follow_up(owner, j, old, alert)
    return len(seen)


def handle(kind, detail):
    if kind == "NotificationRequested":
        return deliver(detail)
    if kind == "WeatherForecastUpdated":
        return refresh(detail)
    if kind == "ConnectionRiskChanged":
        logging.getLogger(__name__).warning(
            json.dumps({k: v for k, v in detail.items() if k != "owner"})
        )
    return None


def dispatch(owner, jid, body):
    if not os.getenv("BUS"):
        return process(owner, jid, body)
    import boto3

    result = boto3.client("events").put_events(
        Entries=[
            {
                "EventBusName": os.environ["BUS"],
                "Source": DEMO_EVENT_SOURCE,
                "DetailType": "TrainStatusUpdated",
                "Detail": json.dumps(
                    {"owner": owner, "jid": jid, "body": body.model_dump()}
                ),
            }
        ]
    )
    if result["FailedEntryCount"]:
        raise HTTPException(503, "Update unavailable. Retry.")
    return True


@app.post("/api/journeys/{jid}/events", dependencies=[Depends(require_demo)])
def update(jid: str, body: Event, owner=Depends(session)):
    if body.replay:
        raise HTTPException(422, "Start replays from the replay control")
    if get(store.read(owner)[1], jid)["version"] != body.version or not dispatch(
        owner, jid, body
    ):
        raise HTTPException(409, "Already updated. Refresh.")
    return {"queued": bool(os.getenv("BUS"))}


@app.post("/api/journeys/{jid}/replay", dependencies=[Depends(require_demo)])
def play(jid: str, body: Play, owner=Depends(session)):
    """Run a scripted scenario or a replay through the normal event pipeline."""
    rev, data = store.read(owner)
    j = get(data, jid)
    if body.version != j["version"]:
        raise HTTPException(409, "Already updated. Refresh.")
    if body.tape != "history" and body.tape not in replay.TAPES:
        raise HTTPException(404, "Replay not found")
    steps, mode, title = replay.steps(body.tape, j)
    if len(steps) < 2:
        raise HTTPException(422, "Record at least two updates before replaying")
    if len(runs(j["key"])) < 2 and any(
        s["kind"] in ("Platform change", "Cancellation") for s in steps
    ):
        raise HTTPException(422, "This scenario needs a journey with a connection")
    j["replay"] = {
        "tape": body.tape,
        "mode": mode,
        "title": title,
        "steps": steps,
        "step": 0,
        "done": False,
    }
    commit(owner, rev, data)
    dispatch(
        owner,
        jid,
        Event(
            version=j["version"],
            scenario=Scenario(**steps[0]),
            replay=body.tape,
            step=0,
        ),
    )
    return {"queued": bool(os.getenv("BUS")), "mode": mode, "steps": len(steps)}


def forecast_check():
    """Publish WeatherForecastUpdated when a station's worst fog band changes."""
    today = datetime.datetime.now(IST).date()
    for day in (today, today + datetime.timedelta(days=1)):
        bands = live_weather.bands(day, stations)
        if not bands:
            return
        key = "weather:" + day.isoformat()
        rev, known = store.read(key)
        changed = sorted(c for c, b in bands.items() if known.get(c) != b)
        if not changed:
            continue
        try:
            store.save(key, rev, {**bands, "expires": now() + 3 * 86400})
        except HTTPException:
            continue  # another worker already recorded this change
        emit(
            "WeatherForecastUpdated",
            {"day": day.isoformat(), "stations": changed, "bands": bands},
        )


def tick():
    if not demo_enabled():
        if provider.enabled():
            trip_tick()
        return
    for owner in store.due_keys(now()):
        _, data = store.read(owner)
        for j in data.get("journeys", {}).values():
            if not (j.get("due") and j["due"] <= now()):
                continue
            tape = j.get("replay") or {}
            if tape and not tape.get("done"):
                dispatch(
                    owner,
                    j["id"],
                    Event(
                        version=j["version"],
                        scenario=Scenario(**tape["steps"][tape["step"]]),
                        replay=tape["tape"],
                        step=tape["step"],
                    ),
                )
    forecast_check()


def worker(event, context):
    if not demo_enabled():
        return
    kind = event.get("detail-type")
    is_demo_event = event.get("source") in (DEMO_EVENT_SOURCE, "fog.demo")
    if is_demo_event and kind not in (None, "TrainStatusUpdated"):
        result = handle(kind, event["detail"])
        logging.getLogger(__name__).warning(
            json.dumps({"event": event.get("id"), "type": kind, "result": result})
        )
    elif is_demo_event:
        d = event["detail"]
        body = Event(**d["body"])
        if os.getenv("ARCHIVE"):
            import boto3

            # Archive only the simulation parameters, never the account or itinerary.
            boto3.client("s3").put_object(
                Bucket=os.environ["ARCHIVE"],
                Key="simulations/" + event["id"] + ".json",
                ContentType="application/json",
                Body=body.scenario.model_dump_json().encode(),
            )
        changed = process(d["owner"], d["jid"], body)
        logging.getLogger(__name__).warning(
            json.dumps(
                {"event": event.get("id"), "version": body.version, "applied": changed}
            )
        )
    else:
        tick()
