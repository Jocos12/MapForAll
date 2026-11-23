"""Free place search with Geoapify (OpenStreetMap data, hosted and stable).

Free plan: 3,000 requests a day, no credit card, commercial use allowed with
the "Powered by Geoapify" credit. Set GEOAPIFY_API_KEY in agents/.env.
Without a key this module does nothing and the search goes straight to the
public OpenStreetMap services (osm_fallback).

Results use the same shape as osm_fallback.normalize_element, so the rest of
the pipeline does not need to know where a place came from.
"""

from __future__ import annotations

import logging
import os
import time
from typing import Any

import httpx

from . import osm_fallback

logger = logging.getLogger(__name__)

_PLACES_URL = "https://api.geoapify.com/v2/places"
_GEOCODE_URL = "https://api.geoapify.com/v1/geocode/search"

# Google-style place type (used across the app) -> Geoapify categories.
_CATEGORIES: dict[str, str] = {
    "cafe": "catering.cafe",
    "coffee_shop": "catering.cafe",
    "restaurant": "catering.restaurant,catering.fast_food,catering.food_court",
    "fast_food_restaurant": "catering.fast_food",
    "bar": "catering.bar,catering.pub",
    "night_club": "adult.nightclub",
    "bakery": "commercial.food_and_drink.bakery",
    "pharmacy": "healthcare.pharmacy",
    "drugstore": "healthcare.pharmacy",
    "hospital": "healthcare.hospital",
    "doctor": "healthcare.clinic_or_praxis",
    "dentist": "healthcare.dentist",
    "hotel": "accommodation.hotel,accommodation.guest_house,accommodation.hostel",
    "lodging": "accommodation",
    "supermarket": "commercial.supermarket",
    "grocery_store": "commercial.supermarket,commercial.convenience,commercial.food_and_drink",
    "convenience_store": "commercial.convenience",
    "market": "commercial.marketplace",
    "shopping_mall": "commercial.shopping_mall",
    "clothing_store": "commercial.clothing",
    "store": "commercial",
    "bank": "service.financial.bank",
    "atm": "service.financial.atm",
    "school": "education.school",
    "university": "education.university,education.college",
    "library": "education.library",
    "museum": "entertainment.museum",
    "tourist_attraction": "tourism.attraction,tourism.sights,entertainment.museum",
    "park": "leisure.park",
    "gym": "sport.fitness",
    "stadium": "sport.stadium",
    "gas_station": "service.vehicle.fuel",
    "bus_station": "public_transport.bus",
    "transit_station": "public_transport",
    "parking": "parking",
    "church": "religion.place_of_worship",
    "mosque": "religion.place_of_worship",
    "place_of_worship": "religion.place_of_worship",
    "police": "service.police",
    "post_office": "service.post",
    "beauty_salon": "service.beauty",
    "hair_care": "service.beauty.hairdresser",
}

_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}
_down_until = 0.0


def api_key() -> str:
    return (os.getenv("GEOAPIFY_API_KEY") or "").strip().strip('"').strip("'")


def enabled() -> bool:
    return bool(api_key()) and time.monotonic() >= _down_until


def _element(props: dict[str, Any]) -> dict[str, Any]:
    """Turn a Geoapify feature into the OSM element shape osm_fallback understands."""
    raw = dict(((props.get("datasource") or {}).get("raw")) or {})
    osm_type = {"n": "node", "w": "way", "r": "relation"}.get(str(raw.get("osm_type") or ""), "node")
    tags = {k: str(v) for k, v in raw.items() if isinstance(v, (str, int, float)) and k not in {"osm_id", "osm_type"}}
    tags.setdefault("name", str(props.get("name") or ""))
    if props.get("street") and "addr:street" not in tags:
        tags["addr:street"] = str(props["street"])
    if props.get("suburb") and "addr:suburb" not in tags:
        tags["addr:suburb"] = str(props["suburb"])
    if props.get("city") and "addr:city" not in tags:
        tags["addr:city"] = str(props["city"])
    return {
        "type": osm_type,
        "id": raw.get("osm_id") or props.get("place_id"),
        "lat": props.get("lat"),
        "lon": props.get("lon"),
        "tags": tags,
        "_address": props.get("formatted") or "",
    }


async def _get(client: httpx.AsyncClient, url: str, params: dict[str, Any]) -> list[dict[str, Any]]:
    global _down_until
    params = {**params, "apiKey": api_key()}
    try:
        resp = await client.get(url, params=params, timeout=httpx.Timeout(6.0, connect=3.0))
    except Exception as exc:
        logger.info("Geoapify request failed: %s", exc)
        return []
    if resp.status_code in (401, 403, 429):
        # Wrong key or the 3,000/day allowance is used up: use OpenStreetMap for a while.
        _down_until = time.monotonic() + 600
        logger.warning("Geoapify HTTP %s: using OpenStreetMap for 10 minutes", resp.status_code)
        return []
    if resp.status_code != 200:
        logger.info("Geoapify HTTP %s: %s", resp.status_code, resp.text[:200])
        return []
    data = resp.json() or {}
    if "features" in data:
        return [f.get("properties") or {} for f in data.get("features") or []]
    return list(data.get("results") or [])


async def search_places(
    text_query: str, lat: float, lng: float, radius_m: float,
    *, included_type: str | None = None, page_size: int = 10,
) -> list[dict[str, Any]]:
    """Places near (lat, lng) for the query, nearest and best-named first. Never raises."""
    if not enabled():
        return []
    place_type = included_type if included_type in _CATEGORIES else osm_fallback.guess_type(text_query)
    words = osm_fallback._name_words(text_query)
    key = f"{osm_fallback._fold(text_query)}|{place_type}|{lat:.3f},{lng:.3f}|{int(radius_m)}"
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < 600:
        return [dict(p) for p in hit[1]][: max(1, page_size)]

    circle = f"circle:{lng:.6f},{lat:.6f},{int(radius_m)}"
    bias = f"proximity:{lng:.6f},{lat:.6f}"
    async with httpx.AsyncClient(headers={"User-Agent": osm_fallback._UA}) as client:
        rows: list[dict[str, Any]] = []
        named: list[dict[str, Any]] = []
        if words or not place_type:
            # A name ("Java House", "Kimironko Market") or a free-text ask: the geocoder.
            # A name is searched across Rwanda, not only in the circle around the person:
            # "AUCA" (Kimironko) is 9 km from the city centre.
            named = await _get(client, _GEOCODE_URL, {
                "text": text_query, "filter": "countrycode:rw", "bias": bias, "limit": 10, "format": "json",
            })
            named = [r for r in named if r.get("name")]
            if place_type:
                # A category search keeps only geocoder hits of that category: "Nigerian
                # food" must not return the Nigerian embassy.
                wanted = tuple(_CATEGORIES[place_type].split(","))
                named = [
                    r for r in named
                    if any(str(c).startswith(wanted) for c in (r.get("categories") or [r.get("category") or ""]))
                ]
        if place_type:
            rows = await _get(client, _PLACES_URL, {
                "categories": _CATEGORIES[place_type], "filter": circle, "bias": bias, "limit": 40,
            })

        # Safety net for names the geocoder misses: OpenStreetMap's own search (Nominatim),
        # 30 km around the person, used only when no geocoder hit carries every name word.
        folded_words = [osm_fallback._fold(w) for w in words]
        extra: list[dict[str, Any]] = []
        def _names_it(name: str) -> bool:
            # Most of the words: the last one is often a neighbourhood ("... Masoro").
            hits = sum(w in osm_fallback._fold(name) for w in folded_words)
            return hits == len(folded_words) or (len(folded_words) >= 3 and hits / len(folded_words) >= 0.6)

        if folded_words and not any(_names_it(str(r.get("name") or "")) for r in named):
            extra = await osm_fallback._nominatim(client, " ".join(words), lat, lng, 30000)
            if not extra and len(words) >= 3:
                extra = await osm_fallback._nominatim(client, " ".join(words[:-1]), lat, lng, 30000)
            extra = [el for el in extra if _names_it((el.get("tags") or {}).get("name", ""))]

        items = [(_element(p), True) for p in named] + [(el, True) for el in extra] + [(_element(p), False) for p in rows]
        seen: set[str] = set()
        places: list[dict[str, Any]] = []
        photo_jobs: list[tuple[dict[str, Any], dict[str, str]]] = []
        for el, is_named in items:
            place = osm_fallback.normalize_element(el, place_type, origin=(lat, lng))
            if not place:
                continue
            fold = osm_fallback._fold(place["name"])
            if fold in seen:
                continue
            seen.add(fold)
            if not place.get("address") and el.get("_address"):
                place["address"] = ", ".join(str(el["_address"]).split(", ")[1:4])
            place["source"] = "openstreetmap"
            place["data_provider"] = "Geoapify"
            place["_named"] = is_named
            places.append(place)
            if any(k in el["tags"] for k in ("wikidata", "wikimedia_commons", "image")):
                photo_jobs.append((place, el["tags"]))
        await osm_fallback.add_commons_photos(client, photo_jobs)

    places.sort(key=lambda p: (
        not p.pop("_named", False) and not any(w in osm_fallback._fold(p["name"]) for w in folded_words),
        p.get("distance_m", 0),
    ))
    logger.info(
        "Geoapify search query=%r type=%s words=%s radius=%s -> %d places",
        text_query, place_type or "-", words, int(radius_m), len(places),
    )
    _cache[key] = (time.monotonic(), places)
    return places[: max(1, page_size)]
