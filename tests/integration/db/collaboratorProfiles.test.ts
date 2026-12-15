import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, dbError, type TestDatabase } from "./database";

/**
 * Migration 0053: the Share dialog's collaborator list with each person's
 * name and avatar, which `users` row-level security hides from a plain read.
 */

const chart = { meta: { title: "Song" }, timingPoints: [], difficulties: [] };

type Row = { user_id: string; role: string; username: string; avatar_url: string | null };

describe("collaborator profiles (0053)", () => {
  let t: TestDatabase;

  beforeEach(async () => {
    t = await createTestDatabase();
  });

  afterEach(async () => {
    await t.close();
  });

  it("shows everyone who can open the map each collaborator's name and avatar", async () => {
    const owner = await t.createUser("owner");
    const editor = await t.createUser("Aflocat");
    const viewer = await t.createUser("waerthir");
    await t.db.query("update public.users set avatar_url = $2 where id = $1", [
      editor,
      "https://a.ppy.sh/1",
    ]);
    const project = await t.createProject(owner, chart);
    await t.share(project, editor, "editor");
    await t.share(project, viewer, "viewer");

    for (const caller of [owner, editor, viewer]) {
      const { rows } = await t.asUser(caller, (tx) =>
        tx.query<Row>(
          "select user_id::text, role, username, avatar_url from public.list_project_collaborators($1)",
          [project],
        ),
      );
      expect(rows).toEqual([
        { user_id: editor, role: "editor", username: "Aflocat", avatar_url: "https://a.ppy.sh/1" },
        { user_id: viewer, role: "viewer", username: "waerthir", avatar_url: null },
      ]);
    }

    // The plain read the dialog used before still hides the names.
    const plain = await t.asUser(owner, (tx) =>
      tx.query("select username from public.users where id = $1", [editor]),
    );
    expect(plain.rows).toHaveLength(0);
  });

  it("lists nobody for someone who can't open the map", async () => {
    const owner = await t.createUser("owner");
    const editor = await t.createUser("editor");
    const stranger = await t.createUser("stranger");
    const project = await t.createProject(owner, chart);
    await t.share(project, editor, "editor");

    const { rows } = await t.asUser(stranger, (tx) =>
      tx.query("select * from public.list_project_collaborators($1)", [project]),
    );
    expect(rows).toHaveLength(0);
  });

  it("isn't callable signed out", async () => {
    const owner = await t.createUser("owner");
    const project = await t.createProject(owner, chart);
    const error = await t.db
      .transaction(async (tx) => {
        await tx.exec("set local role anon");
        await tx.query("select * from public.list_project_collaborators($1)", [project]);
      })
      .then(() => null, dbError);
    expect(error?.code).toBe("42501");
  });
});
