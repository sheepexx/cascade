import type { ManiaNote, TimingPoint } from "../types";

/** A safety net for absurd BPMs: more bar lines than any map could show. */
const MAX_BARLINES = 50_000;

/**
 * The start of every measure, as osu! places bar lines during play
 * (BarLineGenerator): from each red line, every `meter` beats until the next
 * red line, and past the last one until a measure after the last note. A red
 * line marked "omit first bar line" skips its first.
 */
export function barlineTimes(
  timingPoints: readonly TimingPoint[],
  notes: readonly ManiaNote[],
): number[] {
  const red = timingPoints
    .filter((tp) => tp.uninherited && Number.isFinite(tp.bpm) && tp.bpm > 0)
    .sort((a, b) => a.time - b.time);
  if (!red.length) return [];
  let lastHit = -Infinity;
  for (const note of notes) lastHit = Math.max(lastHit, note.endTime ?? note.startTime);
  if (!Number.isFinite(lastHit)) return [];
  const out: number[] = [];
  for (let i = 0; i < red.length; i++) {
    const tp = red[i];
    const beatLength = 60000 / tp.bpm;
    if (!(beatLength >= 1)) continue;
    const barLength = beatLength * Math.max(1, Math.round(tp.meter || 4));
    const end = i < red.length - 1 ? red[i + 1].time : lastHit + barLength;
    let time = tp.time + (tp.omitFirstBarline ? barLength : 0);
    // A small tolerance keeps a bar that lands on the next red line from
    // being drawn twice (Precision.DefinitelyBigger).
    for (; end - time > 1; time += barLength) {
      out.push(time);
      if (out.length >= MAX_BARLINES) return out;
    }
  }
  return out;
}
