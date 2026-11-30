import { HITSOUND_WHISTLE, HITSOUND_FINISH, HITSOUND_CLAP, type ManiaNote } from "../../types";
import { FONT_STACK as CANVAS_FONT_STACK } from "../../lib/fontStack";

/**
 * Canvas drawing for the editor's playfield: its own notes' height, hitsound
 * letters, long note handles, the receptor glow and the rectangle maths the
 * selection box uses. Skins are drawn by lib/skin. Nothing here holds editor
 * state.
 */

/** An unskinned note's height in editor pixels, before the note height setting. */
export const NOTE_HEIGHT = 16;

export function hitsoundOf(n: {
  hitSound?: number;
  sampleSet?: number;
  additionSet?: number;
  sampleIndex?: number;
  sampleVolume?: number;
  sampleFile?: string;
}): Partial<ManiaNote> {
  return {
    hitSound: n.hitSound,
    sampleSet: n.sampleSet,
    additionSet: n.additionSet,
    sampleIndex: n.sampleIndex,
    sampleVolume: n.sampleVolume,
    sampleFile: n.sampleFile,
  };
}

export function hitsoundLabel(hitSound: number | undefined): string {
  if (!hitSound) return "";
  let s = "";
  if (hitSound & HITSOUND_WHISTLE) s += "W";
  if (hitSound & HITSOUND_FINISH) s += "F";
  if (hitSound & HITSOUND_CLAP) s += "C";
  return s;
}

export function drawHitsoundLetters(
  ctx: CanvasRenderingContext2D,
  hitSound: number | undefined,
  cx: number,
  cy: number,
) {
  const label = hitsoundLabel(hitSound);
  if (!label) return;
  ctx.save();
  ctx.font = `700 8px ${CANVAS_FONT_STACK}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.strokeText(label, cx, cy);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, cx, cy);
  ctx.restore();
}

export type CanvasRect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export function normalizeRect(x1: number, y1: number, x2: number, y2: number): CanvasRect {
  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  return {
    x,
    y,
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

export function rectIntersects(a: CanvasRect, b: CanvasRect): boolean {
  return (
    a.x <= b.x + b.w &&
    a.x + a.w >= b.x &&
    a.y <= b.y + b.h &&
    a.y + a.h >= b.y
  );
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * The editor's handle on a long note's logical end: a bar across the lane,
 * outlined in black so it reads on any skin, including ones whose tail is
 * invisible or the colour of the background. The editor only, never playtest.
 */
export function drawTailHandle(
  ctx: CanvasRenderingContext2D,
  x: number,
  yEnd: number,
  laneWidth: number,
  active: boolean,
) {
  const w = Math.max(10, laneWidth - 14);
  const h = 4;
  const left = x + (laneWidth - w) / 2;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  roundRect(ctx, left - 1.5, yEnd - h / 2 - 1.5, w + 3, h + 3, 3.5);
  ctx.fill();
  ctx.fillStyle = active ? "rgba(255,214,102,1)" : "rgba(255,255,255,0.92)";
  roundRect(ctx, left, yEnd - h / 2, w, h, 2);
  ctx.fill();
  ctx.restore();
}

/** The end time beside a long note while its end is being dragged. */
export function drawTailTimeLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  yEnd: number,
  text: string,
) {
  ctx.save();
  ctx.font = `600 11px ${CANVAS_FONT_STACK}`;
  ctx.textBaseline = "middle";
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = "rgba(10,12,18,0.88)";
  roundRect(ctx, x, yEnd - 9, w, 18, 5);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,214,102,0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "rgba(255,231,163,1)";
  ctx.fillText(text, x + 6, yEnd + 0.5);
  ctx.restore();
}

export const LANE_FLASH_MS = 800;

/**
 * How lit a flashed lane is, 0 to 1: bright at once, dark, bright again a
 * little softer, then out. With reduced motion it simply fades.
 */
export function laneFlashStrength(elapsed: number, reduced: boolean): number {
  if (elapsed < 0 || elapsed >= LANE_FLASH_MS) return 0;
  const p = elapsed / LANE_FLASH_MS;
  if (reduced) return 1 - p;
  return Math.cos(1.5 * Math.PI * p) ** 2 * (1 - 0.4 * p);
}

export function drawReceptorGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  lineY: number,
  laneWidth: number,
  canvasHeight: number,
  color: string,
  intensity = 1,
  up = false,
) {
  const h = up ? lineY : canvasHeight - lineY;
  if (h <= 0 || intensity <= 0) return;
  const farY = up ? lineY - h : lineY + h;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.55 * intensity;
  const grad = ctx.createLinearGradient(0, lineY, 0, farY);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "transparent");
  ctx.fillStyle = grad;
  ctx.fillRect(x, Math.min(lineY, farY), laneWidth, h);
  ctx.restore();
}

export function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const w = img instanceof HTMLVideoElement ? img.videoWidth : img.width;
  const h = img instanceof HTMLVideoElement ? img.videoHeight : img.height;
  const ir = w / h;
  const r = dw / dh;
  let sw = w;
  let sh = h;
  if (ir > r) {
    sw = h * r;
  } else {
    sh = w / r;
  }
  const sx = (w - sw) / 2;
  const sy = (h - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}
