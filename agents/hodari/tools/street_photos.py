"""Free street-level photos from Mapillary for places without a real picture.

Mapillary is free (a free account gives an access token, MLY|...). Set
MAPILLARY_ACCESS_TOKEN in agents/.env. The photo shows the street right at the
place's position, so it is labelled "Street view (Mapillary)", not presented as
a photo of the business itself. Without a token nothing changes.
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from typing import Any

import httpx

logger = logging.getLogger(__name__)

_IMAGES_URL = "https://graph.mapillary.com/images"
# About 40 m around the place.
_BOX_DEG = 0.00036
_cache: dict[str, str | None] = {}
_down_until = 0.0


def access_token() -> str:
    return (os.getenv("MAPILLARY_ACCESS_TOKEN") or "").strip().strip('"').strip("'")


def _has_real_photo(place: dict[str, Any]) -> bool:
    url = str(place.get("photo_url") or "")
    return bool(url) and not url.startswith("/landing/")


def _coords(place: dict[str, Any]) -> tuple[float, float] | None:
    c = place.get("coordinates") or {}
    lat = c.get("lat", place.get("lat"))
    lng = c.get("lng", place.get("lng"))
    try:
        return float(lat), float(lng)
    except (TypeError, ValueError):
        return None


async def _photo_near(client: httpx.AsyncClient, lat: float, lng: float) -> str | None:
    global _down_until
    key = f"{lat:.4f},{lng:.4f}"
    if key in _cache:
        return _cache[key]
    bbox = f"{lng - _BOX_DEG:.6f},{lat - _BOX_DEG:.6f},{lng + _BOX_DEG:.6f},{lat + _BOX_DEG:.6f}"
    url: str | None = None
    try:
        resp = await client.get(
            _IMAGES_URL,
            params={"access_token": access_token(), "fields": "id,thumb_1024_url,captured_at", "bbox": bbox, "limit": 5},
            timeout=httpx.Timeout(4.0, connect=3.0),
        )
        if resp.status_code in (401, 403, 429):
            _down_until = time.monotonic() + 600
            logger.warning("Mapillary HTTP %s: street photos paused for 10 minutes", resp.status_code)
            return None
        rows = (resp.json() or {}).get("data") or [] if resp.status_code == 200 else []
        rows = sorted(rows, key=lambda r: str(r.get("captured_at") or ""), reverse=True)
        url = next((r.get("thumb_1024_url") for r in rows if r.get("thumb_1024_url")), None)
    except Exception as exc:
        logger.info("Mapillary lookup failed: %s", exc)
        return None
    _cache[key] = url
    return url


async def add_street_photos(places: list[dict[str, Any]], limit: int = 8) -> None:
    """Give up to `limit` places without a real photo a recent street-level photo. Never raises."""
    if not access_token() or time.monotonic() < _down_until:
        return
    todo = [(p, c) for p in places if not _has_real_photo(p) and (c := _coords(p))][:limit]
    if not todo:
        return
    try:
        async with httpx.AsyncClient() as client:
            photos = await asyncio.wait_for(
                asyncio.gather(*(_photo_near(client, c[0], c[1]) for _, c in todo), return_exceptions=True),
                timeout=6.0,
            )
    except Exception as exc:
        logger.info("Mapillary photos skipped: %s", exc)
        return
    added = 0
    for (place, _), photo in zip(todo, photos):
        if isinstance(photo, str) and photo:
            place["photo_url"] = photo
            place["photos"] = [photo]
            place["photo_source"] = "Street view (Mapillary)"
            added += 1
    logger.info("Mapillary street photos added=%d of %d", added, len(todo))
