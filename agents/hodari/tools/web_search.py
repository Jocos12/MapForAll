"""Web search tool for time-sensitive facts, with a free fallback.

1. Gemini with Google Search grounding (same key as the agents).
2. When Gemini search fails (for example 429: the free AI Studio quota does not
   cover Search grounding) or answers nothing, Tavily is used instead: a web
   search API made for AI agents, free for 1,000 searches a month, no credit
   card. Set TAVILY_API_KEY in agents/.env.
3. When both fail, the tool returns a clear "unavailable" result so the
   assistant still answers the person instead of the whole reply failing.

After a Gemini quota error, Gemini search is skipped for 10 minutes and
Tavily answers directly, so people do not wait for a request that will fail.

Used only for TIME-SENSITIVE facts (events, transit disruptions, news, today's
hours or prices); place discovery still goes through the places pipeline.
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from typing import Any

import httpx

logger = logging.getLogger(__name__)

_SEARCH_INSTRUCTION = """You are ConnectRwanda AI's web-search specialist. Use Google Search to find
CURRENT, factual information from the live web, then answer the query directly.

Rules:
- Return a concise, factual summary (a few sentences or short bullet points), not an essay.
- Include concrete specifics when available: dates, times, prices, line/route names, place names.
- Briefly name your sources. Do NOT paste raw URLs.
- If the search finds nothing relevant, say so plainly instead of guessing.
- Never invent events, schedules, or prices.
"""

_TAVILY_URL = "https://api.tavily.com/search"
_GEMINI_TIMEOUT_S = float(os.getenv("WEB_SEARCH_GEMINI_TIMEOUT_S", "20"))
_gemini_skip_until = 0.0


def _env(name: str) -> str:
    return (os.getenv(name) or "").strip().strip('"').strip("'")


async def _gemini_search(query: str) -> dict[str, Any] | None:
    """Gemini + Google Search grounding. None when unavailable or empty."""
    global _gemini_skip_until
    if time.monotonic() < _gemini_skip_until:
        return None
    try:
        from google import genai
        from google.genai import types

        client = genai.Client()
        response = await asyncio.wait_for(
            client.aio.models.generate_content(
                model=_env("GEMINI_MODEL") or "gemini-3.5-flash",
                contents=query,
                config=types.GenerateContentConfig(
                    system_instruction=_SEARCH_INSTRUCTION,
                    tools=[types.Tool(google_search=types.GoogleSearch())],
                ),
            ),
            timeout=_GEMINI_TIMEOUT_S,
        )
    except Exception as exc:
        text = str(exc)
        quota = "429" in text or "RESOURCE_EXHAUSTED" in text
        _gemini_skip_until = time.monotonic() + (600 if quota else 60)
        logger.warning("web_search: Gemini search failed (%s), using the fallback", "quota" if quota else type(exc).__name__)
        return None
    answer = (getattr(response, "text", None) or "").strip()
    if not answer:
        return None
    sources: list[str] = []
    try:
        meta = response.candidates[0].grounding_metadata
        for chunk in (getattr(meta, "grounding_chunks", None) or [])[:5]:
            web = getattr(chunk, "web", None)
            title = getattr(web, "title", None) if web else None
            if title:
                sources.append(str(title))
    except Exception:
        pass
    return {"answer": answer, "sources": sources, "provider": "Google Search (Gemini)"}


async def _tavily_search(query: str) -> dict[str, Any] | None:
    """Tavily web search. None when no key, quota used up, or nothing found."""
    key = _env("TAVILY_API_KEY")
    if not key:
        return None
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                _TAVILY_URL,
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                json={"query": query, "search_depth": "basic", "include_answer": True, "max_results": 5},
                timeout=httpx.Timeout(15.0, connect=5.0),
            )
    except Exception as exc:
        logger.warning("web_search: Tavily request failed: %s", exc)
        return None
    if resp.status_code != 200:
        logger.warning("web_search: Tavily HTTP %s", resp.status_code)
        return None
    data = resp.json() or {}
    results = data.get("results") or []
    answer = (data.get("answer") or "").strip()
    snippets = [
        {"title": r.get("title"), "content": (r.get("content") or "")[:500], "site": _site(r.get("url"))}
        for r in results[:5]
    ]
    if not answer and not snippets:
        return None
    return {
        "answer": answer,
        "results": snippets,
        "sources": [s["site"] or s["title"] for s in snippets if s["site"] or s["title"]],
        "provider": "Tavily",
    }


def _site(url: Any) -> str:
    text = str(url or "")
    if "://" in text:
        text = text.split("://", 1)[1]
    return text.split("/", 1)[0].removeprefix("www.")


async def web_search(request: str) -> dict[str, Any]:
    """Search the LIVE web for time-sensitive facts the places pipeline can't give:
    events, festivals, concerts, transit disruptions or strikes, news, public
    holidays, current fares and prices, today's opening hours, and any current
    fact about Rwanda or Kigali. Input: a natural-language query. Do NOT use for
    general place discovery (use the planning pipeline for that).
    """
    query = (request or "").strip()
    if not query:
        return {"status": "error", "message": "Empty search query."}
    started = time.perf_counter()
    result = await _gemini_search(query)
    if result is None:
        result = await _tavily_search(query)
    if result is None:
        logger.info("web_search unavailable query=%r", query[:80])
        return {
            "status": "unavailable",
            "message": "Web search is unavailable right now. Tell the person you could not check the web, "
                       "answer only what you know for sure, and suggest an official source.",
        }
    logger.info("web_search provider=%s query=%r %.1fs", result["provider"], query[:80], time.perf_counter() - started)
    return {"status": "ok", **result}


def create_web_search_tool():
    """The web_search function tool the orchestrator can call."""
    from google.adk.tools import FunctionTool

    return FunctionTool(web_search)
