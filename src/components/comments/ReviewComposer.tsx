import { useEffect, useState } from "react";
import { Button } from "../ui/Controls";
import { CloseIcon } from "../ui/Icons";
import {
  MAX_REVIEW_ISSUES,
  POST_KINDS,
  buildReview,
  type PostKind,
  type ReviewDraftBlock,
  type ReviewSubmission,
} from "../../lib/discussions";
import { useT } from "../../lib/i18n";
import { KindIcon } from "./kinds";
import { KIND_HINT, KIND_LABEL, KIND_STYLE } from "./kindStyles";

function readDraft(key: string): ReviewDraftBlock[] | null {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) && parsed.length ? (parsed as ReviewDraftBlock[]) : null;
  } catch {
    return null;
  }
}

function writeDraft(key: string, blocks: ReviewDraftBlock[]): void {
  try {
    if (blocks.some((b) => b.text.trim())) localStorage.setItem(key, JSON.stringify(blocks));
    else localStorage.removeItem(key);
  } catch {
    // The review still posts without a saved draft.
  }
}

const key = () => Math.random().toString(36).slice(2, 10);
const paragraph = (): ReviewDraftBlock => ({ key: key(), type: "paragraph", text: "" });
const issue = (kind: PostKind): ReviewDraftBlock => ({ key: key(), type: "issue", kind, text: "", allDifficulties: false });

/**
 * Writing a review as on osu-web: text about the map as a whole with up to ten
 * discussions in it, each of which is posted as a thread of its own.
 */
export function ReviewComposer({
  projectId,
  difficultyId,
  difficultyName,
  canNote,
  getSelectionTimestamp,
  onSubmit,
  onCancel,
}: {
  projectId: string;
  difficultyId: string;
  difficultyName: string;
  canNote: boolean;
  getSelectionTimestamp?: () => string | null;
  onSubmit: (review: ReviewSubmission) => Promise<boolean>;
  onCancel: () => void;
}) {
  const t = useT();
  const draftKey = `cascade:review-draft:${projectId}`;
  const [blocks, setBlocks] = useState<ReviewDraftBlock[]>(() => readDraft(draftKey) ?? [paragraph(), issue("suggestion")]);
  const [busy, setBusy] = useState(false);
  useEffect(() => writeDraft(draftKey, blocks), [blocks, draftKey]);

  const kinds = POST_KINDS.filter((k) => k !== "note" || canNote);
  const issues = blocks.filter((b) => b.type === "issue");
  const filled = issues.filter((b) => b.text.trim()).length;
  const submission = buildReview(blocks, difficultyId, (k) => t(KIND_LABEL[k]));
  const patch = (k: string, change: Partial<{ text: string; kind: PostKind; allDifficulties: boolean }>) =>
    setBlocks((all) => all.map((b) => (b.key === k ? ({ ...b, ...change } as ReviewDraftBlock) : b)));
  const remove = (k: string) => setBlocks((all) => all.filter((b) => b.key !== k));

  const submit = () => {
    if (!submission || busy) return;
    setBusy(true);
    void onSubmit(submission).then((ok) => {
      setBusy(false);
      if (!ok) return;
      writeDraft(draftKey, []);
      setBlocks([paragraph(), issue("suggestion")]);
      onCancel();
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2.5 [scrollbar-width:thin]">
        <p className="text-xs text-slate-400">{t("comments.reviewIntro")}</p>
        {blocks.map((block) =>
          block.type === "paragraph" ? (
            <div key={block.key} className="group/block relative">
              <textarea
                value={block.text}
                onChange={(e) => patch(block.key, { text: e.target.value })}
                placeholder={t("comments.reviewTextPlaceholder")}
                aria-label={t("comments.reviewText")}
                rows={3}
                className="block w-full resize-y rounded-md border border-white/[0.08] bg-ink-800/80 px-2 py-1.5 text-[13px] text-slate-100 outline-none placeholder:text-slate-500 focus:border-accent/70"
              />
              {blocks.length > 1 && (
                <RemoveBlock onClick={() => remove(block.key)} label={t("comments.removeBlock")} />
              )}
            </div>
          ) : (
            <div
              key={block.key}
              className={`group/block relative rounded-md border-l-2 bg-white/[0.03] p-2 ring-1 ring-white/[0.06] ${KIND_STYLE[block.kind].text}`}
              style={{ borderColor: "currentColor" }}
            >
              <div className="flex flex-wrap items-center gap-0.5">
                {kinds.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => patch(block.key, { kind: k })}
                    aria-pressed={block.kind === k}
                    title={t(KIND_HINT[k])}
                    className={`flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-semibold transition ${
                      block.kind === k ? `${KIND_STYLE[k].soft} ${KIND_STYLE[k].text}` : "text-slate-500 hover:text-slate-200"
                    }`}
                  >
                    <KindIcon kind={k} className="h-3 w-3" />
                    {t(KIND_LABEL[k])}
                  </button>
                ))}
                <RemoveBlock inline onClick={() => remove(block.key)} label={t("comments.removeBlock")} />
              </div>
              <textarea
                value={block.text}
                onChange={(e) => patch(block.key, { text: e.target.value })}
                placeholder={
                  block.allDifficulties ? t("comments.reviewIssueGeneralPlaceholder") : t("comments.reviewIssuePlaceholder")
                }
                aria-label={t(KIND_LABEL[block.kind])}
                rows={2}
                className="mt-1.5 block w-full resize-y rounded-md border border-white/[0.08] bg-ink-800/80 px-2 py-1.5 text-[13px] text-slate-100 outline-none placeholder:text-slate-500 focus:border-accent/70"
              />
              <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="checkbox"
                    checked={block.allDifficulties}
                    onChange={(e) => patch(block.key, { allDifficulties: e.target.checked })}
                    className="accent-[rgb(var(--accent-rgb))]"
                  />
                  {t("comments.allDifficulties")}
                </label>
                {!block.allDifficulties && (
                  <span className="min-w-0 truncate text-slate-500" title={difficultyName}>
                    {t("comments.reviewOnDiff", { name: difficultyName })}
                  </span>
                )}
                {!block.allDifficulties && getSelectionTimestamp && (
                  <button
                    type="button"
                    onClick={() => {
                      const stamp = getSelectionTimestamp();
                      if (stamp) patch(block.key, { text: stamp + block.text.replace(/^\s+/, "") });
                    }}
                    className="ml-auto shrink-0 rounded px-1.5 py-0.5 text-slate-300 hover:bg-white/[0.07] hover:text-white"
                  >
                    {t("comments.useSelection")}
                  </button>
                )}
              </div>
            </div>
          ),
        )}
        <div className="flex flex-wrap items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => setBlocks((all) => [...all, paragraph()])}>
            {t("comments.reviewAddText")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={issues.length >= MAX_REVIEW_ISSUES}
            onClick={() => setBlocks((all) => [...all, issue("suggestion")])}
          >
            {t("comments.reviewAddIssue")}
          </Button>
          <span className={`ml-auto text-[11px] tabular-nums ${filled > MAX_REVIEW_ISSUES ? "text-rose-300" : "text-slate-500"}`}>
            {t("comments.reviewCount", { count: filled, max: MAX_REVIEW_ISSUES })}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-white/[0.06] px-3 py-2">
        <span className="min-w-0 flex-1 text-[11px] text-slate-500">
          {filled === 0 ? t("comments.reviewNeedsIssue") : ""}
        </span>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button size="sm" variant="accent" disabled={!submission || busy} onClick={submit} data-sound="confirm">
          {t("comments.reviewPost")}
        </Button>
      </div>
    </div>
  );
}

function RemoveBlock({ onClick, label, inline = false }: { onClick: () => void; label: string; inline?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`${inline ? "ml-auto shrink-0" : "absolute right-1 top-1"} grid h-5 w-5 place-items-center rounded text-slate-500 opacity-0 transition hover:bg-white/[0.08] hover:text-slate-200 focus-visible:opacity-100 group-hover/block:opacity-100`}
    >
      <CloseIcon className="h-3 w-3" />
    </button>
  );
}
