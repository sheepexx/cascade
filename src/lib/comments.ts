import { getSupabase, subscribeSupabase } from "./supabase";
import { t } from "./i18n/core";
import type { Comment, CommentVote, PostKind, ReviewSubmission } from "./discussions";

export type { Comment, CommentVote } from "./discussions";

type DbError = { code?: string; message: string };

/** A database without migration 0050: no kinds, votes or reviews yet. */
function isOldDatabase(error: DbError): boolean {
  return (
    error.code === "PGRST202" ||
    error.code === "PGRST204" ||
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    error.code === "42703" ||
    /could not find|does not exist|schema cache/i.test(error.message)
  );
}

/** Raised for what needs migration 0050, so the panel can say so. */
export class DiscussionsUnavailableError extends Error {
  constructor() {
    super(t("comments.needsUpdate"));
    this.name = "DiscussionsUnavailableError";
  }
}

export async function listComments(projectId: string): Promise<Comment[]> {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("comments")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Comment[];
}

/** Every vote on the map's threads; empty on a database without votes. */
export async function listCommentVotes(projectId: string): Promise<CommentVote[]> {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("comment_votes")
    .select("comment_id,user_id,username,score,created_at")
    .eq("project_id", projectId);
  if (error) {
    if (isOldDatabase(error)) return [];
    throw new Error(error.message);
  }
  return (data ?? []) as CommentVote[];
}

export async function addComment(input: {
  projectId: string;
  authorId: string;
  authorUsername: string;
  authorOsuId: number | null;
  /** Null for a general post. */
  timeMs: number | null;
  body: string;
  difficultyId: string | null;
  parentId?: string | null;
  /** A thread's kind; replies have none. */
  kind?: PostKind | null;
}): Promise<string> {
  const supabase = await getSupabase();
  const row = {
    id: crypto.randomUUID(),
    project_id: input.projectId,
    author: input.authorId,
    author_username: input.authorUsername,
    author_osu_id: input.authorOsuId,
    time_ms: input.timeMs == null ? null : Math.round(input.timeMs),
    body: input.body,
    difficulty_id: input.difficultyId,
    parent_id: input.parentId ?? null,
  };
  const { error } = input.kind
    ? await supabase.from("comments").insert({ ...row, kind: input.kind })
    : await supabase.from("comments").insert(row);
  if (!error) return row.id;
  // Before migration 0050 a thread has no kind and always a timestamp: a
  // plain suggestion still posts, anything else waits for the update.
  if (isOldDatabase(error) || (row.time_ms === null && /null value/i.test(error.message))) {
    if ((input.kind ?? "suggestion") !== "suggestion" || row.time_ms === null) {
      throw new DiscussionsUnavailableError();
    }
    const retry = await supabase.from("comments").insert(row);
    if (!retry.error) return row.id;
    throw new Error(retry.error.message);
  }
  throw new Error(error.message);
}

export async function postReview(projectId: string, review: ReviewSubmission): Promise<string> {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("post_review", {
    p_project: projectId,
    p_body: review.body,
    p_blocks: review.blocks,
    p_embeds: review.embeds,
  });
  if (error) {
    if (isOldDatabase(error)) throw new DiscussionsUnavailableError();
    throw new Error(error.message);
  }
  return data as string;
}

export async function voteComment(id: string, score: -1 | 0 | 1): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("vote_comment", { p_comment: id, p_score: score });
  if (error) {
    if (isOldDatabase(error)) throw new DiscussionsUnavailableError();
    throw new Error(error.message);
  }
}

export async function resolveComment(id: string, resolved: boolean): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("set_comment_resolved", { p_comment: id, p_resolved: resolved });
  if (!error) return;
  if (!isOldDatabase(error)) throw new Error(error.message);
  // Before migration 0050: the author or an editor sets it directly.
  const direct = await supabase.from("comments").update({ resolved }).eq("id", id);
  if (direct.error) throw new Error(direct.error.message);
}

/** A new body, and for a timeline post the timestamp it now starts with. */
export async function updateComment(id: string, body: string, timeMs?: number): Promise<void> {
  const supabase = await getSupabase();
  const text = body.trim();
  if (!text) throw new Error(t("lib.commentEmpty"));
  const { error } = await supabase
    .from("comments")
    .update(timeMs === undefined ? { body: text } : { body: text, time_ms: Math.round(timeMs) })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteComment(id: string): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.from("comments").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** Calls back when a post or a vote on the map changes. */
export function subscribeComments(
  projectId: string,
  onChange: () => void,
): () => void {
  return subscribeSupabase((supabase) =>
    supabase
      .channel(`comments:${projectId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "comments",
          filter: `project_id=eq.${projectId}`,
        },
        () => onChange(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "comment_votes",
          filter: `project_id=eq.${projectId}`,
        },
        () => onChange(),
      )
      .subscribe(),
  );
}
