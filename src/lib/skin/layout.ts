import type { ManiaConfig } from "./maniaConfig";
import { DEFAULT_COLUMN_WIDTH } from "./maniaConfig";

/**
 * Where a skinned osu!mania stage sits, in CSS pixels.
 *
 * osu!stable lays mania out on a screen 480 units tall, scaled to the window's
 * height; the width is whatever the window's shape gives (853 units at 16:9).
 * skin.ini's lengths are in those units. Sprites are authored for a 768-tall
 * screen instead: one pixel of plain art is 480/768 = 0.625 units, and one
 * pixel of `@2x` art half that. LegacySkin.STABLE_MAGIC_SCALE_FACTOR (1.6) is
 * the ratio between the two.
 *
 * Positions follow osu!'s rules: the stage's left edge is `ColumnStart` units
 * from the screen's left edge (not centred; skins centre themselves by
 * choosing it), the judgement line is `HitPosition` units down from the top,
 * and keys and the stage bottom hang from the stage's bottom edge. The
 * screen `ColumnStart` counts from is 16:9, what skins are made on, centred
 * in the view: Cascade's playfield is rarely the shape of a monitor, and a
 * skin centred at 16:9 should stay centred in it.
 *
 * Two scales, because Cascade lets the playfield be resized and its judgement
 * line moved, which osu! does not:
 *
 * - The screen scale places what belongs to the screen: the stage bottom
 *   (often a lane cover over the top of the screen), the stage's side art,
 *   the hit burst, the combo and the score. Resizing the playfield leaves
 *   these alone.
 * - The column scale sizes what belongs to the columns: notes, holds, keys,
 *   the stage hint, stage lights and hit lighting. All of it scales evenly, so
 *   art keeps its proportions and the keys stay lined up with the notes; the
 *   keys hang the skin's own distance below the judgement line, so they
 *   follow it when it moves.
 *
 * With Cascade's size and offset untouched the two scales agree and the result
 * is exactly osu!'s layout.
 *
 * Upside down (upscroll), the stage is mirrored top to bottom: every y below
 * is given for the stage as it is drawn, with `upsideDown` telling elements
 * whether to turn their art over too.
 */

/** osu!'s reference screen height, in skin.ini units. */
export const STAGE_UNITS_TALL = 480;
/** The 4:3 width the reference screen was designed for. */
export const STAGE_UNITS_WIDE = 640;
/** The height sprites are authored for (LegacySkin.STABLE_MAGIC_SCALE_FACTOR = 768 / 480). */
export const SPRITE_UNITS_TALL = 768;
export const STABLE_MAGIC_SCALE_FACTOR = SPRITE_UNITS_TALL / STAGE_UNITS_TALL;
/** The 16:9 screen skins are laid out on, in skin.ini units (853.3). */
export const DESIGN_UNITS_WIDE = (STAGE_UNITS_TALL * 16) / 9;

export type StageColumn = {
  /** Left edge, CSS px. */
  x: number;
  width: number;
  /** Which stage the column belongs to when the stage is split. */
  stage: number;
};

export type StageSpan = {
  left: number;
  right: number;
  first: number;
  last: number;
  /**
   * Where the stage's side art (StageLeft, StageRight) hangs from: this
   * stage's edges at the skin's own column widths on this screen. Resizing
   * the playfield moves the columns but not these, so the art stays put.
   */
  sideLeft: number;
  sideRight: number;
};

export type ManiaStageLayout = {
  keys: number;
  /** CSS px per skin.ini unit of the screen (screen-anchored elements). */
  unit: number;
  /** CSS px per pixel of plain (1x) art on the screen: unit / 1.6. */
  spriteUnit: number;
  /** CSS px per skin.ini unit of the columns (column-anchored elements). */
  columnUnit: number;
  /** CSS px per pixel of plain (1x) art in the columns: columnUnit / 1.6. */
  columnSpriteUnit: number;
  columns: StageColumn[];
  /** Each stage's extent: one, or two when the stage is split. */
  stages: StageSpan[];
  left: number;
  right: number;
  /** The screen's top and bottom (the osu! screen inside the view), CSS px. */
  top: number;
  bottom: number;
  /** The judgement line. */
  hitY: number;
  /** The screen edge the stage bottom hangs from: bottom, or top when upside down. */
  edgeY: number;
  /** The edge the keys hang from, the skin's distance past the judgement line. */
  keyEdgeY: number;
  upsideDown: boolean;
  /** The stage light's anchor (`LightPosition`), kept where it is relative to the line. */
  lightY: number;
  /** The centre of the hit burst (`ScorePosition`). */
  scoreY: number;
  /** The centre of the combo counter (`ComboPosition`). */
  comboY: number;
  /** The width note heights are scaled from (`WidthForNoteHeightScale`), CSS px. */
  noteScaleWidth: number;
};

/** A y given in skin.ini units from the screen top, on screen. */
function screenY(value: number, top: number, bottom: number, unit: number, upsideDown: boolean): number {
  return upsideDown ? bottom - value * unit : top + value * unit;
}

/**
 * Whether osu! splits this key count into two stages: forced by `SplitStages`
 * when the skin sets it, otherwise for the double-play key counts (10 and
 * up), which stable plays on two stages.
 */
export function splitsStages(config: ManiaConfig): boolean {
  if (config.keys < 2) return false;
  return config.splitStages ?? config.keys >= 10;
}

/** The osu! screen fitted into a view: by height, or by width when narrower than 4:3. */
function screenFor(viewWidth: number, viewHeight: number) {
  const unit = Math.max(1e-6, Math.min(viewWidth / STAGE_UNITS_WIDE, viewHeight / STAGE_UNITS_TALL));
  const top = (viewHeight - STAGE_UNITS_TALL * unit) / 2;
  return { unit, top, bottom: top + STAGE_UNITS_TALL * unit };
}

export type OsuLayoutAdjustments = {
  /**
   * Playfield size relative to the skin's own (1 = as osu! draws it). The
   * stage keeps its centre and its columns, notes and keys scale evenly.
   */
  scale?: number;
  /** CSS px the judgement line sits further from the scroll edge than the skin puts it. */
  hitOffset?: number;
};

/**
 * The stage as osu!stable places it in a window of this size, with Cascade's
 * playfield size and judgement line offset applied on top.
 */
export function osuStageLayout(
  config: ManiaConfig,
  viewWidth: number,
  viewHeight: number,
  upsideDown: boolean,
  { scale = 1, hitOffset = 0 }: OsuLayoutAdjustments = {},
): ManiaStageLayout {
  const { unit, top, bottom } = screenFor(viewWidth, viewHeight);
  const virtualWidth = viewWidth / unit;
  const zoom = Number.isFinite(scale) && scale > 0 ? scale : 1;

  const { fullWidth } = skinStageShape(config);
  // ColumnStart is the stage's left edge; ColumnRight how close to the
  // screen's right edge columns may reach. A stage too wide for the room
  // between them is narrowed to fit. Both are measured on a 16:9 screen
  // centred in the view, the shape skins are made on: at 16:9 that is
  // osu!'s own layout, and in a wider or narrower view the stage stays
  // where its skin put it relative to the middle instead of drifting with
  // the view's left edge.
  const frameLeft = (virtualWidth - DESIGN_UNITS_WIDE) / 2;
  const left = Math.max(0, Math.min(config.columnStart, DESIGN_UNITS_WIDE - config.columnRight));
  const available = Math.max(0, DESIGN_UNITS_WIDE - left - Math.max(0, config.columnRight));
  const fit = fullWidth > available && fullWidth > 0 ? available / fullWidth : 1;
  const half = (fullWidth * fit) / 2;
  // A view narrower than 16:9 still shows the whole stage when it can.
  const middle = frameLeft + left + half;
  const kept = half * 2 <= virtualWidth ? Math.min(Math.max(middle, half), virtualWidth - half) : virtualWidth / 2;
  // Resized about the stage's centre, so a bigger playfield grows both ways.
  const centre = kept * unit;
  const columnUnit = unit * fit * zoom;
  const columns = skinColumns(config, centre, columnUnit);

  const skinHitY = screenY(config.hitPosition, top, bottom, unit, upsideDown);
  const hitY = upsideDown ? skinHitY + hitOffset : skinHitY - hitOffset;
  return finishLayout(config, {
    unit,
    columnUnit,
    columns,
    sides: zoom === 1 ? columns : skinColumns(config, centre, unit * fit),
    top,
    bottom,
    hitY,
    upsideDown,
    noteScaleWidth: config.widthForNoteHeightScale * columnUnit,
  });
}

/**
 * The stage drawn over the editor's own lanes. The editor sizes and centres
 * its lanes and places its judgement line itself; the screen is its whole
 * canvas. One lane stands in for the skin's first column.
 *
 * The side art hangs where the skin's own stage would end on a screen this
 * tall, centred on `centreX` (the lanes' middle unless given), so zooming the
 * lanes never moves it.
 */
export function laneStageLayout(
  config: ManiaConfig,
  {
    originX,
    laneWidth,
    hitY,
    height,
    upsideDown,
    centreX,
  }: { originX: number; laneWidth: number; hitY: number; height: number; upsideDown: boolean; centreX?: number },
): ManiaStageLayout {
  const reference = config.columnWidth[0] > 0 ? config.columnWidth[0] : DEFAULT_COLUMN_WIDTH;
  const columnUnit = laneWidth / reference;
  const unit = Math.max(1e-6, height / STAGE_UNITS_TALL);
  const columns: StageColumn[] = [];
  for (let c = 0; c < config.keys; c++) {
    columns.push({ x: originX + c * laneWidth, width: laneWidth, stage: 0 });
  }
  return finishLayout(config, {
    unit,
    columnUnit,
    columns,
    sides: skinColumns(config, centreX ?? originX + (config.keys * laneWidth) / 2, unit),
    top: 0,
    bottom: height,
    hitY,
    upsideDown,
    noteScaleWidth: (config.widthForNoteHeightScale / reference) * laneWidth,
  });
}

/** Column spacing with the split stage's gap, and the stage's whole width, in skin.ini units. */
function skinStageShape(config: ManiaConfig) {
  const split = splitsStages(config);
  const half = Math.floor(config.keys / 2);
  const spacing = config.columnSpacing.map((gap, i) =>
    // The gap between the two halves is at least StageSeparation.
    split && i === half - 1 ? Math.max(gap, config.stageSeparation) : gap,
  );
  let fullWidth = 0;
  for (let c = 0; c < config.keys; c++) {
    fullWidth += config.columnWidth[c] ?? DEFAULT_COLUMN_WIDTH;
    if (c > 0) fullWidth += spacing[c - 1] ?? 0;
  }
  return { split, half, spacing, fullWidth };
}

/** The skin's columns at their own widths and spacing, centred on `centre`, at `unitPx` CSS px per unit. */
function skinColumns(config: ManiaConfig, centre: number, unitPx: number): StageColumn[] {
  const { split, half, spacing, fullWidth } = skinStageShape(config);
  const columns: StageColumn[] = [];
  let x = centre - (fullWidth * unitPx) / 2;
  for (let c = 0; c < config.keys; c++) {
    if (c > 0) x += (spacing[c - 1] ?? 0) * unitPx;
    const width = (config.columnWidth[c] ?? DEFAULT_COLUMN_WIDTH) * unitPx;
    columns.push({ x, width, stage: split && c >= half ? 1 : 0 });
    x += width;
  }
  return columns;
}

/** Each stage's extent over its columns, without side edges. */
function spansOf(columns: StageColumn[]): Omit<StageSpan, "sideLeft" | "sideRight">[] {
  const spans: Omit<StageSpan, "sideLeft" | "sideRight">[] = [];
  for (let c = 0; c < columns.length; c++) {
    const column = columns[c];
    const span = spans[column.stage];
    if (!span) {
      spans[column.stage] = { left: column.x, right: column.x + column.width, first: c, last: c };
    } else {
      span.right = column.x + column.width;
      span.last = c;
    }
  }
  return spans.filter(Boolean);
}

function finishLayout(
  config: ManiaConfig,
  base: {
    unit: number;
    columnUnit: number;
    columns: StageColumn[];
    /** The skin's own columns at the screen's size, where the side art hangs. */
    sides: StageColumn[];
    top: number;
    bottom: number;
    hitY: number;
    upsideDown: boolean;
    noteScaleWidth: number;
  },
): ManiaStageLayout {
  const { columns, top, bottom, unit, columnUnit, upsideDown, hitY } = base;
  const sideSpans = spansOf(base.sides);
  const spans = spansOf(columns);
  // The editor's lanes are one stage even where osu! splits the skin's: their
  // art then hangs from the whole stage's outer edges.
  const whole = sideSpans.length
    ? { left: sideSpans[0].left, right: sideSpans[sideSpans.length - 1].right }
    : { left: 0, right: 0 };
  const stages: StageSpan[] = spans.map((span, i) => {
    const side = sideSpans.length === spans.length ? sideSpans[i] : whole;
    return { ...span, sideLeft: side.left, sideRight: side.right };
  });
  const left = columns.length ? columns[0].x : 0;
  const right = columns.length ? columns[columns.length - 1].x + columns[columns.length - 1].width : 0;
  // Distances from the judgement line in the skin's units, past the line
  // towards the screen edge (positive) or away from it.
  const dir = upsideDown ? -1 : 1;
  const keyEdgeY = hitY + dir * (STAGE_UNITS_TALL - config.hitPosition) * columnUnit;
  const lightY = hitY + dir * (config.lightPosition - config.hitPosition) * columnUnit;
  return {
    keys: config.keys,
    unit,
    spriteUnit: unit / STABLE_MAGIC_SCALE_FACTOR,
    columnUnit,
    columnSpriteUnit: columnUnit / STABLE_MAGIC_SCALE_FACTOR,
    columns,
    stages,
    left,
    right,
    top,
    bottom,
    hitY,
    edgeY: upsideDown ? top : bottom,
    keyEdgeY,
    upsideDown,
    lightY,
    scoreY: screenY(config.scorePosition, top, bottom, unit, upsideDown),
    comboY: screenY(config.comboPosition, top, bottom, unit, upsideDown),
    noteScaleWidth: base.noteScaleWidth,
  };
}

/** The column under an x position, or -1 between and outside columns. */
export function columnAt(layout: ManiaStageLayout, x: number): number {
  for (let c = 0; c < layout.columns.length; c++) {
    const column = layout.columns[c];
    if (x >= column.x && x < column.x + column.width) return c;
  }
  return -1;
}

/** The column nearest an x position, for touches that land in a gap. */
export function nearestColumn(layout: ManiaStageLayout, x: number): number {
  let best = -1;
  let bestDistance = Infinity;
  for (let c = 0; c < layout.columns.length; c++) {
    const column = layout.columns[c];
    const distance =
      x < column.x ? column.x - x : x > column.x + column.width ? x - column.x - column.width : 0;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = c;
    }
  }
  return best;
}

/**
 * The height a note texture is drawn at: its aspect kept at the width notes
 * are scaled from, not the column's own (LegacyNotePiece: "the smallest
 * column is scaled correctly and the others are compressed to match").
 */
export function noteDrawHeight(
  layout: ManiaStageLayout,
  texture: { pxWidth: number; pxHeight: number } | null,
): number {
  if (!texture || texture.pxWidth <= 0) return 0;
  return (texture.pxHeight * layout.noteScaleWidth) / texture.pxWidth;
}

/**
 * osu!'s scroll speed: at speed N a note travels 643.2 / 768 of the screen's
 * height in 11485 / N ms (DrawableManiaRuleset, which ppy matched to stable
 * side by side in ppy/osu#26131). The distance does not depend on where the
 * judgement line is, so moving it never changes how fast notes move.
 */
export const OSU_SCROLL_LENGTH = (SPRITE_UNITS_TALL - (480 - 402) * STABLE_MAGIC_SCALE_FACTOR) / SPRITE_UNITS_TALL;
export const OSU_MAX_TIME_RANGE = 11485;

/** CSS px a note moves per ms of song time at this scroll speed on a screen this tall. */
export function osuScrollPxPerMs(screenHeight: number, scrollSpeed: number): number {
  return (screenHeight * OSU_SCROLL_LENGTH * scrollSpeed) / OSU_MAX_TIME_RANGE;
}
