import { describe, expect, it } from "vitest";
import {
  DEFAULT_DOCK_LAYOUT,
  DOCK_PANELS,
  applyDockDrop,
  computeDock,
  dockDropAt,
  locatePanel,
  movePanelToEdge,
  normalizeDockLayout,
  sameDockLayout,
  nearestCorner,
  cornerRect,
  CORNER_WIDGETS,
  DEFAULT_CORNER_LAYOUT,
  locateCornerWidget,
  moveCornerWidget,
  normalizeCornerLayout,
  sameCornerLayout,
  stackIndexAt,
  stackRects,
  type DockOrientation,
  type DockPanelId,
  type DockSize,
} from "./editorDock";

const FRAME = { w: 1600, h: 900 };

const SIZES: Record<DockPanelId, Record<DockOrientation, Omit<DockSize, "visible">>> = {
  header: { horizontal: { cross: 52, length: null }, vertical: { cross: 216, length: null } },
  transport: { horizontal: { cross: 44, length: null }, vertical: { cross: 216, length: 220 } },
  difficulties: { horizontal: { cross: 84, length: null }, vertical: { cross: 240, length: null } },
  info: { horizontal: { cross: 90, length: 420 }, vertical: { cross: 240, length: 200 } },
  skillsets: { horizontal: { cross: 48, length: null }, vertical: { cross: 56, length: null } },
  timeline: { horizontal: { cross: 96, length: null }, vertical: { cross: 96, length: null } },
  comments: { horizontal: { cross: 280, length: null }, vertical: { cross: 336, length: null } },
};

const sizeOf =
  (hidden: DockPanelId[] = []) =>
  (id: DockPanelId, orientation: DockOrientation): DockSize => ({
    visible: !hidden.includes(id),
    ...SIZES[id][orientation],
  });

describe("normalizeDockLayout", () => {
  it("falls back to the default for junk", () => {
    expect(sameDockLayout(normalizeDockLayout(null), DEFAULT_DOCK_LAYOUT)).toBe(true);
    expect(sameDockLayout(normalizeDockLayout({ strips: "x" }), DEFAULT_DOCK_LAYOUT)).toBe(true);
  });

  it("keeps each panel once, drops unknowns and empty strips, restores missing ones", () => {
    const layout = normalizeDockLayout({
      strips: [
        { edge: "right", panels: ["timeline", "timeline", "nope"] },
        { edge: "middle", panels: ["header"] },
        { edge: "top", panels: [] },
        { edge: "top", panels: ["header"] },
      ],
    });
    const all = layout.strips.flatMap((s) => s.panels);
    expect(all.sort()).toEqual([...DOCK_PANELS].sort());
    // The missing comments join it, as the default has them on the right.
    expect(layout.strips[0]).toEqual({ edge: "right", panels: ["timeline", "comments"] });
    expect(layout.strips.every((s) => s.panels.length > 0)).toBe(true);
    // The missing transport joins the existing top strip, as the default has it on top.
    expect(locatePanel(layout, "transport")?.edge).toBe("top");
  });
});

describe("computeDock", () => {
  it("reproduces the classic arrangement", () => {
    // Comments start closed.
    const g = computeDock(DEFAULT_DOCK_LAYOUT, FRAME, sizeOf(["comments"]));
    expect(g.panels.header.rect).toEqual({ x: 0, y: 0, w: 1600, h: 52 });
    expect(g.panels.difficulties.rect.x).toBe(0);
    expect(g.panels.difficulties.rect.y).toBe(52);
    // The stats keep their own height under the list, which takes the rest.
    expect(g.panels.info.rect.h).toBe(200);
    expect(g.panels.difficulties.rect.h).toBe(900 - 52 - 200);
    expect(g.panels.transport.rect).toEqual({ x: 240, y: 52, w: 1360, h: 44 });
    expect(g.panels.timeline.rect).toEqual({ x: 240, y: 900 - 96, w: 1360, h: 96 });
    expect(g.panels.skillsets.rect.y).toBe(900 - 96 - 48);
    expect(g.center).toEqual({ x: 240, y: 96, w: 1360, h: 900 - 96 - 96 - 48 });
  });

  it("opens the comments on the right, between the bars", () => {
    const g = computeDock(DEFAULT_DOCK_LAYOUT, FRAME, sizeOf());
    expect(g.panels.comments.rect).toEqual({ x: 1600 - 336, y: 96, w: 336, h: 900 - 96 - 96 - 48 });
    expect(g.center.w).toBe(1360 - 336);
  });

  it("gives hidden panels no room but a place", () => {
    const g = computeDock(DEFAULT_DOCK_LAYOUT, FRAME, sizeOf(["difficulties", "info"]));
    expect(g.panels.difficulties.visible).toBe(false);
    expect(g.panels.difficulties.rect.w).toBe(0);
    expect(g.panels.transport.rect.x).toBe(0);
    expect(g.center.x).toBe(0);
  });

  it("lets a lone natural-length panel fill its strip", () => {
    const layout = normalizeDockLayout({
      strips: [
        { edge: "top", panels: ["header"] },
        { edge: "right", panels: ["info"] },
      ],
    });
    // The restored transport shares the header's strip, so only that is above it.
    const g = computeDock(layout, FRAME, sizeOf(["comments"]));
    expect(g.panels.info.rect.h).toBe(900 - 52);
  });

  it("never lets a strip swallow the playfield", () => {
    const g = computeDock(DEFAULT_DOCK_LAYOUT, { w: 300, h: 200 }, sizeOf());
    expect(g.center.w).toBeGreaterThan(0);
    expect(g.center.h).toBeGreaterThanOrEqual(0);
  });
});

describe("drops", () => {
  it("swaps two panels' places", () => {
    const next = applyDockDrop(DEFAULT_DOCK_LAYOUT, "timeline", { kind: "swap", target: "transport" });
    expect(locatePanel(next, "timeline")?.edge).toBe("top");
    expect(locatePanel(next, "transport")?.edge).toBe("bottom");
  });

  it("slots a panel in beside another and closes the strip it left", () => {
    const next = applyDockDrop(DEFAULT_DOCK_LAYOUT, "skillsets", {
      kind: "insert",
      target: "timeline",
      after: true,
    });
    const at = locatePanel(next, "timeline")!;
    expect(next.strips[at.strip].panels).toEqual(["timeline", "skillsets"]);
    expect(next.strips).toHaveLength(DEFAULT_DOCK_LAYOUT.strips.length - 1);
  });

  it("starts new strips inside or outside the rest", () => {
    const inner = applyDockDrop(DEFAULT_DOCK_LAYOUT, "timeline", { kind: "edge", edge: "right", outer: false });
    expect(inner.strips[inner.strips.length - 1]).toEqual({ edge: "right", panels: ["timeline"] });
    const outer = applyDockDrop(DEFAULT_DOCK_LAYOUT, "timeline", { kind: "edge", edge: "right", outer: true });
    expect(outer.strips[0]).toEqual({ edge: "right", panels: ["timeline"] });
  });

  it("moves to an edge from the keyboard, and does nothing when already there", () => {
    const moved = movePanelToEdge(DEFAULT_DOCK_LAYOUT, "timeline", "right");
    expect(locatePanel(moved, "timeline")?.edge).toBe("right");
    expect(movePanelToEdge(moved, "timeline", "right")).toBe(moved);
  });

  it("reads the pointer: window edge, panel ends, panel middle, playfield edge", () => {
    const g = computeDock(DEFAULT_DOCK_LAYOUT, FRAME, sizeOf(["comments"]));
    expect(dockDropAt(g, FRAME, "timeline", 1590, 450)).toEqual({ kind: "edge", edge: "right", outer: true });
    // The transport spans x 240..1600; its first quarter inserts before it.
    expect(dockDropAt(g, FRAME, "timeline", 260, 70)).toEqual({ kind: "insert", target: "transport", after: false });
    expect(dockDropAt(g, FRAME, "timeline", 900, 70)).toEqual({ kind: "swap", target: "transport" });
    expect(dockDropAt(g, FRAME, "timeline", 1500, 450)).toEqual({ kind: "edge", edge: "right", outer: false });
    // Over itself, or the middle of the playfield, is not a drop.
    expect(dockDropAt(g, FRAME, "timeline", 900, 860)).toBeNull();
    expect(dockDropAt(g, FRAME, "timeline", 920, 450)).toBeNull();
  });
});

describe("corners", () => {
  const area = { x: 100, y: 50, w: 800, h: 600 };
  it("snaps to the nearest corner from anywhere", () => {
    expect(nearestCorner(area, 120, 70)).toBe("top-left");
    expect(nearestCorner(area, 880, 70)).toBe("top-right");
    expect(nearestCorner(area, 499, 600)).toBe("bottom-left");
    expect(nearestCorner(area, 2000, 2000)).toBe("bottom-right");
  });
  it("tucks a widget into a corner", () => {
    expect(cornerRect(area, "bottom-right", { w: 200, h: 40 })).toEqual({ x: 688, y: 598, w: 200, h: 40 });
    expect(cornerRect(area, "top-left", { w: 200, h: 40 })).toEqual({ x: 112, y: 62, w: 200, h: 40 });
  });
});

describe("corner widgets", () => {
  it("defaults to the receptors hint over the tool switch, and speed and pp bottom right", () => {
    expect(normalizeCornerLayout(undefined)).toEqual(DEFAULT_CORNER_LAYOUT);
  });

  it("keeps the corner the old ppCorner setting chose, above the others as it was", () => {
    const layout = normalizeCornerLayout(undefined, "top-left");
    expect(layout["top-left"]).toEqual(["pp", "receptors", "tools"]);
    expect(layout["bottom-right"]).toEqual([]);
  });

  it("puts every widget in exactly once, dropping strangers and repeats", () => {
    const layout = normalizeCornerLayout({
      "top-right": ["tools", "pp", "tools", "clock"],
      "bottom-left": "receptors",
    });
    expect(layout["top-right"]).toEqual(["tools", "pp"]);
    expect(layout["top-left"]).toEqual(["receptors"]);
    expect(Object.values(layout).flat().sort()).toEqual([...CORNER_WIDGETS].sort());
  });

  it("moves a widget to another corner or another place in its own", () => {
    const moved = moveCornerWidget(DEFAULT_CORNER_LAYOUT, "tools", "bottom-right", 0);
    expect(moved["top-left"]).toEqual(["receptors"]);
    expect(moved["bottom-right"]).toEqual(["tools", "pp"]);
    expect(locateCornerWidget(moved, "pp")).toEqual({ corner: "bottom-right", index: 1 });
    const swapped = moveCornerWidget(DEFAULT_CORNER_LAYOUT, "tools", "top-left", 0);
    expect(swapped["top-left"]).toEqual(["tools", "receptors"]);
    expect(sameCornerLayout(moveCornerWidget(DEFAULT_CORNER_LAYOUT, "pp", "bottom-right", 5), DEFAULT_CORNER_LAYOUT)).toBe(true);
  });

  it("stacks widgets down from a top corner and up from a bottom one, hugging the side", () => {
    const sizes = [
      { w: 100, h: 20 },
      { w: 60, h: 30 },
    ];
    expect(stackRects({ x: 10, y: 10 }, "top-left", sizes, 4)).toEqual([
      { x: 10, y: 10, w: 100, h: 20 },
      { x: 10, y: 34, w: 60, h: 30 },
    ]);
    expect(stackRects({ x: 500, y: 300 }, "bottom-right", sizes, 4)).toEqual([
      { x: 400, y: 280, w: 100, h: 20 },
      { x: 440, y: 246, w: 60, h: 30 },
    ]);
  });

  it("drops into a stack past the middles it has passed", () => {
    const top = stackRects({ x: 0, y: 0 }, "top-left", [{ w: 10, h: 20 }, { w: 10, h: 20 }], 4);
    expect(stackIndexAt("top-left", top, 5)).toBe(0);
    expect(stackIndexAt("top-left", top, 15)).toBe(1);
    expect(stackIndexAt("top-left", top, 100)).toBe(2);
    const bottom = stackRects({ x: 0, y: 100 }, "bottom-left", [{ w: 10, h: 20 }, { w: 10, h: 20 }], 4);
    expect(stackIndexAt("bottom-left", bottom, 95)).toBe(0);
    expect(stackIndexAt("bottom-left", bottom, 85)).toBe(1);
    expect(stackIndexAt("bottom-left", bottom, 0)).toBe(2);
  });
});
