"""Festivals and holidays that usually crowd Indian trains.

Dates for moving festivals come from published 2027 holiday calendars
(officeholidays.com, calendarific.com, sarkarijobs.com); Eid dates depend on
moon sighting and are marked tentative. The window says how many days before
and after the date travel tends to be heavy.
"""

from datetime import date, timedelta

# (date, name, days before, days after, note)
EVENTS = [
    (date(2026, 12, 25), "Christmas", 3, 2, ""),
    (date(2026, 12, 31), "New Year", 2, 2, ""),
    (date(2027, 1, 14), "Makar Sankranti and Pongal", 3, 2, ""),
    (date(2027, 1, 26), "Republic Day", 1, 1, ""),
    (date(2027, 3, 10), "Eid al-Fitr", 2, 2, "Date depends on moon sighting."),
    (date(2027, 3, 22), "Holi", 4, 2, ""),
    (date(2027, 5, 17), "Eid al-Adha", 2, 2, "Date depends on moon sighting."),
    (date(2027, 8, 15), "Independence Day", 1, 1, ""),
    (date(2027, 10, 9), "Durga Puja and Dussehra", 5, 3, ""),
    (date(2027, 10, 29), "Diwali", 5, 3, ""),
    (
        date(2027, 11, 4),
        "Chhath Puja",
        4,
        3,
        "Very heavy towards Bihar and eastern Uttar Pradesh.",
    ),
]


def around(day):
    """Festivals whose travel rush covers this date."""
    out = []
    for when, name, before, after, note in EVENTS:
        if when - timedelta(days=before) <= day <= when + timedelta(days=after):
            out.append(
                {
                    "name": name,
                    "date": when.isoformat(),
                    "note": note,
                    "advice": "Trains are usually crowded around "
                    + name
                    + ". Allow extra time at stations and expect long queues.",
                }
            )
    return out
