"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  FORMALITY_BAND_LABELS,
  formalityBand,
  type Category,
  type FormalityBand,
} from "@/lib/types";
import type { Item } from "@/lib/item";
import FormalityBadge from "./FormalityBadge";
import TagEditor, { type TagEditFields } from "./TagEditor";

export default function Wardrobe({ initialItems }: { initialItems: Item[] }) {
  const [items, setItems] = useState<Item[]>(initialItems);
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [bandFilter, setBandFilter] = useState<FormalityBand | "all">("all");
  const [editing, setEditing] = useState<Item | null>(null);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (categoryFilter !== "all" && it.category !== categoryFilter)
        return false;
      if (bandFilter !== "all") {
        if (it.formalityScore < 1) return false;
        if (formalityBand(it.formalityScore) !== bandFilter) return false;
      }
      return true;
    });
  }, [items, categoryFilter, bandFilter]);

  // Only offer category filters that actually exist in the wardrobe.
  const presentCategories = useMemo(
    () =>
      CATEGORIES.filter((c) => items.some((it) => it.category === c)),
    [items]
  );

  async function saveEdit(fields: TagEditFields) {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/items/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (!res.ok) throw new Error("save failed");
      const { item } = (await res.json()) as { item: Item };
      setItems((prev) => prev.map((it) => (it.id === item.id ? item : it)));
      setEditing(null);
    } catch {
      alert("Could not save changes. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(item: Item) {
    if (!confirm("Delete this item?")) return;
    const res = await fetch(`/api/items/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      setItems((prev) => prev.filter((it) => it.id !== item.id));
      if (editing?.id === item.id) setEditing(null);
    } else {
      alert("Could not delete item.");
    }
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-black/15 py-14 text-center">
        <p className="text-lg font-semibold">Your wardrobe is empty</p>
        <p className="mt-1 text-sm text-black/60">
          Scan a few items to start building outfits.
        </p>
        <Link
          href="/add"
          className="mt-5 inline-block rounded-full bg-ink px-5 py-2.5 font-medium text-paper"
        >
          Scan an item
        </Link>
      </div>
    );
  }

  const selectCls =
    "rounded-full border border-black/15 bg-white px-3 py-1.5 text-sm focus:border-ink focus:outline-none";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select
          className={selectCls}
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as Category | "all")
          }
        >
          <option value="all">All categories</option>
          {presentCategories.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <select
          className={selectCls}
          value={bandFilter}
          onChange={(e) =>
            setBandFilter(e.target.value as FormalityBand | "all")
          }
        >
          <option value="all">All formality</option>
          {(
            Object.keys(FORMALITY_BAND_LABELS) as FormalityBand[]
          ).map((b) => (
            <option key={b} value={b}>
              {FORMALITY_BAND_LABELS[b]}
            </option>
          ))}
        </select>
        <span className="ml-auto text-sm text-black/50">
          {filtered.length} item{filtered.length === 1 ? "" : "s"}
        </span>
      </div>

      {filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-black/50">
          No items match these filters.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {filtered.map((it) => (
            <button
              key={it.id}
              onClick={() => setEditing(it)}
              className="group text-left"
            >
              <div className="relative aspect-square overflow-hidden rounded-xl bg-black/5">
                <Image
                  src={it.imagePath}
                  alt={it.subcategory || it.category}
                  fill
                  sizes="(max-width: 640px) 50vw, 200px"
                  className="object-cover transition group-active:scale-95"
                />
                <div className="absolute right-1.5 top-1.5">
                  <FormalityBadge score={it.formalityScore} />
                </div>
              </div>
              <div className="mt-1.5 px-0.5">
                <p className="truncate text-sm font-medium">
                  {it.subcategory ||
                    CATEGORY_LABELS[it.category as Category] ||
                    it.category}
                </p>
                <p className="truncate text-xs text-black/50">
                  {CATEGORY_LABELS[it.category as Category] || it.category}
                  {it.colors.length ? ` · ${it.colors[0]}` : ""}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {editing && (
        <div
          className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 sm:items-center"
          onClick={() => !saving && setEditing(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-paper p-4 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center gap-3">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-black/5">
                <Image
                  src={editing.imagePath}
                  alt=""
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0">
                <h2 className="font-semibold">Edit tags</h2>
                {editing.needsReview && (
                  <p className="text-xs text-rose-700">
                    AI tagging failed — please tag manually.
                  </p>
                )}
              </div>
              <button
                onClick={() => remove(editing)}
                className="ml-auto rounded-lg border border-rose-200 px-3 py-1.5 text-sm text-rose-700"
              >
                Delete
              </button>
            </div>
            <TagEditor
              item={editing}
              saving={saving}
              onSave={saveEdit}
              onCancel={() => setEditing(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
