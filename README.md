# Drobe — wardrobe scanner

Photograph the clothes you own, an AI vision call tags each item, and Drobe
builds work-appropriate outfits from your actual wardrobe. Deliberately lean:
**one user, one password, no accounts, no cloud database.** It installs to your
iPhone home screen as a full-screen app (PWA).

## The whole app, in three screens
- **/add** — snap a photo → AI tags it → tweak anything → save.
- **/** — your wardrobe grid; tap an item to edit its tags or delete it.
- **/outfit** — type where you're headed (or tap a chip) → up to 3 outfits with
  a one-line rationale each.

That's it. No outfit history, no analytics, no social — on purpose.

## Run it locally

```bash
npm install
cp .env.example .env      # add your ANTHROPIC_API_KEY (APP_PASSWORD optional locally)
npx prisma migrate dev    # creates the SQLite database
npm run dev               # http://localhost:3000
```

`.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
APP_PASSWORD=some-password   # required in production; optional locally
```

## Put it on your iPhone (the actual ship path)

This is a PWA, not a native app — no Xcode, no App Store, no review. ~15
minutes.

1. **Host it on a box with a persistent disk.** The app stores data in a SQLite
   file (`prisma/dev.db`) and images in `public/uploads/`, so it needs a
   persistent volume — a small container host like **Railway, Render, or
   Fly.io** (not a serverless host like Vercel, whose filesystem is ephemeral).
   - Build command: `npm install && npx prisma migrate deploy && npm run build`
   - Start command: `npm run start`
   - Attach a **volume** and mount it so `prisma/` and `public/uploads/` persist
     across deploys/restarts.
2. **Set two environment variables** on the host:
   - `ANTHROPIC_API_KEY` — your key.
   - `APP_PASSWORD` — a password only you know. **Required**: without it the app
     is wide open and anyone who finds the URL can run up your AI bill.
3. **Open the URL in Safari on your iPhone**, enter the password, then
   **Share → Add to Home Screen.** It launches full-screen with the camera,
   like a native app.

That's the entire deployment. One container, one volume, two env vars.

> **Even leaner (home only):** run `npm run dev` on your laptop and open
> `http://<laptop-ip>:3000` from your phone on the same Wi-Fi, or expose it with
> Tailscale. No hosting at all — it just won't work off your network.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Generate Prisma client + production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

## How it works

**Tagging.** The browser downscales the photo to ≤1024px and converts it to
JPEG on a `<canvas>` — this handles iPhone HEIC and EXIF rotation, and means the
server needs no image library. The server saves that JPEG and sends it to Claude
(`claude-sonnet-4-6`, set once as `MODEL` in `src/lib/anthropic.ts`) with a fixed
menswear-tagging prompt. The JSON reply is validated with zod; on invalid JSON
it retries once, and on any failure (bad JSON, missing key, network) the item is
saved **flagged for manual tagging** rather than lost.

**Outfits.** A deterministic engine with a thin AI layer:
1. Occasion text → target formality via a small Claude call, falling back to a
   keyword map (interview/client → 8, office → 7, casual Friday → 5).
2. An outfit is top + bottom + shoes, plus an optional layer and belt/tie. Base
   items sit within ±1 of target; layers get one extra step of headroom.
3. Hard rules: belt matches shoe color, one pattern max, no double denim, brown
   shoes never with a black suit, no black+navy jacket/trouser pair.
4. Up to 3 distinct outfits chosen to minimize item reuse. If the wardrobe can't
   reach the target, it says exactly what's missing.

## Tech stack

Next.js (App Router) · TypeScript · Tailwind · Prisma + SQLite · Anthropic SDK
(server-only) · zod. No `sharp` (resizing is client-side). The AI key never
reaches the client.

## Data model

`Item`: `id, imagePath, category, subcategory, colors[], pattern, fabricGuess,
formalityScore (1–10), seasons[], notes, needsReview, createdAt`.

Category ∈ `shirt, polo, tshirt, sweater, blazer, suit_jacket, chinos, trousers,
suit_trousers, jeans, shoes, belt, tie, outerwear, accessory`. List fields are
stored as JSON strings (SQLite has no arrays) and parsed at the boundary.

## What was deliberately cut

To stay bare-minimum: no user accounts (one shared password instead), no hosted
DB/object storage (SQLite + local disk on a volume), no `sharp` (client-side
resize), and **outfit saving was removed** — it had no screen to view saved
outfits, so it was dead weight. Auth, wear logging, shopping links, trip
packing, and social remain out of scope.

## Security notes

`APP_PASSWORD` gates every page and API route via middleware. It's a single
shared secret suited to a personal single-user app — not multi-user auth. Serve
over HTTPS (Railway/Render/Fly give you TLS automatically) so the password and
cookie aren't sent in the clear.
