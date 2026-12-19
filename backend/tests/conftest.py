import pytest


@pytest.fixture(autouse=True)
def demo_mode(monkeypatch):
    """Use the demo timetable and deterministic weather unless a test opts out."""
    monkeypatch.setenv("FOG_DEMO", "1")
    monkeypatch.setenv("WEATHER_LIVE", "0")
