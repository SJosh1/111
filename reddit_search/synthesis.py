"""Answer synthesis.

Turns ranked Reddit evidence into a sourced answer. Uses the Claude API
(``claude-opus-4-8``) when available, and otherwise falls back to a purely
extractive summary that quotes the top-voted on-topic comments verbatim.
"""

from __future__ import annotations

import os
import logging
from dataclasses import dataclass

log = logging.getLogger("reddit_search.synthesis")

# Overridable so users can pick a cheaper model, e.g. claude-haiku-4-5.
MODEL = os.environ.get("REDDIT_SYNTH_MODEL", "claude-opus-4-8")


@dataclass
class Source:
    index: int
    kind: str          # "post" or "comment"
    subreddit: str
    score: int
    url: str
    title: str
    text: str


@dataclass
class Answer:
    text: str
    sources: list[Source]
    engine: str        # "claude" or "extractive"


def synthesize(query: str, sources: list[Source]) -> Answer:
    """Produce a sourced answer from ranked evidence."""
    if not sources:
        return Answer(
            text="No relevant Reddit discussions were found for this query.",
            sources=[],
            engine="extractive",
        )

    if os.environ.get("ANTHROPIC_API_KEY"):
        answer = _synthesize_with_claude(query, sources)
        if answer is not None:
            return answer
        log.info("Claude synthesis unavailable; using extractive fallback.")

    return _synthesize_extractive(query, sources)


# ----------------------------------------------------------------- Claude path
def _synthesize_with_claude(query: str, sources: list[Source]) -> Answer | None:
    try:
        import anthropic
    except ImportError:
        log.info("anthropic package not installed; using extractive fallback.")
        return None

    context = _format_sources(sources)
    system = (
        "You are a search engine that answers questions using the collective "
        "opinions of real people on Reddit. You are given ranked excerpts from "
        "Reddit posts and comments. Write a clear, direct answer to the user's "
        "question grounded ONLY in these excerpts.\n"
        "- Cite every claim inline with bracketed source numbers like [1], [3].\n"
        "- Where opinions differ, say so and note roughly how common each view is.\n"
        "- Prefer consensus and highly-upvoted views, but surface useful "
        "dissent.\n"
        "- Do not invent facts that are not in the sources. If the sources are "
        "thin or conflicting, say that plainly.\n"
        "- Keep it concise: a short answer, then a few supporting bullet points."
    )
    user = f"Question: {query}\n\nReddit sources:\n{context}"

    try:
        client = anthropic.Anthropic()
        resp = client.messages.create(
            model=MODEL,
            max_tokens=2000,
            thinking={"type": "adaptive"},
            system=system,
            messages=[{"role": "user", "content": user}],
        )
    except Exception as exc:  # network/auth/etc. — fall back gracefully
        log.warning("Claude request failed (%s); using extractive fallback.", exc)
        return None

    text = "".join(b.text for b in resp.content if getattr(b, "type", None) == "text")
    if not text.strip():
        return None
    return Answer(text=text.strip(), sources=sources, engine="claude")


# ------------------------------------------------------------- extractive path
def _synthesize_extractive(query: str, sources: list[Source]) -> Answer:
    """No-LLM fallback: present the strongest on-topic excerpts with citations."""
    lines = [
        f'Top Reddit opinions for: "{query}"',
        "",
        "(No AI synthesis — showing the highest-ranked relevant excerpts. "
        "Set ANTHROPIC_API_KEY and install `anthropic` for a written answer.)",
        "",
    ]
    for s in sources:
        snippet = _truncate(s.text, 400)
        header = f"[{s.index}] r/{s.subreddit} · {s.score:+d} pts · {s.kind}"
        lines.append(header)
        if s.kind == "post" and s.title:
            lines.append(f"    {s.title}")
        if snippet:
            lines.append(f"    {snippet}")
        lines.append("")
    return Answer(text="\n".join(lines).rstrip(), sources=sources, engine="extractive")


# --------------------------------------------------------------------- helpers
def _format_sources(sources: list[Source]) -> str:
    parts = []
    for s in sources:
        body = _truncate(s.text, 700)
        title = f" — {s.title}" if s.title else ""
        parts.append(
            f"[{s.index}] (r/{s.subreddit}, {s.score:+d} points, {s.kind}){title}\n{body}"
        )
    return "\n\n".join(parts)


def _truncate(text: str, limit: int) -> str:
    text = " ".join((text or "").split())
    if len(text) <= limit:
        return text
    return text[: limit - 1].rsplit(" ", 1)[0] + "…"
