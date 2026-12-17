import { useCallback, useRef, useState } from "react";
import { ManiaEditor } from "../../../../src/components/ManiaEditor";
import { DEFAULT_VIEW, defaultTimingPoints, type ManiaNote } from "../../../../src/types";
import type { EditorComment } from "../../../../src/lib/commentLayout";
import { CommentsPanel, type CommentFocus } from "../../../../src/components/comments/CommentsPanel";
import { useProjectComments } from "../../../../src/app/useProjectComments";
import { systemKind, type Comment } from "../../../../src/lib/discussions";
import type { OsuTimestamp } from "../../../../src/lib/osuTimestamp";
import { formatOsuTimestamp } from "../../../../src/lib/osuTimestamp";

const replies: Comment[] = ["The left hand pattern is consistent now.", "Check the chord at 00:06:000 (6000|0,6250|2).", "That works for me."].map((body, i) => ({
  id: `reply-${i}`, project_id: "preview", difficulty_id: "d1", parent_id: "comment-2",
  author: i % 2 ? "mapper" : "aflocat", author_username: i % 2 ? "Mapper" : "Aflocat",
  author_osu_id: null, time_ms: null, body, resolved: false, created_at: "2026-12-01T10:00:00Z",
}));
const comments: EditorComment[] = Array.from({ length: 14 }, (_, i) => ({
  id: `comment-${i}`, time_ms: 6000 + Math.floor(i / 2) * 250,
  author: i % 2 ? "Aflocat" : "Mapper", resolved: false, replies: i === 2 ? replies : [],
  kind: i % 2 ? "praise" : "problem",
  body: ["This chord lands a little early. Try moving it to the next beat.", "这里的长条可以再延伸半拍，让尾音和旋律一起落下。", "Keep the left hand pattern consistent through this phrase."][i % 3],
}));
const notes: ManiaNote[] = Array.from({ length: 30 }, (_, i) => ({ id: `note-${i}`, column: i % 4, startTime: 6000 + i * 125 }));
const noop = () => {};
const timingPoints = defaultTimingPoints();
const view = { ...DEFAULT_VIEW, scrollSpeed: 8 };
const referenceBodies = [
  "00:06:000 (6000|0,6250|2)", "(6375|3,6125|1)",
  "00:06:250 and 00:07.000", "已经解决：00:06:500 (6500|0)",
];
const difficulties = [{ id: "d1", name: "Normal" }, { id: "d2", name: "Hard" }];
const otherNotes = notes.map(note => ({ ...note, id: `other-${note.id}` }));
const wideNotes = notes.map((note, index) => ({ ...note, column: index % 18 }));

/** A real canvas and wheel handler with local comment fixtures: no online
 * account is needed to inspect motion, packing, resize or reduced motion. */
export function EditorCommentsHarness() {
  const params = new URLSearchParams(location.search);
  const projectId = params.get("project");
  const userId = params.get("user");
  const keyCount = params.get("keys") === "18" ? 18 : 4;
  const me = userId ? { id: userId, username: "alice", osu_id: 1 } : null;
  const data = useProjectComments(projectId, me);
  const [time, setTime] = useState(6000);
  const timeRef = useRef(time);
  timeRef.current = time;
  const getTime = useCallback(() => timeRef.current, []);
  const [upscroll, setUpscroll] = useState(false);
  const [zen, setZen] = useState(false);
  const [open, setOpen] = useState("");
  const [displayedComments, setDisplayedComments] = useState(() => params.has("references")
    ? comments.slice(0, 4).map((comment, index) => ({ ...comment, body: referenceBodies[index], resolved: index === 3 }))
    : params.has("dense") ? Array.from({ length: 44 }, (_, i) => ({
      ...comments[i % comments.length], id: `dense-${i}`, time_ms: 5760 + 40 * Math.floor(i / 2),
    })) : comments);
  const [selection, setSelection] = useState("");
  const [activeDiffId, setActiveDiffId] = useState("d1");
  const [threadsOpen, setThreadsOpen] = useState(!!projectId);
  const [focus, setFocus] = useState<CommentFocus | null>(null);
  const [showEditorComments, setShowEditorComments] = useState(true);
  const [timestampRequest, setTimestampRequest] = useState<OsuTimestamp | null>(null);
  const acknowledgeTimestamp = useCallback(() => setTimestampRequest(null), []);
  const visibleComments = projectId ? data.threads
    .filter(({ channel, root }) => channel === "timeline" && root.difficulty_id === activeDiffId)
    .map(({ root, kind, replies }) => ({
      id: root.id, time_ms: root.time_ms ?? 0, body: root.body,
      author: root.author_username ?? "unknown", resolved: root.resolved,
      replies: replies.filter((reply) => !systemKind(reply)), kind,
    })) : displayedComments;
  // Keep the canvas at viewport height even when a test makes the document
  // scrollable. Tailwind scans the app sources and omits test-only utilities.
  return <div className="flex flex-col bg-ink-900 text-slate-200" style={{ height: "100vh" }}>
    <header className="flex h-12 shrink-0 items-center gap-4 border-b border-white/[0.06] px-4 text-xs">
      <span className="font-display text-base font-semibold">Cascade</span>
      <span className="text-slate-400">Comment motion preview · Normal [{keyCount}K]</span>
      <button onClick={() => setTime(6000)}>Return</button>
      <button onClick={() => setTime(30000)}>Jump far</button>
      <button onClick={() => setUpscroll(value => !value)}>Toggle upscroll</button>
      <button onClick={() => setZen(value => !value)}>Toggle zen</button>
      <button onClick={() => setDisplayedComments(previous => previous.map((comment, index) => index === 0 ? { ...comment, resolved: !comment.resolved } : comment))}>Resolve first</button>
      {params.has("references") && <button onClick={() => setDisplayedComments(previous => previous.map((comment, index) => index === 0 ? {
        ...comment, body: `${formatOsuTimestamp(notes)}\n${"A line to read without scrolling the chart.\n".repeat(16)}`,
      } : comment))}>Long note reference</button>}
      {projectId && <>
        <button onClick={() => setThreadsOpen(value => !value)}>Toggle threads</button>
        <button onClick={() => setActiveDiffId(id => id === "d1" ? "d2" : "d1")}>Switch difficulty</button>
        <button onClick={() => {
          const thread = data.threads.find(({ root }) => root.difficulty_id === "d2");
          if (thread) setFocus({ id: thread.root.id, nonce: Date.now() });
        }}>Open Hard thread</button>
      </>}
      <button onClick={() => setDisplayedComments(previous => previous.some(comment => comment.id === "new-comment") ? previous : [
        { ...comments[0], id: "new-comment", time_ms: 5900, body: "A new comment arriving during review." }, ...previous,
      ])}>Add earlier comment</button>
      <output data-testid="comment-open">{open}</output>
      <output data-testid="comment-selection">{selection}</output>
      <output data-testid="comment-difficulty">{activeDiffId}</output>
      <output data-testid="comment-time" className="ml-auto font-mono">{Math.round(time)}</output>
      <input type="number" aria-label="Preview time" value={time} onChange={event => setTime(Number(event.target.value))}
        className="w-20 rounded bg-black/25 px-1 font-mono" />
    </header>
    <div className="relative min-h-0 flex-1">
      <ManiaEditor key={activeDiffId} notes={keyCount === 18 ? wideNotes : activeDiffId === "d1" ? notes : otherNotes} keyCount={keyCount} timingPoints={timingPoints} previewTime={0}
        view={view} getCurrentTime={getTime} getVisualCurrentTime={getTime} isVisualSeekActive={() => false}
        isPlaying={false} backgroundUrl={null} dimBackground={100} skin={null}
        playfieldScale={1} noteHeightScale={1} longNoteBodyScale={1} smoothScrolling={false}
        upscroll={upscroll} zenMode={zen} onPlaceNote={noop} onDeleteNote={noop}
        onAddNotes={noop} onDeleteNotes={noop} onMoveNotes={noop} onView={noop} onSeek={setTime}
        currentHitSound={0} currentSampleSet={0} onCurrentHitSound={noop} onCurrentSampleSet={noop}
        songEndMs={60000} comments={visibleComments} commentOwnerId={userId} onOpenComment={showEditorComments ? (comment) => {
          setOpen(comment.id);
          if (projectId) {
            setThreadsOpen(true);
            setFocus({ id: comment.id, nonce: Date.now() });
            setTime(comment.time_ms);
          }
        } : undefined}
        onSelectionRange={range => setSelection([...range?.ids ?? []].sort().join(","))}
        timestampRequest={timestampRequest} onTimestampHandled={acknowledgeTimestamp}
        onOpenDifficultyComments={() => {
          setOpen("difficulty");
          setThreadsOpen(true);
          setFocus({ nonce: Date.now() });
        }} hideClipboard={!params.has("clipboard")} />
      {projectId && me && threadsOpen && (
        <div className="comments-sidebar absolute inset-y-0 right-0 z-40 w-80">
          <CommentsPanel data={data} me={me} projectId={projectId} difficulties={difficulties}
            open={threadsOpen} onClose={() => setThreadsOpen(false)} focus={focus}
            currentTimeMs={time} activeDiffId={activeDiffId} onSelectDifficulty={setActiveDiffId}
            canModerate ownerId={userId} showEditorComments={showEditorComments}
            onShowEditorCommentsChange={setShowEditorComments} onTimestamp={(stamp, difficultyId) => {
              setActiveDiffId(difficultyId ?? activeDiffId);
              setTimestampRequest(stamp);
            }} />
        </div>
      )}
    </div>
  </div>;
}
