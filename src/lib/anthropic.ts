import Anthropic from "@anthropic-ai/sdk";
import { AITag, AITagSchema } from "./types";

// Locked by the product spec. Centralized here so it can be swapped in one place.
export const MODEL = "claude-sonnet-4-6";

let client: Anthropic | null = null;

/** Lazily construct the SDK client so a missing key only errors on real use. */
function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set in the environment");
  }
  if (!client) {
    client = new Anthropic({ apiKey });
  }
  return client;
}

const TAGGING_SYSTEM_PROMPT = `You are a menswear tagging engine for a professional wardrobe app. Analyze the single clothing item in the image. Return ONLY valid JSON, no markdown fences, matching:
{"category": "<one of the enum values>", "subcategory": "string", "colors": ["primary", "secondary"], "pattern": "solid|stripe|check|herringbone|print|other", "fabric_guess": "string", "formality_score": 1-10, "seasons": ["spring","summer","fall","winter"], "notes": "one styling sentence"}
Formality rubric: 1-2 gym/athleisure; 3-4 casual (tees, light jeans, sneakers); 5-6 smart casual (polos, dark jeans, loafers/clean sneakers); 7-8 business casual (chinos, dress/oxford shirts, blazers, leather shoes); 9-10 business formal (suits, dress shirts, ties, oxfords).`;

// Valid enum values, injected so the model knows the exact category set.
const CATEGORY_HINT = `Valid category values: shirt, polo, tshirt, sweater, blazer, suit_jacket, chinos, trousers, suit_trousers, jeans, shoes, belt, tie, outerwear, accessory.`;

export type TaggingResult =
  | { ok: true; tag: AITag }
  | { ok: false; error: string };

function stripFences(text: string): string {
  // Defensively strip markdown fences in case the model adds them anyway.
  return text
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
}

/**
 * Tag a single clothing item from a base64 JPEG. Validates with zod, retries
 * once with the validation error appended, and reports failure on the second
 * miss so the caller can save the item flagged for manual tagging.
 */
export async function tagItem(
  base64: string,
  mediaType: "image/jpeg" = "image/jpeg"
): Promise<TaggingResult> {
  const anthropic = getClient();

  const buildMessages = (
    priorError?: string
  ): Anthropic.Messages.MessageParam[] => {
    const retryNote = priorError
      ? `\n\nYour previous response was invalid: ${priorError}\nReturn ONLY corrected JSON matching the schema, no prose, no fences.`
      : "";
    return [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: mediaType, data: base64 },
          },
          {
            type: "text",
            text: `${CATEGORY_HINT}\nTag this item.${retryNote}`,
          },
        ],
      },
    ];
  };

  const callOnce = async (priorError?: string): Promise<TaggingResult> => {
    const res = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 512,
      system: TAGGING_SYSTEM_PROMPT,
      messages: buildMessages(priorError),
    });

    const textBlock = res.content.find((b) => b.type === "text");
    const raw = textBlock && textBlock.type === "text" ? textBlock.text : "";

    let parsed: unknown;
    try {
      parsed = JSON.parse(stripFences(raw));
    } catch {
      return { ok: false, error: `Response was not valid JSON: ${raw.slice(0, 200)}` };
    }

    const result = AITagSchema.safeParse(parsed);
    if (!result.success) {
      return { ok: false, error: result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
    }
    return { ok: true, tag: result.data };
  };

  const first = await callOnce();
  if (first.ok) return first;

  const second = await callOnce(first.error);
  return second;
}

// Keyword fallback for occasion -> target formality when the AI call is
// unavailable or returns junk.
export function keywordFormality(occasion: string): { target: number; reason: string } {
  const t = occasion.toLowerCase();
  if (/(interview|client|pitch|board|wedding|funeral|gala)/.test(t)) {
    return { target: 8, reason: "High-stakes / client-facing keyword matched." };
  }
  if (/(office|work day|meeting|presentation|conference)/.test(t)) {
    return { target: 7, reason: "Standard office / meeting keyword matched." };
  }
  if (/(casual friday|friday|casual|drinks|dinner)/.test(t)) {
    return { target: 5, reason: "Relaxed / casual keyword matched." };
  }
  return { target: 7, reason: "No keyword matched; defaulted to business casual." };
}

/**
 * Map free-text occasion to a target formality (1-10) via a small Claude call,
 * falling back to the keyword map on any failure.
 */
export async function occasionToFormality(
  occasion: string
): Promise<{ target: number; reason: string }> {
  try {
    const anthropic = getClient();
    const res = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 200,
      system:
        'You map a described occasion to a menswear formality target. Return ONLY JSON: {"target_formality": <int 1-10>, "reason": "<short reason>"}. Rubric: 1-2 gym; 3-4 casual; 5-6 smart casual; 7-8 business casual; 9-10 business formal. Interview/client meeting => 8, office day => 7, casual Friday => 5.',
      messages: [{ role: "user", content: `Occasion: ${occasion}` }],
    });
    const textBlock = res.content.find((b) => b.type === "text");
    const raw = textBlock && textBlock.type === "text" ? textBlock.text : "";
    const parsed = JSON.parse(stripFences(raw)) as {
      target_formality?: unknown;
      reason?: unknown;
    };
    const n = Number(parsed.target_formality);
    if (Number.isInteger(n) && n >= 1 && n <= 10) {
      return {
        target: n,
        reason:
          typeof parsed.reason === "string" && parsed.reason
            ? parsed.reason
            : "Mapped by AI.",
      };
    }
    return keywordFormality(occasion);
  } catch {
    return keywordFormality(occasion);
  }
}
