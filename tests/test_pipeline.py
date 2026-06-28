"""Offline tests that exercise parsing/ranking/synthesis against realistic
Reddit-shaped JSON, using a fake client (no network needed)."""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from reddit_search import discovery, ranking
from reddit_search.engine import OpinionSearchEngine
from reddit_search.text_utils import keywords
from reddit_search.synthesis import _synthesize_extractive


def _listing(children):
    return {"kind": "Listing", "data": {"children": children}}


class FakeClient:
    """Returns canned Reddit-shaped JSON based on the endpoint requested."""

    def get(self, endpoint, params=None):
        if endpoint == "/subreddits/search":
            return _listing([
                {"kind": "t5", "data": {
                    "display_name": "Hair", "title": "Hair care",
                    "subscribers": 500000, "subreddit_type": "public",
                    "public_description": "Everything about hair and shampoo",
                }},
                {"kind": "t5", "data": {
                    "display_name": "HaircareScience", "title": "Haircare Science",
                    "subscribers": 300000, "subreddit_type": "public",
                    "public_description": "Evidence-based hair and shampoo advice",
                }},
            ])
        if endpoint == "/search" or endpoint.endswith("/search"):
            return _listing([
                {"kind": "t3", "data": {
                    "id": "p1", "title": "How often should you shampoo your hair?",
                    "selftext": "Dermatologists say it depends on hair type and oiliness.",
                    "score": 1500, "num_comments": 120, "upvote_ratio": 0.96,
                    "subreddit": "Hair", "permalink": "/r/Hair/comments/p1/x/",
                }},
                {"kind": "t3", "data": {
                    "id": "p2", "title": "Unrelated thread about cars",
                    "selftext": "My engine broke down.",
                    "score": 50, "num_comments": 5, "upvote_ratio": 0.8,
                    "subreddit": "cars", "permalink": "/r/cars/comments/p2/y/",
                }},
            ])
        if "/comments/" in endpoint:
            post = {"kind": "t3", "data": {}}
            comments = _listing([
                {"kind": "t1", "data": {
                    "id": "c1",
                    "body": "Every 2-3 days works for most people. Daily shampoo strips natural oils from your hair.",
                    "score": 420, "author": "expert",
                    "permalink": "/r/Hair/comments/p1/x/c1/",
                }},
                {"kind": "t1", "data": {
                    "id": "c2", "body": "[deleted]", "score": 10,
                    "author": "x", "permalink": "/r/Hair/comments/p1/x/c2/",
                }},
                {"kind": "more", "data": {"id": "c3"}},
            ])
            return [post, comments]
        return _listing([])


class PipelineTest(unittest.TestCase):
    def setUp(self):
        self.engine = OpinionSearchEngine(client=FakeClient())
        self.query = "how often should I shampoo my hair"

    def test_find_subreddits_ranks_relevant_first(self):
        subs = discovery.find_subreddits(FakeClient(), self.query)
        names = [s.name for s in subs]
        self.assertIn("Hair", names)
        self.assertIn("HaircareScience", names)

    def test_search_and_rank_demotes_offtopic(self):
        kw = set(keywords(self.query))
        posts = discovery.search_posts(FakeClient(), self.query, subreddits=["Hair"])
        ranked = ranking.rank_posts(posts, kw)
        # On-topic hair thread should outrank the unrelated car thread.
        self.assertEqual(ranked[0].id, "p1")

    def test_fetch_comments_skips_deleted_and_more_stubs(self):
        from reddit_search.models import Post
        post = Post(id="p1", title="t", selftext="", score=1, num_comments=1,
                    upvote_ratio=0.9, subreddit="Hair", permalink="/r/Hair/comments/p1/x/")
        comments = discovery.fetch_comments(FakeClient(), post)
        ids = [c.id for c in comments]
        self.assertEqual(ids, ["c1"])  # c2 deleted, c3 is a "more" stub

    def test_full_search_builds_cited_sources(self):
        result = self.engine.search(self.query)
        self.assertTrue(result.subreddits)
        self.assertTrue(result.posts)
        self.assertIsNotNone(result.answer)
        # Without ANTHROPIC_API_KEY this is the extractive engine.
        self.assertEqual(result.answer.engine, "extractive")
        self.assertTrue(result.answer.sources)
        # Citation indices must be contiguous starting at 1.
        idxs = [s.index for s in result.answer.sources]
        self.assertEqual(idxs, list(range(1, len(idxs) + 1)))

    def test_extractive_answer_contains_citation_markers(self):
        result = self.engine.search(self.query)
        ans = _synthesize_extractive(self.query, result.answer.sources)
        self.assertIn("[1]", ans.text)


if __name__ == "__main__":
    unittest.main(verbosity=2)
