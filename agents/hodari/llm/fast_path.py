"""Rule-based router. A place search never calls Gemini."""

from __future__ import annotations

import json
import logging
import re
from typing import Any

from google.adk.models.llm_response import LlmResponse
from google.genai import types

from ..intent import LIST_DISCOVERY, classify_intent, has_selected_place, typed_text
from ..tools.discovery import _coarse_query, discover_places
from ..tools.query_intent import extract_search_intent, extracted_keyword, parse_user_location
from ..tools.response_cache import get_response_cache

logger = logging.getLogger("hodari.llm")

SEARCH_CACHE_TTL_S = 300


class _StateTool:
    def __init__(self, state: Any) -> None:
        self.state = state


def user_text(ctx: Any) -> str:
    content = getattr(ctx, "user_content", None)
    parts = getattr(content, "parts", None) or []
    return "".join(getattr(part, "text", "") or "" for part in parts).strip()


def templated_places_sentence(count: int, request: str) -> str:
    keyword = extracted_keyword(request)
    if count <= 0:
        return f"I couldn't find places for '{keyword}' near you. I can widen the area if you want."
    noun = "place" if count == 1 else "places"
    return f"Here are {count} {noun} for '{keyword}' near you."


def _cache_key(request: str) -> str:
    """Typed words + rounded location: the selected-place note never changes the key."""
    loc = parse_user_location(request)
    where = f" {loc[0]:.5f},{loc[1]:.5f}" if loc else ""
    return f"search::{_coarse_query(typed_text(request).lower() + where)}"


# A follow-up about the pin the person just tapped ("is it far?", "c'est accessible ?")
# goes to the AI, which can answer and search the web, not to the place list.
_FOLLOW_UP = re.compile(
    r"\b(it|its|there|this|that|here|ce lieu|cet endroit|y aller|là|ici|c'est|aho|hariya|aha)\b",
    re.IGNORECASE,
)


def _response(payload: dict[str, Any], sentence: str) -> LlmResponse:
    body = dict(payload)
    body["say"] = sentence
    return LlmResponse(
        content=types.Content(
            role="model",
            parts=[
                types.Part(
                    function_response=types.FunctionResponse(
                        name="discover_places",
                        response=body,
                    )
                ),
                types.Part(text=sentence),
            ],
        )
    )


async def route_before_model(ctx: Any, llm_request: Any) -> LlmResponse | None:
    """Decide the path in code. Place search returns cards and a template, with no model call."""
    del llm_request
    request = user_text(ctx)
    if not request:
        return None
    intent = classify_intent(request)
    state = ctx.state
    if intent != LIST_DISCOVERY:
        return None
    typed = typed_text(request)
    if has_selected_place(request) and _FOLLOW_UP.search(typed) and not extract_search_intent(typed).category:
        logger.info("[llm] follow-up about the selected place goes to the model: %r", typed[:80])
        return None

    # The cards were already sent in this turn. ADK re-runs the model after a
    # function_response part; answer with a final empty text so the turn ends
    # instead of looping on the cache (seen as hundreds of "cache hit" lines).
    invocation = getattr(ctx, "invocation_id", None)
    if invocation and state.get("fast_path_invocation") == invocation:
        return LlmResponse(content=types.Content(role="model", parts=[types.Part(text="")]))
    if invocation:
        state["fast_path_invocation"] = invocation

    state["intent_type"] = LIST_DISCOVERY
    key = _cache_key(request)
    cache = get_response_cache()
    cached = cache.get(key)
    if cached:
        try:
            payload = json.loads(cached)
        except json.JSONDecodeError:
            payload = None
        if isinstance(payload, dict):
            places = payload.get("candidates") if isinstance(payload.get("candidates"), list) else []
            sentence = templated_places_sentence(len(places), request)
            state["candidates"] = json.dumps(places, ensure_ascii=False)
            state["places_query"] = request
            state["pipeline_once"] = request
            state["pipeline_result"] = cached
            logger.info("[llm] search cache hit keywords=%s places=%d", extracted_keyword(request), len(places))
            return _response(payload, sentence)

    try:
        raw = await discover_places(request, _StateTool(state))  # type: ignore[arg-type]
    except Exception as exc:
        logger.warning("[llm] place search failed before the model: %s", exc)
        sentence = templated_places_sentence(0, request)
        payload = {"intent_type": "LIST_DISCOVERY", "candidates": [], "say": sentence}
        state["candidates"] = "[]"
        state["pipeline_once"] = request
        return _response(payload, sentence)
    try:
        payload = json.loads(raw) if isinstance(raw, str) else {}
    except json.JSONDecodeError:
        payload = {}
    if not isinstance(payload, dict):
        payload = {}
    places = payload.get("candidates") if isinstance(payload.get("candidates"), list) else []
    sentence = templated_places_sentence(len(places), request)
    state["pipeline_once"] = request
    state["pipeline_result"] = raw if isinstance(raw, str) else json.dumps(payload)
    cache.set(key, state["pipeline_result"], ttl=SEARCH_CACHE_TTL_S)
    logger.info(
        "[llm] place search without model keywords=%s places=%d",
        extracted_keyword(request),
        len(places),
    )
    return _response(payload, sentence)
