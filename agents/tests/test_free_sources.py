"""Free place, photo and web-search sources: Geoapify, Mapillary, Tavily (no network)."""

from __future__ import annotations

import asyncio

import httpx
import pytest

from hodari.tools import geoapify, maps_client, osm_fallback, street_photos, web_search


def _patch_client(monkeypatch, module, handler):
    real = httpx.AsyncClient

    def factory(*args, **kwargs):
        kwargs["transport"] = httpx.MockTransport(handler)
        return real(*args, **kwargs)

    monkeypatch.setattr(module.httpx, "AsyncClient", factory)


_FEATURES = {
    "features": [
        {"properties": {
            "name": "Java House Kimihurura", "lat": -1.9536, "lon": 30.0921,
            "formatted": "Java House Kimihurura, KG 7 Ave, Kigali, Rwanda",
            "datasource": {"raw": {"osm_id": 11, "osm_type": "n", "amenity": "restaurant", "wheelchair": "yes", "opening_hours": "Mo-Su 07:00-22:00"}},
        }},
        {"properties": {
            "name": "Repub Lounge", "lat": -1.9555, "lon": 30.0900,
            "formatted": "Repub Lounge, Kigali, Rwanda",
            "datasource": {"raw": {"osm_id": 12, "osm_type": "w", "amenity": "restaurant"}},
        }},
    ]
}


def test_geoapify_places_are_normalized(monkeypatch):
    monkeypatch.setenv("GEOAPIFY_API_KEY", "test")
    geoapify._cache.clear()
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.url)
        if "/v2/places" in str(request.url):
            return httpx.Response(200, json=_FEATURES)
        return httpx.Response(200, json={"results": []})

    _patch_client(monkeypatch, geoapify, handler)
    rows = asyncio.run(geoapify.search_places("restaurant", -1.9536, 30.0921, 3000, included_type="restaurant"))
    assert [r["name"] for r in rows] == ["Java House Kimihurura", "Repub Lounge"]
    first = rows[0]
    assert first["accessible"] is True
    assert first["coordinates"] == {"lat": -1.9536, "lng": 30.0921}
    assert first["data_provider"] == "Geoapify"
    assert "catering.restaurant" in str(seen[0])


def test_geoapify_quota_pauses_it(monkeypatch):
    monkeypatch.setenv("GEOAPIFY_API_KEY", "test")
    geoapify._cache.clear()
    _patch_client(monkeypatch, geoapify, lambda r: httpx.Response(429, json={}))
    assert asyncio.run(geoapify.search_places("pharmacy", -1.95, 30.06, 3000)) == []
    assert geoapify.enabled() is False
    geoapify._down_until = 0.0


def test_search_order_uses_geoapify_when_google_has_no_billing(monkeypatch):
    async def google(*a, **k):
        return [], 403

    async def geo(*a, **k):
        return [{"name": "From Geoapify", "photo_url": "/landing/kigali-hills.jpg", "coordinates": {"lat": 1, "lng": 2}}]

    async def osm(*a, **k):  # must not be needed
        raise AssertionError("OSM should not be called when Geoapify answered")

    monkeypatch.setattr(maps_client, "_google_search_text_places", google)
    monkeypatch.setattr(maps_client, "_google_places_down_until", 0.0)
    monkeypatch.setenv("GEOAPIFY_API_KEY", "test")
    monkeypatch.setattr(geoapify, "search_places", geo)
    monkeypatch.setattr(osm_fallback, "search_osm_places", osm)
    monkeypatch.delenv("MAPILLARY_ACCESS_TOKEN", raising=False)
    rows, status = asyncio.run(maps_client.search_text_places("restaurant", 1, 2, 3000))
    assert status == 200 and rows[0]["name"] == "From Geoapify"


def test_mapillary_adds_street_photo_only_when_missing(monkeypatch):
    monkeypatch.setenv("MAPILLARY_ACCESS_TOKEN", "MLY|test")
    street_photos._cache.clear()
    street_photos._down_until = 0.0
    _patch_client(monkeypatch, street_photos, lambda r: httpx.Response(200, json={"data": [
        {"id": "1", "thumb_1024_url": "https://img/old.jpg", "captured_at": 1},
        {"id": "2", "thumb_1024_url": "https://img/new.jpg", "captured_at": 2},
    ]}))
    places = [
        {"name": "A", "photo_url": "/landing/kigali-hills.jpg", "coordinates": {"lat": -1.95, "lng": 30.06}},
        {"name": "B", "photo_url": "https://upload.wikimedia.org/real.jpg", "coordinates": {"lat": -1.96, "lng": 30.07}},
    ]
    asyncio.run(street_photos.add_street_photos(places))
    assert places[0]["street_photo_url"] == "https://img/new.jpg"
    assert places[0]["photo_url"] == "/landing/kigali-hills.jpg"
    assert places[1]["photo_url"] == "https://upload.wikimedia.org/real.jpg"
    assert "street_photo_url" not in places[1]


@pytest.fixture
def no_gemini(monkeypatch):
    async def fail(query):
        return None

    monkeypatch.setattr(web_search, "_gemini_search", fail)


def test_web_search_falls_back_to_tavily(monkeypatch, no_gemini):
    monkeypatch.setenv("TAVILY_API_KEY", "tvly-test")
    _patch_client(monkeypatch, web_search, lambda r: httpx.Response(200, json={
        "answer": "Bus fares in Kigali are distance based.",
        "results": [{"title": "RURA", "url": "https://www.rura.rw/fares", "content": "Fares..."}],
    }))
    out = asyncio.run(web_search.web_search("bus fare Kigali"))
    assert out["status"] == "ok" and out["provider"] == "Tavily"
    assert out["sources"] == ["rura.rw"]


def test_web_search_never_breaks_the_reply(monkeypatch, no_gemini):
    monkeypatch.delenv("TAVILY_API_KEY", raising=False)
    out = asyncio.run(web_search.web_search("anything"))
    assert out["status"] == "unavailable"


def test_weather_uses_open_meteo(monkeypatch):
    from hodari.tools import weather

    def handler(request: httpx.Request) -> httpx.Response:
        if "geocoding" in str(request.url):
            return httpx.Response(200, json={"results": [
                {"name": "Musanze", "country": "Rwanda", "country_code": "RW", "latitude": -1.5, "longitude": 29.6},
            ]})
        return httpx.Response(200, json={
            "current": {"temperature_2m": 19.5, "weather_code": 61, "precipitation": 0.4, "wind_speed_10m": 8},
            "daily": {"time": ["2026-11-22"], "weather_code": [80], "temperature_2m_max": [24], "temperature_2m_min": [14],
                      "precipitation_probability_max": [70]},
        })

    _patch_client(monkeypatch, weather, handler)
    out = asyncio.run(weather.lookup_weather("Musanze"))
    assert out["status"] == "ok" and out["location"] == "Musanze, Rwanda"
    assert out["now"]["conditions"] == "light rain"
    assert out["next_days"][0]["rain_chance_pct"] == 70


def test_overload_answers_with_backup_model(monkeypatch):
    from google.genai import types

    from hodari.llm import resolve

    async def fake(message, *, system=None):
        assert "AUCA" in message and "ConnectRwanda AI" in system
        return "AUCA's Gishushu campus is in Remera, Kigali.", "groq"

    monkeypatch.setenv("GROQ_API_KEY", "gsk_test")
    monkeypatch.setattr(resolve, "call_llm_with_fallback", fake)

    class Req:
        contents = [types.Content(role="user", parts=[types.Part(text="AUCA Gishushu")])]

    out = asyncio.run(resolve.on_model_error_callback(None, Req(), Exception("503 UNAVAILABLE")))
    assert out.content.parts[0].text.startswith("AUCA's Gishushu")


def test_overload_without_backup_key_keeps_friendly_message(monkeypatch):
    from hodari.llm import resolve

    for key in ("GROQ_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"):
        monkeypatch.delenv(key, raising=False)
    out = asyncio.run(resolve.on_model_error_callback(None, object(), Exception("503")))
    assert out.content.parts[0].text == resolve.friendly_overload_text()


def test_hanging_gemini_switches_to_backup(monkeypatch):
    from hodari.llm import resolve

    monkeypatch.setattr(resolve, "FIRST_RESPONSE_TIMEOUT_S", 0.2)

    class Slow:
        async def generate_content_async(self, req, stream=False):
            await asyncio.sleep(5)
            yield "never"

    from google.adk.models.registry import LLMRegistry

    monkeypatch.setattr(LLMRegistry, "new_llm", staticmethod(lambda name: Slow()))
    monkeypatch.setattr(resolve, "gemini_in_cooldown", lambda: False)
    monkeypatch.setattr(resolve, "mark_gemini_cooldown", lambda seconds=None: None)
    model = resolve._wrap_gemini_primary("gemini-test")

    async def run():
        async for _ in model.generate_content_async(object()):
            pass

    import time
    started = time.monotonic()
    with pytest.raises(Exception) as err:
        asyncio.run(run())
    assert "504" in str(err.value) or "no answer" in str(err.value)
    assert time.monotonic() - started < 3


def test_auca_is_the_adventist_university():
    from hodari.tools.discovery import expand_aliases

    assert expand_aliases("AUCA Gishushu") == "Adventist University of Central Africa Gishushu"
    assert expand_aliases("your ur bag") == "your ur bag"


def test_wikipedia_photo_only_for_the_same_place(monkeypatch):
    from hodari.tools import wiki_photos

    wiki_photos._cache.clear()
    pages = {"query": {"pages": {
        "1": {"index": 1, "title": "University of Lay Adventists of Kigali", "thumbnail": {"source": "https://upload/unilak.jpg"}},
        "2": {"index": 2, "title": "Adventist University of Central Africa", "thumbnail": {"source": "https://upload/auca.jpg"},
              "coordinates": [{"lat": -1.951, "lon": 30.104}]},
    }}}
    _patch_client(monkeypatch, wiki_photos, lambda r: httpx.Response(200, json=pages))
    places = [
        {"name": "Adventist University of Central Africa", "coordinates": {"lat": -1.950, "lng": 30.103}, "photo_url": "/place-icons/education.svg"},
        {"name": "Kigali Heights", "coordinates": {"lat": -1.95, "lng": 30.09}},
    ]
    asyncio.run(wiki_photos.add_wikipedia_photos(places))
    assert places[0]["photo_url"] == "https://upload/auca.jpg"
    assert "photo_url" not in places[1]


def test_long_sentence_searches_its_destination():
    from hodari.tools.discovery import search_target

    long_ask = ("Can you show me the from my position to AUCA you know there is 2 campuses of AUCA "
                "but am looking for AUCA Masoro")
    assert search_target(long_ask) == "AUCA Masoro"
    assert search_target("How do I get to Kimironko market from here?") == "Kimironko market"
    assert search_target("Show me hotels close to the airport please") == "Show me hotels close to the airport please"
    assert search_target("restaurants near me") == "restaurants near me"
