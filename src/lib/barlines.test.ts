import { describe, expect, it } from "vitest";
import type { TimingPoint } from "../types";
import { barlineTimes } from "./barlines";

const red = (time: number, bpm: number, meter = 4, omitFirstBarline = false): TimingPoint => ({
  id: `t${time}`,
  time,
  uninherited: true,
  bpm,
  sv: 1,
  meter,
  sampleSet: 0,
  sampleIndex: 0,
  volume: 100,
  kiai: false,
  omitFirstBarline,
});

describe("barlineTimes", () => {
  it("puts a line at every measure until a measure past the last note", () => {
    // 120 BPM in 4/4: a measure every 2 s.
    const lines = barlineTimes([red(0, 120)], [{ id: "n", column: 0, startTime: 7000 }]);
    expect(lines).toEqual([0, 2000, 4000, 6000, 8000]);
  });

  it("restarts at each red line and honours a skipped first bar line", () => {
    const lines = barlineTimes(
      [red(0, 120), red(3000, 60, 3, true)],
      [{ id: "n", column: 0, startTime: 9000, endTime: 10000 }],
    );
    // The 60 BPM section's measures are 3 s; its first line is omitted.
    expect(lines).toEqual([0, 2000, 6000, 9000, 12000]);
  });

  it("is empty without a usable red line or notes", () => {
    expect(barlineTimes([], [{ id: "n", column: 0, startTime: 0 }])).toEqual([]);
    expect(barlineTimes([red(0, 120)], [])).toEqual([]);
  });
});
