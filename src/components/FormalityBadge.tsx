import { formalityBand } from "@/lib/types";

const BAND_STYLES: Record<string, string> = {
  casual: "bg-amber-100 text-amber-900",
  smart: "bg-sky-100 text-sky-900",
  business: "bg-emerald-100 text-emerald-900",
  formal: "bg-violet-100 text-violet-900",
};

export default function FormalityBadge({ score }: { score: number }) {
  if (!score || score < 1) {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-900">
        Needs tag
      </span>
    );
  }
  const band = formalityBand(score);
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${BAND_STYLES[band]}`}
      title={`Formality ${score}/10`}
    >
      F{score}
    </span>
  );
}
