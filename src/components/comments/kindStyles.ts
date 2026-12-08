import type { MessageKey } from "../../lib/i18n";
import type { PostKind, ThreadKind } from "../../lib/discussions";

/**
 * How each kind of post looks, in osu-web's colours: praise blue, suggestion
 * yellow, problem red, mapper's note purple, review grey, resolved green.
 * Class names are written out whole so Tailwind keeps them.
 */
export const KIND_STYLE: Record<ThreadKind, { text: string; soft: string; ring: string; hex: string }> = {
  praise: { text: "text-sky-300", soft: "bg-sky-400/[0.12]", ring: "ring-sky-300/40", hex: "#7dd3fc" },
  suggestion: { text: "text-amber-300", soft: "bg-amber-400/[0.12]", ring: "ring-amber-300/40", hex: "#fcd34d" },
  problem: { text: "text-rose-400", soft: "bg-rose-500/[0.12]", ring: "ring-rose-400/40", hex: "#fb7185" },
  note: { text: "text-violet-300", soft: "bg-violet-400/[0.12]", ring: "ring-violet-300/40", hex: "#c4b5fd" },
  review: { text: "text-slate-300", soft: "bg-slate-400/[0.12]", ring: "ring-slate-300/30", hex: "#cbd5e1" },
};

export const RESOLVED_STYLE = {
  text: "text-emerald-400",
  soft: "bg-emerald-400/[0.12]",
  ring: "ring-emerald-400/30",
  border: "border-emerald-400/60",
  hex: "#34d399",
};

export const KIND_LABEL: Record<ThreadKind, MessageKey> = {
  praise: "comments.kind.praise",
  suggestion: "comments.kind.suggestion",
  problem: "comments.kind.problem",
  note: "comments.kind.note",
  review: "comments.kind.review",
};

export const KIND_HINT: Record<PostKind, MessageKey> = {
  praise: "comments.kindHint.praise",
  suggestion: "comments.kindHint.suggestion",
  problem: "comments.kindHint.problem",
  note: "comments.kindHint.note",
};
