import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const SaveSchema = z.object({
  occasion: z.string().min(1),
  targetFormality: z.number().int().min(1).max(10),
  itemIds: z.array(z.string().min(1)).min(1),
  rationale: z.string().default(""),
});

// POST /api/outfits — persist a generated outfit the user liked.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = SaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join("; ") },
      { status: 400 }
    );
  }
  const d = parsed.data;
  const created = await prisma.outfit.create({
    data: {
      occasion: d.occasion,
      targetFormality: d.targetFormality,
      itemIds: JSON.stringify(d.itemIds),
      rationale: d.rationale,
    },
  });
  return NextResponse.json({ id: created.id });
}
