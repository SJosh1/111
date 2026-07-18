"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { Item } from "@/lib/item";
import TagEditor, { type TagEditFields } from "@/components/TagEditor";
import { downscaleToJpeg } from "@/lib/clientImage";

type Stage = "pick" | "preview" | "analyzing" | "result" | "error";

export default function AddPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>("pick");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    setStage("preview");
  }

  function reset() {
    setStage("pick");
    setPreviewUrl(null);
    setFile(null);
    setItem(null);
    setWarning(null);
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function analyze() {
    if (!file) return;
    setStage("analyzing");
    setErrorMsg(null);
    try {
      // Downscale in the browser (handles iPhone HEIC + EXIF orientation).
      const jpeg = await downscaleToJpeg(file);
      const form = new FormData();
      form.append("image", jpeg, "item.jpg");
      const res = await fetch("/api/items", { method: "POST", body: form });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Upload failed.");
      }
      const data = (await res.json()) as {
        item: Item;
        tagged: boolean;
        error?: string;
      };
      setItem(data.item);
      setWarning(
        data.tagged
          ? null
          : "AI tagging didn't return valid data — please set the tags yourself, then save."
      );
      setStage("result");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Something went wrong."
      );
      setStage("error");
    }
  }

  async function save(fields: TagEditFields) {
    if (!item) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (!res.ok) throw new Error("save failed");
      router.push("/");
    } catch {
      alert("Could not save. Please try again.");
      setSaving(false);
    }
  }

  return (
    <div>
      <h1 className="mb-4 text-xl font-bold">Add an item</h1>

      {/* Hidden input drives both camera capture and file selection. */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={onPick}
      />

      {stage === "pick" && (
        <div className="rounded-2xl border border-dashed border-black/15 py-12 text-center">
          <p className="text-black/60">Photograph a single clothing item.</p>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="mt-5 rounded-full bg-ink px-6 py-3 font-medium text-paper"
          >
            Take / choose photo
          </button>
          <p className="mt-3 text-xs text-black/40">
            One item per photo works best.
          </p>
        </div>
      )}

      {stage === "preview" && previewUrl && (
        <div>
          <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-2xl bg-black/5">
            <Image
              src={previewUrl}
              alt="preview"
              fill
              unoptimized
              className="object-cover"
            />
          </div>
          <div className="mt-4 flex gap-2">
            <button
              onClick={analyze}
              className="flex-1 rounded-lg bg-ink px-4 py-3 font-medium text-paper"
            >
              Analyze
            </button>
            <button
              onClick={reset}
              className="rounded-lg border border-black/15 bg-white px-4 py-3 font-medium"
            >
              Retake
            </button>
          </div>
        </div>
      )}

      {stage === "analyzing" && (
        <div className="py-16 text-center">
          {previewUrl && (
            <div className="relative mx-auto mb-5 aspect-square w-40 overflow-hidden rounded-2xl bg-black/5">
              <Image
                src={previewUrl}
                alt="preview"
                fill
                unoptimized
                className="object-cover opacity-60"
              />
            </div>
          )}
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-ink border-t-transparent" />
          <p className="mt-3 font-medium">Analyzing…</p>
          <p className="text-sm text-black/50">Tagging your item with AI.</p>
        </div>
      )}

      {stage === "result" && item && (
        <div>
          <div className="flex items-center gap-3">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-black/5">
              <Image
                src={item.imagePath}
                alt=""
                fill
                sizes="80px"
                className="object-cover"
              />
            </div>
            <p className="text-sm text-black/60">
              Review the tags below and adjust anything that looks off, then
              save.
            </p>
          </div>
          {warning && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {warning}
            </p>
          )}
          <div className="mt-4">
            <TagEditor
              item={item}
              saving={saving}
              onSave={save}
              saveLabel="Save to wardrobe"
            />
          </div>
        </div>
      )}

      {stage === "error" && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 py-10 text-center">
          <p className="font-semibold text-rose-800">Couldn&apos;t analyze</p>
          <p className="mx-auto mt-1 max-w-xs px-4 text-sm text-rose-700">
            {errorMsg}
          </p>
          <button
            onClick={reset}
            className="mt-5 rounded-full bg-ink px-6 py-2.5 font-medium text-paper"
          >
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
