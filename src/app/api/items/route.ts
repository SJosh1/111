import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { saveImage } from "@/lib/images";
import { tagItem } from "@/lib/anthropic";
import { serializeItem } from "@/lib/item";

export const runtime = "nodejs";

// GET /api/items — list the whole wardrobe, newest first.
export async function GET() {
  const rows = await prisma.item.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json({ items: rows.map(serializeItem) });
}

// POST /api/items — upload an image, tag it with AI, and store the item.
// Accepts multipart/form-data with an `image` file field.
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const file = form.get("image");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "No image file provided." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  // The client already downscaled to a small JPEG; guard against oversized
  // payloads from anything that bypassed it.
  if (buffer.byteLength > 8 * 1024 * 1024) {
    return NextResponse.json({ error: "Image too large." }, { status: 400 });
  }

  const saved = await saveImage(buffer);

  // tagItem returns {ok:false} for bad JSON/validation; wrap it so a thrown
  // error (missing key, network, API failure) also degrades to "save flagged"
  // instead of 500-ing and orphaning the uploaded image.
  let result;
  try {
    result = await tagItem(saved.base64, saved.mediaType);
  } catch (e) {
    result = {
      ok: false as const,
      error: e instanceof Error ? e.message : "AI tagging failed",
    };
  }

  const created = await prisma.item.create({
    data: result.ok
      ? {
          imagePath: saved.imagePath,
          category: result.tag.category,
          subcategory: result.tag.subcategory,
          colors: JSON.stringify(result.tag.colors),
          pattern: result.tag.pattern,
          fabricGuess: result.tag.fabric_guess,
          formalityScore: result.tag.formality_score,
          seasons: JSON.stringify(result.tag.seasons),
          notes: result.tag.notes,
          needsReview: false,
        }
      : {
          // Save untagged and flag for manual tagging.
          imagePath: saved.imagePath,
          category: "accessory",
          subcategory: "",
          colors: "[]",
          pattern: "solid",
          fabricGuess: "",
          formalityScore: 0,
          seasons: "[]",
          notes: "",
          needsReview: true,
        },
  });

  return NextResponse.json({
    item: serializeItem(created),
    tagged: result.ok,
    error: result.ok ? undefined : result.error,
  });
}
