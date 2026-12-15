-- Original-language titles on the start menu's cloud maps.
--
-- Local maps follow Settings > Prefer metadata in original language, but the
-- cloud list only had each map's romanised title and artist, so the same map
-- could read "INORI NO HOSHI" in one list and its other title in the other.
-- This keeps the chart's TitleUnicode and ArtistUnicode next to the title
-- and artist columns, and `list_my_projects_with_names` returns the list
-- with them for the app to choose from.
--
-- They are generated from `data`, like 0051's `list_summary`, so they never
-- go stale and the list never reads whole charts. Adding them rewrites
-- `projects` once, as 0051 did; no trigger fires (no revision bump, no save
-- notice). Builds from before this keep calling `list_my_projects`, and
-- this build falls back to it, showing the romanised names, until this is
-- applied.
--
-- Safe to run more than once.

alter table public.projects
  add column if not exists title_unicode text
    generated always as (left(nullif(btrim(data #>> '{meta,titleUnicode}'), ''), 512)) stored,
  add column if not exists artist_unicode text
    generated always as (left(nullif(btrim(data #>> '{meta,artistUnicode}'), ''), 512)) stored;

-- The list with both names. A function of its own rather than new columns on
-- `list_my_projects`, whose return type 0051 sets with `create or replace`:
-- changing it here would stop 0051 from running again.
create or replace function public.list_my_projects_with_names()
returns table (
  id             uuid,
  owner          uuid,
  title          text,
  artist         text,
  creator        text,
  updated_at     timestamptz,
  bg_path        text,
  participants   json,
  archived       boolean,
  tags           text,
  difficulties   json,
  title_unicode  text,
  artist_unicode text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    l.id, l.owner, l.title, l.artist, l.creator, l.updated_at, l.bg_path,
    l.participants, l.archived, l.tags, l.difficulties,
    p.title_unicode, p.artist_unicode
  from public.list_my_projects() l
  join public.projects p on p.id = l.id
  order by l.updated_at desc;
$$;

revoke execute on function public.list_my_projects_with_names() from public, anon;
grant execute on function public.list_my_projects_with_names() to authenticated;
