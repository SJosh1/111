#!/usr/bin/env python3
"""Convenience entry point so you can run `python redditsearch.py "<query>"`."""

from reddit_search.cli import main

if __name__ == "__main__":
    raise SystemExit(main())
