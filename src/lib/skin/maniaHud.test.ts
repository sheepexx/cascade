import { describe, expect, it } from "vitest";
import { EMPTY_JUDGEMENT_COUNTS, type PlaytestState } from "../playtestJudgements";
import { parseSkinIni } from "./ini";
import { osuStageLayout } from "./layout";
import { maniaTextureRefs, resolveManiaAssets } from "./maniaAssets";
import { ManiaSkinHud } from "./maniaHud";
import { SkinTextureStore } from "./textures";
import { fakeDecoder, filesOf, pngOfSize, recordingContext } from "./testing";

const INI = "[General]\nVersion: latest\n[Mania]\nKeys: 4\n";

const FILES = {
  "skin.ini": INI,
  "mania-hit300g.png": pngOfSize(200, 60),
  "mania-hit300.png": pngOfSize(120, 40),
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`score-${i}.png`, pngOfSize(30, 50)])),
};

const IDLE: PlaytestState = {
  active: true,
  startTime: 0,
  score: 0,
  combo: 0,
  maxCombo: 0,
  accuracy: 1,
  unstableRate: 0,
  judgements: EMPTY_JUDGEMENT_COUNTS,
  hitResults: [],
  judgedCount: 0,
};

async function setup() {
  const files = filesOf(FILES);
  const assets = resolveManiaAssets(parseSkinIni(INI), files, 4);
  const textures = new SkinTextureStore(files, fakeDecoder());
  await textures.loadAll(maniaTextureRefs(assets));
  const hud = new ManiaSkinHud(assets, textures);
  const layout = osuStageLayout(assets.config, 1920, 1080, false);
  hud.update(0, { state: IDLE, holding: false });
  return { hud, layout };
}

describe("the HUD editor's preview", () => {
  it("draws nothing for an idle run outside the editor, as osu! does", async () => {
    const { hud, layout } = await setup();
    const rec = recordingContext();
    expect(hud.drawCombo(rec.ctx, layout, 0, false)).toBe(false);
    expect(hud.drawJudgement(rec.ctx, layout, 0)).toBe(false);
    expect(rec.images()).toHaveLength(0);
  });

  it("draws a sample combo and a 300g where the handles are", async () => {
    const { hud, layout } = await setup();
    hud.preview = true;
    const combo = recordingContext();
    expect(hud.drawCombo(combo.ctx, layout, 0, false)).toBe(true);
    // "100": three glyphs filling the box the handle covers.
    const glyphs = combo.images();
    expect(glyphs).toHaveLength(3);
    const box = hud.comboBox(layout)!;
    expect(glyphs[0].x).toBeCloseTo(box.x);
    expect(glyphs[2].x + glyphs[2].w).toBeCloseTo(box.x + box.width);

    const burst = recordingContext();
    expect(hud.drawJudgement(burst.ctx, layout, 0)).toBe(true);
    const [drawn] = burst.images();
    const target = hud.judgementBox(layout)!;
    expect(drawn.x).toBeCloseTo(target.x);
    expect(drawn.y).toBeCloseTo(target.y);
    expect(drawn.w).toBeCloseTo(target.width);
    expect(drawn.h).toBeCloseTo(target.height);
  });

  it("sizes a placed piece about its centre without stretching it", async () => {
    const { hud, layout } = await setup();
    hud.preview = true;
    const box = hud.judgementBox(layout)!;
    const rec = recordingContext();
    hud.drawJudgement(rec.ctx, layout, 0, undefined, { x: 10, y: -20, scale: 2 });
    const [drawn] = rec.images();
    expect(drawn.w).toBeCloseTo(box.width * 2);
    expect(drawn.h).toBeCloseTo(box.height * 2);
    expect(drawn.x + drawn.w / 2).toBeCloseTo(box.x + box.width / 2 + 10);
    expect(drawn.y + drawn.h / 2).toBeCloseTo(box.y + box.height / 2 - 20);
  });

  it("keeps the hit burst's handle the size of 300g whatever was hit last", async () => {
    const { hud, layout } = await setup();
    const before = hud.judgementBox(layout)!;
    hud.update(10, {
      state: {
        ...IDLE,
        judgedCount: 1,
        combo: 1,
        hitResults: [{ noteId: "a", column: 0, time: 0, hitError: 30, judgement: "300", part: "rice" }],
      },
      holding: false,
    });
    expect(hud.judgementBox(layout)).toEqual(before);
  });
});
