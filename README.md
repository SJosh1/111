# Reddit Opinion Search

A search engine that answers your questions using **real people's opinions on
Reddit** instead of SEO blog spam. Ask something in plain English and it will:

1. **Discover** the subreddits most relevant to your question,
2. **Search** threads inside them (and across Reddit),
3. **Scrape** the top posts and comments,
4. **Rank** everything by relevance + community upvotes, and
5. **Answer** you with a concise, **sourced** summary you can click through.

```
$ python redditsearch.py "when should I shampoo my hair"

Query: when should I shampoo my hair
Searched: r/Hair, r/HaircareScience, r/curlyhair

Answer (via claude)
------------------------------------------------------------
Most Redditors say there's no universal schedule — it depends on your hair
type and scalp [1][4]. Common guidance:
- Oily / fine hair: every 1-2 days [2]
- Normal hair: every 2-3 days is the most repeated advice [1][3]
- Curly / coily / dry hair: once a week or less; many "co-wash" instead [4][5]
Washing daily is widely discouraged as it strips natural oils [1][2].

Sources
------------------------------------------------------------
[1] r/Hair · +1500 pts · post
    https://www.reddit.com/r/Hair/comments/...
[2] r/HaircareScience · +420 pts · comment
    https://www.reddit.com/r/HaircareScience/comments/...
...
```

## Install

```bash
pip install -r requirements.txt
```

`requests` is the only hard dependency. `anthropic` is optional — see
*Answer synthesis* below.

## Usage

```bash
# Simplest form
python redditsearch.py "best budget mechanical keyboard"

# Or as a module
python -m reddit_search "is the steam deck worth it in 2026"

# Just list ranked threads + comments, skip the written answer
python redditsearch.py --no-synth "how to fix a leaky faucet"

# Machine-readable output for piping into other tools
python redditsearch.py --json "best cities for remote work" > results.json
```

### Options

| Flag | Default | Meaning |
|------|---------|---------|
| `--subreddits N` | 6 | Max relevant subreddits to search |
| `--posts N` | 8 | Max threads to scrape |
| `--comments N` | 25 | Comments fetched per thread |
| `--sources N` | 14 | Max evidence excerpts to cite |
| `--no-synth` | off | Skip the written answer; list ranked threads |
| `--json` | off | Emit JSON instead of formatted text |
| `-v, --verbose` | off | Show progress logging on stderr |

## Answer synthesis

The written answer is produced one of two ways:

- **Claude (recommended).** Set `ANTHROPIC_API_KEY` and install `anthropic`.
  The tool sends the ranked evidence to `claude-opus-4-8`, which writes a
  concise answer with inline `[n]` citations, notes where opinions diverge,
  and refuses to invent facts beyond the sources.
- **Extractive fallback.** With no API key (or no `anthropic` package), the
  tool skips the LLM and prints the highest-ranked relevant excerpts verbatim,
  each with its source. No AI, still useful, zero cost.

```bash
export ANTHROPIC_API_KEY=sk-ant-...
python redditsearch.py "should I learn rust or go first"
```

## Reddit access

By default the tool uses Reddit's **public `.json` endpoints** — no signup
required. For higher, more reliable rate limits, create a Reddit "script" app
at <https://www.reddit.com/prefs/apps> and export credentials; the tool will
automatically switch to the official OAuth API:

```bash
export REDDIT_CLIENT_ID=your_client_id
export REDDIT_CLIENT_SECRET=your_client_secret
# Optional: identify your traffic politely
export REDDIT_USER_AGENT="reddit-opinion-search/0.1 by u/yourname"
```

> **Note on this remote sandbox:** the Claude Code web environment's network
> policy only allows a fixed allowlist (Anthropic + package registries), so
> `reddit.com` is blocked here and the tool can't fetch live results *inside
> the sandbox*. Run it on your own machine (or in an environment whose network
> policy permits `reddit.com`) and it works end to end. The parsing, ranking
> and synthesis pipeline is covered by offline tests (`tests/`).

## How it works

```
query
  │
  ▼
find_subreddits ──▶ /subreddits/search        (which communities discuss this?)
  │
  ▼
search_posts ─────▶ /search + /r/<sub>/search (threads, Reddit-wide + targeted)
  │
  ▼
rank_posts ───────  relevance × upvotes × discussion volume
  │
  ▼
fetch_comments ───▶ /r/<sub>/comments/<id>    (top comments per thread)
  │
  ▼
rank_comments ────  upvotes (the crowd's verdict) + relevance nudge
  │
  ▼
synthesize ───────▶ Claude (or extractive)    sourced answer with [n] citations
```

### Ranking, briefly

- **Relevance** is keyword overlap between your query and the post/comment text
  (stopword-stripped) — a light, dependency-free proxy for "is this on topic".
- **Community signal** is the up/down vote score, log-scaled so one viral
  thread can't dominate purely on volume.
- Posts also get credit for discussion volume and upvote ratio; comments are
  scored mostly on upvotes (the crowd's verdict) with a relevance boost and a
  penalty for one-liners.

## Project layout

```
reddit_search/
  reddit_client.py   # GET-only Reddit client: public JSON + optional OAuth, retries
  discovery.py       # find subreddits, search threads, scrape comments
  ranking.py         # blend relevance + community score
  text_utils.py      # keyword extraction + relevance (no heavy NLP deps)
  synthesis.py       # Claude answer + extractive fallback
  engine.py          # orchestrates the whole pipeline
  cli.py             # argparse front-end + output formatting
  models.py          # Subreddit / Post / Comment dataclasses
tests/
  test_pipeline.py   # offline tests over realistic Reddit-shaped JSON
redditsearch.py      # convenience entry point
```

## Tests

```bash
python -m unittest discover -s tests -v
```

## Limitations & ideas

- Relevance is keyword-based; swapping in embeddings would improve topical
  precision for paraphrased queries.
- Only top-level comments are scraped (not deep reply threads).
- No on-disk caching yet — repeated queries re-hit Reddit.
- Could add time-window filtering (`--recent`) and per-subreddit weighting.

## License

MIT
