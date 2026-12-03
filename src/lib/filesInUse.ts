import type { Difficulty } from "../types";

/** What one cloud save can hold: songs, backgrounds and hitsound samples together. */
export const CLOUD_PROJECT_BYTE_LIMIT = 60 * 1024 * 1024;

type Named = Pick<Difficulty, "audioFilename" | "backgroundFilename" | "videoFilename">;

/**
 * The song a difficulty plays: the file it names, or the map's only song when
 * it names none that is there. Playback, export and validation all pick it
 * this way.
 */
export function songFor(difficulty: Named, songs: Record<string, unknown>): string | null {
  if (difficulty.audioFilename && songs[difficulty.audioFilename]) return difficulty.audioFilename;
  const names = Object.keys(songs);
  return names.length === 1 ? names[0] : null;
}

/**
 * The songs the difficulties play. When one of them plays none (it names a
 * file the map doesn't have, and the map has several songs) there is no
 * telling which it was meant to use, so every song counts.
 */
export function songsInUse(
  difficulties: readonly Named[],
  songs: Record<string, unknown>,
): Set<string> {
  const used = new Set<string>();
  for (const d of difficulties) {
    const name = songFor(d, songs);
    if (!name) return new Set(Object.keys(songs));
    used.add(name);
  }
  return used;
}

function namedInUse(
  difficulties: readonly Named[],
  files: Record<string, unknown>,
  field: "backgroundFilename" | "videoFilename",
): Set<string> {
  const used = new Set<string>();
  for (const d of difficulties) {
    const name = d[field];
    if (name && files[name]) used.add(name);
  }
  return used;
}

export function only<T>(files: Record<string, T>, used: ReadonlySet<string>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [name, file] of Object.entries(files)) if (used.has(name)) out[name] = file;
  return out;
}

export type FilesInUse<T> = {
  audio: Record<string, T>;
  bg: Record<string, T>;
  video: Record<string, T>;
};

export type NamesInUse = { audio: Set<string>; bg: Set<string>; video: Set<string> };

/**
 * The songs, backgrounds and videos some difficulty uses. A file nothing
 * uses any more (a replaced song, the song of a deleted difficulty, a
 * background whose dialog was cancelled) stays in the session so undo can
 * bring it back, but it isn't saved, uploaded or checked by AiMod. Export
 * already left it out.
 */
export function namesInUse<T>(difficulties: readonly Named[], files: FilesInUse<T>): NamesInUse {
  return {
    audio: songsInUse(difficulties, files.audio),
    bg: namedInUse(difficulties, files.bg, "backgroundFilename"),
    video: namedInUse(difficulties, files.video, "videoFilename"),
  };
}

export function filesInUse<T>(difficulties: readonly Named[], files: FilesInUse<T>): FilesInUse<T> {
  const used = namesInUse(difficulties, files);
  return {
    audio: only(files.audio, used.audio),
    bg: only(files.bg, used.bg),
    video: only(files.video, used.video),
  };
}
