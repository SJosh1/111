"""Ranking: blend Reddit's community signal with topical relevance."""

from __future__ import annotations

import math

from .models import Post, Comment
from .text_utils import relevance


def _score_signal(score: int) -> float:
    """Log-scale an up/down vote score into a stable 0..~1+ range.

    Reddit scores span orders of magnitude; log scaling stops a single viral
    thread from dominating purely on volume.
    """
    if score <= 0:
        return 0.0
    return math.log10(score + 1) / 4.0  # ~1.0 around 10k upvotes


def rank_posts(posts: list[Post], kw: set[str]) -> list[Post]:
    """Score and sort posts by relevance + popularity + discussion volume."""
    for p in posts:
        p.relevance = relevance(f"{p.title} {p.selftext}", kw)
        discussion = min(p.num_comments / 200.0, 1.0)
        p.rank_score = (
            p.relevance * 2.0
            + _score_signal(p.score) * 1.0
            + discussion * 0.5
            + p.upvote_ratio * 0.3
        )
    posts.sort(key=lambda p: p.rank_score, reverse=True)
    return posts


def rank_comments(comments: list[Comment], kw: set[str]) -> list[Comment]:
    """Score and sort comments by popularity, lightly boosted by relevance.

    Comments are scored mostly on community upvotes (the crowd's verdict),
    with a relevance nudge so on-topic replies float above generic banter.
    """
    for c in comments:
        c.relevance = relevance(c.body, kw)
        length_ok = 1.0 if len(c.body) >= 40 else 0.4  # demote one-liners
        c.rank_score = (_score_signal(c.score) * 1.0 + c.relevance * 0.8) * length_ok
    comments.sort(key=lambda c: c.rank_score, reverse=True)
    return comments
