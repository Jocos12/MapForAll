"""Real photos of well-known places from Wikipedia / Wikimedia Commons (free, no key).

Universities, hospitals, hotels, landmarks and markets in Rwanda often have a
Wikipedia page with a photo. A page is used only when its title clearly names
the same place (and, when the page has coordinates, it is within 3 km), so a
photo is never shown for the wrong place.
"""

from __future__ import annotations

import asyncio
import logging
import math
import re
import unicodedata
from typing import Any

import httpx

logger = logging.getLogger(__name__)

_API = "https://{lang}.wikipedia.org/w/api.php"
_UA = "ConnectRwandaAI/1.0 (https://github.com/Jocos12/MapForAll)"
_GENERIC = {
    "the", "of", "and", "de", "du", "des", "la", "le", "les", "kigali", "rwanda", "ltd", "limited",
    "university", "universite", "college", "school", "hotel", "restaurant", "cafe", "hospital", "centre",
    "center", "campus", "market", "masters", "program", "programme", "branch", "office", "main",
}
_cache: dict[str, dict[str, Any] | None] = {}


def _fold(text: str) -> str:
    raw = unicodedata.normalize("NFKD", text or "")
    return "".join(ch for ch in raw if not unicodedata.combining(ch)).lower()


def _tokens(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", _fold(text)) if len(w) >= 3 and w not in _GENERIC}


def _distance_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def _coords(place: dict[str, Any]) -> tuple[float, float] | None:
    c = place.get("coordinates") or {}
    try:
        return float(c.get("lat", place.get("lat"))), float(c.get("lng", place.get("lng")))
    except (TypeError, ValueError):
        return None


def same_place(name: str, title: str) -> bool:
    """The page title names the same place: all distinctive words of the shorter name appear in the other."""
    a, b = _tokens(name), _tokens(title)
    if not a or not b:
        return False
    small, big = (a, b) if len(a) <= len(b) else (b, a)
    return small <= big


async def find_photo(client: httpx.AsyncClient, name: str, near: tuple[float, float] | None = None) -> dict[str, Any] | None:
    """{'url', 'page', 'source'} for the place, or None. Never raises."""
    key = f"{_fold(name)}|{near[0]:.2f},{near[1]:.2f}" if near else _fold(name)
    if key in _cache:
        return _cache[key]
    found: dict[str, Any] | None = None
    for lang in ("en", "fr"):
        try:
            resp = await client.get(
                _API.format(lang=lang),
                params={
                    "action": "query", "format": "json", "generator": "search",
                    "gsrsearch": f"{name} Rwanda", "gsrlimit": 5,
                    "prop": "pageimages|coordinates", "piprop": "thumbnail", "pithumbsize": 1000,
                },
                headers={"User-Agent": _UA},
                timeout=httpx.Timeout(5.0, connect=3.0),
            )
            pages = ((resp.json() or {}).get("query") or {}).get("pages") or {}
        except Exception as exc:
            logger.info("wikipedia photo lookup failed for %r: %s", name, exc)
            continue
        for page in sorted(pages.values(), key=lambda p: p.get("index", 99)):
            thumb = (page.get("thumbnail") or {}).get("source")
            title = str(page.get("title") or "")
            if not thumb or not same_place(name, title):
                continue
            # Only a page about this very place: it must have coordinates, near the place
            # (or at least in Rwanda). An article about a denomination or a chain has none
            # and must not lend its photo to a local branch.
            coords = (page.get("coordinates") or [None])[0]
            if not coords:
                continue
            if near and _distance_km(near, (coords["lat"], coords["lon"])) > 3:
                continue
            if not (-2.9 < coords["lat"] < -1.0 and 28.8 < coords["lon"] < 31.0):
                continue
            found = {"url": thumb, "page": f"https://{lang}.wikipedia.org/wiki/{title.replace(' ', '_')}", "source": "Wikipedia"}
            break
        if found:
            break
    if not found:
        found = await _commons_photo(client, name)
    _cache[key] = found
    return found


async def _commons_photo(client: httpx.AsyncClient, name: str) -> dict[str, Any] | None:
    """A Wikimedia Commons file whose title names the place ("Kimironko Market, Kigali.jpg")."""
    try:
        resp = await client.get(
            "https://commons.wikimedia.org/w/api.php",
            params={
                "action": "query", "format": "json", "generator": "search", "gsrnamespace": 6,
                "gsrsearch": name, "gsrlimit": 10, "prop": "imageinfo", "iiprop": "url|mime", "iiurlwidth": 1000,
            },
            headers={"User-Agent": _UA},
            timeout=httpx.Timeout(5.0, connect=3.0),
        )
        pages = ((resp.json() or {}).get("query") or {}).get("pages") or {}
    except Exception as exc:
        logger.info("commons photo lookup failed for %r: %s", name, exc)
        return None
    wanted = _tokens(name)
    for page in sorted(pages.values(), key=lambda p: p.get("index", 99)):
        info = (page.get("imageinfo") or [{}])[0]
        title = re.sub(r"\.(jpe?g|png|webp)$", "", str(page.get("title") or "").removeprefix("File:"), flags=re.I)
        if info.get("mime") not in ("image/jpeg", "image/png", "image/webp") or not wanted:
            continue
        rwanda = re.compile(r"\b(rwanda|kigali|kimironko|nyamirambo|remera|kacyiru|kicukiro|gisozi|nyarutarama|musanze|huye|rubavu|gisenyi|butare|ruhengeri|muhanga|rwamagana|nyanza|kibuye|karongi)\b")
        if not rwanda.search(_fold(title)) and not rwanda.search(_fold(name)):
            continue
        if wanted <= _tokens(title):
            url = info.get("thumburl") or info.get("url")
            if url:
                return {"url": url, "page": info.get("descriptionurl"), "source": "Wikimedia Commons"}
    return None


async def add_wikipedia_photos(places: list[dict[str, Any]], limit: int = 6) -> None:
    """Give the first places without a real photo their Wikipedia photo. Never raises."""
    def has_photo(place: dict[str, Any]) -> bool:
        url = str(place.get("photo_url") or "")
        return bool(url) and not url.startswith(("/landing/", "/place-icons/"))

    todo = [p for p in places if not has_photo(p) and p.get("name")][:limit]
    if not todo:
        return
    try:
        async with httpx.AsyncClient() as client:
            results = await asyncio.wait_for(
                asyncio.gather(*(find_photo(client, str(p["name"]), _coords(p)) for p in todo), return_exceptions=True),
                timeout=6.0,
            )
    except Exception as exc:
        logger.info("wikipedia photos skipped: %s", exc)
        return
    added = 0
    for place, hit in zip(todo, results):
        if isinstance(hit, dict) and hit.get("url"):
            place["photo_url"] = hit["url"]
            place["photos"] = [hit["url"]]
            place["photo_source"] = hit.get("source") or "Wikipedia"
            added += 1
    logger.info("Wikipedia photos added=%d of %d", added, len(todo))
