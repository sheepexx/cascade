import { describe, expect, it } from "vitest";
import {
  applyCommentChange,
  applyVoteChange,
  buildReview,
  buildThreads,
  channelOf,
  filterCounts,
  openIssueCount,
  splitTimestamps,
  summarizeVotes,
  systemKind,
  threadKind,
  threadStamp,
  threadsIn,
  type Comment,
  type ReviewDraftBlock,
} from "./discussions";

let seq = 0;
function post(fields: Partial<Comment>): Comment {
  seq += 1;
  return {
    id: `c${seq}`,
    project_id: "p",
    difficulty_id: "hard",
    author: "a",
    author_username: "a",
    author_osu_id: null,
    time_ms: 1000,
    body: "text",
    parent_id: null,
    resolved: false,
    created_at: `2026-01-01T00:00:${String(seq).padStart(2, "0")}Z`,
    kind: "suggestion",
    ...fields,
  };
}

describe("kinds and channels", () => {
  it("reads a post from before kinds as a suggestion", () => {
    expect(threadKind({ kind: undefined })).toBe("suggestion");
    expect(threadKind({ kind: null })).toBe("suggestion");
    expect(threadKind({ kind: "praise" })).toBe("praise");
  });

  it("only reads resolve lines as system lines on replies", () => {
    expect(systemKind({ kind: "resolved", parent_id: "x" })).toBe("resolved");
    expect(systemKind({ kind: "resolved", parent_id: null })).toBeNull();
    expect(systemKind({ kind: null, parent_id: "x" })).toBeNull();
  });

  it("puts each thread in the channel osu-web would", () => {
    expect(channelOf({ kind: "problem", difficulty_id: "hard", time_ms: 10 })).toBe("timeline");
    expect(channelOf({ kind: "problem", difficulty_id: "hard", time_ms: null })).toBe("general");
    expect(channelOf({ kind: "praise", difficulty_id: null, time_ms: null })).toBe("all");
    expect(channelOf({ kind: "review", difficulty_id: null, time_ms: null })).toBe("reviews");
  });
});

describe("threads", () => {
  const timelineLate = post({ time_ms: 5000 });
  const timelineEarly = post({ time_ms: 2000, kind: "problem", resolved: true });
  const otherDiff = post({ time_ms: 1000, difficulty_id: "easy" });
  const general = post({ time_ms: null, kind: "praise" });
  const mapset = post({ time_ms: null, difficulty_id: null, kind: "note", author: "me" });
  const reply = post({ parent_id: timelineLate.id, body: "agreed" });
  const resolvedLine = post({ parent_id: timelineEarly.id, kind: "resolved", body: "resolved" });
  const threads = buildThreads([timelineLate, timelineEarly, otherDiff, general, mapset, reply, resolvedLine]);

  it("gathers replies under their thread, oldest first", () => {
    const th = threads.find((x) => x.root.id === timelineLate.id)!;
    expect(th.replies.map((r) => r.id)).toEqual([reply.id]);
    expect(th.lastAt).toBe(reply.created_at);
  });

  it("orders the timeline by time and keeps it to the difficulty", () => {
    expect(threadsIn(threads, "timeline", "hard").map((th) => th.root.id)).toEqual([timelineEarly.id, timelineLate.id]);
    expect(threadsIn(threads, "timeline", "easy").map((th) => th.root.id)).toEqual([otherDiff.id]);
  });

  it("shows mapset posts on every difficulty", () => {
    expect(threadsIn(threads, "all", "easy").map((th) => th.root.id)).toEqual([mapset.id]);
    expect(threadsIn(threads, "general", "easy")).toEqual([]);
    expect(threadsIn(threads, "general", "hard").map((th) => th.root.id)).toEqual([general.id]);
  });

  it("counts by filter", () => {
    const counts = filterCounts(threads, "me");
    expect(counts).toMatchObject({ total: 5, pending: 2, resolved: 1, praises: 1, notes: 1, mine: 1 });
    expect(openIssueCount(threads)).toBe(2);
  });
});

describe("votes", () => {
  it("sums each thread's votes and marks the caller's", () => {
    const summary = summarizeVotes(
      [
        { comment_id: "x", user_id: "u1", username: "one", score: 1, created_at: "2026-01-01T00:00:01Z" },
        { comment_id: "x", user_id: "u2", username: "two", score: 1, created_at: "2026-01-01T00:00:02Z" },
        { comment_id: "x", user_id: "me", username: "me", score: -1, created_at: "2026-01-01T00:00:03Z" },
      ],
      "me",
    );
    expect(summary.get("x")).toEqual({ up: 2, down: 1, mine: -1, upBy: ["two", "one"], downBy: ["me"] });
  });
});

describe("timestamps in text", () => {
  it("links every osu! timestamp in a post", () => {
    const parts = splitTimestamps("see 00:12:345 (12345|1,12345|2) - and 01:02:003 too");
    expect(parts.map((p) => [p.text, !!p.stamp])).toEqual([
      ["see ", false],
      ["00:12:345 (12345|1,12345|2)", true],
      [" - and ", false],
      ["01:02:003", true],
      [" too", false],
    ]);
    expect(parts[1].stamp).toEqual({
      time: 12345,
      notes: [
        { time: 12345, column: 1 },
        { time: 12345, column: 2 },
      ],
    });
  });

  it("leaves text without one alone", () => {
    expect(splitTimestamps("just words 12:5")).toEqual([{ text: "just words 12:5" }]);
  });

  it("selects the notes a thread's text names when it starts at the thread's time", () => {
    expect(threadStamp({ time_ms: 12345, body: "00:12:345 (12345|1) - dense" })?.notes).toHaveLength(1);
    expect(threadStamp({ time_ms: 9000, body: "00:12:345 (12345|1) - moved" })).toEqual({ time: 9000, notes: [] });
    expect(threadStamp({ time_ms: null, body: "00:12:345 - general" })).toBeNull();
  });
});

describe("buildReview", () => {
  const label = (kind: string) => kind.toUpperCase();
  const issue = (text: string, allDifficulties = false, kind: "praise" | "problem" = "problem"): ReviewDraftBlock => ({
    key: text,
    type: "issue",
    kind,
    text,
    allDifficulties,
  });

  it("places timestamped issues on the timeline and the rest in general", () => {
    const review = buildReview(
      [
        { key: "p", type: "paragraph", text: "Nice map." },
        issue("00:01:000 - too dense"),
        issue("no timestamp", false, "praise"),
        issue("00:02:000 - every diff", true),
        { key: "e", type: "paragraph", text: "   " },
      ],
      "hard",
      label,
    );
    expect(review?.blocks).toEqual([
      { type: "paragraph", text: "Nice map." },
      { type: "embed", index: 0 },
      { type: "embed", index: 1 },
      { type: "embed", index: 2 },
    ]);
    expect(review?.embeds).toEqual([
      { kind: "problem", body: "00:01:000 - too dense", difficulty_id: "hard", time_ms: 1000 },
      { kind: "praise", body: "no timestamp", difficulty_id: "hard", time_ms: null },
      { kind: "problem", body: "00:02:000 - every diff", difficulty_id: null, time_ms: null },
    ]);
    expect(review?.body).toBe("Nice map.\n\n[PROBLEM] 00:01:000 - too dense\n\n[PRAISE] no timestamp\n\n[PROBLEM] 00:02:000 - every diff");
  });

  it("needs between one and ten discussions", () => {
    expect(buildReview([{ key: "p", type: "paragraph", text: "only text" }], "hard", label)).toBeNull();
    expect(buildReview([issue("   ")], "hard", label)).toBeNull();
    const eleven = Array.from({ length: 11 }, (_, i) => issue(`issue ${i}`));
    expect(buildReview(eleven, "hard", label)).toBeNull();
    expect(buildReview(eleven.slice(0, 10), "hard", label)?.embeds).toHaveLength(10);
  });
});

describe("applyCommentChange / applyVoteChange", () => {
  const post = (id: string, created_at: string, body = id): Comment => ({
    id,
    project_id: "p",
    difficulty_id: null,
    author: "u1",
    author_username: "one",
    author_osu_id: null,
    time_ms: null,
    body,
    parent_id: null,
    resolved: false,
    created_at,
    kind: "suggestion",
  });

  it("adds, edits and removes posts in place, oldest first", () => {
    const a = post("a", "2026-12-01T10:00:00+00:00");
    const c = post("c", "2026-12-03T10:00:00+00:00");
    let list = [a, c];
    list = applyCommentChange(list, { table: "comments", type: "upsert", row: post("b", "2026-12-02T10:00:00+00:00") });
    expect(list.map((x) => x.id)).toEqual(["a", "b", "c"]);
    list = applyCommentChange(list, { table: "comments", type: "upsert", row: { ...a, body: "edited", resolved: true } });
    expect(list[0]).toMatchObject({ id: "a", body: "edited", resolved: true });
    list = applyCommentChange(list, { table: "comments", type: "delete", id: "b" });
    expect(list.map((x) => x.id)).toEqual(["a", "c"]);
    // A vote change leaves the posts alone.
    expect(applyCommentChange(list, { table: "comment_votes", type: "delete", commentId: "a", userId: "u" })).toBe(list);
  });

  it("adds, changes and removes one person's vote on a post", () => {
    const vote = { comment_id: "a", user_id: "u1", username: "one", score: 1, created_at: "2026-12-01T10:00:00+00:00" };
    let votes = applyVoteChange([], { table: "comment_votes", type: "upsert", row: vote });
    expect(votes).toEqual([vote]);
    votes = applyVoteChange(votes, { table: "comment_votes", type: "upsert", row: { ...vote, score: -1 } });
    expect(votes).toEqual([{ ...vote, score: -1 }]);
    votes = applyVoteChange(votes, { table: "comment_votes", type: "delete", commentId: "a", userId: "u1" });
    expect(votes).toEqual([]);
  });
});
