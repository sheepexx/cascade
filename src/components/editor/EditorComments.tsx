import { forwardRef, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import {
  COMMENT_DEADBAND, COMMENT_EXIT_DISTANCE, COMMENT_EXPANDED_MAX_HEIGHT, COMMENT_GAP, COMMENT_HEIGHT, COMMENT_SETTLE_DELAY_MS,
  commentAnchorOpacity, firstCommentFrom, packCommentColumn, type CommentAnchor,
  selectCommentAnchors, stepCommentSpring, type EditorComment,
} from "../../lib/commentLayout";
import { reduceMotion } from "../../lib/performanceMode";
import { formatOsuClock, type OsuTimestamp } from "../../lib/osuTimestamp";
import { useT } from "../../lib/i18n";
import { CommentText } from "../CommentText";
import { KIND_LABEL, KIND_STYLE, RESOLVED_STYLE } from "../comments/kindStyles";
import { KindIcon } from "../comments/kinds";
import { PostReplies, PostReply } from "../comments/PostText";
import { Button } from "../ui/Controls";
import { ChevronDownIcon } from "../ui/Icons";
import { CommentIcon } from "../ui/StartIcons";

export type CommentFrame = {
  width: number; height: number; left: number; right: number;
  clipboard: { width: number; height: number } | null;
  timeToY: (time: number) => number;
  yToTime: (y: number) => number;
};
export type EditorCommentsHandle = { draw: (ctx: CanvasRenderingContext2D, frame: CommentFrame) => boolean };
type Motion = { y: number; velocity: number; target: number; opacity: number; height: number };
const MIN_VISIBLE_OPACITY = 0.01;
const MIN_CARD_WIDTH = 152;

function cardChromeHeight(viewport: Element): number {
  // The viewport is the only flexible row. Measuring the rest of the card
  // accounts for its header, reply count and padding at the current UI scale.
  return viewport.parentElement!.getBoundingClientRect().height - viewport.getBoundingClientRect().height;
}

function pathForColour(paths: Map<string, Path2D>, colour: string): Path2D {
  const path = paths.get(colour) ?? new Path2D();
  paths.set(colour, path);
  return path;
}

/** Draw the annotation lines in the editor's paint pass. The DOM only keeps
 * nearby text cards and hit targets, and both follow the same projection. */
export const EditorComments = forwardRef<EditorCommentsHandle, {
  comments: EditorComment[];
  ownerId: string | null;
  onOpen: (comment: EditorComment) => void;
  onTimestamp: (timestamp: OsuTimestamp) => void;
  onWheel: (event: WheelEvent) => void;
  onInvalidate: () => void;
}>(function EditorComments({ comments, ownerId, onOpen, onTimestamp, onWheel, onInvalidate }, ref) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLDivElement>());
  const markers = useRef(new Map<string, HTMLButtonElement>());
  const motions = useRef(new Map<string, Motion>());
  const residents = useRef(new Set<string>());
  const sides = useRef(new Map<string, "left" | "right">());
  const commentIndex = useRef({ byTime: [] as EditorComment[], byId: new Map<string, EditorComment>() });
  const [mountedIds, setMountedIds] = useState<ReadonlySet<string>>(() => new Set());
  const mountWindow = useRef(mountedIds);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [overflowing, setOverflowing] = useState<ReadonlySet<string>>(() => new Set());
  const expandedBodyRef = useRef<HTMLDivElement>(null);
  const expansion = useRef({ id: null as string | null, height: COMMENT_HEIGHT });
  const bodyId = useId();
  const expandedViewportRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // Share the canvas's native wheel handler and trackpad accumulator. Only
    // the expanded text scrolls on its own, even at either end of the text.
    const listener = (event: WheelEvent) => {
      if (event.target instanceof Node && expandedViewportRef.current?.contains(event.target)) {
        event.stopPropagation();
        return;
      }
      onWheel(event);
    };
    container.addEventListener("wheel", listener, { passive: false });
    return () => container.removeEventListener("wheel", listener);
  }, [onWheel]);

  useImperativeHandle(ref, () => {
    let last = 0;
    let lastMove = 0;
    let previousProjection = Number.NaN;
    let previousResidents = "";
    let previousDirection = 0;
    const draw = (ctx: CanvasRenderingContext2D, frame: CommentFrame) => {
      const now = performance.now();
      const dt = last ? (now - last) / 1000 : 1 / 60;
      last = now;
      const still = reduceMotion();
      const projection = frame.timeToY(0);
      const direction = Math.sign(frame.timeToY(1) - projection);
      if (previousDirection && direction !== previousDirection) motions.current.clear();
      previousDirection = direction;
      if (Math.abs(projection - previousProjection) > 0.1 || !Number.isFinite(previousProjection)) {
        lastMove = now;
        previousProjection = projection;
      }
      const top = Math.min(96, frame.height * 0.18);
      const bottom = frame.height - 44;
      const capacity = Math.max(0, Math.floor((bottom - top + COMMENT_GAP) / (COMMENT_HEIGHT + COMMENT_GAP)));
      const currentIds = mountWindow.current;
      const { byTime, byId } = commentIndex.current;
      const overscan = COMMENT_EXIT_DISTANCE + frame.height;
      const timeA = frame.yToTime(-overscan);
      const timeB = frame.yToTime(frame.height + overscan);
      const endTime = Math.max(timeA, timeB);
      // Look up the visible time range using the same inverse projection as
      // the editor, including upscroll and variable scroll velocity.
      const candidates = new Set(currentIds);
      for (let i = firstCommentFrom(byTime, Math.min(timeA, timeB)); i < byTime.length && byTime[i].time_ms <= endTime; i++) {
        candidates.add(byTime[i].id);
      }
      const anchors: CommentAnchor[] = [];
      for (const id of candidates) {
        const comment = byId.get(id);
        const side = sides.current.get(id);
        if (comment && side) anchors.push({ id, y: frame.timeToY(comment.time_ms), side });
      }
      // Narrow windows keep time markers and the difficulty-comments button;
      // never cover the notes to squeeze in an unreadable side column.
      const leftWidth = Math.min(264, frame.left - 40);
      const rightX = frame.right + 24;
      let rightWidth = Math.min(264, frame.width - rightX - 16);
      const columnTop = { left: top, right: top };
      const clipboardLeft = frame.width - (frame.clipboard?.width ?? 0);
      if (frame.clipboard) {
        // Use the full height when a readable card fits beside the clipboard.
        // Otherwise both packing passes must respect its lower edge.
        const beside = clipboardLeft - rightX - COMMENT_GAP;
        if (beside >= MIN_CARD_WIDTH) rightWidth = Math.min(rightWidth, beside);
        else columnTop.right = Math.max(top, frame.clipboard.height + COMMENT_GAP);
      }
      const leftFits = leftWidth >= MIN_CARD_WIDTH;
      const rightFits = rightWidth >= MIN_CARD_WIDTH && bottom - columnTop.right >= COMMENT_HEIGHT;
      // A shifted playfield can leave room on just one side. Use that gutter
      // without changing the saved side assignments for wider layouts.
      if (leftFits !== rightFits) {
        for (const anchor of anchors) anchor.side = leftFits ? "left" : "right";
      }
      const { id: expanded, height: expandedHeight } = expansion.current;
      const candidatesByScore = selectCommentAnchors(anchors, residents.current, frame.height, leftFits || rightFits ? capacity : 0, expanded);
      const remaining = { left: bottom - top + COMMENT_GAP, right: bottom - columnTop.right + COMMENT_GAP };
      const heights = new Map<string, number>();
      let moving = false;
      const selected = candidatesByScore.filter(anchor => {
        const available = bottom - columnTop[anchor.side];
        const target = anchor.id === expanded ? Math.min(expandedHeight, available) : COMMENT_HEIGHT;
        const from = motions.current.get(anchor.id)?.height ?? COMMENT_HEIGHT;
        const height = Math.min(available, still || Math.abs(target - from) < 0.5
          ? target : from + (target - from) * (1 - Math.exp(-24 * Math.min(dt, 0.064))));
        // Allocate a slot for the opened card first, and keep as many other
        // cards as fit on that side while its height animates.
        if (height + COMMENT_GAP > remaining[anchor.side] + 0.01) return false;
        remaining[anchor.side] -= height + COMMENT_GAP;
        heights.set(anchor.id, height);
        moving ||= Math.abs(height - target) > 0.01;
        return true;
      }).map(anchor => ({ ...anchor, height: heights.get(anchor.id)! }));
      if (expanded && !heights.has(expanded)) {
        expansion.current = { id: null, height: COMMENT_HEIGHT };
        setExpandedId(null);
      }
      residents.current = new Set(selected.map(anchor => anchor.id));
      const targets = new Map<string, number>();
      for (const side of ["left", "right"] as const) {
        for (const [id, y] of packCommentColumn(selected.filter(a => a.side === side), columnTop[side], bottom)) targets.set(id, y);
      }
      const membership = selected.map(anchor => anchor.id).sort().join("\n");
      // Release the entire packing together: independent per-card deadbands
      // could otherwise leave neighbours aiming at overlapping positions.
      const releaseTargets = still || now - lastMove > COMMENT_SETTLE_DELAY_MS || membership !== previousResidents ||
        [...targets].some(([id, target]) => Math.abs(target - (motions.current.get(id)?.target ?? target)) > COMMENT_DEADBAND);
      previousResidents = membership;
      for (const anchor of anchors) {
        const target = targets.get(anchor.id);
        // A card relinquishing its slot cannot keep drawing over its new
        // occupant. Offscreen residents fade while still owning their slots.
        if (target === undefined) {
          motions.current.delete(anchor.id);
          continue;
        }
        let motion = motions.current.get(anchor.id);
        const height = heights.get(anchor.id)!;
        if (!motion) {
          // Start at the final slot and fade in without travelling from the edge.
          motion = { y: target, target, velocity: 0, opacity: 0, height };
          motions.current.set(anchor.id, motion);
        }
        motion.height = height;
        if (releaseTargets) {
          motion.target = target;
        }
        const spring = still ? { position: motion.target, velocity: 0 }
          : stepCommentSpring(motion.y, motion.velocity, motion.target, dt);
        motion.y = spring.position;
        motion.velocity = spring.velocity;
        const opacityTarget = commentAnchorOpacity(anchor.y, frame.height);
        motion.opacity = still ? opacityTarget
          : motion.opacity + (opacityTarget - motion.opacity) * (1 - Math.exp(-22 * Math.min(dt, 0.064)));
        const unsettled = Math.abs(motion.y - motion.target) > 0.1 || Math.abs(motion.velocity) > 0.1 || Math.abs(motion.opacity - opacityTarget) > 0.005;
        moving ||= unsettled;
        if (!unsettled) { motion.y = motion.target; motion.opacity = opacityTarget; }
      }
      // Inserting a newly visible card must not overlap a neighbour that is
      // still gliding to its new slot. Constrain the animated column as well
      // as its destinations; only contacts adjust the spring's velocity.
      for (const side of ["left", "right"] as const) {
        const animated = selected.filter(anchor => anchor.side === side).map(anchor => ({
          ...anchor, preferredY: motions.current.get(anchor.id)!.y + anchor.height / 2,
        }));
        for (const [id, y] of packCommentColumn(animated, columnTop[side], bottom)) {
          const motion = motions.current.get(id)!;
          if (Math.abs(y - motion.y) > 0.1) motion.velocity = 0;
          motion.y = y;
        }
      }

      // Keep one screen of overscan. Only crossing that window changes React.
      const nearbyIds = new Set<string>();
      for (const anchor of anchors) {
        const margin = COMMENT_EXIT_DISTANCE + frame.height * (currentIds.has(anchor.id) ? 1 : 0.5);
        if ((anchor.y >= -margin && anchor.y <= frame.height + margin) ||
            (motions.current.get(anchor.id)?.opacity ?? 0) >= MIN_VISIBLE_OPACITY) {
          nearbyIds.add(anchor.id);
        }
      }
      if (nearbyIds.size !== currentIds.size || [...nearbyIds].some(id => !currentIds.has(id))) {
        mountWindow.current = nearbyIds;
        setMountedIds(nearbyIds);
      }

      // Batch the settled geometry by colour. Only the leaders in flight
      // need separate strokes, since each is fading at a different opacity.
      const markerPaths = new Map<string, Path2D>();
      const leaderPaths = new Map<string, Path2D>();
      ctx.save();
      if (frame.clipboard && rightX > clipboardLeft) {
        // A wide playfield can put a leader or marker under the translucent panel.
        const visible = new Path2D();
        visible.rect(0, 0, frame.width, frame.height);
        visible.rect(clipboardLeft, 0, frame.clipboard.width, frame.clipboard.height);
        ctx.clip(visible, "evenodd");
      }
      ctx.lineCap = "butt";
      for (const anchor of anchors) {
        const comment = byId.get(anchor.id)!;
        const card = cards.current.get(anchor.id);
        const marker = markers.current.get(anchor.id);
        const motion = motions.current.get(anchor.id);
        const style = comment.resolved ? RESOLVED_STYLE : KIND_STYLE[comment.kind];
        const markerVisible = anchor.y >= -1 && anchor.y <= frame.height + 1;

        // Transparent hit targets move with the drawn bars without making
        // the browser lay out and repaint a separate SVG layer.
        if (marker) {
          const display = markerVisible ? "" : "none";
          if (marker.style.display !== display) marker.style.display = display;
          if (markerVisible) {
            const width = `${frame.right - frame.left}px`;
            const transform = `translate3d(${frame.left}px, ${anchor.y - 1}px, 0px)`;
            if (marker.style.width !== width) marker.style.width = width;
            if (marker.style.transform !== transform) marker.style.transform = transform;
          }
        }

        if (markerVisible) {
          const path = pathForColour(markerPaths, style.hex);
          path.moveTo(frame.left, anchor.y);
          path.lineTo(frame.right, anchor.y);
        }

        if (!card) continue;
        const display = motion && motion.opacity >= MIN_VISIBLE_OPACITY ? "" : "none";
        if (card.style.display !== display) card.style.display = display;
        if (!motion || display === "none") continue;
        const isLeft = anchor.side === "left";
        const width = isLeft ? leftWidth : rightWidth;
        const x = isLeft ? frame.left - 24 - width : rightX;
        const cardWidth = `${Math.max(0, width)}px`;
        if (card.style.width !== cardWidth) card.style.width = cardWidth;
        const cardHeight = `${Math.round(motion.height * 100) / 100}px`;
        if (card.style.height !== cardHeight) card.style.height = cardHeight;
        const transform = `translate3d(${x}px, ${motion.y}px, 0px)`;
        const opacity = String(motion.opacity);
        if (card.style.transform !== transform) card.style.transform = transform;
        if (card.style.opacity !== opacity) card.style.opacity = opacity;
        const startX = isLeft ? frame.left : frame.right;
        const endX = isLeft ? x + width : x;
        const endY = motion.y + motion.height / 2;
        const bendX = (startX + endX) / 2;
        const faded = motion.opacity < 1;
        if (faded) {
          ctx.globalAlpha = motion.opacity * 0.65;
          ctx.lineWidth = 1;
          ctx.strokeStyle = style.hex;
          ctx.beginPath();
        }
        const path = faded ? ctx : pathForColour(leaderPaths, style.hex);
        path.moveTo(startX, anchor.y);
        path.bezierCurveTo(bendX, anchor.y, bendX, endY, endX, endY);
        if (faded) ctx.stroke();
      }
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2;
      for (const [colour, path] of markerPaths) {
        ctx.strokeStyle = colour;
        ctx.stroke(path);
      }
      ctx.lineWidth = 1;
      for (const [colour, path] of leaderPaths) {
        ctx.strokeStyle = colour;
        ctx.stroke(path);
      }
      ctx.restore();

      // Let a settling card request another editor frame even when playback
      // has stopped and the playfield would otherwise go idle.
      return moving || now - lastMove <= COMMENT_SETTLE_DELAY_MS + 20;
    };
    return { draw };
  }, []);

  useLayoutEffect(() => {
    const ids = new Set(comments.map(comment => comment.id));
    for (const id of motions.current.keys()) if (!ids.has(id)) motions.current.delete(id);
    for (const id of sides.current.keys()) if (!ids.has(id)) sides.current.delete(id);
    let leftCount = [...sides.current.values()].filter(side => side === "left").length;
    let rightCount = sides.current.size - leftCount;
    for (const comment of comments) {
      if (sides.current.has(comment.id)) continue;
      if (leftCount <= rightCount) {
        sides.current.set(comment.id, "left");
        leftCount++;
      } else {
        sides.current.set(comment.id, "right");
        rightCount++;
      }
    }
    commentIndex.current = {
      byTime: [...comments].sort((a, b) => a.time_ms - b.time_ms),
      byId: new Map(comments.map(comment => [comment.id, comment])),
    };
    onInvalidate();
  }, [comments, onInvalidate]);

  useLayoutEffect(() => {
    // New DOM nodes need the latest projection even while the editor is paused.
    onInvalidate();
  }, [mountedIds, onInvalidate]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // Only the original text is shown in the preview. Replies have their own
    // reason to reveal the arrow and only mount inside the opened card.
    const observer = new ResizeObserver(entries => {
      const measured = new Map<string, boolean>();
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.commentContent;
        if (!id || !entry.contentRect.width) continue;
        const previewHeight = COMMENT_HEIGHT - cardChromeHeight(entry.target.parentElement!.parentElement!);
        measured.set(id, entry.contentRect.height > previewHeight + 0.5);
      }
      setOverflowing(previous => {
        const next = new Set([...previous].filter(id => mountedIds.has(id)));
        for (const [id, overflows] of measured) {
          if (overflows) next.add(id);
          else next.delete(id);
        }
        return next.size === previous.size && [...next].every(id => previous.has(id)) ? previous : next;
      });
    });
    container.querySelectorAll("[data-comment-content]").forEach(body => observer.observe(body));
    return () => observer.disconnect();
  }, [comments, mountedIds]);

  useLayoutEffect(() => {
    const body = expandedBodyRef.current;
    if (!expandedId || !body) {
      expansion.current = { id: null, height: COMMENT_HEIGHT };
      onInvalidate();
      return;
    }
    // Measure the opened text and replies only when their layout changes. The
    // drawing loop can then pack the cards without reading browser layout.
    const measure = () => {
      const chromeHeight = cardChromeHeight(body.parentElement!);
      const height = Math.min(COMMENT_EXPANDED_MAX_HEIGHT, Math.max(COMMENT_HEIGHT, body.offsetHeight + chromeHeight));
      expansion.current = { id: expandedId, height };
      onInvalidate();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    return () => observer.disconnect();
  }, [comments, expandedId, onInvalidate]);

  const mountedComments = comments.filter(comment => mountedIds.has(comment.id));
  return <div ref={containerRef} className="editor-comments pointer-events-none absolute inset-0 z-10 overflow-clip [contain:layout_style]" aria-label={t("comments.thisDifficulty")}>
    {mountedComments.map(comment => (
      <button
        key={comment.id}
        ref={el => { if (el) markers.current.set(comment.id, el); else markers.current.delete(comment.id); }}
        data-editor-comment-marker={comment.id}
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        className="pointer-events-auto absolute left-0 top-0 h-0.5 cursor-pointer"
        style={{ display: "none" }}
        title={comment.body}
        onMouseDown={event => event.preventDefault()}
        onClick={() => onOpen(comment)}
      />
    ))}
    {mountedComments.map(comment => {
      const style = comment.resolved ? RESOLVED_STYLE : KIND_STYLE[comment.kind];
      const statusLabel = t(comment.resolved ? "comments.resolved" : KIND_LABEL[comment.kind]);
      const expanded = expandedId === comment.id;
      const replyCount = comment.replies.length;
      const contentId = `${bodyId}-${comment.id}`;
      const time = formatOsuClock(comment.time_ms);
      const expandLabel = t(expanded ? "comments.collapse" : "comments.expandBody");
      return (
        <div
          key={comment.id}
          ref={el => { if (el) cards.current.set(comment.id, el); else cards.current.delete(comment.id); }}
          data-editor-comment={comment.id}
          data-resolved={comment.resolved}
          className="float-chip pointer-events-auto absolute left-0 top-0 flex flex-col overflow-hidden px-1 py-1 text-left text-xs text-slate-200"
          style={{ height: COMMENT_HEIGHT, opacity: 0, display: "none" }}
          onClick={() => onOpen(comment)}
        >
          <header className="flex h-6 shrink-0 items-center gap-1">
            <Button size="sm" className="h-6 min-w-0 flex-1 px-2"
              aria-label={t("comments.openThread", { author: comment.author, time })} aria-description={statusLabel}>
              <span className={style.text} title={statusLabel}>
                <KindIcon kind={comment.resolved ? "resolved" : comment.kind} />
              </span>
              <span className="truncate font-display font-semibold text-slate-100">{comment.author}</span>
              <span className={`ml-auto shrink-0 font-mono text-2xs ${comment.resolved ? style.text : "text-slate-400"}`}>{time}</span>
            </Button>
            {(expanded || replyCount > 0 || overflowing.has(comment.id)) && <Button size="sm" className="h-6 w-6 shrink-0 px-0"
              aria-expanded={expanded} aria-controls={contentId} aria-label={expandLabel} title={expandLabel}
              onClick={event => {
                event.stopPropagation();
                setExpandedId(id => id === comment.id ? null : comment.id);
              }}>
              <ChevronDownIcon className={`h-4 w-4 motion-safe:transition-transform motion-safe:duration-[var(--motion-quick)] ${expanded ? "rotate-180" : ""}`} />
            </Button>}
          </header>
          <div id={contentId} className={`min-h-0 flex-1 px-2 [overflow-wrap:anywhere] ${expanded
            ? "overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            : "overflow-clip"}`}
            ref={expanded ? expandedViewportRef : undefined}
            onClick={expanded ? event => event.stopPropagation() : undefined}>
            <div ref={expanded ? expandedBodyRef : undefined}>
              <div data-comment-content={comment.id} className="whitespace-pre-wrap">
                <CommentText text={comment.body} onTimestamp={onTimestamp} />
              </div>
              {expanded && replyCount > 0 && <PostReplies>
                {comment.replies.map(reply => (
                  <PostReply key={reply.id} post={reply} ownerId={ownerId} onTimestamp={onTimestamp} />
                ))}
              </PostReplies>}
            </div>
          </div>
          {replyCount > 0 && <footer className="flex shrink-0 items-center gap-1 px-2 text-2xs text-slate-400">
            <CommentIcon className="h-3 w-3 shrink-0" />
            <span className="truncate">{t("comments.replies", { count: replyCount })}</span>
          </footer>}
        </div>
      );
    })}
  </div>;
});
