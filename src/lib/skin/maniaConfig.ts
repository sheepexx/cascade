import { IniSection, type SkinIni } from "./ini";

/**
 * One key count's `[Mania]` settings with osu!'s defaults filled in.
 *
 * Lengths stay in the units skin.ini writes them in: stable's 480-unit-tall
 * screen ("based on a height of 480 pixels", says the wiki). The layout turns
 * them into pixels. Defaults and parsing quirks follow osu!lazer's
 * LegacyManiaSkinConfiguration and LegacyManiaSkinDecoder, which mirror
 * stable's SkinMania; where lazer leaves a setting unimplemented the wiki's
 * description is followed, and each such place says so.
 */

/** An 8-bit colour, as skin.ini writes it. */
export type Rgba = { r: number; g: number; b: number; a: number };

/**
 * How a hold note's body fills its length.
 *
 * stable's enum is Stretch = 0, RepeatTop = 2, RepeatBottom = 3,
 * RepeatTopAndBottom = 4 (LegacyManiaSkinConfiguration links it). 1, which the
 * wiki documents, is not a member; it parses to an unnamed value that stable
 * draws like the default, RepeatBottom. Side-by-side tests against stable
 * (ppy/osu#35502) confirm: 1 tiles the body from the tail towards the head,
 * 2 from the head towards the tail.
 *
 * - `repeatBottom`: the texture's top sits at the tail end and tiles towards
 *   the head; the cut tile is at the head. This is what "Percy" bodies (very
 *   tall textures with a transparent top) are drawn for.
 * - `repeatTop`: the texture's bottom sits at the head end and tiles towards
 *   the tail; the cut tile is at the tail.
 * - `repeatTopAndBottom`: tiled from the middle outwards.
 */
export type NoteBodyStyle = "stretch" | "repeatTop" | "repeatBottom" | "repeatTopAndBottom";

export type KeyFlip = { up: boolean; down: boolean };
export type NoteFlip = { note: boolean; head: boolean; body: boolean; tail: boolean };

export type ManiaColours = {
  /** `Colour#`: the box painted behind each column. */
  column: Rgba[];
  /** `ColourLight#`: the stage light's tint per column. */
  light: Rgba[];
  columnLine: Rgba;
  barline: Rgba;
  judgementLine: Rgba;
  keyWarning: Rgba;
  /** The combo counter's colour while a hold is held. */
  hold: Rgba;
  /** The combo counter's colour as it breaks. */
  break: Rgba;
};

export type ManiaConfig = {
  keys: number;
  /** Whether skin.ini has a `[Mania]` section for this key count. */
  declared: boolean;
  /** The skin's version, which several defaults depend on. */
  version: number;
  columnStart: number;
  columnRight: number;
  columnWidth: number[];
  /** Gaps between neighbouring columns: `keys - 1` entries. */
  columnSpacing: number[];
  /** Separator widths: `keys + 1` entries, the first left of column 0. */
  columnLineWidth: number[];
  barlineHeight: number;
  /** `LightingNWidth` per column, 0 where unset. */
  lightingNWidth: number[];
  /** `LightingLWidth` per column, 0 where unset. */
  lightingLWidth: number[];
  /**
   * The column width note heights are scaled from: `WidthForNoteHeightScale`,
   * or the narrowest column when unset (LegacySkin's lookup does exactly that).
   */
  widthForNoteHeightScale: number;
  /** The judgement line, measured down from the top: clamped to 240..480. */
  hitPosition: number;
  lightPosition: number;
  scorePosition: number;
  comboPosition: number;
  judgementLine: boolean;
  lightFramePerSecond: number;
  specialStyle: 0 | 1 | 2;
  comboBurstStyle: 0 | 1 | 2;
  /** null when the skin does not force it. */
  splitStages: boolean | null;
  stageSeparation: number;
  separateScore: boolean;
  keysUnderNotes: boolean;
  upsideDown: boolean;
  noteBodyStyle: NoteBodyStyle[];
  /** Whether each column's key art turns with an upside-down stage. */
  keyFlip: KeyFlip[];
  /** Whether each column's note art turns with an upside-down stage. */
  noteFlip: NoteFlip[];
  /**
   * Whether a hold's tail is drawn as its head turned over. Introduced with
   * skin version 2.5 ("By default, these elements are flipped for skin
   * versions 2.5 and up").
   */
  tailFlipped: boolean;
  colours: ManiaColours;
  /** Image commands as written (`NoteImage0H`, `KeyImage2D`, `Hit300g`, ...). */
  images: IniSection;
};

/** osu!'s default column width, in skin.ini units. */
export const DEFAULT_COLUMN_WIDTH = 30;
export const DEFAULT_HIT_POSITION = 402;
export const DEFAULT_LIGHT_POSITION = 413;
export const DEFAULT_SCORE_POSITION = 300;
export const DEFAULT_COMBO_POSITION = 111;
export const DEFAULT_COLUMN_START = 136;
export const DEFAULT_COLUMN_RIGHT = 19;
export const DEFAULT_LIGHT_FPS = 60;

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 255 };
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 255 };

/**
 * float.Parse with the invariant culture. A value that does not parse throws
 * in osu!, which skips the line and keeps the default.
 */
function parseFloatStrict(value: string | undefined): number | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function parseIntStrict(value: string | undefined): number | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

/**
 * A comma-split list over `fallback`: extra entries are ignored, missing ones
 * keep the default, and an entry that is not a number reads as 0 — stable's
 * Section.cs does that, and lazer copies it (ppy/osu#26464).
 */
function parseList(value: string | undefined, fallback: number[]): number[] {
  const out = [...fallback];
  if (value === undefined) return out;
  const parts = value.split(",");
  for (let i = 0; i < parts.length && i < out.length; i++) {
    out[i] = parseFloatStrict(parts[i]) ?? 0;
  }
  return out;
}

/**
 * `R,G,B` or `R,G,B,A` with 8-bit integer parts (byte.Parse). Anything else
 * is rejected whole, leaving the default.
 */
export function parseColour(value: string | undefined, allowAlpha = true): Rgba | null {
  if (value === undefined) return null;
  const parts = value.split(",");
  if (parts.length !== 3 && parts.length !== 4) return null;
  const bytes: number[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (!/^\+?\d+$/.test(trimmed)) return null;
    const n = Number(trimmed);
    if (n > 255) return null;
    bytes.push(n);
  }
  return {
    r: bytes[0],
    g: bytes[1],
    b: bytes[2],
    a: allowAlpha && bytes.length === 4 ? bytes[3] : 255,
  };
}

/** skin.ini booleans: only `1` is true (`pair.Value == "1"`). */
function parseFlag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  const trimmed = value.trim();
  if (trimmed === "1") return true;
  if (trimmed === "0") return false;
  // Words are accepted where an enum or bool.Parse would read them.
  const lower = trimmed.toLowerCase();
  if (lower === "true") return true;
  if (lower === "false") return false;
  return fallback;
}

function parseBodyStyle(value: string | undefined): NoteBodyStyle | null {
  const n = parseIntStrict(value);
  if (n === null) {
    switch (value?.trim().toLowerCase()) {
      case "stretch":
        return "stretch";
      case "repeattop":
        return "repeatTop";
      case "repeatbottom":
        return "repeatBottom";
      case "repeattopandbottom":
        return "repeatTopAndBottom";
      default:
        return null;
    }
  }
  switch (n) {
    case 0:
      return "stretch";
    case 2:
      return "repeatTop";
    case 4:
      return "repeatTopAndBottom";
    default:
      // 1, 3 and any other integer: stable's switch falls through to its
      // default, which tiles like RepeatBottom.
      return "repeatBottom";
  }
}

function parseSmallEnum(value: string | undefined, words: string[], fallback: 0 | 1 | 2): 0 | 1 | 2 {
  if (value === undefined) return fallback;
  const n = parseIntStrict(value);
  if (n === 0 || n === 1 || n === 2) return n;
  const index = words.indexOf(value.trim().toLowerCase());
  return index === 0 || index === 1 || index === 2 ? index : fallback;
}

const EMPTY_SECTION = new IniSection();

/**
 * The settings osu! plays a key count with: the skin's section for it, or
 * nothing but defaults when the skin has none (stable then builds a default
 * configuration for the key count, as LegacySkin.lookupForMania does).
 *
 * Cascade's key counts are not limited to the ones stable lists in the wiki;
 * any count resolves the same way, from defaults where the skin is silent.
 */
export function resolveManiaConfig(ini: SkinIni, keys: number): ManiaConfig {
  const section = ini.mania.find((m) => m.keys === keys);
  const values = section?.values ?? EMPTY_SECTION;
  const version = ini.version;
  const get = (key: string) => values.get(key);
  const num = (key: string, fallback: number) => parseFloatStrict(get(key)) ?? fallback;

  const columnWidth = parseList(get("ColumnWidth"), new Array(keys).fill(DEFAULT_COLUMN_WIDTH)).map(
    (w) => Math.max(0, w),
  );
  const columnSpacing = parseList(get("ColumnSpacing"), new Array(Math.max(0, keys - 1)).fill(0));
  const columnLineWidth = parseList(get("ColumnLineWidth"), new Array(keys + 1).fill(2)).map((w) =>
    Math.max(0, w),
  );
  const lightingNWidth = parseList(get("LightingNWidth"), new Array(keys).fill(0));
  const lightingLWidth = parseList(get("LightingLWidth"), new Array(keys).fill(0));

  const wfnhs = num("WidthForNoteHeightScale", 0);
  const narrowest = columnWidth.length ? Math.min(...columnWidth) : DEFAULT_COLUMN_WIDTH;

  const lightFps = parseIntStrict(get("LightFramePerSecond"));
  const blockStyle = parseBodyStyle(get("NoteBodyStyle"));
  // NoteBodyStyle needs 2.5; older skins stretch (LegacySkin's lookup).
  const defaultStyle: NoteBodyStyle = version < 2.5 ? "stretch" : "repeatBottom";
  const flipsApply = version >= 2.5;

  const keyFlipAll = parseFlag(get("KeyFlipWhenUpsideDown"), true);
  const noteFlipAll = parseFlag(get("NoteFlipWhenUpsideDown"), true);

  const colour = (key: string, fallback: Rgba, alpha = true) =>
    parseColour(get(key), alpha) ?? fallback;

  const noteBodyStyle: NoteBodyStyle[] = [];
  const keyFlip: KeyFlip[] = [];
  const noteFlip: NoteFlip[] = [];
  const columnColours: Rgba[] = [];
  const lightColours: Rgba[] = [];
  for (let c = 0; c < keys; c++) {
    // NoteBodyStyle# is documented per column. lazer parses it but never
    // reads it back; the wiki's description is followed here.
    noteBodyStyle.push(
      (flipsApply ? parseBodyStyle(get(`NoteBodyStyle${c}`)) : null) ?? blockStyle ?? defaultStyle,
    );
    const keyColumn = parseFlag(get(`KeyFlipWhenUpsideDown${c}`), keyFlipAll);
    keyFlip.push(
      flipsApply
        ? { up: keyColumn, down: parseFlag(get(`KeyFlipWhenUpsideDown${c}D`), keyColumn) }
        : { up: true, down: true },
    );
    const noteColumn = parseFlag(get(`NoteFlipWhenUpsideDown${c}`), noteFlipAll);
    noteFlip.push(
      flipsApply
        ? {
            note: noteColumn,
            head: parseFlag(get(`NoteFlipWhenUpsideDown${c}H`), noteColumn),
            body: parseFlag(get(`NoteFlipWhenUpsideDown${c}L`), noteColumn),
            tail: parseFlag(get(`NoteFlipWhenUpsideDown${c}T`), noteColumn),
          }
        : { note: true, head: true, body: true, tail: true },
    );
    columnColours.push(colour(`Colour${c + 1}`, BLACK));
    // The wiki lists 55,255,255 for the default skin's own value, but a skin
    // that sets nothing gets an untinted light (lazer: Color4.White; the
    // stage light's own page says "By default, tinted white").
    lightColours.push(colour(`ColourLight${c + 1}`, WHITE));
  }

  const splitStages = get("SplitStages");

  return {
    keys,
    declared: !!section,
    version,
    columnStart: num("ColumnStart", DEFAULT_COLUMN_START),
    columnRight: num("ColumnRight", DEFAULT_COLUMN_RIGHT),
    columnWidth,
    columnSpacing,
    columnLineWidth,
    barlineHeight: num("BarlineHeight", 1.2),
    lightingNWidth,
    lightingLWidth,
    widthForNoteHeightScale: wfnhs > 0 ? wfnhs : narrowest,
    hitPosition: Math.min(480, Math.max(240, num("HitPosition", DEFAULT_HIT_POSITION))),
    lightPosition: num("LightPosition", DEFAULT_LIGHT_POSITION),
    scorePosition: num("ScorePosition", DEFAULT_SCORE_POSITION),
    comboPosition: num("ComboPosition", DEFAULT_COMBO_POSITION),
    judgementLine: parseFlag(get("JudgementLine"), true),
    // A non-positive rate falls back to 24 (LegacyManiaSkinDecoder).
    lightFramePerSecond: lightFps === null ? DEFAULT_LIGHT_FPS : lightFps > 0 ? lightFps : 24,
    specialStyle: parseSmallEnum(get("SpecialStyle"), ["none", "left", "right"], 0),
    comboBurstStyle: parseSmallEnum(get("ComboBurstStyle"), ["left", "right", "both"], 1),
    splitStages: splitStages === undefined ? null : parseFlag(splitStages, false),
    stageSeparation: num("StageSeparation", 40),
    separateScore: parseFlag(get("SeparateScore"), true),
    keysUnderNotes: parseFlag(get("KeysUnderNotes"), false),
    upsideDown: parseFlag(get("UpsideDown"), false),
    noteBodyStyle,
    keyFlip,
    noteFlip,
    tailFlipped: version >= 2.5,
    colours: {
      column: columnColours,
      light: lightColours,
      columnLine: colour("ColourColumnLine", WHITE),
      barline: colour("ColourBarline", WHITE),
      judgementLine: colour("ColourJudgementLine", WHITE, false),
      keyWarning: colour("ColourKeyWarning", BLACK, false),
      hold: colour("ColourHold", { r: 255, g: 191, b: 51, a: 255 }),
      break: colour("ColourBreak", { r: 255, g: 0, b: 0, a: 255 }, false),
    },
    images: values,
  };
}

/**
 * The note art a column falls back to: 1, 2 or S, mirrored from both edges
 * with the middle of an odd stage special (LegacyManiaColumnElement, and the
 * wiki's "Default key layout" table).
 *
 * `SpecialStyle` (unimplemented in lazer) moves the special column to the
 * stage's left (1) or right (2) edge. The wiki limits it to even key counts
 * above 4; the remaining columns then take the odd layout, with its middle
 * drawn as a 2 rather than a second S.
 */
export function columnArtIndex(column: number, keys: number, specialStyle: 0 | 1 | 2 = 0): "1" | "2" | "S" {
  if (specialStyle !== 0 && keys % 2 === 0 && keys > 4) {
    const special = specialStyle === 1 ? 0 : keys - 1;
    if (column === special) return "S";
    const rest = keys - 1;
    const index = specialStyle === 1 ? column - 1 : column;
    if (index === Math.floor(rest / 2)) return "2";
    const distance = Math.min(index, rest - 1 - index);
    return distance % 2 === 0 ? "1" : "2";
  }
  if (keys % 2 === 1 && column === Math.floor(keys / 2)) return "S";
  const distance = Math.min(column, keys - 1 - column);
  return distance % 2 === 0 ? "1" : "2";
}

/** The image command a skin set for this lookup, if any. */
export function imageCommand(config: ManiaConfig, key: string): string | undefined {
  const value = config.images.get(key);
  return value === undefined || value.trim() === "" ? undefined : value;
}

/** CSS colour for an Rgba with an extra alpha factor. */
export function cssColour({ r, g, b, a }: Rgba, alphaScale = 1): string {
  const alpha = Math.max(0, Math.min(1, (a / 255) * alphaScale));
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(4))})`;
}

/**
 * The alpha osu! ends up with when it paints a colour through
 * ApplyWithDoubledAlpha: the colour's alpha applied twice. Zero stays zero.
 */
export function doubledAlpha(colour: Rgba): number {
  const unit = colour.a / 255;
  return unit * unit;
}

/** DisallowZeroAlpha: a fully transparent colour is drawn opaque instead. */
export function disallowZeroAlpha(colour: Rgba): Rgba {
  return colour.a === 0 ? { ...colour, a: 255 } : colour;
}
