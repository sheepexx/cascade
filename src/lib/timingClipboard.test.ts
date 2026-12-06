import { describe, expect, it } from "vitest";
import { makeGreenPoint, makeRedPoint } from "../types";
import {
  parseTimingPointsText,
  placeTimingPoints,
  timingPointsText,
} from "./timingClipboard";

describe("timing point clipboard", () => {
  const red = makeRedPoint(1000, 180, { meter: 4, volume: 70 });
  const green = makeGreenPoint(1500.5, 0.75, { kiai: true, volume: 40 });

  it("writes points as osu! [TimingPoints] lines, earliest first", () => {
    const [first, second] = timingPointsText([green, red])
      .split("\n")
      .map((line) => line.split(","));
    expect(first).toHaveLength(8);
    expect([first[0], first[2], first[5], first[6], first[7]]).toEqual(["1000", "4", "70", "1", "0"]);
    expect(Number(first[1])).toBeCloseTo(60000 / 180);
    expect([second[0], second[1], second[6], second[7]]).toEqual(["1500.5", String(-100 / 0.75), "0", "1"]);
  });

  it("reads back what it writes", () => {
    const back = parseTimingPointsText(timingPointsText([red, green]));
    expect(back).toHaveLength(2);
    expect(back[0]).toMatchObject({ time: 1000, uninherited: true, meter: 4, volume: 70 });
    expect(back[0].bpm).toBeCloseTo(180);
    expect(back[1]).toMatchObject({ time: 1500.5, uninherited: false, kiai: true, volume: 40 });
    expect(back[1].sv).toBeCloseTo(0.75);
  });

  it("takes only the [TimingPoints] section of a whole .osu file", () => {
    const osu = [
      "osu file format v14",
      "[General]",
      "AudioLeadIn: 0",
      "[TimingPoints]",
      "200,500,4,2,0,60,1,0",
      "700,-50,4,2,0,60,0,0",
      "",
      "[HitObjects]",
      "64,192,800,1,0,0:0:0:0:",
      "192,192,900,128,0,1200:0:0:0:0:",
    ].join("\n");
    const points = parseTimingPointsText(osu);
    expect(points.map((p) => [p.time, p.uninherited])).toEqual([
      [200, true],
      [700, false],
    ]);
    expect(points[1].sv).toBeCloseTo(2);
  });

  it("skips text that is not timing lines", () => {
    expect(parseTimingPointsText("hello world")).toEqual([]);
    expect(parseTimingPointsText("64,192,800,1,0,0:0:0:0:")).toEqual([]);
    expect(parseTimingPointsText("1,2,3,4,5,6,7,8")).toEqual([]);
    expect(parseTimingPointsText("  300,-100,4,1,0,100,0,0  \r\nnot a line")).toHaveLength(1);
  });

  it("places copies with the earliest on the given time and new ids", () => {
    const placed = placeTimingPoints([green, red], 5000);
    expect(placed.map((p) => p.time)).toEqual([5000, 5500.5]);
    expect(placed[0].uninherited).toBe(true);
    expect(placed.map((p) => p.id)).not.toContain(red.id);
    expect(placed.map((p) => p.id)).not.toContain(green.id);
    expect(placeTimingPoints([], 0)).toEqual([]);
  });
});
