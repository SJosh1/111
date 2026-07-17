import type { Item as PrismaItem } from "@prisma/client";
import { Category, Pattern, Season } from "./types";

// App-facing shape of an item, with JSON columns parsed into real arrays.
export type Item = {
  id: string;
  imagePath: string;
  category: Category | string;
  subcategory: string;
  colors: string[];
  pattern: Pattern | string;
  fabricGuess: string;
  formalityScore: number;
  seasons: (Season | string)[];
  notes: string;
  needsReview: boolean;
  createdAt: string;
};

function safeParseArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

/** Convert a Prisma row into the app-facing Item shape. */
export function serializeItem(row: PrismaItem): Item {
  return {
    id: row.id,
    imagePath: row.imagePath,
    category: row.category,
    subcategory: row.subcategory,
    colors: safeParseArray(row.colors),
    pattern: row.pattern,
    fabricGuess: row.fabricGuess,
    formalityScore: row.formalityScore,
    seasons: safeParseArray(row.seasons),
    notes: row.notes,
    needsReview: row.needsReview,
    createdAt: row.createdAt.toISOString(),
  };
}
