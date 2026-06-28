"""Claude web-search backend.

An alternative to direct Reddit scraping for environments where Reddit's API
is unreachable (corporate networks, sandboxes with egress allowlists, etc.).
It uses the Anthropic API's server-side web-search tool — which runs on
Anthropic's infrastructure — restricted to ``reddit.com`` to find and read
Reddit threads, then returns a sourced answer.

Requires ``ANTHROPIC_API_KEY`` and the ``anthropic`` package.
"""

from __future__ import annotations

import os
import re
import logging

from .synthesis import Answer, Source

log = logging.getLogger("reddit_search.web_backend")

# Overridable so users can pick a cheaper model, e.g. claude-haiku-4-5.
MODEL = os.environ.get("REDDIT_SYNTH_MODEL", "claude-opus-4-8")
# Latest web-search tool variant for the Opus 4.6+ family (dynamic filtering).
WEB_SEARCH_TOOL = {
    "type": "web_search_20260209",
    "name": "web_search",
    "allowed_domains": ["reddit.com", "www.reddit.com", "old.reddit.com"],
    "max_uses": 6,
}

_SUBREDDIT_RE = re.compile(r"reddit\.com/r/([A-Za-z0-9_]+)")


def is_available() -> bool:
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return False
    try:
        import anthropic  # noqa: F401
    except ImportError:
        return False
    return True


def answer_via_web(query: str, max_sources: int = 14) -> Answer | None:
    """Answer ``query`` using Claude's Reddit-restricted web search."""
    try:
        import anthropic
    except ImportError:
        log.info("anthropic package not installed; web backend unavailable.")
        return None

    system = (
        "You are a search engine that answers questions using the collective "
        "opinions of real people on Reddit. Use the web_search tool to find "
        "relevant Reddit threads and read what commenters actually say. Then "
        "write a clear, direct answer grounded in those Reddit discussions.\n"
        "- Search Reddit thoroughly before answering.\n"
        "- Summarize the consensus, and note where opinions diverge and roughly "
        "how common each view is.\n"
        "- Base the answer only on what you find on Reddit; don't pad with "
        "generic advice.\n"
        "- Keep it concise: a short answer, then a few supporting bullets."
    )

    try:
        client = anthropic.Anthropic()
        resp = client.messages.create(
            model=MODEL,
            max_tokens=2500,
            thinking={"type": "adaptive"},
            system=system,
            tools=[WEB_SEARCH_TOOL],
            messages=[{"role": "user", "content": f"Question: {query}"}],
        )
    except Exception as exc:
        log.warning("Claude web search failed (%s).", exc)
        return None

    text = _collect_text(resp)
    sources = _collect_sources(resp, max_sources)
    if not text.strip():
        return None
    return Answer(text=text.strip(), sources=sources, engine="claude-web")


# --------------------------------------------------------------------- parsing
def _collect_text(resp) -> str:
    return "".join(
        b.text for b in resp.content if getattr(b, "type", None) == "text"
    )


def _collect_sources(resp, max_sources: int) -> list[Source]:
    """Build a de-duplicated source list from the model's citations + search hits."""
    seen: dict[str, Source] = {}

    def add(url: str, title: str) -> None:
        if not url or "reddit.com" not in url:
            return
        key = url.split("?")[0]
        if key in seen:
            return
        m = _SUBREDDIT_RE.search(url)
        seen[key] = Source(
            index=len(seen) + 1,
            kind="web",
            subreddit=m.group(1) if m else "",
            score=0,
            url=key,
            title=title or "",
            text="",
        )

    for block in resp.content:
        btype = getattr(block, "type", None)
        # Prefer the URLs the model actually cited in its prose.
        if btype == "text":
            for c in getattr(block, "citations", None) or []:
                add(getattr(c, "url", ""), getattr(c, "title", ""))
        # Fall back to raw search hits.
        elif btype == "web_search_tool_result":
            content = getattr(block, "content", None) or []
            if isinstance(content, list):
                for r in content:
                    add(getattr(r, "url", ""), getattr(r, "title", ""))

    sources = list(seen.values())[:max_sources]
    for i, s in enumerate(sources, start=1):
        s.index = i
    return sources
