"""Lightweight data containers for the pieces of a Reddit search."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Subreddit:
    name: str                     # without the "r/" prefix
    title: str = ""
    subscribers: int = 0
    description: str = ""
    relevance: float = 0.0

    @property
    def url(self) -> str:
        return f"https://www.reddit.com/r/{self.name}"


@dataclass
class Comment:
    id: str
    body: str
    score: int
    author: str
    permalink: str
    relevance: float = 0.0
    rank_score: float = 0.0

    @property
    def url(self) -> str:
        return f"https://www.reddit.com{self.permalink}"


@dataclass
class Post:
    id: str
    title: str
    selftext: str
    score: int
    num_comments: int
    upvote_ratio: float
    subreddit: str
    permalink: str
    relevance: float = 0.0
    rank_score: float = 0.0
    comments: list[Comment] = field(default_factory=list)

    @property
    def url(self) -> str:
        return f"https://www.reddit.com{self.permalink}"
