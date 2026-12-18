"""Read-only provider adapter for on-demand public train information. Never request PNRs."""

import os
import re
import time
from datetime import date, datetime
from pathlib import Path
from threading import Lock
from typing import Annotated

import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException
from pydantic import (
    BaseModel,
    Field,
    OnErrorOmit,
    RootModel,
    TypeAdapter,
    ValidationError,
    field_validator,
    model_validator,
)

from .engine import IST, Pref, midnight, risk

if not os.getenv("AWS_LAMBDA_FUNCTION_NAME"):
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")


router = APIRouter(prefix="/api/rail")
Number = Annotated[str, Field(pattern=r"^[0-9]{5}$")]
Code = Annotated[str, Field(pattern=r"^[A-Z0-9]{1,6}$")]
Term = Annotated[str, Field(pattern=r"^[a-zA-Z0-9 .'-]{2,48}$")]


class Halt(BaseModel):
    stationName: str
    day: int | None = None
    date: str | None = None
    arrives: str | None = None
    departs: str | None = None
    delayMin: int | None = None
    status: str | None = None
    distanceKm: float | None = None
    platform: str | int | None = None


class Report(BaseModel):
    trainNumber: Number
    trainName: str
    currentLocation: str | None = None
    locationStatus: str | None = None
    currentDelayMin: int | None = None
    lastUpdated: str | None = None
    updatedAt: str | None = None
    totalDistanceKm: float | None = None
    totalHalts: int | None = None
    stops: list[Halt]


class Station(BaseModel):
    code: Code
    name: str
    state: str | None = None


class StationSuggestion(Station):
    @field_validator("name")
    @classmethod
    def validate_name(cls, name: str) -> str:
        if not any(char.isalpha() for char in name):
            raise ValueError("Station name must contain a letter.")
        return name


class StationSuggestions(RootModel[list[OnErrorOmit[StationSuggestion]]]):
    @model_validator(mode="wrap")
    @classmethod
    def reject_unusable_results(cls, payload, validate):
        result = validate(payload)
        if payload and not result.root:
            raise ValueError("Station search returned no usable records.")
        return result


class Call(Station):
    arrival: str | None = None
    departure: str | None = None
    dayOffset: int = 0
    arrivalDayOffset: int | None = None
    haltMinutes: int | None = None
    distanceKm: float | None = None
    lat: float | None = None
    lng: float | None = None


class Result(BaseModel):
    trainNo: Number
    trainName: str
    trainType: str | None = None
    origin: str | None = Field(default=None, validation_alias="from")
    to: str | None = None


class Schedule(Result):
    originCode: Code
    destinationCode: Code
    totalDistance: float | None = None
    runningDays: list[str] = []
    stations: list[Call] = Field(min_length=2)
    convertedAt: str | None = None


class Match(Result):
    fromStation: Code
    toStation: Code
    fromStationName: str | None = None
    toStationName: str | None = None
    departure: str | None = None
    arrival: str | None = None
    durationMin: int | None = None
    distance: float | None = None
    halts: int | None = None
    fromStationDayOffset: int | None = None
    toStationDayOffset: int | None = None
    runningDays: list[str] = []
    classes: list[str] = []


class Fare(BaseModel):
    coach: str = Field(validation_alias="class")
    className: str
    totalFare: float
    breakup: dict[str, float | None] = {}


class Seat(BaseModel):
    date: str
    status: str
    type: str | None = None


class Quote(BaseModel):
    trainNumber: Number
    origin: Code = Field(validation_alias="from")
    to: Code
    quota: str
    category: str | None = None
    fares: list[Fare]


class Calendar(BaseModel):
    trainNumber: Number
    origin: Code = Field(validation_alias="from")
    to: Code
    quota: str
    coach: str = Field(validation_alias="class")
    availability: list[Seat]
    syncedAt: str | None = None


cache = {}
lock = Lock()
requests = []
# A striped lock coalesces simultaneous requests for the same resource.
gates = [Lock() for _ in range(32)]


def enabled():
    return (
        bool(os.getenv("IRCTC_API_KEY"))
        and os.getenv("IRCTC_ENABLED", "1") == "1"
        and not os.getenv("AWS_LAMBDA_FUNCTION_NAME")
    )


def fetch(resource, params, schema, ttl, *, root=False):
    if not enabled():
        raise HTTPException(503, "Local railway lookup disabled.")
    key = (resource, tuple(sorted(params.items())))
    with gates[hash(key) % len(gates)]:
        now = time.monotonic()
        with lock:
            for expired in [k for k, v in cache.items() if v[0] <= now]:
                del cache[expired]
            if key in cache:
                return cache[key][1]
            requests[:] = [t for t in requests if now - t < 3600]
            if len(requests) >= 60 or sum(t > now - 60 for t in requests) >= 10:
                raise HTTPException(
                    429, "Local request limit reached. Wait before searching again."
                )
            requests.append(now)
        try:
            response = httpx.get(
                "https://api.irctc.dev/api/v1/" + resource,
                params=params,
                headers={
                    "x-api-key": os.environ["IRCTC_API_KEY"],
                    "accept": "application/json",
                },
                timeout=11,
                follow_redirects=False,
            )
            if response.status_code == 429:
                raise HTTPException(429, "Provider limit reached. Try again later.")
            if response.status_code in (401, 403):
                raise HTTPException(
                    503, "Provider access denied. Check the local key and plan."
                )
            if response.status_code in (400, 404, 422):
                raise HTTPException(
                    404,
                    "No matching provider data. Check your train, stations and date.",
                )
            response.raise_for_status()
            obj = response.json()
            if not isinstance(obj, dict) or not obj.get("success"):
                raise ValueError()
            data = TypeAdapter(schema).validate_python(obj if root else obj.get("data"))
        except (ValueError, ValidationError, httpx.HTTPError):
            raise HTTPException(
                502, "No usable provider report. Try again later."
            ) from None
        with lock:
            if len(cache) >= 80:
                cache.pop(next(iter(cache)))
            cache[key] = (now + ttl, data)
        return data


def lookup(number: str, day: date):
    if (
        not re.fullmatch(r"[0-9]{5}", number)
        or not 0 <= (datetime.now(IST).date() - day).days <= 3
    ):
        raise HTTPException(
            422, "Running status covers today and the previous three start dates."
        )
    report = fetch("live/" + number, {"date": day.isoformat()}, Report, 120)
    if report.trainNumber != number:
        raise HTTPException(502, "Running status train number mismatch.")
    return report


@router.get("/stations")
def station_search(q: Term):
    results = fetch("trains/stations", {"q": q.lower()}, StationSuggestions, 300)
    return results.root


@router.get("/names")
def name_search(q: Term):
    return fetch("trains/search/name", {"name": q}, list[Result], 300)


def segment(origin, destination):
    if origin == destination:
        raise HTTPException(422, "Choose two different stations.")
    return {"from": origin, "to": destination}


@router.get("/between")
def between(origin: Code, destination: Code, day: date):
    params = segment(origin, destination)
    rows = fetch("trains/search", {**params, "date": day.isoformat()}, list[Match], 300)
    return [r for r in rows if r.fromStation == origin and r.toStation == destination]


@router.get("/{number}/schedule")
def schedule(number: Number):
    train = fetch("trains/" + number, {}, Schedule, 600)
    if train.trainNo != number:
        raise HTTPException(502, "Timetable train number mismatch.")
    return train


def verify_quote(result, number, origin, destination):
    if (result.trainNumber, result.origin, result.to, result.quota) != (
        number,
        origin,
        destination,
        "GN",
    ):
        raise HTTPException(502, "Provider returned a different train or segment.")
    return result


@router.get("/{number}/fares")
def fares(number: Number, origin: Code, destination: Code):
    params = segment(origin, destination)
    result = fetch(
        "trains/" + number + "/fare", {**params, "quota": "GN"}, Quote, 300, root=True
    )
    return verify_quote(result, number, origin, destination)


@router.get("/{number}/seats")
def seats(
    number: Number,
    origin: Code,
    destination: Code,
    day: date,
    coach: Annotated[str, Field(pattern=r"^[A-Z0-9]{1,4}$")],
):
    params = segment(origin, destination)
    if day <= datetime.now(IST).date():
        raise HTTPException(422, "Select a future boarding date.")
    result = fetch(
        "trains/" + number + "/availability",
        {**params, "date": day.strftime("%d-%m-%Y"), "class": coach, "quota": "GN"},
        Calendar,
        120,
        root=True,
    )
    if result.coach != coach:
        raise HTTPException(502, "Provider returned a different class.")
    return verify_quote(result, number, origin, destination)


class Transfer(BaseModel):
    first: Number
    second: Number
    firstDay: date
    secondDay: date
    station: Code
    preferences: Pref


def arrival_at(call: Call, day: date, inbound: bool):
    text = call.arrival if inbound else call.departure
    offset = (
        call.arrivalDayOffset
        if inbound and call.arrivalDayOffset is not None
        else call.dayOffset
    )
    if not text or not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", text):
        raise HTTPException(422, "A scheduled time is missing at this stop.")
    h, m = map(int, text.split(":"))
    return midnight(day) + offset * 1440 + h * 60 + m


def observed_stop(number, day, call, scheduled, inbound):
    stop = {
        "code": call.code,
        "platform": None,
        "eta": None,
        "spread": None,
        "scheduled": scheduled,
        "source": "Unavailable",
    }
    if day > datetime.now(IST).date():
        return {**stop, "source": "Future service"}
    try:
        report = lookup(number, day)
    except HTTPException as error:
        return {**stop, "source": error.detail}

    def normalize(name):
        return re.sub("[^A-Z0-9]", "", name.upper().replace("JUNCTION", "JN"))

    matches = [
        s for s in report.stops if normalize(s.stationName) == normalize(call.name)
    ]
    if len(matches) != 1:
        return {**stop, "source": "No unique station match"}
    halt = matches[0]
    try:
        updated = datetime.strptime(report.lastUpdated or "", "%d %b %Y %H:%M").replace(
            tzinfo=IST
        )
    except ValueError:
        return {**stop, "source": "No reliable timestamp"}
    age = int((datetime.now(IST) - updated).total_seconds() // 60)
    if age > 60 or age < 0:
        return {**stop, "source": "Stale or inconsistent report"}
    if halt.delayMin is None or halt.day is None or not halt.date:
        return {**stop, "source": "Incomplete report"}
    estimate = scheduled + halt.delayMin
    inst = datetime.fromtimestamp(estimate * 60, IST)
    date_match = inst.strftime("%d-%b").lower() == halt.date.lower()
    clock_match = inst.strftime("%H:%M") == (halt.arrives if inbound else halt.departs)
    if not date_match or not clock_match or halt.day != (inst.date() - day).days + 1:
        return {**stop, "source": "Timetable and report disagree"}
    return {
        **stop,
        "platform": halt.platform,
        "eta": estimate,
        "spread": 8 if age <= 15 else 22,
        "source": f"Report {age} min old",
    }


@router.post("/connection")
def connection(q: Transfer):
    if q.first == q.second:
        raise HTTPException(422, "Choose two different trains.")
    pair = []
    for number, day, inbound in [
        (q.first, q.firstDay, True),
        (q.second, q.secondDay, False),
    ]:
        train = schedule(number)
        if train.runningDays and day.strftime("%a") not in train.runningDays:
            raise HTTPException(
                422, f"{number} is not scheduled to start on this weekday."
            )
        matches = [s for s in train.stations if s.code == q.station]
        if len(matches) != 1:
            raise HTTPException(
                422, f"Check interchange code. {number} needs one matching stop."
            )
        pair.append(
            (number, day, matches[0], arrival_at(matches[0], day, inbound), inbound)
        )
    gap = pair[1][3] - pair[0][3]
    if not -180 <= gap <= 1440:
        raise HTTPException(422, "Check start dates and the sequence of trains.")
    a, b = [observed_stop(*item) for item in pair]
    result = risk(
        {"end": a, "status": "Running"},
        {"start": b, "status": "Running"},
        q.preferences,
    )
    return {
        "inbound": a,
        "outbound": b,
        "scheduledBuffer": gap - result["transfer"],
        "risk": result,
    }
