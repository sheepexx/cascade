-- Stop sending whole charts over Realtime.
--
-- APPLY ONLY AFTER 0051, ONCE THE WEB APP AND THE DESKTOP APP FROM THE SAME
-- RELEASE HAVE BEEN OUT FOR A FEW DAYS.
--
-- Since 0051, Cascade learns about saves from the small `doc.saved` broadcast
-- and no longer subscribes to Postgres Changes on `projects`. Builds from
-- before it still do, and every save sends each of their open editors the
-- whole saved row, chart included. Taking `projects` out of the publication
-- ends that. Those older builds then pick saves up from their collaborators'
-- `doc.bump` notices and on reconnect, as they already do, so they still
-- converge; they just stop receiving the full row.
--
-- Replica identity goes back to the default (the primary key): with `full`,
-- every save also wrote the whole previous row, chart included, to the WAL.
--
-- `project_assets` stays in the publication: its rows are small and clients
-- still follow them to fetch a collaborator's new song or background.
--
-- Safe to run more than once.

do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'projects'
  ) then
    alter publication supabase_realtime drop table public.projects;
  end if;
end $$;

alter table public.projects replica identity default;
