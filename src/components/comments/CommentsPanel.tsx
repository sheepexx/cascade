import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, SegmentedControl, Toggle } from "../ui/Controls";
import { Dropdown } from "../ui/Dropdown";
import { CloseIcon } from "../ui/Icons";
import { SkeletonRows } from "../ui/Skeleton";
import {
  CHANNELS,
  FILTERS,
  POST_KINDS,
  filterCounts,
  leadingTimestamp,
  matchesFilter,
  threadsIn,
  votesFor,
  type Channel,
  type Filter,
  type PostKind,
  type Thread,
} from "../../lib/discussions";
import { OWN_KEYS_ATTR } from "../../lib/keyScope";
import { formatOsuClock, type OsuTimestamp } from "../../lib/osuTimestamp";
import { useT, type MessageKey } from "../../lib/i18n";
import type { CommentAuthor, ProjectComments } from "../../app/useProjectComments";
import { CommentThread, type ThreadContext } from "./CommentThread";
import { KindIcon } from "./kinds";
import { KIND_HINT, KIND_LABEL, KIND_STYLE } from "./kindStyles";
import { ReviewComposer } from "./ReviewComposer";

const CHANNEL_LABEL: Record<Channel, MessageKey> = {
  timeline: "comments.channel.timeline",
  general: "comments.channel.general",
  all: "comments.channel.all",
  reviews: "comments.channel.reviews",
};

const CHANNEL_HINT: Record<Channel, MessageKey> = {
  timeline: "comments.channelHint.timeline",
  general: "comments.channelHint.general",
  all: "comments.channelHint.all",
  reviews: "comments.channelHint.reviews",
};

const FILTER_LABEL: Record<Filter, MessageKey> = {
  total: "comments.filter.total",
  pending: "comments.filter.pending",
  resolved: "comments.filter.resolved",
  praises: "comments.filter.praises",
  notes: "comments.filter.notes",
  mine: "comments.filter.mine",
};

function readLocal(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeLocal(key: string, value: string): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Drafts are a convenience; posting works without them.
  }
}

/** A marker opens its thread. A difficulty button opens the timeline channel. */
export type CommentFocus = { id?: string; nonce: number };

/**
 * A map's modding discussions, laid out the way osu-web's are: a channel for
 * the active difficulty's timeline, one for its general posts, one for the
 * whole mapset and one for reviews, a filter, and a composer that posts as
 * praise, a suggestion, a problem or (for the map's editors) a note.
 */
export function CommentsPanel({
  data,
  me,
  projectId,
  ownerId,
  canModerate,
  difficulties,
  activeDiffId,
  onSelectDifficulty,
  currentTimeMs,
  getSelectionTimestamp,
  onTimestamp,
  onClose,
  open,
  focus,
  showEditorComments,
  onShowEditorCommentsChange,
}: {
  data: ProjectComments;
  me: CommentAuthor;
  projectId: string;
  ownerId: string | null;
  canModerate: boolean;
  difficulties: { id: string; name: string }[];
  activeDiffId: string;
  onSelectDifficulty: (id: string) => void;
  currentTimeMs: number;
  /** The selected notes as an osu! timestamp; missing while nothing is selected. */
  getSelectionTimestamp?: () => string | null;
  onTimestamp: (stamp: OsuTimestamp, difficultyId: string | null) => void;
  onClose: () => void;
  open: boolean;
  focus: CommentFocus | null;
  showEditorComments: boolean;
  onShowEditorCommentsChange: (visible: boolean) => void;
}) {
  const t = useT();
  const [channel, setChannel] = useState<Channel>("timeline");
  const [filter, setFilter] = useState<Filter>("total");
  const [reviewing, setReviewing] = useState(false);
  const [highlight, setHighlight] = useState<{ id: string } | null>(null);
  // A thread to show once it has loaded, as after posting it.
  const [toOpen, setToOpen] = useState<{ id: string } | null>(null);
  // Each request can reopen the same thread, even during its highlight.
  const requestThread = useCallback((id: string) => setToOpen({ id }), []);
  const listRef = useRef<HTMLDivElement>(null);
  const { threads, markSeen, unreadCount } = data;

  const difficultyName = useCallback(
    (id: string | null) =>
      id ? (difficulties.find((d) => d.id === id)?.name ?? t("comments.deletedDifficulty")) : t("comments.allDifficulties"),
    [difficulties, t],
  );
  const activeName = difficultyName(activeDiffId);

  // Everything is read a moment after the panel shows it.
  useEffect(() => {
    if (!open || !unreadCount) return;
    const id = window.setTimeout(markSeen, 1200);
    return () => window.clearTimeout(id);
  }, [open, unreadCount, markSeen]);

  useEffect(() => {
    if (!focus) return;
    if (focus.id) {
      requestThread(focus.id);
      return;
    }
    setToOpen(null);
    setReviewing(false);
    setChannel("timeline");
    setFilter("total");
    setHighlight(null);
  }, [focus, requestThread]);

  // Opens a thread in its channel, on its difficulty, once it is there.
  useEffect(() => {
    if (!toOpen) return;
    const th = threads.find((x) => x.root.id === toOpen.id);
    if (!th) return;
    setToOpen(null);
    setReviewing(false);
    setChannel(th.channel);
    if (!matchesFilter(th, filter, me.id)) setFilter("total");
    if ((th.channel === "timeline" || th.channel === "general") && th.root.difficulty_id && th.root.difficulty_id !== activeDiffId) {
      onSelectDifficulty(th.root.difficulty_id);
    }
    setHighlight(toOpen);
  }, [toOpen, threads, filter, me.id, activeDiffId, onSelectDifficulty]);

  useEffect(() => {
    if (!highlight) return;
    const frame = open ? window.requestAnimationFrame(() => {
      // Align to the start of the thread after its body has expanded.
      const list = listRef.current;
      const node = list?.querySelector<HTMLElement>(`[data-thread-id="${highlight.id}"]`);
      if (!list || !node) return;
      // Scroll only the list. scrollIntoView can also move the editor's
      // enclosing dock or the entire document when it aligns the thread.
      const top = list.scrollTop + node.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientTop;
      list.scrollTo({ top, behavior: "smooth" });
    }) : 0;
    const id = window.setTimeout(() => setHighlight(null), 1800);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.clearTimeout(id);
    };
  }, [highlight, channel, activeDiffId, open]);

  const inChannel = useMemo(() => {
    const out = {} as Record<Channel, Thread[]>;
    for (const c of CHANNELS) out[c] = threadsIn(threads, c, activeDiffId);
    return out;
  }, [threads, activeDiffId]);
  const counts = useMemo(() => filterCounts(inChannel[channel], me.id), [inChannel, channel, me.id]);
  const shown = useMemo(
    () => inChannel[channel].filter((th) => matchesFilter(th, filter, me.id)),
    [inChannel, channel, filter, me.id],
  );
  const byId = useMemo(() => new Map(threads.map((th) => [th.root.id, th])), [threads]);

  const ctx = useMemo<ThreadContext>(
    () => ({
      meId: me.id,
      ownerId,
      canModerate,
      unreadIds: data.unreadIds,
      actions: { reply: data.reply, vote: data.vote, setResolved: data.setResolved, edit: data.edit, remove: data.remove },
      // A timestamp hands focus back to the editor, so Space then plays
      // from where it jumped.
      onTimestamp: (stamp, difficultyId) => {
        const focused = document.activeElement;
        if (focused instanceof HTMLElement) focused.blur();
        onTimestamp(stamp, difficultyId);
      },
      onOpenThread: requestThread,
      difficultyName,
    }),
    [me.id, ownerId, canModerate, data.unreadIds, data.reply, data.vote, data.setResolved, data.edit, data.remove, onTimestamp, requestThread, difficultyName],
  );

  const channelOptions = CHANNELS.map((c) => {
    const pending = inChannel[c].filter((th) => matchesFilter(th, "pending", me.id)).length;
    return {
      value: c,
      label: (
        <span className="flex items-center gap-1" title={t(CHANNEL_HINT[c])}>
          {t(CHANNEL_LABEL[c])}
          {inChannel[c].length > 0 && (
            <span className={`tabular-nums ${pending ? "text-amber-300/90" : "text-slate-500"}`}>{pending || inChannel[c].length}</span>
          )}
        </span>
      ),
    };
  });

  return (
    // Focusable and marked as keeping its keys, so a click anywhere in the
    // panel moves focus here and Space, Delete or Ctrl+C no longer reach the
    // editor behind it.
    <aside
      tabIndex={-1}
      {...{ [OWN_KEYS_ATTR]: "" }}
      className="flex h-full min-h-0 w-full flex-col bg-ink-900 outline-none"
      aria-label={t("nav.comments")}
    >
      <header className="shrink-0 px-3 pt-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold text-slate-300">{t("nav.comments")}</h2>
          {(channel === "timeline" || channel === "general") && !reviewing && (
            <span className="min-w-0 truncate rounded bg-white/[0.06] px-1.5 py-0.5 text-2xs text-slate-300" title={activeName}>
              {activeName}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ml-auto grid h-6 w-6 shrink-0 place-items-center rounded text-slate-400 transition hover:bg-white/[0.07] hover:text-slate-100"
            aria-label={t("comments.close")}
            title={t("comments.close")}
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>{t("comments.showOnPlayfield")}</span>
          <Toggle
            size="sm"
            aria-label={t("comments.showOnPlayfield")}
            checked={showEditorComments}
            onChange={onShowEditorCommentsChange}
          />
        </div>
        <SegmentedControl
          variant="tabs"
          size="sm"
          className="-mx-1 mt-1.5"
          value={channel}
          onChange={(c) => {
            setChannel(c);
            setReviewing(false);
          }}
          options={channelOptions}
        />
      </header>

      {reviewing ? (
        <ReviewComposer
          projectId={projectId}
          difficultyId={activeDiffId}
          difficultyName={activeName}
          canNote={canModerate}
          getSelectionTimestamp={getSelectionTimestamp}
          onSubmit={async (review) => {
            const id = await data.review(review);
            if (id) requestThread(id);
            return !!id;
          }}
          onCancel={() => setReviewing(false)}
        />
      ) : (
        <>
          <div className="flex shrink-0 items-center gap-2 px-3 py-2">
            <Dropdown
              size="sm"
              value={filter}
              onChange={setFilter}
              aria-label={t("comments.filterLabel")}
              className="shrink-0"
              options={FILTERS.filter((f) => f !== "notes" || counts.notes > 0 || filter === "notes").map((f) => ({
                value: f,
                label: t(FILTER_LABEL[f]),
                hint: String(counts[f]),
              }))}
            />
            <span className="ml-auto min-w-0 truncate text-[11px] text-slate-500" title={t(CHANNEL_HINT[channel])}>
              {t(CHANNEL_HINT[channel])}
            </span>
          </div>

          {data.error && (
            <div role="alert" className="mx-3 mb-2 flex items-start gap-2 rounded-md bg-rose-500/10 px-2 py-1.5 text-xs text-rose-200 ring-1 ring-inset ring-rose-400/25">
              <span className="min-w-0 flex-1">{data.error}</span>
              <button
                type="button"
                onClick={data.clearError}
                aria-label={t("common.close")}
                className="shrink-0 text-rose-300/80 hover:text-rose-100"
              >
                <CloseIcon className="h-3 w-3" />
              </button>
            </div>
          )}

          <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-3 [scrollbar-width:thin]">
            {!data.loaded && !data.error ? (
              <SkeletonRows count={3} lines={3} action={false} label={t("comments.loading")} />
            ) : shown.length === 0 ? (
              <p className="px-1 py-6 text-center text-xs leading-relaxed text-slate-500">
                {inChannel[channel].length
                  ? t("comments.emptyFilter")
                  : channel === "timeline"
                    ? t("comments.empty.timeline", { name: activeName })
                    : channel === "general"
                      ? t("comments.empty.general", { name: activeName })
                      : channel === "all"
                        ? t("comments.empty.all")
                        : t("comments.empty.reviews")}
              </p>
            ) : (
              shown.map((th) => (
                <CommentThread
                  key={th.root.id}
                  thread={th}
                  votes={votesFor(data.voteSummary, th.root.id)}
                  ctx={ctx}
                  openRequest={highlight?.id === th.root.id ? highlight : null}
                  embedded={th.kind === "review" ? byId : undefined}
                />
              ))
            )}
          </div>

          {channel === "reviews" ? (
            <div className="shrink-0 border-t border-white/[0.06] px-3 py-2.5">
              <Button variant="primary" size="sm" className="w-full" onClick={() => setReviewing(true)}>
                {t("comments.writeReview")}
              </Button>
            </div>
          ) : (
            <Composer
              key={channel}
              channel={channel}
              projectId={projectId}
              canNote={canModerate}
              currentTimeMs={currentTimeMs}
              difficultyName={activeName}
              getSelectionTimestamp={getSelectionTimestamp}
              onMoveToTimeline={() => setChannel("timeline")}
              onPost={async (kind, body, timeMs) => {
                const id = await data.post({
                  kind,
                  body,
                  timeMs,
                  difficultyId: channel === "all" ? null : activeDiffId,
                });
                if (id) requestThread(id);
                return !!id;
              }}
            />
          )}
        </>
      )}
    </aside>
  );
}

/**
 * Writing a new discussion. As on osu-web, the buttons under the text are
 * what it posts as; Ctrl+Enter posts as the kind used last.
 */
function Composer({
  channel,
  projectId,
  canNote,
  currentTimeMs,
  difficultyName,
  getSelectionTimestamp,
  onMoveToTimeline,
  onPost,
}: {
  channel: Exclude<Channel, "reviews">;
  projectId: string;
  canNote: boolean;
  currentTimeMs: number;
  difficultyName: string;
  getSelectionTimestamp?: () => string | null;
  onMoveToTimeline: () => void;
  onPost: (kind: PostKind, body: string, timeMs: number | null) => Promise<boolean>;
}) {
  const t = useT();
  // One draft for the map, so switching channel keeps what was typed.
  const draftKey = `cascade:comment-draft:${projectId}`;
  const kindKey = "cascade:comment-kind";
  const [text, setText] = useState(() => readLocal(draftKey));
  const [lastKind, setLastKind] = useState<PostKind>(() => {
    const saved = readLocal(kindKey) as PostKind;
    return POST_KINDS.includes(saved) && (saved !== "note" || canNote) ? saved : "suggestion";
  });
  const [busy, setBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const kinds = POST_KINDS.filter((k) => k !== "note" || canNote);
  const lead = leadingTimestamp(text);
  const timeMs = channel === "timeline" ? (lead ? lead.time : currentTimeMs) : null;

  const update = (value: string) => {
    setText(value);
    writeLocal(draftKey, value);
  };
  const post = (kind: PostKind) => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setLastKind(kind);
    writeLocal(kindKey, kind);
    // The playhead at the moment of posting, not as last drawn.
    void onPost(kind, body, timeMs).then((ok) => {
      setBusy(false);
      if (ok) update("");
    });
  };
  const insertSelection = () => {
    const stamp = getSelectionTimestamp?.();
    if (!stamp) return;
    const rest = lead ? text.replace(/^\s*\d{2,}:[0-5]\d[:.]\d{3}(?:\s*\([^)]*\))?\s*(?:-\s*)?/, "") : text.replace(/^\s+/, "");
    update(stamp + rest);
    requestAnimationFrame(() => {
      const el = textRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  return (
    <div className="shrink-0 border-t border-white/[0.06] px-3 py-2.5">
      <textarea
        ref={textRef}
        value={text}
        onChange={(e) => update(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            post(kinds.includes(lastKind) ? lastKind : "suggestion");
          }
        }}
        rows={3}
        placeholder={
          channel === "timeline" ? t("comments.placeholder.timeline") : t("comments.placeholder.general")
        }
        aria-label={t("comments.newDiscussion")}
        className="block w-full resize-none rounded-md border border-white/[0.08] bg-ink-800/80 px-2 py-1.5 text-[13px] text-slate-100 outline-none transition-colors placeholder:text-slate-500 focus:border-accent/70"
      />
      <div className="mt-1.5 flex min-h-[1.5rem] items-center gap-1.5 text-[11px] text-slate-500">
        {channel === "timeline" ? (
          <>
            <span className="min-w-0 truncate">
              {lead
                ? t("comments.atFromText", { time: formatOsuClock(lead.time) })
                : t("comments.atPlayhead", { time: formatOsuClock(currentTimeMs) })}
            </span>
            {getSelectionTimestamp && (
              <button
                type="button"
                onClick={insertSelection}
                className="ml-auto shrink-0 rounded px-1.5 py-0.5 font-medium text-slate-300 transition hover:bg-white/[0.07] hover:text-white"
              >
                {t("comments.useSelection")}
              </button>
            )}
          </>
        ) : lead ? (
          <>
            <span className="min-w-0 truncate">{t("comments.startsWithTimestamp")}</span>
            <button
              type="button"
              onClick={onMoveToTimeline}
              className="ml-auto shrink-0 rounded px-1.5 py-0.5 font-medium text-slate-300 transition hover:bg-white/[0.07] hover:text-white"
            >
              {t("comments.moveToTimeline")}
            </button>
          </>
        ) : (
          <span className="min-w-0 truncate">
            {channel === "general" ? t("comments.postsOn", { name: difficultyName }) : t("comments.postsOnAll")}
          </span>
        )}
      </div>
      <div
        className={`mt-1.5 grid gap-1 ${kinds.length === 4 ? "grid-cols-2" : "grid-cols-3"}`}
        role="group"
        aria-label={t("comments.postAs")}
      >
        {kinds.map((kind) => {
          const style = KIND_STYLE[kind];
          const isDefault = kind === lastKind;
          return (
            <button
              key={kind}
              type="button"
              disabled={!text.trim() || busy}
              onClick={() => post(kind)}
              title={`${t(KIND_HINT[kind])}${isDefault ? " (Ctrl+Enter)" : ""}`}
              data-sound="confirm"
              className={`flex h-7 flex-1 items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold ring-1 ring-inset transition duration-[var(--motion-quick)] disabled:cursor-not-allowed disabled:opacity-40 ${style.text} ${
                isDefault ? `${style.soft} ${style.ring}` : "ring-white/[0.08] enabled:hover:bg-white/[0.06]"
              }`}
            >
              <KindIcon kind={kind} />
              {t(KIND_LABEL[kind])}
            </button>
          );
        })}
      </div>
    </div>
  );
}
