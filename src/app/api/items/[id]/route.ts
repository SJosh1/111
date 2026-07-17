import { NextRequest, NextResponse } from "next/server";
import { unlink } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { serializeItem } from "@/lib/item";
import { CATEGORIES, PATTERNS, SEASONS } from "@/lib/types";
import { z } from "zod";

export const runtime = "nodejs";

// Fields the user may edit when correcting AI tags. All optional (partial edit).
const UpdateSchema = z.object({
  category: z.enum(CATEGORIES).optional(),
  subcategory: z.string().optional(),
  colors: z.array(z.string()).optional(),
  pattern: z.enum(PATTERNS).optional(),
  fabricGuess: z.string().optional(),
  formalityScore: z.number().int().min(1).max(10).optional(),
  seasons: z.array(z.enum(SEASONS)).optional(),
  notes: z.string().optional(),
});

// PATCH /api/items/[id] — save manual tag edits. Any successful edit clears the
// needs-review flag.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join("; ") },
      { status: 400 }
    );
  }

  const d = parsed.data;
  try {
    const updated = await prisma.item.update({
      where: { id },
      data: {
        ...(d.category !== undefined ? { category: d.category } : {}),
        ...(d.subcategory !== undefined ? { subcategory: d.subcategory } : {}),
        ...(d.colors !== undefined ? { colors: JSON.stringify(d.colors) } : {}),
        ...(d.pattern !== undefined ? { pattern: d.pattern } : {}),
        ...(d.fabricGuess !== undefined ? { fabricGuess: d.fabricGuess } : {}),
        ...(d.formalityScore !== undefined
          ? { formalityScore: d.formalityScore }
          : {}),
        ...(d.seasons !== undefined ? { seasons: JSON.stringify(d.seasons) } : {}),
        ...(d.notes !== undefined ? { notes: d.notes } : {}),
        needsReview: false,
      },
    });
    return NextResponse.json({ item: serializeItem(updated) });
  } catch {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
}

// DELETE /api/items/[id] — remove the item and its uploaded image file.
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const item = await prisma.item.delete({ where: { id } });
    // Best-effort file cleanup; ignore if the file is already gone.
    if (item.imagePath.startsWith("/uploads/")) {
      const filePath = path.join(process.cwd(), "public", item.imagePath);
      await unlink(filePath).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
}
