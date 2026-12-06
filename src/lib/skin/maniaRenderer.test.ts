import { afterEach, describe, expect, it, vi } from "vitest";
import { parseSkinIni } from "./ini";
import { resolveManiaAssets } from "./maniaAssets";
import { laneStageLayout, osuStageLayout } from "./layout";
import { ManiaSkinRenderer } from "./maniaRenderer";
import { SkinTextureStore, type ClearRowsProbe } from "./textures";
import { fakeDecoder, filesOf, pngOfSize, recordingContext, type DrawCall } from "./testing";

/**
 * Geometry checks against the "Sigmaboylen Arrows" skin, whose art sizes are
 * reproduced here: in osu! its receptor outlines sit exactly around the notes
 * on the judgement line, and its stage bottom is a lane cover over the top of
 * the screen. Both only come out right with osu!'s rules for keys (stretched
 * across the column, native height, hanging from the stage bottom) and the
 * stage bottom (1.6x size, bottom-centred on the stage).
 */
const ARROWS_INI = `[General]
Version: latest
[Mania]
Keys: 4
ColumnStart: 285
HitPosition: 435
ColumnLineWidth: 0,0,0,0,0
JudgementLine: 0
ColumnWidth: 74,74,74,74
ColumnSpacing: 6,6,6
Colour1: 0,0,0,255
KeyImage0: 4k/Receptor_Left
KeyImage0D: 4k/Receptor_Left
NoteImage0: 4k/SingleNote_Left
NoteImage0H: 4k/LongNote_Left
NoteImage0L: 4k/LongNote_Body
NoteImage0T: 4k/LongNote_Tail
`;

const ARROWS_FILES = {
  "skin.ini": ARROWS_INI,
  "4k/receptor_left.png": pngOfSize(150, 190),
  "4k/singlenote_left.png": pngOfSize(150, 150),
  "4k/longnote_left.png": pngOfSize(150, 150),
  "4k/longnote_body.png": pngOfSize(128, 40000),
  "4k/longnote_tail.png": pngOfSize(256, 82),
  "mania-stage-bottom.png": pngOfSize(777, 576),
  "mania-stage-hint.png": pngOfSize(1, 1),
  "mania-stage-light.png": pngOfSize(1, 1),
  "lightingn.png": pngOfSize(1, 1),
};

async function setup(
  files: Record<string, Uint8Array | string> = ARROWS_FILES,
  iniText = ARROWS_INI,
  keys = 4,
  probeClearRows?: ClearRowsProbe,
) {
  const skinFiles = filesOf(files);
  const ini = parseSkinIni(iniText);
  const assets = resolveManiaAssets(ini, skinFiles, keys);
  const textures = new SkinTextureStore(skinFiles, fakeDecoder(), probeClearRows);
  const renderer = new ManiaSkinRenderer(assets, textures);
  await renderer.ready;
  return { renderer, textures, assets };
}

/** A probe that reports these clear top rows by file name, and none elsewhere. */
function clearRowsOf(rows: Record<string, number>): ClearRowsProbe {
  return (texture) => {
    const name = texture.ref.path.split("/").pop() ?? "";
    return rows[name] ?? 0;
  };
}

const at = (calls: DrawCall[], i = 0) => calls[i];

describe("keys", () => {
  it("stretch across the column, keep their own height and hang from the stage bottom", async () => {
    const { renderer } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawKeys(rec.ctx, layout, 0);
    const key = at(rec.images());
    expect(key.x).toBeCloseTo(641.25);
    expect(key.w).toBeCloseTo(166.5);
    expect(key.h).toBeCloseTo(190 * layout.spriteUnit);
    expect(key.y + key.h).toBeCloseTo(1080);
    expect(key.flipped).toBe(false);
  });

  it("line their outline up with a note sitting on the judgement line", async () => {
    // The receptor's visible outline is rows 2..115 of 190; the note's is
    // rows 2..148 of 150. In osu! both land on the same span of screen.
    const { renderer } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const keyRec = recordingContext();
    renderer.drawKeys(keyRec.ctx, layout, 0);
    const noteRec = recordingContext();
    renderer.drawNote(noteRec.ctx, layout, 0, layout.hitY, 0);
    const key = at(keyRec.images());
    const note = at(noteRec.images());
    const keyTop = key.y + (2 / 190) * key.h;
    const keyBottom = key.y + (115 / 190) * key.h;
    const noteTop = note.y + (2 / 150) * note.h;
    const noteBottom = note.y + (148 / 150) * note.h;
    expect(Math.abs(keyTop - noteTop)).toBeLessThan(3);
    expect(Math.abs(keyBottom - noteBottom)).toBeLessThan(3);
  });

  it("turn over with an upside-down stage and hang from its top", async () => {
    const { renderer } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, true);
    const rec = recordingContext();
    renderer.drawKeys(rec.ctx, layout, 0);
    const key = at(rec.images());
    expect(key.y).toBeCloseTo(0);
    expect(key.flipped).toBe(true);
  });
});

describe("notes", () => {
  it("sit with their bottom on their time, as wide as the column", async () => {
    const { renderer } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawNote(rec.ctx, layout, 0, 500, 0);
    const note = at(rec.images());
    expect(note.y + note.h).toBeCloseTo(500);
    expect(note.w).toBeCloseTo(166.5);
    expect(note.h).toBeCloseTo(166.5);
  });

  it("hang below their time and turn over when upside down", async () => {
    const { renderer } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, true);
    const rec = recordingContext();
    renderer.drawNote(rec.ctx, layout, 0, 500, 0);
    const note = at(rec.images());
    expect(note.y).toBeCloseTo(500);
    expect(note.flipped).toBe(true);
  });

  it("report nothing drawn for a column without art", async () => {
    const { renderer } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    expect(renderer.drawNote(rec.ctx, layout, 2, 500, 0)).toBe(false);
    expect(rec.images()).toHaveLength(0);
  });
});

describe("hold notes", () => {
  it("draw body, then tail past the end, then head, with the tail turned over", async () => {
    const { renderer, textures, assets } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawHold(rec.ctx, layout, { column: 0, headY: 900, tailY: 300, holding: false, dimmed: false }, 0);
    const images = rec.images();
    const tailSource = textures.get(assets.columns[0].tail[0])!.strips[0].source;
    const headSource = textures.get(assets.columns[0].head[0])!.strips[0].source;
    const tail = images.find((c) => c.source === tailSource)!;
    const head = images.find((c) => c.source === headSource)!;
    // Head last, so nothing covers it.
    expect(images[images.length - 1]).toBe(head);
    expect(head.y + head.h).toBeCloseTo(900);
    // The tail is the hold's far cap: above the end, upside down.
    const tailH = (82 * 166.5) / 256;
    expect(tail.y + tail.h).toBeCloseTo(300);
    expect(tail.h).toBeCloseTo(tailH);
    expect(tail.flipped).toBe(true);
    // The body runs from the head's middle for the hold's length, so it ends
    // half a head past the release, not half a tail.
    const body = images.filter((c) => c !== head && c !== tail);
    const top = Math.min(...body.map((c) => c.y));
    const bottom = Math.max(...body.map((c) => c.y + c.h));
    expect(top).toBeCloseTo(300 - 166.5 / 2);
    expect(bottom).toBeCloseTo(900 - 166.5 / 2);
  });

  it("end the body half a head past the release whatever the tail's size", async () => {
    // King Fish: the rounded tip is the top of a 40000-pixel body and the tail
    // is a transparent 1x1, which scales to a whole column's square. stable
    // still ends the body half a head past the release (ppy/osu#35502).
    const files = { ...ARROWS_FILES, "4k/longnote_tail.png": pngOfSize(1, 1) };
    const { renderer, textures, assets } = await setup(files);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawHold(rec.ctx, layout, { column: 0, headY: 900, tailY: 300, holding: false, dimmed: false }, 0);
    const body = textures.get(assets.columns[0].body[0])!;
    const sources = new Set<unknown>(body.strips.map((s) => s.source));
    const piece = rec.images().find((c) => sources.has(c.source))!;
    expect(piece.sy).toBe(0);
    expect(piece.y).toBeCloseTo(300 - 166.5 / 2);
  });

  it("end the body half a head below the release when upside down", async () => {
    const ini = ARROWS_INI + "NoteBodyStyle: 0\n";
    const files = { ...ARROWS_FILES, "skin.ini": ini, "4k/longnote_body.png": pngOfSize(128, 64) };
    const { renderer } = await setup(files, ini);
    const layout = osuStageLayout(renderer.config, 1920, 1080, true);
    const rec = recordingContext();
    renderer.drawHold(rec.ctx, layout, { column: 0, headY: 180, tailY: 800, holding: false, dimmed: false }, 0);
    const body = rec.images().filter((c) => c.sh === 64);
    expect(body).toHaveLength(1);
    expect(body[0].y).toBeCloseTo(180 + 166.5 / 2);
    expect(body[0].y + body[0].h).toBeCloseTo(800 + 166.5 / 2);
  });

  it("start a tall body's texture at its tail end and never scale it to the hold", async () => {
    // A 40000-pixel body is one tile that never repeats; the hold shows its
    // first rows at the tail end, at the texture's own aspect.
    const { renderer, textures, assets } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawHold(rec.ctx, layout, { column: 0, headY: 900, tailY: 300, holding: false, dimmed: false }, 0);
    const body = textures.get(assets.columns[0].body[0])!;
    expect(body.strips.length).toBeGreaterThan(1);
    const sources = new Set<unknown>(body.strips.map((s) => s.source));
    const pieces = rec.images().filter((c) => sources.has(c.source));
    expect(pieces).toHaveLength(1);
    const piece = pieces[0];
    expect(piece.sy).toBe(0);
    // Rows per screen pixel is the texture's own scale at the column width.
    expect(piece.sh / piece.h).toBeCloseTo(128 / 166.5);
  });

  it("tile a short body from the tail end, cutting the last tile at the head", async () => {
    const files = { ...ARROWS_FILES, "4k/longnote_body.png": pngOfSize(128, 64) };
    const { renderer } = await setup(files);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawHold(rec.ctx, layout, { column: 0, headY: 900, tailY: 300, holding: false, dimmed: false }, 0);
    const tileH = (64 * 166.5) / 128;
    const tiles = rec.images().filter((c) => c.sw === 128 && c.w === 166.5 && Math.abs(c.h - tileH) < 1e-6 || (c.sw === 128 && c.sy === 0 && c.h < tileH));
    expect(tiles.length).toBeGreaterThan(5);
    const first = tiles.reduce((a, b) => (a.y < b.y ? a : b));
    expect(first.sy).toBe(0);
    expect(first.h).toBeCloseTo(tileH);
  });

  it("tile from the head end with NoteBodyStyle 2", async () => {
    const ini = ARROWS_INI + "NoteBodyStyle: 2\n";
    const files = { ...ARROWS_FILES, "skin.ini": ini, "4k/longnote_body.png": pngOfSize(128, 64) };
    const { renderer } = await setup(files, ini);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawHold(rec.ctx, layout, { column: 0, headY: 900, tailY: 300, holding: false, dimmed: false }, 0);
    const bodyCalls = rec.images().filter((c) => c.sw === 128 && c.sh <= 64 && c.w === 166.5);
    const lowest = bodyCalls.reduce((a, b) => (a.y + a.h > b.y + b.h ? a : b));
    // The texture's last row meets the head end.
    expect(lowest.sy + lowest.sh).toBeCloseTo(64);
    expect(lowest.y + lowest.h).toBeCloseTo(900 - 166.5 / 2);
  });

  it("stretch one copy over the hold with NoteBodyStyle 0", async () => {
    const ini = ARROWS_INI + "NoteBodyStyle: 0\n";
    const files = { ...ARROWS_FILES, "skin.ini": ini, "4k/longnote_body.png": pngOfSize(128, 64) };
    const { renderer } = await setup(files, ini);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawHold(rec.ctx, layout, { column: 0, headY: 900, tailY: 300, holding: false, dimmed: false }, 0);
    const body = rec.images().filter((c) => c.sh === 64);
    expect(body).toHaveLength(1);
    // Exactly the hold's length, shifted half a head along.
    expect(body[0].h).toBeCloseTo(600);
    expect(body[0].y).toBeCloseTo(300 - 166.5 / 2);
  });

  it("show the tail upright when the stage is upside down", async () => {
    const { renderer, textures, assets } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, true);
    const rec = recordingContext();
    renderer.drawHold(rec.ctx, layout, { column: 0, headY: 180, tailY: 800, holding: false, dimmed: false }, 0);
    const tailSource = textures.get(assets.columns[0].tail[0])!.strips[0].source;
    const tail = rec.images().find((c) => c.source === tailSource)!;
    expect(tail.flipped).toBe(false);
    expect(tail.y).toBeCloseTo(800);
  });
});

/** A document whose canvases record the copies drawn into them. */
function stubCanvasDocument() {
  const canvases: { width: number; height: number; copies: number[] }[] = [];
  vi.stubGlobal("document", {
    createElement: () => {
      const canvas = {
        width: 0,
        height: 0,
        copies: [] as number[],
        getContext: () => ({
          drawImage: (_source: unknown, _x: number, y: number) => canvas.copies.push(y),
        }),
      };
      canvases.push(canvas);
      return canvas;
    },
  });
  return canvases;
}

describe("hold bodies drawn without a pattern", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stack short art into one taller copy, made once per texture", async () => {
    const canvases = stubCanvasDocument();
    const files = { ...ARROWS_FILES, "4k/longnote_body.png": pngOfSize(128, 64) };
    const { textures, assets } = await setup(files);
    const body = textures.get(assets.columns[0].body[0])!;
    const stack = textures.stacked(body, 512)!;
    expect(stack.repeats).toBe(8);
    expect(canvases).toHaveLength(1);
    expect(canvases[0]).toMatchObject({ width: 128, height: 512, copies: [0, 64, 128, 192, 256, 320, 384, 448] });
    expect(textures.stacked(body, 512)).toBe(stack);
    expect(canvases).toHaveLength(1);
  });

  it("leave tall art and art in strips as they are", async () => {
    stubCanvasDocument();
    const files = { ...ARROWS_FILES, "4k/longnote_tail.png": pngOfSize(128, 600) };
    const { textures, assets } = await setup(files);
    const tall = textures.get(assets.columns[0].tail[0])!;
    expect(textures.stacked(tall, 512)).toEqual({ source: tall.strips[0].source, repeats: 1 });
    const strips = textures.get(assets.columns[0].body[0])!;
    expect(strips.strips.length).toBeGreaterThan(1);
    expect(textures.stacked(strips, 512)).toBeNull();
  });

  it("draw a long body in a few stacked pieces that meet without a gap", async () => {
    const canvases = stubCanvasDocument();
    const files = { ...ARROWS_FILES, "4k/longnote_body.png": pngOfSize(128, 64) };
    const { renderer } = await setup(files);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawHold(rec.ctx, layout, { column: 0, headY: 1000, tailY: 0, holding: false, dimmed: false }, 0);
    const pieces = rec.images().filter((c) => c.source === canvases[0]).sort((a, b) => a.y - b.y);
    // 1000 px of body from a 512-row stack of 83.25 px tiles: two pieces.
    expect(pieces).toHaveLength(2);
    expect(pieces[0].sy).toBe(0);
    expect(pieces[0].y).toBeCloseTo(-166.5 / 2);
    expect(pieces[0].y + pieces[0].h).toBeCloseTo(pieces[1].y);
    expect(pieces[1].y + pieces[1].h).toBeCloseTo(1000 - 166.5 / 2);
    for (const piece of pieces) expect(piece.sh / piece.h).toBeCloseTo(512 / (8 * 83.25));
  });

  it("show each repeat upright when the stage is upside down and the body does not flip", async () => {
    const ini = ARROWS_INI + "NoteFlipWhenUpsideDown0L: 0\n";
    const files = { ...ARROWS_FILES, "skin.ini": ini, "4k/longnote_body.png": pngOfSize(128, 64) };
    const { renderer } = await setup(files, ini);
    const layout = osuStageLayout(renderer.config, 1920, 1080, true);
    const rec = recordingContext();
    renderer.drawHold(rec.ctx, layout, { column: 0, headY: 180, tailY: 800, holding: false, dimmed: false }, 0);
    const tileH = (64 * 166.5) / 128;
    const tiles = rec.images().filter((c) => c.sw === 128 && c.w === 166.5).sort((a, b) => a.y - b.y);
    expect(tiles.every((c) => !c.flipped)).toBe(true);
    // The tile cut at the head end keeps its bottom rows: upright, a tile's
    // first row is the one furthest from the tail end.
    const cut = tiles[0];
    expect(cut.y).toBeCloseTo(180 + 166.5 / 2);
    expect(cut.h).toBeLessThan(tileH);
    expect(cut.sy + cut.sh).toBeCloseTo(64);
    expect(cut.sy).toBeCloseTo(64 * (1 - cut.h / tileH));
    const whole = tiles[tiles.length - 1];
    expect(whole.sy).toBe(0);
    expect(whole.y + whole.h).toBeCloseTo(800 + 166.5 / 2);
  });
});

describe("hold reach past the end", () => {
  it("covers the body's half head when the tail is shorter", async () => {
    const { renderer } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    expect(renderer.holdReach(layout, 0)).toBeCloseTo(166.5 / 2);
  });

  it("covers a visible tail taller than half a head", async () => {
    const files = { ...ARROWS_FILES, "4k/longnote_tail.png": pngOfSize(256, 400) };
    const { renderer } = await setup(files);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    expect(renderer.holdReach(layout, 0)).toBeCloseTo((400 * 166.5) / 256);
  });

  it("ignores a blank tail, however big it is drawn", async () => {
    // A transparent 1x1 tail is drawn a column wide and a column tall; as a
    // hitbox it would be an invisible square past the end (issue #13).
    const files = { ...ARROWS_FILES, "4k/longnote_tail.png": pngOfSize(1, 1) };
    const { renderer } = await setup(files, ARROWS_INI, 4, clearRowsOf({ "longnote_tail.png": 1 }));
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    expect(renderer.holdReach(layout, 0)).toBeCloseTo(166.5 / 2);
  });

  it("takes a Percy body's empty top off the half head", async () => {
    // 40 clear rows of a 128-wide body at a 166.5-wide column.
    const files = { ...ARROWS_FILES, "4k/longnote_tail.png": pngOfSize(1, 1) };
    const probe = clearRowsOf({ "longnote_tail.png": 1, "longnote_body.png": 40 });
    const { renderer } = await setup(files, ARROWS_INI, 4, probe);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    expect(renderer.holdReach(layout, 0)).toBeCloseTo(166.5 / 2 - (40 * 166.5) / 128);
  });

  it("reaches nowhere when the body's empty top covers the half head", async () => {
    // Kaan - Green: 95 clear rows of a 138-wide body, a blank tail.
    const files = { ...ARROWS_FILES, "4k/longnote_tail.png": pngOfSize(1, 1) };
    const probe = clearRowsOf({ "longnote_tail.png": 1, "longnote_body.png": 95 });
    const { renderer } = await setup(files, ARROWS_INI, 4, probe);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    expect(renderer.holdReach(layout, 0)).toBe(0);
  });

  it("keeps the half head when the body is tiled from the head end", async () => {
    const ini = ARROWS_INI + "NoteBodyStyle: 2\n";
    const files = { ...ARROWS_FILES, "skin.ini": ini, "4k/longnote_tail.png": pngOfSize(1, 1) };
    const probe = clearRowsOf({ "longnote_tail.png": 1, "longnote_body.png": 95 });
    const { renderer } = await setup(files, ini, 4, probe);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    expect(renderer.holdReach(layout, 0)).toBeCloseTo(166.5 / 2);
  });

  it("counts a tail it cannot read as visible", async () => {
    const files = { ...ARROWS_FILES, "4k/longnote_tail.png": pngOfSize(1, 1) };
    const { renderer } = await setup(files);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    expect(renderer.holdReach(layout, 0)).toBeCloseTo(166.5);
  });
});

describe("stage", () => {
  it("hangs the stage bottom from the stage's bottom at 1.6x, so a lane cover lands at the top", async () => {
    const { renderer } = await setup();
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawStageForeground(rec.ctx, layout, 0);
    const bottom = at(rec.images());
    expect(bottom.w).toBeCloseTo(777 * 2.25);
    expect(bottom.h).toBeCloseTo(576 * 2.25);
    expect(bottom.y + bottom.h).toBeCloseTo(1080);
    expect(bottom.x + bottom.w / 2).toBeCloseTo((641.25 + 1347.75) / 2);
    // The image's opaque band (rows 0..130) covers the top of the screen.
    const bandBottom = bottom.y + (130 / 576) * bottom.h;
    expect(bandBottom).toBeGreaterThan(0);
    expect(bandBottom).toBeLessThan(layout.hitY / 4);
  });

  it("paints ColourN with its alpha applied twice and leaves zero-width lines out", async () => {
    const ini = ARROWS_INI.replace("Colour1: 0,0,0,255", "Colour1: 0,0,0,233");
    const { renderer } = await setup({ ...ARROWS_FILES, "skin.ini": ini }, ini);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawStageBackground(rec.ctx, layout);
    const fills = rec.fills();
    expect(fills[0].style).toBe(`rgba(0, 0, 0, ${(233 / 255) ** 2})`);
    expect(fills[0].h).toBe(1080);
    // Four column boxes, no lines, no judgement line (JudgementLine: 0).
    expect(fills).toHaveLength(4);
  });

  it("centres the stage hint on the judgement line across the whole stage", async () => {
    const files = { ...ARROWS_FILES, "mania-stage-hint.png": pngOfSize(210, 25) };
    const { renderer } = await setup(files);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawStageBackground(rec.ctx, layout);
    const hint = rec.images().find((c) => c.sw === 210)!;
    expect(hint.x).toBeCloseTo(layout.left);
    expect(hint.w).toBeCloseTo(layout.right - layout.left);
    expect(hint.y + hint.h / 2).toBeCloseTo(layout.hitY);
  });

  it("draws the judgement line unless the skin turns it off", async () => {
    const ini = ARROWS_INI.replace("JudgementLine: 0", "JudgementLine: 1");
    const { renderer } = await setup({ ...ARROWS_FILES, "skin.ini": ini }, ini);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const rec = recordingContext();
    renderer.drawStageBackground(rec.ctx, layout);
    const line = rec.fills().find((f) => f.w === layout.right - layout.left);
    expect(line?.y).toBeCloseTo(layout.hitY);
  });

  it("lights a pressed column and lets the light fade after release", async () => {
    const files = { ...ARROWS_FILES, "mania-stage-light.png": pngOfSize(50, 300) };
    const { renderer } = await setup(files);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    const draw = (now: number) => {
      const rec = recordingContext();
      renderer.drawStageLights(rec.ctx, layout, now);
      return rec.images();
    };
    expect(draw(0)).toHaveLength(0);
    renderer.updatePressed(100, (c) => c === 1);
    const lit = draw(100);
    expect(lit).toHaveLength(1);
    expect(lit[0].x).toBeCloseTo(layout.columns[1].x);
    expect(lit[0].y + lit[0].h).toBeCloseTo(layout.lightY);
    renderer.updatePressed(200, () => false);
    expect(draw(300)[0].alpha).toBeCloseTo(0.6);
    expect(draw(460)).toHaveLength(0);
  });

  it("plays LightingN additively on the line after a hit", async () => {
    const files = { ...ARROWS_FILES, "lightingn.png": pngOfSize(100, 100) };
    const { renderer } = await setup(files);
    const layout = osuStageLayout(renderer.config, 1920, 1080, false);
    renderer.triggerHit(2, 1000);
    const rec = recordingContext();
    renderer.drawLighting(rec.ctx, layout, 1080);
    const light = at(rec.images());
    expect(light.composite).toBe("lighter");
    expect(light.y + light.h / 2).toBeCloseTo(layout.hitY);
    expect(light.x + light.w / 2).toBeCloseTo(layout.columns[2].x + layout.columns[2].width / 2);
    // Scaled by ColumnWidth / 30 from skin version 2.5.
    expect(light.w).toBeCloseTo(100 * layout.spriteUnit * (74 / 30));
    const later = recordingContext();
    renderer.drawLighting(later.ctx, layout, 1300);
    expect(later.images()).toHaveLength(0);
  });
});

describe("textures", () => {
  it("treat a fully transparent or 1x1 image as real art", async () => {
    const { renderer } = await setup();
    // mania-stage-light is 1x1: the skin has one, so the editor's glow stays off.
    expect(renderer.hasStageLight()).toBe(true);
  });
});

describe("Cascade's adjustments", () => {
  it("keep the receptors around the notes at any playfield size and judgement line", async () => {
    const { renderer } = await setup();
    for (const adjust of [{ scale: 1.5 }, { scale: 0.7, hitOffset: 60 }]) {
      const layout = osuStageLayout(renderer.config, 1920, 1080, false, adjust);
      const keyRec = recordingContext();
      renderer.drawKeys(keyRec.ctx, layout, 0);
      const noteRec = recordingContext();
      renderer.drawNote(noteRec.ctx, layout, 0, layout.hitY, 0);
      const key = keyRec.images()[0];
      const note = noteRec.images()[0];
      // Same proportions as at 100% (osu! widens key art to the column, so
      // the ratio is the skin's layout, not 190/150): nothing stretches further.
      expect(key.h / key.w).toBeCloseTo((190 * (2.25 / 1.6)) / 166.5);
      expect(note.h / note.w).toBeCloseTo(1);
      expect(Math.abs(key.y + (2 / 190) * key.h - (note.y + (2 / 150) * note.h))).toBeLessThan(3);
    }
  });

  it("leave the stage bottom (the lane cover) where osu! puts it", async () => {
    const { renderer } = await setup();
    const draw = (scale: number) => {
      const rec = recordingContext();
      renderer.drawStageForeground(rec.ctx, osuStageLayout(renderer.config, 1920, 1080, false, { scale, hitOffset: 50 }), 0);
      return rec.images()[0];
    };
    const base = draw(1);
    const big = draw(1.8);
    expect(big.y).toBeCloseTo(base.y);
    expect(big.h).toBeCloseTo(base.h);
    expect(big.w).toBeCloseTo(base.w);
  });

  it("keep the stage's side art its own size and place, whatever the lanes' size", async () => {
    const { renderer } = await setup({
      ...ARROWS_FILES,
      "mania-stage-left.png": pngOfSize(300, 768),
      "mania-stage-right.png": pngOfSize(200, 768),
    });
    const sides = (laneWidth: number, sides = true) => {
      const layout = laneStageLayout(renderer.config, {
        originX: 1000 - 2 * laneWidth,
        laneWidth,
        hitY: 600,
        height: 768,
        upsideDown: false,
        centreX: 1000,
      });
      const rec = recordingContext();
      renderer.drawStageBackground(rec.ctx, layout, { sides });
      return rec.images().filter((c) => c.sh === 768);
    };
    // The skin's stage is 314 units, 1.6 px each on a 768 px screen.
    const half = (314 * 1.6) / 2;
    for (const laneWidth of [40, 74, 150]) {
      const [left, right] = sides(laneWidth);
      // 768 px of editor is osu!'s own screen: art at its native size.
      expect(left.w).toBeCloseTo(300);
      expect(left.h).toBeCloseTo(768);
      expect(left.x + left.w).toBeCloseTo(1000 - half);
      expect(right.w).toBeCloseTo(200);
      expect(right.x).toBeCloseTo(1000 + half);
    }
    expect(sides(74, false)).toHaveLength(0);
  });
});
