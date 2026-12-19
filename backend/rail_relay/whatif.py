"""What-if simulator for one change between two trains. Needs no account.

The traveller gives the timetabled arrival and departure at the change and
then tries changes: late trains, fog, a platform change, slower walking.
Nothing is stored and no railway provider is called.
"""

from typing import Literal

from fastapi import APIRouter
from pydantic import Field

from . import chance
from .engine import Strict, profiles

router = APIRouter(prefix="/api")

Clock = Field(pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
Fog = Literal["Clear", "Mist", "Fog", "Dense fog"]
Platform = Literal["Same", "Different", "Unknown"]

# Illustrative assumptions, shown to the traveller in plain words.
FOG = {
    # extra minutes the first train loses, extra uncertainty, slower walk
    "Clear": (0, 0, 0),
    "Mist": (6, 6, 0),
    "Fog": (18, 14, 2),
    "Dense fog": (40, 25, 4),
}
WALK = {"Same": 4, "Different": 15, "Unknown": 22}
FRESHNESS = {"Live report": 8, "Old report": 20, "No report": 30}


class Plan(Strict):
    arrival: str = Clock
    departure: str = Clock
    platform: Platform = "Unknown"
    profile: Literal[tuple(profiles)] = "Standard"  # type: ignore[valid-type]


class Change(Strict):
    firstLate: int = Field(0, ge=0, le=300)
    secondLate: int = Field(0, ge=0, le=180)
    fog: Fog = "Clear"
    platform: Platform | None = None
    profile: Literal[tuple(profiles)] | None = None  # type: ignore[valid-type]
    extra: int = Field(0, ge=0, le=60)
    report: Literal["Live report", "Old report", "No report"] = "Live report"
    cancelled: bool = False


class WhatIf(Strict):
    plan: Plan
    change: Change = Field(default_factory=Change)


def minutes(clock):
    h, m = map(int, clock.split(":"))
    return h * 60 + m


def outcome(
    arrive, depart, platform, profile, *, extra=0, fog="Clear", report="Live report"
):
    lost, doubt, slower = FOG[fog]
    walk = WALK[platform] + profiles[profile] + extra + slower
    arrive += lost
    wait = depart - arrive
    sim = chance.simulate(
        wait,
        walk,
        FRESHNESS[report] + doubt + (6 if platform == "Unknown" else 0),
        6 + doubt // 2,
    )
    margin = wait - walk
    pct = sim["chance"]
    verdict = (
        "You should make it"
        if pct >= 85
        else "Tight, but possible"
        if pct >= 55
        else "Risky"
        if pct >= 25
        else "Likely to miss it"
    )
    return {
        "arrive": arrive,
        "depart": depart,
        "walk": walk,
        "wait": wait,
        "margin": margin,
        "chance": pct,
        "range": {k: sim[k] for k in ("low", "likely", "high")},
        "verdict": verdict,
        "tone": "good" if pct >= 85 else "tight" if pct >= 55 else "bad",
    }


@router.post("/what-if")
def what_if(body: WhatIf):
    p, c = body.plan, body.change
    arrive, depart = minutes(p.arrival), minutes(p.departure)
    if depart < arrive - 180:
        depart += 1440  # the second train leaves after midnight
    baseline = outcome(arrive, depart, p.platform, p.profile)
    platform = c.platform or p.platform
    profile = c.profile or p.profile
    if c.cancelled:
        changed = {
            **outcome(arrive + c.firstLate, depart + c.secondLate, platform, profile),
            "chance": 0,
            "verdict": "Second train cancelled",
            "tone": "bad",
            "range": None,
        }
    else:
        changed = outcome(
            arrive + c.firstLate,
            depart + c.secondLate,
            platform,
            profile,
            extra=c.extra,
            fog=c.fog,
            report=c.report,
        )
    reasons = []
    lost = FOG[c.fog][0]
    if c.firstLate:
        reasons.append(f"The first train arrives {c.firstLate} min late.")
    if lost:
        reasons.append(
            f"{c.fog} usually slows trains, so we add about {lost} min to the first train."
        )
    if c.secondLate:
        reasons.append(
            f"The second train leaves {c.secondLate} min late, which gives you more time."
        )
    if platform != p.platform:
        reasons.append(
            {
                "Same": "Both trains use the same platform, so the walk is short.",
                "Different": "The trains use different platforms, so you need to change platforms.",
                "Unknown": "The platforms are not known yet, so we allow extra walking time.",
            }[platform]
        )
    if profile != p.profile:
        reasons.append(f"Walking as {profile.lower()} adds {profiles[profile]} min.")
    if c.extra:
        reasons.append(f"You added {c.extra} min for food, toilets or tickets.")
    if c.report != "Live report":
        reasons.append(
            "Without a fresh running report the arrival time is less certain."
        )
    if c.cancelled:
        reasons.append("A cancelled train means you need another train.")
    return {
        "baseline": baseline,
        "changed": changed,
        "reasons": reasons,
        "assumptions": "Fog delays, walking times and spreads are typical values, not measurements for your station.",
    }
