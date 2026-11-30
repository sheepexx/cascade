import type { JudgementCounts } from "../playtestJudgements";
import { judgementCount } from "../playtestScoring";
import type { HealthPoint } from "./health";

/**
 * What osu!'s ranking screen shows about a run, worked out from the run's own
 * judgements. Nothing here is estimated: a playtest with no notes judged
 * shows zeros, and a statistic Cascade does not track is left out rather than
 * invented.
 */

/** osu!mania grades without the silver Hidden/Flashlight variants, which need mods Cascade has not got. */
export type ManiaGrade = "X" | "S" | "A" | "B" | "C" | "D";

/**
 * osu!mania's grade thresholds: SS at 100% accuracy, then S above 95%, A
 * above 90%, B above 80%, C above 70%, D below.
 */
export function maniaGrade(counts: JudgementCounts, accuracy: number): ManiaGrade {
  const total = judgementCount(counts);
  if (total > 0 && counts["200"] + counts["100"] + counts["50"] + counts.miss === 0) return "X";
  if (total === 0) return "X";
  if (accuracy > 95) return "S";
  if (accuracy > 90) return "A";
  if (accuracy > 80) return "B";
  if (accuracy > 70) return "C";
  return "D";
}

/**
 * Whether the run earns ranking-perfect: a full combo, no miss and the
 * combo never broken, over at least one judgement.
 */
export function isPerfectRun(counts: JudgementCounts, maxCombo: number, judged: number): boolean {
  return judged > 0 && counts.miss === 0 && maxCombo >= judged;
}

/** The score as the ranking screen prints it: eight digits, zero padded. */
export function rankingScoreText(score: number): string {
  const whole = Math.max(0, Math.round(score));
  return String(whole).padStart(8, "0");
}

/**
 * Accuracy as osu! prints it under the panel: floored to two decimals, so
 * 99.999% never reads as 100.00%.
 */
export function rankingAccuracyText(accuracy: number): string {
  const floored = Math.floor(Math.max(0, accuracy) * 100) / 100;
  return `${floored.toFixed(2)}%`;
}

/**
 * The health graph's points, downsampled the way stable does: the stride
 * doubles until at most 100 points remain. x and y are 0..1 across the
 * graph, y measured down from full health.
 */
export function healthGraphPoints(history: readonly HealthPoint[]): { x: number; y: number; health: number }[] {
  if (history.length < 2) return [];
  const start = history[0].time;
  const range = history[history.length - 1].time - start;
  if (!(range > 0)) return [];
  let stride = 1;
  while (history.length / stride > 100) stride *= 2;
  const out: { x: number; y: number; health: number }[] = [];
  for (let i = 0; i < history.length; i += stride) {
    const point = history[i];
    out.push({ x: (point.time - start) / range, y: 1 - point.health, health: point.health });
  }
  return out;
}
