import { z } from "zod";

// The fixed set of item categories the app understands.
export const CATEGORIES = [
  "shirt",
  "polo",
  "tshirt",
  "sweater",
  "blazer",
  "suit_jacket",
  "chinos",
  "trousers",
  "suit_trousers",
  "jeans",
  "shoes",
  "belt",
  "tie",
  "outerwear",
  "accessory",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const PATTERNS = [
  "solid",
  "stripe",
  "check",
  "herringbone",
  "print",
  "other",
] as const;

export type Pattern = (typeof PATTERNS)[number];

export const SEASONS = ["spring", "summer", "fall", "winter"] as const;
export type Season = (typeof SEASONS)[number];

// Human-friendly labels for categories.
export const CATEGORY_LABELS: Record<Category, string> = {
  shirt: "Shirt",
  polo: "Polo",
  tshirt: "T-shirt",
  sweater: "Sweater",
  blazer: "Blazer",
  suit_jacket: "Suit jacket",
  chinos: "Chinos",
  trousers: "Trousers",
  suit_trousers: "Suit trousers",
  jeans: "Jeans",
  shoes: "Shoes",
  belt: "Belt",
  tie: "Tie",
  outerwear: "Outerwear",
  accessory: "Accessory",
};

// Zod schema matching the JSON contract we ask Claude to return.
// Keys are snake_case to mirror the model-facing prompt.
export const AITagSchema = z.object({
  category: z.enum(CATEGORIES),
  subcategory: z.string().min(1),
  colors: z.array(z.string().min(1)).min(1),
  pattern: z.enum(PATTERNS),
  fabric_guess: z.string().min(1),
  formality_score: z.number().int().min(1).max(10),
  seasons: z.array(z.enum(SEASONS)).min(1),
  notes: z.string().min(1),
});

export type AITag = z.infer<typeof AITagSchema>;

// Formality bands used for filtering and badge coloring.
export type FormalityBand = "casual" | "smart" | "business" | "formal";

export function formalityBand(score: number): FormalityBand {
  if (score <= 4) return "casual";
  if (score <= 6) return "smart";
  if (score <= 8) return "business";
  return "formal";
}

export const FORMALITY_BAND_LABELS: Record<FormalityBand, string> = {
  casual: "Casual (1–4)",
  smart: "Smart casual (5–6)",
  business: "Business casual (7–8)",
  formal: "Business formal (9–10)",
};
