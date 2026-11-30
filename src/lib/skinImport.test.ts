import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { importOsk, keymodeSkin } from "./skinImport";
import { fakeDecoder, oskBytes, pngOfSize } from "./skin/testing";
import { resolveRankingAssets } from "./skin/ranking";

/**
 * Fixtures are shaped after the skins people actually have installed rather
 * than after the skin.ini spec: most declare a single keymode, many declare
 * none at all, and they lean on osu!'s shared mania-note1/2/S art for
 * everything else.
 */

const PNG = pngOfSize(64, 32);

/** The shared art osu! falls back to when a keymode names no images. */
const SHARED_ART: Record<string, Uint8Array> = {
  "mania-note1.png": PNG,
  "mania-note2.png": PNG,
  "mania-noteS.png": PNG,
  "mania-note1H.png": PNG,
  "mania-note2H.png": PNG,
  "mania-noteSH.png": PNG,
  "mania-note1L.png": PNG,
  "mania-note2L.png": PNG,
  "mania-noteSL.png": PNG,
  "mania-note1T.png": PNG,
  "mania-note2T.png": PNG,
  "mania-noteST.png": PNG,
  "mania-key1.png": PNG,
  "mania-key2.png": PNG,
  "mania-keyS.png": PNG,
};

const options = { highResolution: true, decoder: fakeDecoder() };
const load = async (files: Record<string, string | Uint8Array>, name = "skin.osk") =>
  importOsk(await oskBytes(files), name, options);

let revoked: string[] = [];
beforeAll(() => {
  let next = 0;
  URL.createObjectURL = () => `blob:skin/${next++}`;
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
});

describe("importOsk", () => {
  it("gives every keymode the shared art, not just the declared one", async () => {
    const skin = await load({ "skin.ini": "[General]\nName: Four Only\n\n[Mania]\nKeys: 4\n", ...SHARED_ART });
    // The declared keymode is the only one osu! writes down, but 7K and 10K
    // render from the same images, so the editor has to offer them too.
    expect(skin.keymodes[4]).toBeTruthy();
    expect(skin.keymodes[7]).toBeTruthy();
    expect(skin.keymodes[10]).toBeTruthy();
    expect(skin.keymodes[7]!.assets.columns).toHaveLength(7);
    expect(skin.keymodes[7]!.assets.columns[0].note[0]?.path).toBe("mania-note1.png");
    expect(skin.keymodes[7]!.assets.columns[3].note[0]?.path).toBe("mania-notes.png");
    expect(skin.keymodes[4]!.declared).toBe(true);
    expect(skin.keymodes[7]!.declared).toBe(false);
  });

  it("reads a skin that ships mania art but never mentions [Mania]", async () => {
    const skin = await load({ "skin.ini": "[General]\nName: No Block\n", ...SHARED_ART });
    expect(skin.name).toBe("No Block");
    expect(skin.version).toBe(1);
    expect(skin.keymodes[4]!.assets.columns[0].note).toHaveLength(1);
  });

  it("reads a skin with no skin.ini at all as the latest version", async () => {
    const skin = await load(SHARED_ART, "bare.osk");
    expect(skin.name).toBe("bare");
    expect(skin.version).toBe(2.7);
    expect(skin.ini.present).toBe(false);
  });

  it("keeps a declared keymode that only sets column colours", async () => {
    const skin = await load({ "skin.ini": "[Mania]\nKeys: 5\nColour1: 255,0,0\n" });
    expect(Object.keys(skin.keymodes)).toEqual(["5"]);
    expect(skin.keymodes[5]!.assets.config.colours.column[0]).toEqual({ r: 255, g: 0, b: 0, a: 255 });
    expect(skin.keymodes[5]!.assets.columns[0].note).toEqual([]);
  });

  it("follows skin.ini paths with folders, backslashes and any case", async () => {
    const skin = await load({
      "skin.ini": "[Mania]\nKeys: 4\nNoteImage0: 4k\\SingleNote_Left\nKeyImage0: 4K/Receptor_Left\nNoteImage0L: 4K\\LN set 1\\keyL.png\n",
      "4K/SingleNote_Left.png": PNG,
      "4K/Receptor_Left.png": PNG,
      "4K/LN set 1/keyL.png": PNG,
    });
    const column = skin.keymodes[4]!.assets.columns[0];
    expect(column.note[0]?.path).toBe("4k/singlenote_left.png");
    expect(column.key?.path).toBe("4k/receptor_left.png");
    expect(column.body[0]?.path).toBe("4k/ln set 1/keyl.png");
  });

  it("falls back to the default name when a skin.ini path is missing", async () => {
    // Stable shows the skin's own mania-key1 rather than nothing.
    const skin = await load({
      "skin.ini": "[Mania]\nKeys: 4\nKeyImage0: HD\\HDKey\nStageHint: Notes4k\\hint\n",
      "mania-key1.png": PNG,
      "mania-stage-hint.png": PNG,
    });
    expect(skin.keymodes[4]!.assets.columns[0].key?.path).toBe("mania-key1.png");
    expect(skin.keymodes[4]!.assets.stage.hint?.path).toBe("mania-stage-hint.png");
  });

  it("chains a hold's head to the note and its tail to the head", async () => {
    const skin = await load({
      "skin.ini": "[Mania]\nKeys: 4\nNoteImage0: a\nNoteImage1H: b\n",
      "a.png": PNG,
      "b.png": PNG,
    });
    const [first, second] = skin.keymodes[4]!.assets.columns;
    expect(first.head[0]?.path).toBe("a.png");
    expect(first.tail[0]?.path).toBe("a.png");
    expect(second.tail[0]?.path).toBe("b.png");
  });

  it("uses the up key when there is no pressed art", async () => {
    const skin = await load({ "skin.ini": "[Mania]\nKeys: 4\n", "mania-key1.png": PNG });
    expect(skin.keymodes[4]!.assets.columns[0].keyDown?.path).toBe("mania-key1.png");
  });

  it("reads an archive that keeps the skin in a folder, and nothing outside it", async () => {
    const skin = await load({
      "My Skin/skin.ini": "[General]\nName: Nested\n[Mania]\nKeys: 4\n",
      "My Skin/mania-note1@2x.png": PNG,
      "mania-note2.png": PNG,
    });
    expect(skin.name).toBe("Nested");
    expect(skin.keymodes[4]!.assets.columns[0].note[0]).toEqual({ path: "mania-note1@2x.png", density: 2 });
    // Outside the skin's folder, as osu! would never see it.
    expect(skin.keymodes[4]!.assets.columns[1].note).toEqual([]);
  });

  it("keeps only the first [Mania] section for a key count", async () => {
    const skin = await load({
      "skin.ini": "[Mania]\nKeys: 4\nColour1: 255,0,0\n[Mania]\nKeys: 4\nColour1: 0,255,0\n",
    });
    expect(skin.keymodes[4]!.assets.config.colours.column[0].r).toBe(255);
  });

  it("collects hitsounds by name", async () => {
    const skin = await load({ "skin.ini": "", "normal-hitnormal.wav": "abc", "sub/soft-hitclap2.ogg": "x" });
    expect(Object.keys(skin.hitsounds).sort()).toEqual(["normal-hitnormal", "soft-hitclap2"]);
  });

  it("gives the ranking screen the root mania-hit images, never skin.ini's Hit paths", async () => {
    const skin = await load({
      "skin.ini": "[General]\nVersion: 2.7\n[Mania]\nKeys: 4\nHit300: judgements/great\n",
      "judgements/great.png": PNG,
      "mania-hit300.png": PNG,
      "mania-hit300g-0.png": PNG,
    });
    expect(skin.keymodes[4]!.assets.judgements["300"][0]?.path).toBe("judgements/great.png");
    const ranking = resolveRankingAssets(skin.ini, skin.files, skin.version);
    expect(ranking.judgements["300"]?.path).toBe("mania-hit300.png");
    expect(ranking.judgements.max?.path).toBe("mania-hit300g-0.png");
  });

  it("builds a key count the import skipped on demand", async () => {
    const skin = await load({ "skin.ini": "[Mania]\nKeys: 4\n" });
    expect(skin.keymodes[9]).toBeUndefined();
    expect(keymodeSkin(skin, 9).assets.columns).toHaveLength(9);
  });

  it("releases decoded images and object URLs on dispose, once", async () => {
    const skin = await load({ "skin.ini": "[Mania]\nKeys: 4\n", ...SHARED_ART });
    const ref = skin.keymodes[4]!.assets.columns[0].note[0];
    await skin.textures.load(ref);
    const url = await skin.files.url(ref);
    expect(skin.textures.size).toBe(1);
    revoked = [];
    skin.dispose();
    skin.dispose();
    expect(skin.textures.size).toBe(0);
    expect(revoked).toEqual([url]);
    expect(skin.textures.get(ref)).toBeNull();
  });

  it("rejects something that is not a zip", async () => {
    await expect(importOsk(new Uint8Array([1, 2, 3]) as unknown as Blob, "x.osk")).rejects.toThrow();
  });
});

describe("bundled preset skins", () => {
  const preset = (name: string) =>
    importOsk(readFileSync(join(process.cwd(), "skin", name)) as unknown as Blob, name, options);

  it("reads Kaan - Green's 4K layout and custom paths", async () => {
    const skin = await preset("Kaan - Green.osk");
    const four = skin.keymodes[4]!;
    expect(four.declared).toBe(true);
    expect(four.assets.config.columnStart).toBe(286);
    expect(four.assets.config.hitPosition).toBe(420);
    expect(four.assets.config.noteBodyStyle[0]).toBe("repeatBottom");
    // StageHint and lighting are switched off with _blank, which is no file.
    expect(four.assets.config.images.get("StageHint")).toBe("_blank");
    for (const column of four.assets.columns) {
      expect(column.note.length).toBeGreaterThan(0);
      expect(column.key).not.toBeNull();
    }
  });

  it("reads every key count of R Skin v3.0 (Bars)", async () => {
    const skin = await preset("R Skin v3.0 (Bars).osk");
    for (const keys of [1, 2, 3, 4, 5, 6, 7]) {
      const mode = skin.keymodes[keys];
      expect(mode?.declared).toBe(true);
      expect(mode!.assets.config.widthForNoteHeightScale).toBe(40);
      expect(mode!.assets.columns.every((c) => c.note.length > 0)).toBe(true);
    }
  });
});
