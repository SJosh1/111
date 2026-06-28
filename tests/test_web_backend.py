"""Offline tests for the Claude web-search backend and auto-fallback,
using stand-in objects (no network, no API key needed)."""

import os
import sys
import types
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from reddit_search import web_backend, engine as engine_mod
from reddit_search.engine import OpinionSearchEngine
from reddit_search.synthesis import Answer, Source


def _ns(**kw):
    return types.SimpleNamespace(**kw)


def _fake_response():
    """Mimic an anthropic Message.content with a cited text block and search hits."""
    citation = _ns(url="https://www.reddit.com/r/Hair/comments/p1/x/?utm=1",
                   title="How often to shampoo")
    text_block = _ns(type="text",
                     text="Most Redditors say every 2-3 days [1].",
                     citations=[citation])
    search_hit = _ns(url="https://www.reddit.com/r/HaircareScience/comments/p2/y/",
                     title="Science of shampoo")
    search_result = _ns(type="web_search_tool_result", content=[search_hit])
    return _ns(content=[text_block, search_result])


class WebBackendParseTest(unittest.TestCase):
    def test_collect_text(self):
        self.assertIn("2-3 days", web_backend._collect_text(_fake_response()))

    def test_collect_sources_dedupes_and_strips_query(self):
        srcs = web_backend._collect_sources(_fake_response(), max_sources=14)
        self.assertEqual([s.index for s in srcs], [1, 2])
        # Query string stripped; subreddit parsed from URL.
        self.assertEqual(srcs[0].url, "https://www.reddit.com/r/Hair/comments/p1/x/")
        self.assertEqual(srcs[0].subreddit, "Hair")
        self.assertEqual(srcs[1].subreddit, "HaircareScience")

    def test_non_reddit_urls_ignored(self):
        block = _ns(type="text", text="x",
                    citations=[_ns(url="https://example.com/a", title="t")])
        resp = _ns(content=[block])
        self.assertEqual(web_backend._collect_sources(resp, 14), [])


class AutoFallbackTest(unittest.TestCase):
    """When direct scraping finds nothing, auto should use the web backend."""

    class EmptyClient:
        def get(self, endpoint, params=None):
            return {"kind": "Listing", "data": {"children": []}}

    def test_auto_falls_back_to_web(self):
        eng = OpinionSearchEngine(client=self.EmptyClient(), backend="auto")
        orig_avail = web_backend.is_available
        orig_answer = web_backend.answer_via_web
        web_backend.is_available = lambda: True
        web_backend.answer_via_web = lambda q, max_sources=14: Answer(
            text="web answer [1]",
            sources=[Source(1, "web", "Hair", 0, "https://reddit.com/r/Hair/x", "t", "")],
            engine="claude-web",
        )
        try:
            result = eng.search("how often shampoo hair")
        finally:
            web_backend.is_available = orig_avail
            web_backend.answer_via_web = orig_answer

        self.assertEqual(result.backend, "web")
        self.assertEqual(result.answer.engine, "claude-web")
        self.assertTrue(result.answer.sources)

    def test_direct_only_does_not_fall_back(self):
        eng = OpinionSearchEngine(client=self.EmptyClient(), backend="direct")
        result = eng.search("how often shampoo hair")
        self.assertEqual(result.backend, "direct")


if __name__ == "__main__":
    unittest.main(verbosity=2)
