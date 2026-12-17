import { describe, expect, it } from "vitest";
import { commentReferences } from "./commentReferences";

describe("commentReferences", () => {
  it("finds multiple clocks anywhere in prose, retaining exact text offsets", () => {
    const body = "先看00:06:000，然后 00:07.125。\n最后再看。";
    const refs = commentReferences(body);
    expect(refs.map(ref => ref.timestamp)).toEqual([
      { time: 6000, notes: [] }, { time: 7125, notes: [] },
    ]);
    expect(refs.map(ref => body.slice(ref.start, ref.end))).toEqual(["00:06:000", "00:07.125"]);
  });

  it("keeps a clock and its named notes together, including spaced lists", () => {
    const [ref] = commentReferences("这里 00:06:000 (6000|0, 6250|2) - 检查尾音");
    expect(ref.label).toBe("00:06:000 (6000|0, 6250|2)");
    expect(ref.timestamp).toEqual({ time: 6000, notes: [{ time: 6000, column: 0 }, { time: 6250, column: 2 }] });
  });

  it.each(["(6375|3,6125|1)", "6375|3,6125|1", "6125|1"])("accepts a standalone note set: %s", body => {
    const refs = commentReferences(body);
    expect(refs).toHaveLength(1);
    expect(refs[0].timestamp.time).toBe(6125);
    expect(refs[0].timestamp.notes.at(-1)).toEqual({ time: 6125, column: 1 });
  });

  it.each([
    "osu://edit/00:06:000%20(6000|0,6250|2)",
    "osu://edit/00:06:000%20%286000%7C0%2C6250%7C2%29",
    "osu://edit/00:06:000 (6000|0,6250|2)",
  ])("decodes editor links: %s", body => {
    const [ref] = commentReferences(body);
    expect(ref.end).toBe(body.length);
    expect(ref.label).toBe("00:06:000 (6000|0,6250|2)");
    expect(ref.timestamp.notes).toHaveLength(2);
  });

  it("leaves other rulesets' combo numbers attached to their clock", () => {
    expect(commentReferences("00:12:034 (5,6)")[0].timestamp).toEqual({ time: 12034, notes: [] });
  });

  it.each([
    "osu://edit/00:06:000，然后看这里。",
    "osu://edit/00:06:000%20(6000|0)。保留这句话。",
  ])("preserves prose immediately following an editor link: %s", body => {
    const [ref] = commentReferences(body);
    expect(body.slice(ref.end)).toMatch(/^[，。]/);
    expect(ref.label).not.toMatch(/[，。]/);
  });

  it.each([
    "00:60:000", "x00:06:000", "1000|0|2", "6000|x",
    "https://example.test/00:06:000", "file:///map/6000|0",
    "osu://edit/00:06:000%zz", "99999999999999999|0",
  ])("ignores malformed references and unrelated URLs: %s", body => {
    expect(commentReferences(body)).toEqual([]);
  });
});
