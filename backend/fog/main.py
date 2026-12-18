import asyncio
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

from . import provider, store
from .engine import (
    IST,
    Pref,
    Query,
    Scenario,
    Strict,
    evaluate,
    instance,
    midnight,
    profiles,
    search,
    services,
    stations,
    weather,
)


def now():
    return int(time.time())


def uid():
    return secrets.token_hex(12)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def session(authorization: str = Header("")):
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in again")
    key = "token:" + digest(authorization[7:])
    _, s = store.read(key)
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


app = FastAPI(title="Fog Mode", lifespan=lifespan)
app.include_router(provider.router, dependencies=[Depends(session)])
handler = Mangum(app, lifespan="off")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("WEB_ORIGIN", "http://localhost:5173")],
    allow_methods=["GET", "POST", "DELETE", "PATCH"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(RequestValidationError)
async def invalid(request, error):
    return JSONResponse(status_code=422, content={"detail": error.errors()[0]["msg"]})


attempts = defaultdict(deque)


class Auth(Strict):
    username: str = Field(pattern=r"^[a-zA-Z0-9._-]{3,32}$")
    password: str = Field(min_length=10, max_length=100)


@app.post("/api/auth/{mode}")
def auth(mode: str, request: Request, body: Auth | None = None):
    name = None
    owner = "guest:" + uid()
    if mode != "guest":
        if not body or mode not in ("login", "register"):
            raise HTTPException(400, "Enter account details")
        recent = attempts[request.client.host if request.client else "api"]
        while recent and recent[0] < now() - 60:
            recent.popleft()
        if len(recent) >= 12:
            raise HTTPException(429, "Wait a minute before trying again")
        recent.append(now())
        name = body.username.lower()
        owner = "user:" + digest(name)
        if os.getenv("POOL"):
            import boto3
            from botocore.exceptions import ClientError

            client = boto3.client("cognito-idp")
            try:
                if mode == "register":
                    client.admin_create_user(
                        UserPoolId=os.environ["POOL"],
                        Username=name,
                        MessageAction="SUPPRESS",
                    )
                    client.admin_set_user_password(
                        UserPoolId=os.environ["POOL"],
                        Username=name,
                        Password=body.password,
                        Permanent=True,
                    )
                result = client.initiate_auth(
                    ClientId=os.environ["CLIENT"],
                    AuthFlow="USER_PASSWORD_AUTH",
                    AuthParameters={"USERNAME": name, "PASSWORD": body.password},
                )
                if "AuthenticationResult" not in result:
                    raise HTTPException(401, "Additional authentication required")
            except ClientError:
                raise HTTPException(
                    400, "Check username and password or choose another username"
                )
        else:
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
    if not store.read(owner)[0]:
        data = {
            "name": name,
            "preferences": Settings().model_dump(),
            "journeys": {},
            "alerts": [],
        }
        if not name:
            data["expires"] = expires
        store.save(owner, 0, data)
    return {"token": token}


@app.delete("/api/session")
def logout(authorization: str = Header(...), owner=Depends(session)):
    key = "token:" + digest(authorization[7:])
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


@app.get("/api/health")
def health():
    return {"mode": "Simulation", "model": "trend-v1"}


@app.get("/api/network")
def network(day: datetime.date | None = None):
    day = day or datetime.datetime.now(IST).date()
    if not 2000 <= day.year <= 2099:
        raise HTTPException(422, "Unsupported date")
    events = [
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
            ("Footbridge maintenance", "PRYJ", "Moderate", "Maintenance", 830, 1000),
            ("Platform works complete", "JP", "Low", "Maintenance", 0, 60),
            ("Morning mist", "ALJN", "Moderate", "Weather", 240, 550),
        ]
    ]
    return {
        "live": provider.enabled(),
        "day": day,
        "stations": stations,
        "profiles": profiles,
        "services": services,
        "weather": {s: [weather(s, h) for h in range(24)] for s in stations},
        "events": events,
        "updated": now(),
    }


@app.get("/api/live/{number}")
def live(number: str, day: datetime.date, owner=Depends(session)):
    return provider.lookup(number, day)


@app.get("/api/train/{number}")
def train(number: str, day: datetime.date):
    if (
        number not in services
        or not 2000 <= day.year <= 2099
        or day.weekday() not in services[number]["days"]
    ):
        raise HTTPException(404, "No service on this date")
    return instance(number, day)


@app.post("/api/search")
def find(q: Query):
    return search(q)


def get(data, jid):
    if jid not in data["journeys"]:
        raise HTTPException(404, "Journey not found")
    return data["journeys"][jid]


def commit(owner, rev, data):
    data["due"] = min(
        (j["due"] for j in data["journeys"].values() if j.get("due")), default=None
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
            },
        )
        del data["alerts"][60:]
        return data["alerts"][0]


@app.get("/api/state")
def state(owner=Depends(session)):
    _, data = store.read(owner)
    return {
        **data,
        "journeys": [
            {**j, "route": evaluate(j)} for j in reversed(data["journeys"].values())
        ],
    }


@app.post("/api/journeys")
def create(body: Create, owner=Depends(session)):
    rev, data = store.read(owner)
    if len(data["journeys"]) >= 12:
        raise HTTPException(400, "Remove a journey before adding another")
    if not any(r["key"] == body.key for r in search(body.query)):
        raise HTTPException(422, "Search again for an available route")
    j = {
        "id": uid(),
        "key": body.key,
        "query": body.query.model_dump(mode="json"),
        "scenario": Scenario().model_dump(),
        "version": 0,
    }
    data["journeys"][j["id"]] = j
    record(data, j, "Monitoring started")
    commit(owner, rev, data)
    return j


@app.delete("/api/journeys/{jid}")
def delete(jid: str, owner=Depends(session)):
    rev, data = store.read(owner)
    get(data, jid)
    del data["journeys"][jid]
    data["alerts"] = [a for a in data["alerts"] if a["journey"] != jid]
    commit(owner, rev, data)
    return {"ok": True}


@app.post("/api/journeys/{jid}/simulate")
def preview(jid: str, body: Preview, owner=Depends(session)):
    return evaluate(get(store.read(owner)[1], jid), body.scenario, body.pref)


@app.post("/api/journeys/{jid}/switch")
def switch(jid: str, body: Switch, owner=Depends(session)):
    rev, data = store.read(owner)
    j = get(data, jid)
    if body.version != j["version"] or body.key not in [
        r["key"] for r in evaluate(j)["alternatives"]
    ]:
        raise HTTPException(409, "Recheck alternatives")
    j.update(key=body.key, due=None)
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
    return j


@app.patch("/api/preferences")
def preferences(p: Settings, owner=Depends(session)):
    rev, data = store.read(owner)
    data["preferences"] = p.model_dump()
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
    previous = Scenario(**j["scenario"])
    j["scenario"] = body.scenario.model_dump()
    if body.scenario.kind in ("Missing updates", "Feed lost"):
        # Keep the last report as the baseline while uncertainty grows.
        j["scenario"]["first"] = previous.first + (
            38 if previous.kind in ("Dense fog", "Both delayed") else 0
        )
        j["scenario"]["first"] = min(180, j["scenario"]["first"])
    j["due"] = now() + 30 if body.auto else None
    alert = record(data, j)
    commit(owner, rev, data)
    logging.info("Evaluated %s version %d risk %s", jid, j["version"], j["level"])
    if os.getenv("SNS_TOPIC") and owner == os.getenv("SNS_OWNER") and alert:
        if alert["level"] in ("High", "Critical"):
            import boto3

            boto3.client("sns").publish(
                TopicArn=os.environ["SNS_TOPIC"],
                Subject="Fog Mode simulation",
                Message=alert["reason"] + ". " + alert["message"],
            )
    return True


def dispatch(owner, jid, body):
    if not os.getenv("BUS"):
        return process(owner, jid, body)
    import boto3

    result = boto3.client("events").put_events(
        Entries=[
            {
                "EventBusName": os.environ["BUS"],
                "Source": "fog.demo",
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


@app.post("/api/journeys/{jid}/events")
def update(jid: str, body: Event, owner=Depends(session)):
    if get(store.read(owner)[1], jid)["version"] != body.version or not dispatch(
        owner, jid, body
    ):
        raise HTTPException(409, "Already updated. Refresh.")
    return {"queued": bool(os.getenv("BUS"))}


def tick():
    for owner in store.due_keys(now()):
        _, data = store.read(owner)
        for j in data.get("journeys", {}).values():
            if j.get("due") and j["due"] <= now():
                kind = {
                    "Normal": "Dense fog",
                    "Dense fog": "Missing updates",
                    "Missing updates": "Both delayed",
                }.get(j["last"], "Recovered")
                dispatch(
                    owner,
                    j["id"],
                    Event(
                        version=j["version"],
                        scenario=Scenario(kind=kind),
                        auto=kind != "Recovered",
                    ),
                )


def worker(event, context):
    if event.get("source") == "fog.demo":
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
