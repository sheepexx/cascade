import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { HoldConfirmDialog } from "../ui/HoldConfirmDialog";
import {
  isResolvable,
  leadingTimestamp,
  systemKind,
  threadStamp,
  type Comment,
  type Thread,
  type VoteSummary,
} from "../../lib/discussions";
import { formatOsuClock, type OsuTimestamp } from "../../lib/osuTimestamp";
import { useT } from "../../lib/i18n";
import { KindIcon, VoteIcon } from "./kinds";
import { KIND_LABEL, KIND_STYLE, RESOLVED_STYLE } from "./kindStyles";
import { PostText, TimeAgo } from "./PostText";

export type ThreadActions = {
  reply: (root: Comment, body: string, resolve: boolean | null) => Promise<boolean>;
  vote: (id: string, score: -1 | 0 | 1) => Promise<boolean>;
  setResolved: (id: string, resolved: boolean) => Promise<boolean>;
  edit: (id: string, body: string, timeMs?: number) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
};

export type ThreadContext = {
  meId: string;
  ownerId: string | null;
  /** The owner or an editor of the map. */
  canModerate: boolean;
  unreadIds: Set<string>;
  actions: ThreadActions;
  onTimestamp: (stamp: OsuTimestamp) => void;
  /** Shows another thread: a review's discussion, or the review a discussion came from. */
  onOpenThread: (id: string) => void;
  difficultyName: (id: string | null) => string;
};

function Author({ post, ownerId }: { post: Comment; ownerId: string | null }) {
  const t = useT();
  const name = post.author_username ?? t("comments.unknown");
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {post.author_osu_id ? (
        <a
          href={`https://osu.ppy.sh/users/${post.author_osu_id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="truncate text-xs font-semibold text-slate-200 hover:underline"
        >
          {name}
        </a>
      ) : (
        <span className="truncate text-xs font-semibold text-slate-200">{name}</span>
      )}
      {ownerId && post.author === ownerId && (
        <span className="shrink-0 rounded bg-accent/20 px-1 py-px text-2xs font-semibold text-accent">
          {t("comments.host")}
        </span>
      )}
    </span>
  );
}

function Votes({
  id,
  votes,
  own,
  onVote,
}: {
  id: string;
  votes: VoteSummary;
  own: boolean;
  onVote: (id: string, score: -1 | 0 | 1) => Promise<boolean>;
}) {
  const t = useT();
  // Shows a vote at once and lets the saved one take over when it arrives.
  const [pending, setPending] = useState<-1 | 0 | 1 | null>(null);
  useEffect(() => setPending(null), [votes.mine, votes.up, votes.down]);
  const mine = pending ?? votes.mine;
  const up = votes.up - (votes.mine === 1 ? 1 : 0) + (mine === 1 ? 1 : 0);
  const down = votes.down - (votes.mine === -1 ? 1 : 0) + (mine === -1 ? 1 : 0);
  const cast = (score: 1 | -1) => {
    const next = mine === score ? 0 : score;
    setPending(next);
    void onVote(id, next).then((ok) => {
      if (!ok) setPending(null);
    });
  };
  const who = (names: string[], key: "comments.votedUpBy" | "comments.votedDownBy") =>
    names.length ? t(key, { names: names.slice(0, 8).join(", ") + (names.length > 8 ? ", …" : "") }) : "";
  const button = (score: 1 | -1, count: number, names: string[]) => {
    const active = mine === score;
    const label = own
      ? t("comments.ownVote")
      : active
        ? t("comments.removeVote")
        : score === 1
          ? t("comments.voteUp")
          : t("comments.voteDown");
    const detail = who(names, score === 1 ? "comments.votedUpBy" : "comments.votedDownBy");
    return (
      <button
        type="button"
        disabled={own}
        onClick={() => cast(score)}
        aria-pressed={active}
        aria-label={label}
        title={detail ? `${label}\n${detail}` : label}
        data-sound={active ? "toggleOff" : "toggleOn"}
        className={`flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] font-semibold tabular-nums transition duration-[var(--motion-quick)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-default ${
          active
            ? score === 1
              ? "bg-lime-400/15 text-lime-300"
              : "bg-rose-500/15 text-rose-300"
            : "text-slate-500 enabled:hover:bg-white/[0.07] enabled:hover:text-slate-200"
        }`}
      >
        <VoteIcon down={score === -1} />
        {count > 0 && <span>{count}</span>}
      </button>
    );
  };
  return (
    <span className="flex shrink-0 items-center">
      {button(1, up, votes.upBy)}
      {button(-1, down, votes.downBy)}
    </span>
  );
}

function SmallAction({
  children,
  onClick,
  danger = false,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  danger?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition duration-[var(--motion-quick)] hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
        danger ? "text-rose-300/80 hover:text-rose-200" : "text-slate-400 hover:text-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

function EditBox({
  initial,
  onSave,
  onCancel,
}: {
  initial: string;
  onSave: (text: string) => Promise<boolean>;
  onCancel: () => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState(initial);
  const save = () => {
    if (draft.trim()) void onSave(draft).then((ok) => ok && onCancel());
  };
  return (
    <div className="mt-1.5">
      <textarea
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            save();
          } else if (e.key === "Escape") {
            e.stopPropagation();
            onCancel();
          }
        }}
        rows={3}
        className="w-full resize-y rounded-md border border-white/10 bg-ink-800 px-2 py-1.5 text-[13px] text-slate-100 outline-none focus:border-accent/70"
      />
      <div className="mt-1 flex justify-end gap-1">
        <SmallAction onClick={onCancel}>{t("common.cancel")}</SmallAction>
        <button
          type="button"
          onClick={save}
          disabled={!draft.trim()}
          className="rounded bg-accent px-2 py-0.5 text-[11px] font-semibold text-white disabled:opacity-40"
        >
          {t("common.save")}
        </button>
      </div>
    </div>
  );
}

function Reply({
  post,
  ctx,
  onDelete,
}: {
  post: Comment;
  ctx: ThreadContext;
  onDelete: (post: Comment) => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const system = systemKind(post);
  if (system) {
    return (
      <div className={`flex items-center gap-1.5 py-1 text-[11px] ${system === "resolved" ? RESOLVED_STYLE.text : "text-slate-400"}`}>
        <KindIcon kind={system} className="h-3.5 w-3.5" />
        <span className="min-w-0 truncate">
          {t(system === "resolved" ? "comments.resolvedBy" : "comments.reopenedBy", {
            name: post.author_username ?? t("comments.unknown"),
          })}
        </span>
        <TimeAgo iso={post.created_at} />
      </div>
    );
  }
  const mine = post.author === ctx.meId;
  return (
    <div className="group/reply py-1.5">
      <div className="flex items-center gap-2">
        <Author post={post} ownerId={ctx.ownerId} />
        <TimeAgo iso={post.created_at} />
        {ctx.unreadIds.has(post.id) && <NewTag />}
        <span className="ml-auto flex opacity-0 transition-opacity focus-within:opacity-100 group-hover/reply:opacity-100">
          {mine && !editing && <SmallAction onClick={() => setEditing(true)}>{t("comments.edit")}</SmallAction>}
          {(mine || ctx.canModerate) && (
            <SmallAction danger onClick={() => onDelete(post)}>
              {t("common.delete")}
            </SmallAction>
          )}
        </span>
      </div>
      {editing ? (
        <EditBox
          initial={post.body}
          onSave={(text) => ctx.actions.edit(post.id, text)}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <PostText text={post.body} onTimestamp={ctx.onTimestamp} className="mt-0.5" />
      )}
    </div>
  );
}

function NewTag() {
  const t = useT();
  return (
    <span className="shrink-0 rounded bg-accent/20 px-1 py-px text-2xs font-semibold uppercase tracking-wide text-accent">
      {t("comments.new")}
    </span>
  );
}

function ReplyBox({ thread, ctx }: { thread: Thread; ctx: ThreadContext }) {
  const t = useT();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const { root } = thread;
  const resolvable = isResolvable(thread.kind);
  // Resolving takes the author or an editor; anyone on the map reopens.
  const canResolve = resolvable && (root.resolved || root.author === ctx.meId || ctx.canModerate);
  const send = (resolve: boolean | null) => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    void ctx.actions.reply(root, body, resolve).then((ok) => {
      setBusy(false);
      if (ok) setText("");
    });
  };
  const toggleLabel = root.resolved ? t("comments.replyReopen") : t("comments.replyResolve");
  return (
    <div className="mt-1.5">
      <textarea
        value={text}
        rows={text.includes("\n") ? 3 : 1}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          send((e.ctrlKey || e.metaKey) && canResolve ? !root.resolved : null);
        }}
        placeholder={t("comments.replyPlaceholder")}
        aria-label={t("comments.replyPlaceholder")}
        className="block w-full resize-none rounded-md border border-white/[0.08] bg-ink-800/80 px-2 py-1.5 text-[13px] text-slate-100 outline-none transition-colors placeholder:text-slate-500 focus:border-accent/70"
      />
      {text.trim() && (
        <div className="mt-1 flex items-center justify-end gap-1">
          {canResolve && (
            <SmallAction onClick={() => send(!root.resolved)} title={`${toggleLabel} (Ctrl+Enter)`}>
              {toggleLabel}
            </SmallAction>
          )}
          <button
            type="button"
            onClick={() => send(null)}
            disabled={busy}
            title={`${t("comments.replySend")} (Enter)`}
            data-sound="confirm"
            className="rounded bg-accent px-2 py-0.5 text-[11px] font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            {t("comments.replySend")}
          </button>
        </div>
      )}
    </div>
  );
}

/** One discussion: its kind, where it sits, votes, text, replies and what can be done with it. */
export const CommentThread = memo(function CommentThread({
  thread,
  votes,
  ctx,
  highlighted,
  embedded,
  children,
}: {
  thread: Thread;
  votes: VoteSummary;
  ctx: ThreadContext;
  highlighted: boolean;
  /** Embedded discussions of a review, found by id. */
  embedded?: Map<string, Thread>;
  children?: ReactNode;
}) {
  const t = useT();
  const { root, kind, replies } = thread;
  const style = KIND_STYLE[kind];
  const resolvable = isResolvable(kind);
  const mine = root.author === ctx.meId;
  const [expanded, setExpanded] = useState(!root.resolved);
  const [editing, setEditing] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Comment | null>(null);
  const wasResolved = useRef(root.resolved);
  useEffect(() => {
    // Folds away when resolved and opens again when reopened.
    if (wasResolved.current !== root.resolved) setExpanded(!root.resolved);
    wasResolved.current = root.resolved;
  }, [root.resolved]);
  useEffect(() => {
    if (highlighted) setExpanded(true);
  }, [highlighted]);
  const unread = ctx.unreadIds.has(root.id) || replies.some((r) => ctx.unreadIds.has(r.id));
  const stamp = threadStamp(root);
  const canResolve = resolvable && (mine || ctx.canModerate);
  const replyCount = replies.filter((r) => !systemKind(r)).length;

  const save = (text: string) => {
    // A timeline post moves to the timestamp its text now starts with.
    const lead = root.time_ms != null ? leadingTimestamp(text) : null;
    return ctx.actions.edit(root.id, text, lead ? lead.time : undefined);
  };

  return (
    <article
      data-thread-id={root.id}
      className={`rounded-lg bg-white/[0.03] px-2.5 py-2 ring-1 transition-[box-shadow,background-color,opacity] duration-500 ${
        highlighted ? "bg-accent/[0.08] ring-2 ring-accent/70" : root.resolved ? "ring-white/[0.04]" : "ring-white/[0.07]"
      }`}
    >
      {/* The votes keep their corner; only the chips beside them wrap, so a
          vote count appearing never pushes the buttons onto a line of their own. */}
      <header className="flex min-w-0 items-start gap-1.5">
        <div className="flex min-h-6 min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className={`flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${style.soft} ${style.text}`}
            title={expanded ? t("comments.collapse") : t("comments.expand")}
          >
            <KindIcon kind={kind} />
            {t(KIND_LABEL[kind])}
          </button>
          {stamp && (
            <button
              type="button"
              onClick={() => ctx.onTimestamp(stamp)}
              title={t("comments.jumpTo")}
              className="shrink-0 rounded px-1 py-0.5 font-mono text-[11px] text-accent transition hover:bg-accent/10"
            >
              {formatOsuClock(stamp.time)}
            </button>
          )}
          {root.resolved && resolvable && (
            // Just the tinted check: with the word as well, a narrow panel
            // has no room left for the votes once a count shows.
            <span
              role="img"
              aria-label={t("comments.resolved")}
              title={t("comments.resolved")}
              className={`grid h-5 w-5 shrink-0 place-items-center rounded ${RESOLVED_STYLE.text}`}
            >
              <KindIcon kind="resolved" className="h-3.5 w-3.5" />
            </span>
          )}
          {unread && <NewTag />}
        </div>
        <Votes id={root.id} votes={votes} own={mine} onVote={ctx.actions.vote} />
      </header>

      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="mt-1 block w-full truncate text-left text-xs text-slate-400 hover:text-slate-200"
        >
          {root.author_username ? `${root.author_username}: ` : ""}
          {root.body.split("\n")[0]}
          {replyCount > 0 && <span className="text-slate-500"> · {t("comments.replies", { count: replyCount })}</span>}
        </button>
      ) : (
        <>
          <div className="mt-1.5 flex items-center gap-2">
            <Author post={root} ownerId={ctx.ownerId} />
            <TimeAgo iso={root.created_at} />
            {root.review_id && (
              <button
                type="button"
                onClick={() => ctx.onOpenThread(root.review_id!)}
                className="ml-auto shrink-0 text-[11px] text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
              >
                {t("comments.fromReview")}
              </button>
            )}
          </div>
          {editing ? (
            <EditBox initial={root.body} onSave={save} onCancel={() => setEditing(false)} />
          ) : kind === "review" && root.blocks?.length ? (
            <ReviewBody root={root} embedded={embedded} ctx={ctx} />
          ) : (
            <PostText text={root.body} onTimestamp={ctx.onTimestamp} className="mt-1" />
          )}
          {children}

          {replies.length > 0 && (
            <div className="mt-2 border-l-2 border-white/[0.07] pl-2.5">
              {replies.map((r) => (
                <Reply key={r.id} post={r} ctx={ctx} onDelete={setPendingDelete} />
              ))}
            </div>
          )}

          <ReplyBox thread={thread} ctx={ctx} />

          <footer className="mt-1 flex items-center gap-0.5">
            {resolvable && (canResolve || root.resolved) && (
              <SmallAction onClick={() => void ctx.actions.setResolved(root.id, !root.resolved)}>
                {root.resolved ? t("comments.reopen") : t("comments.resolve")}
              </SmallAction>
            )}
            <span className="ml-auto" />
            {mine && !editing && kind !== "review" && (
              <SmallAction onClick={() => setEditing(true)}>{t("comments.edit")}</SmallAction>
            )}
            {(mine || ctx.canModerate) && (
              <SmallAction danger onClick={() => setPendingDelete(root)}>
                {t("common.delete")}
              </SmallAction>
            )}
          </footer>
        </>
      )}

      <HoldConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete?.parent_id ? t("comments.deleteReplyTitle") : t("comments.deleteCommentTitle")}
        message={
          pendingDelete?.parent_id
            ? t("comments.deleteReplyBody")
            : kind === "review"
              ? t("comments.deleteReviewBody")
              : t("comments.deleteCommentBody")
        }
        onConfirm={() => {
          if (pendingDelete) void ctx.actions.remove(pendingDelete.id);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </article>
  );
});

/** A review's paragraphs, with each discussion it raised as a card that opens it. */
function ReviewBody({
  root,
  embedded,
  ctx,
}: {
  root: Comment;
  embedded?: Map<string, Thread>;
  ctx: ThreadContext;
}) {
  const t = useT();
  return (
    <div className="mt-1 flex flex-col gap-1.5">
      {(root.blocks ?? []).map((block, i) => {
        if (block.type === "paragraph") {
          return block.text.trim() ? <PostText key={i} text={block.text} onTimestamp={ctx.onTimestamp} /> : null;
        }
        const th = embedded?.get(block.id);
        if (!th) {
          return (
            <p key={i} className="rounded-md bg-white/[0.03] px-2 py-1.5 text-[11px] italic text-slate-500">
              {t("comments.embedGone")}
            </p>
          );
        }
        const style = KIND_STYLE[th.kind];
        const stamp = threadStamp(th.root);
        return (
          <button
            key={i}
            type="button"
            onClick={() => ctx.onOpenThread(th.root.id)}
            className={`group/embed flex w-full min-w-0 flex-col gap-0.5 rounded-md border-l-2 bg-white/[0.04] px-2 py-1.5 text-left transition hover:bg-white/[0.07] ${
              th.root.resolved ? "border-lime-300/60" : "border-current"
            } ${style.text}`}
          >
            <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold">
              <KindIcon kind={th.kind} className="h-3 w-3" />
              {t(KIND_LABEL[th.kind])}
              <span className="min-w-0 truncate font-normal text-slate-400">
                {stamp
                  ? `${formatOsuClock(stamp.time)} · ${ctx.difficultyName(th.root.difficulty_id)}`
                  : th.root.difficulty_id
                    ? ctx.difficultyName(th.root.difficulty_id)
                    : t("comments.allDifficulties")}
              </span>
              {th.root.resolved && (
                <span className={`ml-auto flex shrink-0 items-center gap-0.5 ${RESOLVED_STYLE.text}`}>
                  <KindIcon kind="resolved" className="h-3 w-3" />
                  {t("comments.resolved")}
                </span>
              )}
            </span>
            <span className="line-clamp-2 text-xs text-slate-300 group-hover/embed:text-slate-100">{th.root.body}</span>
          </button>
        );
      })}
    </div>
  );
}
