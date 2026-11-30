/**
 * Finding a skin's images the way osu! does.
 *
 * Every lookup is relative to the skin's root folder (the one holding
 * skin.ini) and ignores case, as osu! does on Windows where skins are made. A
 * name may carry a folder (`4K\note1`, `combo/combo`), its own extension, or
 * a stray `@2x`, which osu! strips before looking (LegacySkin.GetTexture).
 *
 * In osu!'s high-resolution mode (a window at least 800 pixels tall, per the
 * skinning FAQ) the `@2x` file wins and the plain one is the fallback; in
 * low-resolution mode `@2x` files are ignored. Either way the image covers
 * the same ground: an `@2x` texture is drawn at half its pixel size.
 */

/** One file of the skin, readable on demand. */
export type SkinFileSource = {
  blob(): Promise<Blob>;
};

/** A resolved image: which file, and how many of its pixels make one unit. */
export type TextureRef = {
  /** The file's path relative to the skin root, lower-cased. */
  path: string;
  /** 2 for `@2x` art, 1 otherwise. */
  density: 1 | 2;
};

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg"] as const;
const EXTENSION = /\.(png|jpe?g)$/i;

/** Lower-cased, forward-slashed, relative, without quotes or doubled separators. */
export function normalizeSkinPath(path: string): string {
  return path
    .trim()
    .replace(/^"+|"+$/g, "")
    .replace(/\\/g, "/")
    .replace(/\/{2,}/g, "/")
    .replace(/^(\.\/)+/, "")
    .replace(/^\/+/, "")
    .toLowerCase();
}

/**
 * The folder an archive's skin lives in: the one with the shallowest
 * skin.ini, else the single top-level folder everything shares, else the
 * archive's root.
 */
export function findSkinRoot(paths: readonly string[]): string {
  let best: string | null = null;
  let bestDepth = Infinity;
  for (const raw of paths) {
    const path = normalizeSkinPath(raw);
    const segments = path.split("/");
    if (segments[segments.length - 1] !== "skin.ini") continue;
    if (segments.length < bestDepth) {
      bestDepth = segments.length;
      best = segments.slice(0, -1).join("/");
    }
  }
  if (best !== null) return best;
  let shared: string | null = null;
  for (const raw of paths) {
    const segments = normalizeSkinPath(raw).split("/");
    if (segments.length < 2) return "";
    if (shared === null) shared = segments[0];
    else if (shared !== segments[0]) return "";
  }
  return shared ?? "";
}

/**
 * The file names a lookup tries, best first. An explicit extension is kept;
 * without one, the image extensions osu! loads are tried in turn.
 */
export function textureCandidates(
  name: string,
  highResolution: boolean,
): { path: string; density: 1 | 2 }[] {
  const clean = normalizeSkinPath(name).replace(/@2x/g, "");
  if (!clean) return [];
  const match = clean.match(EXTENSION);
  const base = match ? clean.slice(0, -match[0].length) : clean;
  const extensions = match ? [match[1]] : IMAGE_EXTENSIONS;
  const sd = extensions.map((ext) => ({ path: `${base}.${ext}`, density: 1 as const }));
  const hd = extensions.map((ext) => ({ path: `${base}@2x.${ext}`, density: 2 as const }));
  return highResolution ? [...hd, ...sd] : sd;
}

/**
 * A skin's files by path, with the lookup rules above. It holds the archive's
 * entries and hands out object URLs for the DOM, all released by dispose().
 */
export class SkinFiles {
  private readonly files: Map<string, SkinFileSource>;
  private readonly urls = new Map<string, Promise<string>>();
  private readonly createdUrls: string[] = [];
  private disposed = false;

  constructor(
    files: Map<string, SkinFileSource>,
    /** Whether `@2x` art is preferred (osu!'s high-resolution mode). */
    readonly highResolution = true,
  ) {
    this.files = files;
  }

  /** Every path in the skin, relative to its root. */
  paths(): string[] {
    return [...this.files.keys()];
  }

  has(path: string): boolean {
    return this.files.has(normalizeSkinPath(path));
  }

  /** The file behind a resolved texture. */
  source(path: string): SkinFileSource | undefined {
    return this.files.get(path);
  }

  /** The best file for a texture name, or null when the skin has none. */
  texture(name: string | undefined | null): TextureRef | null {
    if (!name) return null;
    for (const candidate of textureCandidates(name, this.highResolution)) {
      if (this.files.has(candidate.path)) return candidate;
    }
    return null;
  }

  /**
   * An element that may be animated: frames `name-0`, `name-1`, ... when the
   * first exists, otherwise the plain image (LegacySkinExtensions.GetTextures).
   */
  animation(name: string | undefined | null, separator = "-"): TextureRef[] {
    if (!name) return [];
    const frames: TextureRef[] = [];
    for (let i = 0; ; i++) {
      const frame = this.texture(`${name}${separator}${i}`);
      if (!frame) break;
      frames.push(frame);
    }
    if (frames.length) return frames;
    const single = this.texture(name);
    return single ? [single] : [];
  }

  /**
   * The ranking screen's order, the reverse of gameplay's: the still image
   * first, then the first frame of an animation (Skinning FAQ, "Ranking
   * screen hit score hierarchy").
   */
  staticFirst(name: string | undefined | null): TextureRef | null {
    if (!name) return null;
    return this.texture(name) ?? this.texture(`${name}-0`);
  }

  /** An object URL for a resolved file, made once and kept until dispose(). */
  url(ref: TextureRef | null): Promise<string | null> {
    if (!ref || this.disposed) return Promise.resolve(null);
    const cached = this.urls.get(ref.path);
    if (cached) return cached;
    const source = this.files.get(ref.path);
    if (!source) return Promise.resolve(null);
    const pending = source.blob().then((blob) => {
      const typed = blob.type ? blob : new Blob([blob], { type: imageMime(ref.path) });
      const url = URL.createObjectURL(typed);
      if (this.disposed) {
        URL.revokeObjectURL(url);
        return url;
      }
      this.createdUrls.push(url);
      return url;
    });
    this.urls.set(ref.path, pending);
    return pending;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const url of this.createdUrls) URL.revokeObjectURL(url);
    this.createdUrls.length = 0;
    this.urls.clear();
  }

  get isDisposed(): boolean {
    return this.disposed;
  }
}

export function imageMime(path: string): string {
  return /\.jpe?g$/i.test(path) ? "image/jpeg" : "image/png";
}

/** Whether osu! would use `@2x` art on this display (at least 800 device pixels tall). */
export function prefersHighResolution(): boolean {
  if (typeof window === "undefined" || !window.screen) return true;
  const dpr = window.devicePixelRatio || 1;
  const height = Math.max(window.screen.height || 0, window.innerHeight || 0);
  return height * dpr >= 800;
}
