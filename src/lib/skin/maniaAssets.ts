import type { SkinFiles, TextureRef } from "./assets";
import type { SkinIni } from "./ini";
import { columnArtIndex, imageCommand, resolveManiaConfig, type ManiaConfig } from "./maniaConfig";
import { splitsStages } from "./layout";

/**
 * Which image every part of a skinned stage uses, resolved once per key count.
 *
 * Lookup chains follow osu!lazer's legacy mania pieces (LegacyNotePiece,
 * LegacyHoldNoteHeadPiece/TailPiece, LegacyBodyPiece, LegacyKeyArea,
 * LegacyStage*): a skin.ini path when one is set, else the default file name.
 * When a path is set but the file is not in the skin, the default name is
 * tried next, as osu!stable does (skins regularly reference art in folders
 * that did not travel with them; stable then shows the skin's own
 * `mania-note1` and so on rather than nothing).
 */

export type ManiaJudgementKey = "300g" | "300" | "200" | "100" | "50" | "0";
export const MANIA_JUDGEMENT_KEYS: ManiaJudgementKey[] = ["300g", "300", "200", "100", "50", "0"];

export type ManiaColumnAssets = {
  /** Animation frames; empty when the skin has no art for it. */
  note: TextureRef[];
  head: TextureRef[];
  body: TextureRef[];
  tail: TextureRef[];
  key: TextureRef | null;
  keyDown: TextureRef | null;
  /** 1, 2 or S: the default art this column falls back to. */
  art: "1" | "2" | "S";
};

export type ManiaStageAssets = {
  left: TextureRef | null;
  right: TextureRef | null;
  bottom: TextureRef[];
  hint: TextureRef | null;
  light: TextureRef[];
  lightingN: TextureRef[];
  lightingL: TextureRef[];
};

/** A bitmap font's glyphs: digits, `comma`, `dot`, `percent` and `x`. */
export type SkinFont = {
  prefix: string;
  overlap: number;
  glyphs: Map<string, TextureRef>;
};

export type ManiaSkinAssets = {
  config: ManiaConfig;
  columns: ManiaColumnAssets[];
  stage: ManiaStageAssets;
  /** Gameplay hit bursts, by judgement. */
  judgements: Record<ManiaJudgementKey, TextureRef[]>;
  comboFont: SkinFont;
  scoreFont: SkinFont;
  scorebar: { bg: TextureRef | null; colour: TextureRef[]; marker: TextureRef | null };
};

const GLYPH_NAMES: Record<string, string> = {
  ",": "comma",
  ".": "dot",
  "%": "percent",
  x: "x",
};

export function glyphName(char: string): string {
  return GLYPH_NAMES[char] ?? char;
}

/** A bitmap font from `[Fonts]`, its glyphs looked up as `prefix-glyph`. */
export function resolveSkinFont(
  files: SkinFiles,
  prefix: string,
  overlap: number,
): SkinFont {
  const glyphs = new Map<string, TextureRef>();
  for (const name of ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "comma", "dot", "percent", "x"]) {
    const ref = files.texture(`${prefix}-${name}`);
    if (ref) glyphs.set(name, ref);
  }
  return { prefix, overlap, glyphs };
}

function fontPrefix(ini: SkinIni, key: string, fallback: string): string {
  const value = ini.fonts.get(key)?.trim();
  return value ? value : fallback;
}

function fontOverlap(ini: SkinIni, key: string, fallback: number): number {
  const n = Number(ini.fonts.get(key)?.trim());
  return Number.isFinite(n) && ini.fonts.get(key)?.trim() ? n : fallback;
}

export function scoreFont(ini: SkinIni, files: SkinFiles): SkinFont {
  return resolveSkinFont(files, fontPrefix(ini, "ScorePrefix", "score"), fontOverlap(ini, "ScoreOverlap", 0));
}

export function comboFont(ini: SkinIni, files: SkinFiles): SkinFont {
  // ComboPrefix defaults to the score font (both default to `score`).
  return resolveSkinFont(files, fontPrefix(ini, "ComboPrefix", "score"), fontOverlap(ini, "ComboOverlap", 0));
}

/** An animatable element: the skin.ini path, then the default name. */
function animated(files: SkinFiles, custom: string | undefined, fallback: string): TextureRef[] {
  const frames = custom ? files.animation(custom) : [];
  return frames.length ? frames : files.animation(fallback);
}

function still(files: SkinFiles, custom: string | undefined, fallback: string): TextureRef | null {
  return (custom ? files.texture(custom) : null) ?? files.texture(fallback);
}

export function resolveManiaAssets(
  ini: SkinIni,
  files: SkinFiles,
  keys: number,
): ManiaSkinAssets {
  const config = resolveManiaConfig(ini, keys);
  const img = (key: string) => imageCommand(config, key);
  const split = splitsStages(config);
  const half = Math.floor(keys / 2);

  const columns: ManiaColumnAssets[] = [];
  for (let c = 0; c < keys; c++) {
    // A split stage lays its default art out per half (LegacyManiaColumnElement).
    const stageKeys = split ? (c < half ? half : keys - half) : keys;
    const inStage = split && c >= half ? c - half : c;
    const art = columnArtIndex(inStage, stageKeys, split ? 0 : config.specialStyle);
    const note = animated(files, img(`NoteImage${c}`), `mania-note${art}`);
    const headOwn = animated(files, img(`NoteImage${c}H`), `mania-note${art}H`);
    const head = headOwn.length ? headOwn : note;
    const tailOwn = animated(files, img(`NoteImage${c}T`), `mania-note${art}T`);
    const tail = tailOwn.length ? tailOwn : head;
    const body = animated(files, img(`NoteImage${c}L`), `mania-note${art}L`);
    const key = still(files, img(`KeyImage${c}`), `mania-key${art}`);
    const keyDown = still(files, img(`KeyImage${c}D`), `mania-key${art}D`) ?? key;
    columns.push({ note, head, body, tail, key, keyDown, art });
  }

  const judgement = (key: ManiaJudgementKey) =>
    animated(files, img(`Hit${key}`), `mania-hit${key}`);

  return {
    config,
    columns,
    stage: {
      left: still(files, img("StageLeft"), "mania-stage-left"),
      right: still(files, img("StageRight"), "mania-stage-right"),
      bottom: animated(files, img("StageBottom"), "mania-stage-bottom"),
      hint: still(files, img("StageHint"), "mania-stage-hint"),
      light: animated(files, img("StageLight"), "mania-stage-light"),
      lightingN: animated(files, img("LightingN"), "lightingN"),
      lightingL: animated(files, img("LightingL"), "lightingL"),
    },
    judgements: {
      "300g": judgement("300g"),
      "300": judgement("300"),
      "200": judgement("200"),
      "100": judgement("100"),
      "50": judgement("50"),
      "0": judgement("0"),
    },
    comboFont: comboFont(ini, files),
    scoreFont: scoreFont(ini, files),
    scorebar: {
      bg: files.texture("scorebar-bg"),
      colour: files.animation("scorebar-colour"),
      marker: files.texture("scorebar-marker"),
    },
  };
}

/** Every texture a keymode's gameplay can draw, for preloading. */
export function maniaTextureRefs(assets: ManiaSkinAssets): TextureRef[] {
  const out: TextureRef[] = [];
  const add = (ref: TextureRef | null | undefined) => {
    if (ref) out.push(ref);
  };
  for (const column of assets.columns) {
    [...column.note, ...column.head, ...column.body, ...column.tail].forEach(add);
    add(column.key);
    add(column.keyDown);
  }
  const { stage } = assets;
  add(stage.left);
  add(stage.right);
  add(stage.hint);
  [...stage.bottom, ...stage.light, ...stage.lightingN, ...stage.lightingL].forEach(add);
  for (const key of MANIA_JUDGEMENT_KEYS) assets.judgements[key].forEach(add);
  assets.comboFont.glyphs.forEach(add);
  assets.scoreFont.glyphs.forEach(add);
  add(assets.scorebar.bg);
  assets.scorebar.colour.forEach(add);
  return out;
}

/** Whether the skin draws anything of its own for these columns. */
export function columnsHaveArt(assets: ManiaSkinAssets): boolean {
  return assets.columns.some(
    (c) => c.note.length > 0 || c.head.length > 0 || c.body.length > 0 || c.key !== null,
  );
}
