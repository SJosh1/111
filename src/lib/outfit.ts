import type { Item } from "./item";

// Slot category groupings.
const TOP_CATS = ["shirt", "polo", "tshirt", "sweater"];
const BOTTOM_CATS = ["chinos", "trousers", "suit_trousers", "jeans"];
const LAYER_CATS = ["blazer", "suit_jacket", "sweater", "outerwear"];
const JACKET_CATS = ["blazer", "suit_jacket"];

export type Role = "top" | "bottom" | "shoes" | "layer" | "belt" | "tie";

export type OutfitPiece = { role: Role; item: Item };

export type GeneratedOutfit = {
  pieces: OutfitPiece[];
  rationale: string;
  itemIds: string[];
};

export type OutfitResult =
  | { ok: true; outfits: GeneratedOutfit[] }
  | { ok: false; missing: string[] };

// --- helpers ---------------------------------------------------------------

/** Map a color name to a broad family for pairing rules. */
export function colorFamily(color: string | undefined): string {
  const c = (color || "").toLowerCase();
  if (!c) return "unknown";
  if (/black|jet|onyx/.test(c)) return "black";
  if (/navy/.test(c)) return "navy";
  if (/(brown|tan|cognac|chocolate|camel|walnut|coffee|chestnut|oxblood|burgundy|maroon)/.test(c))
    return "brown";
  if (/(grey|gray|charcoal|slate|graphite)/.test(c)) return "grey";
  if (/(white|cream|ivory|ecru|off-white)/.test(c)) return "white";
  if (/(beige|khaki|stone|sand|oatmeal|taupe)/.test(c)) return "beige";
  if (/blue/.test(c)) return "blue";
  return c;
}

function primaryFamily(item: Item): string {
  return colorFamily(item.colors[0]);
}

function isPatterned(item: Item): boolean {
  return !!item.pattern && item.pattern !== "solid";
}

function isDenim(item: Item): boolean {
  return (
    item.category === "jeans" ||
    /denim/i.test(item.fabricGuess) ||
    /denim/i.test(item.subcategory)
  );
}

function tagged(item: Item): boolean {
  return item.formalityScore >= 1 && !item.needsReview;
}

// --- rule checks -----------------------------------------------------------

/**
 * Validate a set of chosen pieces against the hard styling rules. Returns null
 * when valid or a reason string when a rule is violated.
 */
function violation(pieces: OutfitPiece[]): string | null {
  const items = pieces.map((p) => p.item);

  // Max one patterned piece.
  if (items.filter(isPatterned).length > 1) return "two patterned pieces";

  // No double denim.
  if (items.filter(isDenim).length > 1) return "double denim";

  const shoes = pieces.find((p) => p.role === "shoes")?.item;
  const belt = pieces.find((p) => p.role === "belt")?.item;
  const bottom = pieces.find((p) => p.role === "bottom")?.item;
  const layer = pieces.find((p) => p.role === "layer")?.item;

  // Belt matches shoe color.
  if (belt && shoes && primaryFamily(belt) !== primaryFamily(shoes))
    return "belt does not match shoes";

  // Brown shoes never with a black suit / black trousers.
  if (shoes && primaryFamily(shoes) === "brown") {
    if (bottom && primaryFamily(bottom) === "black") return "brown shoes with black";
    if (layer && JACKET_CATS.includes(layer.category) && primaryFamily(layer) === "black")
      return "brown shoes with black jacket";
  }

  // Black and navy never as the jacket + trouser pair.
  if (layer && JACKET_CATS.includes(layer.category) && bottom) {
    const pair = new Set([primaryFamily(layer), primaryFamily(bottom)]);
    if (pair.has("black") && pair.has("navy")) return "black jacket with navy trousers";
  }

  return null;
}

// --- generation ------------------------------------------------------------

function inBaseBand(item: Item, target: number): boolean {
  return item.formalityScore >= target - 1 && item.formalityScore <= target + 1;
}

// Layers get an extra step of headroom: a formal blazer can elevate a
// smart-casual base, so a layer may sit up to two above target.
function inLayerBand(item: Item, target: number): boolean {
  return item.formalityScore >= target - 1 && item.formalityScore <= target + 2;
}

function pickBest<T>(list: T[], score: (t: T) => number): T | undefined {
  let best: T | undefined;
  let bestScore = -Infinity;
  for (const t of list) {
    const s = score(t);
    if (s > bestScore) {
      bestScore = s;
      best = t;
    }
  }
  return best;
}

function bandLabel(target: number): string {
  if (target <= 4) return "casual";
  if (target <= 6) return "smart-casual";
  if (target <= 8) return "business-casual";
  return "business-formal";
}

function articleName(item: Item): string {
  const name = item.subcategory || item.category.replace("_", " ");
  const color = item.colors[0] || "";
  // Avoid "navy navy blazer" when the subcategory already names the color.
  if (color && !name.toLowerCase().includes(color.toLowerCase())) {
    return `${color} ${name}`;
  }
  return name;
}

function buildRationale(pieces: OutfitPiece[], target: number): string {
  const byRole = (r: Role) => pieces.find((p) => p.role === r)?.item;
  const top = byRole("top");
  const bottom = byRole("bottom");
  const shoes = byRole("shoes");
  const layer = byRole("layer");
  const tie = byRole("tie");

  const parts: string[] = [];
  if (layer) parts.push(`${articleName(layer)} over`);
  if (top) parts.push(articleName(top));
  const lead = parts.join(" ");

  const rest: string[] = [];
  if (bottom) rest.push(articleName(bottom));
  if (shoes) rest.push(articleName(shoes));
  if (tie) rest.push(`a ${articleName(tie)}`);

  const sentence = `${lead}, with ${rest.join(" and ")}`;
  return `${sentence[0].toUpperCase()}${sentence.slice(1)} — ${bandLabel(
    target
  )} at formality ${target}.`;
}

/**
 * Build one outfit from a fixed top/bottom/shoes base, adding the best valid
 * layer, belt, and tie. Returns null if the base itself breaks a rule.
 */
function assemble(
  top: Item,
  bottom: Item,
  shoes: Item,
  target: number,
  pools: {
    layers: Item[];
    belts: Item[];
    ties: Item[];
  }
): { pieces: OutfitPiece[]; score: number } | null {
  const pieces: OutfitPiece[] = [
    { role: "top", item: top },
    { role: "bottom", item: bottom },
    { role: "shoes", item: shoes },
  ];
  if (violation(pieces)) return null;

  // Layer: prefer one for business+ occasions. Exclude sweater-on-sweater.
  const wantLayer = target >= 7;
  const layerCandidates = pools.layers.filter((l) => {
    if (l.id === top.id) return false;
    if (top.category === "sweater" && l.category === "sweater") return false;
    return !violation([...pieces, { role: "layer", item: l }]);
  });
  const layer = pickBest(layerCandidates, (l) => {
    // Closest to target, jackets preferred for formal targets, solids preferred.
    let s = -Math.abs(l.formalityScore - target);
    if (JACKET_CATS.includes(l.category) && target >= 7) s += 1.5;
    if (!isPatterned(l)) s += 0.3;
    return s;
  });
  if (layer) pieces.push({ role: "layer", item: layer });

  // Belt: only add one that matches shoe color and keeps rules valid.
  const beltCandidates = pools.belts.filter(
    (b) => !violation([...pieces, { role: "belt", item: b }])
  );
  const belt = pickBest(beltCandidates, (b) => (isPatterned(b) ? -1 : 0));
  if (belt) pieces.push({ role: "belt", item: belt });

  // Tie: add for business-formal targets when the pattern budget allows.
  if (target >= 8) {
    const tieCandidates = pools.ties.filter(
      (t) => !violation([...pieces, { role: "tie", item: t }])
    );
    const tie = pickBest(tieCandidates, (t) => -Math.abs(t.formalityScore - target));
    if (tie) pieces.push({ role: "tie", item: tie });
  }

  // Final safety check.
  if (violation(pieces)) return null;

  // Score: closeness of every piece to target, plus completeness bonuses.
  let score = 0;
  for (const p of pieces) score -= Math.abs(p.item.formalityScore - target);
  if (wantLayer && layer) score += 3;
  if (wantLayer && !layer) score -= 2;
  if (belt) score += 0.5;
  if (target >= 8 && pieces.some((p) => p.role === "tie")) score += 1;

  return { pieces, score };
}

/** Build a targeted "what's missing" report when no outfit is possible. */
function missingReport(items: Item[], target: number): string[] {
  const usable = items.filter(tagged);
  const msgs: string[] = [];

  const check = (
    label: string,
    cats: string[],
    suggestion: string
  ): void => {
    const pool = usable.filter((i) => cats.includes(i.category));
    const inBand = pool.filter((i) => inBaseBand(i, target));
    if (inBand.length > 0) return;
    if (pool.length === 0) {
      msgs.push(`no ${label} in your wardrobe — ${suggestion}`);
    } else {
      const maxF = Math.max(...pool.map((i) => i.formalityScore));
      if (maxF < target - 1) {
        msgs.push(
          `no ${label} above formality ${maxF} — ${suggestion}`
        );
      } else {
        msgs.push(
          `no ${label} near formality ${target} — ${suggestion}`
        );
      }
    }
  };

  check("tops", TOP_CATS, "you need a dress or oxford shirt");
  check("bottoms", BOTTOM_CATS, "you need dress trousers or chinos");
  check("shoes", ["shoes"], "you need leather dress shoes");

  if (target >= 7) {
    const jackets = usable.filter(
      (i) => JACKET_CATS.includes(i.category) && inLayerBand(i, target)
    );
    if (jackets.length === 0) {
      msgs.push("no blazer or suit jacket at this formality — a navy blazer would unlock most business looks");
    }
  }

  if (msgs.length === 0) {
    msgs.push(
      `your items don't combine into anything at formality ${target} without breaking a styling rule`
    );
  }
  return msgs;
}

/**
 * Generate up to `count` distinct outfits for the given target formality,
 * minimizing item reuse across them. Returns a gap report when the wardrobe
 * can't produce a single valid outfit.
 */
export function generateOutfits(
  items: Item[],
  target: number,
  count = 3
): OutfitResult {
  const usable = items.filter(tagged);

  const tops = usable.filter(
    (i) => TOP_CATS.includes(i.category) && inBaseBand(i, target)
  );
  const bottoms = usable.filter(
    (i) => BOTTOM_CATS.includes(i.category) && inBaseBand(i, target)
  );
  const shoesList = usable.filter(
    (i) => i.category === "shoes" && inBaseBand(i, target)
  );
  const pools = {
    layers: usable.filter(
      (i) => LAYER_CATS.includes(i.category) && inLayerBand(i, target)
    ),
    belts: usable.filter((i) => i.category === "belt"),
    ties: usable.filter((i) => i.category === "tie" && inLayerBand(i, target)),
  };

  if (tops.length === 0 || bottoms.length === 0 || shoesList.length === 0) {
    return { ok: false, missing: missingReport(items, target) };
  }

  // Enumerate every valid base combination.
  const candidates: { pieces: OutfitPiece[]; score: number }[] = [];
  for (const top of tops) {
    for (const bottom of bottoms) {
      if (top.id === bottom.id) continue;
      for (const shoes of shoesList) {
        const built = assemble(top, bottom, shoes, target, pools);
        if (built) candidates.push(built);
      }
    }
  }

  if (candidates.length === 0) {
    return { ok: false, missing: missingReport(items, target) };
  }

  // Greedy selection minimizing item reuse across chosen outfits.
  candidates.sort((a, b) => b.score - a.score);
  const chosen: { pieces: OutfitPiece[]; score: number }[] = [];
  const used = new Map<string, number>();
  const signatures = new Set<string>();

  while (chosen.length < count) {
    let best: (typeof candidates)[number] | null = null;
    let bestAdj = -Infinity;
    for (const cand of candidates) {
      const sig = cand.pieces
        .map((p) => p.item.id)
        .sort()
        .join("|");
      if (signatures.has(sig)) continue;
      const overlap = cand.pieces.reduce(
        (acc, p) => acc + (used.get(p.item.id) || 0),
        0
      );
      const adj = cand.score - overlap * 2.5;
      if (adj > bestAdj) {
        bestAdj = adj;
        best = cand;
      }
    }
    if (!best) break;
    const sig = best.pieces
      .map((p) => p.item.id)
      .sort()
      .join("|");
    signatures.add(sig);
    for (const p of best.pieces) used.set(p.item.id, (used.get(p.item.id) || 0) + 1);
    chosen.push(best);
  }

  const outfits: GeneratedOutfit[] = chosen.map((c) => ({
    pieces: c.pieces,
    rationale: buildRationale(c.pieces, target),
    itemIds: c.pieces.map((p) => p.item.id),
  }));

  return { ok: true, outfits };
}
