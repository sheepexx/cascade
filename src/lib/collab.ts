import { getSupabase } from "./supabase";

export type CollabRole = "editor" | "viewer";

export type Collaborator = {
  user_id: string;
  role: CollabRole;
  username: string | null;
  avatar_url: string | null;
  osu_id: number | null;
};

/** A database without migration 0053's `list_project_collaborators`. */
function isMissingFunction(error: { code?: string; message: string }): boolean {
  return (
    error.code === "PGRST202" ||
    /could not find (?:the )?function .*list_project_collaborators/i.test(error.message)
  );
}

/**
 * A map's collaborators with their names and avatars. Row-level security keeps
 * other people's `users` rows unreadable, so the names come from a function
 * that applies the map's own access instead.
 */
export async function listCollaborators(
  projectId: string,
): Promise<Collaborator[]> {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("list_project_collaborators", {
    p_project: projectId,
  });
  if (!error) {
    return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
      user_id: String(r.user_id),
      role: r.role as CollabRole,
      username: typeof r.username === "string" ? r.username : null,
      avatar_url: typeof r.avatar_url === "string" ? r.avatar_url : null,
      osu_id: r.osu_id == null ? null : Number(r.osu_id),
    }));
  }
  if (!isMissingFunction(error)) throw new Error(error.message);
  return listCollaboratorsBefore0053(projectId);
}

/**
 * Until migration 0053 is applied: the collaborator rows, with names and
 * avatars from the start menu's project list, which already carries them.
 */
async function listCollaboratorsBefore0053(
  projectId: string,
): Promise<Collaborator[]> {
  const supabase = await getSupabase();
  const [rows, projects] = await Promise.all([
    supabase
      .from("project_collaborators")
      .select("user_id,role")
      .eq("project_id", projectId),
    supabase.rpc("list_my_projects"),
  ]);
  if (rows.error) throw new Error(rows.error.message);
  const project = ((projects.data ?? []) as {
    id: string;
    participants?: { user_id: string; username: string | null; avatar_url: string | null }[];
  }[]).find((p) => p.id === projectId);
  const people = new Map(
    (project?.participants ?? []).map((p) => [p.user_id, p] as const),
  );
  return (rows.data ?? []).map((row) => {
    const r = row as { user_id: string; role: CollabRole };
    const person = people.get(r.user_id);
    return {
      user_id: r.user_id,
      role: r.role,
      username: person?.username ?? null,
      avatar_url: person?.avatar_url ?? null,
      osu_id: null,
    };
  });
}

export async function addCollaborator(
  projectId: string,
  username: string,
  role: CollabRole,
): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("add_collaborator", {
    p_project: projectId,
    p_username: username,
    p_role: role,
  });
  if (error) throw new Error(error.message);
}

export async function setCollaboratorRole(
  projectId: string,
  userId: string,
  role: CollabRole,
): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from("project_collaborators")
    .update({ role })
    .eq("project_id", projectId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export async function removeCollaborator(
  projectId: string,
  userId: string,
): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from("project_collaborators")
    .delete()
    .eq("project_id", projectId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export type AccessRole = "owner" | CollabRole | null;

export async function myAccess(
  projectId: string,
  myUserId: string,
): Promise<AccessRole> {
  const supabase = await getSupabase();
  const { data: proj } = await supabase
    .from("projects")
    .select("owner")
    .eq("id", projectId)
    .maybeSingle();
  if (proj?.owner === myUserId) return "owner";
  const { data: collab } = await supabase
    .from("project_collaborators")
    .select("role")
    .eq("project_id", projectId)
    .eq("user_id", myUserId)
    .maybeSingle();
  return (collab?.role as CollabRole | undefined) ?? null;
}
