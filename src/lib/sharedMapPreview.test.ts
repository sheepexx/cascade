import { describe, expect, it } from "vitest";
import { previewStartMs } from "./sharedMapPreview";

describe("previewStartMs", () => {
  it("adds visual lead-in before an explicit preview point", () => {
    expect(previewStartMs([], 10000)).toBe(9200);
  });

  it("adds visual lead-in before the first note", () => {
    expect(
      previewStartMs(
        [
          { id: "later", column: 0, startTime: 5000 },
          { id: "first", column: 1, startTime: 3000 },
        ],
        -1,
      ),
    ).toBe(2200);
  });

  it("clamps lead-in at the beginning of the song", () => {
    expect(
      previewStartMs([{ id: "first", column: 0, startTime: 400 }], -1),
    ).toBe(0);
  });
});
