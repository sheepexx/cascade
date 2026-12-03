import { describe, expect, it } from "vitest";
import {
  DEFAULT_SHARE_PLAYER,
  SHARE_MAX_SCROLL_SPEED,
  SHARE_MIN_SCROLL_SPEED,
  TAP_KEY_DOWN_MS,
  clockText,
  firstEventFrom,
  keyDownTimes,
  noteDensity,
  normalizeSharePlayer,
} from "./sharedMapPlayer";
import type { AutoplayEvent } from "./autoplay";

describe("share player settings", () => {
  it("keeps the scroll speed between 10 and 40", () => {
    expect(normalizeSharePlayer({ scrollSpeed: 3 }).scrollSpeed).toBe(SHARE_MIN_SCROLL_SPEED);
    expect(normalizeSharePlayer({ scrollSpeed: 99 }).scrollSpeed).toBe(SHARE_MAX_SCROLL_SPEED);
    expect(normalizeSharePlayer({ scrollSpeed: 27.4 }).scrollSpeed).toBe(27);
  });

  it("falls back for unknown skins and broken values", () => {
    expect(normalizeSharePlayer({ skin: "evil.osk", volume: 7 })).toEqual({
      ...DEFAULT_SHARE_PLAYER,
      volume: 1,
    });
    expect(normalizeSharePlayer(null)).toEqual(DEFAULT_SHARE_PLAYER);
    expect(normalizeSharePlayer({ skin: "none", volume: -1 }).volume).toBe(0);
  });
});

describe("keyDownTimes", () => {
  it("holds a long note's key for the hold and a tap's briefly", () => {
    const times = keyDownTimes([
      { id: "tap", column: 0, startTime: 0 },
      { id: "hold", column: 1, startTime: 0, endTime: 500 },
      { id: "far", column: 0, startTime: 1000 },
    ]);
    expect(times.get("tap")).toBe(TAP_KEY_DOWN_MS);
    expect(times.get("hold")).toBe(500);
    expect(times.get("far")).toBe(TAP_KEY_DOWN_MS);
  });

  it("lets go between the notes of a fast jack", () => {
    const times = keyDownTimes([
      { id: "a", column: 2, startTime: 40 },
      { id: "b", column: 2, startTime: 0 },
    ]);
    expect(times.get("b")).toBe(20);
  });
});

describe("firstEventFrom", () => {
  const events: AutoplayEvent[] = [100, 200, 200, 300].map((atMs, i) => ({
    atMs,
    column: 0,
    action: "press",
    noteId: `n${i}`,
  }));

  it("finds where a run started part way through picks up", () => {
    expect(firstEventFrom(events, 0)).toBe(0);
    expect(firstEventFrom(events, 200)).toBe(1);
    expect(firstEventFrom(events, 250)).toBe(3);
    expect(firstEventFrom(events, 400)).toBe(4);
  });
});

describe("noteDensity", () => {
  it("scales each stretch against the busiest", () => {
    const notes = [0, 10, 20, 600].map((startTime, i) => ({ id: `n${i}`, column: 0, startTime }));
    expect(noteDensity(notes, 1000, 4)).toEqual([1, 0, 1 / 3, 0]);
    expect(noteDensity([], 1000, 2)).toEqual([0, 0]);
    expect(noteDensity(notes, 0, 2)).toEqual([0, 0]);
  });
});

describe("clockText", () => {
  it("reads as minutes and seconds", () => {
    expect(clockText(0)).toBe("0:00");
    expect(clockText(65_900)).toBe("1:05");
    expect(clockText(-5)).toBe("0:00");
  });
});
