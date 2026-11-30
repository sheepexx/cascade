import { describe, expect, it } from "vitest";
import { parseSkinIni } from "./ini";
import { resolveManiaConfig } from "./maniaConfig";
import {
  columnAt,
  laneStageLayout,
  nearestColumn,
  noteDrawHeight,
  osuScrollPxPerMs,
  osuStageLayout,
  splitsStages,
} from "./layout";

/** The 4K section of the "Sigmaboylen Arrows" skin, which motivated these rules. */
const ARROWS = `[General]
Version: latest
[Mania]
Keys: 4
ColumnStart: 285
HitPosition: 435
ColumnWidth: 74,74,74,74
ColumnSpacing: 6,6,6
`;

const arrows = resolveManiaConfig(parseSkinIni(ARROWS), 4);

describe("osuStageLayout", () => {
  it("fits the 480-unit screen to the window's height at 16:9", () => {
    const layout = osuStageLayout(arrows, 1920, 1080, false);
    expect(layout.unit).toBeCloseTo(2.25);
    expect(layout.spriteUnit).toBeCloseTo(2.25 / 1.6);
    expect(layout.top).toBe(0);
    expect(layout.bottom).toBe(1080);
  });

  it("places columns from ColumnStart with their widths and spacing", () => {
    const layout = osuStageLayout(arrows, 1920, 1080, false);
    expect(layout.columns.map((c) => c.x)).toEqual([641.25, 821.25, 1001.25, 1181.25]);
    expect(layout.columns.every((c) => c.width === 166.5)).toBe(true);
    expect(layout.left).toBe(641.25);
    expect(layout.right).toBe(1347.75);
  });

  it("puts the judgement line at HitPosition and hangs keys from the bottom", () => {
    const layout = osuStageLayout(arrows, 1920, 1080, false);
    expect(layout.hitY).toBeCloseTo(978.75);
    expect(layout.edgeY).toBe(1080);
  });

  it("mirrors everything when upside down", () => {
    const layout = osuStageLayout(arrows, 1920, 1080, true);
    expect(layout.hitY).toBeCloseTo(1080 - 978.75);
    expect(layout.edgeY).toBe(0);
    // Columns do not move sideways.
    expect(layout.columns[0].x).toBe(641.25);
  });

  it("keeps the stage where a 16:9 screen puts it, relative to the middle, in a wider view", () => {
    // ColumnStart counts from the left of a 16:9 screen centred in the view,
    // so the extra 640 px split evenly to both sides.
    const wide = osuStageLayout(arrows, 2560, 1080, false);
    expect(wide.columns[0].x).toBeCloseTo(641.25 + 320);
    const base = osuStageLayout(arrows, 1920, 1080, false);
    expect((wide.left + wide.right) / 2 - 1280).toBeCloseTo((base.left + base.right) / 2 - 960);
  });

  it("keeps the stage in a view narrower than 16:9", () => {
    const right = resolveManiaConfig(parseSkinIni("[Mania]\nKeys: 4\nColumnStart: 700\nColumnWidth: 30,30,30,30\n"), 4);
    // 4:3: the 16:9 screen overhangs both sides by 106.7 units, which would
    // put this stage's right edge past the view's.
    const layout = osuStageLayout(right, 640, 480, false);
    expect(layout.right).toBeLessThanOrEqual(640 + 1e-9);
    expect(layout.right - layout.left).toBeCloseTo(120);
  });

  it("fits a window narrower than 4:3 by width and centres the screen vertically", () => {
    const tall = osuStageLayout(arrows, 640, 960, false);
    expect(tall.unit).toBe(1);
    expect(tall.top).toBe(240);
    expect(tall.bottom).toBe(720);
  });

  it("narrows a stage that would run past ColumnRight", () => {
    const wide = resolveManiaConfig(parseSkinIni("[Mania]\nKeys: 4\nColumnStart: 700\nColumnWidth: 100,100,100,100\n"), 4);
    const layout = osuStageLayout(wide, 1920, 1080, false);
    // 853.3 - 19 - 700 = 134.3 units of room for 400 units of columns.
    expect(layout.left).toBeCloseTo(700 * 2.25);
    expect(layout.right).toBeCloseTo((853.333 - 19) * 2.25, 1);
  });

  it("splits double-play key counts into two stages with StageSeparation between", () => {
    const tenK = resolveManiaConfig(parseSkinIni(null), 10);
    expect(splitsStages(tenK)).toBe(true);
    const layout = osuStageLayout(tenK, 640, 480, false);
    expect(layout.stages).toHaveLength(2);
    expect(layout.columns[5].x - (layout.columns[4].x + layout.columns[4].width)).toBeCloseTo(40);
    const forced = resolveManiaConfig(parseSkinIni("[Mania]\nKeys: 10\nSplitStages: 0\n"), 10);
    expect(splitsStages(forced)).toBe(false);
  });

  it("finds the column under a point and the nearest across a gap", () => {
    const layout = osuStageLayout(arrows, 1920, 1080, false);
    expect(columnAt(layout, 700)).toBe(0);
    expect(columnAt(layout, 810)).toBe(-1);
    expect(nearestColumn(layout, 810)).toBe(0);
    expect(nearestColumn(layout, 818)).toBe(1);
  });

  it("scales note heights from WidthForNoteHeightScale", () => {
    const layout = osuStageLayout(arrows, 1920, 1080, false);
    expect(noteDrawHeight(layout, { pxWidth: 150, pxHeight: 150 })).toBeCloseTo(166.5);
    expect(noteDrawHeight(layout, { pxWidth: 256, pxHeight: 82 })).toBeCloseTo((82 * 166.5) / 256);
  });
});

describe("Cascade's adjustments in osu! layout", () => {
  it("grows the columns, notes and keys about the stage's centre and leaves the screen alone", () => {
    const base = osuStageLayout(arrows, 1920, 1080, false);
    const big = osuStageLayout(arrows, 1920, 1080, false, { scale: 1.5 });
    expect(big.columnUnit).toBeCloseTo(base.columnUnit * 1.5);
    expect(big.columns[0].width).toBeCloseTo(166.5 * 1.5);
    expect((big.left + big.right) / 2).toBeCloseTo((base.left + base.right) / 2);
    expect(big.noteScaleWidth).toBeCloseTo(base.noteScaleWidth * 1.5);
    // The screen's own pieces stay put: stage bottom, hit burst, combo.
    expect(big.unit).toBe(base.unit);
    expect(big.edgeY).toBe(base.edgeY);
    expect(big.scoreY).toBe(base.scoreY);
    expect(big.comboY).toBe(base.comboY);
    // The judgement line stays; the keys keep the skin's distance below it.
    expect(big.hitY).toBe(base.hitY);
    expect(big.keyEdgeY - big.hitY).toBeCloseTo((base.keyEdgeY - base.hitY) * 1.5);
  });

  it("moves the judgement line, the keys and the lights together with the offset", () => {
    const base = osuStageLayout(arrows, 1920, 1080, false);
    const raised = osuStageLayout(arrows, 1920, 1080, false, { hitOffset: 40 });
    expect(raised.hitY).toBeCloseTo(base.hitY - 40);
    expect(raised.keyEdgeY).toBeCloseTo(base.keyEdgeY - 40);
    expect(raised.lightY).toBeCloseTo(base.lightY - 40);
    expect(raised.edgeY).toBe(base.edgeY);
    const up = osuStageLayout(arrows, 1920, 1080, true, { hitOffset: 40 });
    expect(up.hitY).toBeCloseTo(1080 - 978.75 + 40);
  });

  it("hangs the side art from the skin's own stage edges at any playfield size", () => {
    const base = osuStageLayout(arrows, 1920, 1080, false);
    expect(base.stages[0].sideLeft).toBeCloseTo(base.left);
    expect(base.stages[0].sideRight).toBeCloseTo(base.right);
    for (const scale of [0.6, 1.7]) {
      const zoomed = osuStageLayout(arrows, 1920, 1080, false, { scale });
      expect(zoomed.stages[0].sideLeft).toBeCloseTo(base.left);
      expect(zoomed.stages[0].sideRight).toBeCloseTo(base.right);
    }
  });
});

describe("osuScrollPxPerMs", () => {
  it("moves a note 643.2 of 768 units in 11485 / speed ms, as osu! does", () => {
    expect(osuScrollPxPerMs(768, 27)).toBeCloseTo((643.2 * 27) / 11485);
    // Twice the screen, twice the pixels.
    expect(osuScrollPxPerMs(1536, 27)).toBeCloseTo((2 * 643.2 * 27) / 11485);
  });
});

describe("laneStageLayout", () => {
  it("fits the skin's columns to the editor's lanes and its screen to the canvas", () => {
    const layout = laneStageLayout(arrows, { originX: 100, laneWidth: 74, hitY: 600, height: 700, upsideDown: false });
    expect(layout.columnUnit).toBe(1);
    expect(layout.unit).toBeCloseTo(700 / 480);
    expect(layout.columns.map((c) => c.x)).toEqual([100, 174, 248, 322]);
    expect(layout.hitY).toBe(600);
    // Keys hang 480 - 435 column units below the editor's line...
    expect(layout.keyEdgeY).toBe(645);
    // ...while the stage bottom hangs from the canvas's own bottom.
    expect(layout.edgeY).toBe(700);
    expect(layout.top).toBe(0);
    expect(layout.bottom).toBe(700);
  });

  it("keeps the stage bottom where it is when the lanes are resized", () => {
    const small = laneStageLayout(arrows, { originX: 100, laneWidth: 40, hitY: 600, height: 700, upsideDown: false });
    const large = laneStageLayout(arrows, { originX: 100, laneWidth: 120, hitY: 600, height: 700, upsideDown: false });
    expect(small.edgeY).toBe(large.edgeY);
    expect(small.unit).toBe(large.unit);
    expect(large.columnUnit / small.columnUnit).toBeCloseTo(3);
  });

  it("pins the side art to the skin's own stage width around the given centre", () => {
    // 4 x 74 + 3 x 6 = 314 units, 700/480 px each, centred on x = 500.
    const half = (314 * (700 / 480)) / 2;
    for (const laneWidth of [40, 120]) {
      const layout = laneStageLayout(arrows, {
        originX: 500 - 2 * laneWidth,
        laneWidth,
        hitY: 600,
        height: 700,
        upsideDown: false,
        centreX: 500,
      });
      expect(layout.stages[0].sideLeft).toBeCloseTo(500 - half);
      expect(layout.stages[0].sideRight).toBeCloseTo(500 + half);
    }
  });
});
