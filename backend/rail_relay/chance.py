"""Chance of making a connection, from repeated random trials.

Each trial draws how far the arriving train's time may still move, how far the
departing train's time may move, and how long the walk really takes. Fog and
late running tend to affect both trains, so their draws are correlated. The
spread values come from the delay model or the user's what-if inputs. This is
an estimate, not a trained model.
"""

import hashlib
import random

TRIALS = 2000


def seed(*parts):
    text = "|".join(str(p) for p in parts)
    return int(hashlib.sha256(text.encode()).hexdigest()[:12], 16)


def simulate(wait, walk, arrival_spread, departure_spread, *, correlation=0.3):
    """Return the chance (0-100) and the 10th, 50th and 90th percentile margins.

    wait: planned minutes between arrival and departure at the change.
    walk: estimated minutes to reach the next platform.
    *_spread: about 90% of outcomes fall within this many minutes either way.
    """
    if wait is None or walk is None:
        return None
    rng = random.Random(seed(wait, walk, arrival_spread, departure_spread))
    sa = max(arrival_spread or 0, 1) / 1.645
    sd = max(departure_spread or 0, 1) / 1.645
    margins = []
    made = 0
    for _ in range(TRIALS):
        shared = rng.gauss(0, 1)
        late_in = sa * (
            correlation**0.5 * shared + (1 - correlation) ** 0.5 * rng.gauss(0, 1)
        )
        late_out = sd * (
            correlation**0.5 * shared + (1 - correlation) ** 0.5 * rng.gauss(0, 1)
        )
        # A train almost never leaves earlier than its timetable.
        late_out = max(late_out, -1)
        # Walks run long more often than short: crowds, stairs, a wrong exit.
        walked = walk * rng.lognormvariate(0, 0.15)
        margin = wait - late_in + late_out - walked
        margins.append(margin)
        made += margin >= 0
    margins.sort()

    def pick(q):
        return round(margins[int(q * (TRIALS - 1))])

    return {
        "chance": round(100 * made / TRIALS),
        "low": pick(0.1),
        "likely": pick(0.5),
        "high": pick(0.9),
        "trials": TRIALS,
    }
