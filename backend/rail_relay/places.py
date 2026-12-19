"""Stations on the weather page: major Indian stations plus the ones a traveller uses.

A traveller's own stations come first: the stations they searched between, the
station where they change between booked trains, and the stops of journeys they
monitor. Major stations fill the rest of the list. Coordinates for a station
outside the built-in list come from Open-Meteo geocoding and are cached.
"""

import re
import time
from threading import Lock

import httpx

from . import live_weather, store

# Approximate station coordinates for major Indian railway stations.
MAJOR = {
    k: {"name": n, "lat": y, "lon": x}
    for k, n, y, x in [
        ("NDLS", "New Delhi", 28.642, 77.219),
        ("CSMT", "Mumbai CSMT", 18.940, 72.835),
        ("HWH", "Howrah", 22.583, 88.342),
        ("MAS", "Chennai Central", 13.083, 80.275),
        ("SBC", "KSR Bengaluru", 12.978, 77.570),
        ("SC", "Secunderabad", 17.434, 78.501),
        ("ADI", "Ahmedabad", 23.026, 72.601),
        ("PUNE", "Pune", 18.529, 73.874),
        ("LKO", "Lucknow", 26.831, 80.920),
        ("JP", "Jaipur", 26.920, 75.788),
        ("PNBE", "Patna", 25.603, 85.137),
        ("BSB", "Varanasi", 25.327, 82.987),
        ("CNB", "Kanpur Central", 26.454, 80.351),
        ("BPL", "Bhopal", 23.267, 77.413),
        ("NGP", "Nagpur", 21.152, 79.088),
        ("GHY", "Guwahati", 26.182, 91.751),
        ("ASR", "Amritsar", 31.633, 74.868),
        ("TVC", "Thiruvananthapuram", 8.488, 76.952),
    ]
}
DEFAULT_COUNT = 10
PERSONAL_LIMIT = 8
GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
SUFFIX = re.compile(
    r"\b(jn|junction|central|cantt|cantonment|terminus|terminal|city|road|halt|"
    r"railway station|station|rly|jct)\b\.?",
    re.IGNORECASE,
)
lock = Lock()
forecast_cache: dict[tuple[float, float], tuple[float, dict | None]] = {}


def city(name):
    """'Kanpur Central' -> 'Kanpur', 'Agra Cantt' -> 'Agra'."""
    plain = re.sub(r"\(.*?\)", " ", name)
    plain = SUFFIX.sub(" ", plain)
    return " ".join(plain.split()) or name


def geocode(code, name, known=None):
    """Coordinates for a station: built-in table, cached lookup, then Open-Meteo."""
    for table in (known or {}, MAJOR):
        if code in table:
            s = table[code]
            return {"code": code, "name": s["name"], "lat": s["lat"], "lon": s["lon"]}
    key = "geo:" + code
    _, hit = store.read(key)
    if hit.get("lat") is not None:
        return {"code": code, "name": name, "lat": hit["lat"], "lon": hit["lon"]}
    if hit.get("missing", 0) > time.time():
        return None
    try:
        response = httpx.get(
            GEOCODE_URL,
            params={"name": city(name), "count": 1, "countryCode": "IN"},
            timeout=5,
        )
        response.raise_for_status()
        results = response.json().get("results") or []
    except (httpx.HTTPError, ValueError):
        return None
    rev = store.read(key)[0]
    try:
        if not results:
            store.save(key, rev, {"missing": time.time() + 86400})
            return None
        place = results[0]
        lat, lon = float(place["latitude"]), float(place["longitude"])
        store.save(key, rev, {"lat": lat, "lon": lon})
    except Exception:  # A concurrent writer cached it first; this result still holds.
        if not results:
            return None
        lat, lon = float(results[0]["latitude"]), float(results[0]["longitude"])
    return {"code": code, "name": name, "lat": lat, "lon": lon}


def remember(places, found):
    """Put newly used stations first, without duplicates, keeping the newest few."""
    now = int(time.time())
    fresh = [{**s, "at": now} for s in found]
    codes = {s["code"] for s in fresh}
    return (fresh + [p for p in places if p["code"] not in codes])[:PERSONAL_LIMIT]


FIELDS = (
    "visibility",
    "temperature_2m",
    "relative_humidity_2m",
    "dew_point_2m",
    "wind_speed_10m",
    "precipitation",
    "cloud_cover",
)


def hourly(points):
    """Hourly visibility and temperature per (lat, lon), cached for 30 minutes."""
    if not live_weather.enabled():
        return {}
    now = time.monotonic()
    out, missing = {}, []
    with lock:
        for p in points:
            hit = forecast_cache.get(p)
            if hit and hit[0] > now:
                out[p] = hit[1]
            else:
                missing.append(p)
    if missing:
        try:
            response = live_weather.request(
                {
                    "latitude": ",".join(f"{p[0]:.3f}" for p in missing),
                    "longitude": ",".join(f"{p[1]:.3f}" for p in missing),
                    "hourly": ",".join(FIELDS),
                    "timezone": "Asia/Kolkata",
                    "past_days": 1,
                    "forecast_days": 7,
                },
                timeout=8,
            )
            response.raise_for_status()
            body = response.json()
            rows = body if isinstance(body, list) else [body]
            if len(rows) != len(missing):
                raise ValueError("Unexpected forecast shape")
            fetched, ttl = [r["hourly"] for r in rows], 1800
        except (ValueError, KeyError, TypeError, httpx.HTTPError):
            fetched, ttl = [None] * len(missing), 300
        with lock:
            if len(forecast_cache) > 400:
                forecast_cache.clear()
            for p, h in zip(missing, fetched):
                grid = None
                if h:
                    columns = [h.get(f) or [] for f in FIELDS]
                    grid = {
                        t: values
                        for t, *values in zip(h["time"], *columns)
                        if isinstance(values[0], (int, float))
                        and isinstance(values[1], (int, float))
                    }
                forecast_cache[p] = (now + ttl, grid)
                out[p] = grid
    return out


def number(value, digits=0):
    return round(value, digits) if isinstance(value, (int, float)) else None


def fog_hint(temp, dew, wind, humidity, cloud):
    """Radiation fog tends to form on calm, humid nights with a small
    temperature to dew point gap. A hint only, never a forecast."""
    if None in (temp, dew, wind, humidity):
        return None
    gap = temp - dew
    if gap <= 1.5 and wind <= 8 and humidity >= 92:
        return "Fog likely"
    if gap <= 3 and wind <= 12 and humidity >= 85 and (cloud is None or cloud < 70):
        return "Fog possible"
    return None


def day_hours(grid, day):
    """24 IST hours for one day, None where the forecast has no value."""
    hours = []
    for h in range(24):
        stamp = f"{day.isoformat()}T{h:02d}:00"
        hit = grid and grid.get(stamp)
        if not hit:
            hours.append(None)
            continue
        hit = list(hit) + [None] * (len(FIELDS) - len(hit))
        visibility, temp, humidity, dew, wind, rain, cloud = hit[: len(FIELDS)]
        visibility = round(visibility)
        temp_c, dew_c = number(temp, 1), number(dew, 1)
        hours.append(
            {
                "visibility": visibility,
                "temp": round(temp),
                "condition": live_weather.condition(visibility),
                "source": "Open-Meteo",
                "time": stamp,
                "humidity": number(humidity),
                "dewPoint": number(dew),
                "dewGap": None
                if temp_c is None or dew_c is None
                else round(temp_c - dew_c, 1),
                "wind": number(wind),
                "rain": number(rain, 1),
                "cloud": number(cloud),
                "fogHint": fog_hint(
                    temp_c, dew_c, number(wind), number(humidity), number(cloud)
                ),
            }
        )
    return hours
