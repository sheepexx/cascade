import { afterEach, describe, expect, it, vi } from "vitest";
import {
  allowedContentType,
  applyAssetResponseSecurity,
  handleStorageRoute,
  r2BucketUsage,
  resolveRange,
  type StorageAuthContext,
  type WorkerEnv,
} from "./storage";
import { DISCORD_OFF } from "./testEnv";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("asset content security", () => {
  it("allows supported media and archive types but rejects active documents", () => {
    expect(allowedContentType("image/png")).toBe(true);
    expect(allowedContentType("audio/mpeg")).toBe(true);
    expect(allowedContentType("application/ogg")).toBe(true);
    expect(allowedContentType("video/webm")).toBe(true);
    expect(allowedContentType("application/zip")).toBe(true);

    expect(allowedContentType("image/svg+xml")).toBe(false);
    expect(allowedContentType("text/html")).toBe(false);
    expect(allowedContentType("application/xhtml+xml")).toBe(false);
    expect(allowedContentType("application/xml")).toBe(false);
  });

  it("forces previously stored active content to download as inert bytes", () => {
    const headers = new Headers({ "Content-Type": "image/svg+xml" });

    applyAssetResponseSecurity(headers);

    expect(headers.get("Content-Type")).toBe("application/octet-stream");
    expect(headers.get("Content-Disposition")).toBe("attachment");
    expect(headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(headers.get("Content-Security-Policy")).toContain("default-src 'none'");
  });

  it("keeps safe media inline while still applying a sandbox policy", () => {
    const headers = new Headers({ "Content-Type": "image/jpeg" });

    applyAssetResponseSecurity(headers);

    expect(headers.get("Content-Type")).toBe("image/jpeg");
    expect(headers.has("Content-Disposition")).toBe(false);
    expect(headers.get("Content-Security-Policy")).toContain("sandbox");
  });
});

describe("shared publication ownership", () => {
  const owner = "6994f386-9685-416b-91c1-a9e47880d799";
  const projectId = "15dfbb4a-41d7-4a90-8213-3cb62649ae91";
  const auth: StorageAuthContext = {
    uid: owner,
    isAdmin: false,
    supabaseToken: "user-token",
  };

  it("rejects an upload that omits its project id", async () => {
    const put = vi.fn();
    const env = sharedUploadEnv(put);
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([])));
    const request = sharedUploadRequest();

    const response = await handleStorageRoute(
      request,
      new URL(request.url),
      env,
      async () => auth,
    );

    expect(response?.status).toBe(400);
    expect(await response?.json()).toEqual({ error: "valid project id required" });
    expect(put).not.toHaveBeenCalled();
  });

  it("rejects an upload for a project the caller does not own", async () => {
    const put = vi.fn();
    const env = sharedUploadEnv(put);
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([])));
    const request = sharedUploadRequest(projectId);

    const response = await handleStorageRoute(
      request,
      new URL(request.url),
      env,
      async () => auth,
    );

    expect(response?.status).toBe(403);
    expect(await response?.json()).toEqual({
      error: "only the project owner can publish",
    });
    expect(put).not.toHaveBeenCalled();
  });

  it("uploads only after the caller's project ownership is confirmed", async () => {
    const put = vi.fn(async (key: string) => ({
      key,
      size: 3,
      etag: "etag",
    }));
    const env = sharedUploadEnv(put);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([{ id: projectId }]))
      .mockResolvedValueOnce(jsonResponse([]));
    vi.stubGlobal("fetch", fetchMock);
    const request = sharedUploadRequest(projectId);

    const response = await handleStorageRoute(
      request,
      new URL(request.url),
      env,
      async () => auth,
    );

    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({
      path: `${owner}/testslug/card.png`,
      bytes: 3,
    });
    expect(put).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0][0])).toContain(`/projects?`);
    expect(String(fetchMock.mock.calls[1][0])).toContain(`/shared_maps?`);
  });

  it("lets the owner publish a new version of a link into a revision folder", async () => {
    const put = vi.fn(async (key: string) => ({ key, size: 3, etag: "etag" }));
    const env = sharedUploadEnv(put);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse([{ id: projectId }]))
        .mockResolvedValueOnce(jsonResponse([{ id: "row", owner }])),
    );
    const request = sharedUploadRequest(projectId, "rabc12345/card.png");

    const response = await handleStorageRoute(request, new URL(request.url), env, async () => auth);

    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({ path: `${owner}/testslug/rabc12345/card.png` });
  });

  it("keeps the live files of a published link from being overwritten", async () => {
    const put = vi.fn();
    const env = sharedUploadEnv(put);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse([{ id: projectId }]))
        .mockResolvedValueOnce(jsonResponse([{ id: "row", owner }])),
    );
    const request = sharedUploadRequest(projectId);

    const response = await handleStorageRoute(request, new URL(request.url), env, async () => auth);

    expect(response?.status).toBe(409);
    expect(put).not.toHaveBeenCalled();
  });

  it("refuses a new version of someone else's link", async () => {
    const put = vi.fn();
    const env = sharedUploadEnv(put);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse([{ id: projectId }]))
        .mockResolvedValueOnce(
          jsonResponse([{ id: "row", owner: "0d6e64b0-4cf4-4a39-9a43-5d1c46f3c3a1" }]),
        ),
    );
    const request = sharedUploadRequest(projectId, "rabc12345/card.png");

    const response = await handleStorageRoute(request, new URL(request.url), env, async () => auth);

    expect(response?.status).toBe(409);
    expect(put).not.toHaveBeenCalled();
  });

  it("prunes only the files a link no longer points at", async () => {
    const keys = [
      `${owner}/testslug/audio-0.mp3`,
      `${owner}/testslug/preview.mp3`,
      `${owner}/testslug/card.png`,
      `${owner}/testslug/rnew12345/audio-0.mp3`,
      `${owner}/testslug/rnew12345/card.png`,
      `${owner}/testslug/rfailed99/audio-0.mp3`,
    ];
    const deleted: string[] = [];
    const bucket = {
      async list() {
        return { objects: keys.map((key) => ({ key, size: 1 })), truncated: false };
      },
      async delete(batch: string[]) {
        deleted.push(...batch);
      },
    } as unknown as R2Bucket;
    const env = { ...sharedUploadEnv(vi.fn()), SHARED_ASSETS: bucket };
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse([
        {
          owner,
          audio_path: `${owner}/testslug/rnew12345/audio-0.mp3`,
          audio_paths: { "song.mp3": `${owner}/testslug/rnew12345/audio-0.mp3` },
          bg_path: null,
          card_path: `${owner}/testslug/rnew12345/card.png`,
        },
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://worker.test/storage/shared/testslug?prune=true", {
      method: "DELETE",
    });

    const response = await handleStorageRoute(request, new URL(request.url), env, async () => auth);

    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({ pruned: 4 });
    expect(deleted.sort()).toEqual(
      [
        `${owner}/testslug/audio-0.mp3`,
        `${owner}/testslug/preview.mp3`,
        `${owner}/testslug/card.png`,
        `${owner}/testslug/rfailed99/audio-0.mp3`,
      ].sort(),
    );
    expect(String(fetchMock.mock.calls[0][0])).toContain("/shared_maps?");
  });

  it("does not prune someone else's link", async () => {
    const bucket = { list: vi.fn(), delete: vi.fn() } as unknown as R2Bucket;
    const env = { ...sharedUploadEnv(vi.fn()), SHARED_ASSETS: bucket };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        jsonResponse([
          {
            owner: "0d6e64b0-4cf4-4a39-9a43-5d1c46f3c3a1",
            audio_path: null,
            audio_paths: {},
            bg_path: null,
            card_path: null,
          },
        ]),
      ),
    );
    const request = new Request("https://worker.test/storage/shared/testslug?prune=true", {
      method: "DELETE",
    });

    const response = await handleStorageRoute(request, new URL(request.url), env, async () => auth);

    expect(response?.status).toBe(403);
    expect(bucket.delete).not.toHaveBeenCalled();
  });

  function sharedUploadRequest(ownedProjectId?: string, path = "card.png"): Request {
    const query = ownedProjectId ? `?projectId=${ownedProjectId}` : "";
    return new Request(`https://worker.test/storage/shared/testslug/${path}${query}`, {
      method: "PUT",
      headers: {
        "Content-Length": "3",
        "Content-Type": "image/png",
      },
      body: "png",
    });
  }

  function sharedUploadEnv(put: ReturnType<typeof vi.fn>): WorkerEnv {
    const bucket = {
      put,
      async list() {
        return { objects: [], delimitedPrefixes: [], truncated: false };
      },
    } as unknown as R2Bucket;
    return {
      PROJECT_ASSETS: bucket,
      SHARED_ASSETS: bucket,
      CLIENT_ID: "60987",
      FRONTEND_URL: "https://cascade.sheepex.net",
      OSU_REDIRECT_URI:
        "https://mania-editor.noahcraft01.workers.dev/auth/osu/callback",
      SUPABASE_URL: "https://splqsxhwdusjeqthinxz.supabase.co",
      SUPABASE_STORAGE_FALLBACK: "false",
      SUPABASE_STORAGE_ALLOWANCE_BYTES: "1073741824",
      R2_STORAGE_ALLOWANCE_BYTES: "10737418240",
      MAX_ASSET_BYTES: "62914560",
      ...DISCORD_OFF,
      CLIENT_SECRET: "client-secret",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
      SUPABASE_JWT_SECRET: "jwt-secret",
      COOKIE_SECRET: "cookie-secret",
    };
  }

  function jsonResponse(value: unknown): Response {
    return new Response(JSON.stringify(value), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
});

describe("project deletion", () => {
  const projectId = "15dfbb4a-41d7-4a90-8213-3cb62649ae91";
  const owner = "6994f386-9685-416b-91c1-a9e47880d799";
  const path = `${projectId}/asset.mp3`;
  const auth: StorageAuthContext = {
    uid: owner,
    isAdmin: false,
    supabaseToken: "user-token",
  };

  it("deletes the database row before removing both storage prefixes", async () => {
    const events: string[] = [];
    const env = deleteEnv(events);
    vi.stubGlobal("fetch", deleteFetch(events));

    const request = new Request(`https://worker.test/storage/projects/${projectId}`, {
      method: "DELETE",
    });
    const response = await handleStorageRoute(
      request,
      new URL(request.url),
      env,
      async () => auth,
    );

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ deleted: true, warnings: [] });
    expect(events.indexOf("database-delete")).toBeLessThan(
      events.indexOf("r2-delete"),
    );
    expect(events.indexOf("database-delete")).toBeLessThan(
      events.indexOf("supabase-delete"),
    );
  });

  it("reports cleanup warnings after the database row is safely deleted", async () => {
    const events: string[] = [];
    const env = deleteEnv(events, true);
    vi.stubGlobal("fetch", deleteFetch(events));

    const request = new Request(`https://worker.test/storage/projects/${projectId}`, {
      method: "DELETE",
    });
    const response = await handleStorageRoute(
      request,
      new URL(request.url),
      env,
      async () => auth,
    );

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({
      deleted: true,
      warnings: ["R2 deletion failed"],
    });
    expect(events).toContain("database-delete");
  });

  it("does not remove files for a user who does not own the project", async () => {
    const events: string[] = [];
    const env = deleteEnv(events);
    vi.stubGlobal("fetch", deleteFetch(events));

    const request = new Request(`https://worker.test/storage/projects/${projectId}`, {
      method: "DELETE",
    });
    const response = await handleStorageRoute(
      request,
      new URL(request.url),
      env,
      async () => ({ ...auth, uid: "a9f1fc19-35dd-49e5-8375-c83eeed34ca3" }),
    );

    expect(response?.status).toBe(403);
    expect(events).toEqual(["project-read"]);
  });

  function deleteEnv(events: string[], failR2 = false): WorkerEnv {
    let listed = false;
    const object: R2Object = {
      key: path,
      version: "version",
      size: 10,
      etag: "etag",
      httpEtag: '"etag"',
      checksums: { toJSON: () => ({}) },
      uploaded: new Date(0),
      storageClass: "Standard",
      writeHttpMetadata() {},
    };
    const projectBucket: R2Bucket = {
      async head() {
        throw new Error("not implemented");
      },
      async get() {
        throw new Error("not implemented");
      },
      async put() {
        throw new Error("not implemented");
      },
      async createMultipartUpload() {
        throw new Error("not implemented");
      },
      resumeMultipartUpload() {
        throw new Error("not implemented");
      },
      async list() {
        events.push("r2-list");
        if (listed) {
          return { objects: [], delimitedPrefixes: [], truncated: false };
        }
        listed = true;
        return {
          objects: [object],
          delimitedPrefixes: [],
          truncated: false,
        };
      },
      async delete() {
        events.push("r2-delete");
        if (failR2) throw new Error("R2 deletion failed");
      },
    };
    return {
      PROJECT_ASSETS: projectBucket,
      SHARED_ASSETS: projectBucket,
      CLIENT_ID: "60987",
      FRONTEND_URL: "https://cascade.sheepex.net",
      OSU_REDIRECT_URI:
        "https://mania-editor.noahcraft01.workers.dev/auth/osu/callback",
      SUPABASE_URL: "https://splqsxhwdusjeqthinxz.supabase.co",
      SUPABASE_STORAGE_FALLBACK: "false",
      SUPABASE_STORAGE_ALLOWANCE_BYTES: "1073741824",
      R2_STORAGE_ALLOWANCE_BYTES: "10737418240",
      MAX_ASSET_BYTES: "62914560",
      ...DISCORD_OFF,
      CLIENT_SECRET: "client-secret",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
      SUPABASE_JWT_SECRET: "jwt-secret",
      COOKIE_SECRET: "cookie-secret",
    };
  }

  function deleteFetch(events: string[]) {
    return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/rest/v1/projects?") && init?.method === "DELETE") {
        events.push("database-delete");
        return jsonResponse([{ id: projectId }]);
      }
      if (url.includes("/rest/v1/projects?")) {
        events.push("project-read");
        return jsonResponse([{ id: projectId, owner }]);
      }
      if (url.includes("/rest/v1/project_assets?")) {
        events.push("assets-read");
        return jsonResponse([{ storage_path: path }]);
      }
      if (url.includes("/storage/v1/object/list/maps")) {
        events.push("supabase-list");
        return jsonResponse([
          { id: "object-id", name: "asset.mp3", metadata: { size: 10 } },
        ]);
      }
      if (url.includes("/storage/v1/object/maps")) {
        events.push("supabase-delete");
        return jsonResponse({});
      }
      return new Response(null, { status: 404 });
    });
  }

  function jsonResponse(value: unknown): Response {
    return new Response(JSON.stringify(value), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
});

describe("account skin storage", () => {
  const owner = "6994f386-9685-416b-91c1-a9e47880d799";
  const sha256 = "a".repeat(64);
  const storagePath = `users/${owner}/skins/1/${sha256}.osk`;
  const skin = {
    id: "15dfbb4a-41d7-4a90-8213-3cb62649ae91",
    user_id: owner,
    slot: 1,
    filename: "cloud-skin.osk",
    storage_path: storagePath,
    sha256,
    bytes: 9,
    updated_at: "2026-08-13T12:00:00.000Z",
  };
  const auth: StorageAuthContext = {
    uid: owner,
    isAdmin: false,
    supabaseToken: "user-token",
  };

  it("stores a user-namespaced object and upserts its slot metadata", async () => {
    const events: string[] = [];
    const env = skinEnv(events);
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        events.push("metadata-upsert");
        return jsonResponse([skin]);
      }
      events.push("metadata-read");
      return jsonResponse([]);
    });
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request(
      `https://worker.test/storage/users/skins/1/${sha256}.osk?filename=cloud-skin.osk`,
      {
        method: "PUT",
        headers: {
          "Content-Length": "9",
          "Content-Type": "application/zip",
        },
        body: "skin-data",
      },
    );

    const response = await handleStorageRoute(
      request,
      new URL(request.url),
      env,
      async () => auth,
    );

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ skin });
    expect(events).toEqual(["metadata-read", `r2-put:${storagePath}`, "metadata-upsert"]);
    const upsert = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(String(upsert?.[0])).toContain("on_conflict=user_id%2Cslot");
    expect(JSON.parse(String(upsert?.[1]?.body))).toMatchObject({
      user_id: owner,
      slot: 1,
      filename: "cloud-skin.osk",
      storage_path: storagePath,
      sha256,
      bytes: 9,
    });
  });

  it("requires an authenticated account before reading a skin slot", async () => {
    const events: string[] = [];
    const env = skinEnv(events);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://worker.test/storage/users/skins/1");

    const response = await handleStorageRoute(
      request,
      new URL(request.url),
      env,
      async () => null,
    );

    expect(response?.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it("resolves metadata without downloading the object for a HEAD request", async () => {
    const events: string[] = [];
    const env = skinEnv(events);
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([skin])));
    const request = new Request("https://worker.test/storage/users/skins/1", {
      method: "HEAD",
    });

    const response = await handleStorageRoute(
      request,
      new URL(request.url),
      env,
      async () => auth,
    );

    expect(response?.status).toBe(200);
    expect(response?.headers.get("Content-Length")).toBe("9");
    expect(events).toEqual([`r2-head:${storagePath}`]);
  });

  it("deletes metadata before removing the stored object", async () => {
    const events: string[] = [];
    const env = skinEnv(events);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "DELETE") events.push("metadata-delete");
        return jsonResponse([{ id: skin.id, storage_path: storagePath }]);
      }),
    );
    const request = new Request("https://worker.test/storage/users/skins/1", {
      method: "DELETE",
    });

    const response = await handleStorageRoute(
      request,
      new URL(request.url),
      env,
      async () => auth,
    );

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ deleted: true, warnings: [] });
    expect(events).toEqual(["metadata-delete", `r2-delete:${storagePath}`]);
  });

  function skinEnv(events: string[]): WorkerEnv {
    const object = (key: string): R2Object => ({
      key,
      version: "version",
      size: 9,
      etag: "etag",
      httpEtag: '"etag"',
      checksums: { toJSON: () => ({}) },
      uploaded: new Date(0),
      storageClass: "Standard",
      writeHttpMetadata() {},
    });
    const bucket: R2Bucket = {
      async head(key) {
        events.push(`r2-head:${key}`);
        return object(key);
      },
      async get() {
        throw new Error("not implemented");
      },
      async put(key) {
        events.push(`r2-put:${key}`);
        return object(key);
      },
      async createMultipartUpload() {
        throw new Error("not implemented");
      },
      resumeMultipartUpload() {
        throw new Error("not implemented");
      },
      async list() {
        return { objects: [], delimitedPrefixes: [], truncated: false };
      },
      async delete(keys) {
        const values = typeof keys === "string" ? [keys] : keys;
        for (const key of values) events.push(`r2-delete:${key}`);
      },
    };
    return {
      PROJECT_ASSETS: bucket,
      SHARED_ASSETS: bucket,
      CLIENT_ID: "60987",
      FRONTEND_URL: "https://cascade.sheepex.net",
      OSU_REDIRECT_URI:
        "https://mania-editor.noahcraft01.workers.dev/auth/osu/callback",
      SUPABASE_URL: "https://splqsxhwdusjeqthinxz.supabase.co",
      SUPABASE_STORAGE_FALLBACK: "false",
      SUPABASE_STORAGE_ALLOWANCE_BYTES: "1073741824",
      R2_STORAGE_ALLOWANCE_BYTES: "10737418240",
      MAX_ASSET_BYTES: "62914560",
      ...DISCORD_OFF,
      CLIENT_SECRET: "client-secret",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
      SUPABASE_JWT_SECRET: "jwt-secret",
      COOKIE_SECRET: "cookie-secret",
    };
  }

  function jsonResponse(value: unknown): Response {
    return new Response(JSON.stringify(value), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
});

describe("r2BucketUsage", () => {
  it("adds object sizes across paginated bucket listings", async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({
        objects: [{ size: 120 }, { size: 80 }],
        truncated: true,
        cursor: "next-page",
      })
      .mockResolvedValueOnce({
        objects: [{ size: 25 }],
        truncated: false,
      });

    await expect(
      r2BucketUsage({ list } as unknown as R2Bucket),
    ).resolves.toEqual({ bytes: 225, objects: 3 });
    expect(list).toHaveBeenNthCalledWith(1, { limit: 1000 });
    expect(list).toHaveBeenNthCalledWith(2, {
      limit: 1000,
      cursor: "next-page",
    });
  });
});

describe("resolveRange", () => {
  it("ignores an undefined suffix on offset ranges", () => {
    const range = {
      offset: 0,
      length: 1024,
      suffix: undefined,
    } as unknown as R2Range;
    expect(resolveRange(range, 160496)).toEqual({ offset: 0, length: 1024 });
  });

  it("resolves suffix and open-ended ranges", () => {
    expect(resolveRange({ suffix: 512 }, 4096)).toEqual({
      offset: 3584,
      length: 512,
    });
    expect(resolveRange({ offset: 1024 }, 4096)).toEqual({
      offset: 1024,
      length: 3072,
    });
  });
});

describe("project file links and caching", () => {
  const owner = "8c1f6e4e-0f3c-4c3e-9b3a-1c2d3e4f5a6b";
  const projectA = "11111111-1111-4111-8111-111111111111";
  const projectB = "22222222-2222-4222-8222-222222222222";
  const sha = "a".repeat(64);
  const auth: StorageAuthContext = { uid: owner, isAdmin: false, supabaseToken: "user-token" };

  function env(bucket?: Partial<R2Bucket>): WorkerEnv {
    const store = (bucket ?? {}) as R2Bucket;
    return {
      PROJECT_ASSETS: store,
      SHARED_ASSETS: store,
      CLIENT_ID: "60987",
      FRONTEND_URL: "https://cascade.sheepex.net",
      OSU_REDIRECT_URI: "https://mania-editor.noahcraft01.workers.dev/auth/osu/callback",
      SUPABASE_URL: "https://splqsxhwdusjeqthinxz.supabase.co",
      SUPABASE_STORAGE_FALLBACK: "false",
      SUPABASE_STORAGE_ALLOWANCE_BYTES: "1073741824",
      R2_STORAGE_ALLOWANCE_BYTES: "10737418240",
      MAX_ASSET_BYTES: "62914560",
      ...DISCORD_OFF,
      CLIENT_SECRET: "client-secret",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
      SUPABASE_JWT_SECRET: "jwt-secret",
      COOKIE_SECRET: "cookie-secret",
    };
  }

  const json = (value: unknown, status = 200) =>
    new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

  const signRequest = (paths: string[]) =>
    new Request("https://worker.test/storage/projects/signed-urls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paths }),
    });

  it("signs files of several projects with one access check, the same link all hour", async () => {
    const fetchMock = vi.fn(async () => json([projectA]));
    vi.stubGlobal("fetch", fetchMock);
    const paths = [`${projectA}/${sha}.jpg`, `${projectB}/${sha}.jpg`];

    const first = await handleStorageRoute(signRequest(paths), new URL("https://worker.test/storage/projects/signed-urls"), env(), async () => auth);
    const second = await handleStorageRoute(signRequest(paths), new URL("https://worker.test/storage/projects/signed-urls"), env(), async () => auth);

    const a = (await first?.json()) as { urls: Record<string, string> };
    const b = (await second?.json()) as { urls: Record<string, string> };
    expect(Object.keys(a.urls)).toEqual([`${projectA}/${sha}.jpg`]);
    expect(a.urls).toEqual(b.urls);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain("/rpc/viewable_projects");
  });

  it("checks each project on its own before migration 0051", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("viewable_projects")) return json({ code: "PGRST202" }, 404);
      const { pid } = JSON.parse(String(init?.body)) as { pid: string };
      return json(pid === projectB);
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = await handleStorageRoute(
      signRequest([`${projectA}/${sha}.jpg`, `${projectB}/${sha}.jpg`]),
      new URL("https://worker.test/storage/projects/signed-urls"),
      env(),
      async () => auth,
    );
    const { urls } = (await response?.json()) as { urls: Record<string, string> };
    expect(Object.keys(urls)).toEqual([`${projectB}/${sha}.jpg`]);
  });

  it("lets browsers keep a hash-named project file, but not other private files", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(true)));
    const object = (key: string) => ({
      key,
      size: 3,
      httpEtag: '"etag"',
      body: new Blob(["mp3"]).stream(),
      writeHttpMetadata(headers: Headers) {
        headers.set("Content-Type", "audio/mpeg");
        headers.set("Cache-Control", "private, no-store");
      },
    });
    const bucket = { get: vi.fn(async (key: string) => object(key)) } as unknown as R2Bucket;
    const get = (path: string) => {
      const request = new Request(`https://worker.test/storage/projects/${projectA}/${path}`);
      return handleStorageRoute(request, new URL(request.url), env(bucket), async () => auth);
    };

    const hashed = await get(`${sha}.mp3`);
    expect(hashed?.status).toBe(200);
    expect(hashed?.headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
    const named = await get("song.mp3");
    expect(named?.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("keeps a published link's chart file when pruning", async () => {
    const keys = [`${owner}/testslug/rnew12345/chart.json.gz`, `${owner}/testslug/chart.json.gz`];
    const deleted: string[] = [];
    const bucket = {
      async list() {
        return { objects: keys.map((key) => ({ key, size: 1 })), truncated: false };
      },
      async delete(batch: string[]) {
        deleted.push(...batch);
      },
    } as unknown as R2Bucket;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json([
          {
            owner,
            audio_path: null,
            audio_paths: {},
            bg_path: null,
            card_path: null,
            data_path: `${owner}/testslug/rnew12345/chart.json.gz`,
          },
        ]),
      ),
    );
    const request = new Request("https://worker.test/storage/shared/testslug?prune=true", { method: "DELETE" });
    const response = await handleStorageRoute(request, new URL(request.url), env(bucket), async () => auth);
    expect(response?.status).toBe(200);
    expect(deleted).toEqual([`${owner}/testslug/chart.json.gz`]);
  });
});
