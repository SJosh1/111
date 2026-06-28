"""Command-line interface for Reddit Opinion Search."""

from __future__ import annotations

import sys
import json
import logging
import argparse

from .reddit_client import RedditClient, RedditError
from .engine import OpinionSearchEngine, SearchResult


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="redditsearch",
        description="Search Reddit for real people's opinions and get a sourced answer.",
    )
    p.add_argument("query", nargs="+", help='Your question, e.g. "when to shampoo my hair"')
    p.add_argument("--subreddits", type=int, default=6, help="Max relevant subreddits to use (default 6)")
    p.add_argument("--posts", type=int, default=8, help="Max threads to scrape (default 8)")
    p.add_argument("--comments", type=int, default=25, help="Comments fetched per thread (default 25)")
    p.add_argument("--sources", type=int, default=14, help="Max evidence excerpts to cite (default 14)")
    p.add_argument(
        "--backend",
        choices=["direct", "web", "auto"],
        default="direct",
        help="How to reach Reddit. 'direct' (default) scrapes Reddit's API and "
        "is completely free. 'web' uses Claude's Reddit-restricted web search "
        "(needs ANTHROPIC_API_KEY, costs a few cents/query). 'auto' tries "
        "direct then falls back to web only if a key is set.",
    )
    p.add_argument("--no-synth", action="store_true", help="Skip answer synthesis; just list ranked sources")
    p.add_argument("--json", action="store_true", help="Emit machine-readable JSON instead of formatted text")
    p.add_argument("-v", "--verbose", action="store_true", help="Show progress logging on stderr")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    query = " ".join(args.query).strip()

    logging.basicConfig(
        level=logging.INFO if args.verbose else logging.WARNING,
        format="%(levelname)s %(name)s: %(message)s",
        stream=sys.stderr,
    )

    engine = OpinionSearchEngine(
        client=RedditClient(),
        max_subreddits=args.subreddits,
        max_posts=args.posts,
        comments_per_post=args.comments,
        max_sources=args.sources,
        backend=args.backend,
    )

    try:
        result = engine.search(query, synthesize_answer=not args.no_synth)
    except RedditError as exc:
        print(f"error: could not reach Reddit: {exc}", file=sys.stderr)
        return 2
    except KeyboardInterrupt:
        print("\ninterrupted", file=sys.stderr)
        return 130

    if args.json:
        print(json.dumps(_to_dict(result), indent=2))
    else:
        _print_human(result)
    return 0


# ----------------------------------------------------------------- formatting
def _print_human(result: SearchResult) -> None:
    bold = "\033[1m"
    dim = "\033[2m"
    reset = "\033[0m"
    if not sys.stdout.isatty():
        bold = dim = reset = ""

    print(f"\n{bold}Query:{reset} {result.query}")

    if result.subreddits:
        names = ", ".join(f"r/{s.name}" for s in result.subreddits)
        print(f"{dim}Searched:{reset} {names}\n")
    elif result.backend == "web":
        print(f"{dim}Searched Reddit via Claude web search.{reset}\n")
    else:
        print(f"{dim}No relevant subreddits found; used a Reddit-wide search.{reset}\n")

    if result.answer:
        print(f"{bold}Answer{reset} {dim}(via {result.answer.engine}){reset}")
        print("-" * 60)
        print(result.answer.text)
        print()

        if result.answer.sources:
            print(f"{bold}Sources{reset}")
            print("-" * 60)
            for s in result.answer.sources:
                loc = f"r/{s.subreddit}" if s.subreddit else "reddit"
                meta = f" · {s.score:+d} pts" if s.kind != "web" else ""
                print(f"[{s.index}] {loc}{meta} · {s.kind}")
                if s.kind == "web" and s.title:
                    print(f"    {s.title}")
                print(f"    {s.url}")
    else:
        # --no-synth: list ranked threads directly.
        print(f"{bold}Top threads{reset}")
        print("-" * 60)
        for post in result.posts:
            print(f"r/{post.subreddit} · {post.score:+d} pts · {post.num_comments} comments")
            print(f"  {post.title}")
            print(f"  {post.url}")
            for c in post.comments[:2]:
                snippet = " ".join(c.body.split())[:140]
                print(f"    {dim}↳ {c.score:+d}: {snippet}{reset}")
            print()


def _to_dict(result: SearchResult) -> dict:
    return {
        "query": result.query,
        "backend": result.backend,
        "subreddits": [
            {"name": s.name, "subscribers": s.subscribers, "url": s.url}
            for s in result.subreddits
        ],
        "answer": (
            {
                "engine": result.answer.engine,
                "text": result.answer.text,
                "sources": [
                    {
                        "index": s.index,
                        "kind": s.kind,
                        "subreddit": s.subreddit,
                        "score": s.score,
                        "url": s.url,
                        "title": s.title,
                    }
                    for s in result.answer.sources
                ],
            }
            if result.answer
            else None
        ),
        "posts": [
            {
                "title": p.title,
                "subreddit": p.subreddit,
                "score": p.score,
                "num_comments": p.num_comments,
                "url": p.url,
                "top_comments": [
                    {"score": c.score, "body": c.body, "url": c.url}
                    for c in p.comments
                ],
            }
            for p in result.posts
        ],
    }


if __name__ == "__main__":
    raise SystemExit(main())
