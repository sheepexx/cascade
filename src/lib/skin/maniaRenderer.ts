import type { TextureRef } from "./assets";
import { cssColour, disallowZeroAlpha, doubledAlpha, type NoteBodyStyle } from "./maniaConfig";
import { maniaTextureRefs, type ManiaSkinAssets } from "./maniaAssets";
import { noteDrawHeight, type ManiaStageLayout, type StageSpan } from "./layout";
import { drawTexture, drawTextureRegion, type SkinTexture, type SkinTextureStore } from "./textures";

/**
 * Draws a skinned osu!mania stage on a 2D canvas, the way osu!stable lays it
 * out (see layout.ts for the coordinate system).
 *
 * Draw order follows osu!'s legacy stage (LegacyStageBackground, Column,
 * LegacyStageForeground):
 *
 *  1. stage left and right, column backgrounds and column lines
 *  2. the hit target: stage hint and judgement line
 *  3. bar lines
 *  4. per column: stage light, keys (when KeysUnderNotes), notes, keys
 *  5. hit lighting (LightingN, LightingL)
 *  6. the stage bottom, over everything including the notes
 *
 * The caller draws in that order with the methods below; each method only
 * draws its own layer. Animations run on the clock passed in (milliseconds of
 * real time), so they keep their speed whatever the playback rate.
 */

/** Frame length of animations that use osu!'s fixed 60 fps. */
const SIXTY_FPS = 1000 / 60;
/** Hold body frames advance every 30 ms while the hold is held (LegacyBodyPiece). */
const BODY_FRAME_MS = 30;
/** Keys stay pressed this long after release (LegacyHitExplosion.FADE_IN_DURATION). */
const KEY_RELEASE_DELAY_MS = 80;
/** Stage light fade and squash after a release (LegacyColumnBackground). */
const STAGE_LIGHT_RELEASE_MS = 250;
/** Hit lighting: in over 80 ms, out over 120 (LegacyHitExplosion.Animate). */
const LIGHTING_IN_MS = 80;
const LIGHTING_OUT_MS = 120;
/** LegacyHitTarget draws the stage hint 0.9 * 1.6025 times its sprite height. */
const HINT_HEIGHT_SCALE = 0.9 * 1.6025;
/** LegacyStageBackground narrows column lines to 74% of their width. */
const COLUMN_LINE_SCALE = 0.74;
/** Hold note heads and tails turn this grey once the hold is lost (Colour4.DarkGray). */
const DIMMED = 169;

type ColumnRuntime = {
  pressed: boolean;
  pressedAt: number;
  releasedAt: number;
  holding: boolean;
  holdStartedAt: number;
  holdEndedAt: number;
  hitAt: number;
};

export type HoldDrawState = {
  column: number;
  /** Where the head's time is on screen (pinned to the judgement line while held). */
  headY: number;
  /** Where the tail's time is on screen. */
  tailY: number;
  /** Held right now: the body animates and the head stays on the line. */
  holding: boolean;
  /** The hold was missed or let go; osu! greys it out. */
  dimmed: boolean;
};

function frameOf(frames: readonly TextureRef[], elapsed: number, frameLength: number, loop: boolean): TextureRef | null {
  if (!frames.length) return null;
  if (frames.length === 1 || frameLength <= 0) return frames[0];
  const index = Math.floor(Math.max(0, elapsed) / frameLength);
  return frames[loop ? index % frames.length : Math.min(index, frames.length - 1)];
}

/**
 * Rounds x positions to whole device pixels. Columns, keys and lights sit
 * edge to edge; left at fractional positions, both neighbours are
 * antialiased at the shared edge and the background shows through a seam.
 */
function pixelSnapper(ctx: CanvasRenderingContext2D): (value: number) => number {
  const transform = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  const scale = transform ? Math.hypot(transform.a, transform.b) || 1 : 1;
  return (value) => Math.round(value * scale) / scale;
}

/** One-shot lighting frame length: the animation spans 170 ms, at most 60 fps. */
function lightingFrameLength(frames: number): number {
  return frames > 0 ? Math.max(SIXTY_FPS, 170 / frames) : SIXTY_FPS;
}

export class ManiaSkinRenderer {
  readonly assets: ManiaSkinAssets;
  private readonly textures: SkinTextureStore;
  private readonly runtime: ColumnRuntime[];
  private patterns = new WeakMap<CanvasImageSource, CanvasPattern>();
  private patternContext: CanvasRenderingContext2D | null = null;
  readonly ready: Promise<void>;

  constructor(assets: ManiaSkinAssets, textures: SkinTextureStore) {
    this.assets = assets;
    this.textures = textures;
    this.runtime = assets.columns.map(() => ({
      pressed: false,
      pressedAt: -Infinity,
      releasedAt: -Infinity,
      holding: false,
      holdStartedAt: -Infinity,
      holdEndedAt: -Infinity,
      hitAt: -Infinity,
    }));
    this.ready = textures.loadAll(maniaTextureRefs(assets));
  }

  get config() {
    return this.assets.config;
  }

  private tex(ref: TextureRef | null | undefined): SkinTexture | null {
    return this.textures.get(ref);
  }

  // --- input -------------------------------------------------------------

  /** Feeds which columns' keys are down, once a frame before drawing. */
  updatePressed(now: number, pressed: (column: number) => boolean): void {
    for (let c = 0; c < this.runtime.length; c++) {
      const state = this.runtime[c];
      const down = pressed(c);
      if (down === state.pressed) continue;
      state.pressed = down;
      if (down) state.pressedAt = now;
      else state.releasedAt = now;
    }
  }

  /** Feeds which columns hold a long note right now (LightingL, body animation). */
  updateHolding(now: number, holding: (column: number) => boolean): void {
    for (let c = 0; c < this.runtime.length; c++) {
      const state = this.runtime[c];
      const held = holding(c);
      if (held === state.holding) continue;
      state.holding = held;
      if (held) state.holdStartedAt = now;
      else state.holdEndedAt = now;
    }
  }

  /** A note or hold tail was hit in this column: LightingN plays. */
  triggerHit(column: number, now: number): void {
    const state = this.runtime[column];
    if (state) state.hitAt = now;
  }

  /** Forgets presses, holds and lighting, as a restarted run should. */
  resetRuntime(): void {
    for (const state of this.runtime) {
      state.pressed = false;
      state.pressedAt = state.releasedAt = -Infinity;
      state.holding = false;
      state.holdStartedAt = state.holdEndedAt = -Infinity;
      state.hitAt = -Infinity;
    }
  }

  // --- measurements --------------------------------------------------------

  /** The drawn height of a column's note, head or tail at this layout. */
  partHeight(layout: ManiaStageLayout, column: number, part: "note" | "head" | "tail"): number {
    const frames = this.assets.columns[column]?.[part];
    return noteDrawHeight(layout, this.tex(frames?.[0]));
  }

  /**
   * How far a hold's visible art reaches past its end at this layout: the
   * body's half head (see drawHold), or the tail when that is taller and has
   * something to show. A blank tail, like King Fish's transparent 1x1, reaches
   * nowhere. A body tiled from its tail end starts with the texture's top
   * rows there, so a Percy body's empty top (Kaan's) pulls it back.
   */
  holdReach(layout: ManiaStageLayout, column: number): number {
    const assets = this.assets.columns[column];
    const col = layout.columns[column];
    if (!assets || !col) return 0;
    let body = 0;
    const bodyTexture = this.tex(assets.body[0]);
    if (bodyTexture && bodyTexture.pxWidth > 0) {
      body = this.partHeight(layout, column, "head") / 2;
      if ((this.assets.config.noteBodyStyle[column] ?? "repeatBottom") === "repeatBottom") {
        const rowHeight = col.width / bodyTexture.pxWidth;
        body = Math.max(0, body - this.textures.clearRows(bodyTexture) * rowHeight);
      }
    }
    const tail = this.tex(assets.tail[0]);
    const tailH = tail && !this.textures.isBlank(tail) ? noteDrawHeight(layout, tail) : 0;
    return Math.max(body, tailH);
  }

  hasNoteArt(column: number): boolean {
    const c = this.assets.columns[column];
    return !!c && c.note.length > 0;
  }

  hasHoldArt(column: number): boolean {
    const c = this.assets.columns[column];
    return !!c && (c.head.length > 0 || c.body.length > 0);
  }

  hasKeyArt(column: number): boolean {
    return !!this.assets.columns[column]?.key;
  }

  /** Whether the skin brings a stage light (even an invisible one). */
  hasStageLight(): boolean {
    return this.assets.stage.light.length > 0;
  }

  // --- drawing helpers -------------------------------------------------------

  /**
   * A texture filling a box, turned upside down when asked. Upside-down art
   * is mirrored about the box's own middle, so the box stays where it is.
   */
  private drawBox(
    ctx: CanvasRenderingContext2D,
    texture: SkinTexture,
    x: number,
    y: number,
    w: number,
    h: number,
    flipY: boolean,
    source?: CanvasImageSource,
  ): void {
    if (w <= 0 || h <= 0) return;
    if (!flipY) {
      drawTexture(ctx, texture, x, y, w, h, source);
      return;
    }
    ctx.save();
    ctx.translate(0, y + h);
    ctx.scale(1, -1);
    drawTexture(ctx, texture, x, 0, w, h, source);
    ctx.restore();
  }

  private pattern(ctx: CanvasRenderingContext2D, source: CanvasImageSource): CanvasPattern | null {
    if (this.patternContext !== ctx) {
      // Patterns belong to the context that made them.
      this.patternContext = ctx;
      this.patterns = new WeakMap();
    }
    let pattern = this.patterns.get(source) ?? null;
    if (!pattern && typeof ctx.createPattern === "function") {
      try {
        pattern = ctx.createPattern(source, "repeat-y");
      } catch {
        pattern = null;
      }
      if (pattern) this.patterns.set(source, pattern);
    }
    return pattern;
  }

  // --- layers --------------------------------------------------------------

  /**
   * Stage left/right, column backgrounds, column lines and the hit target.
   * `sides: false` leaves out the side art (StageLeft, StageRight).
   */
  drawStageBackground(
    ctx: CanvasRenderingContext2D,
    layout: ManiaStageLayout,
    { sides = true }: { sides?: boolean } = {},
  ): void {
    const { config, stage } = this.assets;
    const height = layout.bottom - layout.top;

    // The side art keeps its own width at the screen's scale and stretches
    // only to the screen's height (LegacyStageBackground). It hangs from the
    // edges of the skin's own stage, so resizing the playfield neither
    // squeezes nor moves it.
    for (const span of sides ? layout.stages : []) {
      const left = this.tex(stage.left);
      if (left) {
        const w = left.width * layout.spriteUnit;
        drawTexture(ctx, left, span.sideLeft - w, layout.top, w, height);
      }
      const right = this.tex(stage.right);
      if (right) {
        const w = right.width * layout.spriteUnit;
        drawTexture(ctx, right, span.sideRight, layout.top, w, height);
      }
    }

    const snap = pixelSnapper(ctx);
    for (let c = 0; c < layout.columns.length; c++) {
      const column = layout.columns[c];
      const colour = config.colours.column[c];
      if (!colour) continue;
      const alpha = doubledAlpha(colour);
      if (alpha <= 0) continue;
      ctx.fillStyle = `rgba(${colour.r}, ${colour.g}, ${colour.b}, ${alpha})`;
      const x0 = snap(column.x);
      ctx.fillRect(x0, layout.top, snap(column.x + column.width) - x0, height);
    }

    // Column lines run from the far edge to the judgement line.
    const lineColour = config.colours.columnLine;
    const lineAlpha = doubledAlpha(lineColour);
    if (lineAlpha > 0) {
      ctx.fillStyle = `rgba(${lineColour.r}, ${lineColour.g}, ${lineColour.b}, ${lineAlpha})`;
      const y0 = layout.upsideDown ? layout.hitY : layout.top;
      const y1 = layout.upsideDown ? layout.bottom : layout.hitY;
      for (let c = 0; c < layout.columns.length; c++) {
        const column = layout.columns[c];
        const last = c === layout.columns.length - 1;
        const leftWidth = (config.columnLineWidth[c] ?? 0) * COLUMN_LINE_SCALE * layout.columnSpriteUnit;
        const rightWidth = (config.columnLineWidth[c + 1] ?? 0) * COLUMN_LINE_SCALE * layout.columnSpriteUnit;
        if (leftWidth > 0) ctx.fillRect(column.x, y0, leftWidth, y1 - y0);
        // Lines on both sides of each column arrived with skin version 2.4.
        if (rightWidth > 0 && (config.version >= 2.4 || last)) {
          ctx.fillRect(column.x + column.width, y0, rightWidth, y1 - y0);
        }
      }
    }

    // The hit target: stage hint stretched over the stage, centred on the line.
    const hint = this.tex(stage.hint);
    for (const span of layout.stages) {
      if (hint) {
        const h = hint.height * layout.columnSpriteUnit * HINT_HEIGHT_SCALE;
        this.drawBox(ctx, hint, span.left, layout.hitY - h / 2, span.right - span.left, h, layout.upsideDown);
      }
      if (config.judgementLine) {
        const colour = disallowZeroAlpha(config.colours.judgementLine);
        ctx.fillStyle = cssColour(colour, 0.9);
        const h = Math.max(1, layout.columnSpriteUnit);
        ctx.fillRect(span.left, layout.upsideDown ? layout.hitY - h : layout.hitY, span.right - span.left, h);
      }
    }
  }

  /** A bar line at a measure's time (LegacyBarLine). */
  drawBarline(ctx: CanvasRenderingContext2D, layout: ManiaStageLayout, y: number): void {
    const { config } = this.assets;
    const h = config.barlineHeight * layout.columnSpriteUnit;
    if (h <= 0 || config.colours.barline.a === 0) return;
    ctx.fillStyle = cssColour(config.colours.barline);
    for (const span of layout.stages) {
      ctx.fillRect(span.left, layout.upsideDown ? y : y - h, span.right - span.left, h);
    }
  }

  /**
   * The stage light over each pressed column (mania-stage-light), tinted
   * with ColourLight and hanging from LightPosition. On release it fades and
   * squashes towards its anchor.
   */
  drawStageLights(ctx: CanvasRenderingContext2D, layout: ManiaStageLayout, now: number): void {
    const { stage, config } = this.assets;
    if (!stage.light.length) return;
    const frameLength = 1000 / Math.max(1, config.lightFramePerSecond);
    for (let c = 0; c < layout.columns.length; c++) {
      const state = this.runtime[c];
      if (!state) continue;
      let alpha = 1;
      let squash = 1;
      if (!state.pressed) {
        const since = now - state.releasedAt;
        if (!(since >= 0 && since < STAGE_LIGHT_RELEASE_MS)) continue;
        alpha = squash = 1 - since / STAGE_LIGHT_RELEASE_MS;
      }
      const texture = this.tex(frameOf(stage.light, now, frameLength, true));
      if (!texture) continue;
      const column = layout.columns[c];
      const h = texture.height * layout.columnSpriteUnit * squash;
      if (h <= 0) continue;
      const colour = disallowZeroAlpha(config.colours.light[c] ?? { r: 255, g: 255, b: 255, a: 255 });
      const tinted = this.textures.tinted(texture, colour.r, colour.g, colour.b);
      ctx.save();
      ctx.globalAlpha *= alpha * (colour.a / 255);
      const y = layout.upsideDown ? layout.lightY : layout.lightY - h;
      const snap = pixelSnapper(ctx);
      const x0 = snap(column.x);
      this.drawBox(ctx, texture, x0, y, snap(column.x + column.width) - x0, h, layout.upsideDown, tinted);
      ctx.restore();
    }
  }

  /**
   * The keys, stretched across their column and hanging from the stage's
   * bottom edge at their own height (LegacyKeyArea). Pressed art shows while
   * the key is down and a moment after. The edge is the skin's distance past
   * the judgement line, so the keys follow the line when Cascade moves it.
   */
  drawKeys(ctx: CanvasRenderingContext2D, layout: ManiaStageLayout, now: number): void {
    const { config } = this.assets;
    for (let c = 0; c < layout.columns.length; c++) {
      const assets = this.assets.columns[c];
      const state = this.runtime[c];
      if (!assets) continue;
      const down =
        !!state && (state.pressed || (now - state.releasedAt >= 0 && now - state.releasedAt < KEY_RELEASE_DELAY_MS));
      const texture = this.tex(down ? assets.keyDown : assets.key);
      if (!texture) continue;
      const column = layout.columns[c];
      const h = texture.height * layout.columnSpriteUnit;
      const flip = layout.upsideDown && (down ? config.keyFlip[c]?.down : config.keyFlip[c]?.up) !== false;
      const y = layout.upsideDown ? layout.keyEdgeY : layout.keyEdgeY - h;
      // Keys are placed side by side; whole device pixels keep them seamless.
      const snap = pixelSnapper(ctx);
      const x0 = snap(column.x);
      // Upside down, art that does not flip with the stage stays upright.
      this.drawBox(ctx, texture, x0, y, snap(column.x + column.width) - x0, h, layout.upsideDown && flip);
    }
  }

  /**
   * A note whose time is at `y`: drawn across its column, its bottom on the
   * time (its top when upside down), height scaled from
   * WidthForNoteHeightScale.
   */
  drawNote(ctx: CanvasRenderingContext2D, layout: ManiaStageLayout, column: number, y: number, now: number): boolean {
    const assets = this.assets.columns[column];
    const texture = this.tex(frameOf(assets?.note ?? [], now, SIXTY_FPS, true));
    if (!texture) return false;
    const col = layout.columns[column];
    const h = noteDrawHeight(layout, texture);
    const flip = layout.upsideDown && this.assets.config.noteFlip[column]?.note !== false;
    this.drawBox(ctx, texture, col.x, layout.upsideDown ? y : y - h, col.width, h, flip);
    return true;
  }

  /**
   * A hold note: body, tail, then head on top.
   *
   * The body starts at the head's middle and is exactly as long as the hold,
   * so its far end sits half a head past the release, whatever the tail. That
   * is osu!stable, measured on the stable screenshot in ppy/osu#35502: its
   * 1000 ms holds at speed 8 on a 1440 px screen end 840 px from the head's
   * middle, the distance 1000 ms scrolls, with a transparent 1x1 tail.
   * lazer instead runs the body to the tail's middle (DrawableHoldNote), and
   * a 1x1 tail scaled to a square puts that half a column past the release.
   *
   * The tail sits beyond the end, drawn as the head turned over from skin
   * version 2.5.
   */
  drawHold(ctx: CanvasRenderingContext2D, layout: ManiaStageLayout, hold: HoldDrawState, now: number): boolean {
    const { column } = hold;
    const assets = this.assets.columns[column];
    if (!assets) return false;
    const { config } = this.assets;
    const col = layout.columns[column];
    const up = layout.upsideDown;
    const flips = config.noteFlip[column];
    const head = this.tex(frameOf(assets.head, now, SIXTY_FPS, true));
    const tail = this.tex(frameOf(assets.tail, now, SIXTY_FPS, true));
    const headH = noteDrawHeight(layout, head);
    const tailH = noteDrawHeight(layout, tail);
    if (!head && !assets.body.length) return false;

    const dim = hold.dimmed;
    const tint = (texture: SkinTexture): CanvasImageSource | undefined =>
      dim ? this.textures.tinted(texture, DIMMED, DIMMED, DIMMED) : undefined;

    // Body.
    const bodyFrames = assets.body;
    if (bodyFrames.length) {
      const frame = hold.holding
        ? frameOf(bodyFrames, now - this.runtime[column].holdStartedAt, BODY_FRAME_MS, true)
        : bodyFrames[0];
      const body = this.tex(frame);
      if (body) {
        const headEnd = up ? hold.headY + headH / 2 : hold.headY - headH / 2;
        const tailEnd = up ? hold.tailY + headH / 2 : hold.tailY - headH / 2;
        const length = up ? tailEnd - headEnd : headEnd - tailEnd;
        if (length > 0) {
          ctx.save();
          if (dim) this.applyDim(ctx);
          this.drawBody(ctx, body, config.noteBodyStyle[column] ?? "repeatBottom", col.x, col.width, tailEnd, length, up, up && flips?.body !== false);
          ctx.restore();
        }
      }
    }

    // Tail, beyond the end.
    if (tail && tailH > 0) {
      const mirrored = up && flips?.tail !== false;
      const flip = config.tailFlipped !== mirrored;
      const y = up ? hold.tailY : hold.tailY - tailH;
      this.drawBox(ctx, tail, col.x, y, col.width, tailH, flip, tint(tail));
    }

    // Head, its bottom on the head's time.
    if (head && headH > 0) {
      const flip = up && flips?.head !== false;
      const y = up ? hold.headY : hold.headY - headH;
      this.drawBox(ctx, head, col.x, y, col.width, headH, flip, tint(head));
    }
    return true;
  }

  private applyDim(ctx: CanvasRenderingContext2D): void {
    // A multiply by DarkGray; canvases without filters fall back to fading.
    if (typeof (ctx as { filter?: unknown }).filter === "string") {
      ctx.filter = `brightness(${(DIMMED / 255).toFixed(3)})`;
    } else {
      ctx.globalAlpha *= DIMMED / 255;
    }
  }

  /**
   * The body between its ends. `tailEnd` is where the tail end of the body
   * is on screen and `length` how far it runs towards the head.
   *
   * Tiles keep the texture's aspect at the column's width. Very tall bodies
   * (the "Percy" style) are one tile that never repeats in practice; their
   * transparent top is what moves the visible end of the hold back onto the
   * release time.
   */
  private drawBody(
    ctx: CanvasRenderingContext2D,
    body: SkinTexture,
    style: NoteBodyStyle,
    x: number,
    width: number,
    tailEnd: number,
    length: number,
    upsideDown: boolean,
    flip: boolean,
  ): void {
    // Screen rectangle of the body.
    const top = upsideDown ? tailEnd - length : tailEnd;
    if (style === "stretch") {
      this.drawBox(ctx, body, x, top, width, length, flip);
      return;
    }
    const tile = body.pxWidth > 0 ? (body.pxHeight * width) / body.pxWidth : 0;
    if (tile <= 0) return;
    // Where a tile starts, measured from the tail end towards the head.
    const anchor =
      style === "repeatTop" ? length - tile : style === "repeatTopAndBottom" ? (length - tile) / 2 : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, top, width, length);
    ctx.clip();

    const single = body.strips.length === 1 ? body.strips[0].source : null;
    const pattern = single && typeof DOMMatrix !== "undefined" ? this.pattern(ctx, single) : null;
    if (pattern && tile < length * 4) {
      // One fill for any number of repeats: no seams, no per-tile calls.
      const sx = width / body.pxWidth;
      const sy = tile / body.pxHeight;
      // In local terms the texture's top sits at `anchor` from the tail end;
      // the tail end is at `tailEnd`, towards the head is +y in downscroll.
      const originY = upsideDown ? tailEnd - anchor : tailEnd + anchor;
      const matrix = new DOMMatrix()
        .translate(x, originY)
        .scale(sx, (upsideDown ? -1 : 1) * sy);
      // Upside down without flipping, each repeat is drawn upright.
      const upright = upsideDown && !flip;
      const finalMatrix = upright ? matrix.translate(0, body.pxHeight).scale(1, -1) : matrix;
      pattern.setTransform(finalMatrix);
      ctx.fillStyle = pattern;
      ctx.fillRect(x, top, width, length);
      ctx.restore();
      return;
    }

    // Tile by tile, for tall textures kept in strips.
    const first = Math.floor(-anchor / tile);
    for (let k = first; ; k++) {
      const start = anchor + k * tile;
      if (start >= length) break;
      const end = start + tile;
      const visibleStart = Math.max(0, start);
      const visibleEnd = Math.min(length, end);
      if (visibleEnd <= visibleStart) continue;
      const rowStart = ((visibleStart - start) / tile) * body.pxHeight;
      const rowEnd = ((visibleEnd - start) / tile) * body.pxHeight;
      const segment = visibleEnd - visibleStart;
      if (!upsideDown) {
        drawTextureRegion(ctx, body, 0, rowStart, body.pxWidth, rowEnd - rowStart, x, tailEnd + visibleStart, width, segment);
      } else {
        const screenBottom = tailEnd - visibleStart;
        ctx.save();
        if (flip) {
          ctx.translate(0, screenBottom);
          ctx.scale(1, -1);
          drawTextureRegion(ctx, body, 0, rowStart, body.pxWidth, rowEnd - rowStart, x, 0, width, segment);
        } else {
          drawTextureRegion(ctx, body, 0, rowStart, body.pxWidth, rowEnd - rowStart, x, screenBottom - segment, width, segment);
        }
        ctx.restore();
      }
      if (k - first > 4096) break;
    }
    ctx.restore();
  }

  /**
   * Hit lighting on the judgement line: LightingN after a hit, LightingL
   * while a hold is held. Both draw additively, centred on the column.
   */
  drawLighting(ctx: CanvasRenderingContext2D, layout: ManiaStageLayout, now: number): void {
    const { stage, config } = this.assets;
    if (!stage.lightingN.length && !stage.lightingL.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let c = 0; c < layout.columns.length; c++) {
      const state = this.runtime[c];
      const col = layout.columns[c];
      if (!state || !col) continue;
      const centreX = col.x + col.width / 2;

      // LightingL: in while held, out after release.
      if (stage.lightingL.length) {
        let alpha = 0;
        if (state.holding) alpha = Math.min(1, (now - state.holdStartedAt) / LIGHTING_IN_MS);
        else {
          const since = now - state.holdEndedAt;
          if (since >= 0 && since < LIGHTING_OUT_MS) alpha = 1 - since / LIGHTING_OUT_MS;
        }
        if (alpha > 0) {
          const frame = frameOf(stage.lightingL, now - state.holdStartedAt, lightingFrameLength(stage.lightingL.length), true);
          const scale = this.lightingScale(c, config.lightingLWidth);
          this.drawCentred(ctx, this.tex(frame), centreX, layout.hitY, layout.columnSpriteUnit * scale, alpha, layout.upsideDown);
        }
      }

      // LightingN: a one-shot after each hit.
      if (stage.lightingN.length) {
        const since = now - state.hitAt;
        if (since >= 0 && since < LIGHTING_IN_MS + LIGHTING_OUT_MS) {
          const alpha = since < LIGHTING_IN_MS ? since / LIGHTING_IN_MS : 1 - (since - LIGHTING_IN_MS) / LIGHTING_OUT_MS;
          const frame = frameOf(stage.lightingN, since, lightingFrameLength(stage.lightingN.length), false);
          const scale = this.lightingScale(c, config.lightingNWidth);
          this.drawCentred(ctx, this.tex(frame), centreX, layout.hitY, layout.columnSpriteUnit * scale, alpha, layout.upsideDown);
        }
      }
    }
    ctx.restore();
  }

  /**
   * LightingNWidth/LightingLWidth over the default column width, or the
   * column's own width when unset; skins older than 2.5 draw lighting at its
   * own size (LegacySkin's ExplosionScale lookup).
   */
  private lightingScale(column: number, widths: number[]): number {
    const { config } = this.assets;
    if (config.version < 2.5) return 1;
    const width = widths[column] || config.columnWidth[column] || 30;
    return width / 30;
  }

  private drawCentred(
    ctx: CanvasRenderingContext2D,
    texture: SkinTexture | null,
    cx: number,
    cy: number,
    scale: number,
    alpha: number,
    flip: boolean,
  ): void {
    if (!texture) return;
    const w = texture.width * scale;
    const h = texture.height * scale;
    ctx.globalAlpha = alpha;
    this.drawBox(ctx, texture, cx - w / 2, cy - h / 2, w, h, flip);
    ctx.globalAlpha = 1;
  }

  /**
   * The stage bottom: drawn at its own size for a 480-tall stage (1.6 times
   * other sprites), centred on the stage and hanging from the screen's bottom
   * edge, over the notes. Skins use it for frames and for lane covers, so it
   * belongs to the screen: resizing the playfield neither moves nor scales it.
   */
  drawStageForeground(ctx: CanvasRenderingContext2D, layout: ManiaStageLayout, now: number): void {
    const texture = this.tex(frameOf(this.assets.stage.bottom, now, SIXTY_FPS, true));
    if (!texture) return;
    const w = texture.width * layout.unit;
    const h = texture.height * layout.unit;
    for (const span of layout.stages) this.drawStageBottom(ctx, layout, span, texture, w, h);
  }

  private drawStageBottom(
    ctx: CanvasRenderingContext2D,
    layout: ManiaStageLayout,
    span: StageSpan,
    texture: SkinTexture,
    w: number,
    h: number,
  ): void {
    const x = (span.left + span.right) / 2 - w / 2;
    const y = layout.upsideDown ? layout.edgeY : layout.edgeY - h;
    this.drawBox(ctx, texture, x, y, w, h, layout.upsideDown);
  }
}
