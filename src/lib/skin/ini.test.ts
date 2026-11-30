import { describe, expect, it } from "vitest";
import { DEFAULT_INI_SKIN_VERSION, LATEST_SKIN_VERSION, decodeIniBytes, parseSkinIni, parseSkinVersion } from "./ini";

describe("parseSkinIni", () => {
  it("reads sections, trims keys and values and ignores comments", () => {
    const ini = parseSkinIni(
      [
        "// a skin",
        "[General]",
        "   Name:   My Skin  ",
        "Author: someone // inline comment",
        "Version: 2.5",
        "[Fonts]",
        "ScorePrefix: font/score",
        "[Colours]",
        "Combo1: 255,0,0",
      ].join("\r\n"),
    );
    expect(ini.present).toBe(true);
    expect(ini.general.get("Name")).toBe("My Skin");
    expect(ini.general.get("author")).toBe("someone");
    expect(ini.version).toBe(2.5);
    expect(ini.fonts.get("ScorePrefix")).toBe("font/score");
    expect(ini.colours.get("Combo1")).toBe("255,0,0");
  });

  it("strips a byte order mark and accepts bare CR line endings", () => {
    const bom = String.fromCharCode(0xfeff);
    const ini = parseSkinIni(`${bom}[General]\rName: Old Mac Skin\r`);
    expect(ini.general.get("Name")).toBe("Old Mac Skin");
  });

  it("holds lines written before Keys: and applies them once it arrives", () => {
    const ini = parseSkinIni("[Mania]\nColumnStart: 200\nHitPosition: 420\nKeys: 4\nColumnWidth: 50\n");
    expect(ini.mania).toHaveLength(1);
    const section = ini.mania[0];
    expect(section.keys).toBe(4);
    expect(section.values.get("ColumnStart")).toBe("200");
    expect(section.values.get("HitPosition")).toBe("420");
    expect(section.values.get("ColumnWidth")).toBe("50");
  });

  it("keeps the first section for a key count and drops a repeat whole", () => {
    const ini = parseSkinIni(
      "[Mania]\nKeys: 4\nColumnStart: 100\n[Mania]\nKeys: 4\nColumnStart: 300\nHitPosition: 300\n",
    );
    expect(ini.mania).toHaveLength(1);
    expect(ini.mania[0].values.get("ColumnStart")).toBe("100");
    expect(ini.mania[0].values.get("HitPosition")).toBeUndefined();
  });

  it("skips a malformed Keys line and waits for a valid one", () => {
    const ini = parseSkinIni("[Mania]\nKeys: four\nColumnStart: 220\nKeys: 7\n");
    expect(ini.mania.map((m) => m.keys)).toEqual([7]);
    expect(ini.mania[0].values.get("ColumnStart")).toBe("220");
  });

  it("drops a section that never names its key count", () => {
    const ini = parseSkinIni("[Mania]\nColumnStart: 220\n[Mania]\nKeys: 5\n");
    expect(ini.mania.map((m) => m.keys)).toEqual([5]);
    expect(ini.mania[0].values.get("ColumnStart")).toBeUndefined();
  });

  it("lets a repeated key overwrite the earlier one", () => {
    const ini = parseSkinIni("[Mania]\nKeys: 4\nHitPosition: 400\nHitPosition: 440\n");
    expect(ini.mania[0].values.get("HitPosition")).toBe("440");
  });

  it("matches keys without regard to case", () => {
    const ini = parseSkinIni("[mania]\nkeys: 4\nNOTEIMAGE0: x\n");
    expect(ini.mania[0].values.get("NoteImage0")).toBe("x");
  });

  it("ignores lines that are not key/value pairs", () => {
    // Real skins carry separator lines and commented-out keys like these.
    const ini = parseSkinIni("[Mania]\nKeys: 4\n=======\n`NoteImage0H: nope\nNoteImage0H: yes\n");
    expect(ini.mania[0].values.get("NoteImage0H")).toBe("yes");
  });

  it("reads a missing skin.ini as the latest version and a missing Version as 1.0", () => {
    expect(parseSkinIni(null).version).toBe(LATEST_SKIN_VERSION);
    expect(parseSkinIni(null).present).toBe(false);
    expect(parseSkinIni("[General]\nName: x\n").version).toBe(DEFAULT_INI_SKIN_VERSION);
    expect(parseSkinIni("[General]\nVersion: latest\n").version).toBe(LATEST_SKIN_VERSION);
  });
});

describe("parseSkinVersion", () => {
  it("accepts decimals and rejects anything else", () => {
    expect(parseSkinVersion("2.7", 1)).toBe(2.7);
    expect(parseSkinVersion("2", 1)).toBe(2);
    expect(parseSkinVersion("v2", 1)).toBe(1);
    expect(parseSkinVersion("-2", 1)).toBe(1);
  });
});

describe("decodeIniBytes", () => {
  it("keeps UTF-8 and falls back to Windows-1252", () => {
    expect(decodeIniBytes(new TextEncoder().encode("Name: Café"))).toBe("Name: Café");
    expect(decodeIniBytes(new Uint8Array([0x4e, 0x3a, 0x20, 0xe9]))).toBe("N: é");
  });
});
