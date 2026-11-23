"""Shared LLM resolution for all ConnectRwanda AI ADK agents.

Primary: Gemini (Vertex / GEMINI_MODEL).
Fallbacks on 429 / 5xx: Groq → Claude → OpenAI (same order as the Next.js cascade).

Uses ADK's built-in FallbackModel so tool-calling agents keep working across
providers. Keys live in agents/.env (see .env.example).
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
import time
from typing import Any

logger = logging.getLogger("hodari.llm")

# After a Gemini 429, skip it for this many seconds (avoids burning retries).
_GEMINI_COOLDOWN_S = float(os.getenv("HODARI_GEMINI_COOLDOWN_S", "60"))
_gemini_cooldown_until = 0.0

_FRIENDLY_OVERLOAD = (
    "Nos assistants sont temporairement surchargés, réessaie dans un instant. "
    "Our assistants are temporarily overloaded — please try again in a moment."
)


def mark_gemini_cooldown(seconds: float | None = None) -> None:
    """Record that Gemini just returned 429 / quota exhausted."""
    global _gemini_cooldown_until
    ttl = _GEMINI_COOLDOWN_S if seconds is None else seconds
    _gemini_cooldown_until = max(_gemini_cooldown_until, time.monotonic() + ttl)
    logger.warning("[llm] Gemini in cooldown for %.0fs", ttl)


def gemini_in_cooldown() -> bool:
    return time.monotonic() < _gemini_cooldown_until


def _env(name: str) -> str:
    return (os.getenv(name) or "").strip()


# Seconds to wait for Gemini's first answer before switching to the backup model.
FIRST_RESPONSE_TIMEOUT_S = float(os.getenv("GEMINI_FIRST_RESPONSE_TIMEOUT_S", "20"))
GEMINI_BUSY_COOLDOWN_S = float(os.getenv("GEMINI_BUSY_COOLDOWN_S", "300"))
# Some API gateways (Cloudflare) refuse Python's default "Python-urllib" user agent with 403.
_UA = "ConnectRwandaAI/1.0 (+https://github.com/Jocos12/MapForAll)"


def _configured_backups() -> list[Any]:
    """Build LiteLLM / Claude backup model instances for configured keys."""
    backups: list[Any] = []

    groq_key = _env("GROQ_API_KEY")
    if groq_key:
        os.environ.setdefault("GROQ_API_KEY", groq_key)
        try:
            from google.adk.models import LiteLlm

            model = _env("GROQ_MODEL") or "openai/gpt-oss-120b"
            backups.append(LiteLlm(model=f"groq/{model}"))
            logger.info("[llm] Groq backup ready (%s)", model)
        except ImportError as exc:
            logger.warning("[llm] Groq skipped — install litellm / google-adk[extensions]: %s", exc)

    anthropic_key = _env("ANTHROPIC_API_KEY")
    if anthropic_key:
        os.environ.setdefault("ANTHROPIC_API_KEY", anthropic_key)
        try:
            from google.adk.models import Claude

            model = _env("ANTHROPIC_MODEL") or "claude-sonnet-4-5"
            backups.append(Claude(model=model))
            logger.info("[llm] Claude backup ready (%s)", model)
        except Exception as exc:
            # Fall back to LiteLLM Anthropic route if native Claude fails to import.
            try:
                from google.adk.models import LiteLlm

                model = _env("ANTHROPIC_MODEL") or "claude-sonnet-4-5"
                backups.append(LiteLlm(model=f"anthropic/{model}"))
                logger.info("[llm] Claude via LiteLLM ready (%s)", model)
            except Exception:
                logger.warning("[llm] Claude backup skipped: %s", exc)

    openai_key = _env("OPENAI_API_KEY")
    if openai_key:
        os.environ.setdefault("OPENAI_API_KEY", openai_key)
        try:
            from google.adk.models import LiteLlm

            model = _env("OPENAI_MODEL") or "gpt-4.1-mini"
            backups.append(LiteLlm(model=f"openai/{model}"))
            logger.info("[llm] OpenAI backup ready (%s)", model)
        except ImportError as exc:
            logger.warning("[llm] OpenAI skipped — install litellm: %s", exc)

    return backups


def _wrap_gemini_primary(model_name: str):
    """Primary Gemini model, then one lighter model. Retries live only here."""
    import asyncio

    from google.adk.models.base_llm import BaseLlm
    from google.adk.models.registry import LLMRegistry
    from google.genai.errors import APIError
    from typing_extensions import override

    from .retry import MAX_RETRIES, RequestBudget, log_failure_once, retryable_status, status_of

    fallback_name = _env("GEMINI_FALLBACK_MODEL") or "gemini-3.6-flash"
    inner = LLMRegistry.new_llm(model_name)
    fallback = LLMRegistry.new_llm(fallback_name) if fallback_name and fallback_name != model_name else None

    class _BudgetedGemini(BaseLlm):
        model: str = model_name

        @property
        @override
        def capabilities(self):
            return inner.capabilities

        @override
        async def generate_content_async(self, llm_request, stream: bool = False):
            if gemini_in_cooldown():
                logger.info("[llm] skipping Gemini (cooldown active)")
                raise APIError(429, {"error": {"message": "Gemini cooldown after RESOURCE_EXHAUSTED"}})
            budget = RequestBudget()
            logged: dict[str, bool] = {}
            chain = [(model_name, inner, MAX_RETRIES + 1), (fallback_name, fallback, 1)]
            last_error: BaseException | None = None
            attempt = 0
            for name, llm, tries in chain:
                if llm is None:
                    continue
                for index in range(tries):
                    if budget.expired():
                        break
                    attempt += 1
                    try:
                        # A busy Gemini can hang for over a minute before answering 503.
                        # Give up on the first answer after FIRST_RESPONSE_TIMEOUT_S so the
                        # backup model can reply instead of leaving the person waiting.
                        stream_iter = llm.generate_content_async(llm_request, stream=stream).__aiter__()
                        try:
                            first = await asyncio.wait_for(stream_iter.__anext__(), timeout=FIRST_RESPONSE_TIMEOUT_S)
                        except StopAsyncIteration:
                            return
                        except asyncio.TimeoutError:
                            raise APIError(504, {"error": {"message": f"Gemini gave no answer within {FIRST_RESPONSE_TIMEOUT_S:.0f}s", "status": "DEADLINE_EXCEEDED"}})
                        yield first
                        async for chunk in stream_iter:
                            yield chunk
                        return
                    except Exception as error:
                        last_error = error
                        code = status_of(error)
                        log_failure_once(
                            logged,
                            status=code,
                            model=name,
                            attempt=attempt,
                            detail=str(error),
                        )
                        if not retryable_status(code) or index >= tries - 1:
                            break
                        wait = budget.wait(index + 1, error)
                        if wait is None:
                            break
                        await asyncio.sleep(wait)
            # Busy (503) or hanging (504): skip Gemini for 5 minutes so the next messages
            # get the fast backup answer at once instead of waiting 20 s again.
            busy = status_of(last_error) in (503, 504) if last_error is not None else False
            mark_gemini_cooldown(GEMINI_BUSY_COOLDOWN_S if busy else None)
            if last_error is not None:
                raise last_error
            raise APIError(503, {"error": {"message": "Gemini unavailable"}})

        @override
        async def connect(self, llm_request):
            if gemini_in_cooldown():
                raise APIError(429, {"error": {"message": "Gemini cooldown after RESOURCE_EXHAUSTED"}})
            return await inner.connect(llm_request)

    return _BudgetedGemini(model=model_name)


def resolve_agent_model():
    """Gemini with at most two retries, then one lighter model. No second retry loop."""
    primary_name = _env("GEMINI_MODEL") or "gemini-3.5-flash"
    region = _env("GOOGLE_CLOUD_LOCATION") or "global"
    fallback_name = _env("GEMINI_FALLBACK_MODEL") or "gemini-3.6-flash"
    logger.info(
        "[llm] quota/health model=%s region=%s fallback=%s",
        primary_name,
        region,
        fallback_name,
    )
    try:
        return _wrap_gemini_primary(primary_name)
    except Exception as exc:
        logger.warning("[llm] model wrapper unavailable (%s) — using %s", exc, primary_name)
        return primary_name


def friendly_overload_text() -> str:
    return _FRIENDLY_OVERLOAD


_BACKUP_SYSTEM = """You are ConnectRwanda AI, a warm, concise assistant for getting around Rwanda
(Kigali first): places, public transport, accessibility and local businesses. Answer in the
language of the person (Kinyarwanda, French or English), in a few short sentences.
Local acronyms: AUCA = Adventist University of Central Africa, ULK = Kigali Independent
University, UR = University of Rwanda, KCC = Kigali Convention Centre, UGHE = University of
Global Health Equity, CMU-Africa = Carnegie Mellon University Africa, CHUK = University
Teaching Hospital of Kigali, KFH = King Faisal Hospital.
The live map search is busy right now: never invent addresses, prices, opening hours or
schedules. If the person wants places, give general guidance and invite them to try the
search again in a moment. Never send people to another app (Google Maps, etc.): ConnectRwanda AI
is the app they are using.
Answer the question asked, in a natural, warm way, in 2 to 5 short sentences or a short list."""


def _last_user_text(llm_request: Any) -> str:
    for content in reversed(getattr(llm_request, "contents", None) or []):
        if getattr(content, "role", "") != "user":
            continue
        text = "".join(getattr(part, "text", "") or "" for part in (content.parts or [])).strip()
        if text:
            return text[:2000]
    return ""


_SMALL_TALK = re.compile(
    r"^\s*(hi|hello|hey|bonjour|salut|bonsoir|muraho|mwiriwe|amakuru|thanks|thank you|merci|murakoze|ok|okay|cool)\b[\s!.?]*$",
    re.IGNORECASE,
)


async def _web_facts(question: str) -> str:
    """Short web results (Tavily) so the backup model answers facts instead of guessing."""
    typed = question.split("\n[", 1)[0].strip()
    try:
        from ..tools.discovery import expand_aliases

        typed = expand_aliases(typed)
    except Exception:
        pass
    if not typed or _SMALL_TALK.match(typed) or not _env("TAVILY_API_KEY"):
        return ""
    try:
        from ..tools.web_search import _tavily_search

        result = await asyncio.wait_for(_tavily_search(f"{typed} Rwanda"), timeout=8)
    except Exception as exc:
        logger.info("[llm] backup web facts skipped: %s", exc)
        return ""
    if not result:
        return ""
    lines = [f"Summary: {result['answer']}"] if result.get("answer") else []
    for row in result.get("results") or []:
        lines.append(f"- {row.get('title')} ({row.get('site')}): {row.get('content')}")
    return "\n".join(lines)[:3000]


async def _backup_reply(llm_request: Any) -> str | None:
    """When Gemini is overloaded, answer with a backup model (Groq first) and a small prompt.

    The full assistant prompt is too large for free backup plans (Groq free: about 8,000
    tokens a minute), so the backup gets a short persona and the last message only.
    """
    import asyncio

    question = _last_user_text(llm_request)
    if not question or not any(_env(k) for k in ("GROQ_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY")):
        return None
    system = _BACKUP_SYSTEM
    facts = await _web_facts(question)
    if facts:
        system += (
            "\n\nWeb search results for this question (use them; they are more reliable than memory; "
            "if they do not answer, say what you are not sure of):\n" + facts
        )
    try:
        text, provider = await asyncio.wait_for(call_llm_with_fallback(question, system=system), timeout=25)
    except Exception as exc:
        logger.warning("[llm] backup reply failed: %s", str(exc)[:200])
        return None
    logger.info("[llm] backup reply from %s", provider)
    return text or None


async def on_model_error_callback(callback_context, llm_request, error):  # noqa: ANN001
    """Turn a total provider failure into a short user-facing reply (no raw 429)."""
    from google.genai import types
    from google.adk.models import LlmResponse

    detail = str(error or "")
    if any(s in detail.lower() for s in ("429", "resource_exhausted", "quota", "rate limit")):
        mark_gemini_cooldown()
    logger.error("[llm] all providers failed: %s", detail[:300])
    backup = await _backup_reply(llm_request)
    if backup:
        return LlmResponse(content=types.Content(role="model", parts=[types.Part(text=backup)]))
    return LlmResponse(
        content=types.Content(
            role="model",
            parts=[types.Part(text=friendly_overload_text())],
        )
    )


async def call_llm_with_fallback(
    message: str,
    *,
    system: str | None = None,
) -> tuple[str, str]:
    """Simple text completion with the same provider cascade (for non-agent tools).

    Returns (text, provider_name). Raises RuntimeError if every provider fails.
    """
    import json
    import urllib.error
    import urllib.request

    system_text = (system or "You are ConnectRwanda AI. Reply briefly and helpfully.").strip()
    errors: list[str] = []

    # 1) Gemini Developer API key (optional) — skip if in cooldown
    gemini_key = _env("GEMINI_API_KEY")
    if gemini_key and not gemini_in_cooldown():
        model = _env("GEMINI_FALLBACK_MODEL") or "gemini-3.6-flash"
        try:
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{model}:generateContent?key={gemini_key}"
            )
            body = json.dumps({
                "systemInstruction": {"parts": [{"text": system_text}]},
                "contents": [{"role": "user", "parts": [{"text": message}]}],
            }).encode()
            req = urllib.request.Request(
                url, data=body, headers={"Content-Type": "application/json", "User-Agent": _UA}, method="POST"
            )
            with urllib.request.urlopen(req, timeout=45) as res:
                data = json.loads(res.read().decode())
            text = "".join(
                p.get("text", "")
                for c in data.get("candidates") or []
                for p in (c.get("content") or {}).get("parts") or []
            ).strip()
            if text:
                return text, "gemini"
            errors.append("gemini: empty")
        except urllib.error.HTTPError as exc:
            body = exc.read().decode(errors="ignore")[:200]
            if exc.code == 429:
                mark_gemini_cooldown()
            errors.append(f"gemini:{exc.code}:{body}")
        except Exception as exc:
            errors.append(f"gemini:{exc}")

    # 2) OpenAI-compatible: Groq then OpenAI
    for name, key_env, url, model_env, default_model in (
        ("groq", "GROQ_API_KEY", "https://api.groq.com/openai/v1/chat/completions", "GROQ_MODEL", "openai/gpt-oss-120b"),
        ("openai", "OPENAI_API_KEY", "https://api.openai.com/v1/chat/completions", "OPENAI_MODEL", "gpt-4.1-mini"),
    ):
        key = _env(key_env)
        if not key:
            continue
        model = _env(model_env) or default_model
        try:
            body = json.dumps({
                "model": model,
                "messages": [
                    {"role": "system", "content": system_text},
                    {"role": "user", "content": message},
                ],
            }).encode()
            req = urllib.request.Request(
                url,
                data=body,
                headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}", "User-Agent": _UA},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=45) as res:
                data = json.loads(res.read().decode())
            text = ((data.get("choices") or [{}])[0].get("message") or {}).get("content", "").strip()
            if text:
                return text, name
            errors.append(f"{name}: empty")
        except urllib.error.HTTPError as exc:
            detail = ""
            try:
                detail = exc.read().decode(errors="replace")[:200]
            except Exception:
                pass
            errors.append(f"{name}:HTTP {exc.code} {detail}")
        except Exception as exc:
            errors.append(f"{name}:{exc}")

    # 3) Claude
    anthropic_key = _env("ANTHROPIC_API_KEY")
    if anthropic_key:
        model = _env("ANTHROPIC_MODEL") or "claude-sonnet-4-5"
        try:
            body = json.dumps({
                "model": model,
                "max_tokens": 1200,
                "system": system_text,
                "messages": [{"role": "user", "content": message}],
            }).encode()
            req = urllib.request.Request(
                "https://api.anthropic.com/v1/messages",
                data=body,
                headers={
                    "Content-Type": "application/json",
                    "x-api-key": anthropic_key,
                    "anthropic-version": "2023-06-01",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=45) as res:
                data = json.loads(res.read().decode())
            text = "".join(
                b.get("text", "") for b in data.get("content") or [] if isinstance(b, dict)
            ).strip()
            if text:
                return text, "claude"
            errors.append("claude: empty")
        except Exception as exc:
            errors.append(f"claude:{exc}")

    raise RuntimeError("All LLM providers failed: " + "; ".join(errors[:4]))
