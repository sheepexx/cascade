import { describe, expect, it } from "vitest";
import { parseSkinIni } from "./ini";
import { columnArtIndex, doubledAlpha, parseColour, resolveManiaConfig } from "./maniaConfig";

const config = (text: string | null, keys = 4) => resolveManiaConfig(parseSkinIni(text), keys);

describe("resolveManiaConfig", () => {
  it("fills osu!'s defaults for a key count the skin never mentions", () => {
    const c = config("[General]\nVersion: 2.7\n", 7);
    expect(c.declared).toBe(false);
    expect(c.columnWidth).toEqual(new Array(7).fill(30));
    expect(c.columnSpacing).toEqual(new Array(6).fill(0));
    expect(c.columnLineWidth).toEqual(new Array(8).fill(2));
    expect(c.hitPosition).toBe(402);
    expect(c.lightPosition).toBe(413);
    expect(c.columnStart).toBe(136);
    expect(c.columnRight).toBe(19);
    expect(c.barlineHeight).toBe(1.2);
    expect(c.judgementLine).toBe(true);
    expect(c.lightFramePerSecond).toBe(60);
    expect(c.widthForNoteHeightScale).toBe(30);
    expect(c.colours.column.every((col) => col.r === 0 && col.a === 255)).toBe(true);
    expect(c.colours.hold).toEqual({ r: 255, g: 191, b: 51, a: 255 });
  });

  it("reads per-column lists, ignores extras and reads junk entries as 0", () => {
    const c = config("[Mania]\nKeys: 4\nColumnWidth: 40,50,x,60,70,80\nColumnSpacing: 5\n");
    expect(c.columnWidth).toEqual([40, 50, 0, 60]);
    expect(c.columnSpacing).toEqual([5, 0, 0]);
  });

  it("clamps HitPosition to 240..480", () => {
    expect(config("[Mania]\nKeys: 4\nHitPosition: 100\n").hitPosition).toBe(240);
    expect(config("[Mania]\nKeys: 4\nHitPosition: 999\n").hitPosition).toBe(480);
    expect(config("[Mania]\nKeys: 4\nHitPosition: 435\n").hitPosition).toBe(435);
  });

  it("takes note height from WidthForNoteHeightScale, else the narrowest column", () => {
    expect(config("[Mania]\nKeys: 4\nColumnWidth: 60,40,40,60\n").widthForNoteHeightScale).toBe(40);
    expect(
      config("[Mania]\nKeys: 4\nColumnWidth: 60,40,40,60\nWidthForNoteHeightScale: 45\n").widthForNoteHeightScale,
    ).toBe(45);
  });

  it("maps NoteBodyStyle the way stable draws it", () => {
    const style = (value: string, version = "2.7") =>
      config(`[General]\nVersion: ${version}\n[Mania]\nKeys: 4\nNoteBodyStyle: ${value}\n`).noteBodyStyle[0];
    expect(style("0")).toBe("stretch");
    expect(style("1")).toBe("repeatBottom");
    expect(style("2")).toBe("repeatTop");
    expect(style("3")).toBe("repeatBottom");
    expect(style("4")).toBe("repeatTopAndBottom");
    // Unset: stretch before 2.5, tiled from the tail end from 2.5.
    expect(config("[General]\nVersion: 2.4\n[Mania]\nKeys: 4\n").noteBodyStyle[0]).toBe("stretch");
    expect(config("[General]\nVersion: 2.5\n[Mania]\nKeys: 4\n").noteBodyStyle[0]).toBe("repeatBottom");
  });

  it("lets NoteBodyStyle# override the section's style for one column", () => {
    const c = config("[General]\nVersion: 2.7\n[Mania]\nKeys: 4\nNoteBodyStyle: 0\nNoteBodyStyle2: 2\n");
    expect(c.noteBodyStyle).toEqual(["stretch", "stretch", "repeatTop", "stretch"]);
  });

  it("reads flips per column and part, only from skin version 2.5", () => {
    const c = config(
      "[General]\nVersion: 2.5\n[Mania]\nKeys: 4\nNoteFlipWhenUpsideDown: 0\nNoteFlipWhenUpsideDown1T: 1\nKeyFlipWhenUpsideDown2D: 0\n",
    );
    expect(c.noteFlip[0]).toEqual({ note: false, head: false, body: false, tail: false });
    expect(c.noteFlip[1].tail).toBe(true);
    expect(c.keyFlip[2]).toEqual({ up: true, down: false });
    const old = config("[General]\nVersion: 2.0\n[Mania]\nKeys: 4\nNoteFlipWhenUpsideDown: 0\n");
    expect(old.noteFlip[0].note).toBe(true);
    expect(old.tailFlipped).toBe(false);
    expect(c.tailFlipped).toBe(true);
  });

  it("reads colours with and without alpha and rejects malformed ones", () => {
    const c = config("[Mania]\nKeys: 4\nColour1: 0,0,0,233\nColour2: 10, 20, 30\nColour3: 1,2\nColour4: 300,0,0\n");
    expect(c.colours.column[0]).toEqual({ r: 0, g: 0, b: 0, a: 233 });
    expect(c.colours.column[1]).toEqual({ r: 10, g: 20, b: 30, a: 255 });
    expect(c.colours.column[2]).toEqual({ r: 0, g: 0, b: 0, a: 255 });
    expect(c.colours.column[3]).toEqual({ r: 0, g: 0, b: 0, a: 255 });
  });

  it("treats a non-positive LightFramePerSecond as 24", () => {
    expect(config("[Mania]\nKeys: 4\nLightFramePerSecond: 0\n").lightFramePerSecond).toBe(24);
    expect(config("[Mania]\nKeys: 4\nLightFramePerSecond: 48\n").lightFramePerSecond).toBe(48);
  });

  it("keeps image commands as written", () => {
    const c = config("[Mania]\nKeys: 4\nNoteImage0H: 4K\\note3\nStageHint: _blank\n");
    expect(c.images.get("NoteImage0H")).toBe("4K\\note3");
    expect(c.images.get("StageHint")).toBe("_blank");
  });
});

describe("parseColour", () => {
  it("drops alpha where only RGB is read", () => {
    expect(parseColour("1,2,3,4", false)).toEqual({ r: 1, g: 2, b: 3, a: 255 });
  });
});

describe("doubledAlpha", () => {
  it("applies a column colour's alpha twice, as stable did", () => {
    expect(doubledAlpha({ r: 0, g: 0, b: 0, a: 255 })).toBe(1);
    expect(doubledAlpha({ r: 0, g: 0, b: 0, a: 0 })).toBe(0);
    expect(doubledAlpha({ r: 0, g: 0, b: 0, a: 233 })).toBeCloseTo((233 / 255) ** 2);
  });
});

describe("columnArtIndex", () => {
  it("matches the wiki's default key layout table", () => {
    const layout = (keys: number) =>
      Array.from({ length: keys }, (_, c) => columnArtIndex(c, keys)).join(" ");
    expect(layout(1)).toBe("S");
    expect(layout(2)).toBe("1 1");
    expect(layout(3)).toBe("1 S 1");
    expect(layout(4)).toBe("1 2 2 1");
    expect(layout(5)).toBe("1 2 S 2 1");
    expect(layout(6)).toBe("1 2 1 1 2 1");
    expect(layout(7)).toBe("1 2 1 S 1 2 1");
    expect(layout(8)).toBe("1 2 1 2 2 1 2 1");
    expect(layout(9)).toBe("1 2 1 2 S 2 1 2 1");
  });

  it("puts the special column on an edge for SpecialStyle on even key counts above 4", () => {
    const layout = (keys: number, style: 1 | 2) =>
      Array.from({ length: keys }, (_, c) => columnArtIndex(c, keys, style)).join(" ");
    expect(layout(8, 1)).toBe("S 1 2 1 2 1 2 1");
    expect(layout(8, 2)).toBe("1 2 1 2 1 2 1 S");
    // Not for 4K, nor for odd key counts.
    expect(layout(4, 1)).toBe("1 2 2 1");
    expect(layout(7, 1)).toBe("1 2 1 S 1 2 1");
  });
});
