import JSZip from "jszip";
import { SkinFiles, type SkinFileSource } from "./assets";
import type { TextureDecoder } from "./textures";

/**
 * Test helpers for the skin system: images that carry only their size, a
 * decoder that reads that size back, and a canvas that records what was drawn
 * where. Used by the skin tests only.
 */

/** A PNG header with this size: enough for the fake decoder, not a real image. */
export function pngOfSize(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes[24] = 8;
  bytes[25] = 6;
  return bytes;
}

export type FakeBitmap = { fake: true; width: number; height: number; y: number; closed: boolean };

/** Decodes pngOfSize images into stand-in bitmaps, counting what stays open. */
export function fakeDecoder(): TextureDecoder & { open: () => number } {
  const made: FakeBitmap[] = [];
  const decoder = (async (blob: Blob) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 24 || view.getUint32(0) !== 0x89504e47) throw new Error("not a png");
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    return {
      width,
      height,
      crop: async (y: number, h: number) => {
        const bitmap: FakeBitmap = { fake: true, width, height: h, y, closed: false };
        made.push(bitmap);
        return bitmap as unknown as CanvasImageSource;
      },
      close: () => {},
    };
  }) as TextureDecoder & { open: () => number };
  decoder.open = () => made.filter((b) => !b.closed).length;
  return decoder;
}

/** A skin's files from a name-to-bytes map, without a zip. */
export function filesOf(entries: Record<string, Uint8Array | string>, highResolution = true): SkinFiles {
  const map = new Map<string, SkinFileSource>();
  for (const [path, content] of Object.entries(entries)) {
    const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
    map.set(path.toLowerCase(), { blob: async () => new Blob([bytes as BlobPart]) });
  }
  return new SkinFiles(map, highResolution);
}

/** An .osk as bytes (JSZip cannot read Node's Blob; importOsk only passes it on). */
export async function oskBytes(files: Record<string, string | Uint8Array>): Promise<Blob> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(files)) zip.file(path, content);
  const bytes = await zip.generateAsync({ type: "uint8array" });
  return bytes as unknown as Blob;
}

export type DrawCall = {
  kind: "image";
  /** Which bitmap, by its strip offset and height. */
  source: unknown;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Destination on screen, after transforms; h is always positive. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Whether it was drawn upside down. */
  flipped: boolean;
  alpha: number;
  composite: string;
};

export type FillCall = { kind: "fill"; x: number; y: number; w: number; h: number; style: string; alpha: number };

/**
 * A 2D context that records draws in screen coordinates. It follows
 * translate, scale and save/restore, which is all the stage renderer uses
 * outside the HUD.
 */
export function recordingContext(): {
  ctx: CanvasRenderingContext2D;
  calls: (DrawCall | FillCall)[];
  images: () => DrawCall[];
  fills: () => FillCall[];
} {
  const calls: (DrawCall | FillCall)[] = [];
  type State = { a: number; d: number; e: number; f: number; alpha: number; composite: string; fillStyle: string };
  let state: State = { a: 1, d: 1, e: 0, f: 0, alpha: 1, composite: "source-over", fillStyle: "#000" };
  const stack: State[] = [];
  const toScreen = (x: number, y: number) => ({ x: state.a * x + state.e, y: state.d * y + state.f });
  const ctx = {
    save() {
      stack.push({ ...state });
    },
    restore() {
      state = stack.pop() ?? state;
    },
    translate(x: number, y: number) {
      state.e += state.a * x;
      state.f += state.d * y;
    },
    scale(x: number, y: number) {
      state.a *= x;
      state.d *= y;
    },
    rotate() {},
    // Reported as a 4x device scale, so positions on quarter pixels survive
    // the renderer's snapping to device pixels unchanged.
    getTransform() {
      return { a: state.a * 4, b: 0, c: 0, d: state.d * 4, e: state.e, f: state.f };
    },
    beginPath() {},
    rect() {},
    clip() {},
    get globalAlpha() {
      return state.alpha;
    },
    set globalAlpha(v: number) {
      state.alpha = v;
    },
    get globalCompositeOperation() {
      return state.composite;
    },
    set globalCompositeOperation(v: string) {
      state.composite = v;
    },
    get fillStyle() {
      return state.fillStyle;
    },
    set fillStyle(v: string) {
      state.fillStyle = v;
    },
    filter: "none",
    fillRect(x: number, y: number, w: number, h: number) {
      const p = toScreen(x, y);
      const q = toScreen(x + w, y + h);
      calls.push({
        kind: "fill",
        x: Math.min(p.x, q.x),
        y: Math.min(p.y, q.y),
        w: Math.abs(q.x - p.x),
        h: Math.abs(q.y - p.y),
        style: state.fillStyle,
        alpha: state.alpha,
      });
    },
    drawImage(source: unknown, ...args: number[]) {
      const img = source as { width: number; height: number };
      const [sx, sy, sw, sh, dx, dy, dw, dh] =
        args.length === 8
          ? args
          : args.length === 4
            ? [0, 0, img.width, img.height, ...args]
            : [0, 0, img.width, img.height, args[0], args[1], img.width, img.height];
      const p = toScreen(dx, dy);
      const q = toScreen(dx + dw, dy + dh);
      calls.push({
        kind: "image",
        source,
        sx,
        sy,
        sw,
        sh,
        x: Math.min(p.x, q.x),
        y: Math.min(p.y, q.y),
        w: Math.abs(q.x - p.x),
        h: Math.abs(q.y - p.y),
        flipped: state.d * dh < 0,
        alpha: state.alpha,
        composite: state.composite,
      });
    },
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    calls,
    images: () => calls.filter((c): c is DrawCall => c.kind === "image"),
    fills: () => calls.filter((c): c is FillCall => c.kind === "fill"),
  };
}
