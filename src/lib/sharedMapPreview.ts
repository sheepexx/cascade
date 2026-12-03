import type { ManiaNote } from "../types";

/** How far before the preview point a map's page starts, so notes are already coming in. */
export const PREVIEW_LEAD_IN_MS = 800;

/** Where a map's page sits before it is played: just before its preview point or first note. */
export function previewStartMs(
  notes: readonly ManiaNote[],
  previewTime: number,
): number {
  if (previewTime > 0) return Math.max(0, previewTime - PREVIEW_LEAD_IN_MS);
  const first = notes.reduce(
    (min, note) => (note.startTime < min ? note.startTime : min),
    Number.POSITIVE_INFINITY,
  );
  return Number.isFinite(first)
    ? Math.max(0, first - PREVIEW_LEAD_IN_MS)
    : 0;
}
