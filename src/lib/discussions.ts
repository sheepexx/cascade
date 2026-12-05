import { parseOsuTimestamp, type OsuTimestamp } from "./osuTimestamp";

/**
 * A map's comments as modding discussions, the way osu-web's beatmap
 * discussions work: every thread has a kind, lives in a channel (the active
 * difficulty's timeline or general posts, the whole mapset, or reviews), can
 * be voted on, and suggestions and problems can be resolved and reopened.
 */

/** What a single discussion can be posted as. */
export const POST_KINDS = ["praise", "suggestion", "problem", "note"] as const;
export type PostKind = (typeof POST_KINDS)[number];
export type ThreadKind = PostKind | "review";
/** The lines set_comment_resolved leaves in a thread. */
export type SystemKind = "resolved" | "reopened";

export type ReviewBlock = { type: "paragraph"; text: string } | { type: "embed"; id: string };

export type Comment = {
  id: string;
  project_id: string;
  /** Null for a post on the whole mapset. */
  difficulty_id: string | null;
  author: string;
  author_username: string | null;
  author_osu_id: number | null;
  /** Null for a general post, which has no timestamp. */
  time_ms: number | null;
  body: string;
  parent_id: string | null;
  resolved: boolean;
  created_at: string;
  /** Missing before migration 0050, where every thread reads as a suggestion. */
  kind?: string | null;
  review_id?: string | null;
  blocks?: ReviewBlock[] | null;
};

export type CommentVote = {
  comment_id: string;
  user_id: string;
  username: string | null;
  score: number;
  created_at: string;
};

/**
 * One change to a map's posts or votes, as Realtime reports it. A change it
 * can't read is reported as null, and the lists load again instead.
 */
export type DiscussionChange =
  | { table: "comments"; type: "upsert"; row: Comment }
  | { table: "comments"; type: "delete"; id: string }
  | { table: "comment_votes"; type: "upsert"; row: CommentVote }
  | { table: "comment_votes"; type: "delete"; commentId: string; userId: string };

const byCreated = <T extends { created_at: string }>(a: T, b: T) =>
  a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0;

/** The posts with one change applied, oldest first as they load. */
export function applyCommentChange(comments: Comment[], change: DiscussionChange): Comment[] {
  if (change.table !== "comments") return comments;
  if (change.type === "delete") {
    return comments.some((c) => c.id === change.id)
      ? comments.filter((c) => c.id !== change.id)
      : comments;
  }
  const index = comments.findIndex((c) => c.id === change.row.id);
  if (index < 0) return [...comments, change.row].sort(byCreated);
  const next = comments.slice();
  next[index] = { ...comments[index], ...change.row };
  return next;
}

/** The votes with one change applied. */
export function applyVoteChange(votes: CommentVote[], change: DiscussionChange): CommentVote[] {
  if (change.table !== "comment_votes") return votes;
  const matches = (v: CommentVote, commentId: string, userId: string) =>
    v.comment_id === commentId && v.user_id === userId;
  if (change.type === "delete") {
    return votes.some((v) => matches(v, change.commentId, change.userId))
      ? votes.filter((v) => !matches(v, change.commentId, change.userId))
      : votes;
  }
  const { row } = change;
  const index = votes.findIndex((v) => matches(v, row.comment_id, row.user_id));
  if (index < 0) return [...votes, row];
  const next = votes.slice();
  next[index] = { ...votes[index], ...row };
  return next;
}

export const CHANNELS = ["timeline", "general", "all", "reviews"] as const;
/**
 * timeline: timestamped posts on the active difficulty; general: the active
 * difficulty's posts without one; all: posts on the whole mapset; reviews.
 */
export type Channel = (typeof CHANNELS)[number];

export const FILTERS = ["total", "pending", "resolved", "praises", "notes", "mine"] as const;
export type Filter = (typeof FILTERS)[number];

export function threadKind(root: Pick<Comment, "kind">): ThreadKind {
  const kind = root.kind;
  return kind === "praise" || kind === "problem" || kind === "note" || kind === "review" ? kind : "suggestion";
}

export function systemKind(post: Pick<Comment, "kind" | "parent_id">): SystemKind | null {
  return post.parent_id && (post.kind === "resolved" || post.kind === "reopened") ? post.kind : null;
}

export function isResolvable(kind: ThreadKind): boolean {
  return kind === "suggestion" || kind === "problem";
}

export function channelOf(root: Pick<Comment, "kind" | "difficulty_id" | "time_ms">): Channel {
  if (threadKind(root) === "review") return "reviews";
  if (!root.difficulty_id) return "all";
  return root.time_ms == null ? "general" : "timeline";
}

export type Thread = {
  root: Comment;
  kind: ThreadKind;
  channel: Channel;
  /** Replies and resolve lines, oldest first. */
  replies: Comment[];
  /** Latest activity, for ordering general posts. */
  lastAt: string;
};

export function buildThreads(comments: Comment[]): Thread[] {
  const replies = new Map<string, Comment[]>();
  for (const c of comments) {
    if (!c.parent_id) continue;
    const list = replies.get(c.parent_id);
    if (list) list.push(c);
    else replies.set(c.parent_id, [c]);
  }
  return comments
    .filter((c) => !c.parent_id)
    .map((root) => {
      const own = (replies.get(root.id) ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at));
      return {
        root,
        kind: threadKind(root),
        channel: channelOf(root),
        replies: own,
        lastAt: own.length ? own[own.length - 1].created_at : root.created_at,
      };
    });
}

/** The threads a channel shows: the timeline by time, the rest newest activity first. */
export function threadsIn(threads: Thread[], channel: Channel, difficultyId: string): Thread[] {
  const shown = threads.filter(
    (th) => th.channel === channel && (channel === "all" || channel === "reviews" || th.root.difficulty_id === difficultyId),
  );
  return channel === "timeline"
    ? shown.sort((a, b) => (a.root.time_ms ?? 0) - (b.root.time_ms ?? 0) || a.root.created_at.localeCompare(b.root.created_at))
    : shown.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

export function matchesFilter(thread: Thread, filter: Filter, me: string): boolean {
  switch (filter) {
    case "pending":
      return isResolvable(thread.kind) && !thread.root.resolved;
    case "resolved":
      return isResolvable(thread.kind) && thread.root.resolved;
    case "praises":
      return thread.kind === "praise";
    case "notes":
      return thread.kind === "note";
    case "mine":
      return thread.root.author === me;
    default:
      return true;
  }
}

export function filterCounts(threads: Thread[], me: string): Record<Filter, number> {
  const counts = Object.fromEntries(FILTERS.map((f) => [f, 0])) as Record<Filter, number>;
  for (const th of threads) for (const f of FILTERS) if (matchesFilter(th, f, me)) counts[f] += 1;
  return counts;
}

/** Suggestions and problems still open, across the whole map. */
export function openIssueCount(threads: Thread[]): number {
  return threads.filter((th) => isResolvable(th.kind) && !th.root.resolved).length;
}

export type VoteSummary = { up: number; down: number; mine: -1 | 0 | 1; upBy: string[]; downBy: string[] };

const NO_VOTES: VoteSummary = { up: 0, down: 0, mine: 0, upBy: [], downBy: [] };

export function summarizeVotes(votes: CommentVote[], me: string): Map<string, VoteSummary> {
  const out = new Map<string, VoteSummary>();
  const latestFirst = [...votes].sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const v of latestFirst) {
    const s = out.get(v.comment_id) ?? { ...NO_VOTES, upBy: [], downBy: [] };
    const name = v.username ?? "?";
    if (v.score > 0) {
      s.up += 1;
      s.upBy.push(name);
    } else if (v.score < 0) {
      s.down += 1;
      s.downBy.push(name);
    }
    if (v.user_id === me) s.mine = v.score > 0 ? 1 : v.score < 0 ? -1 : 0;
    out.set(v.comment_id, s);
  }
  return out;
}

export function votesFor(summary: Map<string, VoteSummary>, id: string): VoteSummary {
  return summary.get(id) ?? NO_VOTES;
}

// The shape osu-web turns into a link: mm:ss:mmm, optionally followed by the
// notes or combo numbers it names in brackets.
const INLINE_TIMESTAMP = /\b\d{2,}:[0-5]\d[:.]\d{3}(?: \((?:\d+[,|])*\d+\))?/g;

export type BodyPart = { text: string; stamp?: OsuTimestamp };

/** Splits post text so each osu! timestamp in it can be a link. */
export function splitTimestamps(text: string): BodyPart[] {
  const parts: BodyPart[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE_TIMESTAMP)) {
    const stamp = parseOsuTimestamp(match[0]);
    if (!stamp || match.index === undefined) continue;
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: match[0], stamp });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** The timestamp a post starts with, which places it on the timeline, as on osu-web. */
export function leadingTimestamp(text: string): OsuTimestamp | null {
  return parseOsuTimestamp(text);
}

/**
 * Where a thread sits on the map, with the notes its text names when the
 * text starts with that same timestamp; null for a post without one.
 */
export function threadStamp(root: Pick<Comment, "time_ms" | "body">): OsuTimestamp | null {
  if (root.time_ms == null) return null;
  const stamp = leadingTimestamp(root.body);
  return stamp && stamp.time === root.time_ms ? stamp : { time: root.time_ms, notes: [] };
}

export const MAX_REVIEW_ISSUES = 10;

export type ReviewDraftBlock =
  | { key: string; type: "paragraph"; text: string }
  | { key: string; type: "issue"; kind: PostKind; text: string; allDifficulties: boolean };

export type ReviewSubmission = {
  body: string;
  blocks: ({ type: "paragraph"; text: string } | { type: "embed"; index: number })[];
  embeds: { kind: PostKind; body: string; difficulty_id: string | null; time_ms: number | null }[];
};

/**
 * Turns the review being written into what post_review takes. An issue that
 * starts with a timestamp goes on the active difficulty's timeline; one for
 * all difficulties never has one, as on osu-web. Empty blocks are dropped.
 * Null when there is no issue to post or too many.
 */
export function buildReview(
  draft: ReviewDraftBlock[],
  difficultyId: string,
  label: (kind: PostKind) => string,
): ReviewSubmission | null {
  const blocks: ReviewSubmission["blocks"] = [];
  const embeds: ReviewSubmission["embeds"] = [];
  const lines: string[] = [];
  for (const block of draft) {
    const text = block.text.trim();
    if (!text) continue;
    if (block.type === "paragraph") {
      blocks.push({ type: "paragraph", text });
      lines.push(text);
      continue;
    }
    const stamp = block.allDifficulties ? null : leadingTimestamp(text);
    blocks.push({ type: "embed", index: embeds.length });
    embeds.push({
      kind: block.kind,
      body: text,
      difficulty_id: block.allDifficulties ? null : difficultyId,
      time_ms: stamp ? stamp.time : null,
    });
    lines.push(`[${label(block.kind)}] ${text}`);
  }
  if (!embeds.length || embeds.length > MAX_REVIEW_ISSUES) return null;
  return { body: lines.join("\n\n"), blocks, embeds };
}
