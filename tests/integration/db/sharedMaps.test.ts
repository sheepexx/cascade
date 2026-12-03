import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Transaction } from "@electric-sql/pglite";
import { createTestDatabase, type TestDatabase } from "./database";

/**
 * Public map links (/m/<slug>) under the real row-level security: the owner
 * publishes a new version of the map to the same link (bug #12).
 */

const publish = (tx: Transaction, owner: string, projectId: string, slug: string) =>
  tx.query(
    `insert into public.shared_maps (slug, project_id, owner, title, data, audio_path, audio_paths)
     values ($1, $2, $3, 'First', '{"difficulties":[]}', $4, $5)`,
    [slug, projectId, owner, `${owner}/${slug}/audio-0.mp3`, JSON.stringify({ "song.mp3": `${owner}/${slug}/audio-0.mp3` })],
  );

const update = (tx: Transaction, slug: string, projectId: string, folder: string) =>
  tx.query<{ slug: string }>(
    `update public.shared_maps
        set title = 'Second', project_id = $2, audio_path = $3, updated_at = now()
      where slug = $1
      returning slug`,
    [slug, projectId, `${folder}/audio-0.mp3`],
  );

describe("shared map links", () => {
  let t: TestDatabase;
  let alice: string;
  let bob: string;
  let project: string;

  beforeEach(async () => {
    t = await createTestDatabase();
    alice = await t.createUser("alice");
    bob = await t.createUser("bob");
    project = await t.createProject(alice, { difficulties: [] });
    await t.asUser(alice, (tx) => publish(tx, alice, project, "abcd2345"));
  });
  afterEach(() => t.close());

  const row = async () =>
    (
      await t.db.query<{ title: string; audio_path: string; views: number }>(
        "select title, audio_path, views from public.shared_maps where slug = 'abcd2345'",
      )
    ).rows[0];

  it("lets the owner point the same link at a new version", async () => {
    const result = await t.asUser(alice, (tx) => update(tx, "abcd2345", project, `${alice}/abcd2345/rnew12345`));
    expect(result.rows).toEqual([{ slug: "abcd2345" }]);
    expect(await row()).toEqual({ title: "Second", audio_path: `${alice}/abcd2345/rnew12345/audio-0.mp3`, views: 0 });
  });

  it("leaves someone else's link alone", async () => {
    const result = await t.asUser(bob, (tx) => update(tx, "abcd2345", project, `${bob}/abcd2345/rnew12345`));
    expect(result.rows).toEqual([]);
    expect((await row()).title).toBe("First");
  });

  it("only moves a link to a project its owner still owns", async () => {
    const bobs = await t.createProject(bob, { difficulties: [] });
    await expect(
      t.asUser(alice, (tx) => update(tx, "abcd2345", bobs, `${alice}/abcd2345/rnew12345`)),
    ).rejects.toThrow();
    expect((await row()).title).toBe("First");
  });
});
