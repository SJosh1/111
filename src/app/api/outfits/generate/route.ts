import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeItem } from "@/lib/item";
import { occasionToFormality } from "@/lib/anthropic";
import { generateOutfits } from "@/lib/outfit";

export const runtime = "nodejs";

// POST /api/outfits/generate — body: { occasion: string }
// Maps the occasion to a target formality (AI + keyword fallback), then runs
// the deterministic outfit engine against the current wardrobe.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const occasion =
    body && typeof body.occasion === "string" ? body.occasion.trim() : "";
  if (!occasion) {
    return NextResponse.json({ error: "Describe an occasion." }, { status: 400 });
  }

  const { target, reason } = await occasionToFormality(occasion);

  const rows = await prisma.item.findMany({ orderBy: { createdAt: "desc" } });
  const items = rows.map(serializeItem);

  const result = generateOutfits(items, target);

  if (!result.ok) {
    return NextResponse.json({
      occasion,
      target,
      reason,
      outfits: [],
      missing: result.missing,
    });
  }

  return NextResponse.json({
    occasion,
    target,
    reason,
    outfits: result.outfits,
    missing: [],
  });
}
