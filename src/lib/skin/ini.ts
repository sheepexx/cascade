/**
 * skin.ini, read the way osu! reads it.
 *
 * The rules follow osu!lazer's LegacyDecoder, LegacySkinDecoder and
 * LegacyManiaSkinDecoder, which were written against stable's own parser:
 *
 * - A line that is blank, or whose first non-space characters are `//`, is
 *   skipped. Anything after a later `//` is a comment and is cut off.
 * - `[Section]` headers switch sections; unknown sections are read and ignored.
 * - A line is split at its first `:` and both halves are trimmed. A line with
 *   no `:` is a key with an empty value, which nothing reads.
 * - In a `[Mania]` section, lines before its `Keys:` line are held and applied
 *   once `Keys:` arrives, so the order inside a section does not matter.
 * - A second `[Mania]` section for a key count that already has one is read
 *   and thrown away: the first section wins, whole.
 * - Within a section a repeated key overwrites the earlier one.
 *
 * Keys are matched without regard to case. The wiki calls them case
 * sensitive, but skins in the wild mix capitalisation freely and both
 * Cascade's old importer and other stable-faithful players accept that; a key
 * spelled differently is far more likely a typo the author never noticed
 * than a deliberate way to switch a setting off.
 */

/** osu!'s newest skin version, which `latest` stands for (SkinConfiguration.LATEST_VERSION). */
export const LATEST_SKIN_VERSION = 2.7;
/** The version a skin.ini without a `Version:` line is read as. */
export const DEFAULT_INI_SKIN_VERSION = 1.0;

/** Case-insensitive key/value pairs of one section, in the order they last appeared. */
export class IniSection {
  private readonly values = new Map<string, { key: string; value: string }>();

  set(key: string, value: string): void {
    this.values.set(key.toLowerCase(), { key, value });
  }

  get(key: string): string | undefined {
    return this.values.get(key.toLowerCase())?.value;
  }

  has(key: string): boolean {
    return this.values.has(key.toLowerCase());
  }

  /** Every pair, with the key as the skin spelled it. */
  entries(): { key: string; value: string }[] {
    return [...this.values.values()];
  }

  get size(): number {
    return this.values.size;
  }
}

export type ManiaIniSection = {
  /** The `Keys:` value: which key count the section describes. */
  keys: number;
  values: IniSection;
};

export type SkinIni = {
  /** False when the skin has no skin.ini at all. */
  present: boolean;
  general: IniSection;
  colours: IniSection;
  fonts: IniSection;
  /** One entry per key count, the first section for each. */
  mania: ManiaIniSection[];
  /**
   * The skin version as a number: `latest` and a missing skin.ini read as
   * LATEST_SKIN_VERSION, a skin.ini without `Version:` as 1.0.
   */
  version: number;
};

type SectionName = "general" | "colours" | "fonts" | "mania" | "other";

function sectionName(header: string): SectionName {
  switch (header.trim().toLowerCase()) {
    case "general":
      return "general";
    case "colours":
      return "colours";
    case "fonts":
      return "fonts";
    case "mania":
      return "mania";
    default:
      return "other";
  }
}

const BOM = String.fromCharCode(0xfeff);

/** A UTF-8 byte order mark some editors save at the start. */
function stripBom(text: string): string {
  return text.startsWith(BOM) ? text.slice(1) : text;
}

/** Removes a trailing `// comment`, as LegacyDecoder.StripComments does. */
function stripComment(line: string): string {
  const index = line.indexOf("//");
  return index > 0 ? line.slice(0, index) : line;
}

function splitKeyValue(line: string): { key: string; value: string } {
  const index = line.indexOf(":");
  if (index === -1) return { key: line.trim(), value: "" };
  return { key: line.slice(0, index).trim(), value: line.slice(index + 1).trim() };
}

/** Reads the `Version:` value; anything unreadable leaves the default in place. */
export function parseSkinVersion(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const trimmed = value.trim();
  if (trimmed.toLowerCase() === "latest") return LATEST_SKIN_VERSION;
  // decimal.TryParse with AllowDecimalPoint: digits and one point, no sign.
  if (!/^\d*\.?\d+$|^\d+\.$/.test(trimmed)) return fallback;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseSkinIni(text: string | null): SkinIni {
  const general = new IniSection();
  const colours = new IniSection();
  const fonts = new IniSection();
  const mania: ManiaIniSection[] = [];
  if (text === null) {
    return { present: false, general, colours, fonts, mania, version: LATEST_SKIN_VERSION };
  }

  let section: SectionName = "general";
  // The [Mania] section being read: lines wait in `pending` until its Keys:
  // line names the key count, then land in `current`. A section repeating a
  // key count already seen is read into nothing (`discard`).
  let pending: { key: string; value: string }[] = [];
  let current: IniSection | null = null;
  let discard = false;

  const lines = stripBom(text).split(/\r\n|\r|\n/);
  for (const raw of lines) {
    if (!raw.trim() || raw.trimStart().startsWith("//")) continue;
    const line = stripComment(raw).trim();
    if (!line) continue;

    if (line.startsWith("[") && line.endsWith("]")) {
      section = sectionName(line.slice(1, -1));
      pending = [];
      current = null;
      discard = false;
      continue;
    }

    const pair = splitKeyValue(line);
    if (!pair.key) continue;
    switch (section) {
      case "general":
        general.set(pair.key, pair.value);
        break;
      case "colours":
        colours.set(pair.key, pair.value);
        break;
      case "fonts":
        fonts.set(pair.key, pair.value);
        break;
      case "mania": {
        if (pair.key.toLowerCase() === "keys") {
          // int.Parse: a malformed Keys line throws and is skipped, leaving
          // the section waiting for a valid one.
          if (!/^[+-]?\d+$/.test(pair.value)) break;
          const keys = Number(pair.value);
          if (mania.some((m) => m.keys === keys)) {
            // Silently ignore duplicate configurations (LegacyManiaSkinDecoder).
            current = null;
            pending = [];
            discard = true;
            break;
          }
          const values = new IniSection();
          for (const held of pending) values.set(held.key, held.value);
          values.set("Keys", pair.value);
          mania.push({ keys, values });
          current = values;
          pending = [];
          discard = false;
          break;
        }
        if (discard) break;
        if (current) current.set(pair.key, pair.value);
        else pending.push(pair);
        break;
      }
      default:
        break;
    }
  }

  return {
    present: true,
    general,
    colours,
    fonts,
    mania,
    version: parseSkinVersion(general.get("Version"), DEFAULT_INI_SKIN_VERSION),
  };
}

/**
 * skin.ini is plain ASCII in the parts that matter, but Name and Author often
 * are not, and plenty of skins were saved in a Windows codepage rather than
 * UTF-8. Decoding strictly first and only falling back on failure keeps real
 * UTF-8 intact while sparing everyone else the mojibake.
 */
export function decodeIniBytes(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder("windows-1252").decode(bytes);
    } catch {
      return new TextDecoder().decode(bytes);
    }
  }
}
