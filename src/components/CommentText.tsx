import { Fragment, useMemo } from "react";
import { splitTimestamps } from "../lib/discussions";
import type { OsuTimestamp } from "../lib/osuTimestamp";

/** Shared by full threads and gutter cards; plain text remains escaped by React. */
export function CommentText({ text, onTimestamp }: {
  text: string;
  onTimestamp: (timestamp: OsuTimestamp) => void;
}) {
  const parts = useMemo(() => splitTimestamps(text), [text]);
  return <>{parts.map(({ text, stamp }, index) => (
    stamp ? (
      <button
        key={index}
        type="button"
        data-comment-reference=""
        title={text}
        className="max-w-full rounded text-left align-baseline font-mono text-[12px] text-accent underline-offset-2 [overflow-wrap:anywhere] hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/60"
        onClick={event => {
          // A reference navigates the editor without also opening its gutter card.
          event.stopPropagation();
          onTimestamp(stamp);
        }}
      >{text.split(",").map((piece, i) => (
        <Fragment key={i}>{i > 0 && <>,<wbr /></>}{piece}</Fragment>
      ))}</button>
    ) : <span key={index}>{text}</span>
  ))}</>;
}
