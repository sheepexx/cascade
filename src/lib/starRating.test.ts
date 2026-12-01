import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import type { ManiaNote } from "../types";
import { parseOsuFile } from "./osuImport";
import { computeStarRating, starColor, starRatingTimeline, starTier } from "./starRating";

// The values osu! itself expects for this map, from
// osu.Game.Rulesets.Mania.Tests/ManiaDifficultyCalculatorTest.cs in ppy/osu.
describe("computeStarRating against osu!", () => {
  const { difficulty } = parseOsuFile(
    new TextDecoder().decode(
      readFileSync(new URL("./fixtures/osu-mania-diffcalc-test.osu", import.meta.url)),
    ),
  );

  it("matches osu!'s star rating for its mania test map", () => {
    expect(computeStarRating(difficulty.notes, difficulty.keyCount)).toBeCloseTo(
      2.3493769750220914,
      10,
    );
  });

  it("matches osu!'s star rating with Double Time", () => {
    expect(computeStarRating(difficulty.notes, difficulty.keyCount, 1.5)).toBeCloseTo(
      2.797245912537965,
      10,
    );
  });

  // A bundled ranked map whose chords are not listed left to right, which
  // osu!'s result depends on. osu! rates it 10.3326 on its website.
  it("matches osu! on a ranked map whose chords are out of column order", async () => {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(
      readFileSync(new URL("../../public/maps/1887426-aoi-king-atlantis.osz", import.meta.url)),
    );
    const entry = Object.values(zip.files).find((file) =>
      file.name.endsWith("[Abyssal Overlord].osu"),
    );
    const ranked = parseOsuFile(await entry!.async("string")).difficulty;
    expect(computeStarRating(ranked.notes, ranked.keyCount)).toBeCloseTo(10.3326, 4);
  });
});

function column(col: number, times: number[]): ManiaNote[] {
  return times.map((t, i) => ({ id: `n${col}_${i}`, column: col, startTime: t }));
}

describe("computeStarRating", () => {
  it("is zero for fewer than two notes or no keys", () => {
    expect(computeStarRating([], 4)).toBe(0);
    expect(computeStarRating(column(0, [0]), 4)).toBe(0);
    expect(computeStarRating(column(0, [0, 100]), 0)).toBe(0);
  });

  it("produces a positive, finite rating for a real pattern", () => {
    const notes = column(0, [0, 250, 500, 750, 1000]);
    const sr = computeStarRating(notes, 4);
    expect(sr).toBeGreaterThan(0);
    expect(Number.isFinite(sr)).toBe(true);
  });

  it("is deterministic for identical input", () => {
    const notes = column(0, [0, 125, 250, 375]);
    expect(computeStarRating(notes, 4)).toBe(computeStarRating(notes, 4));
  });

  it("rates a denser jack stream harder than a sparse one over the same span", () => {
    const dense = column(0, [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
    const sparse = column(0, [0, 250, 500, 750, 1000]);
    expect(computeStarRating(dense, 4)).toBeGreaterThan(
      computeStarRating(sparse, 4),
    );
  });
});

describe("starRatingTimeline", () => {
  /** A quiet 4K stretch, then a dense one, then quiet again. */
  function quietDenseQuiet(): ManiaNote[] {
    const notes: ManiaNote[] = [];
    const add = (from: number, to: number, step: number) => {
      for (let t = from; t < to; t += step) {
        notes.push({ id: `n${notes.length}`, column: notes.length % 4, startTime: t });
      }
    };
    add(0, 8000, 500);
    add(8000, 16000, 60);
    add(16000, 24000, 500);
    return notes;
  }

  it("is empty below two notes", () => {
    expect(starRatingTimeline(column(0, [0]), 4)).toEqual({ stars: 0, sections: [] });
  });

  it("carries the same rating computeStarRating gives", () => {
    const notes = quietDenseQuiet();
    expect(starRatingTimeline(notes, 4).stars).toBe(computeStarRating(notes, 4));
    expect(starRatingTimeline(notes, 4, 1.5).stars).toBe(computeStarRating(notes, 4, 1.5));
  });

  it("splits the rating into shares that add up to all of it", () => {
    const { sections } = starRatingTimeline(quietDenseQuiet(), 4);
    const total = sections.reduce((sum, section) => sum + section.share, 0);
    expect(total).toBeCloseTo(1, 10);
  });

  it("lays 400 ms sections end to end across the notes", () => {
    const { sections } = starRatingTimeline(quietDenseQuiet(), 4);
    for (let i = 1; i < sections.length; i++) {
      expect(sections[i].startSec).toBeCloseTo(sections[i - 1].endSec, 10);
      expect(sections[i].endSec - sections[i].startSec).toBeCloseTo(0.4, 10);
    }
    expect(sections[0].startSec).toBeLessThanOrEqual(0.5);
    expect(sections[sections.length - 1].endSec).toBeGreaterThanOrEqual(23.5);
  });

  it("stretches sections with the clock rate, back onto song time", () => {
    const { sections } = starRatingTimeline(quietDenseQuiet(), 4, 1.5);
    expect(sections[1].endSec - sections[1].startSec).toBeCloseTo(0.6, 10);
    expect(sections[sections.length - 1].endSec).toBeGreaterThanOrEqual(23.5);
  });

  it("rates the dense stretch higher, and gives it most of the rating", () => {
    const { sections } = starRatingTimeline(quietDenseQuiet(), 4);
    const at = (sec: number) => sections.find((s) => sec >= s.startSec && sec < s.endSec)!;
    expect(at(12).stars).toBeGreaterThan(at(4).stars * 2);
    expect(at(12).stars).toBeGreaterThan(at(20).stars * 2);
    const dense = sections.filter((s) => s.startSec >= 8 && s.endSec <= 16);
    expect(dense.reduce((sum, s) => sum + s.share, 0)).toBeGreaterThan(0.8);
  });
});

describe("starColor", () => {
  it("greys out empty/unmapped ratings", () => {
    expect(starColor(0)).toBe("#aaaaaa");
  });

  it("clamps to the spectrum endpoints", () => {
    expect(starColor(0.1)).toBe("rgb(66, 144, 251)");
    expect(starColor(100)).toBe("rgb(0, 0, 0)");
  });

  it("returns an rgb() string for a mid rating", () => {
    expect(starColor(3.0)).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
  });
});

describe("starTier", () => {
  it("maps ratings to osu! difficulty tiers", () => {
    expect(starTier(1.0)).toBe("Easy");
    expect(starTier(2.0)).toBe("Normal");
    expect(starTier(3.0)).toBe("Hard");
    expect(starTier(4.5)).toBe("Insane");
    expect(starTier(5.5)).toBe("Expert");
    expect(starTier(7.0)).toBe("Expert+");
  });
});
