import { describe, expect, it } from "vitest";
import { SkinTextureStore, STRIP_HEIGHT, drawTextureRegion } from "./textures";
import { fakeDecoder, filesOf, pngOfSize, recordingContext } from "./testing";

describe("SkinTextureStore", () => {
  it("decodes once and reports sizes in 768-tall units", async () => {
    const files = filesOf({ "a@2x.png": pngOfSize(200, 100), "b.png": pngOfSize(30, 10) });
    const store = new SkinTextureStore(files, fakeDecoder());
    const hd = await store.load(files.texture("a"));
    expect(hd).toMatchObject({ pxWidth: 200, pxHeight: 100, width: 100, height: 50 });
    expect(await store.load(files.texture("a"))).toBe(hd);
    const sd = await store.load(files.texture("b"));
    expect(sd).toMatchObject({ width: 30, height: 10 });
  });

  it("keeps a 1x1 image as a texture rather than treating it as missing", async () => {
    const files = filesOf({ "blank.png": pngOfSize(1, 1) });
    const store = new SkinTextureStore(files, fakeDecoder());
    expect(await store.load(files.texture("blank"))).not.toBeNull();
  });

  it("treats a file that is not an image as missing", async () => {
    const files = filesOf({ "broken.png": "not an image" });
    const store = new SkinTextureStore(files, fakeDecoder());
    expect(await store.load(files.texture("broken"))).toBeNull();
  });

  it("splits very tall images into strips", async () => {
    const files = filesOf({ "body.png": pngOfSize(128, 40000) });
    const store = new SkinTextureStore(files, fakeDecoder());
    const body = (await store.load(files.texture("body")))!;
    expect(body.strips).toHaveLength(Math.ceil(40000 / STRIP_HEIGHT));
    expect(body.strips.every((s) => s.height <= STRIP_HEIGHT)).toBe(true);
    expect(body.strips[body.strips.length - 1].y + body.strips[body.strips.length - 1].height).toBe(40000);
  });

  it("draws a region across strips without gaps", async () => {
    const files = filesOf({ "body.png": pngOfSize(128, 10000) });
    const store = new SkinTextureStore(files, fakeDecoder());
    const body = (await store.load(files.texture("body")))!;
    const rec = recordingContext();
    // Rows 4000..4200 straddle the first strip boundary at 4096.
    drawTextureRegion(rec.ctx, body, 0, 4000, 128, 200, 0, 0, 128, 200);
    const calls = rec.images();
    expect(calls).toHaveLength(2);
    expect(calls[0].y).toBe(0);
    expect(calls[0].y + calls[0].h).toBeCloseTo(calls[1].y);
    expect(calls[1].y + calls[1].h).toBeCloseTo(200);
  });

  it("forgets everything on dispose and loads nothing after", async () => {
    const files = filesOf({ "a.png": pngOfSize(10, 10) });
    const store = new SkinTextureStore(files, fakeDecoder());
    const ref = files.texture("a");
    await store.load(ref);
    expect(store.size).toBe(1);
    store.dispose();
    expect(store.size).toBe(0);
    expect(store.get(ref)).toBeNull();
    expect(await store.load(ref)).toBeNull();
  });
});
