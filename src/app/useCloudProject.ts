import { useCallback, useState } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { logAnalyticsEvent } from "../lib/analytics";
import type { AuthUser } from "../lib/auth";
import type { CloudSyncStamp, DuplicateProjectMatch } from "../lib/cloud";
import {
  fetchProjectRevision,
  findDuplicateProjectsCloud,
  loadProjectCloud,
  saveProjectCloud,
} from "../lib/cloud";
import { normalizedChart, type CloudSync } from "../lib/cloudSync";
import { isOfflineError, linkUploadedMap, loadCloudCopy, type CloudCopy } from "../lib/cloudCopies";
import { cloudCopyId, cloudIdOfCopy, type SavedProject } from "../lib/persistence";
import type { AccessRole } from "../lib/collab";
import { myAccess } from "../lib/collab";
import type { SampleFile } from "../lib/mapSamples";
import type { NoteOp } from "../lib/ops";
import { getSupabaseToken } from "../lib/supabase";
import { playUiSound } from "../lib/uiSounds";
import type {
  BackgroundScope,
  Difficulty,
  LoadedFile,
  SongMeta,
  TimingPoint,
  ViewState,
} from "../types";
import { DEFAULT_VIEW } from "../types";
import type { ModalId } from "./appTypes";
import { decodeJwtClaims } from "./appUtils";
import { t } from "../lib/i18n/core";

/**
 * Saving the open map to the cloud and opening a cloud map. A first save
 * looks for a cloud map of the same song first, so it isn't uploaded twice.
 * Saving over a cloud map always names the revision being replaced: the open
 * map's goes through the session's CloudSync like its autosaves, and a map
 * chosen to overwrite is checked at the revision it has just before.
 */
/** How long opening a map waits for the previous map's last save. */
const FLUSH_BEFORE_OPEN_MS = 10_000;

/** How opening a cloud map went. */
export type CloudOpenResult =
  | "opened"
  /** From this device's copy, whose edits the cloud didn't have yet. */
  | "resumed"
  /** From this device's copy, because the cloud couldn't be reached. */
  | "offline"
  /** The cloud couldn't be reached and this device has no copy. */
  | "unreachable"
  | "failed";

export function useCloudProject({
  activeId,
  announceCloudSave,
  applySavedProject,
  assetAttemptsRef,
  audioFiles,
  authUser,
  authUserRef,
  bgFiles,
  bgScope,
  cloudProjectId,
  cloudSync,
  difficulties,
  flushPendingCloudSave,
  localEditVersionRef,
  localProjectId,
  markRecoverySaved,
  meta,
  opRedoRef,
  opUndoRef,
  pendingDocSyncRef,
  pendingSeekRef,
  publishedAssetBlobsRef,
  recoverySaveToken,
  refreshAuth,
  replaceProject,
  sampleFiles,
  setBgScope,
  setCloudError,
  setCloudOwnerId,
  setCloudProjectId,
  setImportingMap,
  setLocalProjectId,
  setModal,
  setMyRole,
  setView,
  timingPoints,
  view,
}: {
  activeId: string;
  /** Puts a map saved on this device into the editor, under the given local id. */
  applySavedProject: (saved: SavedProject, localId: string) => void;
  /** Tells collaborators about an explicit save, naming its revision. */
  announceCloudSave: (stamp: CloudSyncStamp) => void;
  assetAttemptsRef: MutableRefObject<Map<string, number>>;
  /** The songs some difficulty uses (useFilesInUse): a cloud save holds only these. */
  audioFiles: Record<string, LoadedFile>;
  authUser: AuthUser | null;
  authUserRef: MutableRefObject<AuthUser | null>;
  /** The backgrounds some difficulty uses. */
  bgFiles: Record<string, LoadedFile>;
  bgScope: BackgroundScope;
  cloudProjectId: string | null;
  cloudSync: CloudSync;
  difficulties: Difficulty[];
  /** Sends the open map's waiting save before another map replaces it. */
  flushPendingCloudSave: () => Promise<void>;
  localEditVersionRef: MutableRefObject<number>;
  localProjectId: string;
  markRecoverySaved: (forProject: string, token: number) => void;
  meta: SongMeta;
  opRedoRef: MutableRefObject<NoteOp[]>;
  opUndoRef: MutableRefObject<NoteOp[]>;
  pendingDocSyncRef: MutableRefObject<boolean>;
  pendingSeekRef: MutableRefObject<number | null>;
  publishedAssetBlobsRef: MutableRefObject<Map<string, Blob>>;
  recoverySaveToken: () => number;
  refreshAuth: () => Promise<void>;
  replaceProject: (next: { meta: SongMeta; timingPoints: TimingPoint[]; difficulties: Difficulty[]; activeId?: string; audioFiles?: Record<string, LoadedFile>; backgroundFiles?: Record<string, LoadedFile>; videoFiles?: Record<string, LoadedFile>; sampleFiles?: Record<string, SampleFile>; localProjectId?: string; needsSongHint?: boolean; }) => void;
  sampleFiles: Record<string, SampleFile>;
  setBgScope: Dispatch<SetStateAction<BackgroundScope>>;
  setCloudError: Dispatch<SetStateAction<string | null>>;
  setCloudOwnerId: Dispatch<SetStateAction<string | null>>;
  setCloudProjectId: Dispatch<SetStateAction<string | null>>;
  setImportingMap: Dispatch<SetStateAction<boolean>>;
  setLocalProjectId: Dispatch<SetStateAction<string>>;
  setModal: Dispatch<SetStateAction<ModalId>>;
  setMyRole: Dispatch<SetStateAction<AccessRole>>;
  setView: Dispatch<SetStateAction<ViewState>>;
  timingPoints: TimingPoint[];
  view: ViewState;
}) {
  const [cloudSaveStatus, setCloudSaveStatus] = useState<
    null | "saving" | "saved" | "error"
  >(null);
  const [duplicateCloudMatches, setDuplicateCloudMatches] = useState<
    DuplicateProjectMatch[] | null
  >(null);

  const handleCloudSave = useCallback(async (
    target: { overwriteId?: string; asNewMap?: boolean } = {},
  ) => {
    const { overwriteId, asNewMap = false } = target;
    if (!authUser) return;
    // The edits `data` below holds: counted before anything awaits, so an
    // edit made while this save runs stays unsaved and goes up next.
    const editVersion = localEditVersionRef.current;
    setCloudSaveStatus("saving");
    setCloudError(null);

    try {
      await refreshAuth();
    } catch {
    }
    const token = getSupabaseToken();
    const claims = token ? decodeJwtClaims(token) : null;
    const expired = !!claims?.exp && Date.now() >= claims.exp * 1000;
    if (!token || !claims || expired) {
      setCloudError(
        `Your osu! session isn't active (token ${
          expired ? "expired" : "missing"
        }). Log out and back in, then save again.`,
      );
      setCloudSaveStatus("error");
      return;
    }

    const recoveryToken = recoverySaveToken();
    try {
      const targetId = cloudProjectId ?? overwriteId ?? null;
      const creatingProject = !targetId;
      const data = { meta, timingPoints, difficulties, activeId, view, bgScope };
      if (creatingProject && !asNewMap) {
        const matches = await findDuplicateProjectsCloud(data);
        if (matches.length > 0) {
          setDuplicateCloudMatches(matches);
          setCloudSaveStatus(null);
          return;
        }
      }
      const assets = {
        audioFiles: Object.values(audioFiles).map((f) => ({
          name: f.name,
          blob: f.blob,
        })),
        bgFiles: Object.values(bgFiles).map((f) => ({
          name: f.name,
          blob: f.blob,
        })),
        sampleFiles: Object.values(sampleFiles),
      };
      let id: string;
      if (cloudProjectId) {
        // The open cloud map: in turn with its autosaves, against the
        // revision this copy is based on, merging a newer save if needed.
        const stamp = await cloudSync.save(
          async (saveData, expectedRevision, mutationId) => {
            const saved = await saveProjectCloud({
              ownerId: authUser.id,
              projectId: cloudProjectId,
              data: saveData,
              ...assets,
              mutationId,
              expectedRevision,
            });
            return { revision: saved.revision, mutationId, updatedBy: authUser.id };
          },
          { force: true },
        );
        if (cloudSync.isSaved(localEditVersionRef.current)) pendingDocSyncRef.current = false;
        if (stamp) announceCloudSave(stamp);
        id = cloudProjectId;
      } else {
        // A new map, or one the user chose to overwrite with this copy: the
        // overwrite still names the revision it replaces, so a save someone
        // makes in between isn't lost.
        const expectedRevision = targetId ? await fetchProjectRevision(targetId) : null;
        const saved = await saveProjectCloud({
          ownerId: authUser.id,
          projectId: targetId,
          data,
          ...assets,
          expectedRevision,
        });
        id = saved.id;
        cloudSync.reset(normalizedChart(data), saved.revision, editVersion);
      }
      publishedAssetBlobsRef.current = new Map([
        ...Object.values(audioFiles).map(
          (f) => [`audio:${f.name}`, f.blob] as const,
        ),
        ...Object.values(bgFiles).map(
          (f) => [`bg:${f.name}`, f.blob] as const,
        ),
      ]);
      setCloudProjectId(id);
      markRecoverySaved(localProjectId, recoveryToken);
      // A new map and an overwritten duplicate are both the caller's own.
      if (!cloudProjectId) {
        setCloudOwnerId(authUser.id);
        setMyRole("owner");
        // The local map is the cloud map from now on: it lists once, as the
        // cloud map, and this device keeps the cloud map's own copy, which
        // opens offline and syncs back. The local original stays, unlisted.
        if (cloudIdOfCopy(localProjectId) !== id) {
          linkUploadedMap(localProjectId, id);
          setLocalProjectId(cloudCopyId(id));
        }
      }
      setCloudSaveStatus("saved");
      playUiSound("saveToCloudDone");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Couldn't save to your account.";
      if (/row-level security|violates|not authorized|permission/i.test(msg)) {
        if (claims.sub !== authUser.id) {
          setCloudError(
            "Save rejected: your session token identifies a different account " +
              "than your profile. Log out and back in.",
          );
        } else if (claims.role !== "authenticated") {
          setCloudError(
            `Save rejected: token role is "${claims.role}", expected ` +
              `"authenticated". The Worker is minting tokens incorrectly.`,
          );
        } else {
          setCloudError(
            "Save rejected by the database. Your token looks valid but Supabase " +
              "isn't accepting it - the Worker's SUPABASE_JWT_SECRET must match " +
              "this project's JWT secret (and the legacy JWT secret must stay enabled).",
          );
          console.error(
            "[cloud] RLS rejection with a valid-looking token.",
            "front-end project:",
            import.meta.env.VITE_SUPABASE_URL,
            "| token sub:",
            claims.sub,
            "| role:",
            claims.role,
          );
        }
      } else {
        setCloudError(msg);
      }
      setCloudSaveStatus("error");
    }
  }, [
    announceCloudSave,
    setCloudError,
    setCloudOwnerId,
    setCloudProjectId,
    setLocalProjectId,
    setMyRole,
    cloudSync,
    localEditVersionRef,
    pendingDocSyncRef,
    publishedAssetBlobsRef,
    authUser,
    refreshAuth,
    cloudProjectId,
    meta,
    timingPoints,
    difficulties,
    activeId,
    view,
    bgScope,
    audioFiles,
    bgFiles,
    sampleFiles,
    localProjectId,
    markRecoverySaved,
    recoverySaveToken,
  ]);

  /**
   * Opens this device's copy of a cloud map as that map: from the cloud save
   * it was last in step with, so its own edits count as unsaved and the
   * session saves them, merging in anything newer the cloud has, as soon as
   * it can reach it.
   */
  const resumeCloudCopy = useCallback((copy: CloudCopy) => {
    const { saved, link } = copy;
    applySavedProject(saved, cloudCopyId(link.projectId));
    publishedAssetBlobsRef.current = new Map([
      ...(saved.audioFiles ?? []).map((a) => [`audio:${a.name}`, a.blob] as const),
      ...(saved.backgroundFiles ?? []).map((b) => [`bg:${b.name}`, b.blob] as const),
    ]);
    assetAttemptsRef.current.clear();
    // After applySavedProject, which clears the cloud link for a plain import.
    setCloudProjectId(link.projectId);
    setCloudOwnerId(link.owner);
    setMyRole(link.role);
    opUndoRef.current = [];
    opRedoRef.current = [];
    const editVersion = localEditVersionRef.current;
    cloudSync.reset(link.base, link.revision, editVersion);
    if (copy.unsynced) {
      localEditVersionRef.current = editVersion + 1;
      pendingDocSyncRef.current = true;
    }
    const me = authUserRef.current;
    if (me && link.owner !== me.id) {
      myAccess(link.projectId, me.id)
        .then(setMyRole)
        .catch(() => {});
    }
  }, [applySavedProject, assetAttemptsRef, authUserRef, cloudSync, localEditVersionRef, opRedoRef, opUndoRef, pendingDocSyncRef, publishedAssetBlobsRef, setCloudOwnerId, setCloudProjectId, setMyRole]);

  const loadCloudProject = useCallback(async (id: string): Promise<CloudOpenResult> => {
    setCloudError(null);
    setModal(null);
    setImportingMap(true);
    // The open map's waiting save goes out first, so reopening the same map
    // shows it and switching maps doesn't leave it behind.
    await Promise.race([
      flushPendingCloudSave(),
      new Promise<void>((resolve) => window.setTimeout(resolve, FLUSH_BEFORE_OPEN_MS)),
    ]);
    pendingDocSyncRef.current = false;
    // Drops any save or merge still queued for the map being closed.
    cloudSync.reset(null, null);
    localEditVersionRef.current = 0;
    // Edits this device holds that the cloud doesn't (made offline, or not
    // saved before the map closed) open first and go up merged; opening the
    // cloud's copy instead would save over them.
    const copy = await loadCloudCopy(id);
    if (copy?.unsynced) {
      resumeCloudCopy(copy);
      setImportingMap(false);
      return "resumed";
    }
    try {
      const proj = await loadProjectCloud(id);
      void logAnalyticsEvent("collab_joined", authUserRef.current?.id).catch(
        () => {},
      );
      publishedAssetBlobsRef.current = new Map([
        ...proj.audio.map((a) => [`audio:${a.name}`, a.blob] as const),
        ...proj.bg.map((b) => [`bg:${b.name}`, b.blob] as const),
      ]);
      assetAttemptsRef.current.clear();
      const loaded = (files: { name: string; blob: Blob }[]) =>
        Object.fromEntries(
          files.map((f) => [f.name, { name: f.name, url: URL.createObjectURL(f.blob), blob: f.blob }]),
        );
      // Where this map was left the last time it was open here.
      let remembered: { activeId?: string; playheadMs?: number } = {};
      try {
        const raw = localStorage.getItem(`mania:pos:${proj.id}`);
        if (raw) remembered = JSON.parse(raw) as typeof remembered;
      } catch {
      }
      const d = proj.data;
      const known = (id?: string) => !!id && (d.difficulties ?? []).some((x) => x.id === id);
      replaceProject({
        meta: d.meta,
        timingPoints: d.timingPoints,
        difficulties: d.difficulties ?? [],
        activeId: known(remembered.activeId) ? remembered.activeId : d.activeId,
        audioFiles: loaded(proj.audio),
        backgroundFiles: loaded(proj.bg),
        sampleFiles: Object.fromEntries(proj.samples.map((sample) => [sample.name, sample])),
        localProjectId: `cloud-${proj.id}`,
      });
      if (d.view) setView({ ...DEFAULT_VIEW, ...d.view });
      setBgScope(d.bgScope ?? "mapset");
      // The copy the editor now holds, and the revision it is: every save
      // from here is checked against it.
      cloudSync.reset(normalizedChart(d), proj.revision, localEditVersionRef.current);
      // After replaceProject, which clears the cloud link for a plain import.
      setCloudProjectId(proj.id);
      setCloudOwnerId(proj.owner);
      opUndoRef.current = [];
      opRedoRef.current = [];
      const me = authUserRef.current;
      if (me) {
        if (proj.owner === me.id) setMyRole("owner");
        else
          myAccess(proj.id, me.id)
            .then(setMyRole)
            .catch(() => setMyRole(null));
      }
      if (typeof remembered.playheadMs === "number") {
        pendingSeekRef.current = remembered.playheadMs;
      }
      return "opened";
    } catch (err) {
      if (isOfflineError(err)) {
        if (copy) {
          resumeCloudCopy(copy);
          return "offline";
        }
        setCloudError(t("cloud.offlineNoCopy"));
        return "unreachable";
      }
      setCloudError(
        err instanceof Error ? err.message : "Couldn't load that map.",
      );
      return "failed";
    } finally {
      setImportingMap(false);
    }
  }, [resumeCloudCopy, assetAttemptsRef, cloudSync, flushPendingCloudSave, localEditVersionRef, opRedoRef, opUndoRef, pendingDocSyncRef, pendingSeekRef, publishedAssetBlobsRef, replaceProject, authUserRef, setBgScope, setCloudError, setCloudOwnerId, setCloudProjectId, setImportingMap, setModal, setMyRole, setView]);

  return {
    cloudSaveStatus,
    duplicateCloudMatches,
    handleCloudSave,
    loadCloudProject,
    setCloudSaveStatus,
    setDuplicateCloudMatches,
  };
}
