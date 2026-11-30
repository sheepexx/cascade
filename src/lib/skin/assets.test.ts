import { describe, expect, it } from "vitest";
import { findSkinRoot, normalizeSkinPath, textureCandidates } from "./assets";
import { filesOf, pngOfSize } from "./testing";

const IMG = pngOfSize(4, 4);

describe("normalizeSkinPath", () => {
  it("lower-cases, forward-slashes and strips quotes and doubled separators", () => {
    expect(normalizeSkinPath('"4K\\\\LN set 1\\keyL.png"')).toBe("4k/ln set 1/keyl.png");
    expect(normalizeSkinPath("./Combo//combo")).toBe("combo/combo");
  });
});

describe("findSkinRoot", () => {
  it("is the folder with the shallowest skin.ini", () => {
    expect(findSkinRoot(["MySkin/skin.ini", "MySkin/mania/skin.ini", "MySkin/a.png"])).toBe("myskin");
    expect(findSkinRoot(["skin.ini", "mania/skin.ini"])).toBe("");
  });

  it("is a lone top-level folder when there is no skin.ini", () => {
    expect(findSkinRoot(["Skin/a.png", "Skin/b/c.png"])).toBe("skin");
    expect(findSkinRoot(["a.png", "Skin/b.png"])).toBe("");
  });
});

describe("textureCandidates", () => {
  it("prefers @2x in high resolution and ignores it in low resolution", () => {
    expect(textureCandidates("mania-note1", true).map((c) => c.path)).toEqual([
      "mania-note1@2x.png",
      "mania-note1@2x.jpg",
      "mania-note1@2x.jpeg",
      "mania-note1.png",
      "mania-note1.jpg",
      "mania-note1.jpeg",
    ]);
    expect(textureCandidates("mania-note1", false).every((c) => c.density === 1)).toBe(true);
  });

  it("keeps an explicit extension and strips a written-in @2x", () => {
    expect(textureCandidates("4K\\keyL.png", true).map((c) => c.path)).toEqual([
      "4k/keyl@2x.png",
      "4k/keyl.png",
    ]);
    expect(textureCandidates("judgements/perfect@2x", true)[0].path).toBe("judgements/perfect@2x.png");
  });
});

describe("SkinFiles", () => {
  const files = filesOf({
    "mania-note1.png": IMG,
    "mania-note1@2x.png": IMG,
    "hd-only@2x.png": IMG,
    "4k/receptor_left.png": IMG,
    "mania-hit300-0.png": IMG,
    "mania-hit300-1.png": IMG,
    "mania-hit300.png": IMG,
    "lightingn-0.png": IMG,
    "mania-hit0-0.png": IMG,
  });

  it("resolves the @2x file at half density when it exists", () => {
    expect(files.texture("mania-note1")).toEqual({ path: "mania-note1@2x.png", density: 2 });
    expect(files.texture("hd-only")).toEqual({ path: "hd-only@2x.png", density: 2 });
  });

  it("ignores @2x art in low resolution", () => {
    const low = filesOf({ "mania-note1.png": IMG, "mania-note1@2x.png": IMG, "hd-only@2x.png": IMG }, false);
    expect(low.texture("mania-note1")).toEqual({ path: "mania-note1.png", density: 1 });
    expect(low.texture("hd-only")).toBeNull();
  });

  it("finds paths with folders regardless of case and separators", () => {
    expect(files.texture("4K\\Receptor_Left")?.path).toBe("4k/receptor_left.png");
  });

  it("never finds `_blank` or empty names", () => {
    expect(files.texture("_blank")).toBeNull();
    expect(files.texture("")).toBeNull();
    expect(files.animation(undefined)).toEqual([]);
  });

  it("prefers animation frames in gameplay and the still image on the ranking screen", () => {
    expect(files.animation("mania-hit300").map((r) => r.path)).toEqual(["mania-hit300-0.png", "mania-hit300-1.png"]);
    expect(files.staticFirst("mania-hit300")?.path).toBe("mania-hit300.png");
    // Without a still image the ranking screen takes frame 0.
    expect(files.staticFirst("mania-hit0")?.path).toBe("mania-hit0-0.png");
    expect(files.animation("lightingN").map((r) => r.path)).toEqual(["lightingn-0.png"]);
  });
});
