import { getSupabase } from "./supabase";
import { assertChartDocument } from "./chartValidation";
import { t } from "./i18n/core";
import { CLOUD_PROJECT_BYTE_LIMIT, namesInUse } from "./filesInUse";
import { formatBytes } from "./progress";
import {
  createProjectAssetUrls,
  deleteProjectAsset,
  deleteProjectWithAssets,
  downloadProjectAsset,
  downloadSignedAsset,
  uploadProjectAsset,
} from "./storage";
import type {
  BackgroundScope,
  Difficulty,
  SongMeta,
  TimingPoint,
  ViewState,
} from "../types";

export type CloudProjectData = {
  meta: SongMeta;
  timingPoints: TimingPoint[];
  difficulties: Difficulty[];
  activeId: string;
  view: ViewState;
  bgScope: BackgroundScope;
};

export type CloudAsset = { name: string; blob: Blob };
/** "sample" is the mapset's own hitsound samples. */
export type CloudAssetKind = "audio" | "bg" | "sample";

function assetKind(value: unknown): CloudAssetKind | null {
  return value === "audio" || value === "bg" || value === "sample" ? value : null;
}

export type CloudSyncStamp = {
  revision: number | null;
  mutationId: string;
  updatedBy: string | null;
};

/**
 * A cloud snapshot is written by any editor of the map, so it is checked like
 * any other outside data before it reaches the editor: a broken copy is
 * reported and not opened, rather than half-loaded over the user's work.
 */
export function checkedCloudProjectData(value: unknown): CloudProjectData {
  return cloudSafeProjectData(
    assertChartDocument<CloudProjectData>(value, t("chartData.source.cloud")),
  );
}

/** Videos are intentionally local/export-only and must not leave dangling cloud references. */
export function cloudSafeProjectData(data: CloudProjectData): CloudProjectData {
  return {
    ...data,
    difficulties: data.difficulties.map(({ videoFilename: _video, videoOffsetMs: _offset, ...d }) => d),
  };
}

export type CloudProjectSummary = {
  id: string;
  owner: string;
  title: string;
  artist: string;
  creator: string;
  updated_at: string;
};


type SaveParams = {
  ownerId: string;
  projectId: string | null;
  data: CloudProjectData;
  audioFiles: CloudAsset[];
  bgFiles: CloudAsset[];
  sampleFiles?: CloudAsset[];
  mutationId?: string;
  /**
   * The revision the saved chart was edited from. Required to save over an
   * existing project: the database refuses the save if anyone saved since.
   */
  expectedRevision?: number | null;
};

/**
 * A save was refused because someone else saved the project after the
 * revision this copy was edited from. Nothing was written; the caller
 * merges with the newer snapshot and saves again.
 */
export class RevisionConflictError extends Error {
  constructor() {
    super(t("cloud.revisionConflict"));
    this.name = "RevisionConflictError";
  }
}

type RpcError = { code?: string; message: string };

function isRevisionConflict(error: RpcError): boolean {
  return error.code === "PT409" || /project revision conflict/i.test(error.message);
}

function isMissingFunction(error: RpcError, name: string): boolean {
  return (
    error.code === "PGRST202" ||
    new RegExp(`could not find (?:the )?function .*${name}`, "i").test(error.message)
  );
}

function requireRevision(projectId: string, revision: number | null | undefined): number {
  if (typeof revision === "number" && Number.isInteger(revision)) return revision;
  throw new Error(t("cloud.revisionUnknown", { id: projectId }));
}

export type SavedCloudProject = { id: string; revision: number | null };

export async function saveProjectCloud(params: SaveParams): Promise<SavedCloudProject> {
  try {
    return await saveProjectCloudOnce(params);
  } catch (err) {
    // Rolling-deploy compatibility: a database without migration 0036 turns
    // down sample rows. Save the map without its samples rather than not at
    // all; they stay in the local copy and go up once the database allows.
    const message = err instanceof Error ? err.message : "";
    if (!params.sampleFiles?.length || !/invalid project asset/i.test(message)) throw err;
    return await saveProjectCloudOnce({ ...params, sampleFiles: [] });
  }
}

async function saveProjectCloudOnce(params: SaveParams): Promise<SavedCloudProject> {
  const supabase = await getSupabase();
  const { ownerId, projectId, audioFiles, bgFiles, sampleFiles = [] } = params;
  // Checked before anything uploads, so a save that could overwrite newer
  // work never starts.
  const expectedRevision = projectId ? requireRevision(projectId, params.expectedRevision) : null;
  const data = cloudSafeProjectData(params.data);
  const mutationId = params.mutationId ?? crypto.randomUUID();

  const assets = [
    ...audioFiles.map((a) => ({ ...a, kind: "audio" as const })),
    ...bgFiles.map((a) => ({ ...a, kind: "bg" as const })),
    ...sampleFiles.map((a) => ({ ...a, kind: "sample" as const })),
  ];
  const totalBytes = assets.reduce((sum, a) => sum + a.blob.size, 0);
  if (totalBytes > CLOUD_PROJECT_BYTE_LIMIT) {
    const largest = [...assets]
      .sort((a, b) => b.blob.size - a.blob.size)
      .slice(0, 3)
      .map((a) => `${a.name} (${formatBytes(a.blob.size)})`)
      .join(", ");
    throw new Error(
      t("cloud.assetsTooLarge", {
        size: formatBytes(totalBytes),
        max: CLOUD_PROJECT_BYTE_LIMIT / 1048576,
        files: largest,
      }),
    );
  }

  const prepared: {
    kind: CloudAssetKind;
    name: string;
    blob: Blob;
    sha: string;
    ext: string;
  }[] = [];
  for (const asset of assets) {
    let sha: string;
    try {
      sha = await sha256Hex(asset.blob);
    } catch {
      throw new Error(
        `Couldn't read "${asset.name}" from disk. The file may have moved ` +
          `or changed since it was added. Re-add it and save again.`,
      );
    }
    const ext = extensionOf(asset.name);
    prepared.push({ ...asset, sha, ext });
  }

  const row = {
    title: data.meta.title,
    artist: data.meta.artist,
    creator: data.meta.creator,
    data,
  };

  let id = projectId;
  if (!id) {
    const { data: inserted, error } = await supabase
      .from("projects")
      .insert({ ...row, owner: ownerId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    id = inserted.id as string;
  }

  // Files are named by their content, so one the map already has in the
  // cloud needs no second upload.
  const stored = projectId ? await storedAssetPaths(id) : new Set<string>();
  const skipped: { path: string; blob: Blob }[] = [];
  const uploadedPaths: string[] = [];
  let revision: number | null = null;
  try {
    const assetRows: {
      project_id: string;
      kind: CloudAssetKind;
      filename: string;
      storage_path: string;
      sha256: string;
      bytes: number;
    }[] = [];

    for (const asset of prepared) {
      const storagePath = `${id}/${asset.sha}.${asset.ext}`;
      if (stored.has(storagePath)) {
        skipped.push({ path: storagePath, blob: asset.blob });
      } else {
        await uploadProjectAsset(id, storagePath, asset.blob);
        uploadedPaths.push(storagePath);
      }
      assetRows.push({
        project_id: id,
        kind: asset.kind,
        filename: asset.name,
        storage_path: storagePath,
        sha256: asset.sha,
        bytes: asset.blob.size,
      });
    }

    let obsolete: { obsolete_path: string | null }[] | null = null;
    if (projectId && expectedRevision !== null) {
      const combined = await supabase.rpc("save_project_with_assets", {
        p_project: id,
        p_assets: assetRows,
        p_data: data,
        p_mutation_id: mutationId,
        p_expected_revision: expectedRevision,
      });
      if (combined.error && isRevisionConflict(combined.error)) throw new RevisionConflictError();
      const missingCombined =
        !!combined.error && isMissingFunction(combined.error, "save_project_with_assets");
      if (combined.error && !missingCombined) throw new Error(combined.error.message);
      if (missingCombined) {
        // Rolling-deploy compatibility, before migration 0038: the manifest
        // and the chart can't switch together, so the revision is checked
        // first and again by the guarded chart save.
        const current = await fetchProjectRevision(id);
        if (current !== expectedRevision) throw new RevisionConflictError();
        const replaced = await supabase.rpc("replace_project_assets", {
          p_project: id,
          p_assets: assetRows,
        });
        if (replaced.error) throw new Error(replaced.error.message);
        obsolete = replaced.data as { obsolete_path: string | null }[] | null;
        revision = (await saveProjectDataCloud(id, data, mutationId, expectedRevision)).revision;
      } else {
        const rows = combined.data as { obsolete_path: string | null; revision?: number | string }[] | null;
        obsolete = rows;
        revision = rows?.[0]?.revision == null ? null : Number(rows[0].revision);
      }
    } else {
      const replaced = await supabase.rpc("replace_project_assets", {
        p_project: id,
        p_assets: assetRows,
      });
      if (replaced.error) throw new Error(replaced.error.message);
      obsolete = replaced.data as { obsolete_path: string | null }[] | null;
    }

    for (const row of obsolete ?? []) {
      if (row.obsolete_path) await deleteProjectAsset(id, row.obsolete_path);
    }
  } catch (err) {
    if (!projectId) {
      try {
        await deleteProjectWithAssets(id);
      } catch {
      }
    } else {
      await Promise.allSettled(
        uploadedPaths.map((path) => deleteProjectAsset(id, path)),
      );
    }
    throw err;
  }

  // After the save, outside the cleanup above: the saved manifest names
  // these files, so a failure here must not delete anything it uploaded.
  await restoreSkippedAssets(id, skipped);
  return { id, revision };
}

/**
 * The files a cloud map's manifest names. A row is written only after its
 * upload succeeds and a file is deleted only once no row names it, so a
 * named file is in storage. Empty when they can't be read: then everything
 * uploads, as before.
 */
async function storedAssetPaths(projectId: string): Promise<Set<string>> {
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase
      .from("project_assets")
      .select("storage_path")
      .eq("project_id", projectId);
    if (error) return new Set();
    return new Set(
      (data ?? [])
        .map((row) => (row as { storage_path?: unknown }).storage_path)
        .filter((path): path is string => typeof path === "string"),
    );
  } catch {
    return new Set();
  }
}

/**
 * Files a save named without uploading, because the cloud already had them,
 * are checked once the save is in: a collaborator replacing a song at the
 * same moment could have deleted one. Any that is gone is uploaded again.
 */
async function restoreSkippedAssets(
  projectId: string,
  skipped: { path: string; blob: Blob }[],
): Promise<void> {
  if (!skipped.length) return;
  const signed = await signedProjectLinks(skipped.map((s) => s.path));
  for (const { path, blob } of skipped) {
    const url = signed[path];
    const present = url
      ? await fetch(url, { method: "HEAD" }).then((r) => r.ok, () => false)
      : false;
    if (!present) await uploadProjectAsset(projectId, path, blob);
  }
}

/** Signed links for these files, or none when the Worker can't make them. */
async function signedProjectLinks(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  try {
    return await createProjectAssetUrls(paths);
  } catch {
    return {};
  }
}

/**
 * Downloads a project's files through signed links: one check that the
 * caller may open the project, instead of one per file, and links the
 * browser can cache. Falls back to the session route file by file.
 */
async function downloadProjectFiles(
  projectId: string,
  paths: string[],
): Promise<Map<string, Promise<Blob>>> {
  const signed = await signedProjectLinks(paths);
  const out = new Map<string, Promise<Blob>>();
  for (const path of paths) {
    const url = signed[path];
    out.set(
      path,
      url
        ? downloadSignedAsset(url).catch(() => downloadProjectAsset(projectId, path))
        : downloadProjectAsset(projectId, path),
    );
  }
  return out;
}

type SavedRow = {
  revision?: number | string;
  last_mutation_id?: string | null;
  updated_by?: string | null;
};

function stampOf(row: SavedRow | undefined, mutationId: string): CloudSyncStamp {
  return {
    revision: row?.revision == null ? null : Number(row.revision),
    mutationId: row?.last_mutation_id ?? mutationId,
    updatedBy: row?.updated_by ?? null,
  };
}

/**
 * Saves the chart over the cloud copy, if the cloud copy is still at
 * `expectedRevision`; otherwise throws RevisionConflictError and writes
 * nothing.
 */
export async function saveProjectDataCloud(
  projectId: string,
  data: CloudProjectData,
  mutationId: string,
  expectedRevision: number | null,
): Promise<CloudSyncStamp> {
  const expected = requireRevision(projectId, expectedRevision);
  const supabase = await getSupabase();
  const safeData = cloudSafeProjectData(data);
  const { data: saved, error: rpcError } = await supabase.rpc(
    "save_project_snapshot",
    {
      p_project: projectId,
      p_data: safeData,
      p_mutation_id: mutationId,
      p_expected_revision: expected,
    },
  );
  if (!rpcError) return stampOf((saved as unknown as SavedRow[] | null)?.[0], mutationId);
  if (isRevisionConflict(rpcError)) throw new RevisionConflictError();
  if (!isMissingFunction(rpcError, "save_project_snapshot")) throw new Error(rpcError.message);

  // Rolling-deploy compatibility, before migration 0038: the same check as an
  // update that only matches the revision this copy was edited from. A row it
  // doesn't match was saved by someone else since (or is hidden from this
  // user), so nothing is written either way.
  const { data: rows, error } = await supabase
    .from("projects")
    .update({
      title: safeData.meta.title,
      artist: safeData.meta.artist,
      creator: safeData.meta.creator,
      data: safeData,
      last_mutation_id: mutationId,
    })
    .eq("id", projectId)
    .eq("revision", expected)
    .select("revision,last_mutation_id,updated_by");
  if (error) {
    if (error.code === "42703" || /revision/i.test(error.message)) {
      throw new Error(t("cloud.databaseTooOld"));
    }
    throw new Error(error.message);
  }
  const row = (rows as SavedRow[] | null)?.[0];
  if (!row) throw new RevisionConflictError();
  return stampOf(row, mutationId);
}

/** The cloud copy's current revision, without downloading the chart. */
export async function fetchProjectRevision(id: string): Promise<number | null> {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("projects")
    .select("revision")
    .eq("id", id)
    .single();
  if (error) {
    if (error.code === "42703" || /revision/i.test(error.message)) {
      throw new Error(t("cloud.databaseTooOld"));
    }
    throw new Error(error.message);
  }
  const revision = (data as { revision?: number | string } | null)?.revision;
  return revision == null ? null : Number(revision);
}

export type CloudChartSnapshot = CloudSyncStamp & { data: CloudProjectData };

export async function loadProjectChartCloud(
  id: string,
): Promise<CloudChartSnapshot> {
  const supabase = await getSupabase();
  const rich = await supabase
    .from("projects")
    .select("data,revision,last_mutation_id,updated_by")
    .eq("id", id)
    .single();
  if (!rich.error) {
    const row = rich.data as unknown as {
      data: CloudProjectData;
      revision: number | string;
      last_mutation_id: string | null;
      updated_by: string | null;
    };
    return {
      data: checkedCloudProjectData(row.data),
      revision: Number(row.revision),
      mutationId: row.last_mutation_id ?? "",
      updatedBy: row.updated_by,
    };
  }

  const missingColumns =
    rich.error.code === "42703" ||
    /revision|last_mutation_id|updated_by/i.test(rich.error.message);
  if (!missingColumns) throw new Error(rich.error.message);
  const legacy = await supabase
    .from("projects")
    .select("data")
    .eq("id", id)
    .single();
  if (legacy.error) throw new Error(legacy.error.message);
  return {
    data: checkedCloudProjectData(legacy.data.data),
    revision: null,
    mutationId: "",
    updatedBy: null,
  };
}

export async function listProjectsCloud(): Promise<CloudProjectSummary[]> {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("projects")
    .select("id,owner,title,artist,creator,updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as CloudProjectSummary[];
}

export type DuplicateProjectMatch = {
  id: string;
  title: string;
  artist: string;
  creator: string;
  updated_at: string;
  title_match: boolean;
  id_match: boolean;
};

export type DuplicateProjectQuery = {
  title: string;
  setId: number | null;
  beatmapIds: number[];
};

/** 0 and -1 mark an unsubmitted map in osu!, so they never identify one. */
function submittedId(id: number | undefined): number | null {
  return typeof id === "number" && Number.isInteger(id) && id > 0 ? id : null;
}

export function duplicateProjectQuery(data: CloudProjectData): DuplicateProjectQuery {
  const beatmapIds = new Set<number>();
  for (const d of data.difficulties) {
    const id = submittedId(d.beatmapId);
    if (id !== null) beatmapIds.add(id);
  }
  return {
    title: data.meta.title.trim(),
    setId: submittedId(data.meta.beatmapSetId),
    beatmapIds: [...beatmapIds],
  };
}

/** The caller's own cloud maps sharing this map's title, set ID or a difficulty's ID. */
export async function findDuplicateProjectsCloud(
  data: CloudProjectData,
): Promise<DuplicateProjectMatch[]> {
  const supabase = await getSupabase();
  const query = duplicateProjectQuery(data);
  if (!query.title && query.setId === null && query.beatmapIds.length === 0) return [];
  const { data: rows, error } = await supabase.rpc("find_duplicate_projects", {
    p_title: query.title,
    p_set_id: query.setId,
    p_beatmap_ids: query.beatmapIds,
  });
  if (error) {
    // Rolling-deploy compatibility: until migration 0035 is applied, save
    // without the check rather than blocking every first cloud save.
    const missingRpc =
      error.code === "PGRST202" ||
      /could not find (?:the )?function .*find_duplicate_projects/i.test(error.message);
    if (missingRpc) return [];
    throw new Error(error.message);
  }
  return (rows ?? []) as DuplicateProjectMatch[];
}

export type ProjectParticipant = {
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  role: "owner" | "editor" | "viewer";
};

export type CloudProjectDifficulty = {
  name: string;
  keyCount: number;
};

export type CloudProjectRich = {
  id: string;
  owner: string;
  title: string;
  artist: string;
  creator: string;
  updated_at: string;
  bg_path: string | null;
  participants: ProjectParticipant[];
  archived: boolean;
  tags?: string | null;
  difficulties?: CloudProjectDifficulty[] | null;
  /** TitleUnicode / ArtistUnicode; absent on a database without migration 0054. */
  title_unicode?: string | null;
  artist_unicode?: string | null;
};

/** False once the database turns out not to have migration 0054 yet. */
let listWithNames = true;

export async function listMyProjectsRich(): Promise<CloudProjectRich[]> {
  const supabase = await getSupabase();
  if (listWithNames) {
    const { data, error } = await supabase.rpc("list_my_projects_with_names");
    if (!error) return (data ?? []) as CloudProjectRich[];
    if (!isMissingFunction(error, "list_my_projects_with_names")) {
      throw new Error(error.message);
    }
    listWithNames = false;
  }
  const { data, error } = await supabase.rpc("list_my_projects");
  if (error) throw new Error(error.message);
  return (data ?? []) as CloudProjectRich[];
}

export async function signedThumbUrls(
  paths: string[],
): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {};
  return createProjectAssetUrls(unique);
}

export type LoadedCloudProject = {
  id: string;
  owner: string;
  /** The revision `data` is; null on a database from before migration 0033. */
  revision: number | null;
  data: CloudProjectData;
  audio: CloudAsset[];
  bg: CloudAsset[];
  samples: CloudAsset[];
};

type AssetRow = { kind: unknown; filename: unknown; storage_path: unknown };

/**
 * The asset rows worth downloading: every sample, and the songs and
 * backgrounds some difficulty uses. A live session uploads each file on its
 * own, so a song replaced there stays in the cloud until the next full save
 * drops it; it isn't fetched in the meantime.
 */
export function assetsInUse<T extends AssetRow>(data: CloudProjectData, rows: T[]): T[] {
  const named = (kind: CloudAssetKind) =>
    Object.fromEntries(rows.filter((r) => r.kind === kind).map((r) => [String(r.filename), true]));
  const used = namesInUse(data.difficulties, { audio: named("audio"), bg: named("bg"), video: {} });
  return rows.filter((r) =>
    r.kind === "audio"
      ? used.audio.has(String(r.filename))
      : r.kind === "bg"
        ? used.bg.has(String(r.filename))
        : true,
  );
}

export async function loadProjectCloud(id: string): Promise<LoadedCloudProject> {
  const supabase = await getSupabase();
  let project: { id: unknown; owner: unknown; data: unknown; revision?: unknown };
  const rich = await supabase
    .from("projects")
    .select("id,owner,data,revision")
    .eq("id", id)
    .single();
  if (!rich.error) {
    project = rich.data;
  } else {
    const missingColumn = rich.error.code === "42703" || /revision/i.test(rich.error.message);
    if (!missingColumn) throw new Error(rich.error.message);
    const legacy = await supabase.from("projects").select("id,owner,data").eq("id", id).single();
    if (legacy.error) throw new Error(legacy.error.message);
    project = legacy.data;
  }

  const data = checkedCloudProjectData(project.data);
  const { data: assets, error: aErr } = await supabase
    .from("project_assets")
    .select("kind,filename,storage_path")
    .eq("project_id", id);
  if (aErr) throw new Error(aErr.message);

  const audio: CloudAsset[] = [];
  const bg: CloudAsset[] = [];
  const samples: CloudAsset[] = [];
  const rows = assetsInUse(data, assets ?? []);
  const signed = await signedProjectLinks(rows.map((row) => row.storage_path as string));
  let nextAsset = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, rows.length) }, async () => {
      for (;;) {
        const index = nextAsset++;
        const asset = rows[index];
        if (!asset) return;
        const path = asset.storage_path as string;
        const url = signed[path];
        const blob = url
          ? await downloadSignedAsset(url).catch(() => downloadProjectAsset(id, path))
          : await downloadProjectAsset(id, path);
        const entry = { name: asset.filename as string, blob };
        const kind = assetKind(asset.kind);
        if (kind === "audio") audio.push(entry);
        else if (kind === "sample") samples.push(entry);
        else if (kind === "bg") bg.push(entry);
      }
    }),
  );

  return {
    id: project.id as string,
    owner: project.owner as string,
    revision: project.revision == null ? null : Number(project.revision),
    data,
    audio,
    bg,
    samples,
  };
}

export async function publishProjectAsset(
  projectId: string,
  kind: CloudAssetKind,
  asset: CloudAsset,
): Promise<void> {
  const supabase = await getSupabase();
  const sha = await sha256Hex(asset.blob);
  const ext = extensionOf(asset.name);
  const storagePath = `${projectId}/${sha}.${ext}`;
  await uploadProjectAsset(projectId, storagePath, asset.blob);
  const { data: obsolete, error } = await supabase.rpc("replace_project_asset", {
    p_project: projectId,
    p_kind: kind,
    p_filename: asset.name,
    p_storage_path: storagePath,
    p_sha256: sha,
    p_bytes: asset.blob.size,
  });
  if (error) {
    await deleteProjectAsset(projectId, storagePath).catch(() => {});
    throw new Error(error.message);
  }
  for (const row of (obsolete ?? []) as { obsolete_path: string }[]) {
    await deleteProjectAsset(projectId, row.obsolete_path);
  }
}

export async function loadProjectAssets(
  projectId: string,
  filenames: string[],
): Promise<(CloudAsset & { kind: CloudAssetKind })[]> {
  const supabase = await getSupabase();
  if (!filenames.length) return [];
  const { data: rows, error } = await supabase
    .from("project_assets")
    .select("kind,filename,storage_path")
    .eq("project_id", projectId)
    .in("filename", filenames);
  if (error) throw new Error(error.message);

  const out: (CloudAsset & { kind: CloudAssetKind })[] = [];
  const downloads = await downloadProjectFiles(
    projectId,
    (rows ?? []).map((row) => row.storage_path as string),
  );
  for (const a of rows ?? []) {
    const blob = await (downloads.get(a.storage_path as string) ?? Promise.reject())
      .catch(() => null);
    const kind = assetKind(a.kind);
    if (!blob || !kind) continue;
    out.push({ name: a.filename as string, blob, kind });
  }
  return out;
}

export async function deleteProjectCloud(id: string): Promise<void> {
  await deleteProjectWithAssets(id);
}

export async function setProjectArchived(
  projectId: string,
  archived: boolean,
): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("set_project_archived", {
    p_project: projectId,
    p_archived: archived,
  });
  if (error) throw new Error(error.message);
}

async function sha256Hex(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  const extension = dot >= 0 ? filename.slice(dot + 1).toLowerCase() : "";
  return /^[a-z0-9]{1,8}$/.test(extension) ? extension : "bin";
}
