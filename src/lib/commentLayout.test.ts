import { describe, expect, it } from "vitest";
import { COMMENT_GAP, COMMENT_HEIGHT, commentAnchorOpacity, packCommentColumn, selectCommentAnchors, stepCommentSpring, type CommentAnchor } from "./commentLayout";

describe("editor comment layout", () => {
  it("packs simultaneous comments inside the gutter without overlap", () => {
    const positions = [...packCommentColumn(Array.from({ length: 4 }, (_, i) => ({ id: String(i), y: 300 })), 100, 650).values()];
    expect(positions[0]).toBeGreaterThanOrEqual(100);
    expect(positions.at(-1)! + COMMENT_HEIGHT).toBeLessThanOrEqual(650);
    for (let i = 1; i < positions.length; i++) expect(positions[i] - positions[i - 1]).toBeGreaterThanOrEqual(COMMENT_HEIGHT + COMMENT_GAP);
  });

  it("keeps anchor order when a new card's animated position has crossed its neighbour", () => {
    const layout = packCommentColumn([
      { id: "resident", y: 200, preferredY: 280 },
      { id: "entering", y: 230, preferredY: 210 },
    ], 80, 600);
    expect([...layout.keys()]).toEqual(["resident", "entering"]);
    expect(layout.get("entering")! - layout.get("resident")!).toBeGreaterThanOrEqual(COMMENT_HEIGHT + COMMENT_GAP);
  });

  it("fits an expanded card between compact neighbours without changing their order", () => {
    const layout = packCommentColumn([
      { id: "first", y: 242 }, { id: "expanded", y: 250, height: 168 }, { id: "last", y: 260 },
    ], 20, 480);
    const first = layout.get("first")!, expanded = layout.get("expanded")!, last = layout.get("last")!;
    expect(first).toBeGreaterThanOrEqual(20);
    expect(expanded - first).toBeGreaterThanOrEqual(COMMENT_HEIGHT + COMMENT_GAP);
    expect(last - expanded).toBeGreaterThanOrEqual(168 + COMMENT_GAP);
    expect(last + COMMENT_HEIGHT).toBeLessThanOrEqual(480);
  });

  it("keeps the same residents during small repeated direction changes", () => {
    const residents = new Set(["resident"]);
    for (let i = 0; i < 100; i++) {
      const anchors: CommentAnchor[] = [
        { id: "resident", y: i % 2 ? -30 : -70, side: "left" },
        { id: "new", y: 300, side: "left" },
      ];
      expect(selectCommentAnchors(anchors, residents, 600, 1).map(a => a.id)).toEqual(["resident"]);
    }
  });

  it("releases residents after the short offscreen fade strip, in both directions", () => {
    for (const y of [-129, 729]) {
      const anchors: CommentAnchor[] = [
        { id: "old", y, side: "left" }, { id: "new", y: 300, side: "left" },
      ];
      expect(selectCommentAnchors(anchors, new Set(["old"]), 600, 1).map(a => a.id)).toEqual(["new"]);
    }
  });

  it("fades by offscreen distance with a small stable edge margin", () => {
    for (const edge of [0, 600]) {
      const outside = (distance: number) => edge === 0 ? -distance : edge + distance;
      expect(commentAnchorOpacity(outside(48), 600)).toBe(1);
      expect(commentAnchorOpacity(outside(88), 600)).toBeCloseTo(0.5);
      expect(commentAnchorOpacity(outside(128), 600)).toBe(0);
    }
    expect(commentAnchorOpacity(300, 600)).toBe(1);
    expect(commentAnchorOpacity(Number.NaN, 600)).toBe(0);
  });

  it("follows most of a scroll within a quarter second", () => {
    let state = { position: 0, velocity: 0 };
    for (let frame = 0; frame < 15; frame++) state = stepCommentSpring(state.position, state.velocity, 300, 1 / 60);
    expect(state.position).toBeGreaterThan(294);
    expect(state.position).toBeLessThanOrEqual(300);
  });

  it("caps dense columns separately without losing the other side", () => {
    const anchors: CommentAnchor[] = Array.from({ length: 100 }, (_, i) => ({ id: String(i), y: 300, side: i % 2 ? "left" : "right" }));
    const selected = selectCommentAnchors(anchors, new Set(), 600, 3);
    expect(selected.filter(a => a.side === "left")).toHaveLength(3);
    expect(selected.filter(a => a.side === "right")).toHaveLength(3);
    expect(selectCommentAnchors(anchors, new Set(), 600, 0)).toEqual([]);
  });

  it("glides to rest without overshoot, consistently at different refresh rates", () => {
    const run = (hz: number) => {
      let state = { position: 0, velocity: 0 };
      for (let frame = 0; frame < hz; frame++) {
        const next = stepCommentSpring(state.position, state.velocity, 300, 1 / hz);
        expect(next.position).toBeGreaterThanOrEqual(state.position);
        expect(next.position).toBeLessThanOrEqual(300);
        state = next;
      }
      expect(state.position).toBeCloseTo(300, 1);
      return state;
    };
    expect(run(60).position).toBeCloseTo(run(144).position, 8);
  });
});
