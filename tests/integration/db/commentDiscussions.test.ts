import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Transaction } from "@electric-sql/pglite";
import { createTestDatabase, dbError, type TestDatabase } from "./database";

/** Comment kinds, votes, resolving and reviews (migration 0050) under the real row-level security. */

async function failure(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    return dbError(error);
  }
  return null;
}

type Row = {
  id: string;
  kind: string | null;
  time_ms: number | null;
  difficulty_id: string | null;
  parent_id: string | null;
  review_id: string | null;
  resolved: boolean;
  body: string;
};

const post = (
  tx: Transaction,
  project: string,
  author: string,
  fields: { kind?: string | null; time_ms?: number | null; difficulty_id?: string | null; parent_id?: string | null; body?: string },
) =>
  tx.query<{ id: string }>(
    `insert into public.comments (project_id, author, author_username, time_ms, body, kind, difficulty_id, parent_id)
     values ($1, $2, 'someone', $3, $4, $5, $6, $7) returning id`,
    [
      project,
      author,
      fields.time_ms === undefined ? 1000 : fields.time_ms,
      fields.body ?? "text",
      fields.kind ?? null,
      fields.difficulty_id === undefined ? "hard" : fields.difficulty_id,
      fields.parent_id ?? null,
    ],
  );

describe("comment discussions", () => {
  let t: TestDatabase;
  let owner: string;
  let editor: string;
  let viewer: string;
  let stranger: string;
  let project: string;

  beforeEach(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("owner");
    editor = await t.createUser("editor");
    viewer = await t.createUser("viewer");
    stranger = await t.createUser("stranger");
    project = await t.createProject(owner, { meta: { title: "Map" } });
    await t.share(project, editor, "editor");
    await t.share(project, viewer, "viewer");
  });
  afterEach(() => t.close());

  const rows = () =>
    t.db.query<Row>(
      "select id, kind, time_ms, difficulty_id, parent_id, review_id, resolved, body from public.comments where project_id = $1 order by created_at, id",
      [project],
    );
  const threadOf = async (author: string, fields: Parameters<typeof post>[3]) =>
    (await t.asUser(author, (tx) => post(tx, project, author, fields))).rows[0].id;

  it("reads a post without a kind as a suggestion, as apps from before it do", async () => {
    const id = await threadOf(viewer, {});
    const reply = await threadOf(owner, { parent_id: id, kind: "problem" });
    const all = (await rows()).rows;
    expect(all.find((r) => r.id === id)?.kind).toBe("suggestion");
    expect(all.find((r) => r.id === reply)?.kind).toBeNull();
  });

  it("takes general posts without a timestamp", async () => {
    const id = await threadOf(viewer, { kind: "praise", time_ms: null, difficulty_id: null });
    expect((await rows()).rows.find((r) => r.id === id)).toMatchObject({ kind: "praise", time_ms: null, difficulty_id: null });
  });

  it("keeps notes for the owner and editors", async () => {
    expect(await failure(() => threadOf(viewer, { kind: "note" }))).not.toBeNull();
    expect(await failure(() => threadOf(editor, { kind: "note" }))).toBeNull();
  });

  it("refuses reviews, review links and resolve lines posted directly", async () => {
    expect(await failure(() => threadOf(viewer, { kind: "review" }))).not.toBeNull();
    const id = await threadOf(viewer, {});
    expect(await failure(() => threadOf(viewer, { parent_id: id, kind: "resolved" }))).not.toBeNull();
    // Any other kind on a reply is dropped.
    await threadOf(viewer, { parent_id: id, kind: "problem" });
    expect((await rows()).rows.filter((r) => r.parent_id === id).map((r) => r.kind)).toEqual([null]);
  });

  it("doesn't let an author change what kind of post it is", async () => {
    const id = await threadOf(viewer, { kind: "praise" });
    const error = await failure(() =>
      t.asUser(viewer, (tx) => tx.query("update public.comments set kind = 'problem' where id = $1", [id])),
    );
    expect(error?.message).toMatch(/cannot be changed/);
  });

  describe("votes", () => {
    const vote = (user: string, id: string, score: number) =>
      t.asUser(user, (tx) => tx.query("select public.vote_comment($1, $2)", [id, score]));
    const votes = (user: string) =>
      t.asUser(user, (tx) =>
        tx.query<{ username: string; score: number }>(
          "select username, score from public.comment_votes order by username",
        ),
      );

    it("counts one vote each, changeable and removable", async () => {
      const id = await threadOf(viewer, { kind: "problem" });
      await vote(owner, id, 1);
      await vote(editor, id, -1);
      await vote(editor, id, 1);
      expect((await votes(viewer)).rows).toEqual([
        { username: "editor", score: 1 },
        { username: "owner", score: 1 },
      ]);
      await vote(owner, id, 0);
      expect((await votes(viewer)).rows).toEqual([{ username: "editor", score: 1 }]);
    });

    it("refuses votes on your own post, on replies and from outside the map", async () => {
      const id = await threadOf(viewer, {});
      const reply = await threadOf(owner, { parent_id: id });
      expect((await failure(() => vote(viewer, id, 1)))?.message).toMatch(/own post/);
      expect((await failure(() => vote(editor, reply, 1)))?.message).toMatch(/reply/);
      expect((await failure(() => vote(stranger, id, 1)))?.message).toMatch(/not found/);
      expect((await votes(stranger)).rows).toEqual([]);
    });

    it("can't be written directly", async () => {
      const id = await threadOf(viewer, {});
      const error = await failure(() =>
        t.asUser(owner, (tx) =>
          tx.query(
            "insert into public.comment_votes (comment_id, user_id, project_id, username, score) values ($1, $2, $3, 'owner', 1)",
            [id, owner, project],
          ),
        ),
      );
      expect(error).not.toBeNull();
    });
  });

  describe("resolving", () => {
    const resolve = (user: string, id: string, value: boolean) =>
      t.asUser(user, (tx) => tx.query("select public.set_comment_resolved($1, $2)", [id, value]));

    it("lets the author and editors resolve, anyone on the map reopen, and leaves a line each time", async () => {
      const id = await threadOf(editor, { kind: "problem" });
      expect((await failure(() => resolve(viewer, id, true)))?.message).toMatch(/author or an editor/);
      await resolve(owner, id, true);
      await resolve(viewer, id, false);
      await resolve(editor, id, true);
      const all = (await rows()).rows;
      expect(all.find((r) => r.id === id)?.resolved).toBe(true);
      expect(all.filter((r) => r.parent_id === id).map((r) => r.kind)).toEqual(["resolved", "reopened", "resolved"]);
    });

    it("lets a viewer resolve their own post", async () => {
      const id = await threadOf(viewer, { kind: "suggestion" });
      await resolve(viewer, id, true);
      expect((await rows()).rows.find((r) => r.id === id)?.resolved).toBe(true);
    });

    it("only resolves suggestions and problems", async () => {
      const id = await threadOf(owner, { kind: "praise" });
      expect((await failure(() => resolve(owner, id, true)))?.message).toMatch(/suggestion or a problem/);
    });
  });

  describe("reviews", () => {
    const review = (user: string, embeds: unknown[], blocks?: unknown[]) =>
      t.asUser(user, (tx) =>
        tx.query<{ id: string }>("select public.post_review($1, $2, $3::jsonb, $4::jsonb) as id", [
          project,
          "Nice map.\n[Problem] 00:01:000 - too dense",
          JSON.stringify(blocks ?? [{ type: "paragraph", text: "Nice map." }, ...embeds.map((_, index) => ({ type: "embed", index }))]),
          JSON.stringify(embeds),
        ]),
      );

    it("posts the review and its discussions together, each pointing back at it", async () => {
      const id = (
        await review(viewer, [
          { kind: "problem", body: "00:01:000 - too dense", difficulty_id: "hard", time_ms: 1000 },
          { kind: "praise", body: "Great intro", difficulty_id: null, time_ms: null },
        ])
      ).rows[0].id;
      const all = (await rows()).rows;
      expect(all.find((r) => r.id === id)).toMatchObject({ kind: "review", time_ms: null, difficulty_id: null });
      const embeds = all.filter((r) => r.review_id === id);
      expect(embeds.map((r) => [r.kind, r.time_ms, r.difficulty_id])).toEqual(
        expect.arrayContaining([
          ["problem", 1000, "hard"],
          ["praise", null, null],
        ]),
      );
      const { rows: blocks } = await t.db.query<{ blocks: { type: string; id?: string }[] }>(
        "select blocks from public.comments where id = $1",
        [id],
      );
      expect(blocks[0].blocks.filter((b) => b.type === "embed").map((b) => b.id).sort()).toEqual(
        embeds.map((r) => r.id).sort(),
      );
    });

    it("needs between one and ten discussions", async () => {
      expect((await failure(() => review(viewer, [])))?.message).toMatch(/between 1 and 10/);
      const eleven = Array.from({ length: 11 }, () => ({ kind: "praise", body: "x", difficulty_id: null, time_ms: null }));
      expect((await failure(() => review(viewer, eleven)))?.message).toMatch(/between 1 and 10/);
    });

    it("keeps notes in a review for the owner and editors", async () => {
      const note = [{ kind: "note", body: "x", difficulty_id: null, time_ms: null }];
      expect((await failure(() => review(viewer, note)))?.message).toMatch(/owner and editors/);
      expect(await failure(() => review(editor, note))).toBeNull();
    });

    it("refuses someone outside the map", async () => {
      const one = [{ kind: "praise", body: "x", difficulty_id: null, time_ms: null }];
      expect((await failure(() => review(stranger, one)))?.message).toMatch(/not found/);
    });

    it("leaves its discussions in place when the review is deleted", async () => {
      const id = (await review(viewer, [{ kind: "suggestion", body: "x", difficulty_id: "hard", time_ms: null }])).rows[0].id;
      await t.asUser(viewer, (tx) => tx.query("delete from public.comments where id = $1", [id]));
      const all = (await rows()).rows;
      expect(all.map((r) => [r.kind, r.review_id])).toEqual([["suggestion", null]]);
    });
  });

  it("migrates over comments made before it", async () => {
    const old = await createTestDatabase({ through: "0049_contribution_posts_and_public_points.sql" });
    try {
      const a = await old.createUser("a");
      const p = await old.createProject(a, { meta: { title: "Old" } });
      await old.asUser(a, (tx) =>
        tx.query(
          "insert into public.comments (project_id, author, author_username, time_ms, body, difficulty_id) values ($1, $2, 'a', 500, 'old', 'hard')",
          [p, a],
        ),
      );
      await old.migrate("0049_contribution_posts_and_public_points.sql");
      const { rows: after } = await old.db.query<{ kind: string; time_ms: number }>("select kind, time_ms from public.comments");
      expect(after).toEqual([{ kind: "suggestion", time_ms: 500 }]);
    } finally {
      await old.close();
    }
  });
});
