"use client";

import { useState } from "react";
import Image from "next/image";
import type { Item } from "@/lib/item";
import type { Role } from "@/lib/outfit";
import { CATEGORY_LABELS, type Category } from "@/lib/types";
import FormalityBadge from "@/components/FormalityBadge";

type Piece = { role: Role; item: Item };
type Outfit = { pieces: Piece[]; rationale: string; itemIds: string[] };

type GenerateResponse = {
  occasion: string;
  target: number;
  reason: string;
  outfits: Outfit[];
  missing: string[];
};

const CHIPS = ["Interview", "Client meeting", "Office day", "Casual Friday"];

const ROLE_ORDER: Role[] = ["layer", "top", "bottom", "shoes", "belt", "tie"];

export default function OutfitPage() {
  const [occasion, setOccasion] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedIdx, setSavedIdx] = useState<Set<number>>(new Set());

  async function generate(text: string) {
    const query = text.trim();
    if (!query) return;
    setOccasion(query);
    setLoading(true);
    setError(null);
    setResult(null);
    setSavedIdx(new Set());
    try {
      const res = await fetch("/api/outfits/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ occasion: query }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || "Could not generate outfits.");
      }
      setResult((await res.json()) as GenerateResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function saveOutfit(outfit: Outfit, idx: number) {
    if (!result) return;
    try {
      const res = await fetch("/api/outfits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          occasion: result.occasion,
          targetFormality: result.target,
          itemIds: outfit.itemIds,
          rationale: outfit.rationale,
        }),
      });
      if (!res.ok) throw new Error();
      setSavedIdx((prev) => new Set(prev).add(idx));
    } catch {
      alert("Could not save this outfit.");
    }
  }

  return (
    <div>
      <h1 className="text-xl font-bold">Build an outfit</h1>
      <p className="mt-1 text-sm text-black/55">
        Describe where you&apos;re headed and Drobe assembles work-appropriate
        looks from what you own.
      </p>

      <div className="mt-4">
        <div className="flex gap-2">
          <input
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && generate(occasion)}
            placeholder="e.g. client meeting downtown"
            className="flex-1 rounded-lg border border-black/15 bg-white px-3 py-2.5 text-sm focus:border-ink focus:outline-none"
          />
          <button
            onClick={() => generate(occasion)}
            disabled={loading || !occasion.trim()}
            className="rounded-lg bg-ink px-4 py-2.5 font-medium text-paper disabled:opacity-50"
          >
            Generate
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {CHIPS.map((chip) => (
            <button
              key={chip}
              onClick={() => generate(chip)}
              disabled={loading}
              className="rounded-full border border-black/15 bg-white px-3 py-1.5 text-sm text-black/70 hover:bg-black/5 disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="py-14 text-center">
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-ink border-t-transparent" />
          <p className="mt-3 font-medium">Assembling outfits…</p>
        </div>
      )}

      {error && (
        <p className="mt-5 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      )}

      {result && !loading && (
        <div className="mt-5">
          <div className="mb-3 rounded-lg bg-black/5 px-3 py-2 text-sm">
            <span className="font-medium">Target formality {result.target}</span>
            <span className="text-black/55"> · {result.reason}</span>
          </div>

          {result.outfits.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-semibold text-amber-900">
                Can&apos;t reach that formality yet
              </p>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-amber-900">
                {result.missing.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="space-y-4">
              {result.outfits.map((outfit, idx) => {
                const pieces = [...outfit.pieces].sort(
                  (a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)
                );
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-black/10 bg-white p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-semibold">
                        Outfit {idx + 1}
                      </span>
                      <button
                        onClick={() => saveOutfit(outfit, idx)}
                        disabled={savedIdx.has(idx)}
                        className="rounded-full border border-black/15 px-3 py-1 text-sm font-medium disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-700"
                      >
                        {savedIdx.has(idx) ? "Saved ✓" : "Save"}
                      </button>
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {pieces.map((p) => (
                        <div key={p.item.id} className="w-24 shrink-0">
                          <div className="relative aspect-square overflow-hidden rounded-lg bg-black/5">
                            <Image
                              src={p.item.imagePath}
                              alt={p.item.subcategory || p.item.category}
                              fill
                              sizes="96px"
                              className="object-cover"
                            />
                            <div className="absolute right-1 top-1">
                              <FormalityBadge score={p.item.formalityScore} />
                            </div>
                          </div>
                          <p className="mt-1 truncate text-xs font-medium capitalize">
                            {p.role}
                          </p>
                          <p className="truncate text-xs text-black/50">
                            {p.item.subcategory ||
                              CATEGORY_LABELS[p.item.category as Category] ||
                              p.item.category}
                          </p>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-sm text-black/70">{outfit.rationale}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
