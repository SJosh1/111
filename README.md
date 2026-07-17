# Drobe — wardrobe scanner for business professionals

Drobe is a mobile-first web app. You photograph the clothes you own, an AI
vision call tags each item with attributes and a formality score, and Drobe
assembles work-appropriate outfits from your actual wardrobe.

- **Scan** clothes with your phone camera → AI tags category, colors, pattern,
  fabric, formality (1–10), and seasons.
- **Organize** everything in a filterable wardrobe grid; fix any tag by hand.
- **Dress** for an occasion — type where you're headed (or tap a quick chip)
  and get up to 3 sensible outfits with a one-line rationale each.

## Quick start

```bash
npm install                       # install dependencies (also generates Prisma client)
cp .env.example .env              # then edit .env and paste your real key
npx prisma migrate dev            # create the SQLite database (dev.db)
npm run dev                       # start on http://localhost:3000
```

Put a real Anthropic API key in `.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
```

Open `http://localhost:3000` on a phone-sized browser window (390px works
well). Scan a few items on **/add**, then generate outfits on **/outfit**.

> Without a key the UI still runs: uploads are saved but flagged "needs tag"
> for manual tagging, and the outfit engine falls back to a keyword-based
> formality map. A real key is required for automatic AI tagging.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Generate the Prisma client and build for production |
| `npm run start` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (`next lint`) |

## Tech stack

- **Next.js (App Router) + TypeScript + Tailwind CSS**
- **Prisma + SQLite** (`file:./dev.db`) — no auth, single user, local only
- **Anthropic TypeScript SDK** (`@anthropic-ai/sdk`), called only from server
  routes; the key never reaches the client
- Model: **`claude-sonnet-4-6`** for all AI calls (centralized in
  `src/lib/anthropic.ts` as the `MODEL` constant)
- **sharp** for image resizing, **zod** for validating AI JSON output

## How it works

### Scanning an item (`/add`)
1. Camera/file capture via `<input type="file" accept="image/*" capture="environment">`.
2. On upload the server saves the original to `/public/uploads/<uuid>.jpg`,
   downscales a copy to max 1024px on the long edge (sharp), and sends that
   copy to Claude with a fixed menswear-tagging system prompt.
3. The JSON response is validated with zod. On invalid JSON it retries once
   with the error appended; on a second failure (or any API/config error) the
   item is saved **flagged for manual tagging** rather than lost.
4. You review the tags inline and save. Every field is editable, and editing
   clears the "needs tag" flag.

### Building outfits (`/outfit`)
A deterministic engine with a thin AI layer on top:

1. **Occasion → target formality.** A small Claude call returns
   `{ target_formality, reason }`; on any failure it falls back to a keyword
   map (interview/client → 8, office day → 7, casual Friday → 5).
2. **Assembly.** An outfit is 1 top + 1 bottom + 1 shoes, plus an optional
   layer (blazer/sweater/outerwear) and optional belt/tie. Every base item is
   within ±1 of the target; layers get one extra step of headroom (up to +2)
   so a formal blazer can elevate a smart-casual base.
3. **Hard rules** enforced on every candidate: belt color matches shoe color;
   at most one patterned piece; no double denim; brown shoes never with a
   black suit / black trousers; a jacket and trousers are never the black +
   navy pair.
4. Up to **3 distinct outfits** are chosen greedily to minimize item reuse,
   each with a generated one-line rationale. If the wardrobe can't reach the
   target, Drobe says exactly what's missing (e.g. *"no shoes above formality
   6 — you need leather dress shoes"*).

## Data model

`Item`: `id, imagePath, category, subcategory, colors[], pattern, fabricGuess,
formalityScore (1–10), seasons[], notes, needsReview, createdAt`

`Outfit`: `id, occasion, targetFormality, itemIds[], rationale, createdAt`

Category is one of: `shirt, polo, tshirt, sweater, blazer, suit_jacket, chinos,
trousers, suit_trousers, jeans, shoes, belt, tie, outerwear, accessory`.

SQLite has no native enums or arrays, so `category`/`pattern` are validated
strings (enforced with zod) and list fields (`colors`, `seasons`, `itemIds`)
are stored as JSON strings and parsed at the boundary.

## Product decisions made along the way

These were left ambiguous by the spec; the sensible call is noted here.

- **Model id `claude-sonnet-4-6`** is used verbatim as specified. If your
  account uses a different id, change the single `MODEL` constant in
  `src/lib/anthropic.ts`.
- **Upload creates the item immediately** (with AI tags), and the `/add`
  screen then lets you correct and save. Abandoning the screen still keeps the
  AI-tagged item — nothing is lost.
- **"Layers may be +1"** is read as layers being allowed up to two steps above
  target (base items stay within ±1), so a dressy blazer can lift a look.
- **Formality bands** used for badges/filters: casual (1–4), smart casual
  (5–6), business casual (7–8), business formal (9–10).
- **`formalityScore = 0`** marks an untagged item; those are excluded from
  outfit generation until tagged.
- **Rationales are generated deterministically** (no extra AI call) for speed
  and reliability; the AI layer is used only for occasion → formality.
- **Belt and tie are added automatically** when one matches the shoes / fits
  the pattern budget; a tie is only added for business-formal targets (≥8).

## Out of scope (v1)

No auth, wear logging, gap-analysis shopping links, trip packing, or social
features.
