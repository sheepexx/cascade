import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ManiaNote, TimingPoint } from "../types";
import type { Waveform } from "../hooks/useWaveform";
import { CloseIcon } from "./ui/Icons";
import {
  reduceMotion,
  renderScale,
  usePerformanceMode,
} from "../lib/performanceMode";
import type {
  AudioSeekSignal,
  AudioSeekTransition,
} from "../lib/audioSeek";
import {
  timelineDragStarted,
  timelineSeekTransition,
} from "../lib/timelineInput";
import { noteDensity } from "../lib/nps";
import { kiaiRanges } from "../lib/timing";
import { buildSvMap, hasSv } from "../lib/sv";
import {
  bookmarkLabel,
  type BookmarkLoopRange,
} from "../lib/bookmarks";
import { useT } from "../lib/i18n";
import { usePhoneViewport } from "../hooks/usePhoneViewport";
import { accentColour, inkColour, subscribeTheme, themeVersion } from "../lib/theme";
import type { DockEdge } from "../lib/editorDock";
import { createWheelStepper, wheelInput } from "../lib/wheelSteps";
import { RESOLVED_STYLE } from "./comments/kindStyles";

const HEIGHT = 96;
const AVATAR_R = 9;
const AVATAR_Y = 11;
const WAVE_TOP = 34;
const WAVE_H = HEIGHT - WAVE_TOP - 6;
const DOT_BAND_H = WAVE_TOP - 6;
const DENSITY_BUCKETS = 240;
const MAIN_REVEAL_MS = 300;
const WAVEFORM_REVEAL_DELAY_MS = MAIN_REVEAL_MS;
const WAVEFORM_REVEAL_MS = 700;
const RESIZE_SETTLE_MS = 90;
/** Timing points selected in the Timing menu pulse at 70 BPM. */
const SELECT_PULSE_MS = 60000 / 70;

type TrimGeom = {
  sx: number;
  ex: number;
  fadeInX: number;
  fadeOutX: number;
  envTop: number;
  envBot: number;
};

function trimGeometry(
  duration: number,
  width: number,
  trimStart: number | undefined,
  trimEnd: number | undefined,
  fadeIn: number | undefined,
  fadeOut: number | undefined,
): TrimGeom | null {
  if (!(duration > 0) || !Number.isFinite(duration)) return null;
  const startMs = Math.max(0, Math.min(trimStart ?? 0, duration));
  const endMs = Math.max(startMs, Math.min(trimEnd ?? duration, duration));
  const sx = (startMs / duration) * width;
  const ex = (endMs / duration) * width;
  const regionW = Math.max(0, ex - sx);
  const fiPx = Math.min(regionW, ((fadeIn ?? 0) / duration) * width);
  const foPx = Math.min(regionW, ((fadeOut ?? 0) / duration) * width);
  let midL = sx + fiPx;
  let midR = ex - foPx;
  if (midL > midR) {
    const m = (midL + midR) / 2;
    midL = m;
    midR = m;
  }
  return {
    sx,
    ex,
    fadeInX: midL,
    fadeOutX: midR,
    envTop: WAVE_TOP + 3,
    envBot: WAVE_TOP + WAVE_H,
  };
}

type Props = {
  waveform: Waveform | null;
  notes: ManiaNote[];
  timingPoints: TimingPoint[];
  previewTime: number;
  duration: number;
  getCurrentTime: () => number;
  getVisualCurrentTime: (frameNow?: number) => number;
  isVisualSeekActive: (frameNow?: number) => boolean;
  isPlaying: boolean;
  seekSignal: AudioSeekSignal;
  smoothScrolling: boolean;
  onSeek: (ms: number, transition?: AudioSeekTransition) => void;
  sensitivity: number;
  onSensitivity: (value: number) => void;
  revealWaveform: boolean;
  peers?: {
    color: string;
    playheadMs?: number;
    username: string;
    avatar?: string | null;
  }[];
  comments?: {
    time_ms: number;
    resolved: boolean;
    body?: string;
    author?: string | null;
    /** The thread it opens. */
    id?: string;
    /** Its kind's colour; amber when missing. */
    color?: string;
  }[];
  onCommentClick?: (timeMs: number, id?: string) => void;
  bookmarks?: number[];
  /** Include BPM in the scroll-rate lane, matching the editor setting. */
  svBpmScroll?: boolean;
  simplified?: boolean;
  bookmarkLabels?: Record<string, string>;
  loopRange?: BookmarkLoopRange | null;
  loopEnabled?: boolean;
  onSetPreviewPoint?: (ms: number) => void;
  onAddBookmark?: (ms: number, label?: string) => void;
  onRenameBookmark?: (ms: number, label: string) => void;
  onRemoveBookmark?: (ms: number) => void;
  onPreviousBookmark?: () => void;
  onNextBookmark?: () => void;
  onSetLoopStart?: (ms: number) => void;
  onSetLoopEnd?: (ms: number) => void;
  onToggleLoop?: () => void;
  onClearLoop?: () => void;
  trimStart?: number;
  trimEnd?: number;
  fadeIn?: number;
  fadeOut?: number;
  onSetTrimStart?: (ms: number) => void;
  onSetTrimEnd?: (ms: number) => void;
  onSetFadeIn?: (ms: number) => void;
  onSetFadeOut?: (ms: number) => void;
  /** Timing points selected in the Timing menu; drawn enlarged and pulsing. */
  selectedTimingIds?: ReadonlySet<string>;
  /** Placed by the editor's panel layout, which draws its border. */
  docked?: boolean;
  /**
   * The edge of the editor it sits on. The density graph always faces the
   * playfield, with the waveform on the outside; on the left and right edges
   * time runs the way the playfield scrolls.
   */
  edge?: DockEdge;
  /** The playfield scrolls up, so a vertical timeline runs downward. */
  upscroll?: boolean;
};

type TipPlace = { left: number; top: number };

/** A 2D transform: X = a·x + c·y + e, Y = b·x + d·y + f (canvas order). */
type Axis = { a: number; b: number; c: number; d: number; e: number; f: number };

/**
 * From timeline space (x along time, y across with the density band at y = 0)
 * to the canvas in CSS px, per edge. y = 0 always lands on the side facing the
 * playfield. Every case is a quarter turn or a mirror, so the inverse is the
 * transpose.
 */
function timelineAxis(edge: DockEdge, upscroll: boolean, length: number): Axis {
  if (edge === "top") return { a: 1, b: 0, c: 0, d: -1, e: 0, f: HEIGHT };
  if (edge === "left") {
    return upscroll
      ? { a: 0, b: 1, c: -1, d: 0, e: HEIGHT, f: 0 }
      : { a: 0, b: -1, c: -1, d: 0, e: HEIGHT, f: length };
  }
  if (edge === "right") {
    return upscroll
      ? { a: 0, b: 1, c: 1, d: 0, e: 0, f: 0 }
      : { a: 0, b: -1, c: 1, d: 0, e: 0, f: length };
  }
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}

const SENS_MIN = 0.5;
const SENS_MAX = 3;
const SENS_STEP = 0.1;
/** Trackpad pixels per sensitivity step. */
const SENS_WHEEL_STEP_PX = 50;

export function BottomTimeline({
  waveform,
  notes,
  timingPoints,
  previewTime,
  duration,
  getCurrentTime,
  getVisualCurrentTime,
  isVisualSeekActive,
  isPlaying,
  seekSignal,
  smoothScrolling,
  onSeek,
  sensitivity,
  onSensitivity,
  revealWaveform,
  peers,
  comments,
  onCommentClick,
  bookmarks,
  svBpmScroll,
  simplified = false,
  bookmarkLabels,
  loopRange,
  loopEnabled,
  onSetPreviewPoint,
  onAddBookmark,
  onRenameBookmark,
  onRemoveBookmark,
  onPreviousBookmark,
  onNextBookmark,
  onSetLoopStart,
  onSetLoopEnd,
  onToggleLoop,
  onClearLoop,
  trimStart,
  trimEnd,
  fadeIn,
  fadeOut,
  onSetTrimStart,
  onSetTrimEnd,
  onSetFadeIn,
  onSetFadeOut,
  selectedTimingIds,
  docked = false,
  edge = "bottom",
  upscroll = false,
}: Props) {
  const vertical = edge === "left" || edge === "right";
  const phone = usePhoneViewport();
  const holdTimer = useRef<number | undefined>(undefined);
  const heldPointerStart = useRef({ x: 0, y: 0 });
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const lowSpec = usePerformanceMode();
  /** `width` is the length along the time axis, whichever way it runs. */
  const sizeRef = useRef({ width: 800, dpr: 1 });
  // Every edge draws in the same timeline space, turned or mirrored onto the
  // canvas so the density graph faces the playfield (see timelineAxis).
  const axisRef = useRef({ edge, upscroll });
  axisRef.current = { edge, upscroll };
  const draggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragMovedRef = useRef(false);
  const seekRafRef = useRef(0);
  const pendingSeekXRef = useRef<{ x: number; y: number } | null>(null);
  const scheduleDrawRef = useRef<() => void>(() => {});
  const renderTimeRef = useRef(
    smoothScrolling ? getVisualCurrentTime() : getCurrentTime(),
  );
  const seenSeekRevisionRef = useRef(seekSignal.revision);
  const trimDragRef = useRef<
    "start" | "end" | "fadeIn" | "fadeOut" | null
  >(null);
  const trimHoverRef = useRef<
    "start" | "end" | "fadeIn" | "fadeOut" | null
  >(null);
  const waveformRevealStartRef = useRef(0);
  const revealedWaveformRef = useRef<Waveform | null>(null);
  const staticLayerRef = useRef<HTMLCanvasElement | null>(null);
  const staticSigRef = useRef<{
    width: number;
    dpr: number;
    waveform: Waveform | null;
    sensitivity: number;
    notes: unknown;
    timingPoints: unknown;
    duration: number;
    bookmarks: unknown;
    previewTime: number;
    svBpmScroll: boolean | undefined;
    simplified: boolean;
    theme: number;
  } | null>(null);
  const avatarCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [tip, setTip] = useState<{
    x: number;
    /** Page position, for a timeline off the bottom edge, whose tips sit outside it. */
    screen?: TipPlace;
    author: string;
    body: string;
    resolved: boolean;
  } | null>(null);
  const tipKeyRef = useRef<number | null>(null);
  const [bookmarkTip, setBookmarkTip] = useState<{
    x: number;
    screen?: TipPlace;
    timeMs: number;
    label: string;
  } | null>(null);
  const bookmarkTipKeyRef = useRef<number | null>(null);
  const [peerTip, setPeerTip] = useState<{
    screenX: number;
    anchorTop: number;
    username: string;
    avatar: string | null;
    color: string;
  } | null>(null);
  const peerTipKeyRef = useRef<string | null>(null);

  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    ms: number;
    bookmark: number | null;
  } | null>(null);
  const [bookmarkDraft, setBookmarkDraft] = useState("");

  const propsRef = useRef({
    waveform,
    notes,
    timingPoints,
    previewTime,
    duration,
    getCurrentTime,
    getVisualCurrentTime,
    isVisualSeekActive,
    isPlaying,
    seekSignal,
    smoothScrolling,
    sensitivity,
    onSensitivity,
    revealWaveform,
    svBpmScroll,
    simplified,
    peers,
    comments,
    bookmarks,
    bookmarkLabels,
    loopRange,
    loopEnabled,
    trimStart,
    trimEnd,
    fadeIn,
    fadeOut,
    selectedTimingIds,
  });
  propsRef.current = {
    waveform,
    notes,
    timingPoints,
    previewTime,
    duration,
    getCurrentTime,
    getVisualCurrentTime,
    isVisualSeekActive,
    isPlaying,
    seekSignal,
    smoothScrolling,
    sensitivity,
    onSensitivity,
    revealWaveform,
    svBpmScroll,
    simplified,
    peers,
    comments,
    bookmarks,
    bookmarkLabels,
    loopRange,
    loopEnabled,
    trimStart,
    trimEnd,
    fadeIn,
    fadeOut,
    selectedTimingIds,
  };

  const trimHandlersRef = useRef({
    onSetTrimStart,
    onSetTrimEnd,
    onSetFadeIn,
    onSetFadeOut,
  });
  trimHandlersRef.current = {
    onSetTrimStart,
    onSetTrimEnd,
    onSetFadeIn,
    onSetFadeOut,
  };

  useEffect(() => {
    const signal = seekSignal;
    if (signal.revision === seenSeekRevisionRef.current) return;
    seenSeekRevisionRef.current = signal.revision;
    scheduleDrawRef.current();
  }, [seekSignal]);

  useEffect(() => {
    const now = performance.now();
    const targetTime = smoothScrolling
      ? getVisualCurrentTime(now)
      : getCurrentTime();
    if (Number.isFinite(targetTime)) renderTimeRef.current = targetTime;
    scheduleDrawRef.current();
  }, [getCurrentTime, getVisualCurrentTime, isPlaying, smoothScrolling]);

  useEffect(() => {
    if (!revealWaveform || !waveform) {
      waveformRevealStartRef.current = 0;
      revealedWaveformRef.current = null;
      return;
    }
    if (revealedWaveformRef.current !== waveform) {
      revealedWaveformRef.current = waveform;
      waveformRevealStartRef.current = performance.now();
    }
    scheduleDrawRef.current();
  }, [revealWaveform, waveform]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { width, dpr } = sizeRef.current;
    const {
      waveform,
      notes,
      timingPoints,
      previewTime,
      duration,
      sensitivity,
      revealWaveform,
      svBpmScroll,
      simplified,
      peers,
      comments,
      bookmarks,
      loopRange,
      loopEnabled,
      trimStart,
      trimEnd,
      fadeIn,
      fadeOut,
      selectedTimingIds,
    } = propsRef.current;

    ctx.save();
    const turned = axisRef.current.edge !== "bottom";
    const axis = timelineAxis(axisRef.current.edge, axisRef.current.upscroll, width);
    ctx.setTransform(
      axis.a * dpr,
      axis.b * dpr,
      axis.c * dpr,
      axis.d * dpr,
      axis.e * dpr,
      axis.f * dpr,
    );
    ctx.clearRect(0, 0, width, HEIGHT);

    const midY = WAVE_TOP + WAVE_H / 2;

    let revealWidth = width;
    if (waveform) {
      const elapsed =
        performance.now() -
        waveformRevealStartRef.current -
        WAVEFORM_REVEAL_DELAY_MS;
      const progress = revealWaveform
        ? waveformRevealStartRef.current > 0
          ? Math.min(1, Math.max(0, elapsed / WAVEFORM_REVEAL_MS))
          : 0
        : 1;
      revealWidth = width * (1 - Math.pow(1 - progress, 3));
    }

    const prev = staticSigRef.current;
    const dataDirty =
      !prev ||
      prev.waveform !== waveform ||
      prev.sensitivity !== sensitivity ||
      prev.notes !== notes ||
      prev.timingPoints !== timingPoints ||
      prev.duration !== duration ||
      prev.bookmarks !== bookmarks ||
      prev.previewTime !== previewTime ||
      prev.svBpmScroll !== svBpmScroll ||
      prev.simplified !== simplified ||
      prev.theme !== themeVersion();

    const geometryDirty =
      !prev ||
      prev.width !== width ||
      prev.dpr !== dpr;

    const staticDirty = dataDirty || geometryDirty;

    if (staticDirty) {
      let sc = staticLayerRef.current;
      if (!sc) {
        sc = document.createElement("canvas");
        staticLayerRef.current = sc;
      }
      const bw = Math.max(1, Math.floor(width * dpr));
      const bh = Math.max(1, Math.floor(HEIGHT * dpr));
      if (sc.width !== bw) sc.width = bw;
      if (sc.height !== bh) sc.height = bh;
      const sctx = sc.getContext("2d");
      if (sctx) {
        sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        sctx.clearRect(0, 0, width, HEIGHT);

        sctx.fillStyle = inkColour(800);
        sctx.fillRect(0, 0, width, HEIGHT);

        if (waveform) {
          const { peaks } = waveform;
          sctx.fillStyle = "rgba(91,192,255,0.55)";
          for (let x = 0; x < width; x++) {
            const idx = Math.floor((x / width) * peaks.length);
            const amp = Math.min(1, (peaks[idx] ?? 0) * sensitivity);
            const h = Math.max(1, amp * (WAVE_H / 2));
            sctx.fillRect(x, midY - h, 1, h * 2);
          }
        } else {
          sctx.fillStyle = inkColour(600);
          sctx.fillRect(0, midY - 1, width, 2);
        }

        if (duration > 0 && notes.length > 0) {
          // Spread as in noteDensity, so an even rhythm draws as an even run
          // of bars. A release counts as its own action once the hold spans
          // a bar; a shorter hold reads as the one note it plays like.
          const bucketMs = duration / DENSITY_BUCKETS;
          const times: number[] = [];
          for (const n of notes) {
            times.push(n.startTime);
            if (n.endTime !== undefined && n.endTime - n.startTime >= bucketMs) {
              times.push(n.endTime);
            }
          }
          const counts = noteDensity(times, 0, bucketMs, DENSITY_BUCKETS);
          let peak = 0;
          for (const c of counts) if (c > peak) peak = c;

          const kiais = kiaiRanges(timingPoints, duration);
          const inKiai = (t: number) =>
            kiais.some((k) => t >= k.start && t < k.end);

          // NPS area graph: bar per bucket, height scaled to the busiest bucket,
          // tinted red inside kiai and yellow elsewhere.
          const bw2 = width / DENSITY_BUCKETS;
          const baseY = DOT_BAND_H - 1;
          const usableH = DOT_BAND_H - 3;
          for (let i = 0; i < DENSITY_BUCKETS; i++) {
            const c = counts[i];
            if (c === 0) continue;
            const bucketTime = ((i + 0.5) / DENSITY_BUCKETS) * duration;
            const kiai = inKiai(bucketTime);
            const h = Math.max(1.5, (c / peak) * usableH);
            const x0 = i * bw2;
            const barW = Math.max(1, bw2 - 0.3);
            const grad = sctx.createLinearGradient(0, baseY - h, 0, baseY);
            grad.addColorStop(0, kiai ? "#ff7a7a" : "#ffe066");
            grad.addColorStop(1, kiai ? "rgba(232,104,104,0.25)" : "rgba(255,210,63,0.22)");
            sctx.fillStyle = grad;
            sctx.fillRect(x0, baseY - h, barW, h);
          }
        }

        if (duration > 0 && !simplified) {
          for (const tp of timingPoints) {
            if (tp.time < 0 || tp.time > duration) continue;
            const tx = (tp.time / duration) * width;
            if (tp.uninherited) {
              sctx.fillStyle = "#ff2d6f";
              sctx.fillRect(tx, WAVE_TOP, 1.5, WAVE_H);
              sctx.beginPath();
              sctx.moveTo(tx, WAVE_TOP);
              sctx.lineTo(tx + 5, WAVE_TOP);
              sctx.lineTo(tx, WAVE_TOP + 5);
              sctx.fill();
            } else {
              sctx.fillStyle = "#2dd4bf";
              sctx.fillRect(tx, WAVE_TOP + WAVE_H * 0.4, 1.2, WAVE_H * 0.6);
            }
          }
        }

        if (
          duration > 0 &&
          !simplified &&
          hasSv(timingPoints, { bpmScroll: svBpmScroll })
        ) {
          // Stepped scroll-rate curve along the bottom of the wave band,
          // log-scaled so 0.5x dips read as clearly as 4x spikes. Drawn from
          // the same map the editor scrolls by, so BPM gimmicks show up here
          // too. One vertex per rate change rather than per sample, so brief
          // stutters stay visible.
          const segments = buildSvMap(timingPoints, {
            bpmScroll: svBpmScroll,
          }).segments;
          const svBase = WAVE_TOP + WAVE_H - 1;
          const svH = WAVE_H * 0.45;
          const yOfSv = (sv: number) =>
            svBase -
            ((Math.log10(Math.max(0.01, Math.min(100, sv))) + 2) / 4) * svH;
          const xOf = (t: number) => (Math.max(0, t) / duration) * width;
          sctx.strokeStyle = "rgba(45,212,191,0.75)";
          sctx.lineWidth = 1;
          sctx.beginPath();
          let lastX = 0;
          let lastY = yOfSv(1);
          sctx.moveTo(0, lastY);
          for (const seg of segments) {
            if (seg.time > duration) break;
            const x = xOf(seg.time);
            const y = yOfSv(seg.sv);
            sctx.lineTo(x, lastY);
            sctx.lineTo(x, y);
            lastX = x;
            lastY = y;
          }
          if (lastX < width) sctx.lineTo(width, lastY);
          sctx.stroke();
        }

        if (duration > 0 && bookmarks?.length) {
          // Amber, matching the bookmark lines in the editor lane and staying
          // clear of the pink timing points these used to disappear into. Maps
          // can carry dozens of bookmarks, so the line stays inside the
          // waveform band and the locator tab goes in the gap above it — the
          // one strip nothing else draws in, which keeps them scannable as a
          // row without burying the NPS graph.
          for (const b of bookmarks) {
            if (b < 0 || b > duration) continue;
            const bx = (b / duration) * width;

            // The line is a position guide, deliberately soft so a map with
            // dozens of bookmarks doesn't bury its own waveform.
            sctx.globalAlpha = 0.6;
            sctx.strokeStyle = "#fbbf24";
            sctx.lineWidth = 1.5;
            sctx.beginPath();
            sctx.moveTo(bx, WAVE_TOP);
            sctx.lineTo(bx, HEIGHT);
            sctx.stroke();
            sctx.globalAlpha = 1;

            // The marker does the work: full strength, in the gap above the
            // waveform that nothing else draws in, and pointed so it reads as
            // a marker rather than another density bar.
            sctx.fillStyle = "#fbbf24";
            sctx.strokeStyle = "rgba(0,0,0,0.55)";
            sctx.lineWidth = 1;
            sctx.beginPath();
            sctx.moveTo(bx - 3.5, DOT_BAND_H);
            sctx.lineTo(bx + 3.5, DOT_BAND_H);
            sctx.lineTo(bx, WAVE_TOP);
            sctx.closePath();
            sctx.fill();
            sctx.stroke();
          }
        }

        if (duration > 0 && previewTime >= 0 && previewTime <= duration) {
          const px = (previewTime / duration) * width;
          sctx.fillStyle = "#c084fc";
          sctx.fillRect(px, WAVE_TOP, 2, WAVE_H);
          sctx.beginPath();
          sctx.moveTo(px, WAVE_TOP);
          sctx.lineTo(px + 7, WAVE_TOP);
          sctx.lineTo(px, WAVE_TOP + 7);
          sctx.fill();
        }
      }

      staticSigRef.current = {
        width,
        dpr,
        waveform,
        sensitivity,
        notes,
        timingPoints,
        duration,
        bookmarks,
        previewTime,
        svBpmScroll,
        simplified,
        theme: themeVersion(),
      };
    }

    if (staticLayerRef.current) {
      ctx.drawImage(staticLayerRef.current, 0, 0, width, HEIGHT);
    }
    if (waveform && revealWidth < width) {
      ctx.fillStyle = inkColour(800);
      ctx.fillRect(revealWidth, WAVE_TOP, width - revealWidth, WAVE_H);
    }

    if (duration > 0 && loopRange && loopRange.endMs > loopRange.startMs) {
      const sx = (loopRange.startMs / duration) * width;
      const ex = (loopRange.endMs / duration) * width;
      ctx.fillStyle = loopEnabled
        ? "rgba(45,212,191,0.14)"
        : "rgba(148,163,184,0.08)";
      ctx.fillRect(sx, WAVE_TOP, Math.max(1, ex - sx), WAVE_H);
      ctx.strokeStyle = loopEnabled
        ? "rgba(45,212,191,0.95)"
        : "rgba(148,163,184,0.6)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx, WAVE_TOP + 0.75, Math.max(1, ex - sx), WAVE_H - 1.5);
    }

    const selectedPoints =
      duration > 0 && selectedTimingIds?.size
        ? timingPoints.filter(
            (tp) =>
              selectedTimingIds.has(tp.id) &&
              tp.time >= 0 &&
              tp.time <= duration,
          )
        : [];
    if (selectedPoints.length) {
      // One thump per beat at 70 BPM: full strength on the beat, easing back
      // out before the next. Reduced motion holds a steady midpoint instead.
      const phase = reduceMotion()
        ? 0.5
        : (performance.now() % SELECT_PULSE_MS) / SELECT_PULSE_MS;
      const pulse = (1 - phase) ** 2;

      // With two or more selected, the span from the earliest to the latest
      // blinks white across both the density graph and the waveform.
      if (selectedPoints.length > 1) {
        let first = selectedPoints[0].time;
        let last = first;
        for (const tp of selectedPoints) {
          if (tp.time < first) first = tp.time;
          if (tp.time > last) last = tp.time;
        }
        const x0 = (first / duration) * width;
        const x1 = (last / duration) * width;
        if (x1 - x0 >= 1) {
          ctx.fillStyle = `rgba(255,255,255,${0.06 + 0.24 * pulse})`;
          ctx.fillRect(x0, 0, x1 - x0, WAVE_TOP + WAVE_H);
        }
      }

      ctx.save();
      for (const tp of selectedPoints) {
        const color = tp.uninherited ? "#ff2d6f" : "#2dd4bf";
        const lineW = 2.5 + 1.5 * pulse;
        const tab = 8 + 4 * pulse;
        const left = (tp.time / duration) * width + 0.75 - lineW / 2;
        const top = WAVE_TOP - 2;
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 4 + 8 * pulse;
        ctx.fillRect(left, top, lineW, WAVE_H + 2);
        ctx.beginPath();
        ctx.moveTo(left, top);
        ctx.lineTo(left + tab, top);
        ctx.lineTo(left, top + tab);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    if (duration > 0) {
      const currentTime = renderTimeRef.current;
      const px = (currentTime / duration) * width;
      ctx.fillStyle = "rgba(255,93,177,0.10)";
      ctx.fillRect(0, WAVE_TOP, px, WAVE_H);

      ctx.strokeStyle = accentColour();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, HEIGHT);
      ctx.stroke();
    }

    const trim = trimGeometry(
      duration,
      width,
      trimStart,
      trimEnd,
      fadeIn,
      fadeOut,
    );
    if (trim) {
      const { sx, ex, fadeInX, fadeOutX, envTop, envBot } = trim;

      ctx.fillStyle = "rgba(8,9,14,0.58)";
      if (sx > 0.5) ctx.fillRect(0, WAVE_TOP, sx, WAVE_H);
      if (ex < width - 0.5) ctx.fillRect(ex, WAVE_TOP, width - ex, WAVE_H);

      ctx.beginPath();
      ctx.moveTo(sx, envBot);
      ctx.lineTo(fadeInX, envTop);
      ctx.lineTo(fadeOutX, envTop);
      ctx.lineTo(ex, envBot);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,77,77,0.13)";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx, envBot);
      ctx.lineTo(fadeInX, envTop);
      ctx.lineTo(fadeOutX, envTop);
      ctx.lineTo(ex, envBot);
      ctx.strokeStyle = "rgba(255,128,128,0.9)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const hover = trimHoverRef.current;
      const drag = trimDragRef.current;

      const drawBracket = (x: number, side: "start" | "end") => {
        const active = hover === side || drag === side;
        ctx.fillStyle = active ? "#ff7a7a" : "#ff4d4d";
        ctx.fillRect(x - 1.25, WAVE_TOP - 2, 2.5, WAVE_H + 4);
        const tabY = WAVE_TOP + WAVE_H / 2;
        const dir = side === "start" ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(x, tabY - 7);
        ctx.lineTo(x + dir * 8, tabY);
        ctx.lineTo(x, tabY + 7);
        ctx.closePath();
        ctx.fill();
      };
      drawBracket(sx, "start");
      drawBracket(ex, "end");

      const drawDot = (x: number, side: "fadeIn" | "fadeOut") => {
        const active = hover === side || drag === side;
        ctx.beginPath();
        ctx.arc(x, envTop, active ? 5.5 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "#ff4d4d";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#fff";
        ctx.stroke();
      };
      drawDot(fadeInX, "fadeIn");
      drawDot(fadeOutX, "fadeOut");
    }

    if (duration > 0 && comments?.length) {
      for (const c of comments) {
        if (c.time_ms < 0 || c.time_ms > duration) continue;
        const cx = (c.time_ms / duration) * width;
        const col = c.resolved ? RESOLVED_STYLE.hex : (c.color ?? "#fbbf24");
        ctx.strokeStyle = col;
        ctx.globalAlpha = c.resolved ? 0.45 : 0.55;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, 13);
        ctx.lineTo(cx, HEIGHT);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(cx, 7, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - 3.5, 10);
        ctx.lineTo(cx + 3.5, 10);
        ctx.lineTo(cx, 14.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#0b0b10";
        ctx.beginPath();
        ctx.arc(cx, 7, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (duration > 0 && peers?.length) {
      const cache = avatarCacheRef.current;
      const AR = AVATAR_R;
      const AY = AVATAR_Y;
      for (const p of peers) {
        if (p.playheadMs === undefined) continue;
        const cx = (p.playheadMs / duration) * width;

        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, AY + AR);
        ctx.lineTo(cx, HEIGHT);
        ctx.stroke();
        ctx.globalAlpha = 1;

        let img: HTMLImageElement | undefined;
        if (p.avatar) {
          img = cache.get(p.avatar);
          if (!img) {
            img = new Image();
            img.decoding = "async";
            img.onload = () => scheduleDrawRef.current();
            img.src = p.avatar;
            cache.set(p.avatar, img);
          }
        }
        ctx.save();
        // Faces and initials stay upright however the timeline is turned.
        if (turned) {
          ctx.translate(cx, AY);
          ctx.transform(axis.a, axis.c, axis.b, axis.d, 0, 0);
          ctx.translate(-cx, -AY);
        }
        ctx.beginPath();
        ctx.arc(cx, AY, AR, 0, Math.PI * 2);
        ctx.closePath();
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.clip();
          ctx.drawImage(img, cx - AR, AY - AR, AR * 2, AR * 2);
        } else {
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.fillStyle = "#0b0b10";
          ctx.font = "bold 10px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(p.username.slice(0, 1).toUpperCase(), cx, AY + 0.5);
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
        }
        ctx.restore();
        ctx.beginPath();
        ctx.arc(cx, AY, AR, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = p.color;
        ctx.stroke();
      }
    }

    ctx.restore();
  }, []);

  const updateVisualTime = useCallback((frameNow = performance.now()) => {
    const targetTime = propsRef.current.smoothScrolling
      ? propsRef.current.getVisualCurrentTime(frameNow)
      : propsRef.current.getCurrentTime();
    if (!Number.isFinite(targetTime)) return false;
    const current = renderTimeRef.current;
    renderTimeRef.current = targetTime;
    return (
      current !== targetTime ||
      (propsRef.current.smoothScrolling &&
        propsRef.current.isVisualSeekActive(frameNow))
    );
  }, []);

  useEffect(() => {
    let raf = 0;
    let stopped = false;
    const shouldAnimate = () => {
      const { waveform, revealWaveform, isPlaying, selectedTimingIds, duration } =
        propsRef.current;
      if (isPlaying) return true;
      if (selectedTimingIds?.size && duration > 0 && !reduceMotion()) return true;
      const revealStart = waveformRevealStartRef.current;
      return (
        !!waveform &&
        revealWaveform &&
        revealStart > 0 &&
        performance.now() - revealStart <
          WAVEFORM_REVEAL_DELAY_MS + WAVEFORM_REVEAL_MS
      );
    };
    const schedule = () => {
      if (!stopped && !raf) raf = requestAnimationFrame(loop);
    };
    const loop = (frameNow: number) => {
      raf = 0;
      const moving = updateVisualTime(frameNow);
      draw();
      if (moving || shouldAnimate()) schedule();
    };
    scheduleDrawRef.current = schedule;
    schedule();
    return () => {
      stopped = true;
      scheduleDrawRef.current = () => {};
      cancelAnimationFrame(raf);
    };
  }, [draw, updateVisualTime]);

  useEffect(() => scheduleDrawRef.current());

  useEffect(() => subscribeTheme(() => scheduleDrawRef.current()), []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let settle = 0;
    let pending = -1;

    const applyWidth = (width: number) => {
      const dpr = renderScale();
      sizeRef.current = { width, dpr };
      const along = Math.max(1, Math.floor(width * dpr));
      const across = Math.max(1, Math.floor(HEIGHT * dpr));
      const bw = vertical ? across : along;
      const bh = vertical ? along : across;
      if (canvas.width !== bw) canvas.width = bw;
      if (canvas.height !== bh) canvas.height = bh;
      // Static layer is in timeline space; only the turn changed.
      staticSigRef.current = null;
      scheduleDrawRef.current();
    };
    const lengthOf = () => {
      const rect = wrap.getBoundingClientRect();
      return vertical ? rect.height : rect.width;
    };

    const measure = () => {
      const width = lengthOf();
      if (width === pending) return;
      pending = width;
      window.clearTimeout(settle);
      settle = window.setTimeout(() => applyWidth(width), RESIZE_SETTLE_MS);
    };

    applyWidth(lengthOf());
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      window.clearTimeout(settle);
    };
  }, [lowSpec, vertical, edge, upscroll]);

  /** A pointer position in timeline space: along the time axis and across it. */
  const pointAt = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const { edge: side, upscroll: down } = axisRef.current;
    const length = side === "left" || side === "right" ? rect.height : rect.width;
    const axis = timelineAxis(side, down, length);
    const X = clientX - rect.left - axis.e;
    const Y = clientY - rect.top - axis.f;
    return { x: axis.a * X + axis.b * Y, y: axis.c * X + axis.d * Y, length };
  }, []);

  /** Back from timeline space to the page. */
  const screenAt = useCallback((x: number, y: number): TipPlace => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { left: 0, top: 0 };
    const { edge: side, upscroll: down } = axisRef.current;
    const length = side === "left" || side === "right" ? rect.height : rect.width;
    const axis = timelineAxis(side, down, length);
    return {
      left: rect.left + axis.a * x + axis.c * y + axis.e,
      top: rect.top + axis.b * x + axis.d * y + axis.f,
    };
  }, []);

  const seekFromEvent = useCallback(
    (clientX: number, clientY: number, transition: AudioSeekTransition = "instant") => {
      const { duration } = propsRef.current;
      const point = pointAt(clientX, clientY);
      if (!point || !(duration > 0) || !Number.isFinite(duration)) return;
      const ratio = Math.max(0, Math.min(1, point.x / point.length));
      const targetTime = ratio * duration;
      onSeek(targetTime, transition);
      scheduleDrawRef.current();
    },
    [onSeek, pointAt],
  );

  const hitTrimHandle = useCallback(
    (clientX: number, clientY: number): typeof trimDragRef.current => {
      const point = pointAt(clientX, clientY);
      if (!point) return null;
      const { duration, trimStart, trimEnd, fadeIn, fadeOut } =
        propsRef.current;
      const mx = point.x;
      const my = point.y;
      if (my < WAVE_TOP - 5 || my > WAVE_TOP + WAVE_H + 4) return null;
      const t = trimGeometry(
        duration,
        point.length,
        trimStart,
        trimEnd,
        fadeIn,
        fadeOut,
      );
      if (!t) return null;
      const dotR = 8;
      const dIn = Math.hypot(mx - t.fadeInX, my - t.envTop);
      const dOut = Math.hypot(mx - t.fadeOutX, my - t.envTop);
      if (dIn <= dotR && dIn <= dOut) return "fadeIn";
      if (dOut <= dotR) return "fadeOut";
      if (Math.abs(mx - t.sx) <= 6) return "start";
      if (Math.abs(mx - t.ex) <= 6) return "end";
      return null;
    },
    [pointAt],
  );

  const applyTrimDrag = useCallback(
    (handle: NonNullable<typeof trimDragRef.current>, clientX: number, clientY: number) => {
      const point = pointAt(clientX, clientY);
      const { duration, trimStart, trimEnd } = propsRef.current;
      if (!point || !(duration > 0)) return;
      const ratio = Math.max(0, Math.min(1, point.x / point.length));
      const ms = ratio * duration;
      const h = trimHandlersRef.current;
      if (handle === "start") h.onSetTrimStart?.(ms);
      else if (handle === "end") h.onSetTrimEnd?.(ms);
      else if (handle === "fadeIn") h.onSetFadeIn?.(Math.max(0, ms - (trimStart ?? 0)));
      else if (handle === "fadeOut")
        h.onSetFadeOut?.(Math.max(0, (trimEnd ?? duration) - ms));
    },
    [pointAt],
  );

  const hasTrimHandlers =
    !!onSetTrimStart || !!onSetTrimEnd || !!onSetFadeIn || !!onSetFadeOut;

  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if (hasTrimHandlers) {
      const handle = hitTrimHandle(e.clientX, e.clientY);
      if (handle) {
        trimDragRef.current = handle;
        trimHoverRef.current = handle;
        return;
      }
    }
    const press = pointAt(e.clientX, e.clientY);
    if (press && onCommentClick && duration > 0 && comments?.length) {
      const clickX = press.x;
      const clickY = press.y;
      if (clickY <= 16) {
        let best: { time_ms: number; id?: string } | null = null;
        let bestDist = 8;
        for (const c of comments) {
          const cx = (c.time_ms / duration) * press.length;
          const d = Math.abs(cx - clickX);
          if (d <= bestDist) {
            bestDist = d;
            best = c;
          }
        }
        if (best) {
          onCommentClick(best.time_ms, best.id);
          return;
        }
      }
    }
    draggingRef.current = true;
    dragStartXRef.current = press?.x ?? 0;
    dragMovedRef.current = false;
    seekFromEvent(e.clientX, e.clientY, timelineSeekTransition("press"));
  };

  const hasMenuActions = !!onSetPreviewPoint || !!onAddBookmark;

  const onCanvasContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!hasMenuActions) return;
    const { duration, bookmarks } = propsRef.current;
    const point = pointAt(e.clientX, e.clientY);
    if (!point || !(duration > 0)) return;
    const mx = point.x;
    const ms = Math.max(0, Math.min(1, mx / point.length)) * duration;
    let bookmark: number | null = null;
    let bestDist = 6;
    for (const b of bookmarks ?? []) {
      const bx = (b / duration) * point.length;
      const d = Math.abs(bx - mx);
      if (d <= bestDist) {
        bestDist = d;
        bookmark = b;
      }
    }
    setBookmarkDraft(
      bookmark === null ? "" : bookmarkLabel(bookmarkLabels, bookmark),
    );
    setMenu({ x: e.clientX, y: e.clientY, ms, bookmark });
  };

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  const clearCommentTip = () => {
    if (tipKeyRef.current !== null) {
      tipKeyRef.current = null;
      setTip(null);
    }
  };
  const clearBookmarkTip = () => {
    if (bookmarkTipKeyRef.current !== null) {
      bookmarkTipKeyRef.current = null;
      setBookmarkTip(null);
    }
  };
  const clearPeerTip = () => {
    if (peerTipKeyRef.current !== null) {
      peerTipKeyRef.current = null;
      setPeerTip(null);
    }
  };

  const onCanvasMove = (e: React.MouseEvent) => {
    if (draggingRef.current || trimDragRef.current) return;
    const canvas = canvasRef.current;
    const { duration, comments, peers, bookmarks, bookmarkLabels } =
      propsRef.current;
    if (!canvas || !(duration > 0)) {
      clearPeerTip();
      clearCommentTip();
      clearBookmarkTip();
      return;
    }
    const point = pointAt(e.clientX, e.clientY);
    if (!point) return;
    const length = point.length;
    const mx = point.x;
    const my = point.y;
    const turned = axisRef.current.edge !== "bottom";
    const upright = axisRef.current.edge === "left" || axisRef.current.edge === "right";

    if (hasTrimHandlers) {
      const handle = hitTrimHandle(e.clientX, e.clientY);
      if (trimHoverRef.current !== handle) trimHoverRef.current = handle;
      if (handle) {
        canvas.style.cursor =
          handle === "start" || handle === "end" ? (upright ? "ns-resize" : "ew-resize") : "grab";
        clearPeerTip();
        clearCommentTip();
        clearBookmarkTip();
        return;
      }
      canvas.style.cursor = "";
    }

    if (peers?.length) {
      let hit: { username: string; avatar: string | null; color: string; cx: number } | null = null;
      let bestDist = (AVATAR_R + 3) ** 2;
      for (const p of peers) {
        if (p.playheadMs === undefined) continue;
        const cx = (p.playheadMs / duration) * length;
        const dx = cx - mx;
        const dy = AVATAR_Y - my;
        const d2 = dx * dx + dy * dy;
        if (d2 <= bestDist) {
          bestDist = d2;
          hit = { username: p.username, avatar: p.avatar ?? null, color: p.color, cx };
        }
      }
      if (hit) {
        clearCommentTip();
        clearBookmarkTip();
        if (peerTipKeyRef.current !== hit.username) {
          peerTipKeyRef.current = hit.username;
          const anchor = screenAt(hit.cx, AVATAR_Y - AVATAR_R);
          setPeerTip({
            screenX: anchor.left,
            anchorTop: anchor.top,
            username: hit.username,
            avatar: hit.avatar,
            color: hit.color,
          });
        }
        return;
      }
    }
    clearPeerTip();

    let bookmarkHit: { timeMs: number; cx: number } | null = null;
    let bookmarkDist = 8;
    if (
      bookmarks?.length &&
      my >= DOT_BAND_H - 7 &&
      my <= WAVE_TOP + 9
    ) {
      for (const timeMs of bookmarks) {
        const cx = (timeMs / duration) * length;
        const distance = Math.abs(cx - mx);
        if (distance <= bookmarkDist) {
          bookmarkDist = distance;
          bookmarkHit = { timeMs, cx };
        }
      }
    }
    if (bookmarkHit) {
      clearCommentTip();
      if (bookmarkTipKeyRef.current !== bookmarkHit.timeMs) {
        bookmarkTipKeyRef.current = bookmarkHit.timeMs;
        setBookmarkTip({
          x: bookmarkHit.cx,
          screen: turned ? screenAt(bookmarkHit.cx, HEIGHT / 2) : undefined,
          timeMs: bookmarkHit.timeMs,
          label: bookmarkLabel(bookmarkLabels, bookmarkHit.timeMs),
        });
      }
      return;
    }
    clearBookmarkTip();

    let best: { time_ms: number; cx: number } | null = null;
    let bestDist = 8;
    if (comments?.length && my <= 18) {
      for (const c of comments) {
        const cx = (c.time_ms / duration) * length;
        const d = Math.abs(cx - mx);
        if (d <= bestDist) {
          bestDist = d;
          best = { time_ms: c.time_ms, cx };
        }
      }
    }
    if (best) {
      if (tipKeyRef.current === best.time_ms) return;
      const c = comments!.find((x) => x.time_ms === best!.time_ms);
      tipKeyRef.current = best.time_ms;
      setTip({
        x: best.cx,
        screen: turned ? screenAt(best.cx, HEIGHT / 2) : undefined,
        author: c?.author ?? "Mapper",
        body: c?.body ?? "",
        resolved: c?.resolved ?? false,
      });
    } else {
      clearCommentTip();
    }
  };

  const clearTip = () => {
    clearCommentTip();
    clearBookmarkTip();
    clearPeerTip();
    if (!trimDragRef.current && trimHoverRef.current !== null) {
      trimHoverRef.current = null;
      const canvas = canvasRef.current;
      if (canvas) canvas.style.cursor = "";
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // A trackpad's swipe is added up into steps rather than one per event.
    const stepper = createWheelStepper();
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.altKey) return;
      const steps = stepper.take(wheelInput(e), SENS_WHEEL_STEP_PX);
      if (!steps) return;
      const { sensitivity, onSensitivity } = propsRef.current;
      const next = Math.round(
        Math.max(
          SENS_MIN,
          Math.min(SENS_MAX, sensitivity - steps * SENS_STEP),
        ) * 10,
      ) / 10;
      if (next !== sensitivity) onSensitivity(next);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const flushSeek = () => {
      seekRafRef.current = 0;
      const pending = pendingSeekXRef.current;
      pendingSeekXRef.current = null;
      if (pending !== null) {
        seekFromEvent(pending.x, pending.y, timelineSeekTransition("drag"));
      }
    };
    const scheduleSeek = (clientX: number, clientY: number) => {
      pendingSeekXRef.current = { x: clientX, y: clientY };
      if (!seekRafRef.current) {
        seekRafRef.current = requestAnimationFrame(flushSeek);
      }
    };
    const onMove = (e: PointerEvent) => {
      if (trimDragRef.current) {
        applyTrimDrag(trimDragRef.current, e.clientX, e.clientY);
        return;
      }
      if (draggingRef.current) {
        const along = pointAt(e.clientX, e.clientY)?.x ?? 0;
        if (
          !dragMovedRef.current &&
          timelineDragStarted(dragStartXRef.current, along)
        ) {
          dragMovedRef.current = true;
        }
        if (dragMovedRef.current) scheduleSeek(e.clientX, e.clientY);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (draggingRef.current) {
        pendingSeekXRef.current = null;
        cancelAnimationFrame(seekRafRef.current);
        seekRafRef.current = 0;
        const moved =
          dragMovedRef.current ||
          timelineDragStarted(dragStartXRef.current, pointAt(e.clientX, e.clientY)?.x ?? 0);
        if (moved) {
          seekFromEvent(e.clientX, e.clientY, timelineSeekTransition("release"));
        }
      }
      draggingRef.current = false;
      dragMovedRef.current = false;
      if (trimDragRef.current) {
        trimDragRef.current = null;
        trimHoverRef.current = null;
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      pendingSeekXRef.current = null;
      cancelAnimationFrame(seekRafRef.current);
      seekRafRef.current = 0;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [seekFromEvent, applyTrimDrag, pointAt]);

  return (
    <div
      ref={wrapRef}
      className={
        vertical
          ? "group relative flex h-full w-full justify-center bg-ink-900"
          : `group relative w-full bg-ink-900 ${docked ? "" : "border-t border-white/[0.06]"}`
      }
      style={vertical ? undefined : { height: HEIGHT }}
    >
      <canvas
        ref={canvasRef}
        className={`block h-full cursor-pointer touch-none ${vertical ? "shrink-0" : "w-full"}`}
        style={vertical ? { width: HEIGHT } : undefined}
        aria-label={t("mobile.timeline")}
        onPointerDown={e => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          heldPointerStart.current = { x: e.clientX, y: e.clientY };
          onMouseDown(e);
          if (e.pointerType !== "mouse") holdTimer.current = window.setTimeout(() => {
            draggingRef.current = false;
            trimDragRef.current = null;
            onCanvasContextMenu(e);
          }, 500);
        }}
        onPointerMove={e => {
          if (Math.hypot(e.clientX - heldPointerStart.current.x, e.clientY - heldPointerStart.current.y) > 8) window.clearTimeout(holdTimer.current);
          onCanvasMove(e);
        }}
        onPointerUp={() => window.clearTimeout(holdTimer.current)}
        onPointerCancel={() => { window.clearTimeout(holdTimer.current); draggingRef.current = false; trimDragRef.current = null; pendingSeekXRef.current = null; }}
        onPointerLeave={clearTip}
        onContextMenu={onCanvasContextMenu}
      />
      {tip && (tip.screen ? createPortal(
        <div
          className={`pointer-events-none fixed z-50 w-56 rounded-lg bg-ink-700 px-2.5 py-1.5 shadow-[var(--shadow-float)] ring-1 ring-white/[0.09] ${vertical ? "-translate-y-1/2" : ""}`}
          style={tipPlace(tip.screen, 224, edge)}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
            <span className="truncate">{tip.author}</span>
            {tip.resolved && (
              <span className="rounded-sm bg-emerald-400/10 px-1 py-px text-[10px] font-medium text-emerald-300">
                {t("timeline.resolved")}
              </span>
            )}
          </div>
          <div className="mt-0.5 line-clamp-4 whitespace-pre-wrap break-words text-xs text-slate-300">
            {tip.body || t("timeline.noText")}
          </div>
        </div>,
        document.body,
      ) : (
        <div
          className="pointer-events-none absolute z-20 w-56 -translate-x-1/2 rounded-lg bg-ink-700 px-2.5 py-1.5 shadow-[var(--shadow-float)] ring-1 ring-white/[0.09]"
          style={{
            left: Math.min(
              sizeRef.current.width - 116,
              Math.max(116, tip.x),
            ),
            top: 20,
          }}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
            <span className="truncate">{tip.author}</span>
            {tip.resolved && (
              <span className="rounded-sm bg-emerald-400/10 px-1 py-px text-[10px] font-medium text-emerald-300">
                {t("timeline.resolved")}
              </span>
            )}
          </div>
          <div className="mt-0.5 line-clamp-4 whitespace-pre-wrap break-words text-xs text-slate-300">
            {tip.body || t("timeline.noText")}
          </div>
        </div>
      ))}
      {bookmarkTip && bookmarkTip.screen && createPortal(
        <div
          className={`pointer-events-none fixed z-50 rounded-md border border-amber-300/30 bg-ink-900/95 px-2 py-1 text-[11px] text-slate-200 shadow-xl ${vertical ? "-translate-y-1/2" : ""}`}
          style={tipPlace(bookmarkTip.screen, 160, edge)}
        >
          <span className="font-medium text-amber-300">
            {bookmarkTip.label || t("editor.bookmark")}
          </span>{" "}
          <span className="font-mono text-slate-500">
            {formatTimestamp(bookmarkTip.timeMs)}
          </span>
        </div>,
        document.body,
      )}
      {bookmarkTip && !bookmarkTip.screen && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 rounded-md border border-amber-300/30 bg-ink-900/95 px-2 py-1 text-[11px] text-slate-200 shadow-xl"
          style={{
            left: Math.min(
              sizeRef.current.width - 70,
              Math.max(70, bookmarkTip.x),
            ),
            top: 39,
          }}
        >
          <span className="font-medium text-amber-300">
            {bookmarkTip.label || t("editor.bookmark")}
          </span>{" "}
          <span className="font-mono text-slate-500">
            {formatTimestamp(bookmarkTip.timeMs)}
          </span>
        </div>
      )}
      {peerTip &&
        createPortal(
        <div
          className="pointer-events-none fixed z-50"
          style={{ left: peerTip.screenX, top: peerTip.anchorTop }}
        >
          <div
            key={peerTip.username}
            className="pfp-pop-in absolute bottom-full left-0 mb-1.5 flex -translate-x-1/2 flex-col items-center gap-1.5 rounded-xl bg-ink-700 px-3 py-2.5 shadow-[var(--shadow-float)] ring-1 ring-white/[0.09]"
          >
            <span
              className="grid h-14 w-14 place-items-center overflow-hidden rounded-full border-2 bg-ink-700/70 text-lg font-semibold text-slate-100 shadow-md"
              style={{ borderColor: peerTip.color }}
            >
              {peerTip.avatar ? (
                <img
                  src={peerTip.avatar}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                peerTip.username.slice(0, 1).toUpperCase()
              )}
            </span>
            <span className="max-w-[8.5rem] truncate text-xs font-semibold text-slate-100">
              {peerTip.username}
            </span>
          </div>
        </div>,
          document.body,
        )}

      {!vertical && (
        <div className={`pointer-events-none absolute right-2 select-none rounded bg-ink-900/70 px-2 py-0.5 text-[10px] text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 ${edge === "top" ? "bottom-1.5" : "top-1.5"}`}>
          {t("timeline.waveformHint", { value: sensitivity.toFixed(1) })}
        </div>
      )}

      {!!bookmarks?.length && (
        <div
          className={`float-chip absolute z-10 flex items-center gap-0.5 p-0.5 text-[10px] ${
            vertical
              ? `bottom-1.5 flex-col ${edge === "left" ? "left-1.5" : "right-1.5"}`
              : edge === "top"
                ? "left-2 top-1.5"
                : "bottom-1.5 left-2"
          }`}
        >
          <button
            type="button"
            onClick={onPreviousBookmark}
            disabled={!onPreviousBookmark}
            className="rounded px-1.5 py-1 text-amber-300 transition duration-150 hover:bg-white/10 disabled:opacity-40"
            title={t("timeline.previousBookmark")}
          >
            ‹ ⚑
          </button>
          <button
            type="button"
            onClick={onNextBookmark}
            disabled={!onNextBookmark}
            className="rounded px-1.5 py-1 text-amber-300 transition duration-150 hover:bg-white/10 disabled:opacity-40"
            title={t("timeline.nextBookmark")}
          >
            ⚑ ›
          </button>
          {onToggleLoop && (
            <button
              type="button"
              onClick={onToggleLoop}
              disabled={bookmarks.length < 2}
              className={`rounded px-1.5 py-1 font-medium transition disabled:opacity-40 ${
                loopEnabled
                  ? "bg-teal-400 text-ink-900"
                  : "text-slate-300 hover:bg-white/10"
              }`}
              title={
                loopRange
                  ? t(loopEnabled ? "timeline.disableLoop" : "timeline.enableLoop", {
                      range: `${formatTimestamp(loopRange.startMs)}–${formatTimestamp(loopRange.endMs)}`,
                    })
                  : t("timeline.loopHint")
              }
            >
              ↻ {t("timeline.loop")}
            </button>
          )}
          {loopRange && onClearLoop && (
            <button
              type="button"
              onClick={onClearLoop}
              className="grid h-5 w-5 place-items-center rounded text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
              title={t("timeline.clearLoop")}
            >
              <CloseIcon className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {menu &&
        createPortal(
        <div
          className="timeline-context-backdrop fixed inset-0 z-50"
          onPointerDown={() => setMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenu(null);
          }}
        >
          <div
            className="timeline-context-menu menu-pop-in absolute min-w-[12rem] overflow-hidden rounded-xl bg-ink-700 p-1 text-sm text-slate-200 shadow-[var(--shadow-float)] ring-1 ring-white/[0.09]"
            style={{
              left: Math.min(menu.x, window.innerWidth - 208),
              top: Math.min(menu.y, window.innerHeight - 292),
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="px-2.5 pb-1 pt-1 font-mono text-2xs text-slate-500">
              {formatTimestamp(menu.ms)}
            </div>
            {onSetPreviewPoint && (
              <MenuItem
                onClick={() => {
                  onSetPreviewPoint(menu.ms);
                  setMenu(null);
                }}
              >
                <span className="text-purple-300">◆</span> {t("timeline.setPreviewPoint")}
              </MenuItem>
            )}
            {((menu.bookmark === null && onAddBookmark) ||
              (menu.bookmark !== null && onRenameBookmark)) && (
                <div className="mt-1 border-t border-white/[0.07] px-1.5 pb-1 pt-2">
                  <label className="mb-1 block text-[10px] text-slate-500">
                    {menu.bookmark === null
                      ? t("timeline.bookmarkNameOptional")
                      : t("timeline.bookmarkName")}
                  </label>
                  <div className="flex gap-1">
                    <input
                      autoFocus={!phone}
                      value={bookmarkDraft}
                      maxLength={80}
                      onChange={(e) => setBookmarkDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        if (menu.bookmark === null) {
                          onAddBookmark?.(menu.ms, bookmarkDraft);
                        } else {
                          onRenameBookmark?.(menu.bookmark, bookmarkDraft);
                        }
                        setMenu(null);
                      }}
                      placeholder={t("timeline.bookmarkPlaceholder")}
                      className="min-w-0 flex-1 rounded border border-ink-500 bg-ink-700 px-2 py-1 text-xs text-slate-100 outline-none focus:border-accent/70"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (menu.bookmark === null) {
                          onAddBookmark?.(menu.ms, bookmarkDraft);
                        } else {
                          onRenameBookmark?.(menu.bookmark, bookmarkDraft);
                        }
                        setMenu(null);
                      }}
                      className="rounded bg-accent px-2 text-[10px] font-medium text-ink-900"
                    >
                      {menu.bookmark === null ? t("common.add") : t("common.save")}
                    </button>
                  </div>
                </div>
              )}
            {menu.bookmark !== null && (
              <>
                {onSetLoopStart && (
                  <MenuItem
                    onClick={() => {
                      onSetLoopStart(menu.bookmark!);
                      setMenu(null);
                    }}
                  >
                    <span className="text-teal-300">[</span> {t("timeline.useAsLoopStart")}
                  </MenuItem>
                )}
                {onSetLoopEnd && (
                  <MenuItem
                    onClick={() => {
                      onSetLoopEnd(menu.bookmark!);
                      setMenu(null);
                    }}
                  >
                    <span className="text-teal-300">]</span> {t("timeline.useAsLoopEnd")}
                  </MenuItem>
                )}
                {onRemoveBookmark && (
                  <MenuItem
                    onClick={() => {
                      onRemoveBookmark(menu.bookmark!);
                      setMenu(null);
                    }}
                  >
                    <span className="text-indigo-300">⚑</span> {t("timeline.removeBookmark")}
                  </MenuItem>
                )}
              </>
            )}
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}

function MenuItem({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1 text-left transition-colors hover:bg-white/[0.07]"
    >
      {children}
    </button>
  );
}

/**
 * Where a tip goes for a timeline off the bottom edge, from the point on its
 * centre line: beside a vertical one (flipping sides near the window's edge),
 * under one along the top.
 */
function tipPlace(anchor: TipPlace, width: number, edge: DockEdge): { left: number; top: number } {
  const gap = HEIGHT / 2 + 10;
  if (edge === "top") {
    return {
      left: Math.min(window.innerWidth - width - 8, Math.max(8, anchor.left - width / 2)),
      top: anchor.top + gap,
    };
  }
  const left =
    anchor.left + gap + width > window.innerWidth ? anchor.left - gap - width : anchor.left + gap;
  return { left, top: anchor.top };
}

function formatTimestamp(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${m}:${s.toString().padStart(2, "0")}.${millis
    .toString()
    .padStart(3, "0")}`;
}
