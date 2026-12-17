-- Names and avatars in a map's collaborator list.
--
-- The Share dialog read collaborators with an embedded `users` select, but
-- row-level security lets an account read only its own `users` row, so every
-- other collaborator came back without a name and showed as the first eight
-- characters of their id. This returns the same list with each person's
-- name and avatar, to anyone who can open the map, the way the start menu's
-- `list_my_projects` already shows them on the map's card.
--
-- The app falls back to the old read (and fills in the names the start
-- menu's list has) until this is applied, so deploy order doesn't matter.
--
-- Safe to run more than once.

create or replace function public.list_project_collaborators(p_project uuid)
returns table (
  user_id     uuid,
  role        text,
  username    text,
  avatar_url  text,
  osu_id      bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select c.user_id, c.role, u.username, u.avatar_url, u.osu_id
    from public.project_collaborators c
    join public.users u on u.id = c.user_id
   where c.project_id = p_project
     and public.can_view_project(p_project)
   order by c.created_at, lower(u.username);
$$;

revoke execute on function public.list_project_collaborators(uuid) from public, anon;
grant execute on function public.list_project_collaborators(uuid) to authenticated;
