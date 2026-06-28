"""The orchestrator: query in, sourced answer out."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field

from .reddit_client import RedditClient
from .models import Subreddit, Post
from .text_utils import keywords
from . import discovery, ranking
from .synthesis import synthesize, Source, Answer

log = logging.getLogger("reddit_search.engine")


@dataclass
class SearchResult:
    query: str
    subreddits: list[Subreddit] = field(default_factory=list)
    posts: list[Post] = field(default_factory=list)   # ranked, with comments
    answer: Answer | None = None


class OpinionSearchEngine:
    """Runs the full discover → search → scrape → rank → synthesize pipeline."""

    def __init__(
        self,
        client: RedditClient | None = None,
        max_subreddits: int = 6,
        max_posts: int = 8,
        comments_per_post: int = 25,
        max_sources: int = 14,
    ) -> None:
        self.client = client or RedditClient()
        self.max_subreddits = max_subreddits
        self.max_posts = max_posts
        self.comments_per_post = comments_per_post
        self.max_sources = max_sources

    def search(self, query: str, synthesize_answer: bool = True) -> SearchResult:
        kw = set(keywords(query))
        result = SearchResult(query=query)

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
