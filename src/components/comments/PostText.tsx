import { Fragment, useEffect, useMemo, useState } from "react";
import { splitTimestamps } from "../../lib/discussions";
import type { OsuTimestamp } from "../../lib/osuTimestamp";
import { useLocale } from "../../lib/i18n";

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
  const parts = useMemo(() => splitTimestamps(text), [text]);
  return (
    <p className={`whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-200 ${className}`}>
      {parts.map((part, i) =>
        part.stamp ? (
          <button
            key={i}
            type="button"
            onClick={() => onTimestamp(part.stamp!)}
            className="rounded text-left font-mono text-[12px] text-accent underline-offset-2 [overflow-wrap:anywhere] hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/60"
          >
            {breakAfterCommas(part.text)}
          </button>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </p>
  );
}

/**
 * A timestamp naming many notes, like (83604|2,83679|3,...), has nowhere a
 * line may break, so it would push the panel wider than the screen. It wraps
 * after each comma instead.
 */
function breakAfterCommas(text: string) {
  return text.split(",").map((piece, i) => (
    <Fragment key={i}>
      {i > 0 && (
        <>
          ,<wbr />
        </>
      )}
      {piece}
    </Fragment>
  ));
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
