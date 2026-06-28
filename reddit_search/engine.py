"""The orchestrator: query in, sourced answer out."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field

from .reddit_client import RedditClient
from .models import Subreddit, Post
from .text_utils import keywords
from . import discovery, ranking, web_backend
from .synthesis import synthesize, Source, Answer

log = logging.getLogger("reddit_search.engine")


@dataclass
class SearchResult:
    query: str
    subreddits: list[Subreddit] = field(default_factory=list)
    posts: list[Post] = field(default_factory=list)   # ranked, with comments
    answer: Answer | None = None
    backend: str = "direct"   # which path produced the result: direct | web


class OpinionSearchEngine:
    """Runs the full discover → search → scrape → rank → synthesize pipeline.

    The ``backend`` selects how Reddit is reached:

    - ``"direct"`` (default): only scrape Reddit's API. Completely free — no
      API key, no per-query cost.
    - ``"web"``: skip scraping and use Claude's Reddit-restricted web search.
      Requires an ANTHROPIC_API_KEY and incurs per-query API cost.
    - ``"auto"``: scrape Reddit directly; only if Reddit is unreachable *and* a
      Claude key is configured, fall back to the (paid) web backend.
    """

    def __init__(
        self,
        client: RedditClient | None = None,
        max_subreddits: int = 6,
        max_posts: int = 8,
        comments_per_post: int = 25,
        max_sources: int = 14,
        backend: str = "direct",
    ) -> None:
        self.client = client or RedditClient()
        self.max_subreddits = max_subreddits
        self.max_posts = max_posts
        self.comments_per_post = comments_per_post
        self.max_sources = max_sources
        self.backend = backend

    def search(self, query: str, synthesize_answer: bool = True) -> SearchResult:
        # Web-only backend: skip direct scraping entirely.
        if self.backend == "web":
            return self._search_web(query)

        result = self._search_direct(query, synthesize_answer)

        # Auto fallback: direct scraping found nothing (Reddit unreachable or
        # no matches) — try the Claude web backend if it's configured.
        if (
            self.backend == "auto"
            and not result.posts
            and synthesize_answer
            and web_backend.is_available()
        ):
            log.info("Direct Reddit access yielded nothing; trying Claude web backend.")
            web_result = self._search_web(query)
            if web_result.answer and web_result.answer.sources:
                return web_result

        return result

    # --------------------------------------------------------------- direct
    def _search_direct(self, query: str, synthesize_answer: bool) -> SearchResult:
        kw = set(keywords(query))
        result = SearchResult(query=query, backend="direct")

        # 1. Discover the relevant communities.
        result.subreddits = discovery.find_subreddits(
            self.client, query, limit=self.max_subreddits
        )
        sub_names = [s.name for s in result.subreddits]
        log.info("Relevant subreddits: %s", ", ".join(sub_names) or "(none)")

        # 2. Search threads across Reddit + inside those communities.
        posts = discovery.search_posts(self.client, query, subreddits=sub_names)
        log.info("Found %d candidate threads", len(posts))

        # 3. Rank threads, keep the strongest.
        posts = ranking.rank_posts(posts, kw)[: self.max_posts]

        # 4. Scrape and rank comments for each surviving thread.
        for post in posts:
            comments = discovery.fetch_comments(
                self.client, post, limit=self.comments_per_post
            )
            post.comments = ranking.rank_comments(comments, kw)[:5]
        result.posts = posts

        # 5. Build a flat, ranked evidence list and synthesize.
        sources = self._build_sources(posts)
        if synthesize_answer:
            result.answer = synthesize(query, sources)
        return result

    # ------------------------------------------------------------------ web
    def _search_web(self, query: str) -> SearchResult:
        result = SearchResult(query=query, backend="web")
        if not web_backend.is_available():
            from .synthesis import Answer as _A

            result.answer = _A(
                text=(
                    "The Claude web backend needs ANTHROPIC_API_KEY set and the "
                    "`anthropic` package installed."
                ),
                sources=[],
                engine="extractive",
            )
            return result
        result.answer = web_backend.answer_via_web(query, max_sources=self.max_sources)
        return result

    # ------------------------------------------------------------------ helpers
    def _build_sources(self, posts: list[Post]) -> list[Source]:
        """Interleave the best posts and comments into a single ranked source list."""
        candidates: list[tuple[float, Source]] = []
        idx = 0
        for post in posts:
            # The post itself is evidence when it has a self-text body.
            if post.selftext.strip():
                idx += 1
                candidates.append(
                    (
                        post.rank_score,
                        Source(
                            index=idx,
                            kind="post",
                            subreddit=post.subreddit,
                            score=post.score,
                            url=post.url,
                            title=post.title,
                            text=post.selftext,
                        ),
                    )
                )
            for c in post.comments:
                idx += 1
                candidates.append(
                    (
                        c.rank_score,
                        Source(
                            index=idx,
                            kind="comment",
                            subreddit=post.subreddit,
                            score=c.score,
                            url=c.url,
                            title=post.title,
                            text=c.body,
                        ),
                    )
                )

        # Keep the globally strongest evidence, then renumber 1..N so the
        # citation indices the model sees are contiguous.
        candidates.sort(key=lambda t: t[0], reverse=True)
        top = [src for _, src in candidates[: self.max_sources]]
        for new_idx, src in enumerate(top, start=1):
            src.index = new_idx
        return top
