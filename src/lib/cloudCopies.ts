import { normalizedChart, sameChart } from "./cloudSync";
import {
  cloudCopyId,
  cloudIdOfCopy,
  loadProject,
  type CloudCopyLink,
  type SavedProject,
} from "./persistence";

/**
 * A cloud map and its copy on this device, as one map.
 *
 * Opening a cloud map leaves a copy here (local id `cloud-<id>`), and a map
 * that started local and was saved to the cloud leaves its local original
 * behind. The start menu lists the cloud map once and opens it from here
 * when the cloud can't be reached, and edits made here go back to the cloud
 * when it opens online again, merged with any newer save.
 */

const UPLOADED_KEY = "cascade:uploaded-maps";

function readUploaded(): Record<string, string> {
  try {
    const raw = localStorage.getItem(UPLOADED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string" && !!entry[1],
      ),
    );
  } catch {
    return {};
  }
}

/** Notes that a local map was saved to the cloud as `cloudId`, so it lists and opens as that map. */
export function linkUploadedMap(localId: string, cloudId: string): void {
  if (cloudIdOfCopy(localId)) return;
  try {
    localStorage.setItem(UPLOADED_KEY, JSON.stringify({ ...readUploaded(), [localId]: cloudId }));
  } catch {
    // Without storage the local original just keeps its own entry.
  }
}

/** Every local map saved to the cloud from this device, by local id. */
export function uploadedMaps(): Record<string, string> {
  return readUploaded();
}

/** The cloud map a local entry stands for: a cloud map's copy, or a local map saved to the cloud. */
export function cloudMapOf(localId: string, uploaded: Record<string, string> = readUploaded()): string | null {
  return cloudIdOfCopy(localId) ?? uploaded[localId] ?? null;
}

/** Whether a failed request means the cloud couldn't be reached, rather than that it refused. */
export function isOfflineError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return (
    (error instanceof TypeError && /fetch|network|load/i.test(message)) ||
    /failed to fetch|networkerror|network request failed|load failed|err_internet|err_network/i.test(message)
  );
}

export type CloudCopy = {
  saved: SavedProject;
  link: CloudCopyLink;
  /** Edits the cloud doesn't have yet: made offline, or not saved before the map closed. */
  unsynced: boolean;
};

/** This device's copy of a cloud map, if it has one that knows which save it came from. */
export async function loadCloudCopy(projectId: string): Promise<CloudCopy | null> {
  const saved = await loadProject(cloudCopyId(projectId)).catch(() => null);
  const link = saved?.cloud;
  if (!saved || !link || link.projectId !== projectId) return null;
  return { saved, link, unsynced: hasUnsyncedEdits(saved, link) };
}

export function hasUnsyncedEdits(saved: SavedProject, link: CloudCopyLink): boolean {
  if (!link.base) return false;
  const chart = normalizedChart({
    meta: saved.meta,
    timingPoints: saved.timingPoints,
    difficulties: saved.difficulties,
  });
  return !sameChart(chart, link.base);
}
