import { describe, expect, it } from "vitest";
import {
  graphMatrix,
  monotonePath,
  sampleAt,
  starSamples,
  starsAt,
  type Matrix,
} from "./difficultyGraph";
import type { StarTimeline } from "./starRating";

function timeline(stars: number[]): StarTimeline {
  return {
    stars: 0,
    sections: stars.map((value, i) => ({
      startSec: i * 0.4,
      endSec: (i + 1) * 0.4,
      stars: value,
      share: 1 / stars.length,
    })),
  };
}

const apply = ([a, b, c, d, e, f]: Matrix, x: number, y: number) => [a * x + c * y + e, b * x + d * y + f];

describe("starSamples", () => {
  it("keeps one sample per section when they are wide enough", () => {
    const samples = starSamples(timeline([1, 2, 3, 4]), 1.6, 160);
    expect(samples.map((s) => s.stars)).toEqual([1, 2, 3, 4]);
    [20, 60, 100, 140].forEach((along, i) => expect(samples[i].along).toBeCloseTo(along, 10));
  });

  it("merges narrow sections, keeping the peak and adding the shares", () => {
    const samples = starSamples(timeline([1, 5, 2, 3, 1, 1]), 2.4, 12, 3);
    expect(samples).toHaveLength(3);
    expect(samples[0]).toMatchObject({ startSec: 0, stars: 5 });
    expect(samples[0].endSec).toBeCloseTo(0.8, 10);
    expect(samples[0].share).toBeCloseTo(2 / 6, 10);
    expect(samples.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1, 10);
  });

  it("stops where the audio ends", () => {
    const samples = starSamples(timeline([1, 2, 3, 4]), 0.8, 100);
    expect(samples.map((s) => s.stars)).toEqual([1, 2]);
  });

  it("is empty without sections, time or room", () => {
    expect(starSamples(timeline([]), 10, 100)).toEqual([]);
    expect(starSamples(timeline([1]), 0, 100)).toEqual([]);
    expect(starSamples(timeline([1]), 10, 0)).toEqual([]);
  });
});

describe("starsAt and sampleAt", () => {
  const samples = starSamples(timeline([2, 4, 1]), 1.2, 120);

  it("interpolates between sample middles and holds the ends", () => {
    expect(starsAt(samples, 20)).toBe(2);
    expect(starsAt(samples, 40)).toBeCloseTo(3, 10);
    expect(starsAt(samples, 0)).toBe(2);
    expect(starsAt(samples, 120)).toBe(1);
  });

  it("finds the sample under a time, or the nearest", () => {
    expect(sampleAt(samples, 0.5)).toBe(1);
    expect(sampleAt(samples, 5)).toBe(2);
    expect(sampleAt([], 1)).toBe(-1);
  });
});

describe("monotonePath", () => {
  it("never leaves the range between neighbouring points", () => {
    const d = monotonePath([
      [0, 0],
      [10, 10],
      [20, 10],
      [30, 0],
      [40, 30],
    ]);
    const numbers = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    const ys = numbers.filter((_, i) => i % 2 === 1);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(30);
    // The flat stretch between two equal points stays flat.
    expect(d).toContain("C13.33,10 16.67,10 20,10");
  });

  it("handles one point or none", () => {
    expect(monotonePath([])).toBe("");
    expect(monotonePath([[5, 6]])).toBe("M5,6");
  });
});

describe("graphMatrix", () => {
  it("grows up from the bottom edge", () => {
    expect(apply(graphMatrix("bottom", false, 300, 30), 50, 10)).toEqual([50, 20]);
  });

  it("hangs down from the top edge", () => {
    expect(apply(graphMatrix("top", false, 300, 30), 50, 10)).toEqual([50, 10]);
  });

  it("grows inward from the side edges, later times higher", () => {
    expect(apply(graphMatrix("left", false, 300, 56), 50, 10)).toEqual([14, 250]);
    expect(apply(graphMatrix("right", false, 300, 56), 50, 10)).toEqual([42, 250]);
  });

  it("runs time downward on the side edges when the playfield scrolls up", () => {
    expect(apply(graphMatrix("left", true, 300, 56), 50, 10)).toEqual([14, 50]);
    expect(apply(graphMatrix("right", true, 300, 56), 50, 10)).toEqual([42, 50]);
  });
});
