"""Free weather lookup with Open-Meteo (no key, no billing).

Replaces the Google Maps MCP weather tool on the main assistant: that tool
needed a connection to Google on every message and added a large schema to
every prompt. Open-Meteo answers in well under a second.
"""

from __future__ import annotations

import logging
import re
from typing import Any

import httpx

logger = logging.getLogger(__name__)

_GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"

# WMO weather codes -> short words.
_CODES = {
    0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 48: "fog",
    51: "light drizzle", 53: "drizzle", 55: "heavy drizzle", 61: "light rain", 63: "rain", 65: "heavy rain",
    66: "freezing rain", 67: "freezing rain", 71: "light snow", 73: "snow", 75: "heavy snow",
    80: "light showers", 81: "showers", 82: "heavy showers", 95: "thunderstorm", 96: "thunderstorm with hail",
    99: "thunderstorm with hail",
}
_KIGALI = (-1.9441, 30.0619)


async def _coords(client: httpx.AsyncClient, location: str) -> tuple[float, float, str]:
    text = (location or "").strip()
    match = re.match(r"^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$", text)
    if match:
        return float(match.group(1)), float(match.group(2)), text
    if not text:
        return _KIGALI[0], _KIGALI[1], "Kigali"
    resp = await client.get(_GEOCODE_URL, params={"name": text.split(",")[0], "count": 5, "language": "en"}, timeout=5.0)
    rows = (resp.json() or {}).get("results") or []
    # Prefer a result in Rwanda when the name exists in several countries.
    rows.sort(key=lambda r: r.get("country_code") != "RW")
    if not rows:
        return _KIGALI[0], _KIGALI[1], "Kigali"
    row = rows[0]
    return float(row["latitude"]), float(row["longitude"]), f"{row.get('name')}, {row.get('country', '')}".strip(", ")


async def lookup_weather(location: str) -> dict[str, Any]:
    """Current weather and the next 3 days for a place.

    Args:
        location: a city or place name ("Kigali", "Musanze") or "lat,lng" coordinates.
    """
    try:
        async with httpx.AsyncClient() as client:
            lat, lng, label = await _coords(client, location)
            resp = await client.get(_FORECAST_URL, params={
                "latitude": lat,
                "longitude": lng,
                "current": "temperature_2m,precipitation,weather_code,wind_speed_10m",
                "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
                "timezone": "auto",
                "forecast_days": 3,
            }, timeout=6.0)
            data = resp.json() or {}
    except Exception as exc:
        logger.info("weather lookup failed: %s", exc)
        return {"status": "error", "message": "Weather is unavailable right now."}
    current = data.get("current") or {}
    daily = data.get("daily") or {}
    days = []
    for i, day in enumerate(daily.get("time") or []):
        days.append({
            "date": day,
            "conditions": _CODES.get((daily.get("weather_code") or [None] * 3)[i], "unknown"),
            "max_c": (daily.get("temperature_2m_max") or [None] * 3)[i],
            "min_c": (daily.get("temperature_2m_min") or [None] * 3)[i],
            "rain_chance_pct": (daily.get("precipitation_probability_max") or [None] * 3)[i],
        })
    return {
        "status": "ok",
        "location": label,
        "now": {
            "temperature_c": current.get("temperature_2m"),
            "conditions": _CODES.get(current.get("weather_code"), "unknown"),
            "precipitation_mm": current.get("precipitation"),
            "wind_kmh": current.get("wind_speed_10m"),
        },
        "next_days": days,
        "source": "Open-Meteo",
    }
