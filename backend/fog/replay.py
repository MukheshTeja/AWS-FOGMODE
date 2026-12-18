"""Scripted scenarios and replays.

Every step becomes a TrainStatusUpdated event and runs through the same
dispatch, worker and risk pipeline as a manual update. "Simulation" tapes are
authored scripts. "Replay" tapes play back a sequence of recorded status
updates: the built-in tape is a reconstructed winter fog morning, and any
journey can replay its own recorded history.
"""

TAPES = {
    "fog-morning": {
        "title": "Dense fog morning",
        "mode": "Simulation",
        "summary": "Fog delays the first train, reports go stale, then recover.",
        "steps": [
            ("Dense fog", 0, 0),
            ("Missing updates", 0, 0),
            ("Both delayed", 0, 0),
            ("Recovered", 0, 0),
        ],
    },
    "platform-change": {
        "title": "Platform change at the interchange",
        "mode": "Simulation",
        "summary": "The connecting train moves to a far platform while the "
        "first train runs late, so the walk eats the buffer.",
        "steps": [
            ("Normal", 6, 0),
            ("Platform change", 6, 0),
            ("Platform change", 14, 0),
            ("Recovered", 0, 0),
        ],
    },
    "cancelled-connection": {
        "title": "Connecting train cancelled",
        "mode": "Simulation",
        "summary": "Fog slows the first train, then the connection is "
        "cancelled and a backup train is suggested.",
        "steps": [
            ("Dense fog", 0, 0),
            ("Dense fog", 10, 0),
            ("Cancellation", 10, 0),
        ],
    },
    "winter-replay": {
        "title": "Winter fog morning (reconstructed)",
        "mode": "Replay",
        "summary": "Recorded-style delay reports every few minutes: a slow "
        "build-up in fog, a reporting gap and a partial recovery.",
        "steps": [
            ("Normal", 4, 0),
            ("Normal", 11, 2),
            ("Dense fog", 9, 5),
            ("Missing updates", 9, 5),
            ("Both delayed", 14, 8),
            ("Recovered", 12, 4),
        ],
    },
}


def catalog():
    return [
        {
            "id": k,
            "title": t["title"],
            "mode": t["mode"],
            "summary": t["summary"],
            "steps": len(t["steps"]),
        }
        for k, t in TAPES.items()
    ]


def steps(tape, journey):
    """Scenario dicts for a tape, or the journey's own recorded history."""
    if tape == "history":
        log = [h["scenario"] for h in journey.get("history", [])]
        return log[-12:], "Replay", "Recorded history"
    t = TAPES[tape]
    return (
        [{"kind": k, "first": a, "second": b} for k, a, b in t["steps"]],
        t["mode"],
        t["title"],
    )
