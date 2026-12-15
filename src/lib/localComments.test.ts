import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { buildThreads, openIssueCount } from "./discussions";
import {
  deleteLocalComments,
  LOCAL_COMMENT_AUTHOR_ID,
  localCommentStore,
  resetLocalCommentsForTests,
} from "./localComments";

const me = { username: "azikasa", osu_id: 1 };
let projectId = "";
let n = 0;

beforeEach(() => {
  resetLocalCommentsForTests();
  projectId = `local-${++n}`;
});

describe("local comments", () => {
  it("keeps a local map's threads and replies on the device, in order", async () => {
    const store = localCommentStore(projectId, me);
    const first = await store.addComment({ timeMs: 1234.4, body: " Too dense here ", difficultyId: "hard", kind: "problem" });
    const second = await store.addComment({ timeMs: null, body: "Nice intro", difficultyId: null, kind: "praise" });
    await store.addComment({ timeMs: 1234, body: "Fixed", difficultyId: "hard", parentId: first });

    const again = await localCommentStore(projectId, me).listComments();
    expect(again.map((c) => c.body)).toEqual(["Too dense here", "Nice intro", "Fixed"]);
    expect(again[0]).toMatchObject({
      id: first,
      project_id: projectId,
      author: LOCAL_COMMENT_AUTHOR_ID,
      author_username: "azikasa",
      time_ms: 1234,
      difficulty_id: "hard",
      kind: "problem",
      resolved: false,
    });
    expect(again[1]).toMatchObject({ id: second, time_ms: null, kind: "praise" });
    expect(again[2]).toMatchObject({ parent_id: first, kind: null });
    const created = again.map((c) => c.created_at);
    expect([...created].sort()).toEqual(created);
    expect(new Set(created).size).toBe(created.length);
    expect(await store.listCommentVotes()).toEqual([]);
  });

  it("resolves and reopens a problem with a line saying so, as the cloud does", async () => {
    const store = localCommentStore(projectId, me);
    const id = await store.addComment({ timeMs: 500, body: "Overlap", difficultyId: "hard", kind: "problem" });
    await store.resolveComment(id, true);
    await store.resolveComment(id, true);
    let threads = buildThreads(await store.listComments());
    expect(threads[0].root.resolved).toBe(true);
    expect(threads[0].replies.map((r) => r.kind)).toEqual(["resolved"]);
    expect(openIssueCount(threads)).toBe(0);

    await store.resolveComment(id, false);
    threads = buildThreads(await store.listComments());
    expect(threads[0].replies.map((r) => r.kind)).toEqual(["resolved", "reopened"]);
    expect(openIssueCount(threads)).toBe(1);

    const praise = await store.addComment({ timeMs: null, body: "Good", difficultyId: null, kind: "praise" });
    await expect(store.resolveComment(praise, true)).rejects.toThrow();
  });

  it("posts a review with each issue it raises linked back to it", async () => {
    const store = localCommentStore(projectId, me);
    const reviewId = await store.postReview({
      body: "Overall pass",
      blocks: [
        { type: "paragraph", text: "Intro" },
        { type: "embed", index: 1 },
        { type: "embed", index: 0 },
      ],
      embeds: [
        { kind: "suggestion", body: "Lower SV", difficulty_id: "hard", time_ms: 1000 },
        { kind: "note", body: "Ask about the drop", difficulty_id: null, time_ms: null },
      ],
    });
    const comments = await store.listComments();
    const review = comments.find((c) => c.id === reviewId);
    const issues = comments.filter((c) => c.review_id === reviewId);
    expect(review?.kind).toBe("review");
    expect(issues.map((c) => c.kind)).toEqual(["suggestion", "note"]);
    expect(review?.blocks).toEqual([
      { type: "paragraph", text: "Intro" },
      { type: "embed", id: issues[1].id },
      { type: "embed", id: issues[0].id },
    ]);
  });

  it("edits, and deletes a thread with its replies, leaving a review's issues standing", async () => {
    const store = localCommentStore(projectId, me);
    const id = await store.addComment({ timeMs: 100, body: "Old", difficultyId: "hard", kind: "suggestion" });
    await store.addComment({ timeMs: 100, body: "Reply", difficultyId: "hard", parentId: id });
    await store.updateComment(id, "New", 250);
    expect((await store.listComments())[0]).toMatchObject({ body: "New", time_ms: 250 });
    await expect(store.updateComment(id, "   ")).rejects.toThrow();

    const reviewId = await store.postReview({
      body: "Review",
      blocks: [{ type: "embed", index: 0 }],
      embeds: [{ kind: "problem", body: "Issue", difficulty_id: "hard", time_ms: 5 }],
    });
    await store.deleteComment(id);
    await store.deleteComment(reviewId);
    const left = await store.listComments();
    expect(left.map((c) => c.body)).toEqual(["Issue"]);
    expect(left[0].review_id).toBeNull();
  });

  it("keeps each map's comments apart and drops them with the map", async () => {
    const a = localCommentStore(projectId, me);
    const b = localCommentStore(`${projectId}-other`, me);
    await Promise.all([
      a.addComment({ timeMs: 1, body: "A1", difficultyId: null, kind: "note" }),
      a.addComment({ timeMs: 2, body: "A2", difficultyId: null, kind: "note" }),
      b.addComment({ timeMs: 3, body: "B1", difficultyId: null, kind: "note" }),
    ]);
    expect((await a.listComments()).map((c) => c.body)).toEqual(["A1", "A2"]);
    await deleteLocalComments(projectId);
    expect(await a.listComments()).toEqual([]);
    expect((await b.listComments()).map((c) => c.body)).toEqual(["B1"]);
  });
});
