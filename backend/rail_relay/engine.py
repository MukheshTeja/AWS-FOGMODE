"""All train times are integer UTC minutes. Only the timetable uses local clocks."""

import itertools
from datetime import date, datetime, time, timedelta, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from . import chance, live_weather

IST = timezone(timedelta(hours=5, minutes=30))
# Approximate city coordinates and unverified, illustrative platform timings.
stations = {
    k: {"name": n, "lat": y, "lon": x, "walk": w, "conservative": w + 7}
    for k, n, y, x, w in [
        ("NDLS", "New Delhi", 28.64, 77.22, 18),
        ("ALJN", "Aligarh", 27.89, 78.08, 10),
        ("CNB", "Kanpur Central", 26.46, 80.35, 14),
        ("LKO", "Lucknow", 26.83, 80.92, 13),
        ("PRYJ", "Prayagraj", 25.45, 81.83, 14),
        ("BSB", "Varanasi", 25.33, 82.99, 16),
        ("AGC", "Agra Cantt", 27.16, 77.99, 12),
        ("JP", "Jaipur", 26.92, 75.79, 14),
    ]
}
# Typical walk between two different platforms, by station size. Big
# terminals have long footbridges and many platforms; small stations few.
# Used only when a station has no measured walk of its own.
LARGE = set(
    "HWH SDAH CSMT LTT BCT MMCT DR MAS MS SBC YPR SC HYB KCG NZM DLI ANVT"
    " ADI PUNE BZA GHY PNBE DNR MGS NGP ET BPL ITJ JHS GWL KOTA RTM BRC ST"
    " TATA KGP ASN DHN GAYA GKP ASR LDH UMB CDG JAT JU BKN AII RE ERS TVC"
    " CBE ED SA MDU TPJ VSKP BBS CTC KUR RNC BSP R DURG NJP KIR".split()
)
HUGE = {"HWH", "SDAH", "CSMT", "MAS", "NDLS", "SBC", "SC", "BZA", "ADI"}


def walk_estimate(code):
    if code in HUGE:
        return {"walk": 16, "conservative": 22, "size": "very large"}
    if code in LARGE:
        return {"walk": 12, "conservative": 17, "size": "large"}
    return {"walk": 7, "conservative": 11, "size": "smaller"}


profiles = {
    "Standard": 0,
    "Heavy luggage": 5,
    "Family with children": 7,
    "Elderly traveller": 10,
    "Mobility assistance": 15,
}


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Pref(Strict):
    profile: Literal[
        "Standard",
        "Heavy luggage",
        "Family with children",
        "Elderly traveller",
        "Mobility assistance",
    ] = "Standard"
    extra: int = Field(0, ge=0, le=90)
    platform: Literal["Reported", "Same", "Different", "Unknown"] = "Reported"


class Query(Pref):
    origin: str = "NDLS"
    destination: str = "LKO"
    day: date
    after: time = time(0)
    trains: list[str] = Field(default_factory=list, max_length=4)
    via: list[str] = Field(default_factory=list, max_length=3)
    sort: Literal[
        "Balanced", "Fastest", "Most reliable", "Fewest transfers", "Best buffer"
    ] = "Balanced"

    @model_validator(mode="after")
    def valid(self):
        if self.origin == self.destination or any(
            k not in stations for k in [self.origin, self.destination, *self.via]
        ):
            raise ValueError("Choose different stations from the list")
        if any(n not in services for n in self.trains) or (
            self.via and len(self.via) + 1 != len(self.trains)
        ):
            raise ValueError("Check train numbers and interchange stations")
        if not 2000 <= self.day.year <= 2099:
            raise ValueError("Unsupported year")
        return self


class Scenario(Strict):
    kind: Literal[
        "Normal",
        "Dense fog",
        "Missing updates",
        "Feed lost",
        "Platform change",
        "Cancellation",
        "Both delayed",
        "Recovered",
        "Diversion",
    ] = "Normal"
    first: int = Field(0, ge=0, le=180)
    second: int = Field(0, ge=0, le=180)


def service(name, route, days=range(7)):
    return {
        "name": name,
        "stops": [
            {
                "code": s,
                "minute": int(t[:2]) * 60 + int(t[2:]),
                "platform": p if p != "?" else None,
            }
            for s, t, p in (part.split("/") for part in route.split())
        ],
        "days": list(days),
    }


services = {
    "10101": service("Ganga Express", "NDLS/0600/3 ALJN/0735/2 CNB/1050/4"),
    "10202": service("Gomti Link", "CNB/1130/7 LKO/1250/2"),
    "10204": service("Awadh Express", "CNB/1225/5 LKO/1340/3"),
    "10206": service("Lucknow Intercity", "CNB/1350/? LKO/1510/5"),
    "10303": service(
        "Sangam Mail", "NDLS/0700/1 ALJN/0845/1 CNB/1220/4 PRYJ/1500/3 BSB/1750/2"
    ),
    "10404": service("Capital Express", "NDLS/0830/2 LKO/1610/1 BSB/2040/3"),
    "10505": service("Kashi Link", "LKO/1420/1 BSB/1850/1"),
    "10507": service("Eastern Link", "LKO/1630/3 BSB/2050/2"),
    "10606": service("Yamuna Express", "JP/0120/3 AGC/0520/1 CNB/1020/4"),
    "10608": service("Pink City Link", "JP/0140/1 NDLS/0540/3"),
    "10707": service("Night Mail", "NDLS/2130/2 ALJN/2310/2 CNB/2630/3"),
    "10709": service("Dawn Express", "CNB/0315/2 LKO/0435/1", range(5)),
    "10808": service(
        "Western Mail", "BSB/0500/1 PRYJ/0730/1 CNB/1030/3 AGC/1450/3 JP/1850/1"
    ),
    "10909": service(
        "Delhi Intercity", "BSB/0540/3 LKO/1010/1 CNB/1140/2 ALJN/1450/1 NDLS/1630/3"
    ),
    "10911": service("Delhi Link", "CNB/1315/1 NDLS/1810/5"),
    "10913": service("Aravali Mail", "NDLS/1700/5 AGC/1930/2 JP/2350/3"),
    "10915": service("Evening Link", "CNB/1440/2 PRYJ/1710/1 BSB/2010/2"),
}


def midnight(day):
    return int(datetime.combine(day, time(), IST).timestamp() // 60)


def weather(code, hour):
    i = list(stations).index(code)
    daylight = max(0, 6 - abs(hour - 14))
    visibility = (
        [650, 320, 180, 850, 1200, 2400, 590, 3200][i]
        + daylight * 660
        + abs(6 - hour) * 25
    )
    return {
        "visibility": visibility,
        "temp": 8 + i + daylight,
        "condition": "Dense fog"
        if visibility < 500
        else "Mist"
        if visibility < 1500
        else "Fair",
    }


def conditions(code, minute):
    """Weather at a UTC minute: Open-Meteo when reachable, otherwise the sample model."""
    live = live_weather.at(code, minute, stations)
    if live:
        return live
    hour = (minute + 330 + 30) // 60 % 24
    return {**weather(code, hour), "source": "Sample"}


def instance(number, day, scenario=Scenario(), index=-1):
    svc = services[number]
    kind = scenario.kind
    leading = index == 0
    following = index == 1
    fog = leading and kind in ("Dense fog", "Both delayed")
    delay = (
        (38 if fog else 0) + scenario.first
        if leading
        else (
            (42 if kind == "Both delayed" else 0) + scenario.second if following else 0
        )
    )
    age = (
        (25 if kind == "Missing updates" else 65 if kind == "Feed lost" else 2)
        if leading
        else 2
    )
    status = kind if following and kind in ("Cancellation", "Diversion") else "Running"
    stops = []
    for i, s in enumerate(svc["stops"]):
        at = midnight(day) + s["minute"]
        sample = conditions(s["code"], at)
        # Carry forward last delay, add a bounded trend and a visibility penalty per upcoming stop.
        trend = min(4, delay // 10) if i else 0
        lag = delay + trend + (2 if i and sample["visibility"] < 500 else 0)
        eta = at + lag if age <= 60 and status == "Running" else None
        spread = (4 + 2 * i + (14 if age > 15 else 0)) if eta is not None else None
        stops.append(
            {
                "code": s["code"],
                "scheduled": at,
                "eta": eta,
                "delay": lag if eta is not None else None,
                "spread": spread,
                # A late change moves the connection to a far platform.
                "platform": "10"
                if following and kind == "Platform change" and not i
                else s["platform"],
                "previous": s["platform"]
                if following and kind == "Platform change" and not i
                else None,
                # Forecast at the estimated arrival, so a late train meets the later weather.
                "weather": conditions(s["code"], eta or at),
            }
        )
    return {
        "number": number,
        "name": svc["name"],
        "day": str(day),
        "id": number + "@" + str(day),
        "age": age,
        "status": status,
        "reliability": "Unavailable" if age > 60 else "Stale" if age > 15 else "Fresh",
        "stops": stops,
    }


def leg(train, i, j):
    return {
        **train,
        "stops": train["stops"][i : j + 1],
        "start": train["stops"][i],
        "end": train["stops"][j],
    }


def risk(a, b, p):
    x, y = a["end"], b["start"]
    platform = p.platform
    if platform == "Reported":
        platform = (
            "Unknown"
            if not x["platform"] or not y["platform"]
            else "Same"
            if x["platform"] == y["platform"]
            else "Different"
        )
    station = stations.get(x["code"]) or walk_estimate(x["code"])
    walk = (
        {"Same": 4, "Different": station["walk"], "Unknown": station["conservative"]}[
            platform
        ]
        + profiles[p.profile]
        + p.extra
        # Crowds and re-announcements after a late platform change.
        + (6 if y.get("previous") else 0)
    )
    wait = None if None in (y["eta"], x["eta"]) else y["eta"] - x["eta"]
    margin = wait - walk if wait is not None else None
    uncertainty = (
        (x["spread"] or 0) + (y["spread"] or 0) + (7 if platform == "Unknown" else 2)
    )
    blocked = next((t["status"] for t in (a, b) if t["status"] != "Running"), None)
    score = (
        100
        if blocked
        else None
        if margin is None
        else max(0, min(100, round(60 - 32 * margin / uncertainty)))
    )
    level = (
        "Unknown"
        if score is None
        else "Critical"
        if score >= 70
        else "High"
        if score >= 40
        else "Moderate"
        if score >= 20
        else "Low"
    )
    action = (
        f"{blocked} reported. Check another service."
        if blocked
        else {
            "Unknown": "Confirm train times with the station before deciding.",
            "Critical": "Check a later train now. Do not rush.",
            "High": "Compare backup trains now.",
            "Moderate": "Check the platform and keep monitoring.",
            "Low": "Keep monitoring for changes.",
        }[level]
    )
    return {
        "station": x["code"],
        "changed": y.get("previous"),
        "transfer": walk,
        "platform": platform,
        "wait": wait,
        "buffer": margin,
        "score": score,
        "level": level,
        "action": action,
        "uncertainty": uncertainty if wait is not None else None,
        "feasible": margin is not None and margin >= 0,
    }


def odds(r, a, b):
    """Add the chance of making the change. Unknown when either time is missing."""
    if r["wait"] is None or r["score"] == 100:
        return {**r, "chance": None if r["wait"] is None else 0, "range": None}
    platform_doubt = 6 if r["platform"] == "Unknown" else 0
    sim = chance.simulate(
        r["wait"],
        r["transfer"],
        (a["end"]["spread"] or 0) + platform_doubt,
        b["start"]["spread"] or 0,
    )
    return {
        **r,
        "chance": sim["chance"],
        "range": {k: sim[k] for k in ("low", "likely", "high")},
    }


def describe(legs, p):
    risks = [odds(risk(a, b, p), a, b) for a, b in itertools.pairwise(legs)]
    weakest = max(
        range(len(risks)),
        key=lambda i: risks[i]["score"] if risks[i]["score"] is not None else 99,
        default=None,
    )
    start, end = legs[0]["start"], legs[-1]["end"]
    visibility = min(s["weather"]["visibility"] for t in legs for s in t["stops"])
    return {
        "legs": legs,
        "risks": risks,
        "weakest": weakest,
        "minutes": (end["eta"] or end["scheduled"]) - start["scheduled"],
        "visibility": visibility,
        "key": "|".join(t["id"] + ":" + t["end"]["code"] for t in legs),
    }


def search(q: Query, prefix=None, exclude=None, overrides=None, excluded_runs=None):
    """Bounded time-dependent enumeration, including previous-day overnight runs."""
    prefix = prefix or []
    start = midnight(q.day) + q.after.hour * 60 + q.after.minute
    trains = []
    excluded_runs = set(excluded_runs or [])
    for offset in (-1, 0, 1, 2):
        day = q.day + timedelta(days=offset)
        for n, svc in services.items():
            if day.weekday() not in svc["days"]:
                continue
            train = (overrides or {}).get(n + "@" + str(day)) or instance(n, day)
            if (
                train["id"] != exclude
                and train["id"] not in excluded_runs
                and train["status"] == "Running"
            ):
                trains.append(train)
    routes = []

    def visit(path, code, seen):
        if len(path) >= 4:
            return
        ready = path[-1]["end"]["eta"] if path else start
        if ready is None:
            return
        for train in trains:
            if q.trains and (
                len(path) >= len(q.trains) or train["number"] != q.trains[len(path)]
            ):
                continue
            if any(t["number"] == train["number"] for t in path):
                continue
            for i, s in enumerate(train["stops"][:-1]):
                if s["code"] != code or s["eta"] is None or s["eta"] < ready:
                    continue
                if s["eta"] >= (ready + 720 if path else midnight(q.day) + 1440):
                    continue
                for j in range(i + 1, len(train["stops"])):
                    dest = train["stops"][j]["code"]
                    if dest in seen:
                        break
                    if q.via and dest != (q.via + [q.destination])[len(path)]:
                        continue
                    item = leg(train, i, j)
                    if path and not risk(path[-1], item, q)["feasible"]:
                        continue
                    if dest == q.destination:
                        if not q.trains or len(q.trains) == len(path) + 1:
                            routes.append(describe(path + [item], q))
                    else:
                        visit(path + [item], dest, seen | {dest})

    visit(
        prefix,
        prefix[-1]["end"]["code"] if prefix else q.origin,
        {q.origin, *[item["end"]["code"] for item in prefix]},
    )

    def rank(r):
        legs = r["legs"]
        score = max((c["score"] for c in r["risks"]), default=0)
        buffer = min((c["buffer"] for c in r["risks"]), default=0)
        fog = 15 if r["visibility"] < 500 else 0
        arrival = legs[-1]["end"]["eta"]
        cost = {
            "Fastest": r["minutes"],
            "Most reliable": score + fog,
            "Fewest transfers": len(legs),
            "Best buffer": -buffer,
            "Balanced": arrival + score * 2 + len(legs) * 14 + fog,
        }
        return cost[q.sort], arrival, len(legs)

    return sorted(routes, key=rank)[:8]


def evaluate(j, scenario=None, pref=None):
    q = Query(**j["query"])
    sc = scenario or Scenario(**j["scenario"])
    if pref:
        q = q.model_copy(update=pref.model_dump())
    legs = []
    overrides = {}
    code = q.origin
    for k, part in enumerate(j["key"].split("|")):
        run, dest = part.split(":")
        number, day = run.split("@")
        t = instance(number, date.fromisoformat(day), sc, k)
        overrides[run] = t
        codes = [s["code"] for s in t["stops"]]
        legs.append(leg(t, codes.index(code), codes.index(dest)))
        code = dest
    result = describe(legs, q)
    alts = []
    if result["weakest"] is not None:
        cut = result["weakest"] + 1
        alts = search(
            q.model_copy(update={"trains": [], "via": [], "sort": "Balanced"}),
            legs[:cut],
            legs[cut]["id"],
            overrides,
            j.get("cancelled_runs", []),
        )[:3]
    return {**result, "alternatives": alts}
