import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_APP_SETTINGS, DEFAULT_VIEW, type Difficulty, type ManiaNote } from "../types";
import {
  cloudMapOf,
  hasUnsyncedEdits,
  isOfflineError,
  linkUploadedMap,
  loadCloudCopy,
  uploadedMaps,
} from "./cloudCopies";
import { sameChart } from "./cloudSync";
import { chartOnly } from "./projectVault";
import {
  cloudCopyId,
  cloudIdOfCopy,
  PROJECT_VERSION,
  saveProject,
  type CloudCopyLink,
  type SavedProject,
} from "./persistence";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, String(value)),
    removeItem: (key) => void map.delete(key),
    clear: () => map.clear(),
    key: (index) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  };
}

const hard = (notes: Difficulty["notes"]): Difficulty =>
  ({ id: "hard", name: "Hard", keyCount: 4, notes, timingPoints: [] }) as unknown as Difficulty;

const chart = (notes: Difficulty["notes"]) => ({
  meta: { title: "INORI NO HOSHI", artist: "Juka_Box", creator: "azikasa", titleUnicode: "祈りの星" },
  timingPoints: [],
  difficulties: [hard(notes)],
});

const note = (startTime: number, column: number): ManiaNote => ({ id: `${startTime}-${column}`, startTime, column });

function savedCopy(notes: Difficulty["notes"], link: CloudCopyLink | undefined): SavedProject {
  const c = chart(notes);
  return {
    version: PROJECT_VERSION,
    savedAt: Date.now(),
    meta: c.meta as SavedProject["meta"],
    timingPoints: c.timingPoints,
    difficulties: c.difficulties,
    activeId: "hard",
    view: DEFAULT_VIEW,
    appSettings: DEFAULT_APP_SETTINGS,
    bgScope: "mapset",
    ...(link ? { cloud: link } : {}),
  };
}

beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));

describe("cloud map copies", () => {
  it("names a cloud map's copy and reads the map back from it", () => {
    expect(cloudCopyId("abc")).toBe("cloud-abc");
    expect(cloudIdOfCopy("cloud-abc")).toBe("abc");
    expect(cloudIdOfCopy("local-123")).toBeNull();
    expect(cloudIdOfCopy("cloud-")).toBeNull();
  });

  it("lists a local map saved to the cloud as that cloud map", () => {
    linkUploadedMap("local-1", "abc");
    linkUploadedMap("cloud-xyz", "xyz");
    expect(uploadedMaps()).toEqual({ "local-1": "abc" });
    expect(cloudMapOf("local-1")).toBe("abc");
    expect(cloudMapOf("cloud-xyz")).toBe("xyz");
    expect(cloudMapOf("local-2")).toBeNull();
  });

  it("tells an unreachable cloud from one that refused", () => {
    expect(isOfflineError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isOfflineError(new Error("TypeError: NetworkError when attempting to fetch resource."))).toBe(true);
    expect(isOfflineError(new Error("Load failed"))).toBe(true);
    expect(isOfflineError(new Error("JSON object requested, multiple (or no) rows returned"))).toBe(false);
    expect(isOfflineError(new Error("new row violates row-level security policy"))).toBe(false);
    vi.stubGlobal("navigator", { onLine: false });
    expect(isOfflineError(new Error("anything"))).toBe(true);
    vi.unstubAllGlobals();
    vi.stubGlobal("localStorage", memoryStorage());
  });

  it("knows whether the copy holds edits the cloud save doesn't", () => {
    const base = chart([note(100, 0)]);
    const link: CloudCopyLink = { projectId: "abc", owner: "me", role: "owner", revision: 4, base };
    expect(hasUnsyncedEdits(savedCopy([note(100, 0)], link), link)).toBe(false);
    expect(hasUnsyncedEdits(savedCopy([note(100, 0), note(200, 1)], link), link)).toBe(true);
    expect(hasUnsyncedEdits(savedCopy([note(200, 1)], link), { ...link, base: null })).toBe(false);
    expect(sameChart(base, chart([note(100, 0)]))).toBe(true);
  });

  it("opens a copy saved on this device with the cloud save it is based on", async () => {
    const base = chart([note(100, 0)]);
    const link: CloudCopyLink = { projectId: "map-1", owner: "me", role: "editor", revision: 7, base };
    await saveProject(savedCopy([note(100, 0), note(300, 2)], link), cloudCopyId("map-1"));

    const copy = await loadCloudCopy("map-1");
    expect(copy?.link).toMatchObject({ projectId: "map-1", role: "editor", revision: 7 });
    expect(copy?.unsynced).toBe(true);
    expect(copy?.saved.difficulties[0].notes).toHaveLength(2);
    expect(await loadCloudCopy("map-2")).toBeNull();

    // A copy that names another map, or none, isn't this map's.
    await saveProject(savedCopy([], { ...link, projectId: "other" }), cloudCopyId("map-3"));
    expect(await loadCloudCopy("map-3")).toBeNull();
  });

  it("leaves the sync point out of the desktop history", () => {
    const link: CloudCopyLink = { projectId: "abc", owner: null, role: null, revision: 1, base: chart([]) };
    expect(JSON.parse(chartOnly(savedCopy([], link)))).not.toHaveProperty("cloud");
  });
});
