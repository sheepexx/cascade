import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useLocale } from "../lib/i18n";
import { MOTION } from "../lib/motion";
import { msdSkillsetLabel } from "../lib/msd/display";
import {
  SKILLSET_GRAPH_KEYS,
  type SkillsetGraphKey,
  type SkillsetPoint,
} from "../lib/msd/minacalc";
import {
  graphMatrix,
  hexRgb,
  mixRgb,
  monotonePath,
  sampleAt,
  starSamples,
  starsAt,
  type Rgb,
} from "../lib/difficultyGraph";
import { reduceMotion } from "../lib/performanceMode";
import { starColor, starColorRgb, starTextOn, type StarTimeline } from "../lib/starRating";
import { ChevronDownIcon, GraphModeIcon } from "./ui/Icons";
import { RollingNumber } from "./ui/RollingNumber";
import type { DockEdge } from "../lib/editorDock";
import {
  SKILLSET_BARS_HEIGHT,
  SKILLSET_HEADER_HEIGHT,
  SKILLSET_VERTICAL_WIDTH,
} from "../lib/skillsetGraphSize";

/**
 * One colour per skillset, always in this order, so a skillset keeps its colour
 * whichever ones a song happens to contain. The six steps pass the categorical
 * palette checks (lightness band, chroma, colourblind separation, contrast) on
 * the timeline's dark surface; the legend and tooltip name them too, so colour
 * is never the only cue.
 */
const SKILLSET_COLOURS: Record<SkillsetGraphKey, string> = {
  stream: "#3987e5",
  jumpstream: "#d95926",
  handstream: "#199e70",
  jackspeed: "#c98500",
  chordjack: "#d55181",
  technical: "#008300",
};
const SKILLSET_RGB = Object.fromEntries(
  SKILLSET_GRAPH_KEYS.map((key) => [key, hexRgb(SKILLSET_COLOURS[key])]),
) as Record<SkillsetGraphKey, Rgb>;

const HEADER_HEIGHT = SKILLSET_HEADER_HEIGHT;
const BARS_HEIGHT = SKILLSET_BARS_HEIGHT;
const GAP_PX = 2;

export type DifficultyGraphMode = "msd" | "stars";

type Props = {
  /** False plays the exit sweep, then the strip unmounts. */
  open: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  points: SkillsetPoint[] | null;
  /** Song length in ms, the same span the bottom timeline draws. */
  duration: number;
  keyCount: number;
  supported: boolean;
  onSeek: (ms: number) => void;
  /** Which graph shows: the MSD skillsets as bars, or osu!'s star rating as a line. */
  mode: DifficultyGraphMode;
  onModeChange: (mode: DifficultyGraphMode) => void;
  /** osu!'s star rating across the song. */
  stars: StarTimeline | null;
  /** Nobody has swapped yet: the swap pill draws a little attention to itself. */
  swapHint?: boolean;
  /** Placed by the editor's panel layout, which sizes and animates it. */
  docked?: boolean;
  /**
   * The editor edge it sits on. Bars always grow toward the playfield; on the
   * left and right edges time runs with the playfield.
   */
  edge?: DockEdge;
  /** The playfield scrolls up, so later times sit lower. */
  upscroll?: boolean;
};

function dominant(point: SkillsetPoint): SkillsetGraphKey {
  let best: SkillsetGraphKey = SKILLSET_GRAPH_KEYS[0];
  for (const key of SKILLSET_GRAPH_KEYS) {
    if (point.values[key] > point.values[best]) best = key;
  }
  return best;
}

const formatTime = (sec: number): string => {
  const whole = Math.max(0, Math.floor(sec));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

const twoDecimals = (value: number) => value.toFixed(2);

/** A share of the rating as a percentage. Below the hardest few dozen sections it rounds away, so tiny shares say so. */
function formatShare(share: number, locale: string): string {
  const percent = share * 100;
  const format = (value: number) =>
    value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return percent > 0 && percent < 0.05 ? `<${format(0.1)}` : format(percent);
}

// --- the swap between the graphs ---------------------------------------------
//
// One number runs from 0 (skillset bars) to 1 (star rating line). On its way
// the bars close their gaps and take the height and colour of the star curve
// above them, so they become a stepped copy of it; then they dissolve into
// the smooth line. Going back runs the same frames in reverse.

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smoothstep = (from: number, to: number, value: number) => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
/** How far the bars have taken the star curve's shape and colour. */
const shapeAt = (p: number) => smoothstep(0, 0.62, p);
const barsOpacityAt = (p: number) => 1 - smoothstep(0.5, 0.9, p);
const lineOpacityAt = (p: number) => smoothstep(0.4, 0.88, p);

/**
 * A critically damped spring: no overshoot, most of the way there in under
 * half a second, and a swap back halfway through carries on from where and
 * how fast the graph is already moving.
 */
const SPRING_STIFFNESS = 110;
const SPRING_DAMPING = 2 * Math.sqrt(SPRING_STIFFNESS);
const SPRING_STEP = 1 / 240;

type Bar = {
  key: SkillsetGraphKey;
  /** Start along the time axis, before the gap. */
  a: number;
  w: number;
  /** Its MSD height, and the star curve's height over its middle. */
  v: number;
  starV: number;
  rgb: Rgb;
  starRgb: Rgb;
  index: number;
};

function barShape(bar: Bar, p: number) {
  const s = shapeAt(p);
  return {
    x: bar.a + (GAP_PX / 2) * (1 - s),
    width: bar.w + GAP_PX * s,
    height: bar.v + (bar.starV - bar.v) * s,
    rx: Math.min(2, bar.w / 2) * (1 - s),
    fill: mixRgb(bar.rgb, bar.starRgb, s),
  };
}

/**
 * Sweeps up out of the top of the bottom timeline when switched on and back
 * down when switched off, on the editor's shared motion timings. Minimising
 * folds it to its header row the same way.
 */
export function SkillsetGraph({ open, ...props }: Props) {
  if (props.docked) return <SkillsetStrip {...props} />;
  return <SweepingSkillsetGraph open={open} {...props} />;
}

function SweepingSkillsetGraph({ open, ...props }: Props) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      // One frame at zero height gives the sweep somewhere to start from.
      let second = 0;
      const first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => setShown(true));
      });
      return () => {
        cancelAnimationFrame(first);
        cancelAnimationFrame(second);
      };
    }
    setShown(false);
    const timer = window.setTimeout(() => setMounted(false), MOTION.exit);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!mounted) return null;
  const height = !shown
    ? 0
    : props.collapsed
      ? HEADER_HEIGHT
      : HEADER_HEIGHT + BARS_HEIGHT;
  return (
    <div
      className="overflow-hidden motion-reduce:!transition-none"
      style={{
        height,
        transition:
          shown || !open
            ? open
              ? "height var(--motion-enter) var(--ease-emphasized)"
              : "height var(--motion-exit) cubic-bezier(0.55, 0, 1, 0.45)"
            : "none",
      }}
    >
      <SkillsetStrip {...props} />
    </div>
  );
}

/** Two labels in one place; the shown one rolls in as the other rolls out. */
function SwapLabels({
  mode,
  msd,
  stars,
  className = "",
  itemClassName = "gap-2.5",
}: {
  mode: DifficultyGraphMode;
  msd: ReactNode;
  stars: ReactNode;
  className?: string;
  itemClassName?: string;
}) {
  return (
    <span className={`grid items-center ${className}`}>
      <span
        className={`graph-swap-item flex items-center [grid-area:1/1] ${itemClassName}`}
        data-state={mode === "msd" ? "active" : "before"}
        aria-hidden={mode !== "msd"}
      >
        {msd}
      </span>
      <span
        className={`graph-swap-item flex items-center [grid-area:1/1] ${itemClassName}`}
        data-state={mode === "stars" ? "active" : "after"}
        aria-hidden={mode !== "stars"}
      >
        {stars}
      </span>
    </span>
  );
}

function SkillsetStrip({
  collapsed,
  onToggleCollapsed,
  points,
  duration,
  keyCount,
  supported,
  onSeek,
  mode,
  onModeChange,
  stars,
  swapHint = false,
  docked = false,
  edge = "bottom",
  upscroll = false,
}: Omit<Props, "open">) {
  const vertical = edge === "left" || edge === "right";
  const { t, locale } = useLocale();
  const id = `graph-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const barsRef = useRef<HTMLDivElement | null>(null);
  // Along the time axis: the strip's width, or its height when vertical.
  const [length, setLength] = useState(0);
  // Across it, for vertical bars anchored to the outer side.
  const [cross, setCross] = useState<number>(SKILLSET_VERTICAL_WIDTH.open);
  const [hover, setHover] = useState<{ index: number; x: number } | null>(null);

  useEffect(() => {
    const el = barsRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      setLength(vertical ? entry.contentRect.height : entry.contentRect.width);
      if (vertical) setCross(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [vertical, collapsed]);

  useEffect(() => {
    if (collapsed) setHover(null);
  }, [collapsed]);

  /** How far difficulty can reach across the strip. */
  const span = vertical
    ? Math.min(cross, SKILLSET_VERTICAL_WIDTH.open) - 10
    : BARS_HEIGHT - 4;

  const samples = useMemo(
    () => (stars ? starSamples(stars, duration / 1000, length) : []),
    [stars, duration, length],
  );
  /** The star rating at the top of the strip, with a little headroom. */
  const starTop = useMemo(() => {
    let top = Math.max(0.5, stars?.stars ?? 0);
    for (const sample of samples) top = Math.max(top, sample.stars);
    return top * 1.1;
  }, [samples, stars]);
  const vOf = useCallback((value: number) => (value / starTop) * span, [starTop, span]);

  const bars = useMemo<Bar[]>(() => {
    if (!points?.length || duration <= 0 || length <= 0) return [];
    const peak = Math.max(10, ...points.map((point) => point.values[dominant(point)]));
    const scale = length / (duration / 1000);
    return (
      points
        .map((point, index) => {
          const key = dominant(point);
          const a = point.startSec * scale;
          const w = Math.max(
            1,
            Math.min(length - a, (point.endSec - point.startSec) * scale) - GAP_PX,
          );
          const middle = starsAt(samples, a + (w + GAP_PX) / 2);
          return {
            key,
            a,
            w,
            v: Math.max(2, (point.values[key] / peak) * span),
            starV: samples.length ? Math.max(1, vOf(middle)) : 0,
            rgb: SKILLSET_RGB[key],
            starRgb: samples.length ? starColorRgb(middle) : SKILLSET_RGB[key],
            index,
          };
        })
        // Charts can run past the end of the loaded audio; the timeline stops there too.
        .filter((bar) => bar.a < length)
    );
  }, [points, duration, length, span, samples, vOf]);

  const present = useMemo(
    () => SKILLSET_GRAPH_KEYS.filter((key) => bars.some((bar) => bar.key === key)),
    [bars],
  );

  const line = useMemo(() => {
    if (!samples.length) return null;
    const pts = samples.map((sample) => [sample.along, vOf(sample.stars)] as const);
    const d = monotonePath(pts);
    const first = pts[0][0];
    const last = pts[pts.length - 1][0];
    // A colour stop every few pixels is plenty; the colours change slowly.
    const every = Math.max(1, Math.ceil(samples.length / 160));
    const stops = samples
      .filter((_, i) => i % every === 0 || i === samples.length - 1)
      .map((sample) => ({
        offset: length > 0 ? sample.along / length : 0,
        colour: starColor(sample.stars),
      }));
    return { d, area: `${d}L${last},0L${first},0Z`, stops };
  }, [samples, vOf, length]);
  const overallV = stars && stars.stars > 0 ? vOf(stars.stars) : 0;

  // --- swapping --------------------------------------------------------------

  const progress = useRef(mode === "stars" ? 1 : 0);
  const velocity = useRef(0);
  const [moving, setMoving] = useState(false);
  const barEls = useRef<(SVGRectElement | null)[]>([]);
  const barsLayer = useRef<SVGGElement | null>(null);
  const starLayer = useRef<SVGGElement | null>(null);
  const reveal = useRef<SVGRectElement | null>(null);

  // With no bars to turn into the line, it draws itself in from the start.
  const revealAt = (p: number) => (bars.length ? length + 8 : (length + 8) * smoothstep(0.3, 1, p));

  /** Sets one frame of the swap straight on the drawing, without a render. */
  const paint = (p: number) => {
    bars.forEach((bar, i) => {
      const el = barEls.current[i];
      if (!el) return;
      const shape = barShape(bar, p);
      el.setAttribute("x", String(shape.x));
      el.setAttribute("width", String(shape.width));
      el.setAttribute("height", String(shape.height));
      el.setAttribute("rx", String(shape.rx));
      el.setAttribute("fill", shape.fill);
    });
    barsLayer.current?.setAttribute("opacity", String(barsOpacityAt(p)));
    starLayer.current?.setAttribute("opacity", String(lineOpacityAt(p)));
    reveal.current?.setAttribute("width", String(revealAt(p)));
  };
  const paintRef = useRef(paint);
  paintRef.current = paint;

  useEffect(() => {
    const target = mode === "stars" ? 1 : 0;
    if (progress.current === target && velocity.current === 0) return;
    if (reduceMotion()) {
      progress.current = target;
      velocity.current = 0;
      paintRef.current(target);
      setMoving(false);
      return;
    }
    setMoving(true);
    setHover(null);
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      let dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      while (dt > 0) {
        const h = Math.min(SPRING_STEP, dt);
        dt -= h;
        const force = SPRING_STIFFNESS * (target - progress.current) - SPRING_DAMPING * velocity.current;
        velocity.current += force * h;
        progress.current = clamp01(progress.current + velocity.current * h);
      }
      const settled =
        Math.abs(target - progress.current) < 0.0015 && Math.abs(velocity.current) < 0.02;
      if (settled) {
        progress.current = target;
        velocity.current = 0;
      }
      paintRef.current(progress.current);
      if (settled) setMoving(false);
      else frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [mode]);

  // Rendered at wherever the swap is, so a render mid-swap never jumps.
  const p = progress.current;
  const showing: DifficultyGraphMode = p >= 0.5 ? "stars" : "msd";

  // --- pointer ---------------------------------------------------------------

  /** How far along the time axis the pointer is, in px from the start. */
  const alongAt = (clientX: number, clientY: number): number => {
    const rect = barsRef.current?.getBoundingClientRect();
    if (!rect) return -1;
    if (!vertical) return clientX - rect.left;
    return upscroll ? clientY - rect.top : rect.bottom - clientY;
  };

  const secAt = (clientX: number, clientY: number): number => {
    const rect = barsRef.current?.getBoundingClientRect();
    if (!rect || duration <= 0) return -1;
    const along = vertical ? rect.height : rect.width;
    return (alongAt(clientX, clientY) / along) * (duration / 1000);
  };

  const indexAt = (clientX: number, clientY: number): number => {
    const sec = secAt(clientX, clientY);
    if (sec < 0) return -1;
    if (mode === "stars") return sampleAt(samples, sec);
    if (!points?.length) return -1;
    return points.findIndex((point) => sec >= point.startSec && sec < point.endSec);
  };

  const onMove = (e: ReactMouseEvent) => {
    if (collapsed || moving || (mode === "msd" && !supported)) return;
    const index = indexAt(e.clientX, e.clientY);
    setHover(index >= 0 ? { index, x: alongAt(e.clientX, e.clientY) } : null);
  };
  const onClick = (e: ReactMouseEvent) => {
    const index = indexAt(e.clientX, e.clientY);
    if (index < 0) return;
    if (mode === "stars") onSeek(samples[index].startSec * 1000);
    else if (points) onSeek(points[index].startSec * 1000);
  };

  const hoveredPoint = hover && mode === "msd" && points ? points[hover.index] : null;
  const hoveredSample = hover && mode === "stars" ? samples[hover.index] : null;
  const toggleLabel = collapsed ? t("skillsets.show") : t("skillsets.hide");
  const title = mode === "stars" ? t("skillsets.starTitle") : t("skillsets.title");
  const swapLabel = mode === "stars" ? t("skillsets.showSkillsets") : t("skillsets.showStars");
  const overall = stars?.stars ?? 0;

  const tooltip =
    hover &&
    (hoveredPoint || hoveredSample) &&
    barsRef.current &&
    createPortal(
      // Panels clip their children, so the tooltip lives on the page.
      (() => {
        const rect = barsRef.current!.getBoundingClientRect();
        const style: CSSProperties = vertical
          ? {
              left: rect.right + 196 > window.innerWidth ? rect.left - 184 : rect.right + 8,
              top: Math.min(
                window.innerHeight - 150,
                Math.max(8, upscroll ? rect.top + hover.x - 40 : rect.bottom - hover.x - 40),
              ),
            }
          : {
              left: rect.left + Math.min(Math.max(90, hover.x), length - 90),
              top: edge === "top" ? rect.bottom + HEADER_HEIGHT + 6 : rect.top - HEADER_HEIGHT - 6,
            };
        const range = hoveredSample ?? hoveredPoint!;
        return (
          <div
            className={`pointer-events-none fixed z-50 w-44 rounded-lg border border-ink-500/70 bg-ink-900/95 px-2.5 py-1.5 text-[11px] shadow-xl ${
              vertical ? "" : edge === "top" ? "-translate-x-1/2" : "-translate-x-1/2 -translate-y-full"
            }`}
            style={style}
          >
            <div className="mb-1 font-mono text-slate-400">
              {formatTime(range.startSec)} – {formatTime(range.endSec)}
            </div>
            {hoveredSample ? (
              <>
                <div className="flex items-center gap-1.5 text-slate-300">
                  <span className="flex-1">{t("skillsets.starHere")}</span>
                  <StarChip stars={hoveredSample.stars} still />
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-slate-300">
                  <span className="flex-1">{t("skillsets.starOverall")}</span>
                  <StarChip stars={overall} still />
                </div>
                <div className="mt-1 text-slate-400">
                  {t("skillsets.starShare", { share: formatShare(hoveredSample.share, locale) })}
                </div>
              </>
            ) : (
              [...SKILLSET_GRAPH_KEYS]
                .sort((a, b) => hoveredPoint!.values[b] - hoveredPoint!.values[a])
                .map((key) => (
                  <div key={key} className="flex items-center gap-1.5 text-slate-300">
                    <span
                      className="inline-block h-2 w-2 rounded-sm"
                      style={{ background: SKILLSET_COLOURS[key] }}
                    />
                    <span className="flex-1">{msdSkillsetLabel(key, keyCount)}</span>
                    <span className="font-mono text-slate-200">
                      {hoveredPoint!.values[key].toFixed(1)}
                    </span>
                  </div>
                ))
            )}
          </div>
        );
      })(),
      document.body,
    );

  const matrix = graphMatrix(edge, upscroll, length, vertical ? cross : BARS_HEIGHT).join(" ");

  const graph = (
    <svg
      width={vertical ? "100%" : length}
      height={vertical ? length : BARS_HEIGHT}
      className="block cursor-pointer overflow-visible"
    >
      <defs>
        {line && (
          <linearGradient id={`${id}-line`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={length} y2={0}>
            {line.stops.map((stop, i) => (
              <stop key={i} offset={stop.offset} stopColor={stop.colour} />
            ))}
          </linearGradient>
        )}
        <linearGradient id={`${id}-fade`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={span}>
          <stop offset={0} stopColor="white" stopOpacity={0.1} />
          <stop offset={1} stopColor="white" stopOpacity={1} />
        </linearGradient>
        <mask id={`${id}-area`} maskUnits="userSpaceOnUse" x={-4} y={-4} width={length + 8} height={span + 12}>
          <rect x={-4} y={-4} width={length + 8} height={span + 12} fill={`url(#${id}-fade)`} />
        </mask>
        <clipPath id={`${id}-above`} clipPathUnits="userSpaceOnUse">
          <rect x={-4} y={overallV} width={length + 8} height={Math.max(0, span + 8 - overallV)} />
        </clipPath>
        <clipPath id={`${id}-reveal`} clipPathUnits="userSpaceOnUse">
          <rect ref={reveal} x={-4} y={-4} width={revealAt(p)} height={span + 12} />
        </clipPath>
      </defs>
      <g transform={`matrix(${matrix})`}>
        {supported && (
          <g ref={barsLayer} opacity={barsOpacityAt(p)}>
            {bars.map((bar, i) => {
              const shape = barShape(bar, p);
              return (
                <rect
                  key={bar.index}
                  ref={(el) => {
                    barEls.current[i] = el;
                  }}
                  x={shape.x}
                  y={0}
                  width={shape.width}
                  height={shape.height}
                  rx={shape.rx}
                  fill={shape.fill}
                  opacity={hover && mode === "msd" && hover.index !== bar.index ? 0.55 : 0.9}
                />
              );
            })}
          </g>
        )}
        {line && (
          <g ref={starLayer} opacity={lineOpacityAt(p)} clipPath={`url(#${id}-reveal)`}>
            <path d={line.area} fill={`url(#${id}-line)`} fillOpacity={0.24} mask={`url(#${id}-area)`} />
            {overallV > 0 && (
              <>
                {/* What rises above the overall rating is what decides it. */}
                <path
                  d={line.area}
                  fill={`url(#${id}-line)`}
                  fillOpacity={0.4}
                  mask={`url(#${id}-area)`}
                  clipPath={`url(#${id}-above)`}
                />
                <line
                  x1={0}
                  x2={length}
                  y1={overallV}
                  y2={overallV}
                  stroke="white"
                  strokeOpacity={0.35}
                  strokeWidth={1}
                  strokeDasharray="2 3"
                />
              </>
            )}
            {/* A faint halo keeps the darkest star colours visible on the dark strip. */}
            <path d={line.d} fill="none" stroke="white" strokeOpacity={0.16} strokeWidth={3.25} strokeLinecap="round" strokeLinejoin="round" />
            <path d={line.d} fill="none" stroke={`url(#${id}-line)`} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
            {hoveredSample && !moving && (
              <g pointerEvents="none">
                <line
                  x1={hoveredSample.along}
                  x2={hoveredSample.along}
                  y1={0}
                  y2={span + 2}
                  stroke="white"
                  strokeOpacity={0.28}
                  strokeWidth={1}
                />
                <circle
                  cx={hoveredSample.along}
                  cy={vOf(hoveredSample.stars)}
                  r={2.75}
                  fill={starColor(hoveredSample.stars)}
                  stroke="white"
                  strokeWidth={1.25}
                />
              </g>
            )}
          </g>
        )}
      </g>
    </svg>
  );

  const swapPill = (compact: boolean) => (
    <GraphSwapPill
      mode={mode}
      onSwap={() => onModeChange(mode === "stars" ? "msd" : "stars")}
      label={swapLabel}
      stars={overall}
      hint={swapHint}
      compact={compact}
      names={{ msd: t("skillsets.title"), stars: t("skillsets.starTitle") }}
    />
  );

  const graphArea = (inner: ReactNode, className: string, style?: CSSProperties) => (
    <div
      ref={barsRef}
      className={className}
      style={style}
      onMouseMove={onMove}
      onMouseLeave={() => setHover(null)}
      onClick={onClick}
      role="img"
      aria-label={showing === "stars" ? t("skillsets.starGraphLabel") : t("skillsets.graphLabel")}
    >
      {inner}
    </div>
  );

  if (vertical) {
    return (
      <div className="flex h-full w-full select-none flex-col items-stretch bg-ink-900">
        <div className={`flex shrink-0 items-stretch ${collapsed ? "flex-1" : "h-[18px]"}`}>
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-expanded={!collapsed}
            aria-label={toggleLabel}
            title={`${title} · ${toggleLabel}`}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 text-[10px] font-medium text-slate-400 transition duration-[var(--motion-quick)] hover:bg-white/[0.07] hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60 ${
              collapsed ? "flex-col py-2" : ""
            }`}
          >
            <ChevronDownIcon
              className={`h-3 w-3 transition-transform duration-[var(--motion-enter)] ease-[var(--ease-emphasized)] motion-reduce:transition-none ${
                collapsed ? "rotate-90" : "-rotate-90"
              }`}
            />
            {collapsed && <span className="[writing-mode:vertical-rl]">{title}</span>}
          </button>
          {!collapsed && <span className="flex items-center pr-1">{swapPill(true)}</span>}
        </div>
        {!collapsed &&
          graphArea(graph, "relative min-h-0 w-full flex-1")}
        {tooltip}
      </div>
    );
  }

  return (
    <div className={`flex w-full select-none bg-ink-900 ${edge === "top" ? "flex-col-reverse" : "flex-col"} ${docked ? "h-full" : "border-t border-ink-600"}`}>
      <div
        className="flex shrink-0 items-center gap-2.5 overflow-hidden whitespace-nowrap pl-1.5 pr-1 text-[10px] text-slate-400"
        style={{ height: HEADER_HEIGHT }}
      >
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={`${title} · ${toggleLabel}`}
          title={toggleLabel}
          className="flex shrink-0 items-center gap-1 rounded px-1 py-px font-medium text-slate-400 transition duration-[var(--motion-quick)] hover:bg-white/[0.07] hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          <ChevronDownIcon
            className={`h-3 w-3 transition-transform duration-[var(--motion-enter)] ease-[var(--ease-emphasized)] motion-reduce:transition-none ${
              collapsed ? "rotate-180" : ""
            }`}
          />
          <SwapLabels mode={mode} msd={t("skillsets.title")} stars={t("skillsets.starTitle")} />
        </button>
        {/* Beside the title, where the eye already is, so the swap is found. */}
        {swapPill(false)}
        <SwapLabels
          mode={mode}
          className={`min-w-0 flex-1 transition-opacity duration-[var(--motion-quick)] ${
            collapsed ? "opacity-0" : "opacity-100"
          }`}
          msd={
            !supported ? (
              <span className="text-slate-500">{t("skillsets.unsupported")}</span>
            ) : (
              <>
                {present.map((key) => (
                  <span key={key} className="flex items-center gap-1">
                    <span
                      className="inline-block h-2 w-2 rounded-sm"
                      style={{ background: SKILLSET_COLOURS[key] }}
                    />
                    {msdSkillsetLabel(key, keyCount)}
                  </span>
                ))}
                {!points && <span className="text-slate-500">{t("skillsets.rating")}</span>}
              </>
            )
          }
          stars={
            overall > 0 && (
              <span className="flex items-center gap-1.5" title={t("skillsets.starOverall")}>
                <svg width={12} height={2} aria-hidden="true" className="shrink-0">
                  <line x1={0} x2={12} y1={1} y2={1} stroke="white" strokeOpacity={0.55} strokeDasharray="2 2" />
                </svg>
                {t("skillsets.starOverall")}
                <StarChip stars={overall} />
              </span>
            )
          }
        />
      </div>
      {graphArea(graph, "relative w-full shrink-0", { height: BARS_HEIGHT })}
      {tooltip}
    </div>
  );
}

/**
 * A star rating in its own colour, as the difficulty list shows it. A still
 * chip skips the rolling digits, for tooltips that change under the pointer.
 */
function StarChip({ stars, still = false }: { stars: number; still?: boolean }) {
  return (
    <span
      className="shrink-0 whitespace-nowrap rounded-full px-1.5 text-[10px] font-bold leading-[14px] tabular-nums"
      style={{ backgroundColor: starColor(stars), color: starTextOn(stars) }}
    >
      ★ {still ? twoDecimals(stars) : <RollingNumber value={stars} format={twoDecimals} />}
    </span>
  );
}

/** The bars a skillsets pill shows, in three of the skillsets' own colours. */
const PILL_BARS = [
  SKILLSET_COLOURS.stream,
  SKILLSET_COLOURS.jumpstream,
  SKILLSET_COLOURS.handstream,
] as const;
const WHITE: Rgb = [255, 255, 255];
/** osu! shows the darkest ratings in gold, which also reads on the dark strip. */
const GOLD: Rgb = [242, 193, 78];

/** The rating's colour, or gold where that colour would vanish on the dark strip. */
function starAccent(stars: number): Rgb {
  const [r, g, b] = starColorRgb(stars);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.3 ? [r, g, b] : GOLD;
}

const rgba = ([r, g, b]: Rgb, alpha: number) => `rgb(${r} ${g} ${b} / ${alpha})`;

/**
 * Swaps the graph, naming the one it would show: a star rating pill tinted in
 * the difficulty's star colour, or a skillsets pill with coloured bars. Its
 * icon and name roll over to the other one on each swap. Compact, it is just
 * the icon, for the narrow side strips.
 */
function GraphSwapPill({
  mode,
  onSwap,
  label,
  stars,
  hint,
  compact,
  names,
}: {
  mode: DifficultyGraphMode;
  onSwap: () => void;
  label: string;
  stars: number;
  hint: boolean;
  compact: boolean;
  names: { msd: string; stars: string };
}) {
  const target: DifficultyGraphMode = mode === "stars" ? "msd" : "stars";
  const accent = target === "stars" && stars > 0 ? starAccent(stars) : null;
  const style = (
    accent
      ? {
          "--pill-bg": rgba(accent, 0.14),
          "--pill-bg-hover": rgba(accent, 0.26),
          "--pill-border": rgba(accent, 0.55),
          "--pill-text": mixRgb(accent, WHITE, 0.45),
        }
      : {
          "--pill-bg": "rgb(255 255 255 / 0.06)",
          "--pill-bg-hover": "rgb(255 255 255 / 0.13)",
          "--pill-border": "rgb(255 255 255 / 0.18)",
          "--pill-text": "rgb(226 232 240)",
        }
  ) as CSSProperties;
  return (
    <button
      type="button"
      onClick={onSwap}
      aria-label={label}
      title={label}
      data-shine={hint && !reduceMotion() ? "on" : undefined}
      className={`graph-swap-pill flex shrink-0 items-center justify-center gap-1 rounded-full font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
        compact ? "h-4 w-[22px]" : "h-[15px] pl-1 pr-1.5 text-[10px] leading-none"
      }`}
      style={style}
    >
      <span className="graph-swap-shine" aria-hidden="true" />
      <GraphModeIcon
        mode={target}
        starColour={stars > 0 ? starColor(stars) : undefined}
        barColours={PILL_BARS}
        className="h-[11px] w-[11px] shrink-0 overflow-visible"
      />
      {!compact && (
        <SwapLabels
          mode={target}
          msd={names.msd}
          stars={names.stars}
          className="overflow-hidden"
          itemClassName="justify-center"
        />
      )}
    </button>
  );
}
