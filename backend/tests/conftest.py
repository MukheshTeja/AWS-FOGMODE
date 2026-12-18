import pytest


@pytest.fixture(autouse=True)
def sample_weather(monkeypatch):
    """Keep the engine deterministic: use the sample weather model unless a test opts in."""
    monkeypatch.setenv("WEATHER_LIVE", "0")
