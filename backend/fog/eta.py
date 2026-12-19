"""Expected delay at the stops a train has not reached yet.

This is a transparent rule, not a trained model: the latest reported delay
carries forward, long-distance trains win back a little time from timetable
slack, and the further ahead a stop is, the wider the range. Every value is
labelled as an estimate in the interface.
"""

import re
from datetime import datetime, timezone

REACHED = {"departed", "arrived", "current", "reached", "passed"}
KM_PER_STOP = 60  # used only when the report has no distances


def service_status(report):
    text = " ".join(
        filter(None, [report.locationStatus, *(s.status for s in report.stops)])
    ).lower()
    if re.search(r"cancel", text):
        return "Cancelled"
    if re.search(r"divert", text):
        return "Diverted"
    if re.search(r"reschedul", text):
        return "Rescheduled"
    if re.search(r"yet to start|not started", text):
        return "Not started"
    return "Running"


def report_age(report, now=None):
    now = now or datetime.now(timezone.utc)
    try:
        updated = datetime.fromisoformat(
            (report.updatedAt or "").replace("Z", "+00:00")
        )
    except ValueError:
        return None
    return round((now - updated).total_seconds() / 60)


def expected(report):
    """Return one entry per stop with the reported or expected delay."""
    stops = report.stops
    reached = [i for i, s in enumerate(stops) if (s.status or "").lower() in REACHED]
    last = reached[-1] if reached else None
    current = report.currentDelayMin
    if current is None and last is not None:
        current = stops[last].delayMin
    out = []
    for i, s in enumerate(stops):
        entry = {
            "stationName": s.stationName,
            "kind": "Reported" if last is not None and i <= last else "Expected",
            "delay": s.delayMin if last is not None and i <= last else None,
            "low": None,
            "high": None,
        }
        if entry["kind"] == "Expected" and current is not None:
            base = stops[last].distanceKm if last is not None else 0
            km = (
                s.distanceKm - base
                if s.distanceKm is not None and base is not None
                else (i - (last if last is not None else 0)) * KM_PER_STOP
            )
            km = max(km, 0)
            late = max(current, 0)
            recovered = min(0.2 * late, 1.5 * km / 100) if late > 15 else 0
            likely = round(current - recovered)
            spread = min(90, 5 + 3 * km / 100 + 0.15 * late)
            entry.update(
                delay=likely,
                low=max(0, round(likely - 0.6 * spread))
                if current >= 0
                else round(likely - 0.6 * spread),
                high=round(likely + spread),
            )
        out.append(entry)
    return out


def position(report):
    status = (report.locationStatus or "").lower()
    if "between" in status or "near" in status or "approach" in status:
        return "Estimated between stations"
    names = {s.stationName.lower() for s in report.stops}
    if report.currentLocation and report.currentLocation.lower() in names:
        return "Reported at a station"
    return "Position not confirmed"
