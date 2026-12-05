-- Less traffic for the same features, on the Supabase Free plan's quotas.
--
-- 1. Saves are announced with a few bytes instead of the whole chart.
--    `projects` is in the Realtime publication with replica identity full,
--    so every save sent each open editor of the map, the saver included, the
--    whole saved row: the full chart, only for the client to read the
--    revision. Clients from this release don't subscribe to those changes.
--    They hear about a save from this trigger instead, a broadcast on the
--    map's private `project:<id>` channel (whose read policy already limits
--    it to people who can open the map) carrying only the revision, the
--    mutation id and who saved. It fires on every revision change, whatever
--    made it, and never fails a save.
--
-- 2. Published maps keep their chart as a file next to the song
--    (`data_path`), cached by browsers and Cloudflare, so a visit to a shared
--    link reads only the row's few fields from the database. `data` is still
--    written for pages from before this.
--
-- 3. The start menu's project list reads each map's tags and difficulty
--    names from a small summary column kept with the chart, instead of
--    unpacking every chart on every visit, and finds the caller's maps
--    through the owner and collaborator indexes rather than checking every
--    project in the database. It lists the caller's own maps and the maps
--    shared with them; an admin's list no longer includes everyone's maps
--    (the admin panel lists those).
--
-- 4. viewable_projects() lets the Worker check several projects in one query
--    when it signs links to their files (the start menu's thumbnails).
--
-- 5. admin_storage_bucket_usage() sums the old Supabase Storage buckets in
--    one query for the admin panel, instead of the Worker listing every
--    folder.
--
-- Deploy order: either. The client and Worker from this release fall back
-- when a function or column here is missing, and older clients keep working
-- after it (they still receive Postgres Changes until 0052 is applied).
--
-- Adding the summary column rewrites `projects` once, briefly locking it;
-- the rewrite changes no data, bumps no revision and sends no Realtime event.
-- Safe to run more than once.

-- 1. Save notices --------------------------------------------------------

create or replace function public.announce_project_save()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    perform realtime.send(
      jsonb_build_object(
        'revision', new.revision,
        'mutationId', new.last_mutation_id,
        'updatedBy', new.updated_by
      ),
      'doc.saved',
      'project:' || new.id::text,
      true
    );
  exception when others then
    -- The saver's own notice still reaches collaborators; a save never
    -- fails because the announcement couldn't be sent.
    null;
  end;
  return null;
end;
$$;

revoke all on function public.announce_project_save() from public;

drop trigger if exists announce_project_save on public.projects;
create trigger announce_project_save
  after update on public.projects
  for each row
  when (new.revision is distinct from old.revision)
  execute function public.announce_project_save();

-- 2. Published chart files ------------------------------------------------

alter table public.shared_maps add column if not exists data_path text;

-- The Share dialog looks a map's link up by its project.
create index if not exists shared_maps_project_idx on public.shared_maps(project_id);

-- 3. Project list summary ---------------------------------------------------

-- Tags and each difficulty's name and key count, as the start menu shows
-- them. Never raises on odd data: a bad value lists as empty, it doesn't
-- stop the chart from saving.
create or replace function public.project_list_summary(p_data jsonb)
returns jsonb
language sql
immutable
parallel safe
as $$
  select jsonb_build_object(
    'tags', nullif(p_data -> 'meta' ->> 'tags', ''),
    'difficulties', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'name', coalesce(d ->> 'name', ''),
            'keyCount', case
              when (d ->> 'keyCount') ~ '^[0-9]{1,3}$' then (d ->> 'keyCount')::int
              else 0
            end
          )
          order by ord
        )
        from jsonb_array_elements(
          case
            when jsonb_typeof(p_data -> 'difficulties') = 'array' then p_data -> 'difficulties'
            else '[]'::jsonb
          end
        ) with ordinality as e(d, ord)
        where jsonb_typeof(d) = 'object'
      ),
      '[]'::jsonb
    )
  );
$$;

alter table public.projects
  add column if not exists list_summary jsonb
  generated always as (public.project_list_summary(data)) stored;

create or replace function public.list_my_projects()
returns table (
  id          uuid,
  owner       uuid,
  title       text,
  artist      text,
  creator     text,
  updated_at  timestamptz,
  bg_path     text,
  participants json,
  archived    boolean,
  tags        text,
  difficulties json
)
language sql
stable
security definer
set search_path = public
as $$
  with mine as (
    select p.id from public.projects p where p.owner = auth.uid()
    union
    select c.project_id from public.project_collaborators c where c.user_id = auth.uid()
  )
  select
    p.id,
    p.owner,
    p.title,
    p.artist,
    p.creator,
    p.updated_at,
    -- Most recently uploaded background, used as the card thumbnail.
    (
      select pa.storage_path
      from public.project_assets pa
      where pa.project_id = p.id and pa.kind = 'bg'
      order by pa.created_at desc
      limit 1
    ) as bg_path,
    -- Owner first, then collaborators.
    (
      select coalesce(
        json_agg(
          json_build_object(
            'user_id',    t.user_id,
            'username',   t.username,
            'avatar_url', t.avatar_url,
            'role',       t.role
          )
          order by t.ord
        ),
        '[]'::json
      )
      from (
        select u.id as user_id, u.username, u.avatar_url,
               'owner'::text as role, 0 as ord
          from public.users u
          where u.id = p.owner
        union all
        select u.id, u.username, u.avatar_url, c.role, 1 as ord
          from public.project_collaborators c
          join public.users u on u.id = c.user_id
          where c.project_id = p.id
      ) t
    ) as participants,
    -- The caller's own archived flag for this project (false for owned maps).
    coalesce(
      (
        select c.archived
        from public.project_collaborators c
        where c.project_id = p.id and c.user_id = auth.uid()
      ),
      false
    ) as archived,
    p.list_summary ->> 'tags' as tags,
    coalesce(p.list_summary -> 'difficulties', '[]'::jsonb)::json as difficulties
  from public.projects p
  join mine on mine.id = p.id
  order by p.updated_at desc;
$$;

grant execute on function public.list_my_projects() to authenticated, anon;

-- 4. Several projects' access in one query ---------------------------------

create or replace function public.viewable_projects(p_ids uuid[])
returns setof uuid
language sql
stable
security invoker
set search_path = public
as $$
  select distinct pid
  from unnest(p_ids[1:500]) as pid
  where public.can_view_project(pid);
$$;

revoke all on function public.viewable_projects(uuid[]) from public;
grant execute on function public.viewable_projects(uuid[]) to authenticated;

-- 5. Old storage buckets in one query --------------------------------------

create or replace function public.admin_storage_bucket_usage()
returns table (bucket text, bytes bigint, objects bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return query
    select
      o.bucket_id::text,
      coalesce(sum(
        case
          when (o.metadata ->> 'size') ~ '^[0-9]{1,18}$' then (o.metadata ->> 'size')::bigint
          else 0
        end
      ), 0)::bigint,
      count(*)::bigint
    from storage.objects o
    where o.bucket_id in ('maps', 'shared')
    group by o.bucket_id;
end;
$$;

revoke all on function public.admin_storage_bucket_usage() from public, anon, authenticated;
grant execute on function public.admin_storage_bucket_usage() to service_role;

notify pgrst, 'reload schema';
