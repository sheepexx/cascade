import type { Comment, ThreadKind } from "./discussions";

/** Geometry and motion for comments beside the notefield, in CSS pixels. */
export type EditorComment = {
  id: string;
  time_ms: number;
  body: string;
  author: string;
  resolved: boolean;
  kind: ThreadKind;
  replies: readonly Comment[];
};

export const COMMENT_HEIGHT = 120;
export const COMMENT_GAP = 8;
export const COMMENT_EXPANDED_MAX_HEIGHT = 304;
export const COMMENT_DEADBAND = 8;
export const COMMENT_SETTLE_DELAY_MS = 60;
export const COMMENT_FADE_START = 48;
export const COMMENT_EXIT_DISTANCE = 128;

export type CommentAnchor = { id: string; y: number; side: "left" | "right" };

/** First comment at or after the time in a sorted timeline. */
export function firstCommentFrom(comments: readonly EditorComment[], time: number): number {
  let lo = 0;
  let hi = comments.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (comments[mid].time_ms < time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Fade by the anchor's distance outside the viewport, rather than how long
 * the user scrolls. A short grace strip keeps edge reversals from flickering. */
export function commentAnchorOpacity(y: number, height: number): number {
  if (!Number.isFinite(y)) return 0;
  const distance = Math.max(0, -y, y - height);
  const progress = Math.max(0, Math.min(1,
    (distance - COMMENT_FADE_START) / (COMMENT_EXIT_DISTANCE - COMMENT_FADE_START),
  ));
  return 1 - progress * progress * (3 - 2 * progress);
}

/** Keep residents through the short fade strip. Net distance, rather than
 * accumulated wheel deltas, preserves stability on small direction changes. */
export function selectCommentAnchors(
  anchors: CommentAnchor[],
  residents: ReadonlySet<string>,
  height: number,
  capacity: number,
  expandedId?: string | null,
): CommentAnchor[] {
  const selected: CommentAnchor[] = [];
  for (const side of ["left", "right"] as const) {
    const candidates = anchors.filter((anchor) => {
      const margin = residents.has(anchor.id) ? COMMENT_EXIT_DISTANCE : 8;
      return anchor.side === side && Number.isFinite(anchor.y) &&
        anchor.y >= -margin && anchor.y <= height + margin;
    });
    candidates.sort((a, b) => {
      if (a.id === expandedId) return -1;
      if (b.id === expandedId) return 1;
      // Keep the visible set stable while the user inspects a nearby beat.
      const score = (anchor: CommentAnchor) =>
        Math.abs(anchor.y - height / 2) - (residents.has(anchor.id) ? height * 2 : 0);
      return score(a) - score(b) || a.id.localeCompare(b.id);
    });
    selected.push(...candidates.slice(0, Math.max(0, capacity)));
  }
  return selected;
}

/** Pack a column without overlaps. The reverse pass keeps its last card inside
 * the viewport even when many comments share exactly the same timestamp. */
export function packCommentColumn(
  anchors: readonly { id: string; y: number; height?: number; preferredY?: number }[],
  top: number,
  bottom: number,
): Map<string, number> {
  const sorted = [...anchors].sort((a, b) => a.y - b.y || a.id.localeCompare(b.id));
  // The anchor controls the order even when an entering card's position
  // has already caught up and an older neighbour is still in motion.
  const heights = sorted.map(anchor => anchor.height ?? COMMENT_HEIGHT);
  let nextTop = top;
  const positions = sorted.map((anchor, i) => {
    const height = heights[i];
    const y = Math.max(nextTop, Math.min(bottom - height, (anchor.preferredY ?? anchor.y) - height / 2));
    nextTop = y + height + COMMENT_GAP;
    return y;
  });
  for (let i = positions.length - 1; i >= 0; i--) {
    positions[i] = Math.min(positions[i], i === positions.length - 1
      ? bottom - heights[i] : positions[i + 1] - heights[i] - COMMENT_GAP);
  }
  return new Map(sorted.map((anchor, i) => [anchor.id, positions[i]]));
}

/** Exact critically damped spring: carries velocity through direction changes,
 * eases to rest without overshoot, and behaves consistently at 60/144 Hz. */
export function stepCommentSpring(
  position: number, velocity: number, target: number, dt: number,
): { position: number; velocity: number } {
  const omega = 24;
  const elapsed = Math.max(0, Math.min(0.064, dt));
  const displacement = position - target;
  const impulse = velocity + omega * displacement;
  const decay = Math.exp(-omega * elapsed);
  return {
    position: target + (displacement + impulse * elapsed) * decay,
    velocity: (velocity - omega * impulse * elapsed) * decay,
  };
}
