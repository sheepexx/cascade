import { describe, expect, it } from "vitest";
import { AIMOD_BG_MAX } from "./aimod";
import { convertedFileName, fitWithin } from "./aimodFixes";

describe("fitting a background within the limit", () => {
  it("scales down to the side that limits it, keeping the shape", () => {
    expect(fitWithin(3840, 2160, AIMOD_BG_MAX)).toEqual({ width: 2560, height: 1440 });
    expect(fitWithin(6000, 4000, AIMOD_BG_MAX)).toEqual({ width: 2160, height: 1440 });
    expect(fitWithin(1080, 1920, AIMOD_BG_MAX)).toEqual({ width: 810, height: 1440 });
  });

  it("never enlarges an image that already fits", () => {
    expect(fitWithin(1920, 1080, AIMOD_BG_MAX)).toEqual({ width: 1920, height: 1080 });
  });
});

describe("naming a converted file", () => {
  it("keeps the name when the extension already fits", () => {
    expect(convertedFileName("audio.mp3", "mp3", ["audio.mp3"])).toBe("audio.mp3");
    expect(convertedFileName("Laur - Frenchcore.exe.jpg", "jpg", [])).toBe("Laur - Frenchcore.exe.jpg");
    expect(convertedFileName("bg.JPEG", "jpg", [])).toBe("bg.JPEG");
  });

  it("swaps the extension for a converted format", () => {
    expect(convertedFileName("song.ogg", "mp3", [])).toBe("song.mp3");
    expect(convertedFileName("bg.png", "jpg", [])).toBe("bg.jpg");
  });

  it("numbers the name when another file already has it", () => {
    expect(convertedFileName("bg.png", "jpg", ["BG.jpg"])).toBe("bg (2).jpg");
    expect(convertedFileName("song.wav", "mp3", ["song.mp3", "song (2).mp3"])).toBe("song (3).mp3");
  });
});
