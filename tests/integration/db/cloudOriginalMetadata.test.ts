import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./database";

/**
 * Migration 0054: the start menu's cloud list carries each map's title and
 * artist in their original script, kept in step with the chart, without
 * touching the revision or announcing a save.
 */

const chart = (meta: Record<string, string>) => ({
  meta: { artist: "Juka_Box", creator: "azikasa", ...meta },
  timingPoints: [],
  difficulties: [],
});

type Listed = { title: string; title_unicode: string | null; artist_unicode: string | null };

describe("cloud original metadata (0054)", () => {
  let t: TestDatabase;

  beforeEach(async () => {
    t = await createTestDatabase();
  });

  afterEach(async () => {
    await t.close();
  });

  const list = (user: string) =>
    t.asUser(user, (tx) =>
      tx.query<Listed>("select title, title_unicode, artist_unicode from public.list_my_projects_with_names()"),
    );

  it("lists both names and follows every save", async () => {
    const owner = await t.createUser("owner");
    const project = await t.createProject(
      owner,
      chart({ title: "INORI NO HOSHI", titleUnicode: "祈りの星", artistUnicode: " " }),
    );
    expect((await list(owner)).rows).toEqual([
      { title: "INORI NO HOSHI", title_unicode: "祈りの星", artist_unicode: null },
    ]);

    await t.asUser(owner, (tx) =>
      tx.query(
        `select * from public.save_project_snapshot(
           p_project => $1, p_data => $2::jsonb,
           p_mutation_id => gen_random_uuid(), p_expected_revision => 0)`,
        [
          project,
          JSON.stringify(
            chart({ title: "Matchi to Donchou", titleUnicode: "燐寸と緞帳", artistUnicode: "Juka_Box feat. 綜花" }),
          ),
        ],
      ),
    );
    expect((await list(owner)).rows).toEqual([
      { title: "Matchi to Donchou", title_unicode: "燐寸と緞帳", artist_unicode: "Juka_Box feat. 綜花" },
    ]);
  });

  it("adds the columns to existing maps without a revision or a save notice", async () => {
    t = await (async () => {
      await t.close();
      return createTestDatabase({ through: "0053_collaborator_profiles.sql" });
    })();
    const owner = await t.createUser("owner");
    const project = await t.createProject(owner, chart({ title: "Song", titleUnicode: "歌" }));
    await t.db.query("delete from realtime.messages");
    const before = await t.db.query<{ revision: number; updated_at: string }>(
      "select revision::int as revision, updated_at::text from public.projects where id = $1",
      [project],
    );

    await t.migrate("0053_collaborator_profiles.sql");

    const after = await t.db.query<{ revision: number; updated_at: string; title_unicode: string }>(
      "select revision::int as revision, updated_at::text, title_unicode from public.projects where id = $1",
      [project],
    );
    expect(after.rows[0]).toEqual({ ...before.rows[0], title_unicode: "歌" });
    const notices = await t.db.query("select 1 from realtime.messages");
    expect(notices.rows).toHaveLength(0);
  });

  it("lists only the caller's own and shared maps, and nothing signed out", async () => {
    const owner = await t.createUser("owner");
    const friend = await t.createUser("friend");
    const shared = await t.createProject(friend, chart({ title: "Shared", titleUnicode: "共有" }));
    await t.createProject(friend, chart({ title: "Private" }));
    await t.share(shared, owner, "viewer");
    expect((await list(owner)).rows).toEqual([
      { title: "Shared", title_unicode: "共有", artist_unicode: null },
    ]);
    const signedOut = await t.db
      .transaction(async (tx) => {
        await tx.exec("set local role anon");
        await tx.query("select * from public.list_my_projects_with_names()");
      })
      .then(() => null, (e: { code?: string }) => e.code);
    expect(signedOut).toBe("42501");
  });
});
