"""Read-only provider adapter for on-demand public train information. Never request PNRs."""

import os
import re
import time
from collections import Counter
from datetime import date, datetime, timedelta
from math import asin, cos, isfinite, radians, sin, sqrt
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

from . import chance, festivals, live_weather
from .engine import IST, Pref, midnight, odds, risk, stations, walk_estimate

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


stored_key = None


def api_key():
    """Read the key from the environment locally, or from SSM on AWS."""
    global stored_key
    if os.getenv("IRCTC_API_KEY"):
        return os.environ["IRCTC_API_KEY"]
    name = os.getenv("IRCTC_KEY_PARAMETER")
    if not name:
        return ""
    if stored_key is None:
        try:
            import boto3

            stored_key = boto3.client("ssm").get_parameter(
                Name=name, WithDecryption=True
            )["Parameter"]["Value"]
        except Exception:
            return ""
    return stored_key


def enabled():
    return os.getenv("IRCTC_ENABLED", "1") == "1" and bool(api_key())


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
            if len(requests) >= 150 or sum(t > now - 60 for t in requests) >= 24:
                raise HTTPException(
                    429, "Local request limit reached. Wait before searching again."
                )
            requests.append(now)
        try:
            response = httpx.get(
                "https://api.irctc.dev/api/v1/" + resource,
                params=params,
                headers={
                    "x-api-key": api_key(),
                    "accept": "application/json",
                },
                timeout=11,
                follow_redirects=False,
            )
            if response.status_code == 429:
                raise HTTPException(429, "Provider limit reached. Try again later.")
            if response.status_code == 402:
                raise HTTPException(
                    503,
                    "Railway lookup provider is out of credits. Try again later.",
                )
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
    inbound, outbound = (
        {"end": a, "status": "Running"},
        {"start": b, "status": "Running"},
    )
    result = odds(risk(inbound, outbound, q.preferences), inbound, outbound)
    return {
        "inbound": a,
        "outbound": b,
        "stationName": pair[0][2].name,
        "weather": transfer_weather(
            station_forecast(pair[0][2]), a["eta"] or a["scheduled"]
        ),
        "scheduledBuffer": gap - result["transfer"],
        "risk": result,
        "rush": festivals.around(q.firstDay),
        # Without live reports, use a typical spread for a long-distance arrival
        # (about 25 minutes either way) so the traveller still sees a chance.
        "estimate": chance.simulate(gap, result["transfer"], 25, 6)
        if result["wait"] is None
        else None,
    }


# --- Fog outlook: Open-Meteo forecast at each stop's scheduled time (no key) ---
# Bands follow IMD fog categories by visibility.
weather_cache = {}


def fog_level(visibility):
    if visibility is None:
        return "unknown"
    if visibility < 50:
        return "very_dense"
    if visibility < 200:
        return "dense"
    if visibility < 500:
        return "moderate"
    if visibility < 1000:
        return "shallow"
    return "clear"


def km_between(a, b):
    p1, p2 = radians(a.lat), radians(b.lat)
    h = (
        sin((p2 - p1) / 2) ** 2
        + cos(p1) * cos(p2) * sin(radians(b.lng - a.lng) / 2) ** 2
    )
    return 12742 * asin(sqrt(h))


def plausible(stops):
    """Drop stops whose coordinates contradict the timetable distance (bad provider data)."""
    kept = []
    for s in stops:
        if kept and kept[-1].distanceKm is not None and s.distanceKm is not None:
            along = abs(s.distanceKm - kept[-1].distanceKm)
            if km_between(kept[-1], s) > along * 1.3 + 25:
                continue
        kept.append(s)
    return kept


def forecast(points):
    """Hourly visibility for (lat, lng) points, cached for 30 minutes."""
    key = tuple(points)
    if not live_weather.enabled():
        raise HTTPException(503, "Weather forecasts are disabled.")
    now = time.monotonic()
    with lock:
        hit = weather_cache.get(key)
        if hit and hit[0] > now:
            return hit[1]
    try:
        response = live_weather.request(
            {
                "latitude": ",".join(f"{p[0]:.3f}" for p in points),
                "longitude": ",".join(f"{p[1]:.3f}" for p in points),
                "hourly": "visibility,weather_code,temperature_2m",
                "timezone": "Asia/Kolkata",
                "forecast_days": 7,
            },
            timeout=11,
        )
        response.raise_for_status()
        body = response.json()
        rows = body if isinstance(body, list) else [body]
        if len(rows) != len(points):
            raise ValueError()
        data = [r["hourly"] for r in rows]
    except (ValueError, KeyError, TypeError, httpx.HTTPError):
        raise HTTPException(
            502, "Weather forecast unavailable. Try again later."
        ) from None
    with lock:
        if len(weather_cache) >= 20:
            weather_cache.pop(next(iter(weather_cache)))
        weather_cache[key] = (now + 1800, data)
    return data


def station_forecast(station):
    if station is None or station.lat is None or station.lng is None:
        return None
    if not (-90 <= station.lat <= 90 and -180 <= station.lng <= 180):
        return None
    try:
        return forecast([(station.lat, station.lng)])[0]
    except (HTTPException, IndexError, TypeError):
        return None


def transfer_weather(hourly, minute):
    """Use the forecast for the hour the passenger reaches the interchange."""
    if hourly is None:
        return None
    when = live_weather.stamp(minute)
    try:
        index = hourly["time"].index(when)
        visibility = hourly["visibility"][index]
    except (ValueError, IndexError, KeyError, TypeError):
        return None
    if (
        not isinstance(visibility, (int, float))
        or not isfinite(visibility)
        or visibility < 0
    ):
        return None
    temperatures = hourly.get("temperature_2m") or []
    temperature = temperatures[index] if index < len(temperatures) else None
    return {
        "visibilityM": round(visibility),
        "level": fog_level(visibility),
        "hour": when,
        "temperatureC": round(temperature)
        if isinstance(temperature, (int, float)) and isfinite(temperature)
        else None,
    }


def interchange_weather(hourly, arrival, departure):
    """Check every local forecast hour touched by the transfer window."""
    if hourly is None:
        return None
    local_arrival = datetime.fromtimestamp(arrival * 60, IST)
    start = arrival - local_arrival.minute
    hours = range(start, departure + 1, 60)
    samples = [sample for hour in hours if (sample := transfer_weather(hourly, hour))]
    if not samples:
        return None
    lowest = min(samples, key=lambda sample: sample["visibilityM"])
    codes = hourly.get("weather_code") or []
    timestamps = {live_weather.stamp(hour) for hour in hours}
    during_change = {
        code for hour, code in zip(hourly["time"], codes) if hour in timestamps
    }
    adverse = next(
        (
            label
            for group, label in (
                ({95, 96, 97, 99}, "Thunderstorms forecast"),
                ({56, 57, 66, 67}, "Freezing precipitation forecast"),
                ({65, 82}, "Heavy rain forecast"),
                ({75, 86}, "Heavy snow forecast"),
            )
            if during_change & group
        ),
        None,
    )
    return {**lowest, "complete": len(samples) == len(hours), "adverse": adverse}


class JourneySearch(BaseModel):
    origin: Code
    destination: Code
    via: Code | None = None
    day: date
    preferences: Pref = Field(default_factory=Pref)


class BoardTrain(BaseModel):
    origin: Code = Field(alias="from")
    destination: Code = Field(alias="to")
    arrival: str | None = None
    departure: str | None = None


class StationBoard(BaseModel):
    stationCode: Code
    trains: list[OnErrorOmit[BoardTrain]]


# A few long-distance gateways worth checking even when neither station is a
# train's terminus. These are search hints only. Each leg is checked by date.
GATEWAYS = {
    "SCL": ("GHY", "LMG", "BPB"),
    "AGTL": ("BPB", "LMG", "GHY"),
    "GKP": ("LKO", "CNB", "BSB"),
    "LKO": ("CNB", "PRYJ", "BSB"),
    "LJN": ("CNB", "PRYJ", "BSB"),
    "SVDK": ("JAT", "PTKC", "LDH"),
    "JAT": ("PTKC", "LDH", "UMB"),
    "MAO": ("MAJN", "MRJ", "PNVL"),
    "ERS": ("TCR", "CLT", "TVC"),
    "TVC": ("QLN", "ERS", "NCJ"),
    "BBS": ("CTC", "KUR", "VSKP"),
    "VSKP": ("VZM", "BZA", "BBS"),
}

WESTERN_TRUNK = frozenset(
    {
        "ADI",
        "BRC",
        "BH",
        "ST",
        "BL",
        "VAPI",
        "BSR",
        "BVI",
        "BDTS",
        "MMCT",
        "CSMT",
        "LTT",
        "KYN",
        "PNVL",
    }
)
NORTHEAST_BRANCH = frozenset({"SCL", "AGTL", "BPB", "DMR", "KXJ", "JRBM", "SBRM"})
WEST_NORTHEAST_INTERCHANGES = ("BZA", "PRYJ", "DNR", "NJP", "GHY", "LMG", "BPB")
TRANSFER_WAIT = 12 * 60
TRANSFER_RESERVE = 15
MAX_ROUTE_LOOKUPS = 20
MAX_FORECAST_TIMETABLES = 4


def corridor_changes(origin, destination):
    if (
        origin in WESTERN_TRUNK
        and destination in NORTHEAST_BRANCH
        or destination in WESTERN_TRUNK
        and origin in NORTHEAST_BRANCH
    ):
        return [
            code
            for code in WEST_NORTHEAST_INTERCHANGES
            if code not in (origin, destination)
        ]
    return []


def change_paths(candidates, *, corridor):
    # Try the strongest single-change hints first, then two-change paths that
    # reuse their first-leg lookups. Leave room for other single-change hints.
    singles = [(via,) for via in candidates]
    pairs = [(a, b) for a in candidates[:2] for b in candidates[:4] if a != b]
    early_pairs = 2 if corridor else 1
    return singles[:1] + pairs[:early_pairs] + singles[1:] + pairs[early_pairs:]


def train_board(code, day):
    board = fetch(
        f"trains/stations/{code}/timetable/{day.isoformat()}", {}, StationBoard, 300
    )
    if board.stationCode != code:
        raise HTTPException(502, "Station timetable did not match the station.")
    return board.trains


def board_connections(board, *, outbound):
    return Counter(
        train.destination if outbound else train.origin
        for train in board
        if minutes_of_day(train.departure if outbound else train.arrival) is not None
    )


def feeder_paths(q, origin_board, destination_board, board_at):
    """Use timetable endpoints as hints for routes with two or three changes."""
    endpoints = {q.origin, q.destination}
    departure_hubs = board_connections(origin_board, outbound=True)
    arrival_hubs = board_connections(destination_board, outbound=False)
    for code in endpoints:
        departure_hubs.pop(code, None)
        arrival_hubs.pop(code, None)
    if not departure_hubs or not arrival_hubs:
        return []

    outbound = {
        first: board_connections(board_at(first), outbound=True)
        for first, _ in departure_hubs.most_common(2)
    }
    pairs = []
    triples = []
    for last, _ in arrival_hubs.most_common(2):
        inbound = board_connections(board_at(last), outbound=False)
        pairs.extend(
            (first, last)
            for first, _ in inbound.most_common()
            if first in departure_hubs and first != last
        )
        for first, onward in outbound.items():
            if first == last:
                continue
            middle = (onward.keys() & inbound.keys()) - endpoints - {first, last}
            triples.extend(
                (first, via, last)
                for via in sorted(
                    middle, key=lambda via: (-min(onward[via], inbound[via]), via)
                )[:2]
            )
    return pairs[:1] + triples + pairs[1:]


def possible_changes(q, origin_board, destination_board):
    outbound = board_connections(origin_board, outbound=True)
    inbound = board_connections(destination_board, outbound=False)
    common = sorted(
        outbound.keys() & inbound.keys(),
        key=lambda code: (-min(outbound[code], inbound[code]), code),
    )
    gateways = (*GATEWAYS.get(q.destination, ()), *GATEWAYS.get(q.origin, ()))
    # A shared terminus can be far outside the corridor. Check established
    # gateways first when the journey has a branch endpoint.
    candidates = [
        *gateways,
        *common,
        *(code for code, _ in outbound.most_common(2)),
        *(code for code, _ in inbound.most_common(4)),
    ]
    return [
        code
        for code in dict.fromkeys(candidates)
        if code not in (q.origin, q.destination)
    ]


def minutes_of_day(value):
    if not value or not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value):
        return None
    hour, minute = map(int, value.split(":"))
    return hour * 60 + minute


def scheduled_leg(row, day):
    departure, arrival = map(minutes_of_day, (row.departure, row.arrival))
    if departure is None or arrival is None:
        return None
    shift = row.fromStationDayOffset
    start = day - timedelta(days=shift) if shift is not None else None
    if start and row.runningDays and start.strftime("%a") not in row.runningDays:
        return None
    elapsed = row.durationMin
    if shift is not None and row.toStationDayOffset is not None:
        elapsed = (row.toStationDayOffset - shift) * 1440 + arrival - departure
    if elapsed is None or not 0 < elapsed <= 7 * 1440:
        return None
    if (departure + elapsed) % 1440 != arrival:
        return None
    departure += midnight(day)
    return {
        "number": row.trainNo,
        "name": row.trainName,
        "origin": row.fromStation,
        "originName": row.fromStationName or row.fromStation,
        "destination": row.toStation,
        "destinationName": row.toStationName or row.toStation,
        "departure": departure,
        "arrival": departure + elapsed,
        "startDay": start,
    }


def scheduled_legs(origin, destination, day):
    return [
        leg
        for row in between(origin, destination, day)
        if (leg := scheduled_leg(row, day)) is not None
    ]


def options_through(q, hubs, now_minute, legs_at, *, maximum_days):
    options = [
        {"legs": [leg], "transfers": []}
        for leg in legs_at(q.origin, hubs[0], q.day)
        if leg["departure"] >= now_minute
    ]
    for via, destination in zip(hubs, (*hubs[1:], q.destination)):
        if not options:
            break
        # The schedule does not establish either platform.
        stop = {"code": via, "platform": None, "eta": None, "spread": None}
        walk = risk(
            {"end": stop, "status": "Running"},
            {"start": stop, "status": "Running"},
            q.preferences.model_copy(update={"platform": "Unknown"}),
        )["transfer"]
        earliest = walk + TRANSFER_RESERVE
        arrivals = [option["legs"][-1]["arrival"] for option in options]
        checked_days = sorted(
            {
                datetime.fromtimestamp(minute * 60, IST).date()
                for arrival in arrivals
                for minute in (arrival + earliest, arrival + TRANSFER_WAIT)
            }
        )[:maximum_days]
        outbound = [
            leg for day in checked_days for leg in legs_at(via, destination, day)
        ]
        next_options = []
        for option in options:
            legs = option["legs"]
            inbound = legs[-1]
            used = {leg["number"] for leg in legs}
            for leg in outbound:
                wait = leg["departure"] - inbound["arrival"]
                if leg["number"] in used or not earliest <= wait <= TRANSFER_WAIT:
                    continue
                change = {
                    "station": via,
                    "name": stations.get(via, {}).get(
                        "name", inbound["destinationName"]
                    ),
                    "walk": walk,
                    "walkNote": "Platforms aren't announced yet, so this allows "
                    "for a different platform at a "
                    + walk_estimate(via)["size"]
                    + " station.",
                    "wait": wait,
                    "buffer": wait - walk,
                    "weather": None,
                }
                next_options.append(
                    {"legs": [*legs, leg], "transfers": [*option["transfers"], change]}
                )
        options = sorted(next_options, key=journey_priority)[:24]
    return options


def interchange_forecast(via, first):
    known = stations.get(via)
    if known:
        return station_forecast(
            Call(code=via, name=known["name"], lat=known["lat"], lng=known["lon"])
        )
    try:
        calls = schedule(first["number"]).stations
    except HTTPException:
        return None
    located = [
        c
        for c in calls
        if c.lat is not None
        and c.lng is not None
        and -90 <= c.lat <= 90
        and -180 <= c.lng <= 180
    ]
    stop = next((call for call in plausible(located) if call.code == via), None)
    return station_forecast(stop)


def journey_priority(option):
    legs = option["legs"]
    arrival = legs[-1]["arrival"]
    elapsed = arrival - legs[0]["departure"]
    changes = option["transfers"]
    penalty = 0
    for change in changes:
        weather = change["weather"]
        if weather is None:
            weather_penalty = 30
        else:
            visibility = weather["visibilityM"]
            weather_penalty = 90 if visibility < 500 else 30 if visibility < 1500 else 0
            if not weather["complete"]:
                weather_penalty += 30
            if weather["adverse"]:
                weather_penalty += 180
        penalty += 20 + weather_penalty + 2 * max(0, 30 - change["buffer"])
    return (arrival + elapsed / 4 + penalty, arrival)


@router.post("/journeys")
def journey_search(q: JourneySearch):
    """Compare dated services with up to three same-station changes."""
    current = datetime.now(IST)
    now_minute = int(current.timestamp() // 60)
    if not 0 <= (q.day - current.date()).days <= 120:
        raise HTTPException(422, "Choose a departure date within the next 120 days.")
    if q.origin == q.destination or q.via in (q.origin, q.destination):
        raise HTTPException(422, "Choose different stations for each stop.")

    errors = []
    blocked = False
    remaining = MAX_ROUTE_LOOKUPS
    segments = {}
    boards = {}
    interchanges = {}

    def lookup(fetch_data, *args):
        nonlocal blocked, remaining
        if blocked or remaining <= 0:
            return []
        remaining -= 1
        try:
            return fetch_data(*args)
        except HTTPException as error:
            if error.status_code != 404:
                errors.append(error)
                blocked = error.status_code in (429, 503)
            return []

    def legs_at(origin, destination, day):
        segment = (origin, destination, day)
        if segment not in segments and not blocked and remaining > 0:
            for code in (origin, destination):
                if code not in (q.origin, q.destination):
                    interchanges[code] = None
            segments[segment] = lookup(scheduled_legs, *segment)
        return segments.get(segment, [])

    def board_at(code):
        if code not in boards:
            boards[code] = lookup(train_board, code, q.day)
        return boards[code]

    if q.via:
        paths = [(q.via,)]
        direct = []
    else:
        direct = [
            {"legs": [leg], "transfers": []}
            for leg in legs_at(q.origin, q.destination, q.day)
            if leg["departure"] >= now_minute
        ]
        origin_board = board_at(q.origin)
        destination_board = board_at(q.destination)
        corridor = corridor_changes(q.origin, q.destination)
        candidates = list(
            dict.fromkeys(
                [*corridor, *possible_changes(q, origin_board, destination_board)]
            )
        )
        paths = change_paths(candidates, corridor=bool(corridor))
        feeders = feeder_paths(q, origin_board, destination_board, board_at)
        paths = list(dict.fromkeys([*paths[:1], *feeders, *paths[1:]]))

    connections = []
    for path in paths:
        if blocked:
            break
        connections.extend(
            options_through(
                q, path, now_minute, legs_at, maximum_days=4 if q.via else 2
            )
        )
    if (
        not (direct or connections)
        and errors
        and all(error.status_code == 503 for error in errors)
    ):
        raise errors[0]

    forecasts = {}
    forecast_lookups = 0
    for option in connections:
        for index, change in enumerate(option["transfers"]):
            via = change["station"]
            inbound, outbound = option["legs"][index : index + 2]
            if via not in forecasts:
                if via in stations:
                    forecasts[via] = interchange_forecast(via, inbound)
                elif not blocked and forecast_lookups < MAX_FORECAST_TIMETABLES:
                    forecast_lookups += 1
                    forecasts[via] = interchange_forecast(via, inbound)
                else:
                    forecasts[via] = None
            change["weather"] = interchange_weather(
                forecasts[via], inbound["arrival"], outbound["departure"]
            )

    unique = {}
    for option in sorted([*direct, *connections], key=journey_priority):
        identity = tuple((leg["number"], leg["departure"]) for leg in option["legs"])
        unique.setdefault(
            identity, {**option, "transfer": next(iter(option["transfers"]), None)}
        )
    per_length = Counter()
    journeys = []
    for option in unique.values():
        train_count = len(option["legs"])
        if per_length[train_count] < (8 if train_count == 1 else 4):
            journeys.append(option)
            per_length[train_count] += 1
    return {
        "journeys": journeys,
        "checkedInterchanges": list(interchanges),
        "limited": bool(errors),
        "rush": festivals.around(q.day),
    }


@router.get("/{number}/fog")
def fog(number: Number, day: date):
    today = datetime.now(IST).date()
    if not 0 <= (day - today).days <= 5:
        raise HTTPException(
            422, "Fog outlook covers start dates from today to 5 days ahead."
        )
    train = schedule(number)
    if train.runningDays and day.strftime("%a") not in train.runningDays:
        raise HTTPException(422, f"{number} is not scheduled to start on this weekday.")
    stops = [
        s
        for s in train.stations
        if s.lat is not None
        and s.lng is not None
        and abs(s.lat) <= 90
        and abs(s.lng) <= 180
        and (s.lat or s.lng)
        and (s.arrival or s.departure)
    ]
    stops = plausible(stops)
    if len(stops) > 40:  # keep the request small; always retain the first and last stop
        step = (len(stops) - 1) / 39
        stops = [stops[round(i * step)] for i in range(40)]
    if not stops:
        raise HTTPException(404, "No geolocated stops for this train.")
    hourly = forecast([(s.lat, s.lng) for s in stops])
    out = []
    for s, h in zip(stops, hourly):
        text = s.arrival or s.departure
        if not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", text or ""):
            continue
        hh, mm = map(int, text.split(":"))
        offset = (
            s.arrivalDayOffset
            if s.arrival and s.arrivalDayOffset is not None
            else s.dayOffset
        )
        when = datetime.combine(day, datetime.min.time()) + timedelta(
            days=offset, hours=hh + (mm >= 30)
        )
        stamp = when.strftime("%Y-%m-%dT%H:00")
        try:
            i = h["time"].index(stamp)
            vis, code = h["visibility"][i], h["weather_code"][i]
        except (ValueError, KeyError, IndexError):
            vis = code = None
        out.append(
            {
                "code": s.code,
                "name": s.name,
                "lat": s.lat,
                "lng": s.lng,
                "time": stamp,
                "visibilityM": None if vis is None else round(vis),
                "weatherCode": code,
                "level": fog_level(vis),
            }
        )
    return {
        "trainNo": number,
        "day": day.isoformat(),
        "source": "Open-Meteo forecast at scheduled time",
        "imd": "https://mausam.imd.gov.in/responsive/districtWiseWarning.php",
        "stops": out,
    }
