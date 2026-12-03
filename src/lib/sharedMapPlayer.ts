import type { AutoplayEvent } from "./autoplay";
import type { ManiaNote } from "../types";
import { PRESET_SKINS } from "./presetSkins";

/** The scroll speeds the public map page offers, in osu!mania's units. */
export const SHARE_MIN_SCROLL_SPEED = 10;
export const SHARE_MAX_SCROLL_SPEED = 40;

/** How long autoplay keeps a key down for a tap, as osu!'s autoplay does. */
export const TAP_KEY_DOWN_MS = 60;

export type SharePlayerSettings = {
  scrollSpeed: number;
  /** "none" for Cascade's own look, or a bundled skin's file name. */
  skin: string;
  /** Music and hitsound volume on the page, 0 to 1. */
  volume: number;
};

const STORAGE_KEY = "cascade:share-player";

export const DEFAULT_SHARE_PLAYER: SharePlayerSettings = {
  scrollSpeed: 25,
  skin: "none",
  volume: 0.6,
};

function clampScrollSpeed(value: unknown): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : DEFAULT_SHARE_PLAYER.scrollSpeed;
  return Math.max(SHARE_MIN_SCROLL_SPEED, Math.min(SHARE_MAX_SCROLL_SPEED, n));
}

/** Stored choices are untrusted: anything out of range or unknown falls back. */
export function normalizeSharePlayer(input: unknown): SharePlayerSettings {
  const raw = input && typeof input === "object" ? (input as Partial<Record<keyof SharePlayerSettings, unknown>>) : {};
  const skin =
    typeof raw.skin === "string" && (raw.skin === "none" || PRESET_SKINS.some((p) => p.fileName === raw.skin))
      ? raw.skin
      : DEFAULT_SHARE_PLAYER.skin;
  const volume =
    typeof raw.volume === "number" && Number.isFinite(raw.volume)
      ? Math.max(0, Math.min(1, raw.volume))
      : DEFAULT_SHARE_PLAYER.volume;
  return { scrollSpeed: clampScrollSpeed(raw.scrollSpeed), skin, volume };
}

export function readSharePlayer(): SharePlayerSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return normalizeSharePlayer(raw ? JSON.parse(raw) : null);
  } catch {
    return DEFAULT_SHARE_PLAYER;
  }
}

export function writeSharePlayer(settings: SharePlayerSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // The page still works; the choice just is not remembered.
  }
}

/**
 * How long each note's key shows as pressed: the hold for a long note, and
 * for a tap the usual key-down time, cut short when the next note in the
 * column comes sooner so a jack still shows each press.
 */
export function keyDownTimes(notes: readonly ManiaNote[]): Map<string, number> {
  const byColumn = new Map<number, ManiaNote[]>();
  for (const note of notes) {
    const list = byColumn.get(note.column);
    if (list) list.push(note);
    else byColumn.set(note.column, [note]);
  }
  const out = new Map<string, number>();
  for (const list of byColumn.values()) {
    list.sort((a, b) => a.startTime - b.startTime);
    list.forEach((note, i) => {
      if (note.endTime !== undefined && note.endTime > note.startTime) {
        out.set(note.id, note.endTime - note.startTime);
        return;
      }
      const next = list[i + 1];
      const gap = next ? next.startTime - note.startTime : Infinity;
      out.set(note.id, Math.max(1, Math.min(TAP_KEY_DOWN_MS, gap / 2)));
    });
  }
  return out;
}

/** The first event at or after `time`, so a run started there skips what came before. */
export function firstEventFrom(events: readonly AutoplayEvent[], time: number): number {
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].atMs < time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Notes per stretch of the song, scaled 0 to 1 against the busiest stretch,
 * for the density drawn behind the seek bar.
 */
export function noteDensity(notes: readonly ManiaNote[], durationMs: number, bins: number): number[] {
  const counts = new Array<number>(Math.max(0, bins)).fill(0);
  if (bins <= 0 || durationMs <= 0) return counts;
  for (const note of notes) {
    const index = Math.floor((note.startTime / durationMs) * bins);
    if (index >= 0 && index < bins) counts[index] += 1;
  }
  const peak = Math.max(0, ...counts);
  return peak > 0 ? counts.map((c) => c / peak) : counts;
}

/** m:ss for the seek bar. */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
