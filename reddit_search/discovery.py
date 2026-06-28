"""Discovery: find relevant subreddits, search threads, and scrape comments."""

from __future__ import annotations

import logging
from typing import Any

from .reddit_client import RedditClient, RedditError
from .models import Subreddit, Post, Comment
from .text_utils import keywords, relevance

log = logging.getLogger("reddit_search.discovery")


# ----------------------------------------------------------------- subreddits
def find_subreddits(
    client: RedditClient, query: str, limit: int = 6
) -> list[Subreddit]:
    """Return the subreddits most relevant to ``query``.

    Reddit's subreddit search matches against a community's name/description,
    so this is exactly the "populate the relevant subreddits" step.
    """
    try:
        data = client.get(
            "/subreddits/search",
            {"q": query, "limit": 25, "include_over_18": "false"},
        )
    except RedditError as exc:
        log.warning("Subreddit search failed: %s", exc)
        return []

    kw = set(keywords(query))
    found: list[Subreddit] = []
    for child in _children(data):
        d = child.get("data", {})
        if d.get("subreddit_type") not in (None, "public", "restricted"):
            continue
        name = d.get("display_name")
        if not name:
            continue
        desc = d.get("public_description") or d.get("title") or ""
        sub = Subreddit(
            name=name,
            title=d.get("title", ""),
            subscribers=int(d.get("subscribers") or 0),
            description=desc,
            relevance=relevance(f"{name} {d.get('title','')} {desc}", kw),
        )
        found.append(sub)

    # Rank: topical relevance first, community size as a tiebreaker. Subscriber
    # count is log-scaled so a giant generic sub can't drown a niche-but-exact one.
    import math

    def score(s: Subreddit) -> float:
        size = math.log10(s.subscribers + 10)
        return s.relevance * 3.0 + size

    found.sort(key=score, reverse=True)
    return found[:limit]


# ---------------------------------------------------------------------- posts
def search_posts(
    client: RedditClient,
    query: str,
    subreddits: list[str] | None = None,
    per_source_limit: int = 12,
    sort: str = "relevance",
    time_filter: str = "all",
) -> list[Post]:
    """Search threads for ``query`` inside ``subreddits`` plus a Reddit-wide pass.

    Results are merged and de-duplicated by post id.
    """
    by_id: dict[str, Post] = {}

    def ingest(data: Any) -> None:
        for child in _children(data):
            post = _parse_post(child.get("data", {}))
            if post and post.id not in by_id:
                by_id[post.id] = post

    # Reddit-wide search catches strong threads in communities we didn't list.
    try:
        ingest(
            client.get(
                "/search",
                {"q": query, "sort": sort, "t": time_filter, "limit": per_source_limit},
            )
        )
    except RedditError as exc:
        log.warning("Global search failed: %s", exc)

    # Targeted search restricted to each relevant subreddit.
    for sub in subreddits or []:
        try:
            ingest(
                client.get(
                    f"/r/{sub}/search",
                    {
                        "q": query,
                        "restrict_sr": 1,
                        "sort": sort,
                        "t": time_filter,
                        "limit": per_source_limit,
                    },
                )
            )
        except RedditError as exc:
            log.warning("Search in r/%s failed: %s", sub, exc)

    return list(by_id.values())


# ------------------------------------------------------------------- comments
def fetch_comments(
    client: RedditClient,
    post: Post,
    limit: int = 30,
    sort: str = "top",
) -> list[Comment]:
    """Fetch top-level comments for a post (sorted by Reddit's ``top``)."""
    try:
        data = client.get(
            f"/r/{post.subreddit}/comments/{post.id}",
            {"limit": limit, "sort": sort, "depth": 1},
        )
    except RedditError as exc:
        log.warning("Comment fetch for %s failed: %s", post.id, exc)
        return []

    # The comments endpoint returns [post_listing, comments_listing].
    if not isinstance(data, list) or len(data) < 2:
        return []

    comments: list[Comment] = []
    for child in _children(data[1]):
        if child.get("kind") != "t1":
            continue  # skip "more comments" stubs
        c = _parse_comment(child.get("data", {}))
        if c:
            comments.append(c)
    return comments


# --------------------------------------------------------------------- parsing
def _children(listing: Any) -> list[dict]:
    if isinstance(listing, dict):
        return listing.get("data", {}).get("children", []) or []
    return []


def _parse_post(d: dict) -> Post | None:
    pid = d.get("id")
    if not pid:
        return None
    return Post(
        id=pid,
        title=d.get("title", ""),
        selftext=d.get("selftext", "") or "",
        score=int(d.get("score") or 0),
        num_comments=int(d.get("num_comments") or 0),
        upvote_ratio=float(d.get("upvote_ratio") or 0.0),
        subreddit=d.get("subreddit", ""),
        permalink=d.get("permalink", ""),
    )


def _parse_comment(d: dict) -> Comment | None:
    cid = d.get("id")
    body = (d.get("body") or "").strip()
    if not cid or not body or body in ("[deleted]", "[removed]"):
        return None
    return Comment(
        id=cid,
        body=body,
        score=int(d.get("score") or 0),
        author=d.get("author", "") or "",
        permalink=d.get("permalink", ""),
    )
