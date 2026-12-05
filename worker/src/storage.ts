import { SignJWT, jwtVerify } from "jose";

export type WorkerEnv = Env & {
  CLIENT_SECRET: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SUPABASE_JWT_SECRET: string;
  COOKIE_SECRET: string;
  /** Discord sign-in and the bot. Optional: without them Discord stays off. */
  DISCORD_CLIENT_SECRET?: string;
  DISCORD_BOT_TOKEN?: string;
};

export type StorageAuthContext = {
  uid: string;
  isAdmin: boolean;
  supabaseToken: string;
};

type StorageAuthenticator = () => Promise<StorageAuthContext | null>;

type SharedMapStorageRow = {
  id: string;
  owner: string;
};

/** What a shared map's row points at, for pruning the files it no longer uses. */
export type SharedMapAssetRow = {
  owner: string;
  audio_path: string | null;
  audio_paths: Record<string, string> | null;
  bg_path: string | null;
  card_path: string | null;
  /** The published chart (migration 0051); missing before it. */
  data_path?: string | null;
};

type UserMenuBackgroundRow = {
  id: string;
  user_id: string;
  filename: string;
  storage_path: string;
  sha256: string;
  bytes: number | string;
  width: number;
  height: number;
  updated_at: string;
};

// Kept in step with the CHECK constraints in migration 0032; the SPA already
// compresses to well inside these, so a request outside them is a bad client.
const MENU_BACKGROUND_MAX_BYTES = 8 * 1024 * 1024;
const MENU_BACKGROUND_BOUNDS = {
  minWidth: 1280,
  minHeight: 720,
  maxWidth: 3840,
  maxHeight: 2160,
} as const;
const MENU_BACKGROUND_COLUMNS =
  "id,user_id,filename,storage_path,sha256,bytes,width,height,updated_at";

type MapCardRow = {
  id: string;
  user_id: string;
  slug: string;
  map_key: string;
  storage_path: string;
  bytes: number | string;
  width: number;
  height: number;
  version: number;
  updated_at: string;
};

const MAP_CARD_MAX_BYTES = 8 * 1024 * 1024;
const MAP_CARD_MAX_SIDE = 4096;
const MAP_CARD_LIMIT = 100;
const MAP_CARD_KEY_RE = /^[A-Za-z0-9_.:-]{1,200}$/;
const MAP_CARD_SLUG_ALPHABET = "abcdefghijkmnopqrstuvwxyz23456789";
const MAP_CARD_CACHE_CONTROL = "public, max-age=300";
const MAP_CARD_COLUMNS =
  "id,user_id,slug,map_key,storage_path,bytes,width,height,version,updated_at";

type UserSkinRow = {
  id: string;
  user_id: string;
  slot: number;
  filename: string;
  storage_path: string;
  sha256: string;
  bytes: number | string;
  updated_at: string;
};

type StorageListEntry = {
  id?: string | null;
  name?: string;
  metadata?: {
    size?: number | string | null;
  } | null;
};

type StorageUsage = {
  bytes: number;
  objects: number;
};

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const UUID_RE = new RegExp(`^${UUID}$`, "i");
const SLUG_RE = /^[a-z0-9]{4,32}$/i;
/**
 * An update to a published map goes into a folder of its own under the slug,
 * since the files already there are cached as immutable and still in use.
 */
const SHARED_REVISION_RE = /^r[a-z0-9]{6,16}$/;
const MAX_SIGNED_PATHS = 100;
/**
 * Signed links are made for the hour they're asked in and last until the
 * end of the next one. The same file gets the same link within the hour, so
 * the browser's cache serves the start menu's thumbnails again instead of
 * fetching them on every visit.
 */
const SIGNED_URL_BUCKET_SECONDS = 60 * 60;
const STORAGE_TOKEN_ISSUER = "cascade-storage";
/** Hash-named project files never change, so browsers may keep them. */
const IMMUTABLE_PRIVATE_CACHE = "private, max-age=31536000, immutable";

export async function handleStorageRoute(
  req: Request,
  url: URL,
  env: WorkerEnv,
  authenticate: StorageAuthenticator,
): Promise<Response | null> {
  if (!url.pathname.startsWith("/storage/")) return null;

  if (/^\/storage\/admin\/stats\/?$/i.test(url.pathname)) {
    if (req.method !== "GET") {
      return storageJson({ error: "method not allowed" }, 405, env);
    }
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    if (!auth.isAdmin) return storageJson({ error: "forbidden" }, 403, env);
    return adminStorageStats(env);
  }

  const userSkinUpload = url.pathname.match(
    /^\/storage\/users\/skins\/([12])\/([0-9a-f]{64})\.osk$/i,
  );
  if (userSkinUpload && req.method === "PUT") {
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    return uploadUserSkin(
      req,
      Number(userSkinUpload[1]) as 1 | 2,
      userSkinUpload[2].toLowerCase(),
      url.searchParams.get("filename"),
      auth,
      env,
    );
  }

  const userSkin = url.pathname.match(/^\/storage\/users\/skins\/([12])\/?$/i);
  if (userSkin) {
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    const slot = Number(userSkin[1]) as 1 | 2;
    if (req.method === "GET" || req.method === "HEAD") {
      return getUserSkin(req, slot, auth, env);
    }
    if (req.method === "DELETE") return deleteUserSkin(slot, auth, env);
    return storageJson({ error: "method not allowed" }, 405, env);
  }

  const menuBackgroundUpload = url.pathname.match(
    /^\/storage\/users\/menu-background\/([0-9a-f]{64})\.jpg$/i,
  );
  if (menuBackgroundUpload && req.method === "PUT") {
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    return uploadUserMenuBackground(
      req,
      menuBackgroundUpload[1].toLowerCase(),
      url.searchParams,
      auth,
      env,
    );
  }

  const menuBackground = url.pathname.match(
    /^\/storage\/users\/menu-background\/?$/i,
  );
  if (menuBackground) {
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    if (req.method === "GET" || req.method === "HEAD") {
      return getUserMenuBackground(req, auth, env);
    }
    if (req.method === "DELETE") return deleteUserMenuBackground(auth, env);
    return storageJson({ error: "method not allowed" }, 405, env);
  }

  if (/^\/storage\/cards\/?$/.test(url.pathname)) {
    if (req.method !== "PUT") {
      return storageJson({ error: "method not allowed" }, 405, env);
    }
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    return uploadMapCard(req, url.searchParams.get("key"), auth, env);
  }

  const mapCard = url.pathname.match(/^\/storage\/cards\/([a-z0-9]{10})\/?$/);
  if (mapCard) {
    if (req.method !== "DELETE") {
      return storageJson({ error: "method not allowed" }, 405, env);
    }
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    return deleteMapCard(mapCard[1], auth, env);
  }

  const projectRoot = url.pathname.match(
    new RegExp(`^/storage/projects/(${UUID})/?$`, "i"),
  );
  if (projectRoot && req.method === "DELETE") {
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    return deleteProject(projectRoot[1], auth, env);
  }

  if (/^\/storage\/projects\/signed-urls\/?$/i.test(url.pathname) && req.method === "POST") {
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    return createSignedUrlsAcrossProjects(req, url, auth, env);
  }

  const signedUrls = url.pathname.match(
    new RegExp(`^/storage/projects/(${UUID})/signed-urls/?$`, "i"),
  );
  if (signedUrls && req.method === "POST") {
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    return createSignedProjectUrls(req, url, signedUrls[1], auth, env);
  }

  const projectObject = url.pathname.match(
    new RegExp(`^/storage/projects/(${UUID})/(.+)$`, "i"),
  );
  if (projectObject) {
    const projectId = projectObject[1];
    const relativePath = decodeSafePath(projectObject[2]);
    if (!relativePath) return storageJson({ error: "invalid object path" }, 400, env);
    const key = `${projectId}/${relativePath}`;
    if (req.method === "GET" || req.method === "HEAD") {
      return getPrivateProjectObject(req, url, projectId, key, env, authenticate);
    }
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    if (!(await projectAllowed(env, auth.supabaseToken, projectId, "can_edit_project"))) {
      return storageJson({ error: "forbidden" }, 403, env);
    }
    if (req.method === "PUT") {
      if (!/^[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(relativePath)) {
        return storageJson({ error: "invalid project asset path" }, 400, env);
      }
      return uploadObject(req, env.PROJECT_ASSETS, key, false, auth.uid, env, {
        prefix: `${projectId}/`,
        maxBytes: Number(env.MAX_ASSET_BYTES),
        maxObjects: 100,
      });
    }
    if (req.method === "DELETE") {
      if (await projectPathReferenced(env, projectId, key)) {
        return storageJson({ deleted: false, referenced: true }, 200, env);
      }
      const warnings = await deleteObjectEverywhere(env.PROJECT_ASSETS, "maps", key, env);
      return storageJson({ deleted: true, warnings }, 200, env);
    }
    return storageJson({ error: "method not allowed" }, 405, env);
  }

  const sharedRoot = url.pathname.match(/^\/storage\/shared\/([a-z0-9]{4,32})\/?$/i);
  if (sharedRoot && req.method === "DELETE") {
    const auth = await authenticate();
    if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
    if (url.searchParams.get("prune") === "true") {
      return pruneSharedMap(sharedRoot[1], auth, env);
    }
    return deleteSharedMap(
      sharedRoot[1],
      auth,
      env,
      url.searchParams.get("uploadOnly") === "true",
    );
  }

  if (req.method === "PUT") {
    const sharedUpload = url.pathname.match(
      /^\/storage\/shared\/([a-z0-9]{4,32})\/(.+)$/i,
    );
    if (sharedUpload) {
      const auth = await authenticate();
      if (!auth) return storageJson({ error: "unauthorized" }, 401, env);
      const relativePath = decodeSafePath(sharedUpload[2]);
      if (!relativePath) return storageJson({ error: "invalid object path" }, 400, env);
      const projectId = url.searchParams.get("projectId");
      if (!projectId || !UUID_RE.test(projectId)) {
        return storageJson({ error: "valid project id required" }, 400, env);
      }
      if (!(await projectOwnedBy(env, auth.supabaseToken, projectId, auth.uid))) {
        return storageJson({ error: "only the project owner can publish" }, 403, env);
      }
      let quotaPrefix = `${auth.uid}/${sharedUpload[1]}/`;
      const existing = await fetchSharedMapStorageRow(sharedUpload[1], env);
      if (existing) {
        // Its owner can publish a new version into a revision folder; the
        // live files are left alone until the row points away from them.
        const [revision, ...rest] = relativePath.split("/");
        if (existing.owner !== auth.uid || !SHARED_REVISION_RE.test(revision) || !rest.length) {
          return storageJson({ error: "shared slug already exists" }, 409, env);
        }
        quotaPrefix = `${auth.uid}/${sharedUpload[1]}/${revision}/`;
      }
      const key = `${auth.uid}/${sharedUpload[1]}/${relativePath}`;
      return uploadObject(req, env.SHARED_ASSETS, key, true, auth.uid, env, {
        prefix: quotaPrefix,
        maxBytes: Number(env.MAX_ASSET_BYTES),
        maxObjects: 100,
      });
    }
  }

  if (req.method === "GET" || req.method === "HEAD") {
    const encodedKey = url.pathname.slice("/storage/shared/".length);
    const key = decodeSafePath(encodedKey);
    if (!key || !validSharedKey(key)) {
      return storageJson({ error: "invalid object path" }, 400, env, true);
    }
    const response = await serveR2Object(env.SHARED_ASSETS, key, req, env, true);
    if (response) return response;
    if (fallbackEnabled(env)) {
      const fallback = await serveSupabaseObject("shared", key, req, env, true);
      if (fallback) return fallback;
    }
    return storageJson({ error: "not found" }, 404, env, true);
  }

  return storageJson({ error: "not found" }, 404, env);
}

export const DESKTOP_DOWNLOAD_ASSETS = [
  "setup",
  "msi",
  "portable",
  "appimage",
  "deb",
  "rpm",
  "dmg",
  "other",
] as const;

export type DesktopDownload = {
  version: string;
  asset: (typeof DESKTOP_DOWNLOAD_ASSETS)[number];
};

const CRAWLER_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit/i;

export function desktopDownloadTarget(key: string): DesktopDownload | null {
  const match = /^(\d+\.\d+\.\d+)\/([^/]+)$/.exec(key);
  if (!match) return null;
  const [, version, file] = match;
  if (/-setup\.exe$/i.test(file)) return { version, asset: "setup" };
  if (/\.msi$/i.test(file)) return { version, asset: "msi" };
  if (/_portable\.exe$/i.test(file)) return { version, asset: "portable" };
  if (/\.AppImage$/i.test(file)) return { version, asset: "appimage" };
  if (/\.deb$/i.test(file)) return { version, asset: "deb" };
  if (/\.rpm$/i.test(file)) return { version, asset: "rpm" };
  if (/\.dmg$/i.test(file)) return { version, asset: "dmg" };
  return { version, asset: "other" };
}

export function countableDesktopDownload(
  req: Request,
  key: string,
  status: number,
): DesktopDownload | null {
  if (req.method !== "GET" || status !== 200) return null;
  if (req.headers.has("Range")) return null;
  if (CRAWLER_RE.test(req.headers.get("User-Agent") ?? "")) return null;
  return desktopDownloadTarget(key);
}

export function downloadOs(userAgent: string | null): string | null {
  const ua = userAgent ?? "";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Linux/i.test(ua)) return "Linux";
  return null;
}

function recordDesktopDownload(
  download: DesktopDownload,
  req: Request,
  env: WorkerEnv,
): Promise<void> {
  return supabaseRest(env, "/desktop_downloads", {
    method: "POST",
    headers: {
      ...serviceHeaders(env),
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      version: download.version,
      asset: download.asset,
      os: downloadOs(req.headers.get("User-Agent")),
    }),
  }).then(
    () => undefined,
    () => undefined,
  );
}

export async function desktopDownloadEnabled(env: WorkerEnv): Promise<boolean> {
  try {
    const response = await supabaseRest(
      env,
      "/feature_flags?key=eq.desktop_download&select=enabled",
      { headers: serviceHeaders(env) },
    );
    if (!response.ok) return true;
    const rows = (await response.json()) as { enabled?: boolean }[];
    if (!Array.isArray(rows) || rows.length === 0) return true;
    return rows[0]?.enabled !== false;
  } catch {
    return true;
  }
}

export async function handleDesktopRoute(
  req: Request,
  url: URL,
  env: WorkerEnv,
  ctx?: ExecutionContext,
): Promise<Response | null> {
  if (!url.pathname.startsWith("/desktop/")) return null;
  if (req.method !== "GET" && req.method !== "HEAD") return null;

  const key = decodeSafePath(url.pathname.slice("/desktop/".length));
  if (!key) return storageJson({ error: "invalid object path" }, 400, env, true);

  if (key === "latest.json" && !(await desktopDownloadEnabled(env))) {
    const gated = storageJson({ files: {} }, 200, env, true);
    gated.headers.set("Cache-Control", "public, max-age=60");
    return gated;
  }

  const response = await serveR2Object(env.SHARED_ASSETS, `desktop/${key}`, req, env, true);
  if (!response) return storageJson({ error: "not found" }, 404, env, true);

  const download = countableDesktopDownload(req, key, response.status);
  if (download) {
    const record = recordDesktopDownload(download, req, env);
    if (ctx) ctx.waitUntil(record);
    else void record;
  }

  if (key !== "latest.json" && key !== "update.json") return response;

  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "public, max-age=60");
  return new Response(response.body, { status: response.status, headers });
}

export async function handleMapCardRoute(
  req: Request,
  url: URL,
  env: WorkerEnv,
): Promise<Response | null> {
  if (!url.pathname.startsWith("/card/")) return null;
  if (req.method !== "GET" && req.method !== "HEAD") {
    return storageJson({ error: "method not allowed" }, 405, env, true);
  }
  const match = url.pathname.match(/^\/card\/([a-z0-9]{10})\.png$/);
  if (!match) return storageJson({ error: "not found" }, 404, env, true);
  return serveMapCard(req, mapCardStoragePath(match[1]), env);
}

async function adminStorageStats(env: WorkerEnv): Promise<Response> {
  const [projects, r2Shared, { maps, shared: supabaseShared }] = await Promise.all([
    r2BucketUsage(env.PROJECT_ASSETS),
    r2BucketUsage(env.SHARED_ASSETS),
    supabaseStorageUsage(env),
  ]);
  const cloudflare = addStorageUsage(projects, r2Shared);
  const supabase = addStorageUsage(maps, supabaseShared);
  const response = storageJson(
    {
      totalBytes: cloudflare.bytes + supabase.bytes,
      cloudflare: {
        ...cloudflare,
        allowanceBytes: configuredBytes(env.R2_STORAGE_ALLOWANCE_BYTES),
        buckets: { projects, shared: r2Shared },
      },
      supabase: {
        ...supabase,
        allowanceBytes: configuredBytes(env.SUPABASE_STORAGE_ALLOWANCE_BYTES),
        buckets: { maps, shared: supabaseShared },
      },
    },
    200,
    env,
  );
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function r2BucketUsage(bucket: R2Bucket): Promise<StorageUsage> {
  const usage: StorageUsage = { bytes: 0, objects: 0 };
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ limit: 1000, ...(cursor ? { cursor } : {}) });
    for (const object of page.objects) {
      usage.bytes += object.size;
      usage.objects += 1;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return usage;
}

/**
 * What the old Supabase Storage buckets still hold: one query over
 * storage.objects (migration 0051), or before that a listing of every folder.
 */
async function supabaseStorageUsage(
  env: WorkerEnv,
): Promise<{ maps: StorageUsage; shared: StorageUsage }> {
  const response = await supabaseRest(env, "/rpc/admin_storage_bucket_usage", {
    method: "POST",
    headers: { ...serviceHeaders(env), "Content-Type": "application/json" },
    body: "{}",
  });
  if (response.ok) {
    const rows = (await response.json()) as { bucket?: unknown; bytes?: unknown; objects?: unknown }[];
    const usage = (bucket: string): StorageUsage => {
      const row = Array.isArray(rows) ? rows.find((r) => r.bucket === bucket) : undefined;
      return { bytes: Number(row?.bytes ?? 0) || 0, objects: Number(row?.objects ?? 0) || 0 };
    };
    return { maps: usage("maps"), shared: usage("shared") };
  }
  const [maps, shared] = await Promise.all([
    supabaseBucketUsage("maps", env),
    supabaseBucketUsage("shared", env),
  ]);
  return { maps, shared };
}

async function supabaseBucketUsage(
  bucket: "maps" | "shared",
  env: WorkerEnv,
): Promise<StorageUsage> {
  const usage: StorageUsage = { bytes: 0, objects: 0 };
  const pending = [""];
  let visited = 0;
  while (pending.length) {
    const folder = pending.shift();
    if (folder === undefined) continue;
    for (let offset = 0; ; offset += 1000) {
      const response = await fetch(
        `${env.SUPABASE_URL}/storage/v1/object/list/${bucket}`,
        {
          method: "POST",
          headers: {
            ...serviceHeaders(env),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prefix: folder,
            limit: 1000,
            offset,
            sortBy: { column: "name", order: "asc" },
          }),
        },
      );
      if (!response.ok) {
        throw new Error(`Supabase Storage list failed with ${response.status}`);
      }
      const entries = (await response.json()) as StorageListEntry[];
      for (const entry of entries) {
        if (!entry.name) continue;
        const path = folder ? `${folder}/${entry.name}` : entry.name;
        if (entry.id) {
          usage.bytes += storageEntryBytes(entry);
          usage.objects += 1;
        } else {
          pending.push(path);
        }
        visited += 1;
        if (visited > 100_000) {
          throw new Error("Supabase Storage stats scan limit exceeded");
        }
      }
      if (entries.length < 1000) break;
    }
  }
  return usage;
}

function storageEntryBytes(entry: StorageListEntry): number {
  const bytes = Number(entry.metadata?.size ?? 0);
  return Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
}

function addStorageUsage(a: StorageUsage, b: StorageUsage): StorageUsage {
  return { bytes: a.bytes + b.bytes, objects: a.objects + b.objects };
}

function configuredBytes(value: string): number {
  const bytes = Number(value);
  return Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
}

async function getPrivateProjectObject(
  req: Request,
  url: URL,
  projectId: string,
  key: string,
  env: WorkerEnv,
  authenticate: StorageAuthenticator,
): Promise<Response> {
  const token = url.searchParams.get("token");
  let allowed = token ? await verifyProjectAssetToken(token, projectId, key, env) : false;
  if (!allowed) {
    const auth = await authenticate();
    allowed = !!auth && (await projectAllowed(env, auth.supabaseToken, projectId, "can_view_project"));
  }
  if (!allowed) return storageJson({ error: "forbidden" }, 403, env);

  const response = await serveR2Object(
    env.PROJECT_ASSETS,
    key,
    req,
    env,
    false,
    checksumFromProjectKey(key) ? IMMUTABLE_PRIVATE_CACHE : undefined,
  );
  if (response) return response;
  if (fallbackEnabled(env)) {
    const fallback = await serveSupabaseObject("maps", key, req, env, false);
    if (fallback) return fallback;
  }
  return storageJson({ error: "not found" }, 404, env);
}

async function createSignedProjectUrls(
  req: Request,
  url: URL,
  projectId: string,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  if (!(await projectAllowed(env, auth.supabaseToken, projectId, "can_view_project"))) {
    return storageJson({ error: "forbidden" }, 403, env);
  }
  const contentLength = Number(req.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 16 * 1024) {
    return storageJson({ error: "request too large" }, 413, env);
  }
  const payload = (await req.json()) as { paths?: unknown };
  if (!Array.isArray(payload.paths) || payload.paths.length > MAX_SIGNED_PATHS) {
    return storageJson({ error: "invalid paths" }, 400, env);
  }
  const paths = [...new Set(payload.paths.filter((path): path is string => typeof path === "string"))];
  const urls: Record<string, string> = {};
  for (const path of paths) {
    const signed = await signedProjectUrl(url.origin, projectId, path, env);
    if (signed) urls[path] = signed;
  }
  return storageJson({ urls }, 200, env);
}

/** A link to one project file that works without a session until its hour is over. */
async function signedProjectUrl(
  origin: string,
  projectId: string,
  path: string,
  env: WorkerEnv,
): Promise<string | null> {
  if (!path.startsWith(`${projectId}/`) || !decodeSafePath(path)) return null;
  const hour = Math.floor(Date.now() / 1000 / SIGNED_URL_BUCKET_SECONDS);
  // No issued-at claim: the token is the same for the whole hour.
  const token = await new SignJWT({
    purpose: "project-asset",
    projectId,
    key: path,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(STORAGE_TOKEN_ISSUER)
    .setExpirationTime((hour + 2) * SIGNED_URL_BUCKET_SECONDS)
    .sign(new TextEncoder().encode(env.COOKIE_SECRET));
  const relative = path.slice(projectId.length + 1);
  return `${origin}/storage/projects/${projectId}/${encodeObjectPath(relative)}?token=${encodeURIComponent(token)}`;
}

const MAX_SIGNED_PATHS_ACROSS_PROJECTS = 200;

/**
 * Signed links for files of several projects at once, such as the start
 * menu's thumbnails: one request, and one database check for every project
 * the caller can open (migration 0051), rather than one of each per project.
 */
async function createSignedUrlsAcrossProjects(
  req: Request,
  url: URL,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  const contentLength = Number(req.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 48 * 1024) {
    return storageJson({ error: "request too large" }, 413, env);
  }
  const payload = (await req.json().catch(() => null)) as { paths?: unknown } | null;
  if (
    !payload ||
    !Array.isArray(payload.paths) ||
    payload.paths.length > MAX_SIGNED_PATHS_ACROSS_PROJECTS
  ) {
    return storageJson({ error: "invalid paths" }, 400, env);
  }
  const byProject = new Map<string, string[]>();
  for (const path of new Set(payload.paths)) {
    if (typeof path !== "string") continue;
    const projectId = path.split("/", 1)[0];
    if (!UUID_RE.test(projectId)) continue;
    const list = byProject.get(projectId) ?? [];
    list.push(path);
    byProject.set(projectId, list);
  }
  const allowed = await viewableProjects(env, auth.supabaseToken, [...byProject.keys()]);
  const urls: Record<string, string> = {};
  for (const [projectId, paths] of byProject) {
    if (!allowed.has(projectId.toLowerCase())) continue;
    for (const path of paths) {
      const signed = await signedProjectUrl(url.origin, projectId, path, env);
      if (signed) urls[path] = signed;
    }
  }
  return storageJson({ urls }, 200, env);
}

/** The projects of `ids` the caller can open, in one query where the database allows. */
async function viewableProjects(
  env: WorkerEnv,
  supabaseToken: string,
  ids: string[],
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const response = await supabaseRest(env, "/rpc/viewable_projects", {
    method: "POST",
    headers: {
      ...userHeaders(env, supabaseToken),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_ids: ids }),
  });
  if (response.ok) {
    const rows = (await response.json()) as unknown;
    return new Set(
      (Array.isArray(rows) ? rows : [])
        .map((row) => (typeof row === "string" ? row : (row as { viewable_projects?: unknown })?.viewable_projects))
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.toLowerCase()),
    );
  }
  // Before migration 0051: one check per project, as the single-project route does.
  const checks = await Promise.all(
    ids.map(async (id) => [id, await projectAllowed(env, supabaseToken, id, "can_view_project")] as const),
  );
  return new Set(checks.filter(([, ok]) => ok).map(([id]) => id.toLowerCase()));
}

async function verifyProjectAssetToken(
  token: string,
  projectId: string,
  key: string,
  env: WorkerEnv,
): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(env.COOKIE_SECRET), {
      algorithms: ["HS256"],
      issuer: STORAGE_TOKEN_ISSUER,
    });
    return (
      payload.purpose === "project-asset" &&
      payload.projectId === projectId &&
      payload.key === key
    );
  } catch {
    return false;
  }
}

async function uploadObject(
  req: Request,
  bucket: R2Bucket,
  key: string,
  isPublic: boolean,
  uid: string,
  env: WorkerEnv,
  quota?: { prefix: string; maxBytes: number; maxObjects: number },
): Promise<Response> {
  const rawLength = req.headers.get("Content-Length");
  if (!rawLength || !/^\d+$/.test(rawLength)) {
    return storageJson({ error: "content length required" }, 411, env);
  }
  const size = Number(rawLength);
  const max = Number(env.MAX_ASSET_BYTES);
  if (!Number.isSafeInteger(size) || size < 0) {
    return storageJson({ error: "invalid content length" }, 400, env);
  }
  if (size > max) return storageJson({ error: "asset exceeds size limit" }, 413, env);
  if (!req.body) return storageJson({ error: "request body required" }, 400, env);
  if (quota) {
    const quotaError = await uploadQuotaError(bucket, key, size, quota);
    if (quotaError) return storageJson({ error: quotaError }, 413, env);
  }
  const contentType = normalizedContentType(req.headers.get("Content-Type"));
  if (!allowedContentType(contentType)) {
    return storageJson({ error: "unsupported content type" }, 415, env);
  }
  const checksum = isPublic ? null : checksumFromProjectKey(key);
  const object = await bucket.put(key, req.body, {
    httpMetadata: {
      contentType,
      cacheControl: isPublic
        ? "public, max-age=31536000, immutable"
        : "private, no-store",
    },
    customMetadata: {
      uploadedBy: uid,
      ...(checksum ? { sha256: checksum.hex } : {}),
    },
    ...(checksum ? { sha256: checksum.bytes } : {}),
  });
  if (object.size !== size) {
    return storageJson({ error: "uploaded size did not match" }, 502, env);
  }
  return storageJson({ path: key, bytes: object.size, etag: object.httpEtag }, 200, env);
}

async function uploadQuotaError(
  bucket: R2Bucket,
  key: string,
  incomingBytes: number,
  quota: { prefix: string; maxBytes: number; maxObjects: number },
): Promise<string | null> {
  let bytes = 0;
  let objects = 0;
  let replacedBytes = 0;
  let replacesObject = false;
  let cursor: string | undefined;
  do {
    const page = await bucket.list({
      prefix: quota.prefix,
      limit: 1000,
      ...(cursor ? { cursor } : {}),
    });
    for (const object of page.objects) {
      bytes += object.size;
      objects += 1;
      if (object.key === key) {
        replacesObject = true;
        replacedBytes = object.size;
      }
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  if (bytes - replacedBytes + incomingBytes > quota.maxBytes) {
    return "storage quota exceeded";
  }
  if (objects + (replacesObject ? 0 : 1) > quota.maxObjects) {
    return "storage object limit exceeded";
  }
  return null;
}

async function uploadUserSkin(
  req: Request,
  slot: 1 | 2,
  sha256: string,
  filename: string | null,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  if (!validSkinFilename(filename)) {
    return storageJson({ error: "invalid skin filename" }, 400, env);
  }
  const previous = await fetchUserSkinRow(auth.uid, slot, env);
  const storagePath = `users/${auth.uid}/skins/${slot}/${sha256}.osk`;
  const uploadedResponse = await uploadObject(
    req,
    env.PROJECT_ASSETS,
    storagePath,
    false,
    auth.uid,
    env,
  );
  if (!uploadedResponse.ok) return uploadedResponse;
  const uploaded = (await uploadedResponse.json()) as {
    path: string;
    bytes: number;
    etag: string;
  };
  const params = new URLSearchParams({
    on_conflict: "user_id,slot",
    select: "id,user_id,slot,filename,storage_path,sha256,bytes,updated_at",
  });
  const databaseResponse = await supabaseRest(env, `/user_skins?${params}`, {
    method: "POST",
    headers: {
      ...serviceHeaders(env),
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=representation",
    },
    body: JSON.stringify({
      user_id: auth.uid,
      slot,
      filename,
      storage_path: storagePath,
      sha256,
      bytes: uploaded.bytes,
    }),
  });
  if (!databaseResponse.ok) {
    if (previous?.storage_path !== storagePath) {
      await env.PROJECT_ASSETS.delete(storagePath);
    }
    return storageJson({ error: "could not save skin metadata" }, 502, env);
  }
  const rows = (await databaseResponse.json()) as UserSkinRow[];
  const skin = rows[0];
  if (!skin) return storageJson({ error: "could not verify skin metadata" }, 502, env);
  if (previous && previous.storage_path !== storagePath) {
    try {
      await env.PROJECT_ASSETS.delete(previous.storage_path);
    } catch (error) {
      reportCleanupWarnings("user skin", previous.id, [errorMessage(error)]);
    }
  }
  return storageJson({ skin }, 200, env);
}

async function getUserSkin(
  req: Request,
  slot: 1 | 2,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  const skin = await fetchUserSkinRow(auth.uid, slot, env);
  if (!skin) return storageJson({ error: "skin slot is empty" }, 404, env);
  const response = await serveR2Object(
    env.PROJECT_ASSETS,
    skin.storage_path,
    req,
    env,
    false,
  );
  return response ?? storageJson({ error: "skin file not found" }, 404, env);
}

async function deleteUserSkin(
  slot: 1 | 2,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  const params = new URLSearchParams({
    user_id: `eq.${auth.uid}`,
    slot: `eq.${slot}`,
    select: "id,storage_path",
  });
  const databaseResponse = await supabaseRest(env, `/user_skins?${params}`, {
    method: "DELETE",
    headers: {
      ...serviceHeaders(env),
      Prefer: "return=representation",
    },
  });
  if (!databaseResponse.ok) {
    return storageJson({ error: "could not remove skin metadata" }, 502, env);
  }
  const rows = (await databaseResponse.json()) as Pick<UserSkinRow, "id" | "storage_path">[];
  const skin = rows[0];
  if (!skin) return storageJson({ deleted: true }, 200, env);
  const warnings: string[] = [];
  try {
    await env.PROJECT_ASSETS.delete(skin.storage_path);
  } catch (error) {
    warnings.push(errorMessage(error));
  }
  reportCleanupWarnings("user skin", skin.id, warnings);
  return storageJson({ deleted: true, warnings }, 200, env);
}

async function fetchUserSkinRow(
  userId: string,
  slot: 1 | 2,
  env: WorkerEnv,
): Promise<UserSkinRow | null> {
  const params = new URLSearchParams({
    user_id: `eq.${userId}`,
    slot: `eq.${slot}`,
    select: "id,user_id,slot,filename,storage_path,sha256,bytes,updated_at",
    limit: "1",
  });
  const response = await supabaseRest(env, `/user_skins?${params}`, {
    headers: serviceHeaders(env),
  });
  if (!response.ok) throw new Error("could not read user skin metadata");
  const rows = (await response.json()) as UserSkinRow[];
  return rows[0] ?? null;
}

async function uploadUserMenuBackground(
  req: Request,
  sha256: string,
  params: URLSearchParams,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  const filename = params.get("filename");
  if (!validImageFilename(filename)) {
    return storageJson({ error: "invalid image filename" }, 400, env);
  }
  const width = Number(params.get("width"));
  const height = Number(params.get("height"));
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < MENU_BACKGROUND_BOUNDS.minWidth ||
    width > MENU_BACKGROUND_BOUNDS.maxWidth ||
    height < MENU_BACKGROUND_BOUNDS.minHeight ||
    height > MENU_BACKGROUND_BOUNDS.maxHeight
  ) {
    return storageJson({ error: "unsupported image dimensions" }, 400, env);
  }
  // A tighter cap than MAX_ASSET_BYTES: this is one decorative picture per
  // account, not a map asset.
  const declared = Number(req.headers.get("Content-Length"));
  if (Number.isSafeInteger(declared) && declared > MENU_BACKGROUND_MAX_BYTES) {
    return storageJson({ error: "image exceeds size limit" }, 413, env);
  }

  const previous = await fetchUserMenuBackgroundRow(auth.uid, env);
  const storagePath = `users/${auth.uid}/menu-background/${sha256}.jpg`;
  const uploadedResponse = await uploadObject(
    req,
    env.PROJECT_ASSETS,
    storagePath,
    false,
    auth.uid,
    env,
  );
  if (!uploadedResponse.ok) return uploadedResponse;
  const uploaded = (await uploadedResponse.json()) as {
    path: string;
    bytes: number;
    etag: string;
  };
  if (uploaded.bytes > MENU_BACKGROUND_MAX_BYTES) {
    await env.PROJECT_ASSETS.delete(storagePath);
    return storageJson({ error: "image exceeds size limit" }, 413, env);
  }

  const query = new URLSearchParams({
    on_conflict: "user_id",
    select: MENU_BACKGROUND_COLUMNS,
  });
  const databaseResponse = await supabaseRest(
    env,
    `/user_menu_backgrounds?${query}`,
    {
      method: "POST",
      headers: {
        ...serviceHeaders(env),
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify({
        user_id: auth.uid,
        filename,
        storage_path: storagePath,
        sha256,
        bytes: uploaded.bytes,
        width,
        height,
      }),
    },
  );
  if (!databaseResponse.ok) {
    if (previous?.storage_path !== storagePath) {
      await env.PROJECT_ASSETS.delete(storagePath);
    }
    return storageJson(
      { error: "could not save menu background metadata" },
      502,
      env,
    );
  }
  const rows = (await databaseResponse.json()) as UserMenuBackgroundRow[];
  const background = rows[0];
  if (!background) {
    return storageJson(
      { error: "could not verify menu background metadata" },
      502,
      env,
    );
  }
  if (previous && previous.storage_path !== storagePath) {
    try {
      await env.PROJECT_ASSETS.delete(previous.storage_path);
    } catch (error) {
      reportCleanupWarnings("menu background", previous.id, [
        errorMessage(error),
      ]);
    }
  }
  return storageJson({ background }, 200, env);
}

async function getUserMenuBackground(
  req: Request,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  const background = await fetchUserMenuBackgroundRow(auth.uid, env);
  if (!background) {
    return storageJson({ error: "no menu background set" }, 404, env);
  }
  const response = await serveR2Object(
    env.PROJECT_ASSETS,
    background.storage_path,
    req,
    env,
    false,
  );
  return (
    response ?? storageJson({ error: "menu background not found" }, 404, env)
  );
}

async function deleteUserMenuBackground(
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  const params = new URLSearchParams({
    user_id: `eq.${auth.uid}`,
    select: "id,storage_path",
  });
  const databaseResponse = await supabaseRest(
    env,
    `/user_menu_backgrounds?${params}`,
    {
      method: "DELETE",
      headers: {
        ...serviceHeaders(env),
        Prefer: "return=representation",
      },
    },
  );
  if (!databaseResponse.ok) {
    return storageJson(
      { error: "could not remove menu background metadata" },
      502,
      env,
    );
  }
  const rows = (await databaseResponse.json()) as Pick<
    UserMenuBackgroundRow,
    "id" | "storage_path"
  >[];
  const background = rows[0];
  if (!background) return storageJson({ deleted: true }, 200, env);
  const warnings: string[] = [];
  try {
    await env.PROJECT_ASSETS.delete(background.storage_path);
  } catch (error) {
    warnings.push(errorMessage(error));
  }
  reportCleanupWarnings("menu background", background.id, warnings);
  return storageJson({ deleted: true, warnings }, 200, env);
}

async function fetchUserMenuBackgroundRow(
  userId: string,
  env: WorkerEnv,
): Promise<UserMenuBackgroundRow | null> {
  const params = new URLSearchParams({
    user_id: `eq.${userId}`,
    select: MENU_BACKGROUND_COLUMNS,
    limit: "1",
  });
  const response = await supabaseRest(
    env,
    `/user_menu_backgrounds?${params}`,
    { headers: serviceHeaders(env) },
  );
  if (!response.ok) throw new Error("could not read menu background metadata");
  const rows = (await response.json()) as UserMenuBackgroundRow[];
  return rows[0] ?? null;
}

export function pngDimensions(
  bytes: Uint8Array,
): { width: number; height: number } | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.byteLength < 33) return null;
  if (signature.some((byte, index) => bytes[index] !== byte)) return null;
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== "IHDR") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (!width || !height) return null;
  return { width, height };
}

function mapCardStoragePath(slug: string): string {
  return `cards/${slug}.png`;
}

function makeMapCardSlug(): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  let slug = "";
  for (const byte of bytes) {
    slug += MAP_CARD_SLUG_ALPHABET[byte % MAP_CARD_SLUG_ALPHABET.length];
  }
  return slug;
}

function publicMapCard(row: MapCardRow) {
  return {
    slug: row.slug,
    map_key: row.map_key,
    bytes: Number(row.bytes),
    width: row.width,
    height: row.height,
    version: row.version,
    updated_at: row.updated_at,
  };
}

async function fetchMapCardRows(
  filter: Record<string, string>,
  env: WorkerEnv,
  limit = 1,
): Promise<MapCardRow[]> {
  const params = new URLSearchParams({
    ...filter,
    select: MAP_CARD_COLUMNS,
    limit: String(limit),
  });
  const response = await supabaseRest(env, `/map_cards?${params}`, {
    headers: serviceHeaders(env),
  });
  if (!response.ok) throw new Error("could not read map card metadata");
  return (await response.json()) as MapCardRow[];
}

async function insertMapCardRow(
  uid: string,
  mapKey: string,
  image: { bytes: number; width: number; height: number },
  env: WorkerEnv,
): Promise<{ row: MapCardRow; created: boolean } | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const slug = makeMapCardSlug();
    const response = await supabaseRest(
      env,
      `/map_cards?select=${MAP_CARD_COLUMNS}`,
      {
        method: "POST",
        headers: {
          ...serviceHeaders(env),
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          user_id: uid,
          slug,
          map_key: mapKey,
          storage_path: mapCardStoragePath(slug),
          bytes: image.bytes,
          width: image.width,
          height: image.height,
        }),
      },
    );
    if (response.status === 409) {
      const raced = await fetchMapCardRows(
        { user_id: `eq.${uid}`, map_key: `eq.${mapKey}` },
        env,
      );
      if (raced[0]) return { row: raced[0], created: false };
      continue;
    }
    if (!response.ok) return null;
    const rows = (await response.json()) as MapCardRow[];
    return rows[0] ? { row: rows[0], created: true } : null;
  }
  return null;
}

async function uploadMapCard(
  req: Request,
  mapKey: string | null,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  if (!mapKey || !MAP_CARD_KEY_RE.test(mapKey)) {
    return storageJson({ error: "invalid map card key" }, 400, env);
  }
  if (normalizedContentType(req.headers.get("Content-Type")) !== "image/png") {
    return storageJson({ error: "map cards must be PNG images" }, 415, env);
  }
  const rawLength = req.headers.get("Content-Length");
  if (!rawLength || !/^\d+$/.test(rawLength)) {
    return storageJson({ error: "content length required" }, 411, env);
  }
  const size = Number(rawLength);
  if (!Number.isSafeInteger(size) || size < 1) {
    return storageJson({ error: "invalid content length" }, 400, env);
  }
  if (size > MAP_CARD_MAX_BYTES) {
    return storageJson({ error: "map card exceeds size limit" }, 413, env);
  }
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength !== size) {
    return storageJson({ error: "uploaded size did not match" }, 400, env);
  }
  const dimensions = pngDimensions(bytes);
  if (
    !dimensions ||
    dimensions.width > MAP_CARD_MAX_SIDE ||
    dimensions.height > MAP_CARD_MAX_SIDE
  ) {
    return storageJson({ error: "not a valid map card image" }, 415, env);
  }

  let existing = (
    await fetchMapCardRows({ user_id: `eq.${auth.uid}`, map_key: `eq.${mapKey}` }, env)
  )[0];
  let created = false;
  if (!existing) {
    const owned = await fetchMapCardRows(
      { user_id: `eq.${auth.uid}` },
      env,
      MAP_CARD_LIMIT,
    );
    if (owned.length >= MAP_CARD_LIMIT) {
      return storageJson(
        { error: `map card limit reached (${MAP_CARD_LIMIT}); delete an old card first` },
        409,
        env,
      );
    }
    const inserted = await insertMapCardRow(
      auth.uid,
      mapKey,
      { bytes: size, ...dimensions },
      env,
    );
    if (!inserted) {
      return storageJson({ error: "could not save map card metadata" }, 502, env);
    }
    existing = inserted.row;
    created = inserted.created;
  }

  try {
    await env.SHARED_ASSETS.put(existing.storage_path, bytes, {
      httpMetadata: {
        contentType: "image/png",
        cacheControl: MAP_CARD_CACHE_CONTROL,
      },
      customMetadata: { uploadedBy: auth.uid },
    });
  } catch (error) {
    if (created) {
      await supabaseRest(env, `/map_cards?id=eq.${existing.id}`, {
        method: "DELETE",
        headers: { ...serviceHeaders(env), Prefer: "return=minimal" },
      }).catch(() => undefined);
    }
    reportCleanupWarnings("map card", existing.id, [errorMessage(error)]);
    return storageJson({ error: "could not store the map card image" }, 502, env);
  }

  if (created) return storageJson({ card: publicMapCard(existing) }, 200, env);

  const patched = await supabaseRest(
    env,
    `/map_cards?id=eq.${existing.id}&select=${MAP_CARD_COLUMNS}`,
    {
      method: "PATCH",
      headers: {
        ...serviceHeaders(env),
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        bytes: size,
        width: dimensions.width,
        height: dimensions.height,
        version: existing.version + 1,
      }),
    },
  );
  if (!patched.ok) {
    return storageJson({ error: "could not save map card metadata" }, 502, env);
  }
  const rows = (await patched.json()) as MapCardRow[];
  return storageJson({ card: publicMapCard(rows[0] ?? existing) }, 200, env);
}

async function deleteMapCard(
  slug: string,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  const row = (await fetchMapCardRows({ slug: `eq.${slug}` }, env))[0];
  if (!row) return storageJson({ error: "map card not found" }, 404, env);
  if (row.user_id !== auth.uid && !auth.isAdmin) {
    return storageJson({ error: "forbidden" }, 403, env);
  }
  const response = await supabaseRest(env, `/map_cards?id=eq.${row.id}`, {
    method: "DELETE",
    headers: { ...serviceHeaders(env), Prefer: "return=minimal" },
  });
  if (!response.ok) {
    return storageJson({ error: "could not remove map card metadata" }, 502, env);
  }
  const warnings: string[] = [];
  try {
    await env.SHARED_ASSETS.delete(row.storage_path);
  } catch (error) {
    warnings.push(errorMessage(error));
  }
  reportCleanupWarnings("map card", row.id, warnings);
  return storageJson({ deleted: true, warnings }, 200, env);
}

async function serveMapCard(
  req: Request,
  key: string,
  env: WorkerEnv,
): Promise<Response> {
  if (req.method === "HEAD") {
    const object = await env.SHARED_ASSETS.head(key);
    if (!object) return storageJson({ error: "not found" }, 404, env, true);
    const headers = mapCardHeaders(object, env);
    headers.set("Content-Length", String(object.size));
    return new Response(null, { status: 200, headers });
  }
  const object = await env.SHARED_ASSETS.get(key, { onlyIf: req.headers });
  if (!object) return storageJson({ error: "not found" }, 404, env, true);
  const headers = mapCardHeaders(object, env);
  if (!("body" in object)) {
    const conditional =
      req.headers.has("If-None-Match") || req.headers.has("If-Modified-Since");
    return new Response(null, { status: conditional ? 304 : 412, headers });
  }
  headers.set("Content-Length", String(object.size));
  return new Response(object.body, { status: 200, headers });
}

function mapCardHeaders(object: R2Object, env: WorkerEnv): Headers {
  const headers = new Headers(storageCors(env, true));
  object.writeHttpMetadata(headers);
  headers.set("Content-Type", "image/png");
  headers.set("Cache-Control", MAP_CARD_CACHE_CONTROL);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("ETag", object.httpEtag);
  headers.set("Last-Modified", object.uploaded.toUTCString());
  applyAssetResponseSecurity(headers);
  return headers;
}

async function serveR2Object(
  bucket: R2Bucket,
  key: string,
  req: Request,
  env: WorkerEnv,
  isPublic: boolean,
  /** Replaces the stored Cache-Control, for files whose address names their content. */
  cacheControl?: string,
): Promise<Response | null> {
  if (req.method === "HEAD") {
    const object = await bucket.head(key);
    if (!object) return null;
    const headers = objectHeaders(env, isPublic);
    object.writeHttpMetadata(headers);
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    applyAssetResponseSecurity(headers);
    headers.set("Content-Length", String(object.size));
    headers.set("ETag", object.httpEtag);
    headers.set("Accept-Ranges", "bytes");
    return new Response(null, { status: 200, headers });
  }

  const range = req.headers.has("Range") ? { range: req.headers } : undefined;
  const object = await bucket.get(key, range);
  if (!object) return null;
  const headers = objectHeaders(env, isPublic);
  object.writeHttpMetadata(headers);
  if (cacheControl) headers.set("Cache-Control", cacheControl);
  applyAssetResponseSecurity(headers);
  headers.set("ETag", object.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  const resolvedRange = object.range ? resolveRange(object.range, object.size) : null;
  if (resolvedRange) {
    headers.set("Content-Length", String(resolvedRange.length));
    headers.set(
      "Content-Range",
      `bytes ${resolvedRange.offset}-${resolvedRange.offset + resolvedRange.length - 1}/${object.size}`,
    );
  } else {
    headers.set("Content-Length", String(object.size));
  }
  return new Response(object.body, {
    status: resolvedRange ? 206 : 200,
    headers,
  });
}

export function resolveRange(
  range: R2Range,
  size: number,
): { offset: number; length: number } | null {
  const suffix = "suffix" in range ? range.suffix : undefined;
  if (typeof suffix === "number") {
    const length = Math.min(suffix, size);
    return { offset: size - length, length };
  }
  const offset =
    "offset" in range && typeof range.offset === "number" ? range.offset : 0;
  const requestedLength =
    "length" in range && typeof range.length === "number"
      ? range.length
      : size - offset;
  const length = Math.min(requestedLength, size - offset);
  return length > 0 ? { offset, length } : null;
}

async function serveSupabaseObject(
  bucket: "maps" | "shared",
  key: string,
  req: Request,
  env: WorkerEnv,
  isPublic: boolean,
): Promise<Response | null> {
  const headers = new Headers(serviceHeaders(env));
  const range = req.headers.get("Range");
  if (range) headers.set("Range", range);
  const response = await fetch(
    `${env.SUPABASE_URL}/storage/v1/object/${bucket}/${encodeObjectPath(key)}`,
    { method: req.method, headers },
  );
  if (response.status === 404) return null;
  if (!response.ok && response.status !== 206) {
    throw new Error(`Supabase Storage fallback failed with ${response.status}`);
  }
  const outputHeaders = objectHeaders(env, isPublic);
  for (const name of [
    "Content-Type",
    "Content-Length",
    "Content-Range",
    "ETag",
    "Last-Modified",
    "Accept-Ranges",
  ]) {
    const value = response.headers.get(name);
    if (value) outputHeaders.set(name, value);
  }
  applyAssetResponseSecurity(outputHeaders);
  return new Response(req.method === "HEAD" ? null : response.body, {
    status: response.status,
    headers: outputHeaders,
  });
}

async function deleteProject(
  projectId: string,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  const projectResponse = await supabaseRest(
    env,
    `/projects?id=eq.${projectId}&select=id,owner`,
    { headers: serviceHeaders(env) },
  );
  if (!projectResponse.ok) throw new Error("could not read project");
  const projects = (await projectResponse.json()) as {
    id: string;
    owner: string;
  }[];
  const project = projects[0];
  if (!project) return storageJson({ error: "project not found" }, 404, env);
  if (project.owner !== auth.uid && !auth.isAdmin) {
    return storageJson({ error: "forbidden" }, 403, env);
  }

  const rowsResponse = await supabaseRest(
    env,
    `/project_assets?project_id=eq.${projectId}&select=storage_path`,
    { headers: serviceHeaders(env) },
  );
  if (!rowsResponse.ok) throw new Error("could not read project assets");
  const rows = (await rowsResponse.json()) as { storage_path: string }[];

  const known = rows
    .map((row) => row.storage_path)
    .filter((path) => path.startsWith(`${projectId}/`));
  // Delete the authoritative row before garbage-collecting its objects. A failed
  // database delete now leaves the project completely intact; cleanup failures
  // leave harmless orphans instead of a visible project with missing media.
  const deleteResponse = await supabaseRest(
    env,
    `/projects?id=eq.${projectId}&select=id`,
    {
      method: "DELETE",
      headers: {
        ...serviceHeaders(env),
        Prefer: "return=representation",
      },
    },
  );
  if (!deleteResponse.ok) throw new Error("project deletion failed");
  const deleted = (await deleteResponse.json()) as { id: string }[];
  if (!deleted.length) return storageJson({ error: "project not found" }, 404, env);

  const warnings: string[] = [];
  const cleanup = await Promise.allSettled([
    deleteR2Prefix(env.PROJECT_ASSETS, `${projectId}/`),
    deleteSupabasePrefix("maps", projectId, env, known),
  ]);
  for (const result of cleanup) {
    if (result.status === "rejected") warnings.push(errorMessage(result.reason));
  }
  if (warnings.length) reportCleanupWarnings("project", projectId, warnings);

  return storageJson({ deleted: true, warnings }, 200, env);
}

async function deleteSharedMap(
  slug: string,
  auth: StorageAuthContext,
  env: WorkerEnv,
  uploadOnly: boolean,
): Promise<Response> {
  const row = await fetchSharedMapStorageRow(slug, env);
  let owner = auth.uid;
  if (uploadOnly && row?.owner === auth.uid) {
    return storageJson({ error: "published assets are still referenced" }, 409, env);
  }
  if (row && !uploadOnly) {
    owner = row.owner;
    if (owner !== auth.uid && !auth.isAdmin) {
      return storageJson({ error: "forbidden" }, 403, env);
    }
    const deleteResponse = await supabaseRest(
      env,
      `/shared_maps?slug=eq.${encodeURIComponent(slug)}&select=id`,
      {
        method: "DELETE",
        headers: {
          ...userHeaders(env, auth.supabaseToken),
          Prefer: "return=representation",
        },
      },
    );
    if (!deleteResponse.ok) throw new Error("shared map deletion failed");
    const deleted = (await deleteResponse.json()) as { id: string }[];
    if (!deleted.length) return storageJson({ error: "forbidden" }, 403, env);
  }

  const prefix = `${owner}/${slug}`;
  const warnings: string[] = [];
  try {
    await deleteR2Prefix(env.SHARED_ASSETS, `${prefix}/`);
  } catch (error) {
    warnings.push(errorMessage(error));
  }
  try {
    await deleteSupabasePrefix("shared", prefix, env);
  } catch (error) {
    warnings.push(errorMessage(error));
  }
  reportCleanupWarnings("shared map", slug, warnings);
  return storageJson({ deleted: true, warnings }, 200, env);
}

/**
 * After a shared map is published again under the same link, removes the
 * files its row no longer points at: the version before, and anything left
 * by an update that failed part way.
 */
async function pruneSharedMap(
  slug: string,
  auth: StorageAuthContext,
  env: WorkerEnv,
): Promise<Response> {
  const read = (select: string) =>
    supabaseRest(
      env,
      `/shared_maps?${new URLSearchParams({ slug: `eq.${slug}`, select, limit: "1" })}`,
      { headers: serviceHeaders(env) },
    );
  let response = await read("owner,audio_path,audio_paths,bg_path,card_path,data_path");
  // Before migration 0051 there is no published chart file to keep.
  if (response.status === 400) response = await read("owner,audio_path,audio_paths,bg_path,card_path");
  if (!response.ok) throw new Error("could not read shared map");
  const row = ((await response.json()) as SharedMapAssetRow[])[0];
  if (!row) return storageJson({ error: "not found" }, 404, env);
  if (row.owner !== auth.uid && !auth.isAdmin) {
    return storageJson({ error: "forbidden" }, 403, env);
  }
  const keep = sharedMapReferences(row);
  const prefix = `${row.owner}/${slug}`;
  const warnings: string[] = [];
  let removed = 0;
  try {
    removed = await deleteR2PrefixExcept(env.SHARED_ASSETS, `${prefix}/`, keep);
  } catch (error) {
    warnings.push(errorMessage(error));
  }
  if (fallbackEnabled(env)) {
    try {
      await deleteSupabasePrefix("shared", prefix, env, [], keep);
    } catch (error) {
      warnings.push(errorMessage(error));
    }
  }
  reportCleanupWarnings("shared map prune", slug, warnings);
  return storageJson({ pruned: removed, warnings }, 200, env);
}

/** Every stored file a shared map's row uses. */
export function sharedMapReferences(row: SharedMapAssetRow): Set<string> {
  const keep = new Set<string>();
  for (const path of [row.audio_path, row.bg_path, row.card_path, row.data_path]) {
    if (path) keep.add(path);
  }
  for (const path of Object.values(row.audio_paths ?? {})) {
    if (typeof path === "string" && path) keep.add(path);
  }
  return keep;
}

async function deleteObjectEverywhere(
  r2: R2Bucket,
  supabaseBucket: "maps" | "shared",
  key: string,
  env: WorkerEnv,
): Promise<string[]> {
  const warnings: string[] = [];
  try {
    await r2.delete(key);
  } catch (error) {
    warnings.push(errorMessage(error));
  }
  try {
    await removeSupabaseObjects(supabaseBucket, [key], env);
  } catch (error) {
    warnings.push(errorMessage(error));
  }
  reportCleanupWarnings("object", key, warnings);
  return warnings;
}

async function deleteR2Prefix(bucket: R2Bucket, prefix: string): Promise<void> {
  for (;;) {
    const page = await bucket.list({ prefix, limit: 1000 });
    if (!page.objects.length) return;
    await bucket.delete(page.objects.map((object) => object.key));
  }
}

/** Deletes every object under a prefix except those kept; returns how many went. */
async function deleteR2PrefixExcept(
  bucket: R2Bucket,
  prefix: string,
  keep: ReadonlySet<string>,
): Promise<number> {
  const doomed: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
    for (const object of page.objects) {
      if (!keep.has(object.key)) doomed.push(object.key);
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  for (let index = 0; index < doomed.length; index += 1000) {
    await bucket.delete(doomed.slice(index, index + 1000));
  }
  return doomed.length;
}

async function deleteSupabasePrefix(
  bucket: "maps" | "shared",
  prefix: string,
  env: WorkerEnv,
  known: string[] = [],
  keep?: ReadonlySet<string>,
): Promise<void> {
  const paths = new Set(known);
  const pending = [prefix];
  let visited = 0;
  while (pending.length) {
    const folder = pending.shift();
    if (!folder) continue;
    for (let offset = 0; ; offset += 1000) {
      const response = await fetch(
        `${env.SUPABASE_URL}/storage/v1/object/list/${bucket}`,
        {
          method: "POST",
          headers: {
            ...serviceHeaders(env),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prefix: folder,
            limit: 1000,
            offset,
            sortBy: { column: "name", order: "asc" },
          }),
        },
      );
      if (!response.ok) throw new Error(`Supabase Storage list failed with ${response.status}`);
      const entries = (await response.json()) as StorageListEntry[];
      for (const entry of entries) {
        if (!entry.name) continue;
        const path = `${folder}/${entry.name}`;
        if (entry.id) paths.add(path);
        else pending.push(path);
        visited += 1;
        if (visited > 100_000) throw new Error("Supabase Storage cleanup limit exceeded");
      }
      if (entries.length < 1000) break;
    }
  }
  await removeSupabaseObjects(
    bucket,
    [...paths].filter((path) => !keep?.has(path)),
    env,
  );
}

async function removeSupabaseObjects(
  bucket: "maps" | "shared",
  paths: string[],
  env: WorkerEnv,
): Promise<void> {
  for (let index = 0; index < paths.length; index += 100) {
    const prefixes = paths.slice(index, index + 100);
    if (!prefixes.length) continue;
    const response = await fetch(`${env.SUPABASE_URL}/storage/v1/object/${bucket}`, {
      method: "DELETE",
      headers: {
        ...serviceHeaders(env),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prefixes }),
    });
    if (!response.ok) throw new Error(`Supabase Storage delete failed with ${response.status}`);
  }
}

async function projectAllowed(
  env: WorkerEnv,
  supabaseToken: string,
  projectId: string,
  permission: "can_view_project" | "can_edit_project",
): Promise<boolean> {
  const response = await supabaseRest(env, `/rpc/${permission}`, {
    method: "POST",
    headers: {
      ...userHeaders(env, supabaseToken),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ pid: projectId }),
  });
  if (!response.ok) return false;
  return (await response.json()) === true;
}

async function projectOwnedBy(
  env: WorkerEnv,
  supabaseToken: string,
  projectId: string,
  uid: string,
): Promise<boolean> {
  const params = new URLSearchParams({
    id: `eq.${projectId}`,
    owner: `eq.${uid}`,
    select: "id",
  });
  const response = await supabaseRest(env, `/projects?${params}`, {
    headers: userHeaders(env, supabaseToken),
  });
  if (!response.ok) return false;
  const rows = (await response.json()) as { id: string }[];
  return rows.length === 1;
}

async function projectPathReferenced(
  env: WorkerEnv,
  projectId: string,
  key: string,
): Promise<boolean> {
  const params = new URLSearchParams({
    project_id: `eq.${projectId}`,
    storage_path: `eq.${key}`,
    select: "id",
    limit: "1",
  });
  const response = await supabaseRest(env, `/project_assets?${params}`, {
    headers: serviceHeaders(env),
  });
  if (!response.ok) throw new Error("could not verify asset references");
  const rows = (await response.json()) as { id: string }[];
  return rows.length > 0;
}

async function fetchSharedMapStorageRow(
  slug: string,
  env: WorkerEnv,
): Promise<SharedMapStorageRow | null> {
  const params = new URLSearchParams({
    slug: `eq.${slug}`,
    select: "id,owner",
    limit: "1",
  });
  const response = await supabaseRest(env, `/shared_maps?${params}`, {
    headers: serviceHeaders(env),
  });
  if (!response.ok) throw new Error("could not read shared map");
  const rows = (await response.json()) as SharedMapStorageRow[];
  return rows[0] ?? null;
}

function supabaseRest(
  env: WorkerEnv,
  path: string,
  init: RequestInit,
): Promise<Response> {
  return fetch(`${env.SUPABASE_URL}/rest/v1${path}`, init);
}

function serviceHeaders(env: WorkerEnv): Record<string, string> {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
  };
}

function userHeaders(env: WorkerEnv, token: string): Record<string, string> {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${token}`,
  };
}

function decodeSafePath(encoded: string): string | null {
  try {
    const path = decodeURIComponent(encoded);
    if (!path || path.startsWith("/") || path.endsWith("/") || path.includes("\\")) {
      return null;
    }
    if (new TextEncoder().encode(path).byteLength > 1024) return null;
    const segments = path.split("/");
    if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
      return null;
    }
    if (/[%\u0000-\u001f\u007f]/.test(path)) return null;
    return path;
  } catch {
    return null;
  }
}

function validSharedKey(key: string): boolean {
  const [owner, slug, ...rest] = key.split("/");
  return UUID_RE.test(owner) && SLUG_RE.test(slug) && rest.length > 0;
}

function encodeObjectPath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function normalizedContentType(value: string | null): string {
  return value?.split(";", 1)[0].trim().toLowerCase() || "application/octet-stream";
}

const INLINE_ASSET_CONTENT_TYPES = new Set([
  "audio/aac",
  "audio/flac",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
  "audio/x-wav",
  "application/ogg",
  "image/avif",
  "image/bmp",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/mpeg",
  "video/ogg",
  "video/quicktime",
  "video/webm",
  "video/x-flv",
  "video/x-m4v",
  "video/x-ms-wmv",
  "video/x-msvideo",
]);

const DOWNLOAD_ASSET_CONTENT_TYPES = new Set([
  "application/octet-stream",
  "application/x-zip-compressed",
  "application/zip",
]);

export function allowedContentType(contentType: string): boolean {
  return (
    INLINE_ASSET_CONTENT_TYPES.has(contentType) ||
    DOWNLOAD_ASSET_CONTENT_TYPES.has(contentType)
  );
}

/**
 * R2 metadata is user-controlled at upload time. Keep active or unknown legacy
 * objects from being rendered as same-origin documents even after uploads have
 * been restricted to the allowlist above.
 */
export function applyAssetResponseSecurity(headers: Headers): void {
  headers.set(
    "Content-Security-Policy",
    "sandbox; default-src 'none'; base-uri 'none'; form-action 'none'",
  );
  const contentType = normalizedContentType(headers.get("Content-Type"));
  if (!INLINE_ASSET_CONTENT_TYPES.has(contentType)) {
    headers.set("Content-Type", "application/octet-stream");
    headers.set("Content-Disposition", "attachment");
  }
}

function validImageFilename(filename: string | null): filename is string {
  if (!filename || !/\.(jpe?g|png|webp|avif|bmp|gif)$/i.test(filename)) {
    return false;
  }
  if (filename.includes("/") || filename.includes("\\")) return false;
  return new TextEncoder().encode(filename).byteLength <= 255;
}

function validSkinFilename(filename: string | null): filename is string {
  if (!filename || !/\.(osk|zip)$/i.test(filename)) return false;
  if (filename.includes("/") || filename.includes("\\")) return false;
  return new TextEncoder().encode(filename).byteLength <= 255;
}

function checksumFromProjectKey(
  key: string,
): { hex: string; bytes: ArrayBuffer } | null {
  const filename = key.slice(key.lastIndexOf("/") + 1);
  const match = /^([0-9a-f]{64})\.[a-z0-9]{1,8}$/i.exec(filename);
  if (!match) return null;
  const hex = match[1].toLowerCase();
  const bytes = new Uint8Array(32);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return { hex, bytes: bytes.buffer };
}

function fallbackEnabled(env: WorkerEnv): boolean {
  return env.SUPABASE_STORAGE_FALLBACK.toLowerCase() === "true";
}

function objectHeaders(env: WorkerEnv, isPublic: boolean): Headers {
  const headers = new Headers(storageCors(env, isPublic));
  headers.set(
    "Cache-Control",
    isPublic ? "public, max-age=31536000, immutable" : "private, no-store",
  );
  headers.set("X-Content-Type-Options", "nosniff");
  return headers;
}

function storageCors(env: WorkerEnv, isPublic: boolean): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": isPublic ? "*" : env.FRONTEND_URL,
    "Access-Control-Allow-Methods": "GET,HEAD,PUT,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Range, If-None-Match",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, ETag, Accept-Ranges",
    ...(isPublic
      ? {}
      : { "Access-Control-Allow-Credentials": "true", Vary: "Origin" }),
  };
}

function storageJson(
  body: unknown,
  status: number,
  env: WorkerEnv,
  isPublic = false,
): Response {
  const headers = new Headers(storageCors(env, isPublic));
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify(body), { status, headers });
}

function reportCleanupWarnings(kind: string, id: string, warnings: string[]): void {
  if (!warnings.length) return;
  console.error(JSON.stringify({ message: "storage cleanup incomplete", kind, id, warnings }));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
