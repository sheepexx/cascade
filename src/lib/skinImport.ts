import type JSZip from "jszip";
import { loadSafeZip } from "./archiveLimits";
import { MAX_KEYS, MIN_KEYS, type LoadedSkin, type ManiaKeymodeSkin } from "../types";
import { t } from "./i18n/core";
import {
  findSkinRoot,
  imageMime,
  normalizeSkinPath,
  prefersHighResolution,
  SkinFiles,
  type SkinFileSource,
} from "./skin/assets";
import { decodeIniBytes, parseSkinIni } from "./skin/ini";
import { columnsHaveArt, resolveManiaAssets } from "./skin/maniaAssets";
import { SkinTextureStore, type TextureDecoder } from "./skin/textures";

export type ImportOskOptions = {
  /** Whether `@2x` art is preferred; defaults to osu!'s rule for this display. */
  highResolution?: boolean;
  /** Swaps image decoding, for tests. */
  decoder?: TextureDecoder;
};

/**
 * Reads an .osk into a skin Cascade can draw with: skin.ini parsed (see
 * skin/ini), every file indexed relative to the skin's root folder, and each
 * key count's art resolved with osu!'s lookup rules (skin/maniaAssets).
 * Images are decoded later, on first use, and released by dispose().
 */
export async function importOsk(
  file: Blob,
  fileName: string,
  options: ImportOskOptions = {},
): Promise<LoadedSkin> {
  let zip: JSZip;
  try {
    zip = await loadSafeZip(file);
  } catch {
    throw new Error(t("lib.invalidOsk"));
  }

  const entries: { path: string; entry: JSZip.JSZipObject }[] = [];
  zip.forEach((path, entry) => {
    if (!entry.dir) entries.push({ path, entry });
  });
  const root = findSkinRoot(entries.map((e) => e.path));
  const prefix = root ? `${root}/` : "";

  const sources = new Map<string, SkinFileSource>();
  const hitsoundEntries = new Map<string, { entry: JSZip.JSZipObject; depth: number }>();
  let iniEntry: JSZip.JSZipObject | null = null;
  for (const { path, entry } of entries) {
    const norm = normalizeSkinPath(path);
    if (prefix && !norm.startsWith(prefix)) continue;
    const relative = norm.slice(prefix.length);
    if (!relative) continue;
    if (relative === "skin.ini") iniEntry = entry;
    // A later duplicate (same path, different case) does not replace the first.
    if (!sources.has(relative)) {
      const typed = /\.(png|jpe?g)$/.test(relative);
      sources.set(relative, {
        blob: () =>
          entry
            .async("blob")
            .then((blob) => (typed ? new Blob([blob], { type: imageMime(relative) }) : blob)),
      });
    }
    const sampleKey = hitsoundKey(relative);
    if (sampleKey) {
      const depth = relative.split("/").length;
      const seen = hitsoundEntries.get(sampleKey);
      if (!seen || depth < seen.depth) hitsoundEntries.set(sampleKey, { entry, depth });
    }
  }

  const iniText = iniEntry ? decodeIniBytes(await iniEntry.async("uint8array")) : null;
  const ini = parseSkinIni(iniText);

  const hitsounds: Record<string, Blob> = {};
  for (const [key, { entry }] of hitsoundEntries) {
    hitsounds[key] = await entry.async("blob");
  }

  const files = new SkinFiles(sources, options.highResolution ?? prefersHighResolution());
  const textures = new SkinTextureStore(files, options.decoder);
  const name = ini.general.get("Name")?.trim() || stripExt(fileName);

  // osu! draws a key count the skin never mentions from its shared
  // mania-note1/2/S art, and most skins lean on that: plenty declare only
  // `Keys: 4` while shipping art every other key count can use. Every key
  // count with something to draw is kept; the declared ones are the layouts
  // the author designed.
  const keymodes: Record<number, ManiaKeymodeSkin> = {};
  for (let keys = MIN_KEYS; keys <= MAX_KEYS; keys++) {
    const assets = resolveManiaAssets(ini, files, keys);
    const declared = assets.config.declared;
    const stage = assets.stage;
    const hasStage = !!(stage.left || stage.right || stage.hint || stage.bottom.length);
    if (!declared && !columnsHaveArt(assets) && !hasStage) continue;
    keymodes[keys] = { keys, declared, assets, files, textures, skinName: name };
  }

  let disposed = false;
  return {
    name,
    author: ini.general.get("Author")?.trim() || "",
    fileName,
    blob: file,
    version: ini.version,
    ini,
    files,
    textures,
    keymodes,
    hitsounds,
    dispose() {
      if (disposed) return;
      disposed = true;
      textures.dispose();
      files.dispose();
    },
  };
}

/** The key count's skin, built on demand for counts the import skipped. */
export function keymodeSkin(skin: LoadedSkin, keys: number): ManiaKeymodeSkin {
  const existing = skin.keymodes[keys];
  if (existing) return existing;
  const assets = resolveManiaAssets(skin.ini, skin.files, keys);
  return {
    keys,
    declared: assets.config.declared,
    assets,
    files: skin.files,
    textures: skin.textures,
    skinName: skin.name,
  };
}

function hitsoundKey(path: string): string | null {
  const file = path.split("/").pop() ?? "";
  const match = file.match(
    /^(normal|soft|drum)-hit(normal|whistle|finish|clap)\d*\.(wav|mp3|ogg)$/i,
  );
  return match ? file.replace(/\.[^.]+$/, "").toLowerCase() : null;
}

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, "");
}
