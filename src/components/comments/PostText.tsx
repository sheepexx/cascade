import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Comment } from "../../lib/discussions";
import type { OsuTimestamp } from "../../lib/osuTimestamp";
import { useLocale, useT } from "../../lib/i18n";
import { CommentText } from "../CommentText";

export function PostAuthor({ post, ownerId }: { post: Comment; ownerId: string | null }) {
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

/**
 * A post's text with every osu! timestamp in it as a link that jumps there
 * and selects the notes it names, the way osu-web links them.
 */
export function PostText({
  text,
  onTimestamp,
  className = "",
}: {
  text: string;
  onTimestamp: (stamp: OsuTimestamp) => void;
  className?: string;
}) {
  return (
    <p className={`whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-200 ${className}`}>
      <CommentText text={text} onTimestamp={onTimestamp} />
    </p>
  );
}

export function PostReplies({ children }: { children: ReactNode }) {
  return <div className="mt-2 border-l-2 border-white/[0.07] pl-2.5">{children}</div>;
}

/** Shared reply content. The Comments panel supplies its own editing controls. */
export function PostReply({ post, ownerId, onTimestamp, actions, children }: {
  post: Comment;
  ownerId: string | null;
  onTimestamp: (stamp: OsuTimestamp) => void;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="group/reply py-1.5">
      <div className="flex items-center gap-2">
        <PostAuthor post={post} ownerId={ownerId} />
        <TimeAgo iso={post.created_at} />
        {actions}
      </div>
      {children ?? <PostText text={post.body} onTimestamp={onTimestamp} className="mt-0.5" />}
    </div>
  );
}

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 86400],
  ["month", 30 * 86400],
  ["week", 7 * 86400],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];

/** "5 minutes ago", kept current, with the exact time on hover. */
export function TimeAgo({
  iso,
  className = "shrink-0 text-[11px] text-slate-500",
}: {
  iso: string;
  className?: string;
}) {
  const { locale } = useLocale();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const at = Date.parse(iso);
  const text = useMemo(() => {
    const seconds = Math.round((at - now) / 1000);
    const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    for (const [unit, size] of STEPS) {
      if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
    }
    return format.format(0, "second");
  }, [at, now, locale]);
  if (!Number.isFinite(at)) return null;
  return (
    <time dateTime={iso} title={new Date(at).toLocaleString(locale)} className={className}>
      {text}
    </time>
  );
}
