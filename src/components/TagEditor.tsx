"use client";

import { useState } from "react";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  PATTERNS,
  SEASONS,
  type Category,
  type Pattern,
  type Season,
} from "@/lib/types";
import type { Item } from "@/lib/item";

export type TagEditFields = {
  category: Category;
  subcategory: string;
  colors: string[];
  pattern: Pattern;
  fabricGuess: string;
  formalityScore: number;
  seasons: Season[];
  notes: string;
};

export default function TagEditor({
  item,
  saving,
  onSave,
  onCancel,
  saveLabel = "Save",
}: {
  item: Item;
  saving: boolean;
  onSave: (fields: TagEditFields) => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  const [category, setCategory] = useState<Category>(
    (CATEGORIES as readonly string[]).includes(item.category)
      ? (item.category as Category)
      : "accessory"
  );
  const [subcategory, setSubcategory] = useState(item.subcategory);
  const [colorsText, setColorsText] = useState(item.colors.join(", "));
  const [pattern, setPattern] = useState<Pattern>(
    (PATTERNS as readonly string[]).includes(item.pattern)
      ? (item.pattern as Pattern)
      : "solid"
  );
  const [fabricGuess, setFabricGuess] = useState(item.fabricGuess);
  const [formalityScore, setFormalityScore] = useState(
    item.formalityScore >= 1 ? item.formalityScore : 5
  );
  const [seasons, setSeasons] = useState<Season[]>(
    item.seasons.filter((s): s is Season =>
      (SEASONS as readonly string[]).includes(s)
    )
  );
  const [notes, setNotes] = useState(item.notes);

  const toggleSeason = (s: Season) =>
    setSeasons((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );

  const submit = () => {
    const colors = colorsText
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    onSave({
      category,
      subcategory: subcategory.trim(),
      colors,
      pattern,
      fabricGuess: fabricGuess.trim(),
      formalityScore,
      seasons,
      notes: notes.trim(),
    });
  };

  const labelCls = "block text-xs font-medium text-black/60 mb-1";
  const fieldCls =
    "w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-sm focus:border-ink focus:outline-none";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Category</label>
          <select
            className={fieldCls}
            value={category}
            onChange={(e) => setCategory(e.target.value as Category)}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Pattern</label>
          <select
            className={fieldCls}
            value={pattern}
            onChange={(e) => setPattern(e.target.value as Pattern)}
          >
            {PATTERNS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className={labelCls}>Subcategory</label>
        <input
          className={fieldCls}
          value={subcategory}
          placeholder="e.g. oxford shirt"
          onChange={(e) => setSubcategory(e.target.value)}
        />
      </div>

      <div>
        <label className={labelCls}>Colors (comma-separated, primary first)</label>
        <input
          className={fieldCls}
          value={colorsText}
          placeholder="navy, white"
          onChange={(e) => setColorsText(e.target.value)}
        />
      </div>

      <div>
        <label className={labelCls}>Fabric guess</label>
        <input
          className={fieldCls}
          value={fabricGuess}
          placeholder="e.g. cotton twill"
          onChange={(e) => setFabricGuess(e.target.value)}
        />
      </div>

      <div>
        <label className={labelCls}>
          Formality: <span className="font-semibold text-ink">{formalityScore}</span>/10
        </label>
        <input
          type="range"
          min={1}
          max={10}
          value={formalityScore}
          onChange={(e) => setFormalityScore(Number(e.target.value))}
          className="w-full accent-ink"
        />
      </div>

      <div>
        <label className={labelCls}>Seasons</label>
        <div className="flex flex-wrap gap-2">
          {SEASONS.map((s) => {
            const on = seasons.includes(s);
            return (
              <button
                key={s}
                type="button"
                onClick={() => toggleSeason(s)}
                className={`rounded-full px-3 py-1 text-sm capitalize ${
                  on
                    ? "bg-ink text-paper"
                    : "border border-black/15 bg-white text-black/70"
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className={labelCls}>Notes</label>
        <textarea
          className={fieldCls}
          rows={2}
          value={notes}
          placeholder="One styling sentence"
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          disabled={saving}
          onClick={submit}
          className="flex-1 rounded-lg bg-ink px-4 py-2.5 font-medium text-paper disabled:opacity-50"
        >
          {saving ? "Saving…" : saveLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="rounded-lg border border-black/15 bg-white px-4 py-2.5 font-medium disabled:opacity-50"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
