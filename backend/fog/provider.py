"""Read-only provider adapter for a single public train number. Never request PNRs."""

import os
import re
import time
from datetime import date, datetime
from pathlib import Path
from threading import Lock

import httpx
from dotenv import load_dotenv
from fastapi import HTTPException
from pydantic import BaseModel, ValidationError

from .engine import IST

if not os.getenv("AWS_LAMBDA_FUNCTION_NAME"):
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")


class Halt(BaseModel):
    stationName: str
    day: int | None = None
    arrives: str | None = None
    delayMin: int | None = None
    status: str | None = None


class Report(BaseModel):
    trainNumber: str
    trainName: str
    currentLocation: str | None = None
    currentDelayMin: int | None = None
    lastUpdated: str | None = None
    updatedAt: str | None = None
    stops: list[Halt]


cache = {}
lock = Lock()
requests = []


def enabled():
    return (
        bool(os.getenv("IRCTC_API_KEY"))
        and os.getenv("IRCTC_ENABLED", "1") == "1"
        and not os.getenv("AWS_LAMBDA_FUNCTION_NAME")
    )


def lookup(number: str, day: date):
    if not enabled():
        raise HTTPException(503, "Provider disabled")
    if (
        not re.fullmatch(r"[0-9]{5}", number)
        or abs((day - datetime.now(IST).date()).days) > 3
    ):
        raise HTTPException(
            422, "Use five digits and a date within three days of today."
        )
    key = (number, day)
    now = time.monotonic()
    with lock:
        if key in cache and now - cache[key][0] < 120:
            return cache[key][1]
        requests[:] = [t for t in requests if now - t < 3600]
        if len(requests) >= 20:
            raise HTTPException(429, "Demo lookup limit reached. Try later.")
        requests.append(now)
    try:
        response = httpx.get(
            "https://api.irctc.dev/api/v1/live/" + number,
            params={"date": day.isoformat()},
            headers={
                "x-api-key": os.environ["IRCTC_API_KEY"],
                "accept": "application/json",
            },
            timeout=7,
            follow_redirects=False,
        )
        if response.status_code == 429:
            raise HTTPException(429, "Provider quota reached.")
        response.raise_for_status()
        obj = response.json()
        if not isinstance(obj, dict) or not obj.get("success"):
            raise ValueError()
        report = Report.model_validate(obj.get("data"))
        if report.trainNumber != number:
            raise ValueError()
    except (ValueError, ValidationError, httpx.HTTPError):
        raise HTTPException(
            502,
            "No usable provider report. Check the date, key and provider availability.",
        ) from None
    with lock:
        if len(cache) >= 64:
            cache.pop(next(iter(cache)))
        cache[key] = (now, report)
    return report
