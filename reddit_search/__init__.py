"""Reddit Opinion Search — a search engine over real people's opinions on Reddit.

Given a natural-language query, the engine:
  1. discovers the subreddits most relevant to the query,
  2. searches threads inside them (and Reddit-wide),
  3. scrapes the top posts and comments,
  4. ranks everything by relevance + community score, and
  5. produces a sourced answer (via Claude, or an extractive fallback).
"""

from .engine import OpinionSearchEngine, SearchResult

__all__ = ["OpinionSearchEngine", "SearchResult"]
__version__ = "0.1.0"
