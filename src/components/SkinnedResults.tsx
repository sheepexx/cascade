import { useEffect, useMemo, useRef, useState } from "react";
import type { LoadedSkin } from "../types";
import type { PlaytestState } from "../lib/playtestJudgements";
import { judgementCount } from "../lib/playtestScoring";
import { FONT_STACK } from "../lib/fontStack";
import { reduceMotion } from "../lib/performanceMode";
import { useT } from "../lib/i18n";
import type { HealthPoint } from "../lib/skin/health";
import {
  healthGraphPoints,
  isPerfectRun,
  maniaGrade,
  rankingAccuracyText,
  rankingScoreText,
  type ManiaGrade,
} from "../lib/skin/results";
import {
  anchoredBox,
  rankingLayout,
  rankingTextureRefs,
  resolveRankingAssets,
  type RankingSprite,
} from "../lib/skin/ranking";
import { drawFontLayout, layoutFontText } from "../lib/skin/fontText";
import { drawTexture, type SkinTexture } from "../lib/skin/textures";

/**
 * The end of a run, as osu!stable's osu!mania ranking screen shows it with
 * the skin in use: ranking-panel with the score rolling in, the six
 * judgement counts beside the skin's root mania-hit images, max combo and
 * accuracy, the health graph, ranking-perfect for a full combo, the grade,
 * and ranking-retry. Every number is the run's own.
 *
 * There is no replay or online ranking button: Cascade has neither, so
 * showing them would promise something that does not exist.
 */

type Props = {
  skin: LoadedSkin;
  state: PlaytestState;
  healthHistory: readonly HealthPoint[];
  beatmap: { artist: string; title: string; difficulty: string; creator: string };
  player: string | null;
  backgroundUrl: string | null;
  rate: number;
  onRetry: () => void;
  onBack: () => void;
};

const ELEMENT_MS = 300;
const TEXT_DELAY_MS = 200;
const DIGIT_REVEAL_MS = 500;
const GRAPH_REVEAL_MS = 4000;
const GRADE_IN_MS = 1000;
const GRADE_FLASH_MS = 2400;

const GRADE_COLOURS: Record<ManiaGrade, string> = {
  X: "#ffd84a",
  S: "#ffd84a",
  A: "#7fe06a",
  B: "#5bb5ff",
  C: "#c48cff",
  D: "#ff6a6a",
};

function easeIn(t: number) {
  return t * t;
}
function easeOut(t: number) {
  return 1 - (1 - t) * (1 - t);
}
function clamp01(t: number) {
  return Math.max(0, Math.min(1, t));
}

type Rect = { x: number; y: number; w: number; h: number };

export function SkinnedResults({
  skin,
  state,
  healthHistory,
  beatmap,
  player,
  backgroundUrl,
  rate,
  onRetry,
  onBack,
}: Props) {
  const t = useT();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [hover, setHover] = useState<"retry" | "back" | null>(null);
  const startRef = useRef(0);
  const bgRef = useRef<HTMLImageElement | null>(null);
  const [bgLoaded, setBgLoaded] = useState(0);

  const layout = useMemo(() => rankingLayout(skin.version), [skin.version]);
  const assets = useMemo(
    () => resolveRankingAssets(skin.ini, skin.files, skin.version),
    [skin],
  );
  const judged = state.judgedCount ?? judgementCount(state.judgements);
  const grade = maniaGrade(state.judgements, state.accuracy);
  const perfect = isPerfectRun(state.judgements, state.maxCombo, judged);
  const graph = useMemo(() => healthGraphPoints(healthHistory), [healthHistory]);
  // When the run finished, as the ranking screen prints it.
  const playedAt = useMemo(() => new Date().toLocaleString(), []);

  useEffect(() => {
    let cancelled = false;
    void skin.textures.loadAll(rankingTextureRefs(assets)).then(() => {
      if (cancelled) return;
      startRef.current = performance.now();
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [assets, skin.textures]);

  useEffect(() => {
    bgRef.current = null;
    if (!backgroundUrl) return;
    const img = new Image();
    img.onload = () => {
      bgRef.current = img;
      setBgLoaded((n) => n + 1);
    };
    img.src = backgroundUrl;
  }, [backgroundUrl]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const width = wrap.clientWidth;
      const height = wrap.clientHeight;
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onBack();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onBack]);

  // The clickable areas, from the art's own size.
  const unit = size.height / 768;
  const buttons = useMemo((): { retry: Rect; back: Rect } | null => {
    if (!ready || !size.width || !size.height) return null;
    const retryTex = skin.textures.get(assets.retry);
    const rw = retryTex ? retryTex.width * unit : 180 * unit;
    const rh = retryTex ? retryTex.height * unit : 56 * unit;
    const retryAt = anchoredBox(layout.retry, rw, rh, unit, size.width, size.height);
    const backTex = skin.textures.get(assets.back[0]);
    const bw = backTex ? backTex.width * unit : 150 * unit;
    const bh = backTex ? backTex.height * unit : 56 * unit;
    const backAt = anchoredBox(layout.back, bw, bh, unit, size.width, size.height);
    return {
      retry: { x: retryAt.x, y: retryAt.y, w: rw, h: rh },
      back: { x: backAt.x, y: backAt.y, w: bw, h: bh },
    };
  }, [ready, size, unit, assets, layout, skin.textures]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ready || !size.width || !size.height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size.width * dpr);
    canvas.height = Math.floor(size.height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = reduceMotion();
    let raf = 0;
    const tex = (ref: Parameters<typeof skin.textures.get>[0]): SkinTexture | null =>
      skin.textures.get(ref);

    const sprite = (
      texture: SkinTexture | null,
      place: RankingSprite,
      scale: number,
      alpha: number,
      tint?: [number, number, number],
    ) => {
      if (!texture || alpha <= 0) return null;
      const w = texture.width * unit * scale;
      const h = texture.height * unit * scale;
      const at = anchoredBox(place, w, h, unit, size.width, size.height);
      ctx.save();
      ctx.globalAlpha = alpha;
      drawTexture(
        ctx,
        texture,
        at.x,
        at.y,
        w,
        h,
        tint ? skin.textures.tinted(texture, tint[0], tint[1], tint[2]) : undefined,
      );
      ctx.restore();
      return { ...at, w, h };
    };

    const text = (
      value: string,
      x: number,
      y: number,
      scale: number,
      alpha: number,
      options: { fixedWidth?: boolean; spacing?: number; centre?: boolean } = {},
    ) => {
      if (alpha <= 0) return;
      const laid = layoutFontText(skin.textures, assets.font, value, options);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (laid) {
        const w = laid.width * unit * scale;
        const h = laid.height * unit * scale;
        drawFontLayout(ctx, laid, options.centre ? x - w / 2 : x, options.centre ? y - h / 2 : y, unit * scale);
      } else {
        // The skin has no glyph for this: plain text where its digits would be.
        ctx.fillStyle = "#fff";
        ctx.font = `700 ${Math.round(34 * unit * scale)}px ${FONT_STACK}`;
        ctx.textBaseline = options.centre ? "middle" : "top";
        ctx.textAlign = options.centre ? "center" : "left";
        ctx.fillText(value, x, y);
      }
      ctx.restore();
    };

    const frame = () => {
      const elapsed = reduced ? Infinity : performance.now() - startRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.width, size.height);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, size.width, size.height);

      // The map's background, dimmed.
      const bg = bgRef.current;
      if (bg && bg.naturalWidth > 0) {
        const r = Math.max(size.width / bg.naturalWidth, size.height / bg.naturalHeight);
        const w = bg.naturalWidth * r;
        const h = bg.naturalHeight * r;
        ctx.globalAlpha = 0.5;
        ctx.drawImage(bg, (size.width - w) / 2, (size.height - h) / 2, w, h);
        ctx.globalAlpha = 1;
      }

      // The panel and the score rolling in a digit at a time.
      sprite(tex(assets.panel), layout.panel, 1, 1);
      const scoreText = rankingScoreText(state.score);
      const digits = Math.floor(elapsed / DIGIT_REVEAL_MS);
      let shown = scoreText;
      if (digits < scoreText.length) {
        shown = "";
        for (let i = 0; i < scoreText.length; i++) {
          shown += i < digits ? scoreText[i] : String(Math.floor(Math.random() * 10));
        }
      }
      text(shown, layout.score.x * unit, layout.score.y * unit, layout.score.scale, 1, {
        fixedWidth: true,
        spacing: layout.score.spacing,
        centre: true,
      });

      // Judgement counts, then max combo and accuracy, one after another.
      let start = 0;
      const element = (
        texture: SkinTexture | null,
        place: RankingSprite,
        initialScale: number,
        finalScale: number,
        value: string,
        textAt: { x: number; y: number; scale: number },
        fallback: string,
        tint?: [number, number, number],
      ) => {
        const local = elapsed - start;
        start += ELEMENT_MS;
        const p = clamp01(local / ELEMENT_MS);
        const scale = initialScale + (finalScale - initialScale) * easeIn(p);
        const drawn = sprite(texture, place, scale, easeIn(p), tint);
        if (!drawn && p > 0) {
          ctx.save();
          ctx.globalAlpha = easeIn(p);
          ctx.fillStyle = "#fff";
          ctx.font = `800 ${Math.round(26 * unit)}px ${FONT_STACK}`;
          ctx.textAlign = place.anchor === "centre" ? "center" : "left";
          ctx.textBaseline = place.anchor === "centre" ? "middle" : "top";
          ctx.fillText(fallback, place.x * unit, place.y * unit);
          ctx.restore();
        }
        const tp = clamp01((local - TEXT_DELAY_MS) / ELEMENT_MS);
        const slide = (1 - easeOut(tp)) * 40 * 1.6 * unit;
        text(value, textAt.x * unit - slide, textAt.y * unit, textAt.scale, easeOut(tp));
      };
      const labels: Record<string, string> = { max: "MAX", "300": "300", "200": "200", "100": "100", "50": "50", miss: "MISS" };
      for (const row of layout.judgements) {
        element(
          tex(assets.judgements[row.count]),
          row.sprite,
          1,
          row.sprite.scale,
          `${state.judgements[row.count]}x`,
          row.text,
          labels[row.count],
          row.tint,
        );
      }
      element(tex(assets.maxCombo), layout.maxCombo.sprite, 1, 1, `${state.maxCombo}x`, layout.maxCombo.text, "");
      element(tex(assets.accuracy), layout.accuracy.sprite, 1, 1, rankingAccuracyText(state.accuracy), layout.accuracy.text, "");
      const groupOneAt = start;

      // The health graph draws itself left to right.
      const graphTex = tex(assets.graph);
      const graphBox = sprite(graphTex, layout.graph, 1, 1);
      if (graph.length > 1) {
        const ox = (graphBox?.x ?? layout.graph.x * unit) + layout.graph.area.x * unit;
        const oy = (graphBox?.y ?? layout.graph.y * unit) + layout.graph.area.y * unit;
        const gw = layout.graph.area.width * unit;
        const gh = layout.graph.area.height * unit;
        const reveal = clamp01(elapsed / GRAPH_REVEAL_MS);
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox - 4 * unit, oy - 4 * unit, gw * reveal + 8 * unit, gh + 8 * unit);
        ctx.clip();
        ctx.lineWidth = Math.max(1, (layout.graph.lineWidth / 2) * unit);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        // stable colours each segment by the health it ends on.
        for (let i = 1; i < graph.length; i++) {
          const a = graph[i - 1];
          const b = graph[i];
          ctx.strokeStyle = b.health < 0.5 ? "rgb(255, 0, 0)" : "rgb(154, 205, 50)";
          ctx.beginPath();
          ctx.moveTo(ox + a.x * gw, oy + a.y * gh);
          ctx.lineTo(ox + b.x * gw, oy + b.y * gh);
          ctx.stroke();
        }
        ctx.restore();
      }

      // The grade and the full-combo mark, once the counts are in.
      const gradeLocal = elapsed - groupOneAt;
      const gradeTex = tex(assets.grades[grade]);
      if (gradeLocal > 0) {
        const p = clamp01(gradeLocal / GRADE_IN_MS);
        const scale = 2 - easeIn(p);
        if (gradeTex) {
          sprite(gradeTex, layout.grade, scale, easeIn(p));
          // Grades above C flash once they land.
          const flash = gradeLocal - GRADE_IN_MS;
          if (grade !== "C" && grade !== "D" && flash > 0 && flash < GRADE_FLASH_MS) {
            const fp = easeOut(flash / GRADE_FLASH_MS);
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            sprite(gradeTex, layout.grade, 1 + 0.05 * fp, 1 - fp);
            ctx.restore();
          }
        } else {
          const cx = size.width - layout.grade.x * unit;
          const cy = layout.grade.y * unit;
          ctx.save();
          ctx.globalAlpha = easeIn(p);
          ctx.fillStyle = GRADE_COLOURS[grade];
          ctx.font = `900 ${Math.round(260 * unit * scale)}px ${FONT_STACK}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(grade === "X" ? "SS" : grade, cx, cy);
          ctx.restore();
        }
        if (perfect) {
          const pp = clamp01(gradeLocal / ELEMENT_MS);
          sprite(tex(assets.perfect), layout.perfect, 1.1 - 0.1 * easeOut(pp), easeOut(pp));
        }
      }

      // ranking-title, over everything in the top-right corner.
      ctx.fillStyle = "rgba(0, 0, 0, 0.8)";
      ctx.fillRect(0, 0, size.width, layout.header.height * unit);
      sprite(tex(assets.title), layout.rankingTitle, 1, 1);
      ctx.fillStyle = "#fff";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = `500 ${Math.round(layout.title.size * unit)}px ${FONT_STACK}`;
      ctx.fillText(
        `${beatmap.artist} - ${beatmap.title} [${beatmap.difficulty}]`,
        layout.title.x * unit + 4 * unit,
        layout.title.y * unit + 2 * unit,
      );
      ctx.font = `400 ${Math.round(layout.creator.size * unit)}px ${FONT_STACK}`;
      ctx.fillText(t("results.beatmapBy", { creator: beatmap.creator }), layout.creator.x * unit + 4 * unit, layout.creator.y * unit + 4 * unit);
      const date = playedAt;
      ctx.fillText(
        player ? t("results.playedBy", { player, date }) : t("results.playedOn", { date }),
        layout.playedBy.x * unit + 4 * unit,
        layout.playedBy.y * unit + 4 * unit,
      );

      // A rate other than 1x: stable would show a mod icon here.
      if (rate !== 1) {
        ctx.font = `700 ${Math.round(26 * unit)}px ${FONT_STACK}`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(t("results.rate", { rate: String(rate) }), size.width - layout.mods.x * unit, layout.mods.y * unit);
      }

      // Retry and back, dimmed until pointed at.
      const retryTex = tex(assets.retry);
      if (buttons) {
        if (retryTex) sprite(retryTex, layout.retry, 1, hover === "retry" ? 1 : 0.7);
        else {
          const r = buttons.retry;
          ctx.fillStyle = hover === "retry" ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.7)";
          ctx.font = `700 ${Math.round(30 * unit)}px ${FONT_STACK}`;
          ctx.textAlign = "right";
          ctx.textBaseline = "middle";
          ctx.fillText(t("common.retry"), r.x + r.w - 16 * unit, r.y + r.h / 2);
        }
        const backFrames = assets.back;
        const backTex = backFrames.length
          ? tex(backFrames[Math.floor((reduced ? 0 : performance.now()) / (1000 / 60)) % backFrames.length])
          : null;
        if (backTex) sprite(backTex, layout.back, 1, hover === "back" ? 1 : 0.85);
        else {
          const b = buttons.back;
          ctx.fillStyle = hover === "back" ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.7)";
          ctx.font = `700 ${Math.round(30 * unit)}px ${FONT_STACK}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(`« ${t("results.back")}`, b.x + 16 * unit, b.y + b.h / 2);
        }
      }

      const animating = elapsed < groupOneAt + GRADE_IN_MS + GRADE_FLASH_MS + 100 || assets.back.length > 1;
      if (animating) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [ready, size, unit, assets, layout, state, grade, perfect, graph, beatmap, player, rate, hover, buttons, bgLoaded, skin, t, playedAt]);

  const buttonStyle = (r: Rect) => ({ left: r.x, top: r.y, width: r.w, height: r.h });
  return (
    <div ref={wrapRef} className="pointer-events-auto absolute inset-0 z-40 bg-black" data-testid="skinned-results">
      <canvas ref={canvasRef} className="results-enter absolute inset-0 h-full w-full" aria-hidden />
      <div className="results-flash pointer-events-none absolute inset-0 bg-white" aria-hidden />
      <p className="sr-only">
        {t("results.summary", {
          score: state.score.toLocaleString(),
          accuracy: rankingAccuracyText(state.accuracy),
          combo: state.maxCombo,
          grade: grade === "X" ? "SS" : grade,
        })}
      </p>
      {buttons && (
        <>
          <button
            type="button"
            aria-label={t("common.retry")}
            onClick={onRetry}
            onMouseEnter={() => setHover("retry")}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover("retry")}
            onBlur={() => setHover(null)}
            className="absolute rounded-sm bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            style={buttonStyle(buttons.retry)}
          />
          <button
            type="button"
            aria-label={t("playtest.returnToEditor")}
            onClick={onBack}
            onMouseEnter={() => setHover("back")}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover("back")}
            onBlur={() => setHover(null)}
            className="absolute rounded-sm bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            style={buttonStyle(buttons.back)}
          />
        </>
      )}
    </div>
  );
}
