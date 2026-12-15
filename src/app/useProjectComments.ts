import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addComment,
  deleteComment,
  listComments,
  listCommentVotes,
  postReview,
  resolveComment,
  subscribeComments,
  updateComment,
  voteComment,
} from "../lib/comments";
import {
  applyCommentChange,
  applyVoteChange,
  buildThreads,
  openIssueCount,
  summarizeVotes,
  type Comment,
  type DiscussionChange,
  type CommentVote,
  type PostKind,
  type ReviewSubmission,
} from "../lib/discussions";
import { useT, type MessageKey } from "../lib/i18n";
import { localCommentStore } from "../lib/localComments";

export type CommentAuthor = { id: string; username: string; osu_id: number | null };

/** Where a map's comments live: the cloud's tables, or this device for a local map. */
export type CommentsMode = "cloud" | "local";

type NewPost = {
  timeMs: number | null;
  body: string;
  difficultyId: string | null;
  parentId?: string | null;
  kind?: PostKind | null;
};

/** The comment operations, the same for a cloud map and a local one. */
type CommentsBackend = {
  list(): Promise<Comment[]>;
  votes(): Promise<CommentVote[]>;
  add(input: NewPost): Promise<string>;
  review(submission: ReviewSubmission): Promise<string>;
  vote(id: string, score: -1 | 0 | 1): Promise<void>;
  resolve(id: string, resolved: boolean): Promise<void>;
  update(id: string, body: string, timeMs?: number): Promise<void>;
  remove(id: string): Promise<void>;
  subscribe(onChange: (change: DiscussionChange | null) => void): () => void;
};

function commentsBackend(mode: CommentsMode, projectId: string, me: CommentAuthor): CommentsBackend {
  if (mode === "local") {
    const store = localCommentStore(projectId, { username: me.username, osu_id: me.osu_id });
    return {
      list: store.listComments,
      votes: store.listCommentVotes,
      add: store.addComment,
      review: store.postReview,
      vote: store.voteComment,
      resolve: store.resolveComment,
      update: store.updateComment,
      remove: store.deleteComment,
      // Only this window writes them, and it reloads after each change.
      subscribe: () => () => {},
    };
  }
  return {
    list: () => listComments(projectId),
    votes: () => listCommentVotes(projectId),
    add: (input) =>
      addComment({
        ...input,
        projectId,
        authorId: me.id,
        authorUsername: me.username,
        authorOsuId: me.osu_id,
      }),
    review: (submission) => postReview(projectId, submission),
    vote: voteComment,
    resolve: resolveComment,
    update: updateComment,
    remove: deleteComment,
    subscribe: (onChange) => subscribeComments(projectId, onChange),
  };
}

function readLocal(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeLocal(key: string, value: string): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Comments still work when private-mode storage is unavailable.
  }
}

/**
 * A map's discussions, loaded and kept live while the map is open, whether
 * or not the comments panel is showing, so the header and the panel's tab
 * can count what is new and what is still open. A cloud map's are shared
 * with its collaborators; a local map's stay on this device (`mode`).
 */
export function useProjectComments(
  projectId: string | null,
  me: CommentAuthor | null,
  mode: CommentsMode = "cloud",
) {
  const t = useT();
  const [comments, setComments] = useState<Comment[]>([]);
  const [votes, setVotes] = useState<CommentVote[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seenAt, setSeenAt] = useState("");
  const seenKey = projectId ? `cascade:comments-seen:${projectId}` : "";
  const meId = me?.id ?? null;
  const meName = me?.username ?? "";
  const meOsuId = me?.osu_id ?? null;
  const backend = useMemo(
    () =>
      projectId && meId
        ? commentsBackend(mode, projectId, { id: meId, username: meName, osu_id: meOsuId })
        : null,
    [mode, projectId, meId, meName, meOsuId],
  );
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => setSeenAt(seenKey ? readLocal(seenKey) : ""), [seenKey]);

  const loadRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    setComments([]);
    setVotes([]);
    setLoaded(false);
    setError(null);
    if (!backend) return;
    let cancelled = false;
    /**
     * Changes that arrived while a load was running, which its result may
     * predate. They are applied again over the result, in the order they came.
     */
    let arrivedDuringLoad: DiscussionChange[] | null = null;
    let reloadTimer: number | undefined;
    let loads = 0;
    const load = async (): Promise<void> => {
      const arrived: DiscussionChange[] = [];
      arrivedDuringLoad = arrived;
      const mine = ++loads;
      try {
        const [c, v] = await Promise.all([backend.list(), backend.votes()]);
        // A newer load started meanwhile; its result is the one to show.
        if (cancelled || mine !== loads) return;
        setComments(arrived.reduce(applyCommentChange, c));
        setVotes(arrived.reduce(applyVoteChange, v));
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : tRef.current("comments.loadFailed"));
      } finally {
        if (arrivedDuringLoad === arrived) arrivedDuringLoad = null;
        if (!cancelled) setLoaded(true);
      }
    };
    const scheduleLoad = () => {
      window.clearTimeout(reloadTimer);
      reloadTimer = window.setTimeout(() => void load(), 300);
    };
    loadRef.current = load;
    void load();
    // Each change is applied in place, so a review raising ten discussions
    // or a run of votes doesn't load both lists again each time.
    const unsubscribe = backend.subscribe((change) => {
      if (cancelled) return;
      if (!change) {
        scheduleLoad();
        return;
      }
      arrivedDuringLoad?.push(change);
      setComments((prev) => applyCommentChange(prev, change));
      setVotes((prev) => applyVoteChange(prev, change));
    });
    return () => {
      cancelled = true;
      window.clearTimeout(reloadTimer);
      loadRef.current = async () => {};
      unsubscribe();
    };
  }, [backend]);

  const reload = useCallback(() => loadRef.current(), []);

  const threads = useMemo(() => buildThreads(comments), [comments]);
  const voteSummary = useMemo(() => summarizeVotes(votes, meId ?? ""), [votes, meId]);
  const unreadIds = useMemo(
    () =>
      new Set(
        comments
          .filter((c) => c.author !== meId && (!seenAt || c.created_at > seenAt))
          .map((c) => c.id),
      ),
    [comments, meId, seenAt],
  );
  const openCount = useMemo(() => openIssueCount(threads), [threads]);

  /** Everything up to now counts as read. */
  const markSeen = useCallback(() => {
    if (!seenKey || !comments.length) return;
    const latest = comments.reduce((value, c) => (c.created_at > value ? c.created_at : value), "");
    if (!latest || latest <= seenAt) return;
    writeLocal(seenKey, latest);
    setSeenAt(latest);
  }, [comments, seenAt, seenKey]);

  // Every action reports its own failure in the panel and resolves to whether
  // it worked, so the composer can keep or clear what was typed.
  const run = useCallback(
    async (action: () => Promise<unknown>, fallback: MessageKey): Promise<boolean> => {
      setError(null);
      try {
        await action();
        await reload();
        return true;
      } catch (e) {
        setError(e instanceof Error && e.message ? e.message : tRef.current(fallback));
        return false;
      }
    },
    [reload],
  );

  /** A new thread; resolves to its id, or null when it couldn't be posted. */
  const post = useCallback(
    async (input: { kind: PostKind; body: string; timeMs: number | null; difficultyId: string | null }) => {
      if (!backend) return null;
      let id: string | null = null;
      const ok = await run(async () => {
        id = await backend.add({
          timeMs: input.timeMs,
          body: input.body.trim(),
          difficultyId: input.difficultyId,
          kind: input.kind,
        });
      }, "comments.postFailed");
      return ok ? id : null;
    },
    [backend, run],
  );

  /** A reply, and when asked a resolve or reopen right after it, as osu-web's Reply and resolve. */
  const reply = useCallback(
    (root: Comment, body: string, resolve: boolean | null) =>
      !backend
        ? Promise.resolve(false)
        : run(async () => {
            await backend.add({
              timeMs: root.time_ms,
              body: body.trim(),
              difficultyId: root.difficulty_id,
              parentId: root.id,
            });
            if (resolve !== null) await backend.resolve(root.id, resolve);
          }, "comments.postFailed"),
    [backend, run],
  );

  /** Resolves to the review's id, or null when it couldn't be posted. */
  const review = useCallback(
    async (submission: ReviewSubmission) => {
      if (!backend) return null;
      let id: string | null = null;
      const ok = await run(async () => {
        id = await backend.review(submission);
      }, "comments.postFailed");
      return ok ? id : null;
    },
    [backend, run],
  );

  const vote = useCallback(
    (id: string, score: -1 | 0 | 1) =>
      backend ? run(() => backend.vote(id, score), "comments.voteFailed") : Promise.resolve(false),
    [backend, run],
  );
  const setResolved = useCallback(
    (id: string, resolved: boolean) =>
      backend ? run(() => backend.resolve(id, resolved), "comments.updateFailed") : Promise.resolve(false),
    [backend, run],
  );
  const edit = useCallback(
    (id: string, body: string, timeMs?: number) =>
      backend ? run(() => backend.update(id, body, timeMs), "comments.editFailed") : Promise.resolve(false),
    [backend, run],
  );
  const remove = useCallback(
    (id: string) => (backend ? run(() => backend.remove(id), "comments.deleteFailed") : Promise.resolve(false)),
    [backend, run],
  );

  return {
    comments,
    threads,
    voteSummary,
    loaded,
    error,
    clearError: () => setError(null),
    unreadIds,
    unreadCount: unreadIds.size,
    openCount,
    markSeen,
    post,
    reply,
    review,
    vote,
    setResolved,
    edit,
    remove,
  };
}

export type ProjectComments = ReturnType<typeof useProjectComments>;
