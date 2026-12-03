import type { SystemKind, ThreadKind } from "../../lib/discussions";

const PATHS: Record<ThreadKind | SystemKind, string> = {
  // A heart.
  praise: "M10 16.5s-6-3.6-6-8.1A3.3 3.3 0 0 1 10 6.6a3.3 3.3 0 0 1 6 1.8c0 4.5-6 8.1-6 8.1Z",
  // A lightbulb: an idea for the map.
  suggestion: "M7.5 14.5h5M8.3 17h3.4M10 3.5a4.7 4.7 0 0 0-2.8 8.5c.5.4.8.9.8 1.5v1h4v-1c0-.6.3-1.1.8-1.5A4.7 4.7 0 0 0 10 3.5Z",
  // An exclamation mark in a circle.
  problem: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM10 6.5v4.2M10 13.4h.01",
  // A sticky note with a folded corner.
  note: "M4 4h12v8l-4 4H4zM12 16v-4h4M7 7.5h6M7 10h3.5",
  // A checklist.
  review: "M3.5 5.5l1.2 1.2L7 4.4M3.5 10.5l1.2 1.2L7 9.4M3.5 15.5l1.2 1.2L7 14.4M9.5 5.5h7M9.5 10.5h7M9.5 15.5h7",
  resolved: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM7 10.2l2 2 4-4.2",
  reopened: "M15.5 7A6.5 6.5 0 1 0 16.5 11M16 3.5V7h-3.5",
};

export function KindIcon({ kind, className = "h-3.5 w-3.5" }: { kind: ThreadKind | SystemKind; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[kind]} />
    </svg>
  );
}

/** A thumb, up or down, for votes. */
export function VoteIcon({ down = false, className = "h-3.5 w-3.5" }: { down?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 ${down ? "rotate-180" : ""} ${className}`}
    >
      <path d="M6.5 9 9.3 3.6a1.6 1.6 0 0 1 2.9 1.2L11.5 8h4a1.5 1.5 0 0 1 1.5 1.8l-1.1 5.6A2 2 0 0 1 14 17H6.5ZM6.5 9H3.5v8h3" />
    </svg>
  );
}
