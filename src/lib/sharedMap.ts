import { t } from "./i18n/core";
import { getSupabase } from "./supabase";
import { siteUrl } from "./siteAssets";
import { computeMapStats } from "./mapStats";
import { computeStarRating } from "./starRating";
import {
  deleteSharedUpload,
  getSharedAssetUrl,
  pruneSharedAssets,
  uploadSharedAsset,
} from "./storage";
import { activeTimingAt } from "./timing";
import type { Difficulty, SongMeta, TimingPoint } from "../types";

const SLUG_ALPHABET = "abcdefghijkmnopqrstuvwxyz23456789";
const SLUG_LENGTH = 10;
const SHARED_BYTE_LIMIT = 60 * 1024 * 1024;

export type SharedMapData = {
  meta: SongMeta;
  timingPoints: TimingPoint[];
  difficulties: Difficulty[];
};

export type SharedMap = {
  slug: string;
  owner: string;
  title: string;
  artist: string;
  creator: string;
  data: SharedMapData;
  audioUrl: string | null;
  audioUrls: Record<string, string>;
  backgroundUrl: string | null;
  cardUrl: string | null;
  keyCounts: number[];
  starRating: number | null;
  lengthMs: number | null;
  bpm: number | null;
  noteCount: number;
  views: number;
  createdAt: string;
};

type SharedRow = {
  slug: string;
  owner: string;
  title: string;
  artist: string;
  creator: string;
  data: SharedMapData;
  audio_path: string | null;
  audio_paths: Record<string, string> | null;
  bg_path: string | null;
  card_path: string | null;
  key_counts: number[] | null;
  star_rating: number | string | null;
  length_ms: number | null;
  bpm: number | string | null;
  note_count: number | null;
  views: number | null;
  created_at: string;
};

export function makeSlug(length = SLUG_LENGTH): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += SLUG_ALPHABET[b % SLUG_ALPHABET.length];
  return out;
}

export function slugFromPath(pathname: string): string | null {
  const match = /^\/m\/([a-z0-9]{4,32})\/?$/i.exec(pathname);
  return match ? match[1] : null;
}

export function sharedMapUrl(slug: string): string {
  return siteUrl(`m/${slug}`);
}

function publicUrl(path: string | null): string | null {
  return getSharedAssetUrl(path);
}

function publicAudioUrls(
  paths: Record<string, string> | null,
): Record<string, string> {
  const urls: Record<string, string> = {};
  for (const [name, path] of Object.entries(paths ?? {})) {
    const url = publicUrl(path);
    if (url) urls[name] = url;
  }
  return urls;
}

function num(value: number | string | null | undefined): number | null {
  if (value == null) return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function summarise(data: SharedMapData): {
  keyCounts: number[];
  starRating: number;
  lengthMs: number;
  bpm: number | null;
  noteCount: number;
} {
  const diffs = data.difficulties;
  const keyCounts = [...new Set(diffs.map((d) => d.keyCount))].sort((a, b) => a - b);
  let starRating = 0;
  let lengthMs = 0;
  let noteCount = 0;
  for (const d of diffs) {
    starRating = Math.max(starRating, computeStarRating(d.notes, d.keyCount));
    const stats = computeMapStats(d.notes, d.keyCount);
    lengthMs = Math.max(lengthMs, stats.spanMs);
    noteCount = Math.max(noteCount, stats.notes);
  }
  const points = diffs[0]?.timingPoints.length
    ? diffs[0].timingPoints
    : data.timingPoints;
  const bpm = activeTimingAt(0, points)?.bpm ?? null;
  return { keyCounts, starRating, lengthMs, bpm, noteCount };
}

export type PublishParams = {
  ownerId: string;
  projectId: string;
  data: SharedMapData;
  audioFiles: { name: string; blob: Blob }[];
  /** The song the first playable difficulty uses, kept as the page's main audio. */
  previewAudioName?: string | null;
  background: { name: string; blob: Blob } | null;
  card: Blob | null;
  /**
   * The link to publish this version to. It keeps its address and views and
   * shows the new version from then on; without it a new link is made.
   */
  slug?: string | null;
};

function extensionOf(name: string, fallback: string): string {
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
  return /^[a-z0-9]{1,5}$/.test(ext) ? ext : fallback;
}

/**
 * The folder a new version of an existing link is uploaded to. Published
 * files are cached as immutable, so a new version never reuses their names.
 */
export function revisionFolder(): string {
  return `r${makeSlug(9)}`;
}

/**
 * Publishes the map to a public page. With `slug`, the existing link is
 * updated in place: the new files go up beside the old ones, the row is
 * pointed at them, and then the old files are removed.
 */
export async function publishSharedMap(params: PublishParams): Promise<string> {
  const supabase = await getSupabase();
  const { ownerId, projectId, data, audioFiles, background, card } = params;
  const previewAudio =
    audioFiles.find((audio) => audio.name === params.previewAudioName) ??
    audioFiles[0] ??
    null;
  const bytes =
    audioFiles.reduce((sum, audio) => sum + audio.blob.size, 0) +
    (background?.blob.size ?? 0) +
    (card?.size ?? 0);
  if (bytes > SHARED_BYTE_LIMIT) {
    throw new Error(
      `Shared assets are ${(bytes / 1048576).toFixed(0)} MB, over the ` +
        `${SHARED_BYTE_LIMIT / 1048576} MB limit.`,
    );
  }

  const updating = !!params.slug;
  const slug = params.slug || makeSlug();
  const folder = updating ? `${revisionFolder()}/` : "";
  const uploaded: { path: string; bytes: number }[] = [];
  const put = async (path: string, blob: Blob): Promise<string> => {
    const storedPath = await uploadSharedAsset(slug, `${folder}${path}`, blob, projectId);
    uploaded.push({ path: storedPath, bytes: blob.size });
    return storedPath;
  };

  try {
    const audioPaths: Record<string, string> = {};
    for (const [index, audio] of audioFiles.entries()) {
      audioPaths[audio.name] = await put(
        `audio-${index}.${extensionOf(audio.name, "mp3")}`,
        audio.blob,
      );
    }
    const audioPath = previewAudio ? audioPaths[previewAudio.name] : null;
    const bgPath = background
      ? await put(`bg.${extensionOf(background.name, "jpg")}`, background.blob)
      : null;
    const cardPath = card ? await put("card.png", card) : null;

    const summary = summarise(data);
    const fields = {
      title: data.meta.title || "Untitled",
      artist: data.meta.artist || "",
      creator: data.meta.creator || "",
      data,
      audio_path: audioPath,
      audio_paths: audioPaths,
      bg_path: bgPath,
      card_path: cardPath,
      key_counts: summary.keyCounts,
      star_rating: Number(summary.starRating.toFixed(2)),
      length_ms: Math.round(summary.lengthMs),
      bpm: summary.bpm == null ? null : Number(summary.bpm.toFixed(2)),
      note_count: summary.noteCount,
      asset_count: uploaded.length,
      asset_bytes: uploaded.reduce((sum, asset) => sum + asset.bytes, 0),
    };
    if (updating) {
      const { data: rows, error } = await supabase
        .from("shared_maps")
        .update({ ...fields, project_id: projectId, updated_at: new Date().toISOString() })
        .eq("slug", slug)
        .select("slug");
      if (error) throw new Error(error.message);
      if (!rows?.length) throw new Error(t("share.updateFailed"));
    } else {
      const { error } = await supabase.from("shared_maps").insert({
        slug,
        project_id: projectId,
        owner: ownerId,
        ...fields,
      });
      if (error) throw new Error(error.message);
    }
  } catch (error) {
    // A new link takes its files with it; an update leaves the live version
    // and removes only what it had uploaded.
    if (updating) await pruneSharedAssets(slug).catch(() => {});
    else await deleteSharedUpload(slug).catch(() => {});
    throw error;
  }
  if (updating) await pruneSharedAssets(slug).catch(() => {});
  return slug;
}

export async function loadSharedMap(slug: string): Promise<SharedMap | null> {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("shared_maps")
    .select(
      "slug,owner,title,artist,creator,data,audio_path,audio_paths,bg_path,card_path,key_counts,star_rating,length_ms,bpm,note_count,views,created_at",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as SharedRow;
  return {
    slug: row.slug,
    owner: row.owner,
    title: row.title,
    artist: row.artist,
    creator: row.creator,
    data: row.data,
    audioUrl: publicUrl(row.audio_path),
    audioUrls: publicAudioUrls(row.audio_paths),
    backgroundUrl: publicUrl(row.bg_path),
    cardUrl: publicUrl(row.card_path),
    keyCounts: row.key_counts ?? [],
    starRating: num(row.star_rating),
    lengthMs: row.length_ms,
    bpm: num(row.bpm),
    noteCount: row.note_count ?? 0,
    views: row.views ?? 0,
    createdAt: row.created_at,
  };
}

export type ProjectSharedMap = {
  slug: string;
  /** When the link last took a version of the map. */
  updatedAt: string;
};

export async function findSharedMapForProject(
  projectId: string,
): Promise<ProjectSharedMap | null> {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("shared_maps")
    .select("slug,created_at,updated_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const row = data as { slug: string; created_at: string; updated_at: string | null } | null;
  return row ? { slug: row.slug, updatedAt: row.updated_at ?? row.created_at } : null;
}

export async function countSharedView(slug: string): Promise<void> {
  const supabase = await getSupabase();
  await supabase.rpc("bump_shared_map_view", { p_slug: slug });
}

export async function requestSharedMapAccess(slug: string): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("request_shared_map_access", {
    p_slug: slug,
  });
  if (error) throw new Error(error.message);
}
