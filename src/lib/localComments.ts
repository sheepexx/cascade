import type { Comment, CommentVote, PostKind, ReviewSubmission } from "./discussions";
import { t } from "./i18n/core";

/**
 * Comments on a map that only lives on this device: the same modding
 * discussions a cloud map has (kinds, timestamps, replies, resolve lines and
 * reviews), kept in this browser for self-modding and notes to oneself. They
 * follow the rules the database's functions apply to cloud comments, so the
 * panel behaves the same on either. There are no votes: every post is the
 * mapper's own.
 *
 * They are stored per local project, apart from its chart, so writing a note
 * never touches the map's autosave or its version history.
 */

/** The author local comments are posted as: the device's own mapper. */
export const LOCAL_COMMENT_AUTHOR_ID = "local";

export type LocalCommentAuthor = { username: string; osu_id: number | null };

const DB_NAME = "cascade-local-comments";
const STORE = "projects";
const MAX_BODY = 5000;
const MAX_REVIEW = 20000;

type Stored = { comments: Comment[] };

let dbPromise: Promise<IDBDatabase | null> | null = null;
/** Where comments go when this browser has no IndexedDB (private modes, tests). */
const memory = new Map<string, Comment[]>();

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function read(projectId: string): Promise<Comment[]> {
  const db = await openDb();
  if (!db) return memory.get(projectId) ?? [];
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(projectId);
    req.onsuccess = () => resolve(((req.result as Stored | undefined)?.comments ?? []).slice());
    req.onerror = () => reject(req.error ?? new Error(t("comments.loadFailed")));
  });
}

async function write(projectId: string, comments: Comment[]): Promise<void> {
  const db = await openDb();
  if (!db) {
    if (comments.length) memory.set(projectId, comments);
    else memory.delete(projectId);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    if (comments.length) store.put({ comments } satisfies Stored, projectId);
    else store.delete(projectId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(t("comments.postFailed")));
    tx.onabort = () => reject(tx.error ?? new Error(t("comments.postFailed")));
  });
}

/** Changes to one project run one at a time, so two quick posts both land. */
const queues = new Map<string, Promise<unknown>>();

function mutate<T>(projectId: string, change: (comments: Comment[]) => { next: Comment[]; result: T }): Promise<T> {
  const previous = queues.get(projectId) ?? Promise.resolve();
  const run = previous
    .catch(() => {})
    .then(async () => {
      const { next, result } = change(await read(projectId));
      await write(projectId, next);
      return result;
    });
  queues.set(projectId, run);
  return run;
}

/** A timestamp later than every post already there, so posts keep their order. */
function stamp(comments: Comment[]): string {
  const now = Date.now();
  const latest = comments.reduce((value, c) => Math.max(value, Date.parse(c.created_at) || 0), 0);
  return new Date(Math.max(now, latest + 1)).toISOString();
}

function text(body: string, limit = MAX_BODY): string {
  const trimmed = body.trim();
  if (!trimmed) throw new Error(t("lib.commentEmpty"));
  return trimmed.slice(0, limit);
}

const roundTime = (timeMs: number | null | undefined) =>
  timeMs == null || !Number.isFinite(timeMs) ? null : Math.round(timeMs);

/** Removes a post with its replies, and unlinks the issues a removed review raised. */
function withoutPost(comments: Comment[], id: string): Comment[] {
  const gone = new Set([id]);
  for (const c of comments) if (c.parent_id === id) gone.add(c.id);
  return comments
    .filter((c) => !gone.has(c.id))
    .map((c) => (c.review_id && gone.has(c.review_id) ? { ...c, review_id: null } : c));
}

/** The comment operations for one local project, shaped like the cloud ones. */
export function localCommentStore(projectId: string, author: LocalCommentAuthor) {
  const row = (fields: Omit<Comment, "id" | "project_id" | "author" | "author_username" | "author_osu_id" | "resolved" | "created_at">, created: string, id: string = crypto.randomUUID()): Comment => ({
    id,
    project_id: projectId,
    author: LOCAL_COMMENT_AUTHOR_ID,
    author_username: author.username,
    author_osu_id: author.osu_id,
    resolved: false,
    created_at: created,
    ...fields,
  });

  return {
    listComments: (): Promise<Comment[]> => read(projectId),

    listCommentVotes: async (): Promise<CommentVote[]> => [],

    addComment: (input: {
      timeMs: number | null;
      body: string;
      difficultyId: string | null;
      parentId?: string | null;
      kind?: PostKind | null;
    }): Promise<string> =>
      mutate(projectId, (comments) => {
        const body = text(input.body);
        if (input.parentId && !comments.some((c) => c.id === input.parentId)) {
          throw new Error(t("comments.postFailed"));
        }
        const post = row(
          {
            difficulty_id: input.difficultyId,
            time_ms: roundTime(input.timeMs),
            body,
            parent_id: input.parentId ?? null,
            kind: input.parentId ? null : (input.kind ?? "suggestion"),
          },
          stamp(comments),
        );
        return { next: [...comments, post], result: post.id };
      }),

    /** A review and each issue it raises, as post_review writes them. */
    postReview: (review: ReviewSubmission): Promise<string> =>
      mutate(projectId, (comments) => {
        const body = text(review.body, MAX_REVIEW);
        if (review.embeds.length < 1 || review.embeds.length > 10) throw new Error(t("comments.postFailed"));
        const ids = review.embeds.map(() => crypto.randomUUID());
        const reviewId = crypto.randomUUID();
        const created = stamp(comments);
        const blocks = review.blocks.map((block) =>
          block.type === "paragraph"
            ? { type: "paragraph" as const, text: block.text.slice(0, MAX_BODY) }
            : { type: "embed" as const, id: ids[block.index] ?? "" },
        );
        if (blocks.some((block) => block.type === "embed" && !block.id)) throw new Error(t("comments.postFailed"));
        const posts: Comment[] = [
          row({ difficulty_id: null, time_ms: null, body, parent_id: null, kind: "review", blocks }, created, reviewId),
          ...review.embeds.map((embed, index) =>
            row(
              {
                difficulty_id: embed.difficulty_id || null,
                time_ms: roundTime(embed.time_ms),
                body: text(embed.body),
                parent_id: null,
                kind: embed.kind,
                review_id: reviewId,
              },
              created,
              ids[index],
            ),
          ),
        ];
        return { next: [...comments, ...posts], result: reviewId };
      }),

    voteComment: async (): Promise<void> => {},

    /** Resolves or reopens a suggestion or problem and leaves the line saying so. */
    resolveComment: (id: string, resolved: boolean): Promise<void> =>
      mutate(projectId, (comments) => {
        const root = comments.find((c) => c.id === id);
        if (!root || root.parent_id || !["suggestion", "problem"].includes(root.kind ?? "suggestion")) {
          throw new Error(t("comments.updateFailed"));
        }
        if (root.resolved === resolved) return { next: comments, result: undefined };
        const kind = resolved ? "resolved" : "reopened";
        const line = row(
          { difficulty_id: root.difficulty_id, time_ms: root.time_ms, body: kind, parent_id: id, kind },
          stamp(comments),
        );
        return {
          next: [...comments.map((c) => (c.id === id ? { ...c, resolved } : c)), line],
          result: undefined,
        };
      }),

    updateComment: (id: string, body: string, timeMs?: number): Promise<void> =>
      mutate(projectId, (comments) => {
        const next = text(body);
        if (!comments.some((c) => c.id === id)) throw new Error(t("comments.editFailed"));
        return {
          next: comments.map((c) =>
            c.id === id
              ? { ...c, body: next, ...(timeMs === undefined ? {} : { time_ms: roundTime(timeMs) }) }
              : c,
          ),
          result: undefined,
        };
      }),

    deleteComment: (id: string): Promise<void> =>
      mutate(projectId, (comments) => ({ next: withoutPost(comments, id), result: undefined })),
  };
}

export type LocalCommentStore = ReturnType<typeof localCommentStore>;

/** Drops a local project's comments, when the project itself is deleted. */
export function deleteLocalComments(projectId: string): Promise<void> {
  return mutate(projectId, () => ({ next: [], result: undefined }));
}

/** Test hook: forget the open database between tests. */
export function resetLocalCommentsForTests(): void {
  dbPromise = null;
  memory.clear();
  queues.clear();
}
