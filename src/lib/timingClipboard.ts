import { uid, type TimingPoint } from "../types";
import { osuTimingPointLine, parseOsuTimingPointLine } from "./osuTimingLines";
import { sortedPoints } from "./timing";

/**
 * Copying timing points: they go on the system clipboard as the lines of a
 * .osu file's [TimingPoints] section, so a copy pastes into another map, a
 * text editor or an SV tool, and lines copied out of a .osu file paste back
 * in. The last copy is also kept here, for when the clipboard cannot be read.
 */

let lastCopy: TimingPoint[] = [];

/** The points as [TimingPoints] lines, earliest first. */
export function timingPointsText(points: readonly TimingPoint[]): string {
  return sortedPoints([...points]).map(osuTimingPointLine).join("\n");
}

/**
 * The timing points in pasted text: lines as osu! writes them, eight
 * numbers each. When the text has section headers, as a whole .osu file
 * does, only its [TimingPoints] section counts. Other lines are skipped, so
 * a hit object never reads as a point. Empty when there are none.
 */
export function parseTimingPointsText(text: string): TimingPoint[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const sectioned = lines.some((line) => /^\[.+\]$/.test(line));
  let section = "";
  const points: TimingPoint[] = [];
  for (const line of lines) {
    const header = line.match(/^\[(.+)\]$/);
    if (header) {
      section = header[1];
      continue;
    }
    if (sectioned && section !== "TimingPoints") continue;
    const fields = line.split(",").map((field) => field.trim());
    if (fields.length < 7 || fields.length > 8) continue;
    if (!fields.every((field) => field !== "" && Number.isFinite(Number(field)))) continue;
    if (fields[6] !== "0" && fields[6] !== "1") continue;
    const point = parseOsuTimingPointLine(fields.join(","));
    if (point) points.push(point);
  }
  return points;
}

/** Copies of the points, moved together so the earliest lands on `time`, with new ids. */
export function placeTimingPoints(points: readonly TimingPoint[], time: number): TimingPoint[] {
  if (!points.length) return [];
  const start = Math.min(...points.map((p) => p.time));
  return sortedPoints([...points]).map((p) => ({
    ...p,
    id: uid("tp"),
    time: Number((time + (p.time - start)).toFixed(6)),
  }));
}

/** Keeps the points as the last copy and puts them on the system clipboard. */
export function copyTimingPoints(points: readonly TimingPoint[]): void {
  lastCopy = sortedPoints([...points]).map((p) => ({ ...p }));
  void navigator.clipboard?.writeText(timingPointsText(points)).catch(() => {});
}

/** The last points copied here, if any. */
export function lastTimingCopy(): readonly TimingPoint[] {
  return lastCopy;
}
