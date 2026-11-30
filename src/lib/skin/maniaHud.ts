import type { HitResult, PlaytestState } from "../playtestJudgements";
import type { TextureRef } from "./assets";
import { drawFontLayout, layoutFontText } from "./fontText";
import type { ManiaJudgementKey, ManiaSkinAssets } from "./maniaAssets";
import type { ManiaStageLayout } from "./layout";
import { drawTexture, type SkinTexture, type SkinTextureStore } from "./textures";
import { rankingAccuracyText, rankingScoreText } from "./results";

/**
 * The gameplay HUD a skin draws in osu!mania: the hit burst, the combo
 * counter, score and accuracy in the top-right corner and the health bar on
 * the stage's right. Drawn on the playfield canvas so judgements never cost a
 * React render, with osu!'s timings (LegacyManiaJudgementPiece,
 * LegacyManiaComboCounter, LegacyScoreCounter, LegacyAccuracyCounter).
 */

const JUDGEMENT_FRAME_MS = 1000 / 20;
const JUDGEMENT_LIFETIME_MS = 220;
const COMBO_BOUNCE_MS = 300;
const COMBO_BREAK_MS = 200;
const SCORE_ROLL_MS = 1000;

const JUDGEMENT_ASSET: Record<HitResult["judgement"], ManiaJudgementKey> = {
  max: "300g",
  "300": "300",
  "200": "200",
  "100": "100",
  "50": "50",
  miss: "0",
};

function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function easeIn(t: number): number {
  return t * t;
}

/** The hit burst's scale over its life, as LegacyManiaJudgementPiece animates a hit. */
function hitScale(age: number): number {
  if (age < 40) return 0.8 + 0.2 * (age / 40);
  if (age < 80) return 0.85 - 0.15 * ((age - 40) / 40);
  if (age < 180) return 0.7;
  return 0.7 - 0.3 * easeIn(Math.min(1, (age - 180) / 40));
}

function judgementAlpha(age: number): number {
  if (age < 20) return easeOut(age / 20);
  if (age < 180) return 1;
  return Math.max(0, 1 - easeIn((age - 180) / 40));
}

/** A HUD-editor placement: an offset in CSS px and a size, around the element's centre. */
export type HudPlacementLike = { x: number; y: number; scale: number };
const NO_PLACEMENT: HudPlacementLike = { x: 0, y: 0, scale: 1 };

export type HudBox = { x: number; y: number; width: number; height: number };

function applyPlacement(ctx: CanvasRenderingContext2D, cx: number, cy: number, p: HudPlacementLike): void {
  if (p.x === 0 && p.y === 0 && p.scale === 1) return;
  ctx.translate(cx + p.x, cy + p.y);
  ctx.scale(p.scale, p.scale);
  ctx.translate(-cx, -cy);
}

export type HudInput = {
  state: PlaytestState;
  /** Whether any hold is held right now: the combo takes ColourHold. */
  holding: boolean;
  /** Which stage a judgement belongs to, for split stages with SeparateScore. */
  stageOf?: (column: number) => number;
};

export class ManiaSkinHud {
  private lastJudged = -1;
  private judgement: { key: ManiaJudgementKey; at: number; rotation: number; column: number } | null = null;
  private combo = 0;
  private comboChangedAt = -Infinity;
  private broken: { value: number; at: number } | null = null;
  private shownScore = 0;
  private scoreFrom = 0;
  private scoreTarget = 0;
  private scoreChangedAt = -Infinity;
  private shownHealth = 1;
  private lastFrame = -1;
  /**
   * For the HUD editor: while nothing live is showing, draw a sample combo
   * and hit burst so there is something to place and size.
   */
  preview = false;

  constructor(
    private readonly assets: ManiaSkinAssets,
    private readonly textures: SkinTextureStore,
  ) {}

  reset(): void {
    this.lastJudged = -1;
    this.judgement = null;
    this.combo = 0;
    this.broken = null;
    this.shownScore = this.scoreFrom = this.scoreTarget = 0;
    this.shownHealth = 1;
  }

  private tex(ref: TextureRef | null | undefined): SkinTexture | null {
    return this.textures.get(ref);
  }

  /** Picks up what changed in the score since the last frame. */
  update(now: number, input: HudInput): void {
    const { state } = input;
    const judged = state.judgedCount ?? 0;
    if (this.lastJudged < 0 || judged < this.lastJudged) {
      // First frame of a run, or a restart: nothing to animate yet.
      this.lastJudged = judged;
      this.combo = state.combo;
      this.scoreTarget = this.shownScore = state.score;
      this.judgement = null;
    }
    if (judged > this.lastJudged) {
      const latest = state.hitResults[state.hitResults.length - 1];
      if (latest) {
        this.judgement = {
          key: JUDGEMENT_ASSET[latest.judgement],
          at: now,
          // A miss tilts by up to 5.73 degrees either way.
          rotation: latest.judgement === "miss" ? ((Math.random() * 2 - 1) * 5.73 * Math.PI) / 180 : 0,
          column: latest.column,
        };
      }
      this.lastJudged = judged;
    }
    if (state.combo !== this.combo) {
      if (state.combo === 0 && this.combo > 0) this.broken = { value: this.combo, at: now };
      else if (state.combo > this.combo) this.comboChangedAt = now;
      this.combo = state.combo;
    }
    if (state.score !== this.scoreTarget) {
      this.scoreFrom = this.shownScore;
      this.scoreTarget = state.score;
      this.scoreChangedAt = now;
    }
    const rollT = Math.min(1, (now - this.scoreChangedAt) / SCORE_ROLL_MS);
    this.shownScore = this.scoreFrom + (this.scoreTarget - this.scoreFrom) * easeOut(rollT);
    // The health bar eases towards its value (LegacyHealthDisplay, OutQuint over 200 ms).
    const dt = this.lastFrame < 0 ? 16 : Math.min(200, Math.max(0, now - this.lastFrame));
    const health = state.currentHealth ?? 1;
    this.shownHealth += (health - this.shownHealth) * Math.min(1, 1 - Math.pow(1 - dt / 200, 5));
    this.lastFrame = now;
  }

  /** Where the hit burst sits before any HUD-editor placement. */
  judgementBox(layout: ManiaStageLayout, stageOf?: (column: number) => number): HudBox | null {
    // Sized from 300g whatever was hit last, so the handle holds still.
    const texture = this.tex(this.assets.judgements["300g"][0]);
    const column = this.judgement?.column ?? 0;
    const span =
      layout.stages[this.assets.config.separateScore && stageOf ? stageOf(column) : 0] ?? layout.stages[0];
    if (!texture || !span) return null;
    const w = texture.width * layout.spriteUnit;
    const h = texture.height * layout.spriteUnit;
    const cx = (span.left + span.right) / 2;
    return { x: cx - w / 2, y: layout.scoreY - h / 2, width: w, height: h };
  }

  /** The hit burst, centred on the stage at ScorePosition. */
  drawJudgement(
    ctx: CanvasRenderingContext2D,
    layout: ManiaStageLayout,
    now: number,
    stageOf?: (column: number) => number,
    placement: HudPlacementLike = NO_PLACEMENT,
  ): boolean {
    const j = this.judgement;
    const age = j ? now - j.at : -1;
    if (!j || age < 0 || age >= JUDGEMENT_LIFETIME_MS) {
      return this.preview ? this.drawSampleJudgement(ctx, layout, stageOf, placement) : false;
    }
    const frames = this.assets.judgements[j.key];
    if (!frames.length) return false;
    const index = Math.floor(age / JUDGEMENT_FRAME_MS) % frames.length;
    const texture = this.tex(frames[index]);
    if (!texture) return false;
    const span = layout.stages[this.assets.config.separateScore && stageOf ? stageOf(j.column) : 0] ?? layout.stages[0];
    if (!span) return false;
    const cx = (span.left + span.right) / 2;
    const cy = layout.scoreY;
    const miss = j.key === "0";
    const scale = miss ? 1 + 0.2 * (1 - easeOut(Math.min(1, age / 100))) : hitScale(age);
    const rotation = miss ? j.rotation * easeOut(Math.min(1, age / 100)) : 0;
    const w = texture.width * layout.spriteUnit * scale;
    const h = texture.height * layout.spriteUnit * scale;
    ctx.save();
    applyPlacement(ctx, cx, cy, placement);
    ctx.globalAlpha *= judgementAlpha(age);
    ctx.translate(cx, cy);
    if (rotation) ctx.rotate(rotation);
    drawTexture(ctx, texture, -w / 2, -h / 2, w, h);
    ctx.restore();
    return true;
  }

  /** A still 300g where the hit burst shows, for the HUD editor. */
  private drawSampleJudgement(
    ctx: CanvasRenderingContext2D,
    layout: ManiaStageLayout,
    stageOf: ((column: number) => number) | undefined,
    placement: HudPlacementLike,
  ): boolean {
    const texture = this.tex(this.assets.judgements["300g"][0]);
    const span = layout.stages[this.assets.config.separateScore && stageOf ? stageOf(0) : 0] ?? layout.stages[0];
    if (!texture || !span) return false;
    const w = texture.width * layout.spriteUnit;
    const h = texture.height * layout.spriteUnit;
    const cx = (span.left + span.right) / 2;
    const cy = layout.scoreY;
    ctx.save();
    applyPlacement(ctx, cx, cy, placement);
    drawTexture(ctx, texture, cx - w / 2, cy - h / 2, w, h);
    ctx.restore();
    return true;
  }

  /** Where the combo counter sits before any HUD-editor placement. */
  comboBox(layout: ManiaStageLayout): HudBox | null {
    const text = layoutFontText(this.textures, this.assets.comboFont, String(this.combo > 0 ? this.combo : 100));
    if (!text) return null;
    const w = text.width * layout.spriteUnit;
    const h = text.height * layout.spriteUnit;
    const cx = (layout.left + layout.right) / 2;
    return { x: cx - w / 2, y: layout.comboY - h / 2, width: w, height: h };
  }

  /**
   * The combo counter, centred on the stage at ComboPosition. It springs
   * taller as it counts up, takes ColourHold while a hold is held, and bursts
   * outwards in ColourBreak when broken.
   */
  drawCombo(
    ctx: CanvasRenderingContext2D,
    layout: ManiaStageLayout,
    now: number,
    holding: boolean,
    placement: HudPlacementLike = NO_PLACEMENT,
  ): boolean {
    const font = this.assets.comboFont;
    const cx = (layout.left + layout.right) / 2;
    const cy = layout.comboY;
    const unit = layout.spriteUnit;
    let drew = false;
    ctx.save();
    applyPlacement(ctx, cx, cy, placement);

    if (this.broken) {
      const age = now - this.broken.at;
      if (age >= 0 && age < COMBO_BREAK_MS) {
        const text = layoutFontText(this.textures, font, String(this.broken.value));
        if (text) {
          const t = age / COMBO_BREAK_MS;
          const scale = 1 + 3 * t;
          const colour = this.assets.config.colours.break;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha *= 0.8 * (1 - t);
          drawFontLayout(
            ctx,
            text,
            cx - (text.width * unit * scale) / 2,
            cy - (text.height * unit * scale) / 2,
            unit * scale,
            unit * scale,
            (texture) => this.textures.tinted(texture, colour.r, colour.g, colour.b),
          );
          ctx.restore();
          drew = true;
        }
      } else if (age >= COMBO_BREAK_MS) {
        this.broken = null;
      }
    }

    const shown = this.combo > 0 ? this.combo : this.preview && !this.broken ? 100 : 0;
    if (shown > 0) {
      const text = layoutFontText(this.textures, font, String(shown));
      if (text) {
        const bounce = Math.min(1, (now - this.comboChangedAt) / COMBO_BOUNCE_MS);
        const scaleY = 1 + 0.4 * (1 - easeOut(bounce));
        const colour = holding ? this.assets.config.colours.hold : null;
        ctx.save();
        if (colour && colour.a < 255) ctx.globalAlpha *= colour.a / 255;
        drawFontLayout(
          ctx,
          text,
          cx - (text.width * unit) / 2,
          cy - (text.height * unit * scaleY) / 2,
          unit,
          unit * scaleY,
          colour ? (texture) => this.textures.tinted(texture, colour.r, colour.g, colour.b) : undefined,
        );
        ctx.restore();
        drew = true;
      }
    }
    ctx.restore();
    return drew;
  }

  /** Score and accuracy as laid out in the top-right corner, before placement. */
  private scoreLayout(viewWidth: number, viewHeight: number, accuracy: number) {
    const font = this.assets.scoreFont;
    const unit = viewHeight / 768;
    const score = layoutFontText(this.textures, font, rankingScoreText(this.shownScore), { fixedWidth: true });
    if (!score) return null;
    const scoreScale = 0.96 * unit;
    const scoreX = viewWidth - 10 * unit - score.width * scoreScale;
    const scoreBottom = score.height * scoreScale;
    const acc = layoutFontText(this.textures, font, rankingAccuracyText(accuracy), { fixedWidth: true });
    const accScale = 0.6 * 0.96 * unit;
    const accTop = scoreBottom + 9 * unit;
    const accX = acc ? viewWidth - 17 * unit - acc.width * accScale : scoreX;
    const left = Math.min(scoreX, accX);
    const bottom = acc ? accTop + acc.height * accScale : scoreBottom;
    return {
      score,
      scoreScale,
      scoreX,
      acc,
      accScale,
      accTop,
      accX,
      box: { x: left, y: 0, width: viewWidth - 10 * unit - left, height: bottom },
    };
  }

  /** Where score and accuracy sit before any HUD-editor placement. */
  scoreBox(viewWidth: number, viewHeight: number, accuracy: number): HudBox | null {
    return this.scoreLayout(viewWidth, viewHeight, accuracy)?.box ?? null;
  }

  /**
   * Score and accuracy in the top-right corner (LegacyScoreCounter at 0.96,
   * LegacyAccuracyCounter at 0.6 of that just below it), set in the score
   * font with fixed-width digits.
   */
  drawScore(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    accuracy: number,
    placement: HudPlacementLike = NO_PLACEMENT,
  ): boolean {
    const laid = this.scoreLayout(viewWidth, viewHeight, accuracy);
    if (!laid) return false;
    const { box } = laid;
    ctx.save();
    applyPlacement(ctx, box.x + box.width / 2, box.y + box.height / 2, placement);
    drawFontLayout(ctx, laid.score, laid.scoreX, 0, laid.scoreScale);
    if (laid.acc) drawFontLayout(ctx, laid.acc, laid.accX, laid.accTop, laid.accScale);
    ctx.restore();
    return true;
  }

  /**
   * The health bar, turned a quarter anticlockwise at 0.7 of its size and
   * standing against the stage's bottom-right corner, as osu!mania shows it.
   */
  drawHealth(ctx: CanvasRenderingContext2D, layout: ManiaStageLayout): void {
    const { scorebar } = this.assets;
    const bg = this.tex(scorebar.bg);
    if (!bg) return;
    const scale = layout.spriteUnit * 0.7;
    const marker = !!scorebar.marker;
    ctx.save();
    ctx.translate(layout.right + layout.spriteUnit, layout.bottom);
    ctx.rotate(-Math.PI / 2);
    drawTexture(ctx, bg, 0, 0, bg.width * scale, bg.height * scale);
    const fill = this.tex(scorebar.colour[0]);
    if (fill) {
      const [fx, fy] = marker ? [12, 12] : [5, 16];
      const visible = Math.max(0, Math.min(1, this.shownHealth));
      const sourceWidth = fill.pxWidth * visible;
      if (sourceWidth > 0) {
        ctx.drawImage(
          fill.strips[0].source,
          0,
          0,
          sourceWidth,
          fill.pxHeight,
          fx * scale,
          fy * scale,
          fill.width * visible * scale,
          fill.height * scale,
        );
      }
    }
    ctx.restore();
  }
}
