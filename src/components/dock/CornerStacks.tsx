import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { DOCK_CORNERS, type CornerWidgetId, type DockCorner } from "../../lib/editorDock";
import { reduceMotion } from "../../lib/performanceMode";

export type CornerSlots = Record<DockCorner, HTMLDivElement | null>;
export type CornerHeights = Record<DockCorner, number>;

const STACK_CLASS: Record<DockCorner, string> = {
  "top-left": "left-3 top-3 flex-col items-start",
  "top-right": "right-3 top-3 flex-col items-end",
  "bottom-left": "bottom-3 left-3 flex-col-reverse items-start",
  "bottom-right": "bottom-3 right-3 flex-col-reverse items-end",
};

/**
 * The playfield's four corners, each a column its widgets stack in: down from
 * the top corners and up from the bottom ones, nearest the corner first. The
 * widgets come from wherever they live (the speed and pp chips from the app,
 * the receptors hint and tool switch from the editor) through CornerWidget.
 * Each stack reports its height, so whatever else sits in a corner can step
 * down past it.
 */
export function CornerStacks({
  onSlots,
  onHeights,
}: {
  onSlots: (slots: CornerSlots | null) => void;
  onHeights: (heights: CornerHeights) => void;
}) {
  const stacks = useRef<Partial<Record<DockCorner, HTMLDivElement | null>>>({});

  useLayoutEffect(() => {
    const slots = Object.fromEntries(
      DOCK_CORNERS.map((corner) => [corner, stacks.current[corner] ?? null]),
    ) as CornerSlots;
    onSlots(slots);
    const report = () =>
      onHeights(
        Object.fromEntries(
          DOCK_CORNERS.map((corner) => [corner, stacks.current[corner]?.offsetHeight ?? 0]),
        ) as CornerHeights,
      );
    const observer = new ResizeObserver(report);
    for (const corner of DOCK_CORNERS) {
      const el = stacks.current[corner];
      if (el) observer.observe(el);
    }
    return () => {
      observer.disconnect();
      onSlots(null);
    };
  }, [onSlots, onHeights]);

  return (
    <>
      {DOCK_CORNERS.map((corner) => (
        <div
          key={corner}
          ref={(el) => {
            stacks.current[corner] = el;
          }}
          data-corner-stack={corner}
          className={`pointer-events-none absolute z-20 flex gap-1 ${STACK_CLASS[corner]}`}
        />
      ))}
    </>
  );
}

/**
 * One widget in its corner's stack, `order` places from the corner. When the
 * arrangement changes it glides over from where it was, to another corner or
 * just along its stack as a neighbour comes or goes. Hidden while the panels
 * are being arranged, it keeps its place invisibly so its tile has somewhere
 * to sit.
 */
export function CornerWidget({
  id,
  slot,
  order,
  hidden = false,
  interactive = true,
  moveKey,
  children,
}: {
  id: CornerWidgetId;
  slot: HTMLDivElement | null;
  order: number;
  hidden?: boolean;
  /** False lets clicks through to the playfield, for a widget that only informs. */
  interactive?: boolean;
  /** Changes whenever any widget might have moved. */
  moveKey: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const seen = useRef(moveKey);
  const before = useRef<DOMRect | null>(null);
  // Where it was, read before the move is committed (like getSnapshotBeforeUpdate).
  if (seen.current !== moveKey && ref.current && !before.current) {
    before.current = ref.current.getBoundingClientRect();
  }

  useLayoutEffect(() => {
    if (seen.current === moveKey) return;
    seen.current = moveKey;
    const from = before.current;
    before.current = null;
    const el = ref.current;
    if (!el || !from || reduceMotion()) return;
    const to = el.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], {
      duration: 320,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
    });
  }, [moveKey]);

  if (!slot) return null;
  return createPortal(
    <div
      ref={ref}
      data-corner-widget={id}
      className={`${interactive ? "pointer-events-auto" : ""} ${hidden ? "invisible" : ""}`}
      style={{ order }}
    >
      {children}
    </div>,
    slot,
  );
}
