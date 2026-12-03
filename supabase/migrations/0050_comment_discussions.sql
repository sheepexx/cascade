-- Comments become modding discussions, the way osu-web's beatmap discussions
-- work.
--
-- * Every thread has a kind: praise, suggestion, problem, note (a mapper's
--   note, for the owner and editors) or review. Suggestions and problems can
--   be resolved; the others can't.
-- * A thread may have no timestamp: a general post on one difficulty, or on
--   the whole mapset when it has no difficulty.
-- * A review is one post made of paragraphs and up to ten embedded
--   discussions, each a thread of its own that points back at the review.
--   Reviews are posted through post_review so the review and its
--   discussions arrive together.
-- * Anyone on the map but the author can vote a thread up or down, through
--   vote_comment.
-- * The author and editors resolve a thread, and anyone on the map can reopen
--   it, through set_comment_resolved, which leaves a line in the thread
--   saying who did it.
--
-- Apps from before this migration keep working: their posts get the kind
-- they already read as (a suggestion), every post they make still has a
-- timestamp, and a review's body is plain text they can show.
--
-- Safe to run more than once.

alter table public.comments add column if not exists kind text;
alter table public.comments add column if not exists review_id uuid references public.comments(id) on delete set null;
alter table public.comments add column if not exists blocks jsonb;
alter table public.comments alter column time_ms drop not null;

update public.comments set kind = 'suggestion' where parent_id is null and kind is null;

alter table public.comments drop constraint if exists comments_kind_check;
alter table public.comments add constraint comments_kind_check
  check (kind is null or kind in ('praise', 'suggestion', 'problem', 'note', 'review', 'resolved', 'reopened'));

create index if not exists comments_review_idx on public.comments(review_id) where review_id is not null;

-- A thread posted without a kind is a suggestion; a reply has none, unless it
-- is the line set_comment_resolved leaves.
create or replace function public.default_comment_kind()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.parent_id is null and new.kind is null then
    new.kind := 'suggestion';
  elsif new.parent_id is not null and new.kind is not null and new.kind not in ('resolved', 'reopened') then
    new.kind := null;
  end if;
  return new;
end;
$$;

drop trigger if exists default_comment_kind on public.comments;
create trigger default_comment_kind
  before insert on public.comments
  for each row execute function public.default_comment_kind();

-- Posting directly: a thread or a reply. Reviews and the resolve lines only
-- come from the functions below, and a note only from the owner or an editor.
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments
  for insert with check (
    author = auth.uid()
    and public.can_view_project(project_id)
    and review_id is null
    and blocks is null
    and (
      kind is null
      or kind in ('praise', 'suggestion', 'problem')
      or (kind = 'note' and public.can_edit_project(project_id))
    )
  );

-- What a post is stays as it was posted: its author, project, kind, thread
-- and review. The body, timestamp and resolved state can change.
create or replace function public.protect_comment_identity()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (new.author <> old.author
      or new.project_id <> old.project_id
      or new.kind is distinct from old.kind
      or new.parent_id is distinct from old.parent_id
      or new.blocks is distinct from old.blocks
      or (new.review_id is distinct from old.review_id and new.review_id is not null))
     and not public.is_admin() then
    raise exception 'comment author and project cannot be changed';
  end if;
  return new;
end;
$$;

create table if not exists public.comment_votes (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  username text,
  score smallint not null check (score in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index if not exists comment_votes_project_idx on public.comment_votes(project_id);

alter table public.comment_votes enable row level security;

drop policy if exists comment_votes_select on public.comment_votes;
create policy comment_votes_select on public.comment_votes
  for select using (public.can_view_project(project_id));

grant select on table public.comment_votes to authenticated;

-- Votes a thread up (1) or down (-1), or takes the caller's vote away (0).
create or replace function public.vote_comment(p_comment uuid, p_score integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_comment public.comments;
  v_name text;
begin
  if v_me is null then
    raise exception 'sign in first';
  end if;
  if p_score is null or p_score not in (-1, 0, 1) then
    raise exception 'invalid vote';
  end if;
  select * into v_comment from public.comments where id = p_comment;
  if v_comment.id is null or not public.can_view_project(v_comment.project_id) then
    raise exception 'comment not found';
  end if;
  if v_comment.parent_id is not null then
    raise exception 'Only a discussion can be voted on, not a reply.';
  end if;
  if v_comment.author = v_me then
    raise exception 'You can''t vote on your own post.';
  end if;

  if p_score = 0 then
    delete from public.comment_votes where comment_id = p_comment and user_id = v_me;
    return;
  end if;

  select username into v_name from public.users where id = v_me;
  insert into public.comment_votes (comment_id, user_id, project_id, username, score)
  values (p_comment, v_me, v_comment.project_id, v_name, p_score)
  on conflict (comment_id, user_id)
    do update set score = excluded.score, username = excluded.username, created_at = now();
end;
$$;

revoke all on function public.vote_comment(uuid, integer) from public, anon;
grant execute on function public.vote_comment(uuid, integer) to authenticated;

-- Resolves or reopens a suggestion or problem. The author and the map's
-- editors resolve; anyone on the map reopens. Leaves a line in the thread.
create or replace function public.set_comment_resolved(p_comment uuid, p_resolved boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_comment public.comments;
  v_name text;
  v_osu bigint;
  v_kind text := case when p_resolved then 'resolved' else 'reopened' end;
begin
  if v_me is null then
    raise exception 'sign in first';
  end if;
  select * into v_comment from public.comments where id = p_comment for update;
  if v_comment.id is null or not public.can_view_project(v_comment.project_id) then
    raise exception 'comment not found';
  end if;
  if v_comment.parent_id is not null or coalesce(v_comment.kind, 'suggestion') not in ('suggestion', 'problem') then
    raise exception 'Only a suggestion or a problem can be resolved.';
  end if;
  if p_resolved and v_comment.author <> v_me and not public.can_edit_project(v_comment.project_id) then
    raise exception 'Only its author or an editor of the map can resolve this.';
  end if;
  if v_comment.resolved = p_resolved then
    return;
  end if;

  update public.comments set resolved = p_resolved where id = p_comment;
  select username, osu_id into v_name, v_osu from public.users where id = v_me;
  insert into public.comments
    (project_id, difficulty_id, author, author_username, author_osu_id, time_ms, body, parent_id, kind)
  values
    (v_comment.project_id, v_comment.difficulty_id, v_me, v_name, v_osu, v_comment.time_ms, v_kind, p_comment, v_kind);
end;
$$;

revoke all on function public.set_comment_resolved(uuid, boolean) from public, anon;
grant execute on function public.set_comment_resolved(uuid, boolean) to authenticated;

-- Posts a review: p_blocks lists its paragraphs ({"type":"paragraph","text"})
-- and embeds ({"type":"embed","index":n}) in order, and p_embeds the
-- discussions the embeds point at ({"kind","body","difficulty_id","time_ms"}).
-- p_body is the review as plain text, for apps that can't read blocks.
-- Returns the review's id.
create or replace function public.post_review(
  p_project uuid,
  p_body text,
  p_blocks jsonb,
  p_embeds jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_name text;
  v_osu bigint;
  v_review uuid := gen_random_uuid();
  v_ids uuid[] := array[]::uuid[];
  v_count integer;
  v_embed jsonb;
  v_block jsonb;
  v_blocks jsonb := '[]'::jsonb;
  v_kind text;
  v_index integer;
  i integer;
begin
  if v_me is null then
    raise exception 'sign in first';
  end if;
  if not public.can_view_project(p_project) then
    raise exception 'project not found';
  end if;
  if coalesce(trim(p_body), '') = '' or char_length(p_body) > 20000 then
    raise exception 'A review needs some text.';
  end if;
  if p_blocks is null or jsonb_typeof(p_blocks) <> 'array' or jsonb_array_length(p_blocks) > 40
     or p_embeds is null or jsonb_typeof(p_embeds) <> 'array' then
    raise exception 'invalid review';
  end if;
  v_count := jsonb_array_length(p_embeds);
  if v_count < 1 or v_count > 10 then
    raise exception 'A review holds between 1 and 10 discussions.';
  end if;

  for i in 0 .. v_count - 1 loop
    v_embed := p_embeds -> i;
    v_kind := v_embed ->> 'kind';
    if v_kind is null or v_kind not in ('praise', 'suggestion', 'problem', 'note') then
      raise exception 'invalid review discussion';
    end if;
    if v_kind = 'note' and not public.can_edit_project(p_project) then
      raise exception 'Only the map''s owner and editors can post notes.';
    end if;
    if coalesce(trim(v_embed ->> 'body'), '') = '' or char_length(v_embed ->> 'body') > 5000 then
      raise exception 'Every discussion in a review needs some text.';
    end if;
    if v_embed ? 'time_ms' and jsonb_typeof(v_embed -> 'time_ms') not in ('number', 'null') then
      raise exception 'invalid review discussion';
    end if;
    v_ids := v_ids || gen_random_uuid();
  end loop;

  for i in 0 .. jsonb_array_length(p_blocks) - 1 loop
    v_block := p_blocks -> i;
    if v_block ->> 'type' = 'paragraph' then
      if char_length(coalesce(v_block ->> 'text', '')) > 5000 then
        raise exception 'invalid review';
      end if;
      v_blocks := v_blocks || jsonb_build_array(jsonb_build_object('type', 'paragraph', 'text', coalesce(v_block ->> 'text', '')));
    elsif v_block ->> 'type' = 'embed' then
      v_index := (v_block ->> 'index')::integer;
      if v_index is null or v_index < 0 or v_index >= v_count then
        raise exception 'invalid review';
      end if;
      v_blocks := v_blocks || jsonb_build_array(jsonb_build_object('type', 'embed', 'id', v_ids[v_index + 1]));
    else
      raise exception 'invalid review';
    end if;
  end loop;

  select username, osu_id into v_name, v_osu from public.users where id = v_me;
  insert into public.comments
    (id, project_id, difficulty_id, author, author_username, author_osu_id, time_ms, body, kind, blocks)
  values
    (v_review, p_project, null, v_me, v_name, v_osu, null, p_body, 'review', v_blocks);

  for i in 0 .. v_count - 1 loop
    v_embed := p_embeds -> i;
    insert into public.comments
      (id, project_id, difficulty_id, author, author_username, author_osu_id, time_ms, body, kind, review_id)
    values (
      v_ids[i + 1],
      p_project,
      nullif(v_embed ->> 'difficulty_id', ''),
      v_me,
      v_name,
      v_osu,
      case when jsonb_typeof(v_embed -> 'time_ms') = 'number' then round((v_embed ->> 'time_ms')::numeric)::integer end,
      v_embed ->> 'body',
      v_embed ->> 'kind',
      v_review
    );
  end loop;

  return v_review;
end;
$$;

revoke all on function public.post_review(uuid, text, jsonb, jsonb) from public, anon;
grant execute on function public.post_review(uuid, text, jsonb, jsonb) to authenticated;

alter table public.comment_votes replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'comment_votes'
  ) then
    alter publication supabase_realtime add table public.comment_votes;
  end if;
end $$;

notify pgrst, 'reload schema';
