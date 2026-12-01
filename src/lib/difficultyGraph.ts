import type { DockEdge } from "./editorDock";
import type { StarTimeline } from "./starRating";

/**
 * Geometry for the difficulty graph under the editor, which shows either the
 * MSD skillsets as bars or osu!'s star rating as a line. Both are worked out
 * in one frame of reference, time along and difficulty up from a baseline, and
 * graphMatrix turns that onto whichever edge the panel is docked to.
 */

export type StarSample = {
  /** The bucket's middle along the time axis, in px. */
  along: number;
  startSec: number;
  endSec: number;
  /** Its hardest section, as a star rating. */
  stars: number;
  /** How much of the difficulty's rating its sections provide together, 0 to 1. */
  share: number;
};

/**
 * osu!'s 400 ms sections gathered into buckets at least `minPx` wide. Each
 * keeps its hardest section, because the peaks decide the rating and must
 * survive however far the graph is zoomed out, and the shares add up.
 */
export function starSamples(
  timeline: StarTimeline,
  durationSec: number,
  length: number,
  minPx = 3,
): StarSample[] {
  if (!timeline.sections.length || durationSec <= 0 || length <= 0) return [];
  const scale = length / durationSec;
  const samples: StarSample[] = [];
  let startPx = -Infinity;
  for (const section of timeline.sections) {
    const x = section.startSec * scale;
    // Charts can run past the end of the loaded audio; the timeline stops there too.
    if (x >= length) break;
    const last = samples[samples.length - 1];
    if (last && x - startPx < minPx) {
      last.endSec = section.endSec;
      last.stars = Math.max(last.stars, section.stars);
      last.share += section.share;
    } else {
      startPx = x;
      samples.push({ along: 0, ...section });
    }
  }
  for (const sample of samples) {
    sample.along = Math.min(length, ((sample.startSec + sample.endSec) / 2) * scale);
  }
  return samples;
}

/** The star rating along the line at `along`, between the samples either side. */
export function starsAt(samples: readonly StarSample[], along: number): number {
  if (!samples.length) return 0;
  if (along <= samples[0].along) return samples[0].stars;
  const last = samples[samples.length - 1];
  if (along >= last.along) return last.stars;
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].along <= along) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const t = b.along > a.along ? (along - a.along) / (b.along - a.along) : 0;
  return a.stars + (b.stars - a.stars) * t;
}

/** The sample whose span holds `sec`, or the nearest one. */
export function sampleAt(samples: readonly StarSample[], sec: number): number {
  if (!samples.length) return -1;
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    if (sec >= sample.startSec && sec < sample.endSec) return i;
    const distance = Math.min(Math.abs(sec - sample.startSec), Math.abs(sec - sample.endSec));
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  return best;
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * A smooth path through the points that never bulges past them (monotone
 * cubic interpolation, Fritsch and Carlson): between two samples the line
 * stays between their values, so a peak on the graph is a real peak.
 */
export function monotonePath(points: readonly (readonly [number, number])[]): string {
  const n = points.length;
  if (!n) return "";
  if (n === 1) return `M${round(points[0][0])},${round(points[0][1])}`;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1][0] - points[i][0]);
    slope.push(dx[i] ? (points[i + 1][1] - points[i][1]) / dx[i] : 0);
  }
  const tangent = new Array<number>(n);
  tangent[0] = slope[0];
  tangent[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      tangent[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangent[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]);
    }
  }
  let d = `M${round(points[0][0])},${round(points[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const third = dx[i] / 3;
    d += `C${round(x0 + third)},${round(y0 + tangent[i] * third)} ${round(x1 - third)},${round(
      y1 - tangent[i + 1] * third,
    )} ${round(x1)},${round(y1)}`;
  }
  return d;
}

/** How far in from the outer side a docked vertical graph starts. */
export const VERTICAL_INSET = 4;

export type Matrix = [number, number, number, number, number, number];

/**
 * The SVG matrix from the graph's own frame (x along time, y up from the
 * baseline) onto its panel. Difficulty always grows toward the playfield: up
 * from the bottom edge, down from the top, and inward from the left and right
 * edges, where time runs with the playfield (later is higher, unless the
 * playfield scrolls up).
 *
 * `along` is the time axis's length and `cross` the panel's size across it.
 */
export function graphMatrix(
  edge: DockEdge,
  upscroll: boolean,
  along: number,
  cross: number,
): Matrix {
  switch (edge) {
    case "top":
      return [1, 0, 0, 1, 0, 0];
    case "left":
      return upscroll ? [0, 1, 1, 0, VERTICAL_INSET, 0] : [0, -1, 1, 0, VERTICAL_INSET, along];
    case "right":
      return upscroll
        ? [0, 1, -1, 0, cross - VERTICAL_INSET, 0]
        : [0, -1, -1, 0, cross - VERTICAL_INSET, along];
    default:
      return [1, 0, 0, -1, 0, cross];
  }
}

export type Rgb = readonly [number, number, number];

/** Two colours mixed, `t` of the way from `a` to `b`. */
export function mixRgb(a: Rgb, b: Rgb, t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** "#rrggbb" as red, green and blue. */
export function hexRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
