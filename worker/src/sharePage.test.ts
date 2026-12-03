import { describe, expect, it } from "vitest";
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  sharedMapDescription,
  sharedMapStats,
  type SharedMapSummary,
} from "./sharePage";

const map = (over: Partial<SharedMapSummary> = {}): SharedMapSummary => ({
  title: "Ghost",
  artist: "Camellia",
  creator: "Mapper",
  key_counts: [4],
  star_rating: "3.2",
  length_ms: 135_000,
  bpm: 180,
  ...over,
});

const length = (text: string) => [...text].length;

describe("sharedMapStats", () => {
  it("lists key counts, stars, BPM and length", () => {
    expect(sharedMapStats(map({ key_counts: [4, 7] }))).toEqual(["4K/7K", "★ 3.20", "180 BPM", "2:15"]);
  });

  it("leaves out what is missing or zero", () => {
    expect(sharedMapStats(map({ key_counts: [], star_rating: null, bpm: 0, length_ms: null }))).toEqual([]);
  });
});

describe("sharedMapDescription", () => {
  it("names the song, mapper and stats, then what the page offers", () => {
    expect(sharedMapDescription(map())).toBe(
      "Camellia - Ghost, an osu!mania map by Mapper (4K, ★ 3.20, 180 BPM, 2:15). " +
        "Watch it autoplay, playtest it or download the .osz free with Cascade.",
    );
  });

  it("stays between the limits for every length of title", () => {
    for (let n = 1; n <= 75; n++) {
      const text = sharedMapDescription(map({ title: "t".repeat(n) }));
      expect(length(text), text).toBeGreaterThanOrEqual(DESCRIPTION_MIN);
      expect(length(text), text).toBeLessThanOrEqual(DESCRIPTION_MAX);
    }
  });

  it("is long enough for search engines even with a short title and no stats", () => {
    const text = sharedMapDescription(
      map({ title: "A", artist: "", creator: "", key_counts: null, star_rating: null, bpm: null, length_ms: null }),
    );
    expect(length(text)).toBeGreaterThanOrEqual(DESCRIPTION_MIN);
    expect(length(text)).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it("drops the stats before the song's name when a long title would not fit", () => {
    const text = sharedMapDescription(
      map({ title: "Ultra Long Song Title (Extended Festival Mix)", creator: "SomeoneWithALongName" }),
    );
    expect(text).toBe(
      "Camellia - Ultra Long Song Title (Extended Festival Mix), an osu!mania map by SomeoneWithALongName. " +
        "Play it or download the .osz with Cascade.",
    );
    expect(length(text)).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it("keeps the whole title when nothing fits, rather than cutting it", () => {
    const title = "x".repeat(200);
    const text = sharedMapDescription(map({ title }));
    expect(text).toBe(`Camellia - ${title}, an osu!mania map by Mapper. Play it or download the .osz with Cascade.`);
  });
});
