import type { SkinFiles, TextureRef } from "./assets";

/**
 * Decoded skin images, ready for a canvas.
 *
 * Images are decoded once per skin with createImageBitmap, which keeps the
 * PNG's alpha exactly as stored and premultiplies it the way the canvas
 * expects, so a transparent pixel stays transparent from file to screen. A
 * fully transparent or 1x1 image is a real texture like any other: osu!
 * draws it, and since it has nothing to show, nothing appears.
 *
 * Hold bodies are routinely tens of thousands of pixels tall (32767 and 40000
 * are common, see NoteBodyStyle). A GPU canvas cannot hold a texture that
 * size in one piece, and browsers disagree on what happens when asked to:
 * some draw nothing. Tall images are therefore kept as strips no taller than
 * STRIP_HEIGHT and drawn piece by piece.
 */

/** The tallest piece of a texture kept in one bitmap. */
export const STRIP_HEIGHT = 4096;

export type TextureStrip = { y: number; height: number; source: CanvasImageSource };

export type SkinTexture = {
  ref: TextureRef;
  /** The image in strips from the top; one strip for ordinary images. */
  strips: TextureStrip[];
  pxWidth: number;
  pxHeight: number;
  /** Width in osu!'s 768-tall units: pixels over density. */
  width: number;
  height: number;
};

/** Turns a file into one or more bitmaps. Swappable for tests. */
export type TextureDecoder = (blob: Blob) => Promise<{
  width: number;
  height: number;
  crop(y: number, height: number): Promise<CanvasImageSource>;
  close(): void;
}>;

export const defaultDecoder: TextureDecoder = async (blob) => {
  const bitmap = await createImageBitmap(blob);
  return {
    width: bitmap.width,
    height: bitmap.height,
    crop: async (y, height) =>
      y === 0 && height === bitmap.height
        ? bitmap
        : await createImageBitmap(bitmap, 0, y, bitmap.width, height),
    close: () => bitmap.close(),
  };
};

function closeSource(source: CanvasImageSource): void {
  if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) source.close();
}

/**
 * How many rows at the top of a texture are fully transparent, as far as it
 * was read, or null when its pixels cannot be read. A blank image gives its
 * whole height. Swappable for tests, whose stand-in bitmaps carry no pixels.
 */
export type ClearRowsProbe = (texture: SkinTexture) => number | null;

/** The most pixels read from one texture when looking for its first visible row. */
const PROBE_MAX_PIXELS = 1 << 20;

/** Reads the texture's alpha back from a canvas, from the top of its first strip. */
export const canvasClearRowsProbe: ClearRowsProbe = (texture) => {
  const strip = texture.strips[0];
  const width = texture.pxWidth;
  if (!strip || width <= 0) return null;
  const rows = Math.min(strip.height, Math.floor(PROBE_MAX_PIXELS / width));
  if (rows <= 0) return null;
  try {
    let ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;
    if (typeof OffscreenCanvas !== "undefined") {
      ctx = new OffscreenCanvas(width, rows).getContext("2d", { willReadFrequently: true });
    } else if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = rows;
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    }
    if (!ctx) return null;
    ctx.drawImage(strip.source, 0, 0, width, rows, 0, 0, width, rows);
    const data = ctx.getImageData(0, 0, width, rows).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] !== 0) return Math.floor((i - 3) / 4 / width);
    }
    return rows;
  } catch {
    return null;
  }
};

export class SkinTextureStore {
  private readonly loaded = new Map<string, SkinTexture | null>();
  private readonly pending = new Map<string, Promise<SkinTexture | null>>();
  private readonly tints = new Map<string, CanvasImageSource>();
  private readonly stacks = new Map<string, { source: CanvasImageSource; repeats: number }>();
  private readonly clearRowCounts = new Map<string, number>();
  private disposed = false;

  constructor(
    private readonly files: SkinFiles,
    private readonly decode: TextureDecoder = defaultDecoder,
    private readonly probeClearRows: ClearRowsProbe = canvasClearRowsProbe,
  ) {}

  /** The texture if it has finished loading; null while loading or missing. */
  get(ref: TextureRef | null | undefined): SkinTexture | null {
    if (!ref) return null;
    return this.loaded.get(ref.path) ?? null;
  }

  load(ref: TextureRef | null | undefined): Promise<SkinTexture | null> {
    if (!ref || this.disposed) return Promise.resolve(null);
    if (this.loaded.has(ref.path)) return Promise.resolve(this.loaded.get(ref.path) ?? null);
    const existing = this.pending.get(ref.path);
    if (existing) return existing;
    const task = this.decodeRef(ref).then((texture) => {
      this.pending.delete(ref.path);
      if (this.disposed) {
        texture?.strips.forEach((strip) => closeSource(strip.source));
        return null;
      }
      this.loaded.set(ref.path, texture);
      return texture;
    });
    this.pending.set(ref.path, task);
    return task;
  }

  loadAll(refs: Iterable<TextureRef | null | undefined>): Promise<void> {
    const tasks: Promise<unknown>[] = [];
    for (const ref of refs) tasks.push(this.load(ref));
    return Promise.all(tasks).then(() => undefined);
  }

  private async decodeRef(ref: TextureRef): Promise<SkinTexture | null> {
    const source = this.files.source(ref.path);
    if (!source) return null;
    try {
      const blob = await source.blob();
      const image = await this.decode(blob);
      const strips: TextureStrip[] = [];
      try {
        if (image.height <= STRIP_HEIGHT) {
          strips.push({ y: 0, height: image.height, source: await image.crop(0, image.height) });
        } else {
          for (let y = 0; y < image.height; y += STRIP_HEIGHT) {
            const height = Math.min(STRIP_HEIGHT, image.height - y);
            strips.push({ y, height, source: await image.crop(y, height) });
          }
          image.close();
        }
      } catch {
        image.close();
        return null;
      }
      return {
        ref,
        strips,
        pxWidth: image.width,
        pxHeight: image.height,
        width: image.width / ref.density,
        height: image.height / ref.density,
      };
    } catch {
      // A file that is not an image osu! could read is missing as far as
      // drawing goes; the element falls back as if it were absent.
      return null;
    }
  }

  /**
   * The texture multiplied by a colour, as osu! tints a sprite: each channel
   * scaled, alpha untouched. Cached per texture and colour; only sensible for
   * textures that fit in one strip.
   */
  tinted(texture: SkinTexture, r: number, g: number, b: number): CanvasImageSource {
    const base = texture.strips[0]?.source;
    if (!base || (r === 255 && g === 255 && b === 255) || texture.strips.length !== 1) return base;
    const key = `${texture.ref.path}|${r},${g},${b}`;
    const cached = this.tints.get(key);
    if (cached) return cached;
    if (typeof document === "undefined") return base;
    const canvas = document.createElement("canvas");
    canvas.width = texture.pxWidth;
    canvas.height = texture.pxHeight;
    // Kept in main memory like the decoded images it sits beside: a GPU-backed
    // canvas used as a source on another canvas is read back on every draw,
    // which made frames with stage lights and holds several times slower.
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return base;
    ctx.drawImage(base, 0, 0);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Multiply also darkened the transparent pixels' colour; restore the
    // original alpha so the tint stays inside the art.
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(base, 0, 0);
    this.tints.set(key, canvas);
    return canvas;
  }

  /**
   * The texture stacked on itself until it is at least `minRows` rows tall
   * (never past STRIP_HEIGHT), and how many copies that took: hold bodies are
   * drawn from it a stack at a time instead of one call per repeat. The
   * texture's own image, once, when it is tall enough already or the copy
   * cannot be made here; null for a texture kept in strips. Cached per
   * texture.
   */
  stacked(texture: SkinTexture, minRows: number): { source: CanvasImageSource; repeats: number } | null {
    const base = texture.strips[0]?.source;
    if (!base || texture.strips.length !== 1) return null;
    const own = { source: base, repeats: 1 };
    const rows = texture.pxHeight;
    const repeats = rows > 0 ? Math.min(Math.ceil(minRows / rows), Math.floor(STRIP_HEIGHT / rows)) : 1;
    if (repeats <= 1 || texture.pxWidth <= 0) return own;
    const key = `${texture.ref.path}|${repeats}`;
    const cached = this.stacks.get(key);
    if (cached) return cached;
    if (typeof document === "undefined") return own;
    const canvas = document.createElement("canvas");
    canvas.width = texture.pxWidth;
    canvas.height = rows * repeats;
    // In main memory, like the tints above and for the same reason.
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return own;
    for (let i = 0; i < repeats; i++) ctx.drawImage(base, 0, i * rows);
    const stack = { source: canvas, repeats };
    this.stacks.set(key, stack);
    return stack;
  }

  /**
   * Fully transparent rows at the top of a loaded texture, as far as they
   * were read: a Percy body's empty top, or all of a blank image. Read once
   * per image; an image that cannot be read has none.
   */
  clearRows(texture: SkinTexture | null): number {
    if (!texture) return 0;
    let rows = this.clearRowCounts.get(texture.ref.path);
    if (rows === undefined) {
      rows = this.probeClearRows(texture) ?? 0;
      this.clearRowCounts.set(texture.ref.path, rows);
    }
    return rows;
  }

  /**
   * Whether a loaded texture shows nothing, like the transparent 1x1 images
   * skins use to hide an element. An image that cannot be read is visible.
   */
  isBlank(texture: SkinTexture | null): boolean {
    return !!texture && this.clearRows(texture) >= texture.pxHeight;
  }

  /** How many textures are decoded right now (for leak checks). */
  get size(): number {
    let n = 0;
    for (const texture of this.loaded.values()) if (texture) n++;
    return n;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const texture of this.loaded.values()) {
      texture?.strips.forEach((strip) => closeSource(strip.source));
    }
    for (const tint of this.tints.values()) closeSource(tint);
    this.loaded.clear();
    this.pending.clear();
    this.tints.clear();
    this.stacks.clear();
    this.clearRowCounts.clear();
  }

  get isDisposed(): boolean {
    return this.disposed;
  }
}

/**
 * Draws part of a texture, in texture pixels, onto a destination rectangle,
 * across however many strips the part spans. Strip edges are snapped to whole
 * destination pixels so neighbouring strips meet without a seam.
 */
export function drawTextureRegion(
  ctx: CanvasRenderingContext2D,
  texture: SkinTexture,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  source?: CanvasImageSource,
): void {
  if (sw <= 0 || sh <= 0 || dw === 0 || dh === 0) return;
  if (source || texture.strips.length === 1) {
    const image = source ?? texture.strips[0].source;
    ctx.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }
  const scaleY = dh / sh;
  const end = sy + sh;
  for (const strip of texture.strips) {
    const top = Math.max(sy, strip.y);
    const bottom = Math.min(end, strip.y + strip.height);
    if (bottom <= top) continue;
    const destTop = dy + (top - sy) * scaleY;
    const destBottom = dy + (bottom - sy) * scaleY;
    ctx.drawImage(
      strip.source,
      sx,
      top - strip.y,
      sw,
      bottom - top,
      dx,
      destTop,
      dw,
      destBottom - destTop,
    );
  }
}

/** The whole texture stretched over a rectangle. */
export function drawTexture(
  ctx: CanvasRenderingContext2D,
  texture: SkinTexture,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  source?: CanvasImageSource,
): void {
  drawTextureRegion(ctx, texture, 0, 0, texture.pxWidth, texture.pxHeight, dx, dy, dw, dh, source);
}
