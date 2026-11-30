import type { SkinFiles, TextureRef } from "./assets";
import type { SkinIni } from "./ini";
import { scoreFont, type SkinFont } from "./maniaAssets";
import type { ManiaGrade } from "./results";

/**
 * osu!stable's ranking screen for osu!mania, laid out as stable's Ranking.cs
 * places it. Coordinates come from osu!lazer's port of that screen
 * (LegacySkin's Results layout and LegacyRankingPanel), which cites stable's
 * source line by line; they are stable's 640x480 positions times 1.6, so they
 * read as pixels of a 768-tall screen, the space skin art is drawn for. The
 * wiki's Interface page lists the same numbers (ranking-panel at (0,102),
 * ranking-graph at (256,608), ...).
 *
 * x is measured from the left edge unless `fromRight` is set; y from the top.
 * Every sprite is drawn at its own size (`@2x` art at half its pixels).
 */

export type RankingAnchor = "topLeft" | "topRight" | "centre" | "centreRight" | "bottomLeft";

export type RankingSprite = {
  x: number;
  y: number;
  fromRight?: boolean;
  anchor: RankingAnchor;
  /** Final scale of the sprite. */
  scale: number;
};

export type RankingJudgementRow = {
  /** Which count it shows. */
  count: "max" | "300" | "200" | "100" | "50" | "miss";
  /** The image: always the root `mania-hitX`, never skin.ini's Hit paths. */
  image: string;
  sprite: RankingSprite;
  /** The `123x` text's top-left. */
  text: { x: number; y: number; scale: number };
  /** RGB tint, where lazer's port applies one. */
  tint?: [number, number, number];
};

export type RankingLayout = {
  /** Skin version above 1.0 moves the panel down (wiki: "generally shifted down"). */
  newLayout: boolean;
  header: { height: number };
  title: { x: number; y: number; size: number };
  creator: { x: number; y: number; size: number };
  playedBy: { x: number; y: number; size: number };
  rankingTitle: RankingSprite;
  panel: RankingSprite;
  score: { x: number; y: number; scale: number; spacing: number };
  judgements: RankingJudgementRow[];
  maxCombo: { sprite: RankingSprite; text: { x: number; y: number; scale: number } };
  accuracy: { sprite: RankingSprite; text: { x: number; y: number; scale: number } };
  graph: RankingSprite & {
    /** The line's box inside the graph image. */
    area: { x: number; y: number; width: number; height: number };
    lineWidth: number;
  };
  perfect: RankingSprite;
  grade: RankingSprite;
  retry: RankingSprite;
  /** Where a playback rate other than 1x is noted (stable's mod icons sit here). */
  mods: { x: number; y: number };
  back: RankingSprite;
};

const K = 1.6;

export function rankingLayout(version: number): RankingLayout {
  const newLayout = version > 1;
  const baseline = newLayout ? 64 : 46;
  const row4Offset = newLayout ? 20 : 8;
  const imgX1 = 40;
  const imgX2 = 240;
  const textX1 = 80;
  const textX2 = 280;
  const row1 = 160;
  const row2 = 220;
  const row3 = 280;
  const row4 = 320;
  // Counts sit right of and above their image (RankingElement.cs).
  const textOffset = { x: 40 * K, y: (newLayout ? -16 : -25) * K };
  const element = (
    count: RankingJudgementRow["count"],
    image: string,
    x: number,
    y: number,
    tint?: [number, number, number],
  ): RankingJudgementRow => ({
    count,
    image,
    sprite: { x: x * K, y: y * K, anchor: "centre", scale: 0.5 },
    text: { x: x * K + textOffset.x, y: y * K + textOffset.y, scale: 1.12 },
    tint,
  });
  return {
    newLayout,
    header: { height: 60 * K },
    title: { x: 0, y: 0, size: 22 * K },
    creator: { x: 1 * K, y: 20 * K, size: 16 * K },
    playedBy: { x: 1 * K, y: 34 * K, size: 16 * K },
    rankingTitle: { x: 20 * K, y: 0, fromRight: true, anchor: "topRight", scale: 1 },
    panel: { x: 0, y: baseline * K, anchor: "topLeft", scale: 1 },
    score: { x: 220 * K, y: 94 * K, scale: newLayout ? 1.3 : 1.05, spacing: newLayout ? 2 : 0 },
    judgements: [
      element("300", "mania-hit300", imgX1, row1),
      element("200", "mania-hit200", imgX1, row2),
      // lazer's port tints the mania 50 light blue.
      element("50", "mania-hit50", imgX1, row3, [173, 216, 230]),
      element("max", "mania-hit300g", imgX2, row1),
      element("100", "mania-hit100", imgX2, row2),
      element("miss", "mania-hit0", imgX2, row3),
    ],
    maxCombo: {
      sprite: { x: (imgX1 - 35) * K, y: (row4 - row4Offset) * K, anchor: "topLeft", scale: 1 },
      text: { x: (textX1 - 65) * K, y: (row4 + 10) * K, scale: 1.12 },
    },
    accuracy: {
      sprite: { x: (imgX2 - 58) * K, y: (row4 - row4Offset) * K, anchor: "topLeft", scale: 1 },
      text: { x: (textX2 - 86) * K, y: (row4 + 10) * K, scale: 1.12 },
    },
    graph: {
      x: 160 * K,
      y: (newLayout ? 380 : 360) * K,
      anchor: "topLeft",
      scale: 1,
      area: {
        x: (newLayout ? 5 : 10) * K,
        y: (newLayout ? 5 : 10) * K,
        width: 186 * K,
        height: 86 * K,
      },
      lineWidth: 6,
    },
    perfect: { x: (newLayout ? 260 : 200) * K, y: 430 * K, anchor: "centre", scale: 1 },
    grade: { x: 120 * K, y: (newLayout ? 200 : 170) * K, fromRight: true, anchor: "centre", scale: 1 },
    retry: { x: 0, y: 360 * K, fromRight: true, anchor: "centreRight", scale: 1 },
    mods: { x: 20 * K, y: 260 * K },
    back: { x: 0, y: 0, anchor: "bottomLeft", scale: 1 },
  };
}

/** The images a ranking screen uses, resolved the ranking screen's way (still image first). */
export type RankingAssets = {
  panel: TextureRef | null;
  title: TextureRef | null;
  grades: Record<ManiaGrade, TextureRef | null>;
  judgements: Record<RankingJudgementRow["count"], TextureRef | null>;
  maxCombo: TextureRef | null;
  accuracy: TextureRef | null;
  graph: TextureRef | null;
  perfect: TextureRef | null;
  retry: TextureRef | null;
  back: TextureRef[];
  font: SkinFont;
};

export function resolveRankingAssets(ini: SkinIni, files: SkinFiles, version: number): RankingAssets {
  const layout = rankingLayout(version);
  const judgements = {} as RankingAssets["judgements"];
  for (const row of layout.judgements) judgements[row.count] = files.staticFirst(row.image);
  const grades = {} as RankingAssets["grades"];
  for (const grade of ["X", "S", "A", "B", "C", "D"] as const) {
    grades[grade] = files.texture(`ranking-${grade}`);
  }
  return {
    panel: files.texture("ranking-panel"),
    title: files.texture("ranking-title"),
    grades,
    judgements,
    // "Can be animated, but only the zeroth frame will be used."
    maxCombo: files.staticFirst("ranking-maxcombo"),
    accuracy: files.staticFirst("ranking-accuracy"),
    graph: files.texture("ranking-graph"),
    perfect: files.staticFirst("ranking-perfect"),
    // A skinned ranking-retry wins over pause-retry (Interface wiki).
    retry: files.texture("ranking-retry") ?? files.texture("pause-retry"),
    back: files.animation("menu-back"),
    font: scoreFont(ini, files),
  };
}

export function rankingTextureRefs(assets: RankingAssets): TextureRef[] {
  const refs: (TextureRef | null)[] = [
    assets.panel,
    assets.title,
    ...Object.values(assets.grades),
    ...Object.values(assets.judgements),
    assets.maxCombo,
    assets.accuracy,
    assets.graph,
    assets.perfect,
    assets.retry,
    ...assets.back,
    ...assets.font.glyphs.values(),
  ];
  return refs.filter((r): r is TextureRef => r !== null);
}

/** Top-left of a sprite of this drawn size at this anchor. */
export function anchoredBox(
  sprite: RankingSprite,
  width: number,
  height: number,
  unit: number,
  viewWidth: number,
  viewHeight: number,
): { x: number; y: number } {
  const x = sprite.fromRight ? viewWidth - sprite.x * unit : sprite.x * unit;
  const y = sprite.anchor === "bottomLeft" ? viewHeight - sprite.y * unit : sprite.y * unit;
  switch (sprite.anchor) {
    case "topLeft":
      return { x, y };
    case "topRight":
      return { x: x - width, y };
    case "centre":
      return { x: x - width / 2, y: y - height / 2 };
    case "centreRight":
      return { x: x - width, y: y - height / 2 };
    case "bottomLeft":
      return { x, y: y - height };
  }
}
