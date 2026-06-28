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

## Free by default

Out of the box the tool costs **nothing**: it uses Reddit's free public data
and a built-in (non-AI) ranking that surfaces the top, most-relevant comments
with their sources. No account, no API key, no per-query charge.

A Claude API key is **optional** and only adds a written, paragraph-style
summary (and an alternate search backend for Reddit-blocked networks). It is
never required, and nothing is billed unless you set a key yourself. See
[Cost](#cost).

## Install

```bash
pip install -r requirements.txt
```

`requests` is the only hard dependency. `anthropic` is optional — install it
only if you want AI-written summaries (see *Answer synthesis*).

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
| `--backend MODE` | `auto` | `direct` / `web` / `auto` — how to reach Reddit (see below) |
| `--no-synth` | off | Skip the written answer; list ranked threads |
| `--json` | off | Emit JSON instead of formatted text |
| `-v, --verbose` | off | Show progress logging on stderr |

## Answer synthesis

The written answer is produced one of two ways:

- **Extractive (default, free).** With no API key, the tool skips the LLM and
  prints the highest-ranked relevant excerpts verbatim, each with its source
  and upvote count. No AI, zero cost, still genuinely useful.
- **Claude (optional, paid).** Set `ANTHROPIC_API_KEY` and install `anthropic`
  to get a concise written answer with inline `[n]` citations that notes where
  opinions diverge and won't invent facts beyond the sources.

```bash
# Free — no key needed
python redditsearch.py "should I learn rust or go first"

# Opt into AI summaries (billed per query)
export ANTHROPIC_API_KEY=sk-ant-...
python redditsearch.py "should I learn rust or go first"
```

## Cost

| What you run | Needs a key? | Cost |
|--------------|--------------|------|
| `--backend direct` (the default), extractive output | No | **Free** |
| `--backend direct` with `ANTHROPIC_API_KEY` set (AI summary) | Yes | ~$0.02–0.05 / query |
| `--backend web` (Claude reads Reddit for you) | Yes | ~$0.05–0.10 / query |

Notes:
- The Anthropic API is pay-as-you-go and **separate from** a Claude.ai
  Pro/Max subscription — a subscription does not cover API usage.
- Nothing is billed unless *you* set `ANTHROPIC_API_KEY`. The default
  `direct` backend never calls a paid service.
- To make the AI summary ~5× cheaper, use a smaller model:
  `export REDDIT_SYNTH_MODEL=claude-haiku-4-5`.

## Reddit access (backends)

The tool can reach Reddit two ways, chosen with `--backend` (default
`direct`):

- **`direct`** (default, free) — scrape Reddit's API yourself. Uses the
  **public `.json` endpoints** by default (no signup). For higher, more
  reliable rate limits,
  create a Reddit "script" app at <https://www.reddit.com/prefs/apps> and
  export credentials; the client switches to the official OAuth API
  automatically:

  ```bash
  export REDDIT_CLIENT_ID=your_client_id
  export REDDIT_CLIENT_SECRET=your_client_secret
  export REDDIT_USER_AGENT="reddit-opinion-search/0.1 by u/yourname"  # optional
  ```

- **`web`** — don't scrape Reddit at all; instead use the Anthropic API's
  **server-side web search** (which runs on Anthropic's infrastructure),
  restricted to `reddit.com`, to find and read threads and write a sourced
  answer. Needs `ANTHROPIC_API_KEY` and the `anthropic` package. This is the
  path that works on networks that block Reddit but allow `api.anthropic.com`.

- **`auto`** — try `direct` first; only if Reddit is unreachable *and* a
  Claude key is set, fall back to the (paid) web backend.

```bash
# Force the web backend (works even where reddit.com is firewalled)
export ANTHROPIC_API_KEY=sk-ant-...
python redditsearch.py --backend web "when should I shampoo my hair"
```

> **Running in a network that blocks Reddit** (e.g. the Claude Code web
> sandbox, whose egress allowlist permits Anthropic + package registries but
> not `reddit.com`): use `--backend web` with an `ANTHROPIC_API_KEY` and it
> works end to end. With `--backend direct` on such a network it degrades
> gracefully (warns, returns no results). The parsing, ranking and synthesis
> logic is covered by offline tests (`tests/`).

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
  synthesis.py       # Claude answer + extractive fallback (direct backend)
  web_backend.py     # Claude Reddit-restricted web search (web backend)
  engine.py          # orchestrates the whole pipeline
  cli.py             # argparse front-end + output formatting
  models.py          # Subreddit / Post / Comment dataclasses
tests/
  test_pipeline.py     # offline tests over realistic Reddit-shaped JSON
  test_web_backend.py  # web-search parsing + auto-fallback tests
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
