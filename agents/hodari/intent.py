"""Lightweight intent routing for Hodari planning requests (Phase C)."""

from __future__ import annotations

import re

LIST_DISCOVERY = "LIST_DISCOVERY"
ITINERARY_PLANNING = "ITINERARY_PLANNING"
# Names used by the fast path. SIMPLE_SEARCH is the list search; PLAN is the full pipeline.
SIMPLE_SEARCH = LIST_DISCOVERY
PLAN = ITINERARY_PLANNING
CHAT = "CHAT"


# The website appends context lines to the typed message, for example
# "[User location: -1.95, 30.06]" or "[Selected place on the map ... category: restaurant ...]".
# They help the AI but must never decide the route or become search words.
_CONTEXT_LINE = re.compile(r"\[(?:User location|Selected place|Lieu sélectionné|Current map|Map view)[^\]]*\]", re.IGNORECASE)


def typed_text(request: str) -> str:
    """Only what the person typed: context lines added by the website are removed."""
    text = _CONTEXT_LINE.sub(" ", request or "")
    lines = [line for line in text.splitlines() if not (line.strip().startswith("[") and line.strip().endswith("]"))]
    return re.sub(r"[ \t]+", " ", "\n".join(lines)).strip()


def has_selected_place(request: str) -> bool:
    return "[selected place" in (request or "").lower()

_CHAT_PATTERNS = (
    r"^\s*(hi|hello|hey|thanks|thank you|murakoze|bonjour|salut|bonsoir|mwiriwe|bite)\b",
    r"\b(who are you|what can you do|help)\b",
)

_ITINERARY_PATTERNS = (
    r"\bitinerary\b",
    r"\bplan\s+(my|a|an|the)\b",
    r"\bfood tour\b",
    r"\bday trip\b",
    r"\bschedule\b",
    r"\b(add|include)\s+(a|another)\s+stop\b",
    r"\bwalking tour\b",
    r"\boptimi[sz]e\b",
    r"\btransport\b",
    r"\bmulti[- ]stop\b",
    r"\bwhat should i do\b",
    r"\b(route|loop)\b",
    r"\b\d+\s*[- ]?hours?\b.+\b(before|after|around|near)\b",
    r"\b(before|after)\s+the\s+match\b",
)

_LIST_PATTERNS = (
    r"\b(find|locate|list|search for|show me|recommend|suggest)\b",
    r"\b(best|top)\s+\d*\s*(restaurant|hotel|cafe|coffee|bar|places?)\b",
    r"\b\d+\s+(restaurant|restaurants|hotel|hotels|cafe|cafes|coffee|bars?|places?)\b",
    # Orchestrator often paraphrases: "4 high-end fine dining restaurants near X"
    r"\b\d{1,2}\b.+\b(restaurants?|hotels?|cafes?|coffee|bars?|places?)\b",
    r"\b(restaurants?|hotels?|cafes?|coffee|bars?|places?|universit\w*|banks?|pharmac\w*|hospitals?|burgers?|supermarkets?|markets?)\s+(near|around|close to)\b",
    r"\bwhere\s+(can|should)\s+i\s+(eat|drink|stay|find)\b",
    r"\bnearby\b",
    # Food asks are place searches: "I'd like to eat Nigerian food", "je veux manger", "ndashaka kurya"
    r"\b(eat|eating|hungry|food|cuisine|lunch|dinner|breakfast|manger|nourriture|d[eé]jeuner|d[iî]ner|kurya|ibiryo)\b",
    # "Am looking for AUCA", "Je cherche Java House", "Where is KCC?", "Ndashaka isoko"
    r"\b(looking for|look for|searching for|je cherche|on cherche|cherche|o[uù] (est|se trouve)|where is|where's|ndashaka|ndashakisha|nshaka|ndashakira)\b",
)


def classify_intent(request: str) -> str:
    """Return LIST_DISCOVERY, ITINERARY_PLANNING or CHAT for what the person typed."""
    request = typed_text(request)
    try:  # "AUCA" -> "Adventist University of Central Africa": the place category becomes visible
        from .tools.discovery import expand_aliases

        request = expand_aliases(request)
    except Exception:
        pass
    lower = request.lower()

    # "Locate me", "where am I": the person's own position, not a place search.
    if re.search(r"\b(locate me|find me|where am i|o[uù] suis[- ]je|localise[- ]moi|ndi he)\b", lower) and not re.search(
        r"\b(route|directions|near|nearby|around|to go)\b", lower
    ):
        return CHAT

    for pattern in _ITINERARY_PATTERNS:
        if re.search(pattern, lower):
            return ITINERARY_PLANNING

    for pattern in _LIST_PATTERNS:
        if re.search(pattern, lower):
            return SIMPLE_SEARCH

    # Bare "restaurants near X" without plan verbs → list.
    if re.search(
        r"\b(restaurant|restaurants|hotel|hotels|cafe|coffee|bar|bars|places?|tomato|tomate|market|supermarket|university|universities|bank|banks|pharmacy|hospital|burger|burgers)\b",
        lower,
    ) and not re.search(r"\bplan\b", lower):
        return SIMPLE_SEARCH

    from .tools.query_intent import modifier_only

    if modifier_only(request):
        return SIMPLE_SEARCH

    for pattern in _CHAT_PATTERNS:
        if re.search(pattern, lower):
            return CHAT

    # Anything that is not a search or a plan is conversation. Do not run the pipeline.
    if not re.search(r"\b(find|show|where|near|cherche|trouve|around)\b", lower):
        return CHAT

    return SIMPLE_SEARCH
