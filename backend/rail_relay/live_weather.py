"""Open-Meteo hourly forecast for selected stations, keyed by IST hour.

One multi-point request covers every station for yesterday through the next six
days. Results are cached for 30 minutes; a failure is cached for 5 minutes so a
slow upstream never stalls every request.
"""

import os
import time
from datetime import datetime, timedelta, timezone
from threading import Lock

import httpx

IST = timezone(timedelta(hours=5, minutes=30))
URL = "https://api.open-meteo.com/v1/forecast"
CUSTOMER_URL = "https://customer-api.open-meteo.com/v1/forecast"
lock = Lock()
cache = {"expires": 0.0, "grid": None, "fetched": None}


def enabled():
    return os.getenv("WEATHER_LIVE", "1") != "0"


def request(params, *, timeout):
    key = os.getenv("OPEN_METEO_API_KEY")
    if key:
        params = {**params, "apikey": key}
    return httpx.get(
        CUSTOMER_URL if key else URL,
        params=params,
        timeout=timeout,
        follow_redirects=False,
    )


def condition(visibility):
    return "Dense fog" if visibility < 500 else "Mist" if visibility < 1500 else "Fair"


def band(visibility):
    """IMD fog categories by visibility."""
    return (
        "very_dense"
        if visibility < 50
        else "dense"
        if visibility < 200
        else "moderate"
        if visibility < 500
        else "shallow"
        if visibility < 1000
        else "clear"
    )


def fetch(stations):
    codes = list(stations)
    response = request(
        {
            "latitude": ",".join(f"{stations[c]['lat']:.3f}" for c in codes),
            "longitude": ",".join(f"{stations[c]['lon']:.3f}" for c in codes),
            "hourly": "visibility,temperature_2m,weather_code",
            "timezone": "Asia/Kolkata",
            "past_days": 1,
            "forecast_days": 7,
        },
        timeout=6,
    )
    response.raise_for_status()
    body = response.json()
    rows = body if isinstance(body, list) else [body]
    if len(rows) != len(codes):
        raise ValueError("Unexpected forecast shape")
    grid = {}
    for code, row in zip(codes, rows):
        h = row["hourly"]
        grid[code] = {
            t: (v, temp)
            for t, v, temp in zip(h["time"], h["visibility"], h["temperature_2m"])
            if isinstance(v, (int, float)) and isinstance(temp, (int, float))
        }
    return grid


def grid(stations, refresh=False):
    if not enabled():
        return None
    now = time.monotonic()
    with lock:
        if not refresh and cache["expires"] > now:
            return cache["grid"]
    try:
        data, ttl = fetch(stations), 1800
    except (ValueError, KeyError, TypeError, httpx.HTTPError):
        data, ttl = None, 300
    with lock:
        cache.update(expires=now + ttl, grid=data, fetched=int(time.time()))
    return data


def stamp(minute):
    """UTC epoch minute to the nearest IST hour, in Open-Meteo's local format."""
    at = datetime.fromtimestamp((minute + 30) * 60, IST)
    return at.strftime("%Y-%m-%dT%H:00")


def at(code, minute, stations):
    g = grid(stations)
    hit = g and g.get(code, {}).get(stamp(minute))
    if not hit:
        return None
    visibility, temp = hit
    visibility = round(visibility)
    return {
        "visibility": visibility,
        "temp": round(temp),
        "condition": condition(visibility),
        "source": "Open-Meteo",
        "time": stamp(minute),
    }


def bands(day, stations):
    """Worst IMD band per station for an IST day, or None when the forecast is down."""
    g = grid(stations)
    if not g:
        return None
    prefix = day.isoformat()
    out = {}
    for code, hours in g.items():
        values = [v for t, (v, _) in hours.items() if t.startswith(prefix)]
        if values:
            out[code] = band(min(values))
    return out


def updated():
    return cache["fetched"] if cache["grid"] else None
