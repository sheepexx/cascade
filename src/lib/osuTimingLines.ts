import {
  beatLengthToSv,
  makeGreenPoint,
  makeRedPoint,
  svToBeatLength,
  type TimingPoint,
} from "../types";

/**
 * A timing point as a line of a .osu file's [TimingPoints] section:
 * time,beatLength,meter,sampleSet,sampleIndex,volume,uninherited,effects.
 */
export function osuTimingPointLine(p: TimingPoint): string {
  const beatLength = p.uninherited ? 60000 / p.bpm : svToBeatLength(p.sv);
  const effects = (p.kiai ? 1 : 0) | (p.omitFirstBarline ? 8 : 0);
  return [
    String(Number(p.time.toFixed(6))),
    beatLength,
    Math.max(1, Math.round(p.meter || 4)),
    p.sampleSet,
    p.sampleIndex,
    Math.round(p.volume),
    p.uninherited ? 1 : 0,
    effects,
  ].join(",");
}

/**
 * The timing point a [TimingPoints] line describes, as osu! reads it: fields
 * left off the end take their defaults (older files have only two), and a
 * negative beat length is inherited. Null when the line is not one.
 */
export function parseOsuTimingPointLine(line: string): TimingPoint | null {
  const p = line.split(",");
  if (p.length < 2) return null;
  const time = Number(p[0]);
  const beatLength = Number(p[1]);
  if (!Number.isFinite(time) || !Number.isFinite(beatLength)) return null;
  const uninherited = p[6] === undefined ? 1 : Number(p[6]);
  const meter = p[2] !== undefined ? Math.round(Number(p[2])) || 4 : 4;
  const sampleSet = p[3] !== undefined ? Math.round(Number(p[3])) || 0 : 1;
  const sampleIndex = p[4] !== undefined ? Math.round(Number(p[4])) || 0 : 0;
  const volume = p[5] !== undefined ? Math.round(Number(p[5])) : 100;
  const effects = p[7] !== undefined ? Math.round(Number(p[7])) || 0 : 0;
  const kiai = (effects & 1) !== 0;
  const omitFirstBarline = (effects & 8) !== 0;
  const extra = { meter, sampleSet, sampleIndex, volume, kiai, omitFirstBarline };
  if (uninherited === 1 && beatLength > 0) {
    return makeRedPoint(time, 60000 / beatLength, extra);
  }
  if (uninherited === 0 || beatLength < 0) {
    return makeGreenPoint(time, beatLengthToSv(beatLength), extra);
  }
  return null;
}
