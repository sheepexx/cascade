import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./database";

/**
 * Migrations 0051 and 0052 against the real schema: saves announced with a
 * few bytes, the start menu's list from the summary column, several
 * projects' access in one query, and projects out of the publication.
 */

const chart = (title: string, difficulties: unknown[] = [], tags = "") => ({
  meta: { title, artist: "Artist", creator: "Mapper", tags },
  timingPoints: [],
  difficulties,
});

describe("resource usage (0051, 0052)", () => {
  let t: TestDatabase;

  beforeEach(async () => {
    t = await createTestDatabase();
  });

  afterEach(async () => {
    await t.close();
  });

  it("announces a save on the map's private channel with its revision only", async () => {
    const owner = await t.createUser("owner");
    const project = await t.createProject(owner, chart("Song"));
    await t.db.query("delete from realtime.messages");
    const saved = await t.asUser(owner, (tx) =>
      tx.query<{ revision: number; last_mutation_id: string }>(
        `select revision::int as revision, last_mutation_id::text as last_mutation_id
           from public.save_project_snapshot(
             p_project => $1, p_data => $2::jsonb,
             p_mutation_id => gen_random_uuid(), p_expected_revision => 0)`,
        [project, JSON.stringify(chart("Song", [{ name: "Hard", keyCount: 4, notes: [] }]))],
      ),
    );
    const { rows } = await t.db.query<{
      topic: string;
      event: string;
      private: boolean;
      payload: { revision: number; mutationId: string; updatedBy: string };
    }>("select topic, event, private, payload from realtime.messages");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ topic: `project:${project}`, event: "doc.saved", private: true });
    expect(rows[0].payload).toEqual({
      revision: saved.rows[0].revision,
      mutationId: saved.rows[0].last_mutation_id,
      updatedBy: owner,
    });
  });

  it("still saves when the announcement can't be sent", async () => {
    const owner = await t.createUser("owner");
    const project = await t.createProject(owner, chart("Song"));
    await t.db.exec("drop function realtime.send(jsonb, text, text, boolean)");
    const saved = await t.asUser(owner, (tx) =>
      tx.query<{ revision: number }>(
        `select revision::int as revision from public.save_project_snapshot(
           p_project => $1, p_data => $2::jsonb,
           p_mutation_id => gen_random_uuid(), p_expected_revision => 0)`,
        [project, JSON.stringify(chart("Renamed"))],
      ),
    );
    expect(saved.rows[0].revision).toBe(1);
  });

  it("lists the caller's own and shared maps from the summary, not everyone's", async () => {
    const owner = await t.createUser("owner");
    const friend = await t.createUser("friend");
    const admin = await t.createUser("admin");
    await t.db.query("update public.users set is_admin = true where id = $1", [admin]);
    const mine = await t.createProject(
      owner,
      chart("Mine", [{ name: "Hard", keyCount: 4 }, { name: "Odd", keyCount: "x" }, "junk"], "tag one"),
    );
    const theirs = await t.createProject(friend, chart("Theirs", [{ name: "Easy", keyCount: 7 }]));
    await t.createProject(friend, chart("Private"));
    await t.share(theirs, owner, "editor");

    const listed = await t.asUser(owner, (tx) =>
      tx.query<{ id: string; tags: string | null; difficulties: { name: string; keyCount: number }[] }>(
        "select id, tags, difficulties from public.list_my_projects()",
      ),
    );
    const byId = new Map(listed.rows.map((row) => [row.id, row]));
    expect([...byId.keys()].sort()).toEqual([mine, theirs].sort());
    expect(byId.get(mine)).toMatchObject({
      tags: "tag one",
      difficulties: [
        { name: "Hard", keyCount: 4 },
        { name: "Odd", keyCount: 0 },
      ],
    });
    expect(byId.get(theirs)?.difficulties).toEqual([{ name: "Easy", keyCount: 7 }]);

    const adminList = await t.asUser(admin, (tx) =>
      tx.query("select id from public.list_my_projects()"),
    );
    expect(adminList.rows).toHaveLength(0);
  });

  it("keeps the summary in step with every save", async () => {
    const owner = await t.createUser("owner");
    const project = await t.createProject(owner, chart("Song"));
    await t.asUser(owner, (tx) =>
      tx.query(
        `select * from public.save_project_snapshot(
           p_project => $1, p_data => $2::jsonb,
           p_mutation_id => gen_random_uuid(), p_expected_revision => 0)`,
        [project, JSON.stringify(chart("Song", [{ name: "Insane", keyCount: 7 }], "new"))],
      ),
    );
    const { rows } = await t.asUser(owner, (tx) =>
      tx.query<{ tags: string; difficulties: unknown }>(
        "select tags, difficulties from public.list_my_projects()",
      ),
    );
    expect(rows[0]).toEqual({ tags: "new", difficulties: [{ name: "Insane", keyCount: 7 }] });
  });

  it("tells the Worker which of several projects the caller can open", async () => {
    const owner = await t.createUser("owner");
    const viewer = await t.createUser("viewer");
    const stranger = await t.createUser("stranger");
    const a = await t.createProject(owner, chart("A"));
    const b = await t.createProject(owner, chart("B"));
    await t.share(a, viewer, "viewer");
    const ids = `{${a},${b}}`;
    const asViewer = await t.asUser(viewer, (tx) =>
      tx.query<{ id: string }>("select public.viewable_projects($1::uuid[]) as id", [ids]),
    );
    expect(asViewer.rows.map((row) => row.id)).toEqual([a]);
    const asStranger = await t.asUser(stranger, (tx) =>
      tx.query("select public.viewable_projects($1::uuid[])", [ids]),
    );
    expect(asStranger.rows).toHaveLength(0);
  });

  it("lets the owner name a published chart file", async () => {
    const owner = await t.createUser("owner");
    const project = await t.createProject(owner, chart("Song"));
    await t.asUser(owner, (tx) =>
      tx.query(
        `insert into public.shared_maps (slug, project_id, owner, title, data, data_path)
         values ('abcd2345', $1, $2, 'Song', '{}'::jsonb, $3)`,
        [project, owner, `${owner}/abcd2345/chart.json.gz`],
      ),
    );
    const { rows } = await t.db.query<{ data_path: string }>(
      "select data_path from public.shared_maps where slug = 'abcd2345'",
    );
    expect(rows[0].data_path).toBe(`${owner}/abcd2345/chart.json.gz`);
  });

  it("takes projects out of Realtime but keeps their files' changes in it", async () => {
    const { rows } = await t.db.query<{ tablename: string }>(
      "select tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'",
    );
    const published = rows.map((row) => row.tablename);
    expect(published).not.toContain("projects");
    expect(published).toContain("project_assets");
    const identity = await t.db.query<{ relreplident: string }>(
      "select relreplident from pg_class where oid = 'public.projects'::regclass",
    );
    expect(identity.rows[0].relreplident).toBe("d");
  });
});
