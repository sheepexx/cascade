import { describe, expect, it } from "vitest";
import type { ManiaNote } from "../../types";
import { emptyJudgementCounts } from "../playtestJudgements";
import { applyJudgementToHealth, healthRules, legacyHpMultiplier } from "./health";
import { healthGraphPoints, isPerfectRun, maniaGrade, rankingAccuracyText, rankingScoreText } from "./results";
import { anchoredBox, rankingLayout } from "./ranking";

const counts = (patch: Partial<ReturnType<typeof emptyJudgementCounts>>) => ({ ...emptyJudgementCounts(), ...patch });

describe("maniaGrade", () => {
  it("follows osu!mania's thresholds", () => {
    expect(maniaGrade(counts({ max: 10, "300": 5 }), 100)).toBe("X");
    expect(maniaGrade(counts({ max: 10, "200": 1 }), 96)).toBe("S");
    expect(maniaGrade(counts({ max: 10, "100": 1 }), 95)).toBe("A");
    expect(maniaGrade(counts({ max: 10, miss: 1 }), 90.5)).toBe("A");
    expect(maniaGrade(counts({ max: 10, miss: 1 }), 85)).toBe("B");
    expect(maniaGrade(counts({ max: 10, miss: 3 }), 75)).toBe("C");
    expect(maniaGrade(counts({ max: 1, miss: 9 }), 10)).toBe("D");
  });
});

describe("isPerfectRun", () => {
  it("needs no miss and an unbroken combo", () => {
    expect(isPerfectRun(counts({ max: 5 }), 5, 5)).toBe(true);
    expect(isPerfectRun(counts({ max: 4, miss: 1 }), 4, 5)).toBe(false);
    // A hold let go early breaks the combo without a miss.
    expect(isPerfectRun(counts({ max: 5 }), 3, 5)).toBe(false);
    expect(isPerfectRun(counts({}), 0, 0)).toBe(false);
  });
});

describe("ranking text", () => {
  it("pads the score to eight digits and floors accuracy", () => {
    expect(rankingScoreText(987654)).toBe("00987654");
    expect(rankingScoreText(1_000_000)).toBe("01000000");
    expect(rankingAccuracyText(99.999)).toBe("99.99%");
    expect(rankingAccuracyText(100)).toBe("100.00%");
  });
});

describe("health", () => {
  const notes: ManiaNote[] = Array.from({ length: 200 }, (_, i) => ({ id: `n${i}`, column: i % 4, startTime: i * 250 }));

  it("tunes gains so a perfect play recovers health", () => {
    const multiplier = legacyHpMultiplier(notes, 8);
    expect(multiplier).toBeGreaterThanOrEqual(1);
    expect(Number.isFinite(multiplier)).toBe(true);
  });

  it("drops for misses, more for a plain note than a hold end, and stays in 0..1", () => {
    const rules = healthRules(notes, 8);
    const afterRice = applyJudgementToHealth(1, "miss", "rice", rules);
    const afterTail = applyJudgementToHealth(1, "miss", "ln-tail", rules);
    expect(afterRice).toBeCloseTo(1 - 9 * 0.0075);
    expect(afterTail).toBeCloseTo(1 - 9 * 0.00375);
    expect(applyJudgementToHealth(1, "max", "rice", rules)).toBe(1);
    expect(applyJudgementToHealth(0.001, "miss", "rice", rules)).toBe(0);
    expect(applyJudgementToHealth(0.5, "100", "rice", rules)).toBe(0.5);
  });

  it("downsamples the graph to at most 100 points across its time", () => {
    const history = Array.from({ length: 1000 }, (_, i) => ({ time: i * 10, health: (i % 10) / 10 }));
    const points = healthGraphPoints(history);
    expect(points.length).toBeLessThanOrEqual(100);
    expect(points[0].x).toBe(0);
    expect(points.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)).toBe(true);
    expect(healthGraphPoints([{ time: 0, health: 1 }])).toEqual([]);
  });
});

describe("rankingLayout", () => {
  it("places the panel, graph, grade and perfect where stable does (wiki, 1024x768)", () => {
    const layout = rankingLayout(2.7);
    expect(layout.panel.y).toBeCloseTo(102.4);
    expect([layout.graph.x, layout.graph.y]).toEqual([256, 608]);
    expect(layout.perfect.x).toBeCloseTo(416);
    expect(layout.perfect.y).toBeCloseTo(688);
    expect(layout.grade.x).toBeCloseTo(192);
    expect(layout.grade.y).toBeCloseTo(320);
    expect([layout.maxCombo.sprite.x, layout.maxCombo.sprite.y]).toEqual([8, 480]);
    expect(layout.accuracy.sprite.x).toBeCloseTo(291.2);
    expect(layout.retry.y).toBeCloseTo(576);
  });

  it("uses the older positions for version 1.0 skins", () => {
    const old = rankingLayout(1);
    expect(old.panel.y).toBeCloseTo(46 * 1.6);
    expect(old.graph.y).toBeCloseTo(576);
    expect(old.perfect.x).toBeCloseTo(320);
  });

  it("puts each count's image and text where Ranking.cs does", () => {
    const rows = rankingLayout(2.7).judgements;
    expect(rows.map((r) => r.image)).toEqual([
      "mania-hit300",
      "mania-hit200",
      "mania-hit50",
      "mania-hit300g",
      "mania-hit100",
      "mania-hit0",
    ]);
    expect([rows[0].sprite.x, rows[0].sprite.y]).toEqual([64, 256]);
    expect([rows[5].sprite.x, rows[5].sprite.y]).toEqual([384, 448]);
    expect(rows[0].text.x).toBeCloseTo(64 + 64);
    expect(rows[0].text.y).toBeCloseTo(256 - 25.6);
  });

  it("anchors sprites from the right edge and the bottom", () => {
    const layout = rankingLayout(2.7);
    // A 200x100 grade at a 1366x768 window, centred 192 from the right.
    expect(anchoredBox(layout.grade, 200, 100, 1, 1366, 768)).toEqual({ x: 1366 - 192 - 100, y: 320 - 50 });
    expect(anchoredBox(layout.back, 100, 50, 1, 1366, 768)).toEqual({ x: 0, y: 718 });
  });
});
