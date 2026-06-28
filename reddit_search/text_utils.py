"""Small text helpers for keyword extraction and relevance scoring.

Deliberately dependency-free (no nltk/spacy) so the tool stays light.
"""

from __future__ import annotations

import re

# A compact English stopword list — enough to strip the filler from a query
# like "what is the best way to ..." without pulling in a heavy dependency.
STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "if", "while", "is", "are", "was",
    "were", "be", "been", "being", "to", "of", "in", "on", "at", "for", "with",
    "about", "as", "by", "from", "into", "than", "that", "this", "these",
    "those", "it", "its", "i", "you", "we", "they", "he", "she", "do", "does",
    "did", "doing", "how", "what", "when", "where", "which", "who", "whom",
    "why", "can", "could", "should", "would", "will", "shall", "may", "might",
    "must", "my", "your", "our", "their", "his", "her", "me", "us", "them",
    "so", "such", "no", "not", "only", "own", "same", "too", "very", "just",
    "any", "some", "more", "most", "other", "get", "got", "best", "good",
    "want", "need", "really", "vs", "vs.",
}

_TOKEN_RE = re.compile(r"[a-z0-9]+")


def tokenize(text: str) -> list[str]:
    """Lowercase, split into alphanumeric tokens."""
    if not text:
        return []
    return _TOKEN_RE.findall(text.lower())


def keywords(query: str) -> list[str]:
    """Content words from a query, stopwords removed, order preserved, deduped."""
    seen: set[str] = set()
    out: list[str] = []
    for tok in tokenize(query):
        if tok in STOPWORDS or len(tok) < 2:
            continue
        if tok not in seen:
            seen.add(tok)
            out.append(tok)
    # If the query is all stopwords (rare), fall back to the raw tokens.
    return out or [t for t in tokenize(query) if len(t) >= 2]


def relevance(text: str, kw: set[str]) -> float:
    """Fraction of query keywords that appear in ``text`` (0..1).

    A simple, robust proxy for topical relevance that doesn't need embeddings.
    """
    if not kw:
        return 0.0
    toks = set(tokenize(text))
    if not toks:
        return 0.0
    hits = len(kw & toks)
    return hits / len(kw)
