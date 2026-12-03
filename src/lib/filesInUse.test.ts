import { describe, expect, it } from "vitest";
import { filesInUse, songFor, songsInUse } from "./filesInUse";
import { runAiMod } from "./aimod";
import { assetsInUse, type CloudProjectData } from "./cloud";
import { makeDifficulty, type Difficulty, type LoadedFile } from "../types";

const file = (name: string, bytes = 4): LoadedFile => ({
  name,
  url: "",
  blob: new Blob([new Uint8Array(bytes)]),
});
const files = (...names: string[]) => Object.fromEntries(names.map((n) => [n, file(n)]));

function diff(name: string, song?: string, background?: string): Difficulty {
  const d = makeDifficulty(name, 4);
  d.audioFilename = song;
  d.backgroundFilename = background;
  return d;
}

describe("songFor", () => {
  it("plays the song a difficulty names", () => {
    expect(songFor(diff("A", "b.mp3"), files("a.mp3", "b.mp3"))).toBe("b.mp3");
  });

  it("falls back to the only song when the named one is gone", () => {
    expect(songFor(diff("A", "gone.mp3"), files("a.mp3"))).toBe("a.mp3");
    expect(songFor(diff("A"), files("a.mp3"))).toBe("a.mp3");
  });

  it("plays nothing when it can't tell between several songs", () => {
    expect(songFor(diff("A", "gone.mp3"), files("a.mp3", "b.mp3"))).toBeNull();
  });
});

describe("filesInUse", () => {
  it("leaves out a song that was replaced", () => {
    // The replace pointed the difficulty at the new song; the old one stayed.
    const used = filesInUse([diff("Hard", "new.mp3")], {
      audio: files("old.wav", "new.mp3"),
      bg: {},
      video: {},
    });
    expect(Object.keys(used.audio)).toEqual(["new.mp3"]);
  });

  it("keeps each difficulty's own song in a set of stems", () => {
    const used = songsInUse(
      [diff("Drums", "drums.mp3"), diff("Vocals", "vocals.mp3")],
      files("drums.mp3", "vocals.mp3", "bass.mp3"),
    );
    expect([...used].sort()).toEqual(["drums.mp3", "vocals.mp3"]);
  });

  it("keeps every song when a difficulty's song can't be told", () => {
    const used = songsInUse(
      [diff("A", "a.mp3"), diff("B", "missing.mp3")],
      files("a.mp3", "b.mp3"),
    );
    expect([...used].sort()).toEqual(["a.mp3", "b.mp3"]);
  });

  it("keeps the only song for difficulties that name none", () => {
    expect([...songsInUse([diff("A"), diff("B")], files("a.mp3"))]).toEqual(["a.mp3"]);
  });

  it("keeps only the backgrounds and videos a difficulty names", () => {
    const d = diff("A", "a.mp3", "bg2.jpg");
    d.videoFilename = "v.mp4";
    const used = filesInUse([d], {
      audio: files("a.mp3"),
      bg: files("bg1.jpg", "bg2.jpg"),
      video: files("v.mp4", "old.mp4"),
    });
    expect(Object.keys(used.bg)).toEqual(["bg2.jpg"]);
    expect(Object.keys(used.video)).toEqual(["v.mp4"]);
  });
});

describe("AiMod and songs no difficulty plays", () => {
  it("checks only the songs difficulties play", () => {
    const audio = files("old.wav", "new.mp3");
    const d = diff("Hard", "new.mp3", "bg.jpg");
    const report = runAiMod({
      meta: { title: "T", artist: "A", creator: "C", tags: "x" },
      difficulties: [d],
      audioFiles: audio,
      bgFiles: files("bg.jpg"),
      files: {
        audio: {
          "old.wav": { blob: audio["old.wav"].blob, bytes: 4, format: "wav", bitrateKbps: 1411 },
          "new.mp3": { blob: audio["new.mp3"].blob, bytes: 4, format: "mp3", bitrateKbps: 400 },
        },
        backgrounds: {},
        samples: {},
      },
    });
    const files_ = report.issues.filter((i) => i.fix?.kind === "audio").map((i) => i.fix?.file);
    expect(files_).toEqual(["new.mp3"]);
  });
});

describe("assetsInUse (opening a cloud map)", () => {
  const data = (difficulties: Difficulty[]) => ({ difficulties }) as unknown as CloudProjectData;
  const row = (kind: string, filename: string) => ({ kind, filename, storage_path: `p/${filename}` });

  it("skips songs and backgrounds a live session left behind, but every sample", () => {
    const rows = [
      row("audio", "old.wav"),
      row("audio", "new.mp3"),
      row("bg", "bg.jpg"),
      row("bg", "unused.jpg"),
      row("sample", "soft-hitclap.wav"),
    ];
    const kept = assetsInUse(data([diff("Hard", "new.mp3", "bg.jpg")]), rows).map((r) => r.filename);
    expect(kept).toEqual(["new.mp3", "bg.jpg", "soft-hitclap.wav"]);
  });

  it("downloads the only song for a map that names none", () => {
    const kept = assetsInUse(data([diff("A")]), [row("audio", "song.mp3")]);
    expect(kept).toHaveLength(1);
  });
});
